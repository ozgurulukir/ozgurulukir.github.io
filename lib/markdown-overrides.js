// Markdown rendering overrides applied to every page: external-link chrome,
// accessible scroll regions for tables and code blocks, and the icon markup /
// feed-strip pair those links depend on. Extracted from eleventy.config.js so
// the renderer rules can be tested directly against a markdown-it instance.
//
// markdown-it is a test-only devDependency; production uses Eleventy's
// bundled copy via amendLibrary — keep the version ranges compatible.
// markdown-it's default renderers are undefined for link_open/link_close/
// table_open/table_close and defined for fence/code_block, so the fallback
// branch of wrapRule is exercised by the former group and the captured
// default by the latter.
import { CHROME } from "./lang.js";

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

// Single source for the external-link icon adapter: one <svg><use> of the
// #external-icon symbol (defined in base.html) plus the screen-reader hint.
// Templates reach it via the {% externalIcon %} shortcode and pass the
// page's localized hint (base.html does; the en home passes its own en
// strings by design). The markdown link renderer calls this with no
// argument — renderer rules have no page-lang context (see lib/lang.js) —
// so it falls back to the en value from the same table, never a second
// string home.
export function externalIconMarkup(srText) {
  const text = srText === undefined ? CHROME.en.newTabHint : srText;
  return (
    '<svg class="external-icon" viewBox="0 0 16 16" width="12" height="12" aria-hidden="true"><use href="#external-icon"></use></svg>' +
    `<span class="sr-only">${escapeHtml(text)}</span>`
  );
}

// Strip the external-link icon adapter from feed content: the <use>
// reference has no sprite in a feed reader, and its sr-only hint would
// render as visible text there. Must keep matching externalIconMarkup
// output — tests/markdown-overrides.test.js pins the pair.
export function stripExternalIconForFeed(html) {
  return (html || "").replace(
    / ?<svg class="external-icon"[\s\S]*?<\/svg><span class="sr-only">[^<]*<\/span>/g,
    ""
  );
}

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

// Install one renderer override: wraps the existing rule (or markdown-it's
// renderToken fallback) so decorate controls whether it runs before or
// after the default output.
function wrapRule(md, rule, decorate) {
  const defaultRule =
    md.renderer.rules[rule] ||
    function (tokens, idx, options, env, self) {
      return self.renderToken(tokens, idx, options);
    };

  md.renderer.rules[rule] = function (tokens, idx, options, env, self) {
    return decorate(tokens, idx, options, env, self, defaultRule);
  };
}

export function applyMarkdownOverrides(md) {
  wrapRule(md, "link_open", (tokens, idx, options, env, self, defaultRule) => {
    const href = tokens[idx].attrGet("href");
    if (href && /^https?:\/\//.test(href)) {
      tokens[idx].attrSet("target", "_blank");
      tokens[idx].attrSet("rel", "noopener noreferrer");
      tokens[idx].isExternal = true;
    }
    return defaultRule(tokens, idx, options, env, self);
  });

  wrapRule(md, "link_close", (tokens, idx, options, env, self, defaultRule) => {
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
        defaultRule(tokens, idx, options, env, self)
      );
    }
    return defaultRule(tokens, idx, options, env, self);
  });

  wrapRule(md, "table_open", (tokens, idx, options, env, self, defaultRule) =>
    '<div class="table-wrapper" tabindex="0" role="region" aria-label="Scrollable data table">' +
    defaultRule(tokens, idx, options, env, self)
  );

  wrapRule(md, "table_close", (tokens, idx, options, env, self, defaultRule) =>
    defaultRule(tokens, idx, options, env, self) + "</div>\n"
  );

  wrapRule(md, "fence", (tokens, idx, options, env, self, defaultRule) =>
    withCodeScrollRegion(defaultRule(tokens, idx, options, env, self))
  );

  wrapRule(md, "code_block", (tokens, idx, options, env, self, defaultRule) =>
    withCodeScrollRegion(defaultRule(tokens, idx, options, env, self))
  );
}
