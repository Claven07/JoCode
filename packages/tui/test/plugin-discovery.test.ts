import { expect, test } from "bun:test"
import { mkdtemp, rm } from "node:fs/promises"
import os from "node:os"
import path from "node:path"
import { localPluginDirectories, mergePluginTargets } from "../src/plugin/discovery"

test("does not load plugins from the home directory's .opencode", async () => {
  const home = await mkdtemp(path.join(os.tmpdir(), "jocode-plugin-home-"))
  const previous = process.env.JOCODE_TEST_HOME
  process.env.JOCODE_TEST_HOME = home
  try {
    const config = path.join(home, "config")
    expect(await localPluginDirectories(home, config)).toEqual([path.join(config, "plugins")])
    const project = path.join(home, "project")
    expect(await localPluginDirectories(project, config)).toEqual([
      path.join(config, "plugins"),
      path.join(project, ".opencode", "plugins"),
    ])
  } finally {
    if (previous === undefined) delete process.env.JOCODE_TEST_HOME
    else process.env.JOCODE_TEST_HOME = previous
    await rm(home, { recursive: true, force: true })
  }
})

test("deduplicates equivalent local plugin targets while retaining the final source", () => {
  const directory = "/project"
  const discovered = { entry: "/project/.opencode/plugins/example", install: true, optional: true }
  const server = { entry: "./.opencode/plugins/example", install: false, optional: true }

  expect(mergePluginTargets([discovered, server], directory)).toEqual([server])
})

test("preserves the first target position when a later source overrides it", () => {
  const first = { entry: "example", install: true, optional: true }
  const other = { entry: "other", install: true, optional: true }
  const configured = { entry: { package: "example", options: { enabled: true } }, install: true, optional: false }

  expect(mergePluginTargets([first, other, configured], "/project")).toEqual([configured, other])
})
