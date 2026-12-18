import { describe, expect, test } from "bun:test"
import { connectedModelMetadataTags, formatContextLimit } from "./connected-models"

describe("ConnectedModelPicker metadata helpers", () => {
  test("formats context limits across token ranges", () => {
    expect(formatContextLimit(undefined)).toBeUndefined()
    expect(formatContextLimit(0)).toBeUndefined()
    expect(formatContextLimit(800)).toBe("800")
    expect(formatContextLimit(128_000)).toBe("128K")
    expect(formatContextLimit(1_000_000)).toBe("1M")
    expect(formatContextLimit(1_500_000)).toBe("1.5M")
  })

  test("extracts capability tags for both string-array and object input schemas", () => {
    const labels = {
      context: (limit: string) => `${limit} ctx`,
      tools: "Tools",
      reasoning: "Reasoning",
      vision: "Vision",
    }

    expect(
      connectedModelMetadataTags(
        {
          id: "gpt-4.1",
          name: "GPT-4.1",
          providerID: "openai",
          limit: { context: 128_000 },
          capabilities: { toolcall: true, reasoning: true, input: ["text", "image"] },
        },
        labels,
      ),
    ).toEqual(["128K ctx", "Tools", "Reasoning", "Vision"])

    expect(
      connectedModelMetadataTags(
        {
          id: "claude-sonnet-4",
          name: "Claude Sonnet 4",
          providerID: "anthropic",
          limit: { context: 200_000 },
          capabilities: { toolcall: false, reasoning: true, input: { image: true } },
        },
        labels,
      ),
    ).toEqual(["200K ctx", "Reasoning", "Vision"])
  })
})
