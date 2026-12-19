import { describe, expect, test } from "bun:test"
import path from "node:path"
import { WHATS_NEW_FEED_ENABLED } from "./whats-new-machine"

describe("whats-new changelog feed safety", () => {
  test("keeps automatic changelog fetching disabled until a JoCode feed exists", () => {
    expect(WHATS_NEW_FEED_ENABLED).toBe(false)
  })

  test("removes upstream opencode.ai changelog URL and guards fetch calls", async () => {
    const source = await Bun.file(path.join(import.meta.dirname, "whats-new.tsx")).text()

    expect(source).not.toContain("https://opencode.ai/changelog.json")
    expect(source).toContain("export const CHANGELOG_URL: string | undefined = undefined")
    expect(source).toContain("if (!CHANGELOG_URL) return []")
  })

  test("gates whatsNew startup execution in renderer setup", async () => {
    const source = await Bun.file(path.join(import.meta.dirname, "renderer.tsx")).text()

    expect(source).toContain("if (!WHATS_NEW_FEED_ENABLED) return")
  })
})
