import { describe, expect, test } from "bun:test"
import { Service } from "@opencode/client/effect/service"
import { OpenCode } from "@opencode/client/promise"
import { Effect } from "effect"
import { existsSync } from "node:fs"
import { copyFile, mkdir, readFile, rm, writeFile } from "node:fs/promises"
import { spawnSync } from "node:child_process"
import os from "node:os"
import path from "node:path"
import { NativeArch } from "../../../script/native-arch"
import { verifyArtifact } from "../script/verify-artifact"
import {
  platformTarget,
  renderThirdPartyNotices,
  renderWindowsReadme,
  resolveCatalogSpec,
  stageWindowsArtifact,
  targetBinaryFile,
  targetBinaryName,
  validateWindowsArtifactDir,
  WINDOWS_ARTIFACT_FILES,
} from "../script/windows-dist"
import { AppArchive } from "../src/app-archive"
import { Standalone } from "../src/services/standalone"
import { isolatedEnv } from "./fixture/environment"

const cliDir = path.resolve(import.meta.dirname, "..")
const repoRoot = path.resolve(cliDir, "../..")
const builtDir = path.join(cliDir, "dist", "windows-x64")
const builtExe = path.join(builtDir, "jocode.exe")
const builtArchive = path.join(cliDir, ".cache", "bun-app-archive.bin")

function makeSyntheticPe(machine: number) {
  const buf = Buffer.alloc(256, 0)
  buf.write("MZ", 0, "ascii")
  buf.writeUInt32LE(0x40, 0x3c)
  buf.writeUInt32LE(0x4550, 0x40)
  buf.writeUInt16LE(machine, 0x44)
  return buf
}

function noBunPath(includeGit = true) {
  const systemRoot = process.env.SystemRoot || "C:\\Windows"
  const dirs = [
    path.join(systemRoot, "System32"),
    systemRoot,
    path.join(systemRoot, "System32", "WindowsPowerShell", "v1.0"),
  ]
  if (!includeGit) return dirs.join(";")
  const git = spawnSync("where", ["git"], { encoding: "utf8" })
  const gitExe = git.status === 0 ? git.stdout.split(/\r?\n/)[0]?.trim() : undefined
  if (gitExe) dirs.push(path.dirname(gitExe))
  return dirs.join(";")
}

describe("Windows standalone distribution", () => {
  test("maps targets and binary filenames cleanly", () => {
    expect(targetBinaryName("win32")).toBe("jocode")
    expect(targetBinaryFile("win32")).toBe("jocode.exe")
    expect(targetBinaryName("linux")).toBe("opencode")
    expect(targetBinaryFile("linux")).toBe("opencode")
    expect(platformTarget({ os: "win32", arch: "x64" })).toBe("windows-x64")
    expect(platformTarget({ os: "win32", arch: "x64", avx2: false })).toBe("windows-x64-baseline")
    expect(platformTarget({ os: "win32", arch: "arm64" })).toBe("windows-arm64")
    expect(platformTarget({ os: "linux", arch: "x64", abi: "musl", avx2: false })).toBe("linux-x64-baseline-musl")
    expect(resolveCatalogSpec("@opentui/core", "catalog:", { "@opentui/core": "0.9.13" })).toBe("@opentui/core@0.9.13")
    expect(resolveCatalogSpec("@opencode/pty", "0.6.0", {})).toBe("@opencode/pty@0.6.0")
    expect(() => resolveCatalogSpec("missing-pkg", "catalog:", {})).toThrow("Missing catalog entry for missing-pkg")
  })

  test("stages clean Windows artifact layout and rejects forbidden files or wrong arch", async () => {
    const root = path.join(os.tmpdir(), `jocode-stage-${crypto.randomUUID()}`)
    const staging = path.join(root, "dist", "windows-x64")
    const fakeBin = path.join(root, "build-out", "jocode.exe")
    await mkdir(path.dirname(fakeBin), { recursive: true })
    await writeFile(fakeBin, makeSyntheticPe(0x8664))

    try {
      await stageWindowsArtifact({
        repoRoot,
        binaryPath: fakeBin,
        distDir: staging,
        arch: "x64",
        version: "2.4.4",
        channel: "latest",
      })
      await validateWindowsArtifactDir(staging, "x64")
      await verifyArtifact(staging)

      const readme = await readFile(path.join(staging, "README.txt"), "utf8")
      const notices = await readFile(path.join(staging, "THIRD_PARTY_NOTICES.txt"), "utf8")
      expect(readme).toContain("jocode.exe --standalone")
      expect(notices).toContain("JoCode / OpenCode (MIT)")

      // Reject source map leakage
      const leakedMap = path.join(staging, "index.js.map")
      await writeFile(leakedMap, "{}")
      await expect(verifyArtifact(staging)).rejects.toThrow("forbidden development or debug file")
      await expect(validateWindowsArtifactDir(staging, "x64")).rejects.toThrow("Unexpected files")
      await rm(leakedMap)

      // Reject .env secret files
      const leakedEnv = path.join(staging, ".env")
      await writeFile(leakedEnv, "API_KEY=secret")
      await expect(verifyArtifact(staging)).rejects.toThrow("forbidden development or debug file")
      await rm(leakedEnv)

      // Reject node_modules directories
      const devDir = path.join(staging, "node_modules")
      await mkdir(devDir, { recursive: true })
      await writeFile(path.join(devDir, "index.js"), "")
      await expect(verifyArtifact(staging)).rejects.toThrow("development directory")
      await rm(devDir, { recursive: true, force: true })

      // Reject wrong PE architecture (arm64 inside x64 package)
      await writeFile(path.join(staging, "jocode.exe"), makeSyntheticPe(0xaa64))
      await expect(validateWindowsArtifactDir(staging, "x64")).rejects.toThrow("must contain only x64 code")
    } finally {
      await rm(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 }).catch(() => {})
    }
  })

  test("renderWindowsReadme and renderThirdPartyNotices include required attribution", async () => {
    const readme = renderWindowsReadme({ version: "2.4.4", channel: "latest" })
    expect(readme).toContain("Version: 2.4.4")
    expect(readme).toContain("jocode.exe --standalone")

    const notices = await renderThirdPartyNotices(repoRoot, "x64")
    expect(notices).toContain("Permission is hereby granted, free of charge")
    expect(notices).toContain("Bun Runtime")
    expect(notices).toContain("@opentui/core")
  })

  test("jocode.cjs resolves packaged jocode.exe outside repo and fails cleanly when absent", async () => {
    const root = path.join(os.tmpdir(), `jocode-launcher-${crypto.randomUUID()}`)
    const pkgDir = path.join(root, "pkg")
    const binDir = path.join(pkgDir, "bin")
    const externalCwd = path.join(root, "external-project")
    await mkdir(binDir, { recursive: true })
    await mkdir(externalCwd, { recursive: true })
    await copyFile(path.join(cliDir, "bin", "jocode.cjs"), path.join(binDir, "jocode.cjs"))

    try {
      const missing = spawnSync("node", [path.join(binDir, "jocode.cjs"), "--version"], {
        cwd: externalCwd,
        env: { ...process.env, OPENCODE_BIN_PATH: "" },
        encoding: "utf8",
      })
      expect(missing.status).toBe(1)
      expect(missing.stderr).toContain("Failed to locate a compiled JoCode binary or source entrypoint.")

      if (process.platform === "win32") {
        const tarExe = path.join(process.env.SystemRoot || "C:\\Windows", "System32", "tar.exe")
        const platformPkgBin = path.join(
          pkgDir,
          "node_modules",
          `@opencode/cli-windows-${process.arch === "arm64" ? "arm64" : "x64"}`,
          "bin",
        )
        await mkdir(platformPkgBin, { recursive: true })
        await copyFile(tarExe, path.join(platformPkgBin, "jocode.exe"))
        const resolved = spawnSync("node", [path.join(binDir, "jocode.cjs"), "--version"], {
          cwd: externalCwd,
          env: { ...process.env, OPENCODE_BIN_PATH: "" },
          encoding: "utf8",
        })
        expect(resolved.status).toBe(0)
        expect(resolved.stdout.toLowerCase()).toContain("bsdtar")
      }
    } finally {
      await rm(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 }).catch(() => {})
    }
  })

  test.skipIf(process.platform !== "win32" || !existsSync(builtExe))(
    "built windows-x64 distribution passes artifact validation, branding, and repo-independent execution",
    async () => {
      await validateWindowsArtifactDir(builtDir, "x64")
      await verifyArtifact(builtDir)
      await NativeArch.verify(builtExe, "x64")

      if (existsSync(builtArchive)) {
        const decoded = AppArchive.decode(await Bun.file(builtArchive).bytes())
        const keys = Object.keys(decoded)
        expect(keys.length).toBeGreaterThan(0)
        expect(keys.some((key) => key.endsWith(".map"))).toBe(false)
        expect(decoded["index.html"]).toBeDefined()
      }

      // Copy staged artifact to an unrelated temp folder and run without Bun or repo on PATH
      const root = path.join(os.tmpdir(), `jocode-dist-test-${crypto.randomUUID()}`)
      const copiedDir = path.join(root, "dist copy")
      const copiedExe = path.join(copiedDir, "jocode.exe")
      const externalProject = path.join(root, "Project Spaces & tést")
      const homeRoot = path.join(root, "home")
      await mkdir(copiedDir, { recursive: true })
      await mkdir(path.join(externalProject, "src"), { recursive: true })
      await mkdir(homeRoot, { recursive: true })
      for (const file of WINDOWS_ARTIFACT_FILES) {
        await copyFile(path.join(builtDir, file), path.join(copiedDir, file))
      }
      await writeFile(path.join(externalProject, "README.md"), "# External Test Project\n")
      await writeFile(path.join(externalProject, "src", "index.ts"), 'export const token = "standalone-token"\n')

      const scrubbedPath = noBunPath(false)
      const runEnv = isolatedEnv(homeRoot, {
        PATH: scrubbedPath,
        BUN: undefined,
        NODE_PATH: undefined,
      })

      try {
        const versionRes = spawnSync(copiedExe, ["--version"], {
          cwd: externalProject,
          env: runEnv,
          encoding: "utf8",
        })
        expect(versionRes.status).toBe(0)
        expect(versionRes.stdout.trim()).toMatch(/^jocode\s+v\d+\.\d+\.\d+/)

        const helpRes = spawnSync(copiedExe, ["--help"], {
          cwd: externalProject,
          env: runEnv,
          encoding: "utf8",
        })
        expect(helpRes.status).toBe(0)
        expect(helpRes.stdout).toContain("JoCode command line interface")
        expect(helpRes.stdout).toMatch(/USAGE\r?\n\s+jocode/)

        const modelsRes = spawnSync(copiedExe, ["--standalone", "models"], {
          cwd: externalProject,
          env: runEnv,
          encoding: "utf8",
        })
        expect(modelsRes.status).toBe(0)
        expect(modelsRes.stdout).toContain("opencode/")

        // Start copied jocode.exe standalone server with external project cwd and verify API + persistence
        const realProject = path.resolve(externalProject)
        const prevCwd = process.cwd()
        const prevEnv = new Map<string, string | undefined>()
        for (const [k, v] of Object.entries(runEnv)) {
          prevEnv.set(k, process.env[k])
          if (v === undefined) delete process.env[k]
          else process.env[k] = v
        }
        process.chdir(realProject)
        try {
          const savedSessionId = await Effect.runPromise(
            Effect.scoped(
              Effect.gen(function* () {
                const endpoint = yield* Standalone.start({ command: [copiedExe, "serve"] })
                const client = OpenCode.make({ baseUrl: endpoint.url, headers: Service.headers(endpoint) })
                const loc = yield* Effect.promise(() => client.location.get())
                expect(path.resolve(loc.directory).toLowerCase()).toBe(realProject.toLowerCase())

                const uiRes = yield* Effect.promise(() => fetch(endpoint.url))
                expect(uiRes.status).toBe(200)
                expect(yield* Effect.promise(() => uiRes.text())).toContain("JoCode")

                const found = yield* Effect.promise(() =>
                  client.file.find({ location: { directory: realProject }, query: "index" }),
                )
                expect(found.data.some((item) => item.path.replaceAll("\\", "/").endsWith("src/index.ts"))).toBe(true)

                const readBytes = yield* Effect.promise(() =>
                  client.file.read({ location: { directory: realProject }, path: "src/index.ts" }),
                )
                expect(new TextDecoder().decode(readBytes)).toContain("standalone-token")

                // Verify shell execution and PTY work inside external dir using compiled runtime (without Bun/Node on PATH)
                const shellCreated = yield* Effect.promise(() =>
                  client.shell.create({ location: { directory: realProject }, command: "cmd /c cd" }),
                )
                expect(path.resolve(shellCreated.data.cwd).toLowerCase()).toBe(realProject.toLowerCase())

                const pollShell = (attempt: number): Effect.Effect<string, unknown> =>
                  Effect.gen(function* () {
                    const info = yield* Effect.promise(() =>
                      client.shell.get({ location: { directory: realProject }, id: shellCreated.data.id }),
                    )
                    const out = yield* Effect.promise(() =>
                      client.shell.output({ location: { directory: realProject }, id: shellCreated.data.id }),
                    )
                    if (out.data.output.length > 0 || info.data.status !== "running" || attempt >= 59) {
                      return out.data.output
                    }
                    yield* Effect.sleep("100 millis")
                    return yield* pollShell(attempt + 1)
                  })

                const shellOut = yield* pollShell(0)
                expect(shellOut.toLowerCase()).toContain("project spaces")

                const ptyCreated = yield* Effect.promise(() =>
                  client.pty.create({
                    location: { directory: realProject },
                    command: "cmd.exe",
                    args: ["/c", "echo", "PTY_OK"],
                    cwd: realProject,
                  }),
                )
                expect(ptyCreated.data.pid).toBeGreaterThan(0)

                const created = yield* Effect.promise(() =>
                  client.session.create({ location: { directory: realProject }, title: "Standalone persistence test" }),
                )
                return created.id
              }),
            ),
          )

          // Verify runtime binary extraction under isolated cache
          expect(
            Array.from(new Bun.Glob("**/opencode-pty.exe").scanSync(path.join(homeRoot, "cache"))).length,
          ).toBeGreaterThan(0)
          if (!Bun.which("rg", { PATH: scrubbedPath })) {
            expect(Array.from(new Bun.Glob("**/rg.exe").scanSync(path.join(homeRoot, "cache"))).length).toBeGreaterThan(0)
          }

          await Effect.runPromise(
            Effect.scoped(
              Effect.gen(function* () {
                const endpoint = yield* Standalone.start({ command: [copiedExe, "serve"] })
                const client = OpenCode.make({ baseUrl: endpoint.url, headers: Service.headers(endpoint) })
                const sessions = yield* Effect.promise(() => client.session.list({ directory: realProject }))
                expect(sessions.data.some((item) => item.id === savedSessionId)).toBe(true)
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
      } finally {
        await rm(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 }).catch(() => {})
      }
    },
    60_000,
  )
})
