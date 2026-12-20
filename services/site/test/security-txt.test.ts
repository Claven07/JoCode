import { describe, expect, test } from "bun:test"

const text = await Bun.file(new URL("../src/lib/legal/security.txt", import.meta.url)).text()

describe("security contact placeholder", () => {
  test("does not publish an inherited contact or policy as JoCode's", () => {
    expect(text).toContain("JoCode has not published a security contact or disclosure policy.")
    expect(text).toContain("https://github.com/Claven07/JoCode")
    expect(text).not.toMatch(/^(Contact|Policy|Canonical|Expires):/m)
    expect(text.toLowerCase()).not.toContain("opencode")
  })
})
