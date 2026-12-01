// Every internal href/src in the built site must resolve to a file in
// _site/. Catches broken internal links (renamed slugs, moved assets)
// before deploy. Zero-dep; external URLs, fragments, and mailto/tel are
// skipped; single-quoted or unquoted attributes are not scanned.
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const SITE = resolve(fileURLToPath(new URL("../_site", import.meta.url)));
const BASE = "https://self.invalid/";

if (!existsSync(SITE)) {
  console.error(`Link check failed: ${SITE} does not exist (run \`npm run build\` first)`);
  process.exit(1);
}

// Served by the sibling repo ozgurulukir/felsefe-soyagaci at the same URL
// path, so it can never exist in this build's _site/.
const PATH_ALLOWLIST = new Set(["/felsefe-soyagaci/"]);

function* htmlFiles(dir) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) yield* htmlFiles(p);
    else if (name.endsWith(".html")) yield p;
  }
}

const ATTR_RE = /(?<![A-Za-z-])(href|src|srcset)="([^"]*)"/gi;
const failures = [];
let checked = 0;

for (const file of htmlFiles(SITE)) {
  const relFromSite = relative(SITE, file);
  // Relative URLs resolve against the page's own directory, not site root.
  const pageBase = new URL(relFromSite.split(sep).join("/"), BASE);
  for (const [, attr, raw] of readFileSync(file, "utf8").matchAll(ATTR_RE)) {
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
        continue;
      }
      // Anything not on the fake origin is external: scheme-relative //host
      // inherits the base protocol but changes the origin, and non-HTTP
      // schemes (javascript:, data:) get origin "null".
      if (url.origin !== "https://self.invalid") continue;
      let pathname;
      try {
        pathname = decodeURIComponent(url.pathname);
      } catch {
        pathname = url.pathname;
      }
      if (PATH_ALLOWLIST.has(pathname)) continue;

      const target = resolve(SITE, "." + pathname);
      if (target !== SITE && !target.startsWith(SITE + sep)) {
        failures.push(`${relFromSite}: ${ref} escapes _site`);
        continue;
      }
      const candidates = pathname.endsWith("/")
        ? [join(target, "index.html")]
        : [target, target + ".html", join(target, "index.html")];
      const hit = candidates.find(
        (c) => statSync(c, { throwIfNoEntry: false })?.isFile()
      );
      if (!hit) {
        failures.push(`${relFromSite}: broken internal link ${ref}`);
      } else {
        checked++;
      }
    }
  }
}

if (failures.length) {
  console.error(
    `Link check failed (${failures.length}):\n  ` + failures.join("\n  ")
  );
  process.exit(1);
}
console.log(`Link check OK (${checked} internal links resolved)`);
