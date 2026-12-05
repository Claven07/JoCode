import { describe, expect, test } from "bun:test"
import { Service } from "@opencode/client/effect/service"
import { OpenCode } from "@opencode/client/promise"
import { Effect } from "effect"
import { spawnSync } from "node:child_process"
import fs from "node:fs/promises"
import os from "node:os"
import path from "node:path"
import { Standalone } from "../src/services/standalone"
import { selfCommand } from "../src/util/process"
import { waitForPlugins } from "../src/services/plugin-startup"
import { isolatedEnv } from "./fixture/environment"

const cliDir = path.resolve(import.meta.dir, "..")
const repoRoot = path.resolve(cliDir, "../..")
const binJocode = path.join(cliDir, "bin/jocode.cjs")
const indexEntry = path.join(cliDir, "src/index.ts")
const solidPreload = path.join(cliDir, "node_modules/@opentui/solid/scripts/preload.js")

async function withExternalProject(fn: (ctx: { root: string; project: string; gitBranch?: string }) => Promise<void>) {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), "jocode-external-project-"))
  const project = path.join(root, "my-external-app")
  await fs.mkdir(path.join(project, "src"), { recursive: true })
  await fs.writeFile(path.join(project, "package.json"), JSON.stringify({ name: "my-external-app", version: "1.0.0" }))
  await fs.writeFile(path.join(project, "README.md"), "# My External App\nExternal workspace verification.\n")
  await fs.writeFile(path.join(project, "src/hello.ts"), 'export const externalGreeting = "hello from external"\n')

  let gitBranch: string | undefined
  const gitCheck = spawnSync("git", ["--version"], { stdio: "ignore" })
  if (gitCheck.status === 0) {
    spawnSync("git", ["init"], { cwd: project, stdio: "ignore" })
    spawnSync("git", ["checkout", "-b", "feature/external-target"], { cwd: project, stdio: "ignore" })
    spawnSync("git", ["config", "user.email", "test@example.com"], { cwd: project, stdio: "ignore" })
    spawnSync("git", ["config", "user.name", "Test User"], { cwd: project, stdio: "ignore" })
    spawnSync("git", ["add", "."], { cwd: project, stdio: "ignore" })
    spawnSync("git", ["commit", "-m", "init"], { cwd: project, stdio: "ignore" })
    const branchOut = spawnSync("git", ["rev-parse", "--abbrev-ref", "HEAD"], { cwd: project, encoding: "utf8" })
    if (branchOut.status === 0) gitBranch = branchOut.stdout.trim()
  }

  try {
    await fn({ root, project, gitBranch })
  } finally {
    await fs.rm(root, { recursive: true, force: true }).catch(() => {})
  }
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

describe("universal project launch and working directory", () => {
  test("selfCommand preserves Solid preload for source Bun launches outside packages/cli", () => {
    const command = selfCommand()
    expect(command[0]).toBe(process.execPath)
    expect(command.some((part) => part.startsWith("--preload="))).toBe(true)
    expect(command.at(-1)).toBe(path.resolve(process.argv[1]!))
  })

  test("root jocode script preserves caller repo root and never switches to packages/cli", async () => {
    const pkg = await Bun.file(path.join(repoRoot, "package.json")).json()
    expect(pkg.scripts.jocode).not.toContain("--cwd packages/cli")
    expect(pkg.scripts.dev).not.toContain("--cwd packages/cli")

    await using envDir = await fs.mkdtemp(path.join(os.tmpdir(), "jocode-env-")).then((p) => ({
      path: p,
      async [Symbol.asyncDispose]() {
        await fs.rm(p, { recursive: true, force: true }).catch(() => {})
      },
    }))
    // Spawn `--help` via root script (`bun run jocode --help`) from repo root
    const res = await runCli([process.execPath, "run", "jocode", "--help"], repoRoot, envDir.path)
    expect(res.exitCode).toBe(0)
    expect(res.stdout).toContain("--cwd, -C")
  })

  test("bin/jocode.cjs inherits an external project cwd and rejects invalid directories safely", async () => {
    await withExternalProject(async ({ root, project }) => {
      const missing = path.join(root, "does-not-exist")
      const regularFile = path.join(project, "README.md")

      // 1. Launching bin/jocode.cjs from external directory preserves external cwd in --help & commands
      const helpRes = await runCli(["node", binJocode, "--help"], project, root)
      expect(helpRes.exitCode).toBe(0)
      expect(helpRes.stdout).toContain("JoCode command line interface")
      expect(helpRes.stdout).toContain("--cwd, -C")

      // 2. Missing positional directory fails cleanly without ENOENT or falling back
      const missingRes = await runCli(
        [process.execPath, `--preload=${solidPreload}`, indexEntry, missing],
        repoRoot,
        root,
      )
      expect(missingRes.exitCode).toBe(1)
      expect(missingRes.stdout + missingRes.stderr).toContain(`No directory or command named "${missing}"`)
      expect(missingRes.stdout + missingRes.stderr).not.toContain("ENOENT")

      // 3. Invalid --cwd pointing to missing directory or file fails safely
      const badCwdMissing = await runCli(
        [process.execPath, `--preload=${solidPreload}`, indexEntry, "--cwd", missing, "models"],
        repoRoot,
        root,
      )
      expect(badCwdMissing.exitCode).toBe(1)
      expect(badCwdMissing.stdout + badCwdMissing.stderr).toContain("Directory not found or inaccessible")

      const badCwdFile = await runCli(["node", binJocode, "-C", regularFile, "models"], project, root)
      expect(badCwdFile.exitCode).toBe(1)
      expect(badCwdFile.stdout + badCwdFile.stderr).toContain("Not a directory")
    })
  }, 30_000)

  test("standalone server inside an external project uses that project for location, VCS, files, shell, and sessions", async () => {
    await withExternalProject(async ({ root, project, gitBranch }) => {
      const realProject = await fs.realpath(project)
      const prevCwd = process.cwd()
      const env = isolatedEnv(root)
      const prevEnv = new Map<string, string | undefined>()
      for (const [k, v] of Object.entries(env)) {
        prevEnv.set(k, process.env[k])
        if (v === undefined) delete process.env[k]
        else process.env[k] = v
      }

      process.chdir(realProject)
      try {
        await Effect.runPromise(
          Effect.scoped(
            Effect.gen(function* () {
              const endpoint = yield* Standalone.start({
                command: [process.execPath, `--preload=${solidPreload}`, indexEntry, "serve"],
              })
              const client = OpenCode.make({
                baseUrl: endpoint.url,
                headers: Service.headers(endpoint),
              })

              // 1. Default server location (no query location) must resolve to the external project, never packages/cli
              const defaultLoc = yield* Effect.promise(() => client.location.get())
              expect(path.resolve(defaultLoc.directory).toLowerCase()).toBe(realProject.toLowerCase())
              expect(defaultLoc.directory.toLowerCase()).not.toContain(path.join("packages", "cli").toLowerCase())

              // Wait for built-in plugins (including Git VCS provider) to initialize on the location
              yield* waitForPlugins(client, realProject)

              // 2. Git VCS detection belongs to the external project
              if (gitBranch) {
                let currentBranch: string | undefined
                for (let i = 0; i < 40; i++) {
                  const vcs = yield* Effect.promise(() => client.vcs.get({ location: { directory: realProject } }))
                  currentBranch = vcs.data.branch.current
                  if (currentBranch === gitBranch) break
                  yield* Effect.sleep("100 millis")
                }
                expect(currentBranch).toBe(gitBranch)
              }

              // 3. File search, read, and write operate inside the external project
              const found = yield* Effect.promise(() =>
                client.file.find({ location: { directory: realProject }, query: "hello" }),
              )
              expect(found.data.some((entry) => entry.path.replaceAll("\\", "/").endsWith("src/hello.ts"))).toBe(true)

              const readme = yield* Effect.promise(() =>
                client.file.read({ location: { directory: realProject }, path: "README.md" }),
              )
              expect(new TextDecoder().decode(readme)).toContain("External workspace verification")

              yield* Effect.promise(() =>
                client.experimental.file.write({
                  location: { directory: realProject },
                  path: "src/written.txt" as never,
                  payload: new TextEncoder().encode("written-in-external-project"),
                }),
              )
              const written = yield* Effect.promise(() => fs.readFile(path.join(realProject, "src/written.txt"), "utf8"))
              expect(written).toBe("written-in-external-project")

              // 4. Shell execution runs inside the external project root
              const shellRes = yield* Effect.promise(() =>
                client.shell.create({
                  location: { directory: realProject },
                  command: "node -e \"process.stdout.write(process.cwd())\"",
                }),
              )
              expect(path.resolve(shellRes.data.cwd).toLowerCase()).toBe(realProject.toLowerCase())
              let shellOut = ""
              for (let i = 0; i < 60; i++) {
                const out = yield* Effect.promise(() =>
                  client.shell.output({ location: { directory: realProject }, id: shellRes.data.id }),
                )
                shellOut = out.data.output
                if (shellOut.toLowerCase().includes(path.basename(realProject).toLowerCase())) break
                yield* Effect.sleep("100 millis")
              }
              expect(shellOut.toLowerCase()).toContain(path.basename(realProject).toLowerCase())

              // 5. Session creation associates cleanly with the external project
              const created = yield* Effect.promise(() =>
                client.session.create({ location: { directory: realProject }, title: "External project session" }),
              )
              expect(path.resolve(created.location.directory).toLowerCase()).toBe(realProject.toLowerCase())
              expect(created.projectID).toBe(defaultLoc.project.id)
            }),
          ),
        )
      } finally {
        process.chdir(prevCwd)
        for (const [k, v] of prevEnv) {
          if (v === undefined) delete process.env[k]
          else process.env[k] = v
        }
      }
    })
  }, 45_000)
})
