import { NodeServices } from "@effect/platform-node"
import { EffectFlock } from "@opencode/util/effect-flock"
import { LayerNode } from "@opencode/util/effect/layer-node"
import { Global } from "@opencode/util/global"
import { describe, expect, test } from "bun:test"
import { createHash } from "node:crypto"
import { existsSync } from "node:fs"
import { mkdir, mkdtemp, readdir, readFile, rm, symlink, writeFile } from "node:fs/promises"
import os from "node:os"
import path from "node:path"
import { Effect, Layer } from "effect"
import { Updater } from "../src/services/updater"
import { buildWindowsUninstallPlan, detectInstallationKind } from "../src/services/windows-uninstall"
import {
  isBlockedUpstreamPackage,
  isBlockedUpstreamUrl,
  JOCODE_REPOSITORY_URL,
  manualUpdateCommands,
  parseJoCodeUpdateManifest,
  PolicyError,
  quoteCmdArg,
  quotePowerShellLiteral,
  replaceWindowsExecutableSafely,
  resolveConfiguredManifestUrl,
  resolveWindowsTarget,
  validateUpdateChannel,
  validateUpdateUrl,
  validateWindowsTarget,
  verifyWindowsArtifactBytes,
} from "../src/services/windows-update-policy"

function makePe(machine: number, payload = "jocode") {
  const bytes = Buffer.alloc(256 + payload.length, 0)
  bytes.write("MZ", 0, "ascii")
  bytes.writeUInt32LE(0x40, 0x3c)
  bytes.writeUInt32LE(0x4550, 0x40)
  bytes.writeUInt16LE(machine, 0x44)
  bytes.write(payload, 256, "utf8")
  return bytes
}

describe("Windows update safety policy", () => {
  test("blocks upstream opencode.ai, formula, and anomalyco/opencode URLs cleanly", () => {
    expect(isBlockedUpstreamUrl("https://opencode.ai/update/api/latest/cli/npm")).toBe(true)
    expect(isBlockedUpstreamUrl("https://opencode.ai/v2/install")).toBe(true)
    expect(isBlockedUpstreamUrl("https://api.opencode.ai/release.json")).toBe(true)
    expect(isBlockedUpstreamUrl("https://formulae.brew.sh/api/formula/opencode.json")).toBe(true)
    expect(isBlockedUpstreamUrl("https://github.com/anomalyco/opencode/releases/latest")).toBe(true)
    expect(isBlockedUpstreamUrl("https://github.com/Claven07/JoCode/releases/latest")).toBe(false)

    expect(() => validateUpdateUrl("https://opencode.ai/v2/install")).toThrow(PolicyError)
    expect(() => validateUpdateUrl("http://releases.example.test/latest.json")).toThrow("must use HTTPS")
    expect(() =>
      resolveConfiguredManifestUrl({ JOCODE_UPDATE_MANIFEST_URL: "https://opencode.ai/update/api/latest.json" }),
    ).toThrow("Refusing upstream OpenCode URL")
    expect(resolveConfiguredManifestUrl({})).toBeUndefined()
  })

  test("blocks upstream @opencode/cli and Anomaly.OpenCode package identifiers", () => {
    expect(isBlockedUpstreamPackage("@opencode/cli")).toBe(true)
    expect(isBlockedUpstreamPackage("@opencode/cli-node")).toBe(true)
    expect(isBlockedUpstreamPackage("@opencode-ai/cli")).toBe(true)
    expect(isBlockedUpstreamPackage("Anomaly.OpenCode")).toBe(true)
    expect(isBlockedUpstreamPackage("opencode")).toBe(true)
    expect(isBlockedUpstreamPackage("jocode")).toBe(false)
  })

  test("validates explicit update channels and Windows architectures", () => {
    expect(validateUpdateChannel("latest")).toBe("latest")
    expect(validateUpdateChannel("beta")).toBe("beta")
    expect(validateUpdateChannel("next")).toBe("next")
    expect(validateUpdateChannel("dev")).toBe("dev")

    expect(() => validateUpdateChannel("local")).toThrow(PolicyError)
    expect(() => validateUpdateChannel("nightly")).toThrow(PolicyError)
    expect(() => validateUpdateChannel("latest/../evil")).toThrow(PolicyError)
    expect(() => validateUpdateChannel("")).toThrow(PolicyError)

    expect(resolveWindowsTarget({ platform: "win32", arch: "x64" })).toBe("windows-x64")
    expect(resolveWindowsTarget({ platform: "win32", arch: "x64", baseline: true })).toBe("windows-x64-baseline")
    expect(resolveWindowsTarget({ platform: "win32", arch: "arm64" })).toBe("windows-arm64")
    expect(() => resolveWindowsTarget({ platform: "linux", arch: "x64" })).toThrow("cannot run on platform")
    expect(() => resolveWindowsTarget({ platform: "win32", arch: "ia32" })).toThrow("not a supported Windows")

    expect(validateWindowsTarget("windows-x64", "windows-x64")).toBe("windows-x64")
    expect(() => validateWindowsTarget("windows-arm64", "windows-x64")).toThrow("does not match this Windows host target")
    expect(() => validateWindowsTarget("linux-x64", "windows-x64")).toThrow("is not a valid Windows target")
  })

  test("rejects manifests with non-JoCode product/repository, bad channel, missing target, or upstream artifact URL", () => {
    const base = {
      product: "jocode",
      repository: JOCODE_REPOSITORY_URL,
      channel: "latest",
      version: "2.5.0",
      artifacts: {
        "windows-x64": {
          url: "https://releases.example.test/jocode/2.5.0/jocode.exe",
          sha256: "a".repeat(64),
        },
      },
    }

    expect(parseJoCodeUpdateManifest(JSON.stringify(base), { channel: "latest", target: "windows-x64" }).version).toBe(
      "2.5.0",
    )
    expect(() =>
      parseJoCodeUpdateManifest(JSON.stringify({ ...base, product: "opencode" }), {
        channel: "latest",
        target: "windows-x64",
      }),
    ).toThrow('Expected product "jocode"')
    expect(() =>
      parseJoCodeUpdateManifest(JSON.stringify({ ...base, repository: "https://github.com/anomalyco/opencode" }), {
        channel: "latest",
        target: "windows-x64",
      }),
    ).toThrow('Expected JoCode repository "Claven07/JoCode"')
    expect(() =>
      parseJoCodeUpdateManifest(JSON.stringify({ ...base, channel: "beta" }), {
        channel: "latest",
        target: "windows-x64",
      }),
    ).toThrow('Expected channel "latest"')
    expect(() =>
      parseJoCodeUpdateManifest(JSON.stringify(base), { channel: "latest", target: "windows-arm64" }),
    ).toThrow('does not contain an artifact for "windows-arm64"')
    expect(() =>
      parseJoCodeUpdateManifest(
        JSON.stringify({
          ...base,
          artifacts: {
            "windows-x64": { url: "https://opencode.ai/files/opencode.exe", sha256: "a".repeat(64) },
          },
        }),
        { channel: "latest", target: "windows-x64" },
      ),
    ).toThrow("Refusing upstream OpenCode URL")
  })

  test("rejects SHA-256 mismatch, size mismatch, non-PE payloads, and wrong-architecture Windows executables", () => {
    const validX64 = makePe(0x8664, "valid-x64")
    const validSha = createHash("sha256").update(validX64).digest("hex")
    verifyWindowsArtifactBytes(validX64, { sha256: validSha, size: validX64.byteLength, target: "windows-x64" })

    expect(() =>
      verifyWindowsArtifactBytes(validX64, { sha256: "b".repeat(64), target: "windows-x64" }),
    ).toThrow("SHA-256 mismatch")

    expect(() =>
      verifyWindowsArtifactBytes(validX64, { sha256: validSha, size: validX64.byteLength + 10, target: "windows-x64" }),
    ).toThrow(`Expected ${validX64.byteLength + 10} bytes`)

    const htmlError = Buffer.from("<html>502 Bad Gateway</html>")
    expect(() =>
      verifyWindowsArtifactBytes(htmlError, {
        sha256: createHash("sha256").update(htmlError).digest("hex"),
        target: "windows-x64",
      }),
    ).toThrow("not a valid Windows PE executable")

    const arm64Pe = makePe(0xaa64, "arm64-binary")
    expect(() =>
      verifyWindowsArtifactBytes(arm64Pe, {
        sha256: createHash("sha256").update(arm64Pe).digest("hex"),
        target: "windows-x64",
      }),
    ).toThrow('downloaded binary targets "arm64"')
  })

  test("failed downloads or swaps preserve existing executable and clean up staging artifacts", async () => {
    const root = await mkdtemp(path.join(os.tmpdir(), "jocode-replace-spaces & tést-"))
    try {
      const targetDir = path.join(root, "Program Spaces & tést")
      const targetPath = path.join(targetDir, "jocode.exe")
      const originalBytes = makePe(0x8664, "original-working-binary")
      const stagedPath = path.join(root, "staged-new.exe")
      const newBytes = makePe(0x8664, "replacement-binary")
      await mkdir(targetDir, { recursive: true })
      await writeFile(targetPath, originalBytes)
      await writeFile(stagedPath, newBytes)

      // 1. Copy failure (e.g. read-only Program Files / EACCES) never touches targetPath
      await expect(
        replaceWindowsExecutableSafely({
          targetPath,
          stagedPath,
          retryDelaysMs: [1],
          fsOps: {
            copyFile: async () => {
              throw Object.assign(new Error("EACCES: permission denied"), { code: "EACCES" })
            },
            rename: async () => {},
            rm: async () => {},
            exists: async () => true,
          },
        }),
      ).rejects.toThrow("Failed to write staged binary")
      expect(await readFile(targetPath)).toEqual(originalBytes)

      // 2. Rename failure mid-swap restores .bak -> targetPath and cleans staging temp
      const fsPromises = await import("node:fs/promises")
      await expect(
        replaceWindowsExecutableSafely({
          targetPath,
          stagedPath,
          retryDelaysMs: [1],
          fsOps: {
            copyFile: fsPromises.copyFile,
            rename: async (src, dest) => {
              if (src.includes(".stage.tmp")) {
                throw Object.assign(new Error("EPERM: operation not permitted"), { code: "EPERM" })
              }
              return fsPromises.rename(src, dest)
            },
            rm: (target, options) => fsPromises.rm(target, options),
            exists: async (target) => existsSync(target),
          },
        }),
      ).rejects.toThrow("original executable was preserved")
      expect(await readFile(targetPath)).toEqual(originalBytes)
      expect(await readdir(targetDir)).toEqual(["jocode.exe"])

      // 2b. Transient Defender/AV EBUSY lock recovers via bounded retry
      let lockAttempts = 0
      await replaceWindowsExecutableSafely({
        targetPath,
        stagedPath,
        retryDelaysMs: [1, 1],
        fsOps: {
          copyFile: fsPromises.copyFile,
          rename: async (src, dest) => {
            if (src.includes(".stage.tmp") && lockAttempts++ === 0) {
              throw Object.assign(new Error("EBUSY: resource busy"), { code: "EBUSY" })
            }
            return fsPromises.rename(src, dest)
          },
          rm: (target, options) => fsPromises.rm(target, options),
          exists: async (target) => existsSync(target),
        },
      })
      expect(await readFile(targetPath)).toEqual(newBytes)
      await writeFile(targetPath, originalBytes)

      // 3. End-to-end Updater.upgrade preserves target when downloaded bytes fail SHA-256 verification
      const global = Global.make({
        home: path.join(root, "home"),
        data: path.join(root, "data"),
        cache: path.join(root, "cache"),
        config: path.join(root, "config"),
        state: path.join(root, "state"),
        tmp: path.join(root, "tmp"),
        bin: path.join(root, "bin"),
        log: path.join(root, "log"),
        repos: path.join(root, "repos"),
      })
      await mkdir(global.cache, { recursive: true })
      const manifestUrl = "https://releases.example.test/jocode/latest.json"
      const artifactUrl = "https://releases.example.test/jocode/2.5.0/jocode.exe"
      await expect(
        Effect.runPromise(
          Effect.gen(function* () {
            const updater = yield* Updater.Service
            return yield* updater.upgrade("curl", "2.5.0")
          }).pipe(
            Effect.provide(
              Updater.makeLayer({
                version: "2.4.4",
                channel: "latest",
                local: false,
                platform: "win32",
                arch: "x64",
                targetExecutablePath: targetPath,
                execPath: targetPath,
                selfRunning: false,
                manifestUrl,
                fetch: async (input) => {
                  const url = input instanceof Request ? input.url : input.toString()
                  if (url === manifestUrl) {
                    return Response.json({
                      product: "jocode",
                      repository: JOCODE_REPOSITORY_URL,
                      channel: "latest",
                      version: "2.5.0",
                      artifacts: {
                        "windows-x64": { url: artifactUrl, sha256: createHash("sha256").update(newBytes).digest("hex") },
                      },
                    })
                  }
                  return new Response(makePe(0x8664, "tampered-payload"), { status: 200 })
                },
              }),
            ),
            Effect.provide(
              LayerNode.compile(EffectFlock.node, {
                replacements: [Global.node.replace(Layer.succeed(Global.Service, global))],
              }),
            ),
            Effect.provideService(Global.Service, global),
            Effect.provide(NodeServices.layer),
          ),
        ),
      ).rejects.toThrow("SHA-256 mismatch")
      expect(await readFile(targetPath)).toEqual(originalBytes)
      expect(await readdir(global.cache)).toEqual([])
    } finally {
      await rm(root, { recursive: true, force: true })
    }
  })

  test("quotes Windows paths containing spaces, quotes, ampersands, and non-ASCII characters safely", () => {
    const trickyPath = "C:\\Users\\O'Connor & tést\\JoCode (x64)\\jocode.exe"
    expect(quotePowerShellLiteral(trickyPath)).toBe("'C:\\Users\\O''Connor & tést\\JoCode (x64)\\jocode.exe'")
    expect(quoteCmdArg(trickyPath)).toBe('"C:\\Users\\O\'Connor & tést\\JoCode (x64)\\jocode.exe"')

    const staged = "C:\\Users\\O'Connor & tést\\.cache\\opencode\\staged\\2.5.0\\jocode.exe"
    const cmds = manualUpdateCommands({ executablePath: trickyPath, stagedPath: staged })
    expect(cmds.powershell).toContain("Move-Item -LiteralPath 'C:\\Users\\O''Connor & tést")
    expect(cmds.cmd).toContain('move /y "C:\\Users\\O\'Connor & tést')
  })
})

describe("Windows uninstall safety", () => {
  test("generates PowerShell and CMD uninstall plans without POSIX rm commands", () => {
    const standalonePlan = buildWindowsUninstallPlan({
      install: {
        kind: "standalone",
        executable: "C:\\Tools\\My Apps & tést\\jocode.exe",
        installDir: "C:\\Tools\\My Apps & tést",
        onPath: true,
      },
      cacheDir: "C:\\Users\\User Name\\.cache\\opencode",
      dataDir: "C:\\Users\\User Name\\.local\\share\\opencode",
      configDir: "C:\\Users\\User Name\\.config\\opencode",
      stateDir: "C:\\Users\\User Name\\.local\\state\\opencode",
    })
    expect(standalonePlan.methodLabel).toBe("standalone")
    expect(standalonePlan.powershellCommands.join("\n")).toContain(
      "Remove-Item -LiteralPath 'C:\\Tools\\My Apps & tést\\jocode.exe' -Force",
    )
    expect(standalonePlan.cmdCommands.join("\n")).toContain('del /f /q "C:\\Tools\\My Apps & tést\\jocode.exe"')
    expect(standalonePlan.powershellCommands.join("\n")).not.toContain("rm '")
    expect(standalonePlan.optionalDataPowershellCommands).toHaveLength(3)
    expect(standalonePlan.optionalDataCmdCommands).toHaveLength(3)
    expect(standalonePlan.warnings.join("\n")).toContain("User PATH")

    const devPlan = buildWindowsUninstallPlan({
      install: {
        kind: "development",
        runtimeExec: "C:\\Users\\u\\.bun\\bin\\bun.exe",
        repoRoot: "D:\\Repos\\JoCode Spaces & tést",
        bunLinkedPkgDir: "D:\\Repos\\JoCode Spaces & tést\\packages\\cli",
      },
      cacheDir: "C:\\Users\\u\\.cache\\opencode",
      dataDir: "C:\\Users\\u\\.local\\share\\opencode",
      configDir: "C:\\Users\\u\\.config\\opencode",
      stateDir: "C:\\Users\\u\\.local\\state\\opencode",
    })
    expect(devPlan.methodLabel).toBe("development (bun link)")
    expect(devPlan.preservedRepository).toBe("D:\\Repos\\JoCode Spaces & tést")
    expect(devPlan.powershellCommands[0]).toContain("bun unlink")
    expect(devPlan.powershellCommands.join("\n")).not.toContain("Remove-Item")
    expect(devPlan.cmdCommands[0]).toContain("bun unlink")
  })

  test("development checkout detection preserves repo and unrelated Bun global packages", async () => {
    const root = await mkdtemp(path.join(os.tmpdir(), "jocode-dev-uninstall-"))
    try {
      const home = path.join(root, "home spaces & tést")
      const repo = path.join(root, "JoCode Repo Spaces")
      const pkgCli = path.join(repo, "packages", "cli")
      const entry = path.join(pkgCli, "src", "index.ts")
      const bunGlobalModules = path.join(home, ".bun", "install", "global", "node_modules")
      const linkedCli = path.join(bunGlobalModules, "@opencode", "cli")
      const unrelatedPkg = path.join(bunGlobalModules, "unrelated-tool")

      await mkdir(path.join(repo, ".git"), { recursive: true })
      await mkdir(path.dirname(entry), { recursive: true })
      await writeFile(entry, "console.log('dev')")
      await mkdir(path.dirname(linkedCli), { recursive: true })
      await mkdir(unrelatedPkg, { recursive: true })
      await writeFile(path.join(unrelatedPkg, "package.json"), '{"name":"unrelated-tool"}')
      await symlink(pkgCli, linkedCli, process.platform === "win32" ? "junction" : "dir")

      const detected = detectInstallationKind({
        execPath: "bun.exe",
        realExecPath: "C:\\Users\\test\\.bun\\bin\\bun.exe",
        argv1: entry,
        realArgv1: entry,
        local: true,
        home,
        pathEnv: "",
      })
      expect(detected.kind).toBe("development")
      if (detected.kind === "development") {
        expect(detected.repoRoot?.toLowerCase()).toBe(repo.toLowerCase())
        expect(detected.bunLinkedPkgDir?.toLowerCase()).toBe(pkgCli.toLowerCase())
      }
    } finally {
      await rm(root, { recursive: true, force: true })
    }
  })

  test("CLI uninstall --dry-run and --force preserve user data, config, state, and source repo on paths with spaces and non-ASCII", async () => {
    const root = await mkdtemp(path.join(os.tmpdir(), "jocode-cli-uninstall & tést-"))
    try {
      const home = path.join(root, "User Home Spaces & tést")
      const xdgData = path.join(home, "xdg data")
      const xdgConfig = path.join(home, "xdg config")
      const xdgState = path.join(home, "xdg state")
      const xdgCache = path.join(home, "xdg cache")

      await mkdir(path.join(xdgData, "opencode"), { recursive: true })
      await mkdir(path.join(xdgConfig, "opencode"), { recursive: true })
      await mkdir(path.join(xdgState, "opencode"), { recursive: true })
      await mkdir(path.join(xdgCache, "opencode"), { recursive: true })

      const dbFile = path.join(xdgData, "opencode", "opencode.db")
      const cfgFile = path.join(xdgConfig, "opencode", "opencode.json")
      const stateFile = path.join(xdgState, "opencode", "prompt-history.jsonl")
      const cacheFile = path.join(xdgCache, "opencode", "stale-bin.tmp")
      await writeFile(dbFile, "sqlite-session-data")
      await writeFile(cfgFile, '{"model":"test"}')
      await writeFile(stateFile, '{"prompt":"keep-me"}\n')
      await writeFile(cacheFile, "cache-payload")

      const env = {
        ...process.env,
        HOME: home,
        USERPROFILE: home,
        OPENCODE_TEST_HOME: home,
        XDG_DATA_HOME: xdgData,
        XDG_CONFIG_HOME: xdgConfig,
        XDG_STATE_HOME: xdgState,
        XDG_CACHE_HOME: xdgCache,
        OPENCODE_DISABLE_AUTOUPDATE: "1",
      }

      const cliEntry = path.resolve(import.meta.dir, "..", "src", "index.ts")
      const cliCwd = path.resolve(import.meta.dir, "..")

      const runCli = async (args: string[]) => {
        const proc = Bun.spawn([process.execPath, cliEntry, ...args], {
          cwd: cliCwd,
          env,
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

      const dry = await runCli(["uninstall", "--dry-run"])
      expect(dry.exitCode, dry.stderr).toBe(0)
      expect(dry.stdout).toContain("Installation method: development")
      expect(dry.stdout).toContain("Windows removal commands")
      expect(dry.stdout).toContain("Optional user-data removal")
      expect(dry.stdout).not.toContain("rm '")
      expect(existsSync(cacheFile)).toBe(true)

      const forced = await runCli(["uninstall", "--force"])
      expect(forced.exitCode, forced.stderr).toBe(0)
      expect(existsSync(path.join(xdgCache, "opencode"))).toBe(false)
      expect(await readFile(dbFile, "utf8")).toBe("sqlite-session-data")
      expect(await readFile(cfgFile, "utf8")).toBe('{"model":"test"}')
      expect(await readFile(stateFile, "utf8")).toBe('{"prompt":"keep-me"}\n')
      expect(existsSync(cliEntry)).toBe(true)
    } finally {
      await rm(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 }).catch(() => {})
    }
  }, 30_000)

  const builtExePath = path.resolve(import.meta.dir, "..", "dist", "windows-x64", "jocode.exe")

  test.skipIf(process.platform !== "win32" || !existsSync(builtExePath))(
    "compiled jocode.exe enforces safe upgrade unavailability and Windows standalone uninstall outside repo",
    async () => {
      const root = await mkdtemp(path.join(os.tmpdir(), "jocode-exe-uninstall-"))
      try {
        const appDir = path.join(root, "Standalone Spaces & tést")
        const copiedExe = path.join(appDir, "jocode.exe")
        const home = path.join(root, "home")
        await mkdir(appDir, { recursive: true })
        await mkdir(path.join(home, "cache", "opencode"), { recursive: true })
        await mkdir(path.join(home, "data", "opencode"), { recursive: true })
        await Bun.write(copiedExe, Bun.file(builtExePath))
        await writeFile(path.join(home, "data", "opencode", "opencode.db"), "preserve")

        const runExe = async (args: string[]) => {
          const proc = Bun.spawn([copiedExe, ...args], {
            cwd: root,
            env: {
              ...process.env,
              HOME: home,
              USERPROFILE: home,
              OPENCODE_TEST_HOME: home,
              XDG_DATA_HOME: path.join(home, "data"),
              XDG_CONFIG_HOME: path.join(home, "config"),
              XDG_STATE_HOME: path.join(home, "state"),
              XDG_CACHE_HOME: path.join(home, "cache"),
              OPENCODE_DISABLE_AUTOUPDATE: "1",
            },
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

        const upgradeRes = await runExe(["upgrade"])
        expect(upgradeRes.exitCode).toBe(1)
        expect(upgradeRes.stdout + upgradeRes.stderr).toContain("JoCode self-update is unavailable")
        expect(upgradeRes.stdout + upgradeRes.stderr).toContain("Claven07/JoCode")

        const uninstallRes = await runExe(["uninstall", "--dry-run"])
        expect(uninstallRes.exitCode, uninstallRes.stderr).toBe(0)
        expect(uninstallRes.stdout).toContain("Installation method: standalone")
        expect(uninstallRes.stdout).toContain("Remove-Item -LiteralPath")
        expect(uninstallRes.stdout).toContain("Standalone Spaces & tést\\jocode.exe")
        expect(uninstallRes.stdout).not.toContain("rm '")
        expect(await readFile(path.join(home, "data", "opencode", "opencode.db"), "utf8")).toBe("preserve")
      } finally {
        await rm(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 }).catch(() => {})
      }
    },
    30_000,
  )
})
