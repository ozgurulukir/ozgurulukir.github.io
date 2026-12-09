// Post dates render in the post's language: a Turkish post shows
// "2 Kas 2026", an English post if the blog ever adds one shows
// "Nov 2, 2026" — the same tr/en rule the reading-time label follows.
// Dates arrive as date-only YAML (parsed as UTC midnight), so formatting
// in UTC keeps the calendar day stable on any build machine's timezone.
import { isTr } from "./lang.js";
import { DateTime } from "luxon";

export function formatPostDate(date, lang = "en") {
  return DateTime.fromJSDate(date, { zone: "utc" })
    .setLocale(isTr(lang) ? "tr" : "en")
    .toLocaleString(DateTime.DATE_MED);
}

// Machine-readable shapes for <time datetime>, sitemap <lastmod>, and the
// Atom timestamps. toISOString always renders in UTC, so a date-only post
// date (UTC midnight) slices to the same calendar day everywhere — local
// getters (getFullYear and friends) would shift it by a day on machines
// ahead of or behind UTC. The exact `…THH:MM:SS.mmmZ` Atom shape is pinned
// by tests/post-date.test.js.
export function isoDate(date) {
  return date.toISOString().slice(0, 10);
}

export function isoDateTime(date) {
  return date.toISOString();
}
