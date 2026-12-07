// Every internal href/src in the built site must resolve to a file in
// _site/. Catches broken internal links (renamed slugs, moved assets)
// before deploy. The resolution rules live in lib/internal-links.js and are
// tested there; this script owns the _site walk, message formatting, and
// the exit code. Zero-dep.
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { scanInternalRefs } from "../lib/internal-links.js";

const SITE = resolve(fileURLToPath(new URL("../_site", import.meta.url)));

if (!existsSync(SITE)) {
  console.error(`Link check failed: ${SITE} does not exist (run \`npm run build\` first)`);
  process.exit(1);
}

function* htmlFiles(dir) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) yield* htmlFiles(p);
    else if (name.endsWith(".html")) yield p;
  }
}

const failures = [];
let checked = 0;

for (const file of htmlFiles(SITE)) {
  const pagePath = relative(SITE, file).split(sep).join("/");
  const result = scanInternalRefs(
    readFileSync(file, "utf8"),
    // Relative URLs resolve against the page's own directory, not site root.
    pagePath,
    (p) => statSync(join(SITE, p), { throwIfNoEntry: false })?.isFile()
  );
  checked += result.checked;
  for (const { ref, reason } of result.failures) {
    failures.push(
      reason === "escape"
        ? `${pagePath}: ${ref} escapes _site`
        : `${pagePath}: broken internal link ${ref}`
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
