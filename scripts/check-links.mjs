// Every internal href/src in the built site must resolve to a file in
// _site/. Catches broken internal links (renamed slugs, moved assets)
// before deploy. Zero-dep; external URLs, fragments, and mailto/tel are
// skipped; single-quoted or unquoted attributes are not scanned.
import { readFileSync, readdirSync, statSync, existsSync } from "node:fs";
import { join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const SITE = resolve(fileURLToPath(new URL("../_site", import.meta.url)));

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

const ATTR_RE = /(?:href|src)="([^"]*)"/g;
const failures = [];
let checked = 0;

for (const file of htmlFiles(SITE)) {
  const relFromSite = relative(SITE, file);
  for ( const [, raw] of readFileSync(file, "utf8").matchAll(ATTR_RE)) {
    if (raw.startsWith("#")) continue; // same-page fragment
    if (/^(https?:|mailto:|tel:)/i.test(raw)) continue; // external / mail
    let url;
    try {
      url = new URL(raw, "https://self.invalid");
    } catch {
      continue;
    }
    if (url.protocol !== "https:") continue; // scheme-relative => external
    let pathname;
    try {
      pathname = decodeURIComponent(url.pathname);
    } catch {
      pathname = url.pathname;
    }
    if (PATH_ALLOWLIST.has(pathname)) continue;

    const target = resolve(SITE, "." + pathname);
    if (target !== SITE && !target.startsWith(SITE + sep)) {
      failures.push(`${relFromSite}: ${raw} escapes _site`);
      continue;
    }
    const candidates = pathname.endsWith("/")
      ? [join(target, "index.html")]
      : [target, target + ".html", join(target, "index.html")];
    if (!candidates.some((c) => existsSync(c))) {
      failures.push(`${relFromSite}: broken internal link ${raw}`);
    } else {
      checked++;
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
