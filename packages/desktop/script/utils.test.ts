import { describe, expect, test } from "bun:test"
import { downloadCliToResources } from "./utils"

describe("desktop CLI upstream download kill-switch", () => {
  test("refuses to download upstream @jocode/cli packages", async () => {
    await expect(downloadCliToResources("dev")).rejects.toThrow(/JoCode release package .* is unavailable/)
  })
})
