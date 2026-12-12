// Integration pin for the Eleventy wiring itself: the unit suites test the
// lib modules against hand-built inputs, but nothing else executes
// eleventy.config.js — collection registration, filter/shortcode names,
// amendLibrary, and the frontmatter guard's coupling to collection
// consumption only surface through a real build. One in-memory build of the
// real site per process (toJSON writes nothing to disk; template transforms,
// if ever added, are not covered by toJSON and would need re-verifying).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import Eleventy from "@11ty/eleventy";
import eleventyConfig from "../eleventy.config.js";
import { formatPostDate } from "../lib/post-date.js";
import { calculateReadingTime, readingTimeAria } from "../lib/reading-time.js";
import { chromeText } from "../lib/lang.js";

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
const htmlPages = ["/", "/blog/", "/404.html", ...postUrls];
const siteData = JSON.parse(
  readFileSync(new URL("../_data/site.json", import.meta.url), "utf8")
);
const origin = siteData.url;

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
  // Exact nav anchor: pins the site.json key → chromeText wiring, which a
  // bare includes("About") could not (it false-positives on the section
  // heading).
  assert.ok(home.includes('<li><a href="/#about">About</a></li>'), "nav label wiring");
  assert.ok(
    home.includes('data-status-message="Navigated to top of page"'),
    "status string ships in markup"
  );
  // en pages render no Turkish glyphs in the display font, so the table's
  // empty latinExtFontUrl must keep the ext preload off (the tr loop below
  // pins the on-branch).
  assert.ok(!home.includes("oswald-latin-ext.woff2"), "no ext preload");
  assert.ok(
    home.includes('<span class="sr-only">(opens in new tab)</span>'),
    "en footer hint"
  );
});

test("the 404 page renders Turkish chrome for its tr audience", () => {
  // The 404 is the one hand-written page whose audience is the blog's tr
  // readers (dead deep links land there from tr search traffic), so it
  // declares lang: tr and its strings live in the chrome table like every
  // other page's. Own asserts rather than the tr loop: that loop's
  // breadcrumb and back-link pins don't render on a 404.
  const page = content["/404.html"];
  assert.ok(page.includes('<html lang="tr">'), "html lang");
  assert.ok(
    page.includes(`<title>404 — Sayfa bulunamadı — ${siteData.name}</title>`),
    "title"
  );
  // The frontmatter description keeps the head/og description tr — without
  // it the en site.description would ship under og:locale tr_TR.
  assert.ok(
    page.includes('name="description" content="Aradığınız sayfa bulunamadı.'),
    "tr description meta"
  );
  assert.ok(
    page.includes(`class="notfound-heading">${chromeText("notFoundHeading", "tr")}</h2>`),
    "heading"
  );
  assert.ok(page.includes(chromeText("notFoundDesc", "tr")), "description text");
  assert.ok(
    page.includes(`←</span> ${chromeText("notFoundHome", "tr")}</a>`),
    "home button"
  );
  assert.ok(
    page.includes(`>${chromeText("notFoundBlog", "tr")} <span aria-hidden="true">→</span>`),
    "blog button"
  );
  assert.ok(page.includes('property="og:locale" content="tr_TR"'), "og locale");
  // One shared-chrome probe: lang: tr flips the whole base layout, not just
  // the page body.
  assert.ok(page.includes("İçeriğe atla"), "base chrome flipped");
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

test("the sitemap lists every post at its absolute URL with its date", () => {
  const sitemap = content["/sitemap.xml"];
  for (const url of postUrls) {
    // Exact absolute locs, composed from the same site.json value the
    // templates read: dropping or mistyping site.url would render relative
    // links that crawlers reject, and a prefix-tolerant regex matches that
    // mutation. Plain string includes — the origin's dots must not have to
    // survive regex escaping.
    assert.ok(sitemap.includes(`<loc>${origin}${url}</loc>`), url);
    // lastmod is the SEO payload of a sitemap entry — pin that it renders
    // right after the loc (the isoDate shape itself is pinned in
    // tests/post-date.test.js).
    const entry = sitemap.indexOf(`<loc>${origin}${url}</loc><lastmod>`);
    assert.notEqual(entry, -1, url);
    const shape = sitemap.slice(entry).match(/^<loc>[^<]*<\/loc><lastmod>([^<]+)<\/lastmod>/m);
    assert.match(shape[1], /^\d{4}-\d{2}-\d{2}$/, url);
  }
});

test("robots.txt allows crawling and points at the sitemap", () => {
  // One word flipped to `Disallow:` deindexes the whole site and no gate
  // reads robots — the policy file is four lines, so pin them exactly.
  const robots = content["/robots.txt"];
  assert.match(robots, /^User-agent: \*$/m);
  assert.match(robots, /^Allow: \/$/m);
  assert.ok(robots.includes(`Sitemap: ${origin}/sitemap.xml`), "sitemap line");
});

test("the feed entity-escapes every entry text block", () => {
  // `<content type="html">` must carry escaped markup (a raw tag makes
  // readers reject the document), and titles/summaries — which the
  // frontmatter guard only checks for blankness — must be escaped too.
  // Dropping `| escape` from any of the three fails here; the icon-strip
  // test above already covers only the escape|feedContent order swap.
  const feed = content["/feed.xml"];
  const entries = feed.split("<entry").slice(1);
  assert.equal(entries.length, postUrls.length, "one entry per post");
  for (const entry of entries) {
    const blocks = [
      ...entry.matchAll(/<title>([\s\S]*?)<\/title>/g),
      ...entry.matchAll(/<summary>([\s\S]*?)<\/summary>/g),
      ...entry.matchAll(/<content type="html">([\s\S]*?)<\/content>/g),
    ];
    assert.ok(blocks.length >= 2, "title and content present");
    for (const [, payload] of blocks) {
      assert.ok(!payload.includes("<"), payload.slice(0, 60));
    }
  }
});

test("attribute contexts escape quote-bearing titles", () => {
  // Deliberately content-coupled: the pin stays non-vacuous exactly while
  // some post title carries a quote (true today — tas-baltadan). If every
  // quoted title is ever reworded, this assertion weakens and should be
  // re-checked rather than silently deleted.
  const quoted = postUrls.filter((url) =>
    content[url].match(/property="og:title" content="[^"]*&#34;/)
  );
  assert.ok(quoted.length > 0, "a quote-bearing og:title exists");
});

test("generated artifacts compose absolute URLs from site.url", () => {
  // Reads the origin from _data/site.json so a URL migration never churns
  // these pins — but dropping site.url from any composition fails here,
  // since relative Atom ids/links and canonicals are silently ignored by
  // readers and scrapers alike.
  const feed = content["/feed.xml"];
  assert.ok(feed.includes(`<id>${origin}/</id>`), "feed id");
  assert.ok(
    feed.includes(`<link href="${origin}/" rel="alternate" type="text/html"></link>`),
    "feed alternate link"
  );
  assert.ok(
    feed.includes(`<link href="${origin}/feed.xml" rel="self" type="application/atom+xml"></link>`),
    "feed self link"
  );
  for (const url of postUrls) {
    assert.ok(
      feed.includes(`<link href="${origin}${url}" rel="alternate" type="text/html"></link>`),
      url
    );
    assert.ok(feed.includes(`<id>${origin}${url}</id>`), url);
  }
  for (const url of htmlPages) {
    assert.ok(content[url].includes(`<link rel="canonical" href="${origin}${url}">`), url);
    assert.ok(content[url].includes(`<meta property="og:url" content="${origin}${url}">`), url);
  }
  const feedAltInHead = `<link rel="alternate" type="application/atom+xml" title="${siteData.name}" href="${origin}/feed.xml">`;
  assert.ok(content["/"].includes(feedAltInHead), "head feed link");
});

test("every HTML page ships the same-origin security policy", () => {
  // The CSP meta is the site's one security control (the comment above it
  // documents the supply-chain backstop role): a head refactor dropping or
  // loosening the policy must fail here, not silently disable it. base-uri
  // is part of the exact string because it does not inherit from
  // default-src — dropping it re-opens <base href> redirection.
  for (const url of htmlPages) {
    assert.ok(
      content[url].includes(
        `<meta http-equiv="Content-Security-Policy" content="default-src 'self'; base-uri 'self'">`
      ),
      url
    );
  }
});

test("og:locale and og:image:alt follow the page language", () => {
  // og:image:alt is not dead scraper metadata: consumers that ingest it
  // announce it to screen readers, so an en alt under og:locale tr_TR is a
  // head leak of the same class as the chrome strings. Both alts compose
  // the name from site.json, so renaming site.name fails here loudly
  // instead of silently desyncing the table's embedded copy.
  assert.ok(content["/"].includes('property="og:locale" content="en_US"'), "home");
  assert.ok(
    content["/"].includes(`property="og:image:alt" content="Portrait of ${siteData.name}"`),
    "home alt"
  );
  assert.ok(postUrls.length > 0, "the blog has posts");
  for (const url of postUrls) {
    assert.ok(content[url].includes('property="og:locale" content="tr_TR"'), url);
    assert.ok(
      content[url].includes(`property="og:image:alt" content="${siteData.name} portresi"`),
      `${url}: alt`
    );
  }
});

test("the site data reaches the pages it drives", () => {
  // site.json has no validator of its own and Liquid renders a renamed key
  // as the empty string, so a drift in any wiring here (brand, nav, email,
  // avatar) ships green with the element gone blank unless pinned.
  const home = content["/"];
  assert.ok(home.includes(`>${siteData.handle}</a>`), "brand handle");
  for (const item of siteData.nav) {
    // nav labels are chrome-table keys since the i18n change; resolve them
    // the way the en template does.
    assert.ok(
      home.includes(`<a href="${item.href}">${chromeText(item.label, "en")}</a>`),
      item.href
    );
  }
  assert.ok(home.includes(`href="mailto:${siteData.email}"`), "mailto link");
  assert.ok(home.includes(`data-copy="${siteData.email}"`), "copy attribute");
  assert.ok(home.includes(`property="og:image" content="${siteData.avatar}"`), "og:image");
  assert.ok(content["/feed.xml"].includes(`<title>${siteData.name}</title>`), "feed title");
});

test("tr pages render Turkish chrome from the language table", () => {
  // Every page whose audience is tr — the posts and the blog index, which
  // declares lang: tr — must carry the table's tr strings end to end:
  // dropping the lang argument anywhere renders the en fallback silently,
  // so the exact-attribute asserts (dotted İ included, catching encoding
  // accidents) are the wiring's enforcement half. The loop pins every post
  // as tr: the first en post will fail it loudly, and the right response is
  // to split the loop by lang, not to delete asserts. The empty-state
  // string is deliberately unpinned: it renders only on an empty blog,
  // which would make the pin vacuous today.
  for (const url of [...postUrls, "/blog/"]) {
    const page = content[url];
    assert.ok(page.includes('<html lang="tr">'), `${url}: html lang`);
    assert.ok(page.includes("İçeriğe atla"), `${url}: skip link`);
    assert.ok(page.includes('<li><a href="/#about">Hakkımda</a></li>'), `${url}: nav`);
    assert.ok(page.includes('<li><a href="/#skills">Yetenekler</a></li>'), `${url}: nav tr`);
    assert.ok(
      page.includes(`<li><a href="/">Anasayfa</a></li>`),
      `${url}: breadcrumb home`
    );
    assert.ok(page.includes('aria-label="Sayfa yolu"'), `${url}: breadcrumb nav`);
    assert.ok(page.includes('property="og:locale" content="tr_TR"'), `${url}: og locale`);
    assert.ok(page.includes('aria-label="Sayfanın başına dön"'), `${url}: back-to-top aria`);
    assert.ok(
      page.includes('data-status-message="Sayfanın başına gidildi"'),
      `${url}: status string`
    );
    // The tr hint span exists only in the footer (in-body external links
    // still carry the deferred renderer's en hint), so this exact span pins
    // the footer's localized shortcode argument — a revert to the bare
    // {% externalIcon %} call renders the en default here.
    assert.ok(
      page.includes('<span class="sr-only">(yeni sekmede açılır)</span>'),
      `${url}: footer hint`
    );
    assert.ok(page.includes("oswald-latin-ext.woff2"), `${url}: ext preload`);
  }
  for (const url of postUrls) {
    // Exact-attribute match pins the visible text and the aria label in one
    // assert — they are identical strings by design.
    assert.ok(
      content[url].includes('aria-label="Tüm yazılara dön"'),
      `${url}: back link`
    );
    assert.ok(content[url].includes("Geçerli yazı: "), `${url}: sr hint`);
  }
  assert.ok(content["/blog/"].includes("Geçerli sayfa: "), "blog sr hint");
});

test("every page loads its behavior scripts", () => {
  // check:links only validates script srcs that exist — dropping the tag
  // removes the ref and the gate stays green while the feature dies, so
  // presence is pinned per page class. Prefix match: attribute order churn
  // must not break the pin.
  for (const url of htmlPages) {
    assert.ok(content[url].includes(`<script src="/js/back-to-top.js"`), url);
  }
  assert.ok(content["/"].includes(`<script src="/js/scroll-spy.js"`), "home scroll spy");
  assert.ok(content["/"].includes(`<script src="/js/copy.js"`), "home copy");
  // Posts load copy.js only when they carry a code block (the template
  // renders the tag conditionally — no post has one today, the recorded
  // trigger for the code-copy seam). Assert dormancy so the waste stays
  // visible; the first post with a <pre> flips this assert as the feature
  // goes live.
  for (const url of postUrls) {
    assert.ok(!content[url].includes(`<script src="/js/copy.js"`), url);
  }
});

test("every in-page and cross-page fragment anchor resolves", () => {
  // The link gate resolves pathnames only: fragment refs are skipped, so a
  // renamed section id kills the nav jumps, skip link, and back-to-top with
  // no signal. Same-page fragments must find their id in the same page;
  // /#-prefixed ones in the home page, the site's only section host. Sprite
  // <use> refs are a different namespace and excluded by collecting <a>
  // hrefs only; the floor keeps a collector-regex break from going green.
  const idsOf = (page) => new Set([...page.matchAll(/ id="([^"]+)"/g)].map((m) => m[1]));
  const ids = Object.fromEntries(htmlPages.map((url) => [url, idsOf(content[url])]));
  const homeIds = ids["/"];
  let checked = 0;
  for (const url of htmlPages) {
    for (const [, href] of content[url].matchAll(/<a [^>]*?href="([^"]+)"/g)) {
      if (href.startsWith("#")) {
        assert.ok(ids[url].has(href.slice(1)), `${url}${href}`);
        checked++;
      } else if (href.startsWith("/#")) {
        assert.ok(homeIds.has(href.slice(2)), `${url}${href}`);
        checked++;
      }
    }
  }
  assert.ok(checked >= 5, `resolved ${checked} fragment anchors`);
});

test("theme-color metas pair with the stylesheet background tokens", () => {
  // Dual source of truth (metas in _includes/base.html, --bg in style.css)
  // held together by paired comments — this pin is the enforcement half,
  // paired via the media attributes rather than document position.
  const baseSrc = readFileSync(new URL("../_includes/base.html", import.meta.url), "utf8");
  const css = readFileSync(new URL("../style.css", import.meta.url), "utf8");
  const metaFor = (scheme) =>
    baseSrc.match(
      new RegExp(`theme-color" media="\\(prefers-color-scheme: ${scheme}\\)" content="([^"]+)"`)
    )[1];
  const rootBg = css.match(/^ {2}--bg: (#[0-9a-f]{6});$/m)[1];
  const darkBg = css.match(/@media \(prefers-color-scheme: dark\) \{[\s\S]*?--bg: (#[0-9a-f]{6});/)[1];
  assert.equal(metaFor("light"), rootBg, "light pair");
  assert.equal(metaFor("dark"), darkBg, "dark pair");
});

test("post pages render date and reading time in the post's language", () => {
  // Twin of the blog-list pin above: post.html threads the same lang into
  // the same filters, and dropping `: lang` there renders every Turkish
  // post with English chrome while nothing else notices. The reading-time
  // input is sliced between the chrome sentinels — the content div nests
  // other divs, so a closing-tag regex is unreliable.
  assert.ok(postUrls.length > 0, "the blog has posts");
  for (const url of postUrls) {
    const page = content[url];
    const lang = page.match(/<html lang="(\w+)">/)[1];
    const start = page.indexOf('<div class="post-content">') + '<div class="post-content">'.length;
    const end = page.indexOf('<p class="post-back">');
    assert.ok(end > start, `${url}: content slice`);
    const body = page.slice(start, end);
    const [, datetime, display] = page.match(/<time datetime="([^"]+)">([^<]*)<\/time>/);
    assert.equal(
      display,
      formatPostDate(new Date(`${datetime}T00:00:00Z`), lang),
      `${url}: ${datetime}`
    );
    const [, aria, readTime] = page.match(/class="read-time" aria-label="([^"]*)">([^<]*)</);
    assert.equal(readTime, calculateReadingTime(body, lang), `${url}: read time`);
    assert.equal(aria, readingTimeAria(body, lang), `${url}: read-time aria`);
  }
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

test("the nav marks the blog index as the page and posts as its section", () => {
  // aria-current="page" asserts "this link IS the current page": true on
  // /blog/ itself. On a post, the Blog link is a section indicator
  // ("true") and the breadcrumb keeps "page" unique to the article; both
  // used to say "page". Home's section links get their aria-current from
  // scroll-spy at runtime, never from the template.
  assert.ok(content["/blog/"].includes('<a href="/blog/" aria-current="page">'), "blog index");
  assert.ok(postUrls.length > 0, "the blog has posts");
  for (const url of postUrls) {
    assert.ok(content[url].includes('<a href="/blog/" aria-current="true">'), url);
  }
  assert.ok(!content["/"].includes('href="/blog/" aria-current'), "home nav");
});
