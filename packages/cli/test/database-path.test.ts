import { afterAll, beforeEach, describe, expect, test } from "bun:test"
import fs from "node:fs/promises"
import path from "node:path"
import { assertOwnDatabase, databasePath, importSource } from "../src/database-path"
import { tmpdir } from "./fixture/tmpdir"

const variables = ["JOCODE_DB", "OPENCODE_DB", "JOCODE_DISABLE_CHANNEL_DB", "OPENCODE_DISABLE_CHANNEL_DB"] as const
const previous = Object.fromEntries(variables.map((name) => [name, process.env[name]]))

beforeEach(() => {
  variables.forEach((name) => delete process.env[name])
})

afterAll(() => {
  variables.forEach((name) => {
    if (previous[name] === undefined) delete process.env[name]
    else process.env[name] = previous[name]
  })
})

const data = path.resolve("jocode-data")
const legacyData = path.resolve("opencode-data")
const own = path.resolve("elsewhere", "own.db")

describe("database path", () => {
  test.each([
    ["defaults", {}, path.join(data, "jocode-local.db"), path.join(legacyData, "opencode-local.db")],
    [
      "OPENCODE_DB only names the database to copy",
      { OPENCODE_DB: "custom.db" },
      path.join(data, "jocode-local.db"),
      path.join(legacyData, "custom.db"),
    ],
    [
      "an in-memory OpenCode database is not copied",
      { OPENCODE_DB: ":memory:" },
      path.join(data, "jocode-local.db"),
      undefined,
    ],
    ["an explicit JOCODE_DB is never filled from OpenCode's", { JOCODE_DB: own }, own, undefined],
    ["an in-memory JoCode database", { JOCODE_DB: ":memory:", OPENCODE_DB: "custom.db" }, ":memory:", undefined],
  ])("%s", (_name, env: Record<string, string>, database: string, source: string | undefined) => {
    Object.assign(process.env, env)
    expect(databasePath(data)).toBe(database)
    expect(importSource(legacyData)).toBe(source)
  })

  test("refuses OpenCode's database, also through a link", async () => {
    await using root = await tmpdir()
    const opencode = path.join(root.path, "opencode")
    await fs.mkdir(opencode)
    // A junction needs no privileges on Windows; POSIX ignores the type.
    await fs.symlink(opencode, path.join(root.path, "link"), "junction")

    expect(() => assertOwnDatabase(path.join(opencode, "jocode.db"), opencode)).toThrow("belongs to OpenCode")
    expect(() => assertOwnDatabase(path.join(root.path, "link", "jocode.db"), opencode)).toThrow("belongs to OpenCode")
    process.env.OPENCODE_DB = path.join(root.path, "moved.db")
    expect(() => assertOwnDatabase(path.join(root.path, "moved.db"), opencode)).toThrow("belongs to OpenCode")

    expect(() => assertOwnDatabase(path.join(root.path, "jocode", "jocode.db"), opencode)).not.toThrow()
    expect(() => assertOwnDatabase(":memory:", opencode)).not.toThrow()
  })
})
