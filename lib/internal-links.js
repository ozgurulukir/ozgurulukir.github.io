// Pure internal-link rules for the built site: given one built page's HTML,
// the page's site-relative POSIX path, and a predicate answering "does this
// site-relative path exist as a file", return the internal refs that fail to
// resolve. scripts/check-links.mjs owns the _site walk, message formatting,
// and the exit code; this module owns the resolution rules, so they can be
// pinned directly (tests/internal-links.test.js), no fixtures required.
//
// The scan is a regex pass, not an HTML parse: single-quoted or unquoted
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
      if (ref.startsWith("#")) continue; // same-page fragment
      if (/^(https?:|mailto:|tel:)/i.test(ref)) continue; // external / mail
      let url;
      try {
        url = new URL(ref, pageBase);
      } catch {
        continue; // malformed: browsers reject it too, so skip silently
      }
      // Scheme-relative //host inherits the fake protocol but changes the
      // origin; non-HTTP schemes (javascript:, data:) get origin "null".
      if (url.origin !== BASE_ORIGIN) continue;
      let pathname;
      try {
        pathname = decodeURIComponent(url.pathname);
      } catch {
        pathname = url.pathname; // invalid percent sequence: check it raw
      }
      if (PATH_ALLOWLIST.has(pathname)) continue;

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
      if (escapes) {
        failures.push({ ref, reason: "escape" });
        continue;
      }

      const rel = pathname.slice(1); // site-relative POSIX path
      const candidates = pathname.endsWith("/")
        ? [rel + "index.html"]
        : [rel, rel + ".html", rel + "/index.html"];
      if (candidates.some((candidate) => isFile(candidate))) {
        checked++;
      } else {
        failures.push({ ref, reason: "missing" });
      }
    }
  }

  return { checked, failures };
}
