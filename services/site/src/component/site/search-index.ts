import { joinSentences } from "~/i18n/rich"
import { config } from "~/config"
import type { Translate } from "~/i18n"
import { consoleRoute, type Locale } from "~/lib/language"
import { latestDocs } from "~/docs/config"
import { docsHref } from "~/docs/lib/navigation"
import { v1DocsUrl } from "~/lib/docs"
import { docsToc } from "~/lib/docs-content"
import { homeContent } from "~/lib/home-content"
import type { RichText } from "~/lib/markdown"

// The ⌘K search's index and ranking, loaded with a dynamic import the first time the search opens.

export const searchGroups = ["Recent", "Pages", "Sections", "Docs", "Changelog", "Actions"] as const
export type SearchGroup = (typeof searchGroups)[number]

export type SearchAction = "theme" | "settings" | "design" | "device-preview"

export type SearchItem = {
  id: string
  group: SearchGroup
  title: string
  /** Where the item lives, shown beside it: the page, the document or the release. */
  context?: string
  /** More text to search, shown as a snippet when the query only matches here. */
  body?: string
  keywords?: string
  href?: string
  /** What to scroll to once the page is showing: an element ID, a heading's text, or a FAQ question. */
  target?: { id?: string; text?: string; faq?: string }
  action?: SearchAction
}

export type SearchResult = {
  item: SearchItem
  score: number
  /** Matched ranges in the title. */
  title: [number, number][]
  /** A part of the body around the match, with its matched ranges, when the title does not match. */
  snippet?: { text: string; ranges: [number, number][] }
}

export function buildSearchIndex(
  t: Translate,
  route: (path: string) => string,
  locale: Locale,
  dev: boolean,
): SearchItem[] {
  const home = homeContent(t, route, (path) => consoleRoute(locale, path))
  const names = {
    home: t("nav.home"),
    product: t("site.nav.product"),
    press: t("site.footer.press"),
    brand: t("legal.brand"),
  }
  const section = (page: string, path: string, title: string, body?: string, keywords?: string): SearchItem => ({
    id: `section:${path}:${title}`,
    group: "Sections",
    title,
    context: page,
    body,
    keywords,
    href: route(path),
    target: { text: title },
  })
  const pages = [
    { title: names.home, path: "/", body: joinSentences([home.hero.title, ...home.hero.subtitle]) },
    { title: names.product, path: "/product", body: "JoCode source checkout and build instructions." },
    { title: names.brand, path: "/brand", body: "JoCode brand information; downloadable assets are not published." },
    { title: names.press, path: "/press", body: "JoCode press information is not published." },
  ].map(
    (page): SearchItem => ({
      id: `page:${page.path}`,
      group: "Pages",
      title: page.title,
      context: page.path,
      body: page.body,
      href: route(page.path),
    }),
  )
  const homeSections = [
    section(names.home, "/", home.what.title, plainRich(home.what.lead)),
    ...home.what.features.map((feature) => section(names.home, "/", feature.title, feature.body)),
    section(
      names.home,
      "/",
      home.tools.title,
      plainRich(home.tools.lead),
      home.tools.items.map((item) => item.name).join(" "),
    ),
    section(names.home, "/", home.openSource.title, stripTags(home.openSource.lead)),
  ]
  const docs: SearchItem[] = [
    ...docsToc.map((entry) => ({
      id: `docs:intro#${entry.id}`,
      group: "Docs" as const,
      title: entry.label,
      context: "Docs › Source setup",
      body: docsBody(entry.id),
      href: `${docsHref("index", latestDocs)}#${entry.id}`,
      target: { id: entry.id },
    })),
    {
      id: "docs:v1",
      group: "Docs",
      title: "Historical V1 docs",
      context: v1DocsUrl(),
      body: "Historical upstream OpenCode documentation, not JoCode guidance.",
      keywords: "legacy upstream history",
      href: v1DocsUrl(),
    },
  ]
  const actions: SearchItem[] = [
    {
      id: "action:theme",
      group: "Actions",
      title: t("site.search.toggleTheme"),
      keywords: "dark light mode appearance",
      action: "theme",
    },
    ...(import.meta.env.DEV && dev
      ? ([
          { id: "action:settings", group: "Actions", title: "Open Settings", context: "⇧S", action: "settings" },
          { id: "action:design", group: "Actions", title: "Toggle Design mode", context: "⇧D", action: "design" },
          {
            id: "action:device-preview",
            group: "Actions",
            title: "Device preview",
            context: "⇧P",
            keywords: "responsive viewport phone tablet desktop mobile size breakpoint",
            action: "device-preview",
          },
        ] satisfies SearchItem[])
      : []),
  ]
  return [
    ...pages,
    { id: `page:${config.github.repoUrl}`, group: "Pages", title: "GitHub", context: config.github.repoUrl, href: config.github.repoUrl, keywords: "source repo code" },
    ...homeSections,
    ...docs,
    ...actions,
  ]
}
/**
 * Ranks items for a query: every word must match the title, the keywords or the body, as a
 * substring or (in the title) as letters in order. Title matches at the start of a word rank
 * highest, then other title matches, keywords and the body.
 */
export function rank(items: SearchItem[], query: string): SearchResult[] {
  const words = query.toLowerCase().trim().split(/\s+/).filter(Boolean)
  if (words.length === 0) return []
  return items
    .flatMap((item) => {
      const title = item.title.toLowerCase()
      const keywords = `${item.keywords ?? ""} ${item.context ?? ""}`.toLowerCase()
      const body = (item.body ?? "").toLowerCase()
      const matches = words.map((word) => {
        const at = title.indexOf(word)
        if (at >= 0) {
          const start = at === 0 ? 100 : /\W/.test(title[at - 1]) ? 80 : 50
          return {
            score: start + (word.length / title.length) * 20,
            title: [[at, at + word.length]] as [number, number][],
          }
        }
        if (keywords.includes(word)) return { score: 30, title: [] }
        const fuzzy = subsequence(title, word)
        if (fuzzy) return { score: 20 - fuzzy.spread, title: fuzzy.ranges }
        const inBody = body.indexOf(word)
        if (inBody >= 0) return { score: 10, title: [], body: inBody }
        return undefined
      })
      if (matches.some((match) => !match)) return []
      const found = matches.filter((match) => match !== undefined)
      const ranges = merge(found.flatMap((match) => match.title))
      const bodyAt = found.find((match) => "body" in match && match.body !== undefined)
      const snippet =
        ranges.length === 0 && bodyAt && "body" in bodyAt && bodyAt.body !== undefined
          ? snip(item.body ?? "", bodyAt.body, words)
          : undefined
      // Pages and actions edge ahead of sections with the same score.
      const weight = item.group === "Pages" ? 6 : item.group === "Actions" ? 4 : item.group === "Changelog" ? -2 : 0
      return [{ item, score: found.reduce((sum, match) => sum + match.score, 0) + weight, title: ranges, snippet }]
    })
    .sort((a, b) => b.score - a.score)
    .filter(
      // Legal documents repeat some headings (one per state); one row each is enough.
      (result, index, all) =>
        all.findIndex(
          (other) => other.item.title === result.item.title && other.item.context === result.item.context,
        ) === index,
    )
}

/** The word's letters in order in `text`, preferring runs; undefined when they are not all there. */
function subsequence(text: string, word: string) {
  if (word.length < 2) return undefined
  const indices = [...word].reduce<number[] | undefined>((acc, letter) => {
    if (!acc) return undefined
    const next = text.indexOf(letter, (acc.at(-1) ?? -1) + 1)
    return next < 0 ? undefined : [...acc, next]
  }, [])
  if (!indices) return undefined
  const spread = indices[indices.length - 1] - indices[0] - word.length + 1
  // Letters scattered across a long title are noise, not a match.
  if (spread > word.length * 3) return undefined
  return { spread, ranges: merge(indices.map((index): [number, number] => [index, index + 1])) }
}

function merge(ranges: [number, number][]) {
  return [...ranges]
    .sort((a, b) => a[0] - b[0])
    .reduce<[number, number][]>((acc, range) => {
      const last = acc.at(-1)
      if (last && range[0] <= last[1]) last[1] = Math.max(last[1], range[1])
      else acc.push([range[0], range[1]])
      return acc
    }, [])
}

function snip(body: string, at: number, words: string[]) {
  const start = Math.max(0, body.lastIndexOf(" ", Math.max(0, at - 32)) + 1)
  const text = `${start > 0 ? "…" : ""}${body.slice(start, start + 120).trim()}${body.length > start + 120 ? "…" : ""}`
  const lower = text.toLowerCase()
  const ranges = words.flatMap((word) => {
    const index = lower.indexOf(word)
    return index >= 0 ? [[index, index + word.length] as [number, number]] : []
  })
  return { text, ranges: merge(ranges) }
}

function plainRich(value: RichText) {
  return value.map((part) => (typeof part === "string" ? part : "text" in part ? part.text : part.code)).join("")
}

function stripTags(html: string) {
  return html.replace(/<[^>]+>/g, "")
}

function docsBody(id: string) {
  const bodies: Record<string, string> = {
    "run-from-source": "Clone the JoCode repository, install workspace dependencies with Bun, and run the development CLI.",
    configuration: "Current configuration and compatibility details are maintained with the source repository.",
    source: "JoCode source repository on GitHub.",
  }
  return bodies[id]
}
