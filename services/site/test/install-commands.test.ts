import { describe, expect, test } from "bun:test"
import { desktopInstall, docsInstalls, installs, sdkInstalls } from "../src/lib/install-commands"
import { getDownloadHref } from "../src/lib/desktop-build"
import { legacyRedirect } from "../src/lib/legacy"

describe("JoCode installation surfaces", () => {
  test("only expose the verified source checkout", () => {
    const commands = [
      ...installs.map((item) => item.command),
      ...docsInstalls.map((item) => item.code),
      ...sdkInstalls.map((item) => item.command),
      desktopInstall.command,
    ]

    expect(commands).toEqual([
      "git clone https://github.com/Claven07/JoCode.git",
      "git clone https://github.com/Claven07/JoCode.git",
      "git clone https://github.com/Claven07/JoCode.git",
    ])
    expect(commands.join(" ")).not.toMatch(/opencode\.ai|anomalyco|opencode-desktop|opencode-beta/i)
    expect(sdkInstalls).toEqual([])
  })

  test("desktop release actions never resolve to upstream binaries", () => {
    expect(getDownloadHref("darwin-aarch64-dmg")).toBe("https://github.com/Claven07/JoCode/releases")
    expect(
      legacyRedirect({ path: "/download/latest/darwin-aarch64-dmg", search: "", method: "GET", locale: null })?.status,
    ).toBe(410)
  })
})
