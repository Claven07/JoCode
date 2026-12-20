import { describe, expect, test } from "bun:test"
import { latestDocs } from "../src/docs/config"
import {
  docsAlternates,
  docsCanonicalHref,
  docsLocaleHref,
  docsLocaleMarkdownHref,
  docsPagefindHref,
  docsTranslation,
} from "../src/docs/lib/navigation"
import { renderSitemap } from "../src/docs/lib/sitemap"

describe("latest docs languages", () => {
  test("English keeps the set's base and the rest take the site's prefix", () => {
    expect(docsLocaleHref("config", latestDocs, "en")).toBe("/docs/config/")
    expect(docsLocaleHref("index", latestDocs, "en")).toBe("/docs/")
    expect(docsLocaleHref("config", latestDocs, "zh")).toBe("/zh/docs/config/")
    expect(docsLocaleHref("index", latestDocs, "ar")).toBe("/ar/docs/")
    expect(docsLocaleHref("api", latestDocs, "zh")).toBe("/zh/docs/api")
  })

  test("a page's Markdown twin and search index live in its language too", () => {
    expect(docsLocaleMarkdownHref("index", latestDocs, "zh")).toBe("/zh/docs/index.md")
    expect(docsLocaleMarkdownHref("config", latestDocs, "zh")).toBe("/zh/docs/config.md")
    expect(docsPagefindHref(latestDocs, "zh")).toBe("/zh/docs/pagefind/pagefind.js")
    expect(docsPagefindHref(latestDocs, "en")).toBe("/docs/pagefind/pagefind.js")
  })

  test("a translation is a locale folder with the English file's path", () => {
    expect(docsTranslation("zh/index.mdx")).toEqual({ locale: "zh", slug: "index" })
    expect(docsTranslation("zht/build/plugins/server.mdx")).toEqual({ locale: "zht", slug: "build/plugins/server" })
    expect(docsTranslation("zh/foo/index.mdx")).toEqual({ locale: "zh", slug: "foo" })
    expect(docsTranslation("index.mdx")).toBeUndefined()
    expect(docsTranslation("build/plugins/server.mdx")).toBeUndefined()
    // A file named like a language is still an English page.
    expect(docsTranslation("zh.mdx")).toBeUndefined()
  })

  test("alternates list English and the languages with a translation, in the site's order", () => {
    const translated = new Map([["instructions", ["zh", "ja"] as const]])
    expect(docsAlternates("instructions", translated)).toEqual(["en", "zh", "ja"])
    expect(docsAlternates("config", translated)).toEqual(["en"])
  })

  test("a fallback page canonicalises to English; a translated page to itself", () => {
    expect(docsCanonicalHref("instructions", latestDocs, "zh", true)).toBe("/zh/docs/instructions/")
    expect(docsCanonicalHref("instructions", latestDocs, "zh", false)).toBe("/docs/instructions/")
    expect(docsCanonicalHref("instructions", latestDocs, "en", true)).toBe("/docs/instructions/")
  })
})

describe("docs sitemap", () => {
  const site = new URL("https://jocode.example")
  const xml = renderSitemap(site, new Map([["index", ["zh"] as const]]), ["index"])
  const urls = [...xml.matchAll(/<url><loc>([^<]+)<\/loc>(.*?)<\/url>/g)].map((match) => ({
    loc: match[1],
    links: [...match[2].matchAll(/hreflang="([^"]+)" href="([^"]+)"/g)].map((link) => ({
      hreflang: link[1],
      href: link[2],
    })),
  }))
  const at = (path: string) => urls.find((url) => new URL(url.loc).pathname === path)

  test("lists the current source guide and its translation with shared alternates", () => {
    expect(at("/docs/")?.links).toEqual([
      { hreflang: "en", href: "https://jocode.example/docs/" },
      { hreflang: "zh-Hans", href: "https://jocode.example/zh/docs/" },
      { hreflang: "x-default", href: "https://jocode.example/docs/" },
    ])
    expect(at("/zh/docs/")?.links).toEqual(at("/docs/")?.links)
  })

  test("leaves fallback pages and untranslated languages out", () => {
    const englishOnly = renderSitemap(site, new Map(), ["index"])
    const englishUrls = [...englishOnly.matchAll(/<url><loc>([^<]+)<\/loc>(.*?)<\/url>/g)].map((match) => ({
      loc: match[1],
      links: [...match[2].matchAll(/hreflang="([^"]+)" href="([^"]+)"/g)].map((link) => ({
        hreflang: link[1],
        href: link[2],
      })),
    }))
    expect(englishUrls.some((url) => new URL(url.loc).pathname === "/zh/docs/")).toBe(false)
    expect(englishUrls[0]?.links).toEqual([
      { hreflang: "en", href: "https://jocode.example/docs/" },
      { hreflang: "x-default", href: "https://jocode.example/docs/" },
    ])
    expect(xml).toContain('xmlns:xhtml="http://www.w3.org/1999/xhtml"')
  })
})
