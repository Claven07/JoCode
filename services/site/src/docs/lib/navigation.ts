// Relative, not ~: vite.config.ts imports this module before the site's aliases exist.
import { LOCALES, type Locale } from "../../lib/language"
import type { DocsSet } from "../config"

export interface DocsNavItem {
  title: string
  slug: string
  /** A page in another docs set (the V1 docs' Go and Console pages are in the latest docs). */
  href?: string
}

/**
 * A section or group label that is UI copy rather than a page title: the sidebar reads it from the
 * page language's dictionary, while page titles come from the pages themselves.
 */
export type DocsNavLabel =
  | "nav.docs"
  | "docs.section.build"
  | "docs.nav.configure"
  | "docs.nav.plugins"
  | "docs.nav.client"
  | "docs.nav.workspace"
  | "docs.nav.console"

export interface DocsNavGroup {
  title?: string
  titleKey?: DocsNavLabel
  items: DocsNavItem[]
}

export interface DocsSection {
  key: "docs" | "cli" | "build" | "api" | "console"
  title: string
  titleKey?: DocsNavLabel
  landingSlug: string
  groups: DocsNavGroup[]
}

export const docsSections: DocsSection[] = [
  {
    key: "docs",
    title: "Docs",
    titleKey: "nav.docs",
    landingSlug: "index",
    groups: [{ items: [{ title: "Source setup", slug: "index" }] }],
  },
]

// Pages whose URL has no trailing slash. The slash form redirects to them (middleware.ts).
const assetSlugs = new Set(["api"])

export function docsHref(slug: string, set: DocsSet) {
  const path = slug === "index" ? "" : `${slug.replace(/\/index$/, "")}${assetSlugs.has(slug) ? "" : "/"}`
  return `${set.base}${path}`
}

/**
 * The Markdown twin of a docs page: its URL without the trailing slash, plus `.md`. The intro's is
 * `/docs/index.md`, so it stays under the docs' prefix (middleware.ts also answers `/docs.md`).
 */
export function docsMarkdownHref(slug: string, set: DocsSet) {
  return slug === "index" ? `${set.base}index.md` : `${docsHref(slug, set).replace(/\/$/, "")}.md`
}

/** A page's URL in one of the latest docs' languages: English keeps the set's base, the rest take `/<locale>`. */
export function docsLocaleBase(locale: Locale, set: DocsSet) {
  return locale === "en" ? set.base : `/${locale}${set.base}`
}

/** A page's URL in a language, for its language alternates and the language picker. */
export function docsLocaleHref(slug: string, set: DocsSet, locale: Locale) {
  return locale === "en" ? docsHref(slug, set) : `/${locale}${docsHref(slug, set)}`
}

/** A page's Markdown twin in a language. */
export function docsLocaleMarkdownHref(slug: string, set: DocsSet, locale: Locale) {
  return locale === "en" ? docsMarkdownHref(slug, set) : `/${locale}${docsMarkdownHref(slug, set)}`
}

/** The search index a page loads: each language has its own, beside its pages (script/build.ts). */
export function docsPagefindHref(set: DocsSet, locale: Locale) {
  return `${docsLocaleBase(locale, set)}pagefind/pagefind.js`
}

/**
 * The languages a page is available in: English always, plus the languages it has a current
 * translation in, in the site's order. A page's head and the sitemap both use this, so they list
 * the same set (the page itself included).
 */
export function docsLanguageAlternates(translated: readonly Locale[]) {
  return LOCALES.filter((locale) => locale === "en" || translated.includes(locale))
}

/** The languages a page is available in, by its translated languages. */
export function docsAlternates(slug: string, translated: ReadonlyMap<string, readonly Locale[]>) {
  return docsLanguageAlternates(translated.get(slug) ?? [])
}

/**
 * A page's canonical URL: its own address when it is translated (or English), and the English page's
 * when that language only has the fallback (translated pages reuse the English page's headings, so the
 * fallback is the same content in another chrome). Its hreflang alternates list only the languages
 * with a translation, so a fallback page never competes with the English one.
 */
export function docsCanonicalHref(slug: string, set: DocsSet, locale: Locale, translated: boolean) {
  if (locale === "en" || translated) return docsLocaleHref(slug, set, locale)
  return docsHref(slug, set)
}

/**
 * Where a file under the latest docs' `content/` is: its translated language and English slug, or
 * undefined for an English page. Translations live in `content/<locale>/<same path>.mdx`.
 */
export function docsTranslation(file: string) {
  const [first, ...rest] = file.split("/")
  if (!rest.length || !(LOCALES as readonly string[]).includes(first)) return
  return { locale: first as Locale, slug: docsSlug(rest.join("/")) }
}

/** A content file's slug: its path under content/ without `.mdx` or a trailing `/index`. */
export function docsSlug(file: string) {
  const slug = file.replace(/\.mdx$/, "")
  return slug === "index" ? slug : slug.replace(/\/index$/, "")
}

export function getDocsSection(slug: string) {
  return (
    docsSections.find((section) => section.groups.some((group) => group.items.some((item) => item.slug === slug))) ??
    docsSections[0]
  )
}

/**
 * A section in a page's language: its UI labels from the dictionary (`docs.nav.*`) and its page
 * titles from `titles`, a translated page's own frontmatter title by slug. A page without a current
 * translation has no entry, so the English navigation title stays (as do pages in another set).
 */
export function docsSectionTitles(
  section: DocsSection,
  titles: ReadonlyMap<string, string>,
  label: (key: DocsNavLabel) => string,
): DocsSection {
  return {
    ...section,
    title: section.titleKey ? label(section.titleKey) : section.title,
    groups: section.groups.map((group) => ({
      ...group,
      title: group.titleKey ? label(group.titleKey) : group.title,
      items: group.items.map((item) => ({ ...item, title: titles.get(item.slug) ?? item.title })),
    })),
  }
}
