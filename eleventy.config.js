import { DateTime } from "luxon";

function calculateReadingTime(content, lang = "en") {
  if (!content) {
    return lang === "tr" ? "1 dk okuma" : "1 min read";
  }

  let wordCount = 0;
  let inTag = false;
  let inWord = false;

  for (let i = 0; i < content.length; i++) {
    const code = content.charCodeAt(i);
    if (code === 60) { // '<'
      // Keep any in-progress word intact across tags: the previous regex
      // filter (`replace(/<[^>]*>/g, "")`) concatenated words separated only
      // by tags (e.g. "word.<br>Word"), so splitting at '<' would change the
      // published reading-time output. See #22.
      inTag = true;
    } else if (code === 62) { // '>'
      inTag = false;
    } else if (!inTag) {
      if (code <= 32) {
        if (inWord) inWord = false;
      } else {
        if (!inWord) {
          wordCount++;
          inWord = true;
        }
      }
    }
  }

  const mins = Math.max(1, Math.ceil(wordCount / 200));
  return lang === "tr" ? `${mins} dk okuma` : `${mins} min read`;
}

export default function (eleventyConfig) {
  // Bot journal and planning notes are not site content.
  eleventyConfig.ignores.add(".Jules");
  eleventyConfig.ignores.add("_plan");
  eleventyConfig.ignores.add(".Enchanter");
  eleventyConfig.ignores.add("README.md");

  eleventyConfig.addCollection("posts", (collectionApi) =>
    collectionApi
      .getFilteredByGlob("_posts/*.md")
      .sort((a, b) => b.date - a.date)
  );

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

  eleventyConfig.addPassthroughCopy("style.css");
  eleventyConfig.addPassthroughCopy("favicon.svg");
  eleventyConfig.addPassthroughCopy("robots.txt");
  eleventyConfig.addPassthroughCopy("fonts");
  eleventyConfig.addPassthroughCopy("img");
  eleventyConfig.addPassthroughCopy("js");

  // Single source for the external-link icon adapter: one <svg><use> of the
  // #external-icon symbol (defined in base.html) plus the screen-reader hint.
  // Templates use it via {% externalIcon %}; the markdown link renderer
  // reuses the same helper so both paths stay identical.
  function externalIconMarkup(srText) {
    const text = srText === undefined ? "(opens in new tab)" : srText;
    return (
      '<svg class="external-icon" viewBox="0 0 16 16" width="12" height="12" aria-hidden="true"><use href="#external-icon"></use></svg>' +
      `<span class="sr-only">${text}</span>`
    );
  }

  eleventyConfig.addShortcode("externalIcon", (srText) =>
    externalIconMarkup(srText)
  );

  eleventyConfig.amendLibrary("md", (md) => {
    const defaultLinkOpen =
      md.renderer.rules.link_open ||
      function (tokens, idx, options, env, self) {
        return self.renderToken(tokens, idx, options);
      };

    md.renderer.rules.link_open = function (tokens, idx, options, env, self) {
      const href = tokens[idx].attrGet("href");
      if (href && /^https?:\/\//.test(href)) {
        tokens[idx].attrSet("target", "_blank");
        tokens[idx].attrSet("rel", "noopener noreferrer");
        tokens[idx].isExternal = true;
      }
      return defaultLinkOpen(tokens, idx, options, env, self);
    };

    const defaultLinkClose =
      md.renderer.rules.link_close ||
      function (tokens, idx, options, env, self) {
        return self.renderToken(tokens, idx, options);
      };

    md.renderer.rules.link_close = function (tokens, idx, options, env, self) {
      let isExternal = false;
      for (let i = idx - 1; i >= 0; i--) {
        if (tokens[i].type === "link_open") {
          isExternal = Boolean(tokens[i].isExternal);
          break;
        }
      }
      if (isExternal) {
        return (
          " " +
          externalIconMarkup() +
          defaultLinkClose(tokens, idx, options, env, self)
        );
      }
      return defaultLinkClose(tokens, idx, options, env, self);
    };

    const defaultTableOpen =
      md.renderer.rules.table_open ||
      function (tokens, idx, options, env, self) {
        return self.renderToken(tokens, idx, options);
      };

    md.renderer.rules.table_open = function (tokens, idx, options, env, self) {
      return (
        '<div class="table-wrapper" tabindex="0" role="region" aria-label="Scrollable data table">' +
        defaultTableOpen(tokens, idx, options, env, self)
      );
    };

    // Close the scroll region opened in table_open.
    const defaultTableClose =
      md.renderer.rules.table_close ||
      function (tokens, idx, options, env, self) {
        return self.renderToken(tokens, idx, options);
      };

    md.renderer.rules.table_close = function (tokens, idx, options, env, self) {
      return defaultTableClose(tokens, idx, options, env, self) + "</div>\n";
    };

    const defaultFence =
      md.renderer.rules.fence ||
      function (tokens, idx, options, env, self) {
        return self.renderToken(tokens, idx, options);
      };

    // markdown-it's default renderers apply token attrs to <code>, not the
    // scrollable <pre> container — add tabindex, role, and aria-label to <pre>
    // so the :focus-visible styling in style.css applies and screen readers
    // identify the region. Anchor to the string start: patch only the opening
    // tag. (copy.js wraps these at runtime and injects the copy button, so
    // the interactive chrome stays out of feeds and reading-time counts.)
    function withCodeScrollRegion(html) {
      return html.replace(
        /^<pre([ >])/,
        '<pre tabindex="0" role="region" aria-label="Code snippet"$1'
      );
    }

    md.renderer.rules.fence = function (tokens, idx, options, env, self) {
      return withCodeScrollRegion(defaultFence(tokens, idx, options, env, self));
    };

    const defaultCodeBlock =
      md.renderer.rules.code_block ||
      function (tokens, idx, options, env, self) {
        return self.renderToken(tokens, idx, options);
      };

    md.renderer.rules.code_block = function (tokens, idx, options, env, self) {
      return withCodeScrollRegion(defaultCodeBlock(tokens, idx, options, env, self));
    };
  });

  return {
    dir: {
      input: ".",
      includes: "_includes",
      output: "_site",
    },
  };
}
