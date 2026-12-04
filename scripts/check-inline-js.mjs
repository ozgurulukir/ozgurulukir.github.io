// Syntax-check every inline <script> block in the templates with
// node --check. ESLint cannot see inside Liquid templates, and a past
// production crash originated in one of these blocks — this check gates
// syntax errors there (runtime-only bugs like TDZ are out of its reach).
import { readFileSync, mkdtempSync, writeFileSync, rmSync, existsSync, readdirSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, relative, resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
// Every template that may carry an inline <script> block. The discovery
// walk below fails when an HTML file appears anywhere else, so a new page
// can't silently ship unchecked scripts.
const TEMPLATES = [
  "_includes/base.html",
  "_includes/post.html",
  "index.html",
  "blog/index.html",
  "404.html",
].map((p) => join(ROOT, p));
// Match inline <script> blocks (no src attribute); parse attributes from the
// opening tag separately so attribute ordering and quoting never break type detection.
const SCRIPT_RE = /<script(\s[^>]*)?>([\s\S]*?)<\/script>/gi;
const SRC_ATTR_RE = /(?:^|\s)src\s*=/i;
const TYPE_ATTR_RE = /(?:^|\s)type\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i;
const tmp = mkdtempSync(join(tmpdir(), "inline-js-"));
let failures = 0;
let checked = 0;

try {
  for (const file of TEMPLATES) {
    if (!existsSync(file)) {
      console.error(`Missing expected template: ${file}`);
      failures++;
      continue;
    }
    const html = readFileSync(file, "utf8");
    for (const m of html.matchAll(SCRIPT_RE)) {
      const attrs = m[1] || "";
      if (SRC_ATTR_RE.test(attrs)) continue;
      const typeMatch = attrs.match(TYPE_ATTR_RE);
      const type = typeMatch ? (typeMatch[1] ?? typeMatch[2] ?? typeMatch[3]) : "";
      if (type && !/^(module$|text\/javascript)/i.test(type)) continue;
      const code = m[2];
      // Liquid interpolations inside JS can't be parsed as-is; skip those
      // blocks (none exist today).
      if (code.includes("{{") || code.includes("{%")) continue;
      const ext = /^module$/i.test(type) ? ".mjs" : ".js";
      const path = join(tmp, `block-${checked}${ext}`);
      writeFileSync(path, code);
      const line = html.slice(0, m.index).split("\n").length;
      const r = spawnSync(process.execPath, ["--check", path], {
        encoding: "utf8",
      });
      checked++;
      if (r.status !== 0) {
        failures++;
        console.error(`${file}:${line} — inline <script> has a syntax error:`);
        console.error(r.error?.message || r.stderr);
      }
    }
  }
} finally {
  rmSync(tmp, { recursive: true, force: true });
}

// Fail when an HTML file exists that TEMPLATES doesn't cover. Dot-directories
// (tool state, .git) are skipped wholesale, plus the build output, deps, and
// sibling-project dirs that never contain site templates.
const SKIP_DIRS = new Set(["_site", "node_modules", "_plan", "felsefe-soyagaci"]);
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
const covered = new Set(TEMPLATES);
for (const file of htmlTemplates(ROOT)) {
  if (!covered.has(file)) {
    console.error(
      `HTML template missing from the inline-JS check (add it to TEMPLATES in scripts/check-inline-js.mjs): ${relative(ROOT, file)}`
    );
    failures++;
  }
}

if (failures) process.exit(1);
console.log(`Inline JS OK (${checked} blocks checked)`);
