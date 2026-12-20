import { describe, expect, test } from "bun:test"
import { legacyRedirect } from "../src/lib/legacy"

const get = (path: string, options: { search?: string; method?: string; locale?: "de" | null } = {}) =>
  legacyRedirect({
    path,
    search: options.search ?? "",
    method: options.method ?? "GET",
    locale: options.locale ?? null,
  })

describe("legacy identity boundaries", () => {
  test("do not redirect legacy downloads to upstream binaries", () => {
    for (const method of ["GET", "HEAD"]) {
      const response = get("/download/latest/windows-x64-nsis", { method })
      expect(response?.status).toBe(410)
      expect(response?.headers.get("Location")).toBeNull()
    }
    expect(get("/download/latest/windows-x64-nsis", { method: "POST" })).toBeUndefined()
  })

  test("retire upstream hosted products, accounts, dashboards, legal pages and shares", () => {
    for (const path of [
      "/go",
      "/zen",
      "/zen/go",
      "/pricing",
      "/models",
      "/teams",
      "/enterprise",
      "/black",
      "/console",
      "/data",
      "/auth",
      "/workspace/wrk_123",
      "/stats/models",
      "/legal/privacy-policy",
      "/s/abc123",
    ])
      expect(get(path)?.status).toBe(410)
  })

  test("preserve external inference API paths", () => {
    for (const path of ["/zen/v1/models", "/zen/go/v1/chat/completions", "/go/v1", "/models.json"])
      expect(get(path)).toBeUndefined()
  })

  test("retire inherited assets and upstream brand pages", () => {
    for (const path of [
      "/brand/files/opencode-logo-light.svg",
      "/opencode-brand-assets.zip",
      "/apps/desktop/index.html",
      "/press-media/desktop.zip",
      "/product-videos/desktop.mp4",
      "/product-videos.json",
      "/font/font.woff2",
      "/arcade404/audio/index.html",
      "/arcade404/audio/manifest.json",
      "/arcade404/scene-neutral-1600.webp",
      "/brand.md",
      "/press.md",
    ])
      expect(get(path)?.status).toBe(410)
    for (const path of ["/brand", "/press"]) expect(get(path)?.status).toBe(410)
    for (const path of ["/", "/product"]) expect(get(path)).toBeUndefined()
  })

  test("keep historical V2 docs redirects and reject the unpublished installer", () => {
    const response = get("/v2/docs/config/", { search: "?x=1" })
    expect(response?.status).toBe(301)
    expect(response?.headers.get("Location")).toBe("/docs/config/?x=1")
    expect(get("/v2/install")).toBeUndefined()
    expect(get("/v2/cli.json")).toBeUndefined()
  })
})
