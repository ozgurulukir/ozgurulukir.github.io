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

const SITE = resolve(fileURLToPath(new URL("../_site", import.meta.url)));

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
        (p) => statSync(join(SITE, p), { throwIfNoEntry: false })?.isFile()
      )
    : scanInternalRefs(
        readFileSync(file, "utf8"),
        // Relative URLs resolve against the page's own directory, not site root.
        filePath,
        (p) => statSync(join(SITE, p), { throwIfNoEntry: false })?.isFile()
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
