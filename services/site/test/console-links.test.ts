import { describe, expect, test } from "bun:test"
import { siteLinks } from "~/component/site/links"
import { translator } from "~/i18n"
import { consoleRoute, localized, route } from "~/lib/language"

const t = translator("en")
const de = (path: string) => consoleRoute("de", path)

describe("consoleRoute", () => {
  test("prefixes the Console's marketing pages for non-English pages", () => {
    for (const path of [
      "/console",
      "/console/models",
      "/console/go",
      "/console/enterprise",
      "/console/teams",
      "/console/support",
      "/console/integrations",
    ])
      expect(consoleRoute("de", path)).toBe(`/de${path}`)
    expect(consoleRoute("ru", "/console/go#console-go-plan-go")).toBe("/ru/console/go#console-go-plan-go")
    expect(consoleRoute("de", "/de/console/models/")).toBe("/de/console/models/")
    expect(consoleRoute("de", "/console/models?sort=price")).toBe("/de/console/models?sort=price")
  })

  test("leaves English and the Console's app pages alone", () => {
    expect(consoleRoute("en", "/console/go")).toBe("/console/go")
    for (const path of [
      "/console/workspace",
      "/console/login",
      "/console/funnel/v1.js",
      "/console/sitemap.xml",
      "/auth",
    ])
      expect(consoleRoute("de", path)).toBe(path)
  })

  test("matches marketing pages exactly, not their subpaths", () => {
    expect(consoleRoute("de", "/console/models/compare")).toBe("/console/models/compare")
    expect(consoleRoute("de", "/console/integrations/slack")).toBe("/console/integrations/slack")
  })

  test("keeps the middleware redirect for prefixed Console URLs", () => {
    // localized() excludes /console, so /de/console 301s to /console until the Console serves it.
    expect(localized("/console")).toBe(false)
    expect(localized("/console/go")).toBe(false)
    expect(route("de", "/de/console")).toBe("/console")
  })
})

describe("JoCode website links", () => {
  test("only links to active JoCode site pages and the JoCode repository", () => {
    const links = siteLinks(t, (path) => route("de", path))
    expect(links.nav.map((item) => item.id)).toEqual(["docs", "products", "github"])
    expect(links.columns.some((column) => column.title === "Anomaly")).toBe(false)
    expect(links.secondary.some((item) => /\/(?:console|changelog|press|brand|legal)(?:\/|$)/.test(item.href))).toBe(false)
    expect(
      links.columns.some((column) => column.links.some((item) => /\/(?:console|changelog|press|brand|legal)(?:\/|$)/.test(item.href))),
    ).toBe(false)
  })
})
