// Templates carry no inline <script>: all browser JS lives in js/, where ESLint
// lints every shipped file semantically. Any inline script fails by file:line
// with the move-to-js remediation; type-tagged non-JS blocks (ld+json,
// importmaps) are not scripts in this sense and stay allowed. Walks the source
// tree, not the built output — check-links.mjs is the built-tree check.
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative, resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
// Source tree only: build output, deps, planning notes, and the sibling
// felsefe-soyagaci checkout never contain site templates. Dot-dirs are local
// tool state, skipped wholesale.
const SKIP_DIRS = new Set(["_site", "node_modules", "_plan", "felsefe-soyagaci"]);

let scanned = 0;
let failures = 0;

// HTML parsers ignore a self-closing slash on <script/> and tolerate
// whitespace or attribute-like junk between an end tag's name and its
// bracket (</script >, </script bar>), so the pattern must match those
// variants too — a gate that misses them would miss real inline scripts.
const SCRIPT_RE = /<script\b([^>]*)>([\s\S]*?)<\/script[^>]*>/gi;
const SRC_ATTR_RE = /(?:^|\s)src\s*=/i;
const TYPE_ATTR_RE = /(?:^|\s)type\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i;

function* htmlTemplates(dir) {
  for (const name of readdirSync(dir)) {
    if (name.startsWith(".")) continue;
    const path = join(dir, name);
    if (statSync(path).isDirectory()) {
      if (!SKIP_DIRS.has(name)) yield* htmlTemplates(path);
    } else if (name.endsWith(".html")) {
      yield path;
    }
  }
}

for (const file of htmlTemplates(ROOT)) {
  scanned++;
  const html = readFileSync(file, "utf8");
  for (const m of html.matchAll(SCRIPT_RE)) {
    const attrs = m[1] || "";
    if (SRC_ATTR_RE.test(attrs)) continue;
    const typeMatch = attrs.match(TYPE_ATTR_RE);
    if (typeMatch && !/^(module$|text\/javascript)/i.test(typeMatch[1] ?? typeMatch[2] ?? typeMatch[3])) continue;
    const line = html.slice(0, m.index).split("\n").length;
    failures++;
    console.error(
      `${relative(ROOT, file)}:${line} — inline <script> is not allowed; ` +
        `move the code to js/ and load it with <script src="/js/…" defer> (see js/copy.js)`
    );
  }
}

if (failures) process.exit(1);
console.log(`No inline JS OK (${scanned} templates scanned)`);
