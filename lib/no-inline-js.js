// Pure inline-<script> rules for site templates: given one template's HTML,
// return the 1-based line numbers of every executable inline <script> tag in
// document order. scripts/check-no-inline-js.mjs owns the source-tree walk,
// message formatting, and exit code; this module owns the tag and attribute
// rules so they can be pinned directly (tests/no-inline-js.test.js).

// HTML parsers ignore a self-closing slash on <script/> and tolerate
// whitespace or attribute-like junk between an end tag's name and its
// bracket (</script >, </script bar>), so the pattern matches those variants
// too. (Keep this shape verbatim: narrowing the closing tag trips CodeQL's
// js/bad-tag-filter check. Input is author-controlled site templates, so
// polynomial backtracking on unclosed <script> is an accepted trade-off.)
const SCRIPT_RE = /<script\b([^>]*)>([\s\S]*?)<\/script[^>]*>/gi;

// Fail-closed allowlist of non-JS data blocks that may live inline in
// templates. Everything else — bare <script>, type="", type="module", every
// WHATWG JavaScript MIME type (text/javascript, application/javascript, …),
// and unknown/typo'd types — is rejected so browser JS stays in js/.
const ALLOWED_INLINE_TYPES = new Set([
  "application/ld+json",
  "importmap",
  "speculationrules",
]);

// Linear quote-aware attribute scan over the opening tag's attribute slice.
// Avoids regex matches inside other quoted attribute values (e.g.
// title="x src=y") and follows HTML5's first-attribute-wins rule.
function parseAttrs(raw) {
  const attrs = new Map();
  let i = 0;
  const n = raw.length;
  while (i < n) {
    while (i < n && /[\s/]/.test(raw[i])) i++;
    if (i >= n) break;
    const nameStart = i;
    while (i < n && !/[\s=/>]/.test(raw[i])) i++;
    const name = raw.slice(nameStart, i).toLowerCase();
    while (i < n && /\s/.test(raw[i])) i++;
    let value = "";
    if (raw[i] === "=") {
      i++;
      while (i < n && /\s/.test(raw[i])) i++;
      if (raw[i] === '"' || raw[i] === "'") {
        const quote = raw[i++];
        const valStart = i;
        while (i < n && raw[i] !== quote) i++;
        value = raw.slice(valStart, i);
        if (i < n) i++;
      } else {
        const valStart = i;
        while (i < n && !/[\s>]/.test(raw[i])) i++;
        value = raw.slice(valStart, i);
      }
    }
    if (name && !attrs.has(name)) attrs.set(name, value);
  }
  return attrs;
}

export function findInlineScripts(html) {
  const lines = [];
  for (const m of html.matchAll(SCRIPT_RE)) {
    const attrs = parseAttrs(m[1] || "");
    const src = attrs.get("src");
    if (src !== undefined && src.trim() !== "") continue;
    const type = attrs.get("type")?.trim().toLowerCase();
    if (type !== undefined && ALLOWED_INLINE_TYPES.has(type)) continue;
    lines.push(html.slice(0, m.index).split("\n").length);
  }
  return lines;
}
