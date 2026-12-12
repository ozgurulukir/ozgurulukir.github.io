// Pure inline-<script> rules for site templates: given one template's HTML,
// return the 1-based line numbers of every executable inline <script> tag in
// document order. scripts/check-no-inline-js.mjs owns the source-tree walk,
// message formatting, and exit code; this module owns the tag and attribute
// rules so they can be pinned directly (tests/no-inline-js.test.js).

// HTML parsers ignore a self-closing slash on <script/> and tolerate
// whitespace or attribute-like junk between an end tag's name and its
// bracket (</script >, </script bar>), so the pattern matches those variants
// too while requiring an HTML5 tag-name delimiter (ASCII whitespace, "/", or
// ">") so custom elements like <script-widget> are not matched. (Keep the
// closing-tag shape verbatim: narrowing it trips CodeQL's js/bad-tag-filter
// check. Input is author-controlled site templates, so polynomial backtracking
// on unclosed <script> is an accepted trade-off.)
const SCRIPT_RE = /<script(?=[ \t\n\f\r/>])([^>]*)>([\s\S]*?)<\/script[^>]*>/gi;

// Opening tags only — the pair matcher above requires a close tag, but HTML
// parsers run an unterminated <script> to end of file and execute it. The
// unclosed-script check counts openings with the same tag-name delimiter
// rule and flags the surplus.
const SCRIPT_OPEN_RE = /<script(?=[ \t\n\f\r/>])[^>]*>/gi;

// Fail-closed allowlist of non-JS data blocks that may live inline in
// templates. Everything else — bare <script>, type="", type="module", every
// WHATWG JavaScript MIME type (text/javascript, application/javascript, …),
// and unknown/typo'd types — is rejected so browser JS stays in js/.
const ALLOWED_INLINE_TYPES = new Set([
  "application/ld+json",
  "importmap",
  "speculationrules",
]);

// HTML5 ASCII whitespace (TAB, LF, FF, CR, SPACE). Using \s would treat
// non-ASCII whitespace like NBSP (\u00A0) or \v as attribute separators even
// though browsers keep them inside the attribute name (e.g. \u00A0src).
const ASCII_WS_RE = /[ \t\n\f\r]/;
const ASCII_WS_OR_SLASH_RE = /[ \t\n\f\r/]/;
const ATTR_NAME_END_RE = /[ \t\n\f\r=/>]/;
const UNQUOTED_VAL_END_RE = /[ \t\n\f\r>]/;
const ASCII_WS_TRIM_RE = /^[ \t\n\f\r]+|[ \t\n\f\r]+$/g;

// Linear quote-aware attribute scan over the opening tag's attribute slice.
// Follows HTML5's ASCII-whitespace, leading-=, and first-attribute-wins rules,
// avoiding regex matches inside quoted values (e.g. title="x src=y").
function parseAttrs(raw) {
  const attrs = new Map();
  let i = 0;
  const n = raw.length;
  while (i < n) {
    while (i < n && ASCII_WS_OR_SLASH_RE.test(raw[i])) i++;
    if (i >= n) break;
    const nameStart = i;
    // HTML5 §13.2.5.32: a leading "=" before an attribute name begins the
    // attribute name itself rather than acting as a value separator.
    if (raw[i] === "=") i++;
    while (i < n && !ATTR_NAME_END_RE.test(raw[i])) i++;
    const name = raw.slice(nameStart, i).toLowerCase();
    while (i < n && ASCII_WS_RE.test(raw[i])) i++;
    let value = "";
    if (raw[i] === "=") {
      i++;
      while (i < n && ASCII_WS_RE.test(raw[i])) i++;
      if (raw[i] === '"' || raw[i] === "'") {
        const quote = raw[i++];
        const valStart = i;
        while (i < n && raw[i] !== quote) i++;
        value = raw.slice(valStart, i);
        if (i < n) i++;
      } else {
        const valStart = i;
        while (i < n && !UNQUOTED_VAL_END_RE.test(raw[i])) i++;
        value = raw.slice(valStart, i);
      }
    }
    if (name && !attrs.has(name)) attrs.set(name, value);
  }
  return attrs;
}

export function findInlineScripts(html) {
  const lines = [];
  const pairs = [...html.matchAll(SCRIPT_RE)];
  for (const m of pairs) {
    const attrs = parseAttrs(m[1] || "");
    const src = attrs.get("src");
    if (src !== undefined && src.trim() !== "") continue;
    const type = attrs.get("type")?.replace(ASCII_WS_TRIM_RE, "").toLowerCase();
    if (type !== undefined && ALLOWED_INLINE_TYPES.has(type)) continue;
    lines.push(html.slice(0, m.index).split("\n").length);
  }
  // More opening tags than matched pairs means one <script> never closes.
  // The pair walk above can't see it (its pattern needs </script>), yet the
  // browser executes the tag's content to end of file — so the template
  // must fail here. Script content is raw text, so openings inside a
  // matched pair's span (a literal "<script>" in a JSON-LD value, say) are
  // not tags; walk openings against the ordered pair spans and flag the
  // first one no pair claims.
  let p = 0;
  for (const m of html.matchAll(SCRIPT_OPEN_RE)) {
    while (p < pairs.length && pairs[p].index + pairs[p][0].length <= m.index) p++;
    if (p < pairs.length && m.index >= pairs[p].index) continue;
    lines.push(html.slice(0, m.index).split("\n").length);
    break;
  }
  return lines.sort((a, b) => a - b);
}
