// Integration pin for the Eleventy wiring itself: the unit suites test the
// lib modules against hand-built inputs, but nothing else executes
// eleventy.config.js — collection registration, filter/shortcode names,
// amendLibrary, and the frontmatter guard's coupling to collection
// consumption only surface through a real build. One in-memory build of the
// real site per process (toJSON writes nothing to disk; template transforms,
// if ever added, are not covered by toJSON and would need re-verifying).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import Eleventy from "@11ty/eleventy";
import eleventyConfig from "../eleventy.config.js";
import { formatPostDate } from "../lib/post-date.js";

// toJSON returns an array of { url, inputPath, outputPath, content } —
// URLs carry Eleventy's pretty trailing slashes, except /404.html.
const eleventy = new Eleventy(".", "_site", {
  configPath: fileURLToPath(new URL("../eleventy.config.js", import.meta.url)),
  quiet: true,
});
const pages = await eleventy.toJSON();
const content = Object.fromEntries(pages.map((p) => [p.url, p.content]));
const postUrls = pages
  .map((p) => p.url)
  .filter((u) => u.startsWith("/blog/") && u !== "/blog/");

test("every post source renders exactly one blog page", () => {
  const sources = readdirSync(new URL("../_posts", import.meta.url)).filter((f) =>
    f.endsWith(".md")
  );
  // Comparing counts, not looking entries up: a slug collision would render
  // two sources to one URL and must fail here.
  assert.equal(postUrls.length, sources.length);
});

test("the chrome and generator pages all render", () => {
  for (const url of ["/", "/404.html", "/blog/", "/feed.xml", "/sitemap.xml", "/robots.txt"]) {
    assert.equal(typeof content[url], "string", url);
    assert.ok(content[url].length > 0, url);
  }
});

test("the home page renders the shared en chrome", () => {
  const home = content["/"];
  assert.ok(home.includes('lang="en"'), "html lang");
  assert.ok(home.includes('property="og:url"'), "og:url meta");
  assert.ok(home.includes('id="external-icon"'), "icon sprite symbol");
});

test("post pages render the article chrome", () => {
  assert.ok(postUrls.length > 0, "the blog has posts");
  for (const url of postUrls) {
    // ogType: article comes from _posts/_posts.11tydata.json; its meta only
    // renders if the layout chain and page.date wiring hold.
    assert.ok(content[url].includes("article:published_time"), url);
  }
  // At least one post carries the markdown-rendered external-link chrome;
  // at-least-one, because a future post may contain no external links.
  assert.ok(
    postUrls.some(
      (url) => content[url].includes('target="_blank"') && content[url].includes("external-icon")
    ),
    "external-link chrome"
  );
});

test("the feed strips the icon chrome and labels entry languages", () => {
  const feed = content["/feed.xml"];
  assert.ok(!feed.includes("external-icon"), "feedContent stripped the icons");
  assert.ok(feed.includes('xml:lang="tr"'), "per-entry language");
});

test("the sitemap lists every post with its date and robots points at it", () => {
  const sitemap = content["/sitemap.xml"];
  for (const url of postUrls) {
    assert.match(sitemap, new RegExp(`<loc>[^<]*${url}</loc>`), url);
    // lastmod is the SEO payload of a sitemap entry — pin that it renders
    // (the isoDate shape itself is pinned in tests/post-date.test.js).
    assert.match(
      sitemap,
      new RegExp(`<loc>[^<]*${url}</loc><lastmod>\\d{4}-\\d{2}-\\d{2}</lastmod>`),
      url
    );
  }
  assert.match(content["/robots.txt"], /^Sitemap: \S+sitemap\.xml$/m);
});

test("only site content renders — notes and planning files stay off the site", () => {
  // Pins the net effect of the ignore block in eleventy.config.js (root-level
  // markdown, the note/planning dirs, the sibling app checkout): whatever
  // ignore line does the work, nothing but the posts and the hand-written
  // chrome/generator sources may ever render — dropping one ignore silently
  // publishes private notes, and none of the other tests would notice.
  const allowedSources =
    /^\.\/(_posts\/.+\.md|index\.html|404\.html|blog\/index\.html|feed\.xml\.liquid|sitemap\.xml\.liquid|robots\.txt\.liquid)$/;
  for (const page of pages) {
    assert.match(page.inputPath, allowedSources, `rendered ${page.url}`);
  }
});

test("feed entries run newest-first", () => {
  const published = [...content["/feed.xml"].matchAll(/<published>([^<]+)<\/published>/g)].map(
    (m) => m[1]
  );
  assert.ok(published.length > 1, "enough posts to have an order");
  // isoDateTime output is fixed-shape UTC (…THH:MM:SS.mmmZ), so lexicographic
  // order is chronological. Ties are allowed (`>=`): the collection's sort is
  // date-descending and same-day posts may tie — but a dropped or flipped
  // sort puts glob order here, which these distinct dates expose.
  for (let i = 1; i < published.length; i++) {
    assert.ok(published[i - 1] >= published[i], `${published[i - 1]} before ${published[i]}`);
  }
});

test("the blog list formats each post's date in the post's language", () => {
  // Pins the template wiring: the lang argument must travel with each post
  // into the postDate filter. The lib functions are tested with explicit
  // langs (tests/post-date.test.js), so only this wiring can silently lose
  // the argument — which renders Turkish posts with English date strings.
  const items = [
    ...content["/blog/"].matchAll(
      /<li class="post-item" lang="(\w+)">[\s\S]*?<time datetime="([^"]+)">([^<]*)<\/time>/g
    ),
  ];
  assert.equal(items.length, postUrls.length, "one dated item per post");
  for (const [, lang, datetime, display] of items) {
    assert.equal(
      display,
      formatPostDate(new Date(`${datetime}T00:00:00Z`), lang),
      `${datetime} in ${lang}`
    );
  }
});

test("consuming the posts collection validates frontmatter", async () => {
  // The validation coupling is deliberate (it runs when the collection is
  // consumed, not at config load) — pin it by wiring the config against a
  // stub and running the captured posts callback over a bad post.
  const registered = {};
  const noop = () => {};
  eleventyConfig({
    ignores: { add: noop },
    addCollection: (name, fn) => {
      registered[name] = fn;
    },
    addFilter: noop,
    addShortcode: noop,
    addPassthroughCopy: noop,
    amendLibrary: noop,
  });
  const badPost = {
    inputPath: "./_posts/invalid.md",
    data: { title: "t", date: new Date(), lang: "fr", description: "d" },
  };
  const collectionApi = { getFilteredByGlob: () => [badPost] };
  await assert.rejects(
    async () => registered.posts(collectionApi),
    /invalid\.md[\s\S]*`lang`/
  );
});
