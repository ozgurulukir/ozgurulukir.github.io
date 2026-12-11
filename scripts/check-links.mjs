// Every internal href/src in the built pages and every url() target in the
// built stylesheets must resolve to a file in _site/. Catches broken internal
// links and asset references (renamed slugs, moved or dropped fonts and
// images) before deploy. The resolution rules live in lib/internal-links.js
// and are tested there; this script owns the _site walk, message formatting,
// and the exit code. Zero-dep.
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { scanCssRefs, scanInternalRefs } from "../lib/internal-links.js";

// CHECK_LINKS_SITE overrides the site root wholesale (an empty value means
// default — the fixture suite forces the default path exactly that way), so
// the CLI contract (walk, message formats, exit codes) can be exercised
// against small fixture trees by tests/check-links.test.js. Unset in normal
// use and CI: the default is the sibling _site/ this script lives next to.
const SITE = process.env.CHECK_LINKS_SITE
  ? resolve(process.env.CHECK_LINKS_SITE)
  : resolve(fileURLToPath(new URL("../_site", import.meta.url)));

// An active override is announced so a stale fixture export can't silently
// redirect a real check (an empty value means default by design — the
// fixture suite forces the default path exactly that way).
if (process.env.CHECK_LINKS_SITE) {
  console.error(`check-links: CHECK_LINKS_SITE override active: ${SITE}`);
}

if (!existsSync(SITE)) {
  console.error(`Link check failed: ${SITE} does not exist (run \`npm run build\` first)`);
  process.exit(1);
}

function* refFiles(dir) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) yield* refFiles(p);
    else if (name.endsWith(".html") || name.endsWith(".css")) yield p;
  }
}

// "Does this site-relative path exist as a file" — a stat error other than a
// missing entry (a null byte surviving decodeURIComponent, odd permissions)
// answers "missing" too: the gate reports broken refs by name, it never dies
// midway with a stack trace.
function isFile(p) {
  try {
    return statSync(join(SITE, p), { throwIfNoEntry: false })?.isFile();
  } catch {
    return false;
  }
}

const failures = [];
let checked = 0;

for (const file of refFiles(SITE)) {
  const filePath = relative(SITE, file).split(sep).join("/");
  const isCss = filePath.endsWith(".css");
  const result = isCss
    ? scanCssRefs(
        readFileSync(file, "utf8"),
        // url() resolves against the stylesheet's own directory.
        filePath,
        isFile
      )
    : scanInternalRefs(
        readFileSync(file, "utf8"),
        // Relative URLs resolve against the page's own directory, not site root.
        filePath,
        isFile
      );
  checked += result.checked;
  for (const { ref, reason } of result.failures) {
    failures.push(
      reason === "escape"
        ? `${filePath}: ${ref} escapes _site`
        : `${filePath}: broken internal link ${ref}`
    );
  }
}

if (failures.length) {
  console.error(
    `Link check failed (${failures.length}):\n  ` + failures.join("\n  ")
  );
  process.exit(1);
}
console.log(`Link check OK (${checked} internal links resolved)`);
