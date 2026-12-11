# ozgurulukir.github.io

Source for [ozgurulukir.github.io](https://ozgurulukir.github.io) — a static
personal site and blog built with [Eleventy](https://www.11ty.dev/) and plain
HTML/CSS.

## Development

Requires Node >= 22 (CI uses 24).

```sh
npm ci
npm start            # dev server at http://localhost:8080
npm run lint         # ESLint + a guard that keeps templates free of inline <script>
npm test             # build-guard units, gate CLI contracts, in-memory build (node:test)
npm run build        # build to _site/ (validates post front matter)
npm run check:links  # verify every internal href/src/srcset and CSS url() in _site/
```

Both gates accept an override root for their fixture suites
(`CHECK_LINKS_SITE`, `CHECK_NO_INLINE_JS_ROOT`; empty or unset means the
default) and print a stderr note while one is active, so a stale export from
fixture work can't silently redirect a real check.

## Structure

- `index.html` — home page (about, projects, skills, contact)
- `blog/index.html` — post list
- `_posts/*.md` — blog posts; required front matter: `title`, `date`, `lang` (`tr`/`en`), `description`
- `_includes/` — layouts (`base.html` shell, `post.html` article)
- `_data/site.json` — site name, URL, email, avatar, nav items
- `feed.xml.liquid`, `sitemap.xml.liquid`, `robots.txt.liquid` — Atom feed, sitemap, crawler config
- `fonts/`, `img/` — self-hosted Oswald variable woff2 subsets (with `OFL.txt`) and avatar WebP assets
- `eleventy.config.js` — collections, filters (dates, reading time, chrome strings, feed cleanup), `externalIcon` shortcode, markdown-it renderer tweaks (external links, accessible tables/code blocks)
- `lib/`, `tests/` — build-time pure logic (reading time, front matter validation, language conventions, post dates, markdown rendering, internal-link resolution, inline-script detection) and its `node:test` suite
- `js/` — browser modules loaded with `defer`: `copy.js` (copy buttons), `back-to-top.js` (footer control), `scroll-spy.js` (homepage nav highlighting)
- `style.css` — all styling, including the global `prefers-reduced-motion` gate
- `eslint.config.js`, `scripts/` — ESLint flat config, the no-inline-`<script>` template guard, and internal link checker

## Deploy

GitHub Actions runs `lint` → `test` → `build` → `check:links` on every push/PR to `main`
and deploys `_site/` to GitHub Pages (`.github/workflows/deploy.yml`). PR runs
build and verify only — they never deploy.
