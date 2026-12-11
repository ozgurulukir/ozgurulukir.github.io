import {
  applyMarkdownOverrides,
  externalIconMarkup,
  stripExternalIconForFeed,
} from "./lib/markdown-overrides.js";
import { calculateReadingTime, readingTimeAria } from "./lib/reading-time.js";
import { validateFrontmatter } from "./lib/frontmatter.js";
import { formatPostDate, isoDate, isoDateTime } from "./lib/post-date.js";
import { chromeText } from "./lib/lang.js";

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

  eleventyConfig.addFilter("postDate", (date, lang) =>
    formatPostDate(date, lang)
  );

  eleventyConfig.addFilter("isoDate", isoDate);

  eleventyConfig.addFilter("isoDateTime", isoDateTime);

  eleventyConfig.addFilter("readingTime", (content, lang) =>
    calculateReadingTime(content, lang)
  );

  eleventyConfig.addFilter("readingTimeAria", (content, lang) =>
    readingTimeAria(content, lang)
  );

  eleventyConfig.addFilter("chromeText", (key, lang) => chromeText(key, lang));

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
