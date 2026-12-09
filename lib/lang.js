// One home for the site's content-language convention: the allowed set
// lives here, and so does the tr-vs-everything-else decision that post
// dates, reading time, and template conditionals apply. Adding a third
// language means touching this set and the per-language string tables —
// not a scatter of `lang === "tr"` comparisons kept in sync by comments.
export const SUPPORTED_LANGS = new Set(["tr", "en"]);

// Post strings branch on tr-vs-everything-else (not en-vs-everything-else):
// an unknown value renders the English string rather than a mixed one.
// tests/post-date.test.js pins the behavior with en-US, the one input that
// distinguishes the two maps.
export function isTr(lang) {
  return lang === "tr";
}
