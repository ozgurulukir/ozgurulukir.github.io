import { test } from "node:test";
import assert from "node:assert/strict";
import { CHROME, SUPPORTED_LANGS, chromeText, isTr } from "../lib/lang.js";

test("the supported set is exactly tr and en", () => {
  assert.deepEqual([...SUPPORTED_LANGS].sort(), ["en", "tr"]);
  // frontmatter.js validates against this set, so it must accept both.
  assert.deepEqual(SUPPORTED_LANGS.has("tr"), true);
  assert.deepEqual(SUPPORTED_LANGS.has("en"), true);
});

test("isTr is true for tr only", () => {
  assert.equal(isTr("tr"), true);
});

test("isTr is false for en and locale-refined forms", () => {
  // The decision is tr-vs-everything-else: en-US must render English
  // strings, not fall into the Turkish branch.
  assert.equal(isTr("en"), false);
  assert.equal(isTr("en-US"), false);
});

test("isTr is false for missing or empty values", () => {
  assert.equal(isTr(undefined), false);
  assert.equal(isTr(""), false);
});

test("chrome tables carry every key in both languages", () => {
  // The header promise of lib/lang.js is that a third language touches one
  // file — which only holds if a key missed in one dictionary is a loud
  // failure here, not a silent en fallback on tr pages.
  for (const key of Object.keys(CHROME.en)) {
    assert.equal(typeof CHROME.tr[key], "string", key);
    if (key !== "latinExtFontUrl") {
      // The one deliberate empty value: en pages preload no latin-ext font.
      assert.ok(CHROME.en[key].length > 0, `en ${key}`);
      assert.ok(CHROME.tr[key].length > 0, `tr ${key}`);
    }
  }
  assert.equal(Object.keys(CHROME.tr).length, Object.keys(CHROME.en).length);
});

test("chromeText throws on an unknown key", () => {
  // Fail the build rather than render the key name into the page.
  assert.throws(() => chromeText("nope", "en"), /unknown key "nope"/);
  assert.throws(() => chromeText("nope", "tr"), /unknown key "nope"/);
});

test("chromeText falls back to en for unknown languages", () => {
  // en-US is the input that distinguishes the tr-vs-everything-else maps
  // (the same trick tests/post-date.test.js uses).
  assert.equal(chromeText("backToTop", "en-US"), "Back to top");
  assert.equal(chromeText("backToTop", "fr"), "Back to top");
  assert.equal(chromeText("backToTop"), "Back to top");
});
