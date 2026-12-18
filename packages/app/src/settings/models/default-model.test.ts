import { describe, expect, test } from "bun:test"
import type { ConfigEntry } from "@opencode/client/promise"
import { createRoot, createSignal } from "solid-js"
import { createDefaultModelSelection, extractGlobalDefaultModel, parseDefaultModelRef } from "./default-model"

describe("default model selection", () => {
  test("extracts latest global document default model", () => {
    const entries = [
      {
        type: "document",
        source: "global",
        path: "/home/user/.config/opencode/opencode.json",
        exists: true,
        writable: true,
        info: { model: "openai/gpt-4.1" },
      },
      {
        type: "directory",
        directory: "/repo",
      },
      {
        type: "document",
        source: "project",
        path: "/repo/opencode.json",
        exists: true,
        writable: true,
        info: { model: "anthropic/claude-sonnet-4" },
      },
    ] as unknown as ConfigEntry[]

    expect(extractGlobalDefaultModel(entries)).toBe("openai/gpt-4.1")
    expect(parseDefaultModelRef("anthropic/claude-sonnet-4#high")).toEqual({
      providerID: "anthropic",
      modelID: "claude-sonnet-4",
      variant: "high",
    })
  })

  test("coalesces default model and variant updates into a single config write", async () => {
    const writes: string[] = []

    await createRoot(async (dispose) => {
      try {
        const [current, setCurrent] = createSignal("")

        const selection = createDefaultModelSelection(
          {
            ready: Object.assign(() => true, { promise: undefined }),
            listed: () => [],
            find: () => undefined,
            favorite: { list: () => [], toggle() {} },
            setVisibility() {},
          },
          {
            current,
            select: (value) => {
              writes.push(value)
              setCurrent(value)
            },
          },
        )

        selection.set({ providerID: "openai", modelID: "gpt-4.1" })
        selection.variant.set("medium")
        await Promise.resolve()

        expect(writes).toEqual(["openai/gpt-4.1#medium"])
        selection.set({ providerID: "anthropic", modelID: "claude-sonnet-4" })
        await Promise.resolve()
        expect(writes).toEqual(["openai/gpt-4.1#medium", "anthropic/claude-sonnet-4"])
      } finally {
        dispose()
      }
    })
  })
})
