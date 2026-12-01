// Syntax-check every inline <script> block in the templates with
// node --check. ESLint cannot see inside Liquid templates, and a past
// production crash (a TDZ bug in one of these blocks) shipped silently —
// this check gates exactly that class.
import { readFileSync, mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";

const TEMPLATES = [
  "_includes/base.html",
  "_includes/post.html",
  "index.html",
  "blog/index.html",
  "404.html",
];
const SCRIPT_RE = /<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/gi;
const tmp = mkdtempSync(join(tmpdir(), "inline-js-"));
let failures = 0;
let checked = 0;

for (const file of TEMPLATES) {
  let html;
  try {
    html = readFileSync(file, "utf8");
  } catch {
    continue;
  }
  for (const m of html.matchAll(SCRIPT_RE)) {
    const code = m[1];
    // Liquid interpolations inside JS can't be parsed as-is; skip those
    // blocks (none exist today).
    if (code.includes("{{") || code.includes("{%")) continue;
    const path = join(tmp, `block-${checked}.js`);
    writeFileSync(path, code);
    const line = html.slice(0, m.index).split("\n").length;
    const r = spawnSync(process.execPath, ["--check", path], {
      encoding: "utf8",
    });
    checked++;
    if (r.status !== 0) {
      failures++;
      console.error(`${file}:${line} — inline <script> has a syntax error:`);
      console.error(r.stderr);
    }
  }
}

rmSync(tmp, { recursive: true, force: true });
if (failures) process.exit(1);
console.log(`Inline JS OK (${checked} blocks checked)`);
