import { test } from "node:test";
import assert from "node:assert/strict";
import { validateFrontmatter } from "../lib/frontmatter.js";

const post = (data) => ({ inputPath: "./_posts/test.md", data });
const valid = {
  title: "A title",
  date: new Date("2024-01-01T00:00:00Z"),
  lang: "en",
  description: "A description",
};

test("a complete post does not throw", () => {
  assert.doesNotThrow(() => validateFrontmatter(post(valid)));
});

test("each missing required field is reported by name, with the post path", () => {
  for (const field of ["title", "date", "lang", "description"]) {
    assert.throws(
      () => validateFrontmatter(post({ ...valid, [field]: undefined })),
      (err) =>
        err.message.includes(`missing or empty \`${field}\``) &&
        err.message.includes("./_posts/test.md"),
      `expected an error naming \`${field}\``
    );
  }
});

test("blank-string fields are rejected like missing ones", () => {
  assert.throws(
    () => validateFrontmatter(post({ ...valid, title: "   " })),
    /missing or empty `title`/
  );
  assert.throws(
    () => validateFrontmatter(post({ ...valid, description: "" })),
    /missing or empty `description`/
  );
});

test("a typo'd lang is rejected and the message names the allowed values", () => {
  assert.throws(
    () => validateFrontmatter(post({ ...valid, lang: "tur" })),
    /`lang` must be one of tr, en[\s\S]*"tur"/
  );
  // matching is exact, not case-insensitive: "EN" must fail the build too
  assert.throws(() => validateFrontmatter(post({ ...valid, lang: "EN" })), /`lang` must be/);
});

test("an invalid Date object is rejected", () => {
  assert.throws(
    () => validateFrontmatter(post({ ...valid, date: new Date("not-a-date") })),
    /`date` is not a valid date/
  );
});

test("a plain string date is plausible (Eleventy parses strings itself)", () => {
  assert.doesNotThrow(() =>
    validateFrontmatter(post({ ...valid, date: "2024-03-01", lang: "tr" }))
  );
});

test("luxon-like date objects are judged by their isValid flag", () => {
  assert.doesNotThrow(() =>
    validateFrontmatter(post({ ...valid, date: { isValid: true } }))
  );
  assert.throws(
    () => validateFrontmatter(post({ ...valid, date: { isValid: false } })),
    /`date` is not a valid date/
  );
});

test("all problems in one post accumulate into a single thrown message", () => {
  assert.throws(
    () =>
      validateFrontmatter(
        post({ lang: "fr", description: "A description", date: new Date("nope") })
      ),
    (err) =>
      err.message.includes("missing or empty `title`") &&
      err.message.includes("`lang` must be one of tr, en") &&
      err.message.includes("`date` is not a valid date") &&
      err.message.includes("./_posts/test.md")
  );
});
