import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { realpathSync } from "node:fs";
import MarkdownIt from "markdown-it";
import {
  applyMarkdownOverrides,
  externalIconMarkup,
  stripExternalIconForFeed,
} from "../lib/markdown-overrides.js";

// Eleventy's markdown engine instantiates markdown-it with { html: true };
// mirror that so the tests exercise the production renderer shape.
function renderedMarkdown() {
  const md = new MarkdownIt({ html: true });
  applyMarkdownOverrides(md);
  return md;
}

test("an external https link gets target, rel, and the external icon", () => {
  const out = renderedMarkdown().render("[docs](https://example.com/x)");
  assert.ok(out.includes('target="_blank"'), "external link opens in a new tab");
  assert.ok(out.includes('rel="noopener noreferrer"'), "external link hardens its window reference");
  assert.ok(out.includes('<svg class="external-icon"'), "external link carries the icon adapter");
  assert.ok(out.includes('class="sr-only"'), "the icon hint stays screen-reader only");
});

test("an internal link gets none of the external chrome", () => {
  const out = renderedMarkdown().render("[blog](/blog/)");
  assert.ok(!out.includes('target="_blank"'), "internal link must not gain target");
  assert.ok(!out.includes("noopener"), "internal link must not gain rel");
  assert.ok(!out.includes("external-icon"), "internal link must not gain the icon");
});

test("a mailto link is not treated as external", () => {
  // Pins the ^https?:// boundary in the link_open override: a plausible
  // future "fix" that broadens the test to all absolute URLs would
  // hijack email links with new-tab chrome.
  const out = renderedMarkdown().render("[mail](mailto:me@example.com)");
  assert.ok(!out.includes('target="_blank"'));
  assert.ok(!out.includes("external-icon"));
});

test("a fenced code block opens with the scroll-region pre tag, applied exactly once", () => {
  const out = renderedMarkdown().render("```js\nconsole.log(1);\n```");
  assert.ok(
    out.includes(
      '<pre tabindex="0" role="region" aria-label="Code snippet"><code class="language-js">'
    ),
    "the fence renderer anchors the region attrs to the opening <pre>"
  );
  assert.equal(
    out.split('tabindex="0"').length - 1,
    1,
    "the opening-tag anchor must not re-patch the whole string"
  );
});

test("an indented code block gets the same scroll region", () => {
  // The code_block rule is a separate renderer from fence; without this
  // case only one of the two patched paths is guarded.
  const out = renderedMarkdown().render("    console.log(1);\n");
  assert.ok(out.includes('<pre tabindex="0" role="region" aria-label="Code snippet">'));
});

test("markdown tables are wrapped in the scrollable region div", () => {
  const out = renderedMarkdown().render("| a | b |\n| - | - |\n| 1 | 2 |\n");
  assert.ok(
    out.includes(
      '<div class="table-wrapper" tabindex="0" role="region" aria-label="Scrollable data table"><table>'
    ),
    "table_open prefixes the scroll region"
  );
  assert.ok(
    out.endsWith("</table>\n</div>\n"),
    "table_close closes the scroll region"
  );
});

test("the feed strip removes exactly the icon markup, bare and after a link", () => {
  // Contract between the producer (externalIconMarkup) and the stripper
  // (stripExternalIconForFeed): if the markup shape ever changes, the
  // feed regex would silently stop matching and icon junk would ship
  // into feeds. This test fails loudly instead.
  assert.equal(stripExternalIconForFeed(externalIconMarkup()), "");
  const inContext = "linked text " + externalIconMarkup() + "</a>";
  assert.equal(stripExternalIconForFeed(inContext), "linked text</a>");
});

test("Eleventy resolves the exact markdown-it copy these tests exercise", () => {
  // Production renders through Eleventy's own markdown-it resolution
  // (amendLibrary in eleventy.config.js), but the tests above run against
  // the devDependency copy. npm keeps them identical by hoisting one copy
  // while the ranges overlap — this pin fails loudly if Eleventy's bump
  // ever installs a nested, divergent markdown-it. Eleventy's package.json
  // subpath is not exported, so anchor on its main entry instead.
  const rootReq = createRequire(import.meta.url);
  const fromEleventy = realpathSync(
    createRequire(rootReq.resolve("@11ty/eleventy")).resolve("markdown-it")
  );
  const fromTests = realpathSync(rootReq.resolve("markdown-it"));
  assert.equal(
    fromEleventy, fromTests,
    `Eleventy resolves markdown-it to ${fromEleventy} but these tests render ` +
      `with ${fromTests}. Align the markdown-it devDependency with Eleventy's ` +
      "markdown-it range, then re-run — the renderer contracts may have moved."
  );
});

test("the sr-only hint escapes HTML specials (& first, no double-escape)", () => {
  // The escape chain was only ever exercised with special-char-free text;
  // the &-first ordering (the classic double-escape bug) is load-bearing
  // for the externalIcon shortcode interpolated into every page. Full-string
  // equality, so a stray adapter-markup change fails here too.
  assert.equal(
    externalIconMarkup(`a & "b" <c> 'd'`),
    '<svg class="external-icon" viewBox="0 0 16 16" width="12" height="12" aria-hidden="true"><use href="#external-icon"></use></svg>' +
      '<span class="sr-only">a &amp; &quot;b&quot; &lt;c&gt; &#39;d&#39;</span>'
  );
});
