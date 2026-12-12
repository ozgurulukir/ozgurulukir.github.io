// Reading-time estimate shown on every post and every blog-list entry:
// char-scan word counter, 200 wpm, clamped to at least one minute,
// localized en/tr.
import { isTr } from "./lang.js";

// Screen-reader-only spans are interaction chrome, not prose: the only
// producer is the external-link hint (lib/markdown-overrides.js), whose
// "(opens in new tab)" would otherwise add ~4 words per external link to a
// published estimate. Stripped by exact producer shape — the payload is
// escaped text and can carry no nested tags.
const SR_ONLY_SPAN_RE = /<span class="sr-only">[^<]*<\/span>/g;

export function calculateReadingTime(content, lang = "en") {
  if (!content) {
    return isTr(lang) ? "1 dk okuma" : "1 min read";
  }

  const prose = content.replace(SR_ONLY_SPAN_RE, "");
  let wordCount = 0;
  let inTag = false;
  let inWord = false;

  for (let i = 0; i < prose.length; i++) {
    // Scan the stripped prose, not the original content: the strip removes
    // characters, so indexing content with prose offsets reads shifted
    // characters (and off-the-end NaNs) whenever a hint span sits before
    // more prose.
    const code = prose.charCodeAt(i);
    if (code === 60) { // '<'
      // Keep any in-progress word intact across tags: the previous regex
      // filter (`replace(/<[^>]*>/g, "")`) concatenated words separated only
      // by tags (e.g. "word.<br>Word"), so splitting at '<' would change the
      // published reading-time output. See #22.
      inTag = true;
    } else if (code === 62) { // '>'
      inTag = false;
    } else if (!inTag) {
      if (code <= 32) {
        if (inWord) inWord = false;
      } else {
        if (!inWord) {
          wordCount++;
          inWord = true;
        }
      }
    }
  }

  const mins = Math.max(1, Math.ceil(wordCount / 200));
  return isTr(lang) ? `${mins} dk okuma` : `${mins} min read`;
}

// Localized aria-label sentence for the reading-time badge, so the
// Turkish/English conditional has one home — the same module that owns
// the reading-time string itself, not a re-implementation in the config.
export function readingTimeAria(content, lang = "en") {
  const text = calculateReadingTime(content, lang);
  return isTr(lang)
    ? `Tahmini okuma süresi: ${text}`
    : `Estimated reading time: ${text}`;
}
