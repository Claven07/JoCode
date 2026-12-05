import { describe, expect, test } from "bun:test"
import { Service } from "@opencode/client/effect/service"
import { OpenCode } from "@opencode/client/promise"
import { Effect } from "effect"
import { spawnSync } from "node:child_process"
import fs from "node:fs/promises"
import os from "node:os"
import path from "node:path"
import { Standalone } from "../src/services/standalone"
import { waitForPlugins } from "../src/services/plugin-startup"
import { isolatedEnv } from "./fixture/environment"

const cliDir = path.resolve(import.meta.dir, "..")
const repoRoot = path.resolve(cliDir, "../..")
const indexEntry = path.join(cliDir, "src/index.ts")
const solidPreload = path.join(cliDir, "node_modules/@opentui/solid/scripts/preload.js")

async function createGitProject(root: string, name: string, branch: string, marker: string) {
  const dir = path.join(root, name)
  await fs.mkdir(path.join(dir, "src"), { recursive: true })
  await fs.writeFile(path.join(dir, "README.md"), `# ${name}\n${marker}\n`)
  await fs.writeFile(path.join(dir, "src", `${name}.ts`), `export const marker = ${JSON.stringify(marker)}\n`)
  const gitCheck = spawnSync("git", ["--version"], { stdio: "ignore" })
  let resolvedBranch: string | undefined
  if (gitCheck.status === 0) {
    spawnSync("git", ["init"], { cwd: dir, stdio: "ignore" })
    spawnSync("git", ["checkout", "-b", branch], { cwd: dir, stdio: "ignore" })
    spawnSync("git", ["config", "user.email", "test@example.com"], { cwd: dir, stdio: "ignore" })
    spawnSync("git", ["config", "user.name", "Test User"], { cwd: dir, stdio: "ignore" })
    spawnSync("git", ["add", "."], { cwd: dir, stdio: "ignore" })
    spawnSync("git", ["commit", "-m", "init"], { cwd: dir, stdio: "ignore" })
    const out = spawnSync("git", ["rev-parse", "--abbrev-ref", "HEAD"], { cwd: dir, encoding: "utf8" })
    if (out.status === 0) resolvedBranch = out.stdout.trim()
  }
  return { dir: await fs.realpath(dir), branch: resolvedBranch }
}

async function runCli(cmd: string[], cwd: string, envRoot: string) {
  const proc = Bun.spawn(cmd, {
    cwd,
    env: isolatedEnv(envRoot, {
      OPENCODE_DISABLE_AUTOUPDATE: "true",
      OPENCODE_DISABLE_MODELS_FETCH: "true",
      NO_PROXY: "127.0.0.1,localhost,::1",
      no_proxy: "127.0.0.1,localhost,::1",
    }),
    stdin: "ignore",
    stdout: "pipe",
    stderr: "pipe",
  })
  const [stdout, stderr, exitCode] = await Promise.all([
    new Response(proc.stdout).text(),
    new Response(proc.stderr).text(),
    proc.exited,
  ])
  return { stdout, stderr, exitCode }
}

describe("CLI multi-project isolation and -C/--cwd security", () => {
  test("launches with -C targeting an external project and isolates two projects completely", async () => {
    const root = await fs.mkdtemp(path.join(os.tmpdir(), "jocode-cli-isolation-"))
    const prevCwd = process.cwd()
    const env = isolatedEnv(root)
    const prevEnv = new Map<string, string | undefined>()
    for (const [k, v] of Object.entries(env)) {
      prevEnv.set(k, process.env[k])
      if (v === undefined) delete process.env[k]
      else process.env[k] = v
    }

    try {
      const alpha = await createGitProject(root, "alpha-app", "feat/alpha-isolation", "alpha-only-secret")
      const beta = await createGitProject(root, "beta-app", "feat/beta-isolation", "beta-only-secret")
      const linkAlpha = path.join(root, "link-to-alpha")
      await fs.symlink(alpha.dir, linkAlpha, process.platform === "win32" ? "junction" : "dir")

      // 1. CLI -C/--cwd handles missing/file paths safely before launching anything
      const badRelativeCwd = await runCli(
        [process.execPath, `--preload=${solidPreload}`, indexEntry, "-C", "../definitely-missing-jocode-dir", "models"],
        alpha.dir,
        root,
      )
      expect(badRelativeCwd.exitCode).toBe(1)
      expect(badRelativeCwd.stdout + badRelativeCwd.stderr).toContain("Directory not found or inaccessible")

      // 2. Starting standalone server via -C targeting symlinked alpha directory resolves inside alpha-app, not JoCode repo
      const relAlphaFromRepo = path.relative(repoRoot, linkAlpha)
      process.chdir(repoRoot)
      await Effect.runPromise(
        Effect.scoped(
          Effect.gen(function* () {
            const endpoint = yield* Standalone.start({
              command: [process.execPath, `--preload=${solidPreload}`, indexEntry, "-C", relAlphaFromRepo, "serve"],
            })
            const client = OpenCode.make({
              baseUrl: endpoint.url,
              headers: Service.headers(endpoint),
            })

            const defaultLoc = yield* Effect.promise(() => client.location.get())
            const realDefault = yield* Effect.promise(() => fs.realpath(defaultLoc.directory))
            expect(realDefault.toLowerCase()).toBe(alpha.dir.toLowerCase())

            // Reject traversal out of project root via file.read endpoint
            const escapedRead = yield* Effect.promise(() =>
              client.file
                .read({ location: { directory: alpha.dir }, path: "../beta-app/README.md" })
                .then(
                  () => ({ ok: true as const }),
                  (err) => ({ ok: false as const, err }),
                ),
            )
            expect(escapedRead.ok).toBe(false)

            // Switch to beta-app and verify VCS, files, shell subprocess cwd, and sessions never reuse alpha-app context
            yield* waitForPlugins(client, alpha.dir)
            yield* waitForPlugins(client, beta.dir)

            if (alpha.branch && beta.branch) {
              let branchA: string | undefined
              let branchB: string | undefined
              for (let i = 0; i < 40; i++) {
                branchA = (yield* Effect.promise(() => client.vcs.get({ location: { directory: alpha.dir } }))).data.branch
                  .current
                branchB = (yield* Effect.promise(() => client.vcs.get({ location: { directory: beta.dir } }))).data.branch
                  .current
                if (branchA === alpha.branch && branchB === beta.branch) break
                yield* Effect.sleep("100 millis")
              }
              expect(branchA).toBe(alpha.branch)
              expect(branchB).toBe(beta.branch)
            }

            const foundAlpha = yield* Effect.promise(() =>
              client.file.find({ location: { directory: alpha.dir }, query: "alpha-app" }),
            )
            const foundBeta = yield* Effect.promise(() =>
              client.file.find({ location: { directory: beta.dir }, query: "alpha-app" }),
            )
            expect(foundAlpha.data.some((entry) => entry.path.includes("alpha-app.ts"))).toBe(true)
            expect(foundBeta.data.some((entry) => entry.path.includes("alpha-app.ts"))).toBe(false)

            // Shell subprocesses inherit each project's own directory
            const shellBeta = yield* Effect.promise(() =>
              client.shell.create({
                location: { directory: beta.dir },
                command: 'node -e "process.stdout.write(process.cwd())"',
              }),
            )
            expect(path.resolve(shellBeta.data.cwd).toLowerCase()).toBe(beta.dir.toLowerCase())

            // Sessions are isolated per project
            const sessA = yield* Effect.promise(() => client.session.create({ location: { directory: alpha.dir } }))
            const sessB = yield* Effect.promise(() => client.session.create({ location: { directory: beta.dir } }))
            expect(sessA.projectID).not.toBe(sessB.projectID)
            expect(path.resolve(sessB.location.directory).toLowerCase()).toBe(beta.dir.toLowerCase())
          }),
        ),
      )
    } finally {
      process.chdir(prevCwd)
      for (const [k, v] of prevEnv) {
        if (v === undefined) delete process.env[k]
        else process.env[k] = v
      }
      await fs.rm(root, { recursive: true, force: true }).catch(() => {})
    }
  }, 45_000)
})
