import { describe, expect, test } from "bun:test"
import { fileURLToPath } from "node:url"
// SolidStart's own file router, which builds the route manifest the app serves /sitemap-pages.xml from.
import { DEFAULT_EXTENSIONS } from "../node_modules/@solidjs/start/dist/config/constants.js"
import { SolidStartServerFileRouter } from "../node_modules/@solidjs/start/dist/config/fs-router.js"
import { config } from "~/config"
import type { ChangelogRelease } from "~/lib/changelog"
import { LOCALES, strip } from "~/lib/language"
import {
  sitemapExclusion,
  sitemapExclusions,
  sitemapFiles,
  sitemapIndexXml,
  sitemapLimits,
  sitemapPages,
  sitemapXml,
  unlistedRoutes,
} from "~/lib/sitemap"

const router = new SolidStartServerFileRouter({
  dir: fileURLToPath(new URL("../src/routes", import.meta.url)),
  extensions: DEFAULT_EXTENSIONS,
})
const manifest: { path: string; page?: boolean }[] = await router.getRoutes()
const routes = manifest.filter((route) => route.page).map((route) => route.path)

const release = (index: number): ChangelogRelease => ({
  tag: `v2.0.${index}`,
  name: `v2.0.${index}`,
  // One release a day, so none merge.
  date: new Date(Date.UTC(2026, 0, 1) + index * 86_400_000).toISOString(),
  url: `https://github.com/Claven07/JoCode/releases/tag/v2.0.${index}`,
  highlights: [],
  sections: [],
  notes: {
    features: [{ title: `Feature ${index}`, body: "", areas: ["Core"], prs: [], credits: [] }],
    breaking: [],
    improved: [{ text: `Improvement ${index}`, areas: ["Core"], prs: [], credits: [] }],
    fixed: [],
    media: [],
  },
})
const releases = Array.from({ length: 3 }, (_, index) => release(index + 1)).toReversed()
const xml = sitemapXml(sitemapPages(routes, { releases }))
const urls = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => match[1])

describe("sitemap", () => {
  test("/sitemap.xml is an index of this site's active pages and docs sitemaps", () => {
    const index = sitemapIndexXml(sitemapFiles)
    const files = [...index.matchAll(/<sitemap><loc>([^<]+)<\/loc><\/sitemap>/g)].map((match) => match[1])
    expect(index).toContain('<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">')
    expect(files).toEqual(sitemapFiles.map((file) => `${config.baseUrl}${file}`))
    expect(files).toContain(`${config.baseUrl}/sitemap-pages.xml`)
    expect(files).toContain(`${config.baseUrl}/docs/sitemap.xml`)
    expect(files).not.toContain(`${config.baseUrl}/console/sitemap.xml`)
    expect(files.some((file) => file === `${config.baseUrl}/sitemap.xml`)).toBe(false)
  })

  test("lists every public page route, or excludes it with a reason", () => {
    expect(unlistedRoutes(routes)).toEqual([])
    const listed = new Set(urls.map((url) => strip(new URL(url).pathname)))
    const missing = routes
      .map((path) => (path.length > 1 ? path.replace(/\/$/, "") : path))
      .filter((path) => !/[:*]/.test(path) && !sitemapExclusion(path) && !listed.has(path))
    expect(missing).toEqual([])
  })

  test("every exclusion still matches a route", () => {
    const stale = Object.keys(sitemapExclusions).filter(
      (pattern) =>
        !routes.some((path) =>
          pattern.endsWith("/*") ? path.startsWith(pattern.slice(0, -2)) : path.replace(/(.)\/$/, "$1") === pattern,
        ),
    )
    expect(stale).toEqual([])
  })

  test("every URL is served by a page route", () => {
    const patterns = routes
      .filter((path) => !sitemapExclusion(path.replace(/(.)\/$/, "$1")))
      .map((path) => ({
        path,
        regex: new RegExp(
          `^${path
            .replace(/(.)\/$/, "$1")
            .replace(/\*[^/]*/g, ".+")
            .replace(/:[^/]+/g, "[^/]+")}$`,
        ),
      }))
    const tags = new Set(releases.map((item) => item.tag))
    const unserved = urls.filter((url) => {
      expect(url.startsWith(`${config.baseUrl}/`)).toBe(true)
      const path = strip(new URL(url).pathname)
      // A dynamic URL must come from the data its page reads: the catch-all 404 is excluded above.
      const tag = path.match(/^\/changelog\/([^/]+)$/)?.[1]
      if (tag) return !tags.has(tag)
      return !patterns.some((pattern) => pattern.regex.test(path))
    })
    expect(unserved).toEqual([])
    expect(new Set(urls).size).toBe(urls.length)
  })

  test("lists localized JoCode source pages and leaves retired product pages out", () => {
    expect(urls.filter((url) => strip(new URL(url).pathname) === "/")).toHaveLength(LOCALES.length)
    expect(xml).toContain(`<xhtml:link rel="alternate" hreflang="zh-Hans" href="${config.baseUrl}/zh/product"/>`)
    expect(xml).toContain(`<xhtml:link rel="alternate" hreflang="x-default" href="${config.baseUrl}/product"/>`)
    expect(urls.some((url) => /\/(brand|press|desktop|mobile|terminal|sdk|mini|font|changelog|legal)(\/|$)/.test(url))).toBe(false)
    expect(urls.some((url) => /\/(dev|workspace|console|data)(\/|$)/.test(url))).toBe(false)
  })

  test("does not advertise unpublished releases or inherited font materials", () => {
    expect(urls.some((url) => /\/changelog(\/|$)/.test(new URL(url).pathname))).toBe(false)
    expect(urls.some((url) => new URL(url).pathname.endsWith("/font"))).toBe(false)
    expect(urls.some((url) => /\/(brand|press)(\/|$)/.test(new URL(url).pathname))).toBe(false)
  })

  test("leaves out retired hosted services", () => {
    expect(urls.some((url) => /\/zen(\/|$)/.test(new URL(url).pathname))).toBe(false)
  })

  test("stays inside the single-file limits with the most releases the changelog loads", () => {
    const most = sitemapXml(
      sitemapPages(routes, { releases: Array.from({ length: 300 }, (_, index) => release(index + 1)) }),
    )
    expect(most.match(/<loc>/g)?.length ?? 0).toBeLessThan(sitemapLimits.urls)
    expect(new TextEncoder().encode(most).length).toBeLessThan(sitemapLimits.bytes)
  })
})
