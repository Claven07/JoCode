import { expect, test } from "bun:test"
import { mkdir, writeFile } from "node:fs/promises"
import path from "node:path"
import { resolveConfigPath } from "../src/commands/handlers/mcp/add"
import { tmpdir } from "./fixture/tmpdir"

test("config mutations use the highest-priority JoCode config, then the default JoCode filename", async () => {
  await using directory = await tmpdir()
  const legacy = path.join(directory.path, "opencode.json")
  const preferred = path.join(directory.path, ".jocode", "jocode.jsonc")
  await mkdir(path.dirname(preferred), { recursive: true })
  await Promise.all([writeFile(legacy, "{}"), writeFile(preferred, "{}")])

  expect(await resolveConfigPath(directory.path)).toBe(preferred)
  expect(await resolveConfigPath(path.join(directory.path, "empty"))).toBe(path.join(directory.path, "empty", "jocode.json"))
})

test("config mutations edit an existing legacy config instead of creating a JoCode file beside it", async () => {
  await using directory = await tmpdir()
  const legacy = path.join(directory.path, "opencode.json")
  await writeFile(legacy, "{}")

  expect(await resolveConfigPath(directory.path)).toBe(legacy)
})
