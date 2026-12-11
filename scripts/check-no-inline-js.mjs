// Templates carry no inline <script>: all browser JS lives in js/, where ESLint
// lints every shipped file semantically. The tag and attribute rules live in
// lib/no-inline-js.js and are tested there; this script owns the source-tree
// walk, message formatting, and exit code. Walks the source tree, not the built
// output — check-links.mjs is the built-tree check.
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join, relative, resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { findInlineScripts } from "../lib/no-inline-js.js";

// CHECK_NO_INLINE_JS_ROOT overrides the walk root wholesale (an empty value
// means default — the fixture suite forces the default path exactly that
// way), so the CLI contract (walk, message format, exit codes) can be
// exercised against small fixture trees by tests/check-no-inline-js.test.js.
// Unset in normal use and CI: the default is the repo root this script
// lives in.
const ROOT = process.env.CHECK_NO_INLINE_JS_ROOT
  ? resolve(process.env.CHECK_NO_INLINE_JS_ROOT)
  : resolve(dirname(fileURLToPath(import.meta.url)), "..");

// An active override is announced so a stale fixture export can't silently
// redirect a real check (an empty value means default by design — the
// fixture suite forces the default path exactly that way).
if (process.env.CHECK_NO_INLINE_JS_ROOT) {
  console.error(`check-no-inline-js: CHECK_NO_INLINE_JS_ROOT override active: ${ROOT}`);
}

// The default root is this repo and cannot be missing, so this guard only
// serves the override-misuse path — and like check-links, the gate reports
// by name and exits; it never dies midway with a stack trace.
if (!existsSync(ROOT)) {
  console.error(`Inline-JS check failed: ${ROOT} does not exist (check CHECK_NO_INLINE_JS_ROOT)`);
  process.exit(1);
}
// Source tree only: build output, deps, planning notes, and the sibling
// felsefe-soyagaci checkout never contain site templates. Dot-dirs are local
// tool state, skipped wholesale.
const SKIP_DIRS = new Set(["_site", "node_modules", "_plan", "felsefe-soyagaci"]);

function* templateFiles(dir) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const name = entry.name;
    if (name.startsWith(".")) continue;
    const path = join(dir, name);
    if (entry.isDirectory()) {
      if (!SKIP_DIRS.has(name)) yield* templateFiles(path);
    } else if (
      entry.isFile() &&
      (name.endsWith(".html") || name.endsWith(".liquid"))
    ) {
      yield path;
    }
  }
}

let scanned = 0;
let failures = 0;

for (const file of templateFiles(ROOT)) {
  scanned++;
  const html = readFileSync(file, "utf8");
  for (const line of findInlineScripts(html)) {
    failures++;
    console.error(
      `${relative(ROOT, file)}:${line} — inline <script> is not allowed; ` +
        `move the code to js/ and load it with <script src="/js/…" defer> (see js/copy.js)`
    );
  }
}

if (failures) process.exit(1);
console.log(`No inline JS OK (${scanned} templates scanned)`);
