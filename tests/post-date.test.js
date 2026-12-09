import { test } from "node:test";
import assert from "node:assert/strict";
import { formatPostDate, isoDate, isoDateTime } from "../lib/post-date.js";

test("a tr post renders the Turkish DATE_MED form", () => {
  // January is deliberate: Turkish "Oca" differs from English "Jan",
  // whereas March reads "Mar" in both locales and would prove nothing.
  assert.equal(formatPostDate(new Date("2024-01-15"), "tr"), "15 Oca 2024");
});

test("an en post renders the English DATE_MED form", () => {
  assert.equal(formatPostDate(new Date("2024-01-15"), "en"), "Jan 15, 2024");
});

test("lang defaults to the English form", () => {
  assert.equal(formatPostDate(new Date("2024-01-15")), "Jan 15, 2024");
});

test("legacy locale strings like en-US still render the English form", () => {
  // The map is tr-vs-everything-else (lib/lang.js isTr). A plausible future
  // flip is an en-only whitelist defaulting to tr (every post today is tr,
  // so only the first English post would expose it) — en-US is the one input
  // that distinguishes the two maps and fails this test.
  assert.equal(formatPostDate(new Date("2024-01-15"), "en-US"), "Jan 15, 2024");
});

test("isoDate slices a date-only UTC-midnight date to the same day", () => {
  assert.equal(isoDate(new Date("2026-11-02")), "2026-11-02");
});

test("isoDate renders in UTC, so a late-UTC time keeps its calendar day", () => {
  // 22:00 UTC is already the next calendar day in any timezone ahead of UTC
  // (including the build machines this repo is built on). Local getters
  // would render 2026-11-03 here; the UTC contract is the point.
  assert.equal(isoDate(new Date(Date.UTC(2026, 10, 2, 22, 0))), "2026-11-02");
});

test("isoDateTime renders the exact Atom shape with milliseconds and Z", () => {
  assert.equal(isoDateTime(new Date("2026-11-02")), "2026-11-02T00:00:00.000Z");
});
