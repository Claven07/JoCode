import { expect, test } from "bun:test"
import fs from "node:fs/promises"
import path from "node:path"
import { isolatedEnv } from "./fixture/environment"
import { tmpdir } from "./fixture/tmpdir"

// Upstream OpenCode keeps its registrations in the `opencode` state directory, which JoCode's former name also used.
// A server registered there can be a running OpenCode service, which JoCode must never adopt, stop or unregister.

const cli = path.join(import.meta.dir, "../src/index.ts")
const fixture = path.join(import.meta.dir, "../../client/test/fixture/service.ts")
// The fixture's "graceful" server reports the version the CLI under test runs as, and "old" reports another one.
const release = ["--define", 'JOCODE_VERSION:"test"', "--define", 'JOCODE_CHANNEL:"latest"']

test.each([
  ["the same version", "graceful"],
  ["another version", "old"],
])("service commands do not adopt or stop an upstream server of %s", async (_, mode) => {
  await using root = await tmpdir()
  await using upstream = await register(root.path, "opencode", mode)

  expect(await jocode(root.path, "service", "status")).toEqual({ code: 0, stdout: "stopped", stderr: "" })
  expect(await jocode(root.path, "service", "stop")).toEqual({ code: 0, stdout: "", stderr: "" })

  expect(await upstream.running()).toBe(true)
  expect(await Bun.file(upstream.file).json()).toEqual(upstream.info)
  expect(await Bun.file(path.join(root.path, "state", "jocode", "service.json")).exists()).toBe(false)
})

test("service stop removes only the JoCode server and its registration", async () => {
  await using root = await tmpdir()
  await using upstream = await register(root.path, "opencode", "graceful")
  // A JoCode server of another version is still JoCode's to stop.
  await using own = await register(root.path, "jocode", "old")

  expect(await jocode(root.path, "service", "stop")).toEqual({ code: 0, stdout: "", stderr: "" })

  expect(await own.running()).toBe(false)
  expect(await Bun.file(own.file).exists()).toBe(false)
  expect(await upstream.running()).toBe(true)
  expect(await Bun.file(upstream.file).json()).toEqual(upstream.info)
})

async function register(root: string, directory: "jocode" | "opencode", mode: string) {
  const file = path.join(root, "state", directory, "service.json")
  await fs.mkdir(path.dirname(file), { recursive: true })
  const server = Bun.spawn([process.execPath, fixture, file, mode], { stdout: "ignore", stderr: "inherit" })
  for (let attempt = 0; attempt < 600 && !(await Bun.file(file).exists()); attempt++) await Bun.sleep(10)
  return {
    file,
    info: await Bun.file(file).json(),
    running: () => Promise.race([server.exited.then(() => false), Bun.sleep(500).then(() => true)]),
    async [Symbol.asyncDispose]() {
      server.kill()
      await server.exited
    },
  }
}

async function jocode(root: string, ...args: string[]) {
  const child = Bun.spawn([process.execPath, ...release, cli, ...args], {
    env: isolatedEnv(root),
    stdout: "pipe",
    stderr: "pipe",
  })
  const [code, stdout, stderr] = await Promise.all([
    child.exited,
    new Response(child.stdout).text(),
    new Response(child.stderr).text(),
  ])
  return { code, stdout: stdout.trim(), stderr: stderr.trim() }
}
