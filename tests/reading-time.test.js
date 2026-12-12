import { test } from "node:test";
import assert from "node:assert/strict";
import {
  calculateReadingTime,
  readingTimeAria,
} from "../lib/reading-time.js";

const words = (n) => Array.from({ length: n }, (_, i) => `w${i}`).join(" ");

test("a word spanning a tag boundary stays one word at the 200-word edge (#22)", () => {
  // "w199<br>!" must count as ONE word — #22 deliberately preserved the
  // regex behavior of keeping words intact across tags. An implementation
  // that strips/splits at '<' counts 201 words and returns "2 min read".
  assert.equal(calculateReadingTime(`${words(200)}<br>!`, "en"), "1 min read");
});

test("tag-heavy content counts identically to its tag-free equivalent", () => {
  // 500 words wrapped in tags with newlines between paragraphs (what
  // markdown actually renders). Tags must neither count nor break words.
  const tagged = Array.from({ length: 250 }, () => "<p>lorem ipsum</p>").join("\n");
  const plain = "lorem ipsum\n".repeat(250);
  assert.equal(calculateReadingTime(tagged, "en"), "3 min read");
  assert.equal(calculateReadingTime(plain, "en"), "3 min read");
});

test("200 wpm boundary: exactly 200 words is 1 min, 201 is 2", () => {
  assert.equal(calculateReadingTime(words(200), "en"), "1 min read");
  assert.equal(calculateReadingTime(words(201), "en"), "2 min read");
  assert.equal(calculateReadingTime(words(200)), "1 min read"); // lang defaults to en
});

test("short posts clamp to one minute", () => {
  assert.equal(calculateReadingTime("just a few words here", "en"), "1 min read");
});

test("empty content clamps to one minute in both locales", () => {
  assert.equal(calculateReadingTime("", "en"), "1 min read");
  assert.equal(calculateReadingTime("", "tr"), "1 dk okuma");
  // whitespace-only takes the scanner path (0 words → clamp), not the falsy short-circuit
  assert.equal(calculateReadingTime("   ", "en"), "1 min read");
});

test("non-empty Turkish content uses the dk okuma suffix", () => {
  assert.equal(calculateReadingTime(words(300), "tr"), "2 dk okuma");
});

test("the tr aria label prefixes the Turkish reading-time string", () => {
  assert.equal(
    readingTimeAria(words(300), "tr"),
    "Tahmini okuma süresi: 2 dk okuma"
  );
});

test("the en aria label is the default", () => {
  assert.equal(
    readingTimeAria(words(200)),
    "Estimated reading time: 1 min read"
  );
});

test("empty content keeps the one-minute clamp in the aria label", () => {
  assert.equal(readingTimeAria("", "tr"), "Tahmini okuma süresi: 1 dk okuma");
});

test("sr-only hint spans never count toward the estimate", () => {
  // Boundary-crossing on purpose: 197 prose words plus the 4-word
  // "(opens in new tab)" hint sits on the 200-wpm line — before the strip
  // the hint pushed this to 2 min, so a low-word "hint doesn't change the
  // count" test would have passed both before and after.
  const prose = words(197);
  const hint =
    '<a href="https://example.com" target="_blank" rel="noopener noreferrer">x<span class="sr-only">(opens in new tab)</span></a>';
  assert.equal(calculateReadingTime(`${prose} ${hint}`, "en"), "1 min read");
  // Control proving the boundary is live: the same hint text as real prose
  // does cross into the second minute.
  assert.equal(calculateReadingTime(`${prose} opens in new tab`, "en"), "2 min read");
  // The strip covers the aria label too (same calculation underneath).
  assert.match(readingTimeAria(`${prose} ${hint}`, "en"), /1 min read/);
});

test("a hint span before trailing prose keeps the window aligned", () => {
  // The end-placed hint above passes even if the scanner walks the original
  // content with stripped offsets — the shift only bites when more prose
  // follows the span. Here the aligned scan sees 197 prose words + the
  // link's own text + 3 tail words = 201 words (2 min); the shifted scan
  // reads a window that ends inside the span's opening tag, drops the tail
  // words, and lands on 198 (1 min) — under the real answer.
  const prose = words(197);
  const hint =
    '<a href="https://example.com" target="_blank" rel="noopener noreferrer">x<span class="sr-only">(opens in new tab)</span></a>';
  assert.equal(
    calculateReadingTime(`${prose} ${hint} alpha beta gamma`, "en"),
    "2 min read"
  );
});
