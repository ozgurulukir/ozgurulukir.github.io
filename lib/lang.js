// One home for the site's language convention: the allowed set, the
// tr-vs-everything-else decision, and the per-language chrome string
// table all live here. Adding a third language means touching this file
// only — the set, one chrome dictionary, and (for dates) the Luxon
// locale map — never a scatter of `lang === "tr"` comparisons or a
// second string home.
export const SUPPORTED_LANGS = new Set(["tr", "en"]);

// Post strings branch on tr-vs-everything-else (not en-vs-everything-else):
// an unknown value renders the English string rather than a mixed one.
// tests/post-date.test.js pins the behavior with en-US, the one input that
// distinguishes the two maps.
export function isTr(lang) {
  return lang === "tr";
}

// Chrome strings for the shared layout and the hand-written pages. Keys are
// stable names, not prose, so templates stay declarative and site.json can
// reference them (nav labels). The tr-vs-else rule applies here too: an
// unknown lang renders the en string. ogLocale and latinExtFontUrl are
// lang-keyed codes rather than prose, but they belong here — they are the
// tr-vs-else decisions the template conditionals used to re-derive.
// tests/lang.test.js enforces en/tr key parity mechanically, and chromeText
// throws on an unknown key so a typo is a build failure, never a rendered
// key name.
//
// Deliberately out of the table, with the triggers that would bring them in:
// - js/copy.js state strings: its buttons exist only on the en home page and
//   the code-copy injection is dormant until a post carries <pre>, so tr
//   strings could not be exercised. When the first copy button or <pre>
//   lands on a tr page, split its tables per lang selected by
//   documentElement.lang (the runtime mirror of isTr) in the same change.
// - The markdown renderer's sr-only hints and region labels ("(opens in new
//   tab)" on in-body links, the table and code-block aria labels): renderer
//   rules have no page-lang context; localizing them needs a non-arrow rule
//   that reads the page language. Do it as one cluster or not at all — a
//   partial fix would create two mechanisms for one string. newTabHint IS in
//   the table for template callers (base.html's footer link has lang in
//   scope); the renderer reads the en value as its default, so the cluster
//   decision only ever flips the rule's lookup, never adds a string home.
// Exported for tests/lang.test.js, which mechanically enforces the parity
// this comment promises.
export const CHROME = {
  en: {
    skipToContent: "Skip to content",
    about: "About",
    projects: "Projects",
    skills: "Skills",
    blog: "Blog",
    contact: "Contact",
    breadcrumbHome: "Home",
    srCurrentArticle: "Current article: ",
    srCurrentPage: "Current page: ",
    backToAllPosts: "Back to all posts",
    footerColophon: "Built with plain HTML & CSS, blog by ",
    backToTop: "Back to top",
    backToTopAria: "Back to top of page",
    backToTopStatus: "Navigated to top of page",
    ogLocale: "en_US",
    latinExtFontUrl: "",
    siteHeader: "Site Header",
    primaryNav: "Primary",
    blogEmpty: "Nothing here yet.",
    breadcrumbNav: "Breadcrumb",
    ogImageAlt: "Portrait of Ozgur Ulukir",
    newTabHint: "(opens in new tab)",
    notFoundHeading: "Page Not Found",
    notFoundDesc:
      "The page you were looking for might have been moved, renamed, or doesn't exist.",
    notFoundHome: "Return Home",
    notFoundBlog: "Browse Blog",
  },
  tr: {
    skipToContent: "İçeriğe atla",
    about: "Hakkımda",
    projects: "Projeler",
    skills: "Yetenekler",
    blog: "Blog",
    contact: "İletişim",
    breadcrumbHome: "Anasayfa",
    srCurrentArticle: "Geçerli yazı: ",
    srCurrentPage: "Geçerli sayfa: ",
    backToAllPosts: "Tüm yazılara dön",
    footerColophon: "Sade HTML ve CSS ile geliştirildi, blog altyapısı: ",
    backToTop: "Başa dön",
    backToTopAria: "Sayfanın başına dön",
    backToTopStatus: "Sayfanın başına gidildi",
    ogLocale: "tr_TR",
    latinExtFontUrl: "/fonts/oswald-latin-ext.woff2",
    siteHeader: "Site başlığı",
    primaryNav: "Ana gezinme",
    blogEmpty: "Henüz yazı yok.",
    breadcrumbNav: "Sayfa yolu",
    ogImageAlt: "Ozgur Ulukir portresi",
    newTabHint: "(yeni sekmede açılır)",
    notFoundHeading: "Sayfa bulunamadı",
    notFoundDesc:
      "Aradığınız sayfa taşınmış, adı değiştirilmiş ya da hiç var olmamış olabilir.",
    notFoundHome: "Anasayfaya dön",
    notFoundBlog: "Blog'a göz at",
  },
};

export function chromeText(key, lang = "en") {
  const table = CHROME[isTr(lang) ? "tr" : "en"];
  if (!(key in table)) throw new Error(`chromeText: unknown key "${key}"`);
  return table[key];
}
