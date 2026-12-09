import { test } from "node:test";
import assert from "node:assert/strict";
import { SUPPORTED_LANGS, isTr } from "../lib/lang.js";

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
