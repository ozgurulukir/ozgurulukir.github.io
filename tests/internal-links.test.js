import { test } from "node:test";
import assert from "node:assert/strict";
import { scanCssRefs, scanInternalRefs } from "../lib/internal-links.js";

// The existence predicate is a Set of site-relative POSIX paths, so every
// case below runs in memory — no _site fixtures, matching the other suites.
const DEFAULT_FILES = new Set([
  "index.html",
  "about.html",
  "blog/index.html",
  "blog/post/index.html",
  "blog/post/sibling.html",
  "blog/up.html",
  "assets/a.png",
  "assets/b.png",
  "a b.png",
]);
const scan = (html, page = "index.html", files = DEFAULT_FILES) =>
  scanInternalRefs(html, page, (p) => files.has(p));

test("a resolved href is counted once; src is scanned too", () => {
  assert.deepEqual(scan('<a href="/about.html">x</a>'), { checked: 1, failures: [] });
  assert.deepEqual(scan('<img src="/assets/a.png">'), { checked: 1, failures: [] });
});

test("relative refs resolve against the page's own directory, not the site root", () => {
  assert.deepEqual(scan('<a href="sibling.html">', "blog/post/index.html"), {
    checked: 1,
    failures: [],
  });
  // sibling.html exists at the root, but the page lives in blog/post/ — the
  // ref must miss, and the reported ref is the raw attribute value.
  const rootOnly = new Set(["sibling.html"]);
  assert.deepEqual(scan('<a href="sibling.html">', "blog/post/index.html", rootOnly), {
    checked: 0,
    failures: [{ ref: "sibling.html", reason: "missing" }],
  });
  assert.deepEqual(scan('<a href="../up.html">', "blog/post/index.html"), {
    checked: 1,
    failures: [],
  });
});

test("over-climbing relative refs clamp at the root, like the browser", () => {
  // The WHATWG parser normalizes extra ".." segments away, so a ref from a
  // nested page can reach a root file without tripping the escape guard.
  const rootX = new Set(["x.html"]);
  assert.deepEqual(scan('<a href="../../../../x.html">', "blog/post/index.html", rootX), {
    checked: 1,
    failures: [],
  });
});

test("fragments, external schemes, and non-HTTP schemes are skipped", () => {
  const skipped = [
    '<a href="#top">x</a>',
    '<a href="https://example.com/a">x</a>',
    '<a href="HTTPS://EXAMPLE.COM/A">x</a>', // scheme match is case-insensitive
    '<a href="mailto:a@b.c">x</a>',
    '<a href="tel:+905550000000">x</a>',
    // javascript:/data: produce origin "null"; ftp gets its own origin —
    // all differ from the fake origin, so none are checked.
    '<a href="javascript:void(0)">x</a>',
    '<a href="data:image/png;base64,AAA">x</a>',
    '<a href="ftp://host/a.png">x</a>',
    // Scheme-relative inherits the fake protocol but changes the origin.
    '<a href="//evil.com/x">x</a>',
  ];
  for (const html of skipped) {
    assert.deepEqual(scan(html), { checked: 0, failures: [] }, html);
  }
});

test("a genuine root link still resolves", () => {
  assert.deepEqual(scan('<a href="/">x</a>'), { checked: 1, failures: [] });
});

test("malformed URLs are skipped silently, not crashes", () => {
  // new URL("//", base) throws; so does "//[" — the browser's parser rejects
  // both, so the check skips them instead of failing the build.
  assert.deepEqual(scan('<a href="//">x</a>'), { checked: 0, failures: [] });
  assert.deepEqual(scan('<a href="//[">x</a>'), { checked: 0, failures: [] });
});

test("the lookbehind skips prefixed attributes but scans bare and uppercase ones", () => {
  assert.deepEqual(
    scan('<img data-src="/m.png" data-href="/m" data-srcset="/m 2x"><a xhref="/x">'),
    { checked: 0, failures: [] }
  );
  assert.deepEqual(scan('<a HREF="/about.html">'), { checked: 1, failures: [] });
  // Uppercase SRCSET must take the srcset branch, not the single-URL one.
  assert.deepEqual(scan('<img SRCSET="/assets/a.png 2x">'), { checked: 1, failures: [] });
});

test("single-quoted and unquoted attributes are out of scope (documented)", () => {
  assert.deepEqual(scan("<a href='/missing'>"), { checked: 0, failures: [] });
  assert.deepEqual(scan("<img src=/missing.png>"), { checked: 0, failures: [] });
});

test("duplicate attributes are each scanned (browsers keep the first)", () => {
  // A known false-positive class; fixing it would need a real HTML parse,
  // so the regex behavior is pinned as-is.
  assert.deepEqual(scan('<a href="/about.html" href="/missing.html">'), {
    checked: 1,
    failures: [{ ref: "/missing.html", reason: "missing" }],
  });
});

test("srcset splits candidates, drops descriptors, and reports per-candidate", () => {
  assert.deepEqual(scan('<img srcset="/assets/a.png 1x, /assets/b.png 2x">'), {
    checked: 2,
    failures: [],
  });
  assert.deepEqual(scan('<img srcset="/assets/a.png 480w, /missing.png 800w">'), {
    checked: 1,
    failures: [{ ref: "/missing.png", reason: "missing" }],
  });
  // Trim + first-whitespace-token extraction; empty parts are dropped.
  assert.deepEqual(scan('<img srcset=" /assets/a.png 2x , /assets/b.png ">'), {
    checked: 2,
    failures: [],
  });
  assert.deepEqual(scan('<img srcset="/assets/a.png">'), { checked: 1, failures: [] });
  assert.deepEqual(scan('<img srcset=",," srcset="">'), { checked: 0, failures: [] });
});

test("a comma splits srcset candidates even mid-URL", () => {
  // WHATWG srcset parsing behaves the same; commas in real URLs must be
  // %-encoded. The split ref is reported as two raw candidates.
  assert.deepEqual(scan('<img srcset="/a,b.png">'), {
    checked: 0,
    failures: [
      { ref: "/a", reason: "missing" },
      { ref: "b.png", reason: "missing" },
    ],
  });
});

test("pathnames are decoded before the existence check", () => {
  assert.deepEqual(scan('<a href="/a%20b.png">'), { checked: 1, failures: [] });
  // The URL parser consumes %2e dot segments before decode, so this lands
  // on the real file instead of "escaping".
  const secret = new Set(["top-secret.html"]);
  assert.deepEqual(scan('<a href="/%2e%2e/top-secret.html">', "index.html", secret), {
    checked: 1,
    failures: [],
  });
});

test("%2f-encoded slashes reach the escape branch", () => {
  // Decoded slashes create post-decode ".." segments the parser never saw;
  // the escape check runs before any candidate, so this fails loudly.
  assert.deepEqual(scan('<a href="/x%2f..%2f..%2fsecret.html">', "index.html", new Set()), {
    checked: 0,
    failures: [{ ref: "/x%2f..%2f..%2fsecret.html", reason: "escape" }],
  });
});

test("an invalid percent sequence is checked raw instead of crashing", () => {
  assert.deepEqual(scan('<a href="/%E0%A4%A.png">'), {
    checked: 0,
    failures: [{ ref: "/%E0%A4%A.png", reason: "missing" }],
  });
});

test("the sibling-app path is allowlisted by exact decoded pathname", () => {
  assert.deepEqual(scan('<a href="/felsefe-soyagaci/">', "index.html", new Set()), {
    checked: 0,
    failures: [],
  });
  // Exact match only: without the trailing slash the allowlist does not
  // apply and the ref is reported like any other missing target.
  assert.deepEqual(scan('<a href="/felsefe-soyagaci">', "index.html", new Set()), {
    checked: 0,
    failures: [{ ref: "/felsefe-soyagaci", reason: "missing" }],
  });
});

test("a trailing slash checks the directory index only, no .html fallback", () => {
  // GitHub Pages never serves /only-html/ as only-html.html, so the check
  // must not either.
  const onlyHtmlFile = new Set(["only-html.html"]);
  assert.deepEqual(scan('<a href="/only-html/">', "index.html", onlyHtmlFile), {
    checked: 0,
    failures: [{ ref: "/only-html/", reason: "missing" }],
  });
});

test("candidates are the bare path, the .html variant, and the dir index", () => {
  const page = new Set(["page.html"]);
  assert.deepEqual(scan('<a href="/page">', "index.html", page), { checked: 1, failures: [] });
  const dirIndex = new Set(["page/index.html"]);
  assert.deepEqual(scan('<a href="/page">', "index.html", dirIndex), { checked: 1, failures: [] });
  // Both exist: the first hit wins, no double count.
  const both = new Set(["page.html", "page/index.html"]);
  assert.deepEqual(scan('<a href="/page">', "index.html", both), { checked: 1, failures: [] });
});

test("query and hash never affect the pathname; href=\"\" is the page itself", () => {
  assert.deepEqual(scan('<a href="/about.html?utm=1#top">'), { checked: 1, failures: [] });
  assert.deepEqual(scan('<a href="">', "blog/post/index.html"), { checked: 1, failures: [] });
});

test("failures keep document order and only resolved refs count", () => {
  const html =
    '<a href="/about.html"></a><a href="#frag"></a><a href="//evil.com/x"></a>' +
    '<a href="/gone1"></a><img src="/gone2.png"><img src="/assets/a.png">';
  assert.deepEqual(scan(html), {
    checked: 2,
    failures: [
      { ref: "/gone1", reason: "missing" },
      { ref: "/gone2.png", reason: "missing" },
    ],
  });
});

test("empty input scans to nothing", () => {
  assert.deepEqual(scan(""), { checked: 0, failures: [] });
});

// --- stylesheet url() targets ---

const scanCss = (css, cssPath = "style.css", files = DEFAULT_FILES) =>
  scanCssRefs(css, cssPath, (p) => files.has(p));

test("url() targets resolve like HTML refs, against the stylesheet's directory", () => {
  const fonts = new Set(["fonts/a.woff2"]);
  assert.deepEqual(scanCss('src: url("/fonts/a.woff2")', "style.css", fonts), {
    checked: 1,
    failures: [],
  });
  // A nested stylesheet's relative url() resolves against its own directory,
  // not the site root — same rule as a page's relative refs.
  assert.deepEqual(scanCss("src: url('x.woff2')", "css/theme.css", new Set(["css/x.woff2"])), {
    checked: 1,
    failures: [],
  });
  assert.deepEqual(scanCss("src: url(x.woff2)", "css/theme.css", new Set(["css/x.woff2"])), {
    checked: 1,
    failures: [],
  });
});

test("missing url() targets fail with the raw token", () => {
  assert.deepEqual(scanCss('background: url("/img/gone.webp") format("webp")'), {
    checked: 0,
    failures: [{ ref: "/img/gone.webp", reason: "missing" }],
  });
});

test("data URIs, fragments, and empty tokens are skipped in stylesheets", () => {
  const skipped = [
    'src: url("data:font/woff2;base64,AAA")',
    "list-style-image: url(#bullet)",
    "background: url()",
    "background: url(   )",
  ];
  for (const css of skipped) {
    assert.deepEqual(scanCss(css), { checked: 0, failures: [] }, css);
  }
});

test("external and scheme-relative url() targets are out of scope", () => {
  const skipped = [
    "background: url(https://cdn.example.com/x.png)",
    "background: url(//cdn.example.com/x.png)",
    "src: url(javascript:alert(1))",
    // var() token is a malformed URL the browser would reject too — skip.
    "background: url(var(--img))",
  ];
  for (const css of skipped) {
    assert.deepEqual(scanCss(css), { checked: 0, failures: [] }, css);
  }
});

test("every url() token in one stylesheet is checked and counted", () => {
  const css = [
    '@font-face { src: url("/fonts/a.woff2"), url("/fonts/gone.woff2"); }',
    "background: url('/img/here.webp')",
  ].join("\n");
  const files = new Set(["fonts/a.woff2", "img/here.webp"]);
  assert.deepEqual(scanCss(css, "style.css", files), {
    checked: 2,
    failures: [{ ref: "/fonts/gone.woff2", reason: "missing" }],
  });
});

test("an over-climbing url() clamps like the browser; %2f-encoded slashes escape", () => {
  // Same parser semantics as HTML refs: extra ".." clamps at the root, and a
  // surviving ".." after decode comes only from %2f-encoded slashes.
  const top = new Set(["top.png"]);
  assert.deepEqual(scanCss("background: url(../../../top.png)", "deep/nested.css", top), {
    checked: 1,
    failures: [],
  });
  assert.deepEqual(
    scanCss("background: url(/x%2f..%2f..%2fsecret.png)", "deep/nested.css", new Set()),
    { checked: 0, failures: [{ ref: "/x%2f..%2f..%2fsecret.png", reason: "escape" }] }
  );
});

test("the resolution fallback still applies to non-HTML targets", () => {
  // A bare path without extension checks the raw path, the .html variant,
  // and the dir index — the one resolution rule serves HTML and CSS alike.
  const dirIndex = new Set(["icon.svg/index.html"]);
  assert.deepEqual(scanCss("mask-image: url(/icon.svg)", "style.css", dirIndex), {
    checked: 1,
    failures: [],
  });
});

