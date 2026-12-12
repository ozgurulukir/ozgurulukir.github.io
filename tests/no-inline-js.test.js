import { test } from "node:test";
import assert from "node:assert/strict";
import { findInlineScripts } from "../lib/no-inline-js.js";

const WHATWG_JS_MIMES = [
  "application/ecmascript",
  "application/javascript",
  "application/x-ecmascript",
  "application/x-javascript",
  "text/ecmascript",
  "text/javascript",
  "text/javascript1.0",
  "text/javascript1.1",
  "text/javascript1.2",
  "text/javascript1.3",
  "text/javascript1.4",
  "text/javascript1.5",
  "text/jscript",
  "text/livescript",
  "text/x-ecmascript",
  "text/x-javascript",
];

test("a bare inline script is flagged on its opening line", () => {
  assert.deepEqual(findInlineScripts("<script>alert(1)</script>"), [1]);
});

test("external src scripts are allowed across quoting, casing, and type=module", () => {
  const allowed = [
    '<script src="/js/copy.js" defer></script>',
    "<script src='/js/copy.js'></script>",
    "<script src=/js/copy.js></script>",
    '<script SRC="/js/copy.js"></script>',
    '<script src = "/js/copy.js"></script>',
    '<script type="module" src="/js/app.js"></script>',
    '<script\n  src="/js/copy.js"\n  defer\n></script>',
  ];
  for (const html of allowed) {
    assert.deepEqual(findInlineScripts(html), [], html);
  }
});

test("empty, whitespace-only, or valueless src is not treated as external", () => {
  assert.deepEqual(findInlineScripts('<script src="">x()</script>'), [1]);
  assert.deepEqual(findInlineScripts('<script src="   ">x()</script>'), [1]);
  assert.deepEqual(findInlineScripts("<script src>x()</script>"), [1]);
});

test("prefixed attributes and spoofed attr text inside quotes are ignored", () => {
  assert.deepEqual(findInlineScripts('<script data-src="/js/a.js">x()</script>'), [1]);
  assert.deepEqual(
    findInlineScripts('<script data-type="application/ld+json">x()</script>'),
    [1]
  );
  assert.deepEqual(
    findInlineScripts('<script title="x src=/js/a.js">x()</script>'),
    [1]
  );
  assert.deepEqual(
    findInlineScripts('<script title="x type=application/ld+json">x()</script>'),
    [1]
  );
});

test("empty, whitespace-only, and valueless type execute as JS and are flagged", () => {
  assert.deepEqual(findInlineScripts('<script type="">x()</script>'), [1]);
  assert.deepEqual(findInlineScripts("<script type=''>x()</script>"), [1]);
  assert.deepEqual(findInlineScripts('<script type="   ">x()</script>'), [1]);
  assert.deepEqual(findInlineScripts("<script type>x()</script>"), [1]);
});

test("all 16 WHATWG JavaScript MIME types are flagged", () => {
  for (const mime of WHATWG_JS_MIMES) {
    assert.deepEqual(
      findInlineScripts(`<script type="${mime}">x()</script>`),
      [1],
      mime
    );
  }
});

test("JS types with parameters, whitespace, mixed case, or alternate quoting are flagged", () => {
  assert.deepEqual(
    findInlineScripts('<script type="text/javascript; charset=utf-8">x()</script>'),
    [1]
  );
  assert.deepEqual(
    findInlineScripts('<script type="  APPLICATION/JAVASCRIPT  ">x()</script>'),
    [1]
  );
  assert.deepEqual(
    findInlineScripts("<script type='application/javascript'>x()</script>"),
    [1]
  );
  assert.deepEqual(
    findInlineScripts("<script type=text/javascript>x()</script>"),
    [1]
  );
});

test("inline module scripts and unknown/typo'd types fail closed", () => {
  assert.deepEqual(findInlineScripts('<script type="module">x()</script>'), [1]);
  assert.deepEqual(findInlineScripts('<script type="MODULE">x()</script>'), [1]);
  assert.deepEqual(findInlineScripts("<script type=module>x()</script>"), [1]);
  assert.deepEqual(findInlineScripts('<script type=" module ">x()</script>'), [1]);
  assert.deepEqual(findInlineScripts('<script type="text/javascrpit">x()</script>'), [1]);
});

test("allowlisted non-JS data blocks are permitted", () => {
  const allowed = [
    '<script type="application/ld+json">{"@type":"WebSite"}</script>',
    '<script type="APPLICATION/LD+JSON">{}</script>',
    '<script type=" importmap ">{"imports":{}}</script>',
    '<script type="speculationrules">{"prefetch":[]}</script>',
  ];
  for (const html of allowed) {
    assert.deepEqual(findInlineScripts(html), [], html);
  }
});

test("duplicate attributes follow HTML5 first-wins semantics", () => {
  assert.deepEqual(
    findInlineScripts(
      '<script type="text/javascript" type="application/ld+json">x()</script>'
    ),
    [1]
  );
  assert.deepEqual(
    findInlineScripts(
      '<script type="application/ld+json" type="text/javascript">{}</script>'
    ),
    []
  );
  assert.deepEqual(
    findInlineScripts('<script src="" src="/js/a.js">x()</script>'),
    [1]
  );
});

test("tag casing, multiline open tags, self-closing slash, and malformed end tags are caught", () => {
  assert.deepEqual(findInlineScripts("<SCRIPT>x()</SCRIPT>"), [1]);
  assert.deepEqual(findInlineScripts("<ScRiPt>x()</ScRiPt>"), [1]);
  assert.deepEqual(findInlineScripts('<script\n  id="a"\n>x()</script>'), [1]);
  assert.deepEqual(findInlineScripts("<script/>x()</script>"), [1]);
  assert.deepEqual(findInlineScripts('<script/src="/js/a.js"></script>'), []);
  assert.deepEqual(findInlineScripts("<script>x()</script >"), [1]);
  assert.deepEqual(findInlineScripts("<script>x()</script bar>"), [1]);
  assert.deepEqual(findInlineScripts("<scripting>x</scripting>"), []);
  assert.deepEqual(findInlineScripts("<script-widget>x</script-widget>"), []);
});

test("HTML5 leading-= and non-ASCII whitespace attribute quirks cannot bypass the guard", () => {
  assert.deepEqual(
    findInlineScripts('<script =""src="/js/a.js">x()</script>'),
    [1]
  );
  assert.deepEqual(
    findInlineScripts('<script =""type="application/ld+json">x()</script>'),
    [1]
  );
  assert.deepEqual(
    findInlineScripts('<script \u00A0src="/js/a.js">x()</script>'),
    [1]
  );
  assert.deepEqual(
    findInlineScripts('<script \vsrc="/js/a.js">x()</script>'),
    [1]
  );
  assert.deepEqual(
    findInlineScripts('<script \u00A0type="application/ld+json">x()</script>'),
    [1]
  );
  assert.deepEqual(
    findInlineScripts('<script type="\u00A0application/ld+json">x()</script>'),
    [1]
  );
});

test("multiple scripts report exact 1-based lines in order across LF and CRLF", () => {
  const lines = [
    "<!doctype html>",
    '<script src="/js/ok.js" defer></script>',
    "<script>one()</script>",
    '<script type="application/ld+json">{}</script>',
    "<p>body</p>",
    '<script type="application/javascript">',
    "two()",
    "</script>",
  ];
  assert.deepEqual(findInlineScripts(lines.join("\n")), [3, 6]);
  assert.deepEqual(findInlineScripts(lines.join("\r\n")), [3, 6]);
  assert.deepEqual(findInlineScripts(""), []);
});

test("unterminated script tags are flagged where browsers would execute them", () => {
  // HTML parsers run an unterminated <script> to end of file, so both of
  // these execute in a browser while the pair matcher never sees a close
  // tag — they must fail the gate, not ship green.
  assert.deepEqual(findInlineScripts("<script>alert(1)"), [1]);
  assert.deepEqual(findInlineScripts("<script>alert(1)</script"), [1]);
  // An unterminated tag after a complete pair reports its own line.
  assert.deepEqual(
    findInlineScripts('<script src="/js/ok.js"></script>\n<p>hi</p>\n<script>two()'),
    [3]
  );
  // A literal "<script>" inside a matched pair is raw-text content (an
  // allowed JSON-LD value here), not a tag — no false flag.
  assert.deepEqual(
    findInlineScripts(
      '<script type="application/ld+json">{"a":"<script> x"}</script>'
    ),
    []
  );
});
