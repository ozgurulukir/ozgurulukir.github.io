// The CLI contract of scripts/check-links.mjs: which files it walks, how
// failures are named, and the exit codes. lib/internal-links.js owns the
// resolution rules (tested there); this suite pins the gate around them —
// a refactor that silently shrinks the walk, drops a file type, or loses
// the nonzero exit would otherwise stay green while a broken site deploys.
// Each case runs the real script over a tiny fixture tree via the
// CHECK_LINKS_SITE override (no Eleventy build, no _site dependency).
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const SCRIPT = fileURLToPath(
  new URL("../scripts/check-links.mjs", import.meta.url)
);

function runIn(siteDir) {
  return spawnSync(process.execPath, [SCRIPT], {
    env: { ...process.env, CHECK_LINKS_SITE: siteDir },
    encoding: "utf8",
  });
}

function fixture(t, name) {
  const dir = mkdtempSync(join(tmpdir(), `link-check-${name}-`));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

test("a broken page and stylesheet are reported by name and fail the run", (t) => {
  const site = fixture(t, "broken");
  mkdirSync(join(site, "blog"), { recursive: true });
  // One missing page ref, one root escape, one ref whose decoded form holds
  // a null byte (statSync must answer "missing", not crash the walk), and a
  // stylesheet url() whose font does not exist — pinning that the walk
  // covers .css and reports it with the same rules as .html.
  writeFileSync(
    join(site, "blog", "post.html"),
    '<a href="/gone">dead</a> <a href="/..%2fsecret">escape</a> <a href="/%00">nul</a>'
  );
  writeFileSync(
    join(site, "style.css"),
    '@font-face { src: url("/fonts/gone.woff2"); }'
  );

  const result = runIn(site);
  assert.equal(result.status, 1);
  assert.match(result.stderr, /Link check failed \(4\)/);
  assert.match(
    result.stderr,
    /^ {2}blog\/post\.html: broken internal link \/gone$/m
  );
  assert.match(
    result.stderr,
    /^ {2}blog\/post\.html: \/..%2fsecret escapes _site$/m
  );
  assert.match(
    result.stderr,
    /^ {2}blog\/post\.html: broken internal link \/%00$/m
  );
  assert.match(
    result.stderr,
    /^ {2}style\.css: broken internal link \/fonts\/gone\.woff2$/m
  );
  assert.ok(!result.stderr.includes("Error:"), "no raw stack traces");
});

test("a consistent site passes and counts every resolved ref", (t) => {
  const site = fixture(t, "clean");
  writeFileSync(
    join(site, "index.html"),
    '<a href="/about/">about</a><img src="/img/logo.png" alt="">'
  );
  mkdirSync(join(site, "about"), { recursive: true });
  writeFileSync(join(site, "about", "index.html"), '<a href="/">home</a>');
  mkdirSync(join(site, "img"), { recursive: true });
  writeFileSync(join(site, "img", "logo.png"), "");
  writeFileSync(
    join(site, "style.css"),
    '.hero { background-image: url("/img/logo.png"); }'
  );

  const result = runIn(site);
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /^Link check OK \(4 internal links resolved\)$/m);
});

test("a missing build output fails with the build hint", () => {
  const missing = join(tmpdir(), "link-check-missing-" + Date.now());
  const result = runIn(missing);
  assert.equal(result.status, 1);
  assert.match(result.stderr, /does not exist/);
  assert.match(result.stderr, /npm run build/);
  // An uncaught readdirSync ENOENT would also exit 1 with the hint already
  // printed — the missing stack trace is what pins the guarded branch.
  assert.ok(!result.stderr.includes("Error:"), "no raw stack traces");
});
