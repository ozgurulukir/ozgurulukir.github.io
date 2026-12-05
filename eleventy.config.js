import { DateTime } from "luxon";
import {
  applyMarkdownOverrides,
  externalIconMarkup,
  stripExternalIconForFeed,
} from "./lib/markdown-overrides.js";
import { calculateReadingTime } from "./lib/reading-time.js";
import { validateFrontmatter } from "./lib/frontmatter.js";

export default function (eleventyConfig) {
  // Bot journal and planning notes are not site content. Root-level markdown
  // is never a page here (all site prose lives in _posts/), so ignore it all
  // rather than denylisting files one by one as notes accumulate. Note *.md
  // matches the input root only; nested note directories are ignored by name.
  eleventyConfig.ignores.add(".Jules");
  eleventyConfig.ignores.add("_plan");
  eleventyConfig.ignores.add(".Enchanter");
  eleventyConfig.ignores.add("*.md");
  // The sibling felsefe-soyagaci checkout may live here locally; its Pages
  // deployment serves the same URL path, so its sources are never built into
  // this site (the link checker and inline-JS walk skip it for the same reason).
  eleventyConfig.ignores.add("felsefe-soyagaci");

  eleventyConfig.addCollection("posts", (collectionApi) => {
    const posts = collectionApi.getFilteredByGlob("_posts/*.md");
    // Runs when something consumes collections.posts (the blog index and
    // feed always do), failing the build before deployment.
    for (const post of posts) validateFrontmatter(post);
    return posts.sort((a, b) => b.date - a.date);
  });

  eleventyConfig.addFilter("postDate", (date) =>
    DateTime.fromJSDate(date, { zone: "utc" })
      .setLocale("en-US")
      .toLocaleString(DateTime.DATE_MED)
  );

  eleventyConfig.addFilter(
    "isoDate",
    (date) => date.toISOString().slice(0, 10)
  );

  eleventyConfig.addFilter(
    "isoDateTime",
    (date) => date.toISOString()
  );

  eleventyConfig.addFilter("readingTime", (content, lang = "en") =>
    calculateReadingTime(content, lang)
  );

  // Localized aria-label for the reading-time badge, so the Turkish/English
  // conditional lives in one place instead of being pasted into both
  // templates that show a reading time.
  eleventyConfig.addFilter("readingTimeAria", (content, lang = "en") => {
    const text = calculateReadingTime(content, lang);
    return lang === "tr"
      ? `Tahmini okuma süresi: ${text}`
      : `Estimated reading time: ${text}`;
  });

  eleventyConfig.addPassthroughCopy("style.css");
  eleventyConfig.addPassthroughCopy("favicon.svg");
  eleventyConfig.addPassthroughCopy("fonts");
  eleventyConfig.addPassthroughCopy("img");
  eleventyConfig.addPassthroughCopy("js");

  // The icon adapter, the feed stripper, and the renderer rules that use
  // them live in lib/markdown-overrides.js (tested against markdown-it
  // directly); the config only wires them into Eleventy.
  eleventyConfig.addShortcode("externalIcon", (srText) =>
    externalIconMarkup(srText)
  );

  eleventyConfig.addFilter("feedContent", (html) =>
    stripExternalIconForFeed(html)
  );

  eleventyConfig.amendLibrary("md", (md) => applyMarkdownOverrides(md));

  return {
    dir: {
      input: ".",
      includes: "_includes",
      output: "_site",
    },
  };
}
