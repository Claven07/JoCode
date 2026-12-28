import { NodeServices } from "@effect/platform-node"
import { EffectFlock } from "@jocode/util/effect-flock"
import { LayerNode } from "@jocode/util/effect/layer-node"
import { Global } from "@jocode/util/global"
import { expect, test } from "bun:test"
import { createHash } from "node:crypto"
import { existsSync, readdirSync, readFileSync } from "node:fs"
import path from "node:path"
import { Effect, FileSystem, Layer } from "effect"
import { Updater } from "../src/services/updater"
import { JOCODE_REPOSITORY_URL } from "../src/services/windows-update-policy"
import { testEffect } from "../../core/test/lib/effect"

const it = testEffect(NodeServices.layer)

function makeSyntheticPe(machine: number, payload = "new-jocode-binary") {
  const bytes = Buffer.alloc(256 + payload.length, 0)
  bytes.write("MZ", 0, "ascii")
  bytes.writeUInt32LE(0x40, 0x3c)
  bytes.writeUInt32LE(0x4550, 0x40)
  bytes.writeUInt16LE(machine, 0x44)
  bytes.write(payload, 256, "utf8")
  return bytes
}

function fixture(options?: {
  readonly manifestUrl?: string
  readonly channel?: string
  readonly version?: string
  readonly local?: boolean
  readonly targetExecutablePath?: string
  readonly execPath?: string
  readonly selfRunning?: boolean
  readonly platform?: string
  readonly arch?: string
  readonly fetchImpl?: (url: string) => Promise<Response>
  readonly fsOps?: Updater.UpdaterOptions["fsOps"]
}) {
  return Effect.gen(function* () {
    const fs = yield* FileSystem.FileSystem
    const root = yield* fs.makeTempDirectoryScoped({ prefix: "jocode-updater-" })
    const home = path.join(root, "home")
    const installDir = path.join(root, "Portable Spaces & tést")
    const targetExe = options?.targetExecutablePath ?? path.join(installDir, "jocode.exe")
    yield* fs.makeDirectory(path.dirname(targetExe), { recursive: true })
    yield* fs.writeFile(targetExe, makeSyntheticPe(0x8664, "existing-jocode-v2.4.4"))

    const global = Global.make({
      home,
      data: path.join(root, "data"),
      cache: path.join(root, "cache"),
      config: path.join(root, "config"),
      state: path.join(root, "state"),
      tmp: path.join(root, "tmp"),
      bin: path.join(root, "bin"),
      log: path.join(root, "log"),
      repos: path.join(root, "repos"),
    })
    yield* fs.makeDirectory(global.config, { recursive: true })
    yield* fs.makeDirectory(global.cache, { recursive: true })

    const requests: string[] = []
    const updater = yield* Updater.Service.pipe(
      Effect.provide(
        Updater.makeLayer({
          version: options?.version ?? "2.4.4",
          channel: options?.channel ?? "latest",
          local: options?.local ?? false,
          platform: options?.platform ?? "win32",
          arch: options?.arch ?? "x64",
          execPath: options?.execPath ?? targetExe,
          targetExecutablePath: targetExe,
          selfRunning: options?.selfRunning ?? false,
          manifestUrl: options?.manifestUrl,
          env: {
            ...process.env,
            OPENCODE_DISABLE_AUTOUPDATE: undefined,
            JOCODE_UPDATE_MANIFEST_URL: undefined,
          },
          fetch: async (input) => {
            const url = input instanceof Request ? input.url : input.toString()
            requests.push(url)
            if (options?.fetchImpl) return options.fetchImpl(url)
            return new Response("unexpected fetch", { status: 500 })
          },
          fsOps: options?.fsOps,
        }),
      ),
      Effect.provide(
        LayerNode.compile(EffectFlock.node, {
          replacements: [Global.node.replace(Layer.succeed(Global.Service, global))],
        }),
      ),
      Effect.provideService(Global.Service, global),
    )

    return { updater, requests, global, fs, targetExe, root }
  })
}

it.live("unconfigured standalone installation skips network checks and reports updates unavailable", () =>
  Effect.gen(function* () {
    const ctx = yield* fixture()
    expect(yield* ctx.updater.method()).toBeUndefined()
    expect(yield* ctx.updater.run()).toBeUndefined()

    const checked = yield* ctx.updater.check()
    expect(checked?.type).toBe("unavailable")
    if (checked?.type === "unavailable") {
      expect(checked.message).toContain("opencode.ai")
      expect(checked.message).toContain(JOCODE_REPOSITORY_URL)
    }

    const managed = yield* ctx.updater.managed()
    expect(managed).toBeInstanceOf(Updater.UpgradeError)
    expect(managed?.title).toBe("JoCode self-update is unavailable")

    const applyErr = yield* ctx.updater.apply("2.5.0").pipe(Effect.flip)
    expect(applyErr).toBeInstanceOf(Updater.UpgradeError)
    expect(ctx.requests).toEqual([])
  }),
)

it.live("blocked package managers, winget, brew, and upstream curl never fetch opencode.ai or install @opencode/cli", () =>
  Effect.gen(function* () {
    const ctx = yield* fixture()
    const blockedMethods = ["npm", "pnpm", "bun", "yarn", "vp", "brew", "winget", "curl"] as const

    // The refusal names the upstream package, not JoCode's own.
    const refusal = yield* ctx.updater.upgrade("npm", "2.5.0").pipe(Effect.flip)
    expect(refusal).toMatchObject({ detail: expect.stringContaining('upstream "@opencode/cli"') })

    for (const method of blockedMethods) {
      const latestErr = yield* ctx.updater.latest(method).pipe(Effect.flip)
      expect(latestErr).toBeInstanceOf(Updater.UpgradeError)
      const upgradeErr = yield* ctx.updater.upgrade(method, "2.5.0").pipe(Effect.flip)
      expect(upgradeErr).toBeInstanceOf(Updater.UpgradeError)
      expect(ctx.updater.removal(method)).toBeUndefined()
    }

    expect(ctx.requests).toEqual([])
  }),
)

it.live("invalid version targets never make network requests or stage files", () =>
  Effect.gen(function* () {
    const ctx = yield* fixture({ manifestUrl: "https://releases.example.invalid/jocode/latest.json" })
    const invalid = ["", "latest", "2.3", "01.2.3", "vv2.3.4", "2.3.4; echo unsafe", "--global", "v2.3.4\n--force"]
    for (const version of invalid) {
      const err = yield* ctx.updater.upgrade("curl", version).pipe(Effect.flip)
      expect(err.message).toBe(`Invalid version: ${version}`)
    }
    expect(ctx.requests).toEqual([])
    expect(readdirSync(ctx.global.cache)).toEqual([])
  }),
)

it.live("development local builds report checkout guidance cleanly without network access", () =>
  Effect.gen(function* () {
    const ctx = yield* fixture({ local: true, channel: "local" })
    expect(yield* ctx.updater.method()).toBeUndefined()
    expect(yield* ctx.updater.run()).toBeUndefined()

    const checked = yield* ctx.updater.check()
    expect(checked?.type).toBe("unavailable")
    const managed = yield* ctx.updater.managed()
    expect(managed).toBeInstanceOf(Updater.UpgradeError)
    expect(managed?.title).toBe("JoCode is running from a development checkout")
    expect(managed?.command).toBe("git pull && bun install")
    expect(ctx.requests).toEqual([])
  }),
)

it.live("configured HTTPS JoCode manifest verifies SHA-256 and Windows PE arch before replacing unlocked binary", () =>
  Effect.gen(function* () {
    const replacementBytes = makeSyntheticPe(0x8664, "verified-jocode-v2.5.0")
    const sha256 = createHash("sha256").update(replacementBytes).digest("hex")
    const manifestUrl = "https://releases.example.test/jocode/latest.json"
    const artifactUrl = "https://releases.example.test/jocode/2.5.0/jocode-windows-x64.exe"

    const ctx = yield* fixture({
      manifestUrl,
      fetchImpl: async (url) => {
        if (url === manifestUrl) {
          return Response.json({
            schemaVersion: 1,
            product: "jocode",
            repository: JOCODE_REPOSITORY_URL,
            channel: "latest",
            version: "2.5.0",
            artifacts: {
              "windows-x64": {
                kind: "pe-executable",
                filename: "jocode.exe",
                url: artifactUrl,
                sha256,
                size: replacementBytes.byteLength,
                arch: "x64",
                signing: { status: "unsigned" },
              },
            },
          })
        }
        if (url === artifactUrl) {
          return new Response(replacementBytes, { status: 200 })
        }
        return new Response("not found", { status: 404 })
      },
    })

    expect(yield* ctx.updater.method()).toBe("curl")
    expect(yield* ctx.updater.latest("curl")).toBe("2.5.0")
    yield* ctx.updater.upgrade("curl", "v2.5.0")

    expect(ctx.requests).toEqual([manifestUrl, manifestUrl, artifactUrl])
    expect(readFileSync(ctx.targetExe)).toEqual(replacementBytes)
    expect(readdirSync(ctx.global.cache)).toEqual([])
  }),
)

it.live("self-running Windows executable refuses destructive live overwrite and stages verified update safely", () =>
  Effect.gen(function* () {
    const replacementBytes = makeSyntheticPe(0x8664, "staged-jocode-v2.5.0")
    const sha256 = createHash("sha256").update(replacementBytes).digest("hex")
    const manifestUrl = "https://releases.example.test/jocode/latest.json"
    const artifactUrl = "https://releases.example.test/jocode/2.5.0/jocode-windows-x64.exe"

    const ctx = yield* fixture({
      manifestUrl,
      selfRunning: true,
      fetchImpl: async (url) => {
        if (url === manifestUrl) {
          return Response.json({
            schemaVersion: 1,
            product: "jocode",
            repository: JOCODE_REPOSITORY_URL,
            channel: "latest",
            version: "2.5.0",
            artifacts: {
              "windows-x64": {
                kind: "pe-executable",
                filename: "jocode.exe",
                url: artifactUrl,
                sha256,
                size: replacementBytes.byteLength,
                arch: "x64",
                signing: { status: "unsigned" },
              },
            },
          })
        }
        return new Response(replacementBytes, { status: 200 })
      },
    })

    const err = yield* ctx.updater.upgrade("curl", "2.5.0").pipe(Effect.flip)
    expect(err).toBeInstanceOf(Updater.UpgradeError)
    if (err instanceof Updater.UpgradeError) {
      expect(err.title).toContain("manual swap required")
      expect(err.command).toContain("Move-Item -LiteralPath")
      expect(err.command).toContain("Portable Spaces & tést")
    }
    // Original executable remains completely untouched.
    expect(readFileSync(ctx.targetExe)).toEqual(makeSyntheticPe(0x8664, "existing-jocode-v2.4.4"))
    const staged = path.join(ctx.global.cache, "staged", "2.5.0", "jocode.exe")
    expect(existsSync(staged)).toBe(true)
    expect(readFileSync(staged)).toEqual(replacementBytes)
  }),
)

test("Node distribution honors compile-time CLI name export", async () => {
  const child = Bun.spawn(
    [
      process.execPath,
      "--define",
      'JOCODE_CLI_NAME="jocode-node"',
      "-e",
      'import { JOCODE_CLI_NAME } from "./src/version.ts"; if (JOCODE_CLI_NAME !== "jocode-node") process.exit(1)',
    ],
    {
      cwd: path.join(import.meta.dir, ".."),
      stdout: "pipe",
      stderr: "pipe",
      env: { ...process.env, BUN_RUNTIME_TRANSPILER_CACHE_PATH: "0" },
    },
  )
  const code = await child.exited
  expect(code).toBe(0)
}, 30_000)
