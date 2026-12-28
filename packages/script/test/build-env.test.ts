import { expect, test } from "bun:test"
import path from "node:path"

// build:windows and the desktop's WSL build pass the JOCODE_ names. Release workflows still set the OPENCODE_ names.
test.each([
  ["JOCODE_", { JOCODE_CHANNEL: "latest", JOCODE_VERSION: "9.8.7" }],
  ["OPENCODE_", { OPENCODE_CHANNEL: "latest", OPENCODE_VERSION: "9.8.7" }],
])("builds take their channel and version from the %s variables", async (_, settings) => {
  const index = JSON.stringify(path.join(import.meta.dir, "../src/index.ts"))
  const child = Bun.spawn(
    [process.execPath, "-e", `const { Script } = await import(${index}); console.log(Script.channel, Script.version)`],
    {
      env: {
        ...process.env,
        JOCODE_CHANNEL: undefined,
        JOCODE_VERSION: undefined,
        OPENCODE_CHANNEL: undefined,
        OPENCODE_VERSION: undefined,
        ...settings,
      },
      stdout: "pipe",
    },
  )
  const [stdout, code] = await Promise.all([new Response(child.stdout).text(), child.exited])
  expect(code).toBe(0)
  expect(stdout.trim().split(/\r?\n/).at(-1)).toBe("latest 9.8.7")
})
