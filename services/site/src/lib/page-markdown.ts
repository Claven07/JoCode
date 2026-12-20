import { translator } from "~/i18n"
import type { ChangelogRelease } from "~/lib/changelog"
import { loadChangelog } from "~/lib/changelog-releases"
import { changelogEntryPageMarkdown, changelogMarkdown } from "~/lib/changelog-markdown"
import { areaKeys, changelogEntryView, changelogView, type ChangelogView } from "~/lib/changelog-notes"
import { fontMarkdown } from "~/lib/font-content"
import { homeMarkdown } from "~/lib/home-markdown"
import { consoleRoute, route, type Locale } from "~/lib/language"
import { markdownDocument, type MarkdownContext } from "~/lib/markdown"
import { extensionMarkdown, productMarkdown } from "~/lib/product-markdown"
import { extensionPages } from "~/component/site/extension-data"
import { allProductPages, productAreas } from "~/component/site/product-data"
import { productDetails } from "~/component/site/product-details"

type PageMarkdown = {
  title: string
  description: string
  markdown: (context: MarkdownContext) => string
  /** Lists releases: the changelog view the page shows, from the releases and the page's query. */
  changelog?: (releases: ChangelogRelease[], query: URLSearchParams) => ChangelogView
  /** Reads the releases themselves. */
  releases?: boolean
  /** The text is English in every locale, so the English URL is canonical. */
  englishOnly?: boolean
  /** A legal draft pending review: served with noindex and left out of llms-full.txt. */
  draft?: boolean
}

/**
 * Every site page with a Markdown version, by its path without the locale. The `.md` URLs, content
 * negotiation, llms.txt and llms-full.txt all read this list.
 */
export const pageMarkdown: Record<string, PageMarkdown> = {
  "/": { title: "Home", description: "JoCode source, features and build instructions", markdown: homeMarkdown },
  "/product": {
    title: "Product",
    description: "JoCode source and available product builds",
    markdown: () => "# JoCode products\n\nJoCode currently publishes source code and build instructions. Packaged product downloads are not yet available.",
  },
  ...Object.fromEntries(
    allProductPages.map((product) => {
      const filter = productAreas[product.slug]
      return [
        `/${product.slug}`,
        {
          title: product.name,
          description: product.slug === "mobile" ? productDetails.mobile.description : product.body,
          markdown: productMarkdown(product.slug),
          changelog: filter
            ? (releases: ChangelogRelease[]) => changelogView(releases, { filter, size: 3 })
            : undefined,
        },
      ]
    }),
  ),
  ...Object.fromEntries(
    extensionPages.map((extension) => [
      extension.product ? `/product/${extension.slug}` : `/extensions/${extension.slug}`,
      { title: extension.name, description: extension.body, markdown: extensionMarkdown(extension.slug) },
    ]),
  ),
  "/changelog": {
    title: "Changelog",
    description: "Release notes for JoCode",
    markdown: changelogMarkdown,
    changelog: (releases, query) =>
      changelogView(releases, { page: Number(query.get("page") ?? 1) || 1, filter: areaKeys(query.getAll("area")) }),
  },
  "/press": {
    title: "JoCode press information",
    description: "JoCode has not published press materials yet",
    markdown: () => "# JoCode press information\n\nJoCode has not published company facts, press contacts, product screenshots, or a media kit.",
  },
  "/brand": {
    title: "JoCode brand assets",
    description: "JoCode has not published a brand guide or logo pack yet",
    markdown: () => "# JoCode brand assets\n\nJoCode does not have a published logo pack or brand guide yet.",
  },
  "/font": {
    title: "Font",
    description: "The JoCode font, how its letters are built, and how to download it",
    markdown: fontMarkdown,
    englishOnly: true,
  },
}

/** A page's Markdown version: one of the pages above, or a release's page, `/changelog/<tag>`. */
export function findPageMarkdown(path: string): PageMarkdown | undefined {
  if (path in pageMarkdown) return pageMarkdown[path]
  const tag = path.match(/^\/changelog\/(v\d[\w.+-]*)$/)?.[1]
  if (!tag) return
  return {
    title: `Changelog ${tag}`,
    description: `Release notes for JoCode ${tag}`,
    markdown: changelogEntryPageMarkdown,
    changelog: (releases) => changelogEntryView(releases, tag),
  }
}

/** The context a page's Markdown reads on the server, with the changelog loaded only for pages that list releases. */
export async function markdownContext(
  locale: Locale,
  page?: PageMarkdown,
  query = new URLSearchParams(),
): Promise<MarkdownContext> {
  const releases = page?.changelog || page?.releases ? (await loadChangelog()).releases : []
  return {
    t: translator(locale),
    route: (path) => route(locale, path),
    consoleRoute: (path) => consoleRoute(locale, path),
    changelog: page?.changelog?.(releases, query),
    releases: page?.releases ? releases : undefined,
  }
}

/**
 * The full Markdown document for a site path, or undefined when the page has no Markdown version
 * (or is a release page for a tag the changelog doesn't have).
 */
export async function renderPageMarkdown(path: string, locale: Locale, query?: URLSearchParams) {
  const page = findPageMarkdown(path)
  if (!page) return
  const context = await markdownContext(locale, page, query)
  if (page.markdown === changelogEntryPageMarkdown && context.changelog?.ok && !context.changelog.entries[0]) return
  return markdownDocument(path, page.markdown, context)
}
