// Frontmatter guard: fail the build when a post would render broken — a
// missing title renders an empty h1, a typo'd lang silently renders the
// English strings, a missing date silently falls back to the file date.
import { SUPPORTED_LANGS } from "./lang.js";

const REQUIRED_FRONTMATTER = ["title", "date", "lang", "description"];

function isBlank(v) {
  return (
    v === undefined ||
    v === null ||
    (typeof v === "string" && v.trim() === "")
  );
}

// Dates arrive as JS Date (unquoted YAML), plain strings (Eleventy parses
// and rejects malformed ones itself), or luxon DateTime (isValid is a
// boolean property on it).
function isPlausibleDate(v) {
  if (v instanceof Date) return !Number.isNaN(v.valueOf());
  if (typeof v?.isValid === "boolean") return v.isValid;
  return typeof v === "string";
}

export function validateFrontmatter(post) {
  const d = post.data;
  const errors = [];
  for (const field of REQUIRED_FRONTMATTER) {
    if (isBlank(d[field])) errors.push(`missing or empty \`${field}\``);
  }
  if (!isBlank(d.lang) && !SUPPORTED_LANGS.has(d.lang)) {
    errors.push(
      `\`lang\` must be one of ${[...SUPPORTED_LANGS].join(", ")} — got ` +
        `${JSON.stringify(d.lang)} (a typo silently renders English strings)`
    );
  }
  if (!isBlank(d.date) && !isPlausibleDate(d.date)) {
    errors.push("`date` is not a valid date");
  }
  if (errors.length) {
    throw new Error(
      `Frontmatter validation failed for ${post.inputPath}:\n` +
        errors.map((e) => `  - ${e}`).join("\n")
    );
  }
}
