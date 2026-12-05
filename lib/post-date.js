// Post dates render in the post's language: a Turkish post shows
// "2 Kas 2026", an English post if the blog ever adds one shows
// "Nov 2, 2026" — the same tr/en rule the reading-time label follows.
// Dates arrive as date-only YAML (parsed as UTC midnight), so formatting
// in UTC keeps the calendar day stable on any build machine's timezone.
import { DateTime } from "luxon";

export function formatPostDate(date, lang = "en-US") {
  return DateTime.fromJSDate(date, { zone: "utc" })
    .setLocale(lang === "tr" ? "tr" : "en-US")
    .toLocaleString(DateTime.DATE_MED);
}
