import { expect, test } from "bun:test"
import { TextareaRenderable } from "@opentui/core"
import { takeDraft } from "../../src/component/prompt/draft-stash"
import { createAppFixture } from "../fixture/app"
import { tmpdir } from "../fixture/fixture"

for (const viewport of [
  { name: "desktop", width: 120, height: 36 },
  { name: "laptop", width: 100, height: 30 },
  { name: "narrow", width: 80, height: 24 },
] as const) {
  test(`Home Launchpad renders balanced Precision Obsidian hierarchy at ${viewport.name} (${viewport.width}x${viewport.height})`, async () => {
    takeDraft(undefined)
    await using state = await tmpdir()
    await using setup = await createAppFixture({
      state: state.path,
      width: viewport.width,
      height: viewport.height,
      config: {
        animations: false,
        experimental: { "new-designs": true },
        theme: { name: "opencode", mode: "dark" },
      },
    })
    await setup.ready
    await setup.waitFor(() => setup.renderer.currentFocusedEditor instanceof TextareaRenderable)

    const frame = await setup.waitForFrame(
      (value) => value.includes("Precision AI coding agent") && value.includes("enter send") && value.includes("JoCode test"),
    )
    expect(frame).toContain("Precision AI coding agent")
    expect(frame).toContain("type / for commands")
    expect(frame).toContain("enter send")
    expect(frame).toContain("@ files")
    expect(frame).toContain("! shell mode")
    expect(frame).toContain("JoCode test")

    setup.mockInput.pressKey("p", { ctrl: true })
    const palette = await setup.waitForFrame((value) => value.includes("Search commands"))
    expect(palette).toContain("Search commands")
    expect(palette).toContain("esc")
  })
}

test("Home Launchpad collapses secondary hints gracefully at compact heights and supports light theme", async () => {
  takeDraft(undefined)
  await using state = await tmpdir()
  await using setup = await createAppFixture({
    state: state.path,
    width: 60,
    height: 16,
    config: {
      animations: false,
      experimental: { "new-designs": true },
      theme: { name: "opencode", mode: "light" },
    },
  })
  await setup.ready
  await setup.waitFor(() => setup.renderer.currentFocusedEditor instanceof TextareaRenderable)

  const frame = await setup.waitForFrame((value) => value.includes("commands"))
  expect(frame).not.toContain("Precision AI coding agent")
  expect(frame).not.toContain("enter send")
  expect(frame).toContain("ctrl+p")
})
