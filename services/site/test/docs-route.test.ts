import { describe, expect, test } from "bun:test"
import type { Locale } from "../src/lib/language"
import { latestDocs, v1Docs } from "../src/docs/config"
import { docsHostRedirect, docsRoute } from "../src/docs/route"

const slugs = {
  latest: ["index"],
  v1: ["index", "config", "ide", "ja", "ja/config", "ja/ide", "zh-cn/config", "pt-br", "nb/config"],
}
const route = (path: string, accept = "text/html") => docsRoute(new URL(path, "https://jocode.example"), accept, slugs)
const page = (set: typeof latestDocs | typeof v1Docs, slug: string, locale: Locale = "en", markdown = false) => ({
  type: "page" as const,
  set,
  slug,
  locale,
  markdown,
  twin: true,
})

describe("current docs routes", () => {
  test("serve the JoCode source guide at the canonical index addresses", () => {
    for (const path of ["/docs", "/docs/", "/docs/index"]) expect(route(path)).toEqual(page(latestDocs, "index"))
    expect(route("/zh/docs")).toEqual(page(latestDocs, "index", "zh"))
    expect(route("/ar/docs/")).toEqual(page(latestDocs, "index", "ar"))
    expect(route("/docs.md")).toEqual(page(latestDocs, "index", "en", true))
    expect(route("/docs/index.md")).toEqual(page(latestDocs, "index", "en", true))
    expect(route("/en/docs/")).toEqual({ type: "redirect", location: "/docs/", status: 301 })
  })

  test("do not serve inherited current docs as JoCode guidance", () => {
    for (const path of ["/docs/config", "/docs/cli/keybinds/", "/docs/console/models", "/zh/docs/config.md"])
      expect(route(path)).toEqual({ type: "gone" })
  })

  test("leave docs assets to the asset binding", () => {
    for (const path of ["/docs/_build/old.css", "/docs/pagefind/pagefind.js", "/docs/assets/x.png", "/docs/llms.txt"])
      expect(route(path)).toEqual({ type: "file", set: latestDocs, path: path.slice("/docs".length) })
  })
})

describe("historical V1 docs routes", () => {
  test("keep V1 pages and their Markdown twins at their historical addresses", () => {
    expect(route("/v1/docs")).toEqual(page(v1Docs, "index"))
    expect(route("/v1/docs/ide/")).toEqual(page(v1Docs, "ide"))
    expect(route("/v1/docs/ja/config")).toEqual(page(v1Docs, "ja/config"))
    expect(route("/v1/docs/config/", "text/markdown")).toEqual(page(v1Docs, "config", "en", true))
    expect(route("/v1/docs/llms.txt")).toEqual({ type: "file", set: v1Docs, path: "/llms.txt" })
  })

  test("normalize old language spellings and leave unavailable integrations unresolved", () => {
    expect(route("/v1/docs/zh/config/")).toEqual({
      type: "redirect",
      location: "/v1/docs/zh-cn/config/",
      status: 301,
    })
    expect(route("/v1/docs/no/config.md")).toEqual({
      type: "redirect",
      location: "/v1/docs/nb/config.md",
      status: 301,
    })
    for (const path of ["/v1/docs/go", "/v1/docs/zen", "/v1/docs/s/abc123", "/v1/docs/nope/"])
      expect(route(path)).toEqual({ type: "missing" })
    expect(route("/v1/docs/config.json")).toEqual({ type: "redirect", location: "/config.json", status: 301 })
  })
})

describe("docs host redirects", () => {
  test("map a JoCode docs subdomain to its parent site", () => {
    const host = (url: string) => docsHostRedirect(new URL(url))
    expect(host("https://docs.jocode.example/")).toBe("https://jocode.example/docs/")
    expect(host("https://docs.jocode.example/docs/ide/?x=1")).toBe("https://jocode.example/docs/ide/?x=1")
    expect(host("https://jocode.example/docs/")).toBeUndefined()
  })
})
