import { fromPathname, strip, type Locale } from "~/lib/language"
import { docsSets, latestDocs, v1Docs, type DocsSet } from "./config"
import { docsHref, docsLocaleHref, docsMarkdownHref } from "./lib/navigation"

/**
 * What a request under a docs set's base gets, given each set's page slugs (`virtual:docs-pages`, the
 * list the build prerenders): one of the set's own files, a page or its Markdown twin, or a redirect.
 * The latest docs take the site's locale prefix (`/zh/docs/config/`); English has none, and its
 * prefixed address redirects there. The V1 docs never take one: their slugs carry their own
 * languages (/v1/docs/ja/config/).
 *
 * The JoCode source guide is the only current docs page. Historical V1 docs remain under /v1/docs.
 * Other current-doc URLs return 410 rather than presenting inherited material as JoCode guidance.
 */
export function docsRoute(url: URL, accept: string, slugs: Record<DocsSet["id"], readonly string[]>) {
  const locale = fromPathname(url.pathname)
  const pathname = locale ? strip(url.pathname) : url.pathname
  const set = docsSets.find((set) => `${pathname.replace(/\.md$/, "")}/`.startsWith(set.base))
  if (!set) return
  // The V1 docs keep their own addresses: a locale prefix belongs to the site, not to them
  // (middleware.ts strips it and redirects).
  if (locale && set.id !== "latest") return
  // English has no prefix: /en/docs/... is the same page at /docs/....
  if (locale === "en") return redirect(`${pathname}${url.search}`, 301)
  const pageLocale: Locale = locale ?? "en"

  // Agents try a page's URL plus .md first, which for the intro is /docs.md.
  const path =
    pathname === `${set.base.slice(0, -1)}.md`
      ? `${set.base}index.md`.slice(set.base.length - 1)
      : pathname.slice(set.base.length - 1)
  if (set.files.includes(path.split("/")[1] ?? "")) return { type: "file" as const, set, path }

  const file = path.endsWith(".md")
  const page = file ? path.slice(0, -3) : path
  const slug = page.replace(/^\/|\/$/g, "") || "index"
  if (set.id === "latest" && slug !== "index") return { type: "gone" as const }
  if (set.id === "v1" && !slugs.v1.includes(slug)) return v1Fallback(slug, file, url.search)
  if (!slugs[set.id].includes(slug))
    return { type: "missing" as const }
  const canonical = docsLocaleHref(slug, set, pageLocale)
  if (!file && path.endsWith("/") && !canonical.endsWith("/")) return redirect(canonical, 307)
  // The API reference has no Markdown twin.
  const twin = slug !== "api"
  const markdown = file || (twin && (accept.includes("text/markdown") || accept.includes("text/x-markdown")))
  if (markdown && !twin) return { type: "missing" as const }
  return { type: "page" as const, set, slug, locale: pageLocale, markdown, twin }
}

// The latest docs' languages in the V1 docs' folders, where their names differ.
const v1Locales: Partial<Record<Locale, string>> = { zh: "zh-cn", zht: "zh-tw", br: "pt-br", no: "nb" }

/** A docs subdomain uses the same path on its parent site. */
export function docsHostRedirect(url: URL) {
  if (!url.hostname.startsWith("docs.")) return
  const path = url.pathname.replace(/^\/docs(?=\/|$)/, "") || "/"
  return `https://${url.hostname.slice("docs.".length)}${latestDocs.base.slice(0, -1)}${path}${url.search}`
}

// The V1 docs app's other names for its languages (its middleware), and English's.
const aliases: Record<string, string> = {
  en: "",
  root: "",
  uk: "",
  zh: "zh-cn",
  zht: "zh-tw",
  br: "pt-br",
  pt: "pt-br",
  no: "nb",
  nn: "nb",
}

/** A V1 address that isn't a page, as the V1 docs app answered it, or missing. */
function v1Fallback(slug: string, file: boolean, search: string) {
  const [first, ...rest] = slug.split("/")
  const named = first.toLowerCase()
  const locale = aliases[named] ?? (v1Docs.locales!.includes(named) ? named : undefined)
  const page = locale === undefined ? slug : rest.join("/") || "index"
  const href = (slug: string) => `${file ? docsMarkdownHref(slug, v1Docs) : docsHref(slug, v1Docs)}${search}`
  if (locale !== undefined && locale !== first) return redirect(href(locale ? `${locale}/${page}` : page), 301)
  // V1 share links belong to an external service JoCode does not operate.
  if (first === "s" && rest.length === 1) return { type: "missing" as const }
  // The config schemas the V1 app served beside its pages are the site's.
  if (slug === "config.json" || slug === "tui.json") return redirect(`/${slug}`, 301)
  return { type: "missing" as const }
}

function redirect(location: string, status: number) {
  return { type: "redirect" as const, location, status }
}
