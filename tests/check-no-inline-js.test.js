// The CLI contract of scripts/check-no-inline-js.mjs: the source-tree walk,
// the failure line format, and the exit codes. lib/no-inline-js.js owns the
// detection rules (tested there); this suite pins the gate around them — a
// walk or filter break would scan nothing and still print OK (the guard
// dead but green), and a lost exit code would let inline JS through CI.
// The real-tree case runs the script as CI does; the failure case runs it
// over a tiny fixture via the CHECK_NO_INLINE_JS_ROOT override.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const SCRIPT = fileURLToPath(
  new URL("../scripts/check-no-inline-js.mjs", import.meta.url)
);

function runIn(rootDir) {
  // The real-tree case blanks the override so a developer-exported
  // CHECK_NO_INLINE_JS_ROOT can't redirect the walk (visible false failure).
  const env = rootDir
    ? { ...process.env, CHECK_NO_INLINE_JS_ROOT: rootDir }
    : { ...process.env, CHECK_NO_INLINE_JS_ROOT: "" };
  return spawnSync(process.execPath, [SCRIPT], { env, encoding: "utf8" });
}

test("the real source tree passes with every template scanned", () => {
  const result = runIn();
  assert.equal(result.status, 0, result.stderr);
  const match = result.stdout.match(/No inline JS OK \((\d+) templates scanned\)/);
  assert.ok(match, "success line format");
  // Floor over the current tree (root templates, includes, liquid
  // generators): a walk or filter break scans zero files and would still
  // say OK — the count is what catches a dead guard.
  assert.ok(Number(match[1]) >= 8, `only ${match[1]} templates scanned`);
});

test("an inline script fails the run and is reported by name", (t) => {
  const root = mkdtempSync(join(tmpdir(), "no-inline-js-broken-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  writeFileSync(join(root, "bad.html"), "<p>x</p>\n<script>alert(1)</script>\n");

  const result = runIn(root);
  assert.equal(result.status, 1);
  assert.match(
    result.stderr,
    /^bad\.html:2 — inline <script> is not allowed;/m
  );
  assert.equal(result.stdout, "", "no success line on failure");
});

test("a missing walk root fails with a named message, not a stack trace", () => {
  const root = join(tmpdir(), "no-inline-js-missing-root");
  rmSync(root, { recursive: true, force: true });
  const result = runIn(root);
  assert.equal(result.status, 1);
  assert.match(result.stderr, /does not exist \(check CHECK_NO_INLINE_JS_ROOT\)/m);
  // Same contract as check-links: report by name and exit; never die midway
  // with a stack trace.
  assert.ok(!/^\s+at /m.test(result.stderr), "no stack trace");
});
