// Reading-time estimate shown on every post and every blog-list entry:
// char-scan word counter, 200 wpm, clamped to at least one minute,
// localized en/tr.
export function calculateReadingTime(content, lang = "en") {
  if (!content) {
    return lang === "tr" ? "1 dk okuma" : "1 min read";
  }

  let wordCount = 0;
  let inTag = false;
  let inWord = false;

  for (let i = 0; i < content.length; i++) {
    const code = content.charCodeAt(i);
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
  return lang === "tr" ? `${mins} dk okuma` : `${mins} min read`;
}

// Localized aria-label sentence for the reading-time badge, so the
// Turkish/English conditional has one home — the same module that owns
// the reading-time string itself, not a re-implementation in the config.
export function readingTimeAria(content, lang = "en") {
  const text = calculateReadingTime(content, lang);
  return lang === "tr"
    ? `Tahmini okuma süresi: ${text}`
    : `Estimated reading time: ${text}`;
}
