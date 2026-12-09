// Pure internal-link resolution rules for the built site: given a built
// page's HTML (or a built stylesheet), the file's site-relative POSIX path,
// and a predicate answering "does this site-relative path exist as a file",
// return the internal refs that fail to resolve.
// scripts/check-links.mjs owns the _site walk, message formatting, and the
// exit code; this module owns the resolution rules, so they can be pinned
// directly (tests/internal-links.test.js), no fixtures required.
//
// The scans are regex passes, not HTML/CSS parses: single-quoted or unquoted
// attributes are not scanned, and HTML comments are not stripped, so
// commented-out markup is scanned like live markup.

// Served by the sibling repo ozgurulukir/felsefe-soyagaci at the same URL
// path, so it can never exist in this build's _site/. Matched exactly
// against the decoded pathname.
const PATH_ALLOWLIST = new Set(["/felsefe-soyagaci/"]);

// Internal refs resolve against this fake origin; a resolved origin that
// differs (real http(s), ftp, javascript:, data:, scheme-relative //host)
// marks the ref external, and externals are not checked.
const BASE = "https://self.invalid/";
const BASE_ORIGIN = "https://self.invalid";

// href/src/srcset with double-quoted values. The lookbehind skips
// data-src/xhref-style attributes; attribute names are matched
// case-insensitively, as browsers treat them.
const ATTR_RE = /(?<![A-Za-z-])(href|src|srcset)="([^"]*)"/gi;

// url() tokens with optional single/double quotes. The char classes stop at
// the closing paren, so a quoted token containing ")" is not matched fully —
// accepted regex-scan limitation, same spirit as the attribute scan above.
const CSS_URL_RE = /url\(\s*(["']?)([^"')]*?)\1\s*\)/gi;

// One internal ref's resolution, shared by the HTML attribute scan and the
// CSS url() scan (CSS resolves url() against the stylesheet's URL — the same
// "relative to the containing file" rule as pageBase). Returns "checked",
// "escape", "missing", or null for refs that are not internal links at all
// (same-page fragments, external/mail/scheme URLs, malformed ones browsers
// reject too).
function resolveInternalRef(ref, pageBase, isFile) {
  if (ref.startsWith("#")) return null; // same-page fragment
  if (/^(https?:|mailto:|tel:)/i.test(ref)) return null; // external / mail
  let url;
  try {
    url = new URL(ref, pageBase);
  } catch {
    return null; // malformed: browsers reject it too, so skip silently
  }
  // Scheme-relative //host inherits the fake protocol but changes the
  // origin; non-HTTP schemes (javascript:, data:) get origin "null".
  if (url.origin !== BASE_ORIGIN) return null;
  let pathname;
  try {
    pathname = decodeURIComponent(url.pathname);
  } catch {
    pathname = url.pathname; // invalid percent sequence: check it raw
  }
  if (PATH_ALLOWLIST.has(pathname)) return null;

  // Mirror path.resolve against the site root over the decoded segments:
  // "." and empty segments are no-ops, and a ".." below the root means
  // the target leaves _site. (resolve() itself clamps at the root, which
  // would hide exactly the escapes this guard exists for; the URL parser
  // eats literal and %2e dot segments before decode, so a surviving ".."
  // comes from %2f-encoded slashes and always deserves the failure.)
  let depth = 0;
  let escapes = false;
  for (const segment of pathname.split("/")) {
    if (segment === "..") {
      depth--;
      if (depth < 0) {
        escapes = true;
        break;
      }
    } else if (segment && segment !== ".") {
      depth++;
    }
  }
  if (escapes) return "escape";

  const rel = pathname.slice(1); // site-relative POSIX path
  const candidates = pathname.endsWith("/")
    ? [rel + "index.html"]
    : [rel, rel + ".html", rel + "/index.html"];
  if (candidates.some((candidate) => isFile(candidate))) {
    return "checked";
  }
  return "missing";
}

export function scanInternalRefs(html, pagePath, isFile) {
  // Relative URLs resolve against the page's own directory, not site root.
  const pageBase = new URL(pagePath, BASE);
  let checked = 0;
  const failures = [];

  for (const [, attr, raw] of html.matchAll(ATTR_RE)) {
    // srcset holds a comma-separated candidate list; each entry's URL is its
    // first whitespace token. href/src are single URLs.
    const refs =
      attr.toLowerCase() === "srcset"
        ? raw
            .split(",")
            .map((part) => part.trim().split(/\s+/)[0])
            .filter(Boolean)
        : [raw];
    for (const ref of refs) {
      const outcome = resolveInternalRef(ref, pageBase, isFile);
      if (outcome === "checked") checked++;
      else if (outcome !== null) failures.push({ ref, reason: outcome });
    }
  }

  return { checked, failures };
}

// url() targets in a built stylesheet: fonts, images, anything the file
// references by URL. Empty tokens are skipped (malformed CSS with no URL at
// all); data:, fragment, and external refs are skipped by the shared
// resolver, exactly as they are in HTML.
export function scanCssRefs(css, cssPath, isFile) {
  const cssBase = new URL(cssPath, BASE);
  let checked = 0;
  const failures = [];

  for (const [, , raw] of css.matchAll(CSS_URL_RE)) {
    // An unquoted url() token may not contain "(" — the CSS tokenizer treats
    // that as a parse error and drops the declaration, so there is nothing
    // to check. This keeps functional notation like url(var(--x)) from being
    // reported as a missing target.
    const outcome =
      raw && !raw.includes("(") ? resolveInternalRef(raw, cssBase, isFile) : null;
    if (outcome === "checked") checked++;
    else if (outcome !== null) failures.push({ ref: raw, reason: outcome });
  }

  return { checked, failures };
}
