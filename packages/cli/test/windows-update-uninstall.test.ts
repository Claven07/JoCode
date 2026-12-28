import { NodeServices } from "@effect/platform-node"
import { EffectFlock } from "@jocode/util/effect-flock"
import { LayerNode } from "@jocode/util/effect/layer-node"
import { Global } from "@jocode/util/global"
import { describe, expect, test } from "bun:test"
import { createHash } from "node:crypto"
import { existsSync } from "node:fs"
import { link, mkdir, mkdtemp, readdir, readFile, rm, symlink, writeFile } from "node:fs/promises"
import os from "node:os"
import path from "node:path"
import { Effect, FileSystem, Layer } from "effect"
import { packageWindowsPortable } from "../script/windows-dist"
import {
  canonicalizeExecutablePath,
  downloadArtifactToFile,
  fetchWithValidatedRedirects,
  isSameExecutablePath,
  MAX_MANIFEST_BYTES,
  readBoundedManifestText,
  Updater,
} from "../src/services/updater"
import { buildWindowsUninstallPlan, detectInstallationKind } from "../src/services/windows-uninstall"
import {
  isBlockedUpstreamPackage,
  isBlockedUpstreamUrl,
  JOCODE_PORTABLE_ZIP_NAME,
  JOCODE_REPOSITORY_URL,
  manualUpdateCommands,
  MAX_WINDOWS_EXECUTABLE_BYTES,
  parseJoCodeUpdateManifest,
  PolicyError,
  quoteCmdArg,
  quotePowerShellLiteral,
  replaceWindowsExecutableSafely,
  resolveConfiguredManifestUrl,
  resolveWindowsTarget,
  SUPPORTED_WINDOWS_TARGETS,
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
    expect(isBlockedUpstreamUrl("https://opencode.ai./files/x.exe")).toBe(true)
    expect(isBlockedUpstreamUrl("https://opencode.ai../files/x.exe")).toBe(true)
    expect(isBlockedUpstreamUrl("https://API.OPENCODE.AI./x.exe")).toBe(true)
    expect(isBlockedUpstreamUrl("https://opncd.ai./x.exe")).toBe(true)
    expect(isBlockedUpstreamUrl("https://formulae.brew.sh./api/formula/opencode.json")).toBe(true)
    expect(isBlockedUpstreamUrl("https://github.com/anomalyco%2fopencode/releases/latest")).toBe(true)
    expect(isBlockedUpstreamUrl("https://github.com/Claven07/JoCode/releases/latest")).toBe(false)

    expect(() => validateUpdateUrl("https://opencode.ai/v2/install")).toThrow(PolicyError)
    expect(() => validateUpdateUrl("https://opencode.ai./files/x.exe")).toThrow("Refusing upstream OpenCode URL")
    expect(() => validateUpdateUrl("https://api.opencode.ai./x.exe")).toThrow("Refusing upstream OpenCode URL")
    expect(() => validateUpdateUrl("https://opncd.ai./x.exe")).toThrow("Refusing upstream OpenCode URL")
    expect(() => validateUpdateUrl("https://formulae.brew.sh./api/formula/opencode.json")).toThrow(
      "Refusing upstream OpenCode URL",
    )
    expect(() => validateUpdateUrl("http://releases.example.test/latest.json")).toThrow("must use HTTPS")
    expect(() =>
      resolveConfiguredManifestUrl({ JOCODE_UPDATE_MANIFEST_URL: "https://opencode.ai/update/api/latest.json" }),
    ).toThrow("Refusing upstream OpenCode URL")
    expect(resolveConfiguredManifestUrl({})).toBeUndefined()

    // Reject embedded credentials even when allowLoopbackHttp is explicitly enabled.
    expect(() => validateUpdateUrl("https://user:pass@releases.example.test/jocode.exe")).toThrow(
      "must not contain embedded",
    )
    expect(() => validateUpdateUrl("https://token@releases.example.test/jocode.exe")).toThrow(
      "must not contain embedded",
    )
    expect(() =>
      validateUpdateUrl("http://user:pass@127.0.0.1:8080/jocode.exe", { allowLoopbackHttp: true }),
    ).toThrow("must not contain embedded")

    // Reject loopback, private, link-local, metadata, unspecified, and alternate IP forms by default.
    for (const unsafe of [
      "https://127.0.0.1/jocode.exe",
      "https://127.1/jocode.exe",
      "https://0x7f000001/jocode.exe",
      "https://2130706433/jocode.exe",
      "https://0177.0.0.1/jocode.exe",
      "https://localhost/jocode.exe",
      "https://sub.localhost/jocode.exe",
      "https://0.0.0.0/jocode.exe",
      "https://10.0.0.1/jocode.exe",
      "https://100.64.0.1/jocode.exe",
      "https://169.254.169.254/latest/meta-data",
      "https://metadata.google.internal/computeMetadata/v1/",
      "https://172.16.0.1/jocode.exe",
      "https://192.168.1.1/jocode.exe",
      "https://224.0.0.1/jocode.exe",
      "https://240.0.0.1/jocode.exe",
      "https://[::]/jocode.exe",
      "https://[::1]/jocode.exe",
      "https://[::ffff:127.0.0.1]/jocode.exe",
      "https://[::ffff:169.254.169.254]/jocode.exe",
      "https://[fe80::1]/jocode.exe",
      "https://[fc00::1]/jocode.exe",
      "https://[fd00:ec2::254]/latest/meta-data",
      "https://[64:ff9b::169.254.169.254]/jocode.exe",
      "https://[2002:a9fe:a9fe::1]/jocode.exe",
    ]) {
      expect(() => validateUpdateUrl(unsafe), unsafe).toThrow(PolicyError)
    }

    // allowLoopbackHttp permits only loopback hosts; private, metadata, and unspecified addresses stay blocked.
    expect(validateUpdateUrl("http://127.0.0.1:8080/jocode.exe", { allowLoopbackHttp: true })).toBe(
      "http://127.0.0.1:8080/jocode.exe",
    )
    expect(validateUpdateUrl("http://localhost:8080/jocode.exe", { allowLoopbackHttp: true })).toBe(
      "http://localhost:8080/jocode.exe",
    )
    expect(validateUpdateUrl("http://[::1]:8080/jocode.exe", { allowLoopbackHttp: true })).toBe(
      "http://[::1]:8080/jocode.exe",
    )
    expect(validateUpdateUrl("http://[::ffff:127.0.0.1]:8080/jocode.exe", { allowLoopbackHttp: true })).toContain(
      "http://[::ffff:7f00:1]:8080/jocode.exe",
    )
    for (const stillUnsafe of [
      "http://169.254.169.254/latest/meta-data",
      "http://10.0.0.1/jocode.exe",
      "http://192.168.1.1/jocode.exe",
      "http://0.0.0.0/jocode.exe",
      "http://[fd00:ec2::254]/latest/meta-data",
      "http://[::ffff:169.254.169.254]/jocode.exe",
      "https://169.254.169.254/latest/meta-data",
    ]) {
      expect(() => validateUpdateUrl(stillUnsafe, { allowLoopbackHttp: true }), stillUnsafe).toThrow(PolicyError)
    }
  })

  test("blocks upstream @opencode/cli and Anomaly.OpenCode package identifiers", () => {
    expect(isBlockedUpstreamPackage("@opencode/cli")).toBe(true)
    expect(isBlockedUpstreamPackage("@opencode/cli-node")).toBe(true)
    expect(isBlockedUpstreamPackage("@opencode-ai/cli")).toBe(true)
    expect(isBlockedUpstreamPackage("Anomaly.OpenCode")).toBe(true)
    expect(isBlockedUpstreamPackage("opencode")).toBe(true)
    expect(isBlockedUpstreamPackage("@jocode/cli")).toBe(false)
    expect(isBlockedUpstreamPackage("jocode")).toBe(false)
  })

  test("validates explicit update channels and Windows architectures", async () => {
    expect(validateUpdateChannel("latest")).toBe("latest")
    expect(validateUpdateChannel("beta")).toBe("beta")
    expect(validateUpdateChannel("next")).toBe("next")
    expect(validateUpdateChannel("dev")).toBe("dev")

    expect(() => validateUpdateChannel("local")).toThrow(PolicyError)
    expect(() => validateUpdateChannel("nightly")).toThrow(PolicyError)
    expect(() => validateUpdateChannel("latest/../evil")).toThrow(PolicyError)
    expect(() => validateUpdateChannel("")).toThrow(PolicyError)

    expect(SUPPORTED_WINDOWS_TARGETS).toEqual(["windows-x64"])
    expect(resolveWindowsTarget({ platform: "win32", arch: "x64" })).toBe("windows-x64")
    expect(() => resolveWindowsTarget({ platform: "win32", arch: "x64", baseline: true })).toThrow(
      'windows-x64-baseline',
    )
    expect(() => resolveWindowsTarget({ platform: "win32", arch: "arm64" })).toThrow('windows-arm64')
    expect(() => resolveWindowsTarget({ platform: "linux", arch: "x64" })).toThrow("cannot run on platform")
    expect(() => resolveWindowsTarget({ platform: "win32", arch: "ia32" })).toThrow("not a supported Windows")

    expect(validateWindowsTarget("windows-x64", "windows-x64")).toBe("windows-x64")
    expect(() => validateWindowsTarget("windows-arm64", "windows-x64")).toThrow("is not a valid Windows target")
    expect(() => validateWindowsTarget("windows-x64-baseline", "windows-x64")).toThrow("is not a valid Windows target")
    expect(() => validateWindowsTarget("linux-x64", "windows-x64")).toThrow("is not a valid Windows target")

    await expect(packageWindowsPortable({ expectedArch: "arm64" })).rejects.toThrow(
      'Unsupported Windows packaging architecture "arm64"',
    )
  })

  test("validates canonical v1 update manifest strictly and rejects malformed, unsupported, or ambiguous fields", () => {
    const validExeSha = "a".repeat(64)
    const validZipSha = "b".repeat(64)
    const validCommit = "c".repeat(40)
    const baseArtifact = {
      kind: "pe-executable",
      filename: "jocode.exe",
      url: "https://releases.example.test/jocode/2.5.0/jocode.exe",
      sha256: validExeSha,
      size: 1024,
      arch: "x64",
      signing: { status: "unsigned" },
    }
    const base = {
      schemaVersion: 1,
      product: "jocode",
      repository: JOCODE_REPOSITORY_URL,
      channel: "latest",
      version: "2.5.0",
      commitSha: validCommit,
      artifacts: {
        "windows-x64": {
          ...baseArtifact,
          archive: {
            filename: JOCODE_PORTABLE_ZIP_NAME,
            url: `https://releases.example.test/jocode/2.5.0/${JOCODE_PORTABLE_ZIP_NAME}`,
            sha256: validZipSha,
            size: 512,
          },
        },
      },
    }

    const parsed = parseJoCodeUpdateManifest(JSON.stringify(base), { channel: "latest", target: "windows-x64" })
    expect(parsed.schemaVersion).toBe(1)
    expect(parsed.version).toBe("2.5.0")
    expect(parsed.commitSha).toBe(validCommit)
    expect(parsed.artifact.kind).toBe("pe-executable")
    expect(parsed.artifact.filename).toBe("jocode.exe")
    expect(parsed.artifact.size).toBe(1024)
    expect(parsed.artifact.signing).toEqual({ status: "unsigned" })
    expect(parsed.artifact.archive?.filename).toBe(JOCODE_PORTABLE_ZIP_NAME)

    const parseInvalid = (payload: unknown) =>
      parseJoCodeUpdateManifest(JSON.stringify(payload), { channel: "latest", target: "windows-x64" })

    expect(() => parseInvalid({ ...base, schemaVersion: 2 })).toThrow("Expected schemaVersion 1")
    expect(() => parseInvalid({ ...base, extraField: true })).toThrow("unexpected field(s): extraField")
    expect(() => parseInvalid({ ...base, product: "JoCode" })).toThrow('Expected product "jocode"')
    expect(() => parseInvalid({ ...base, product: "opencode" })).toThrow('Expected product "jocode"')
    expect(() => parseInvalid({ ...base, repository: "https://github.com/anomalyco/opencode" })).toThrow(
      'Expected JoCode repository "Claven07/JoCode"',
    )
    expect(() => parseInvalid({ ...base, channel: "beta" })).toThrow('Expected channel "latest"')
    expect(() => parseInvalid({ ...base, commitSha: "not-a-sha" })).toThrow("40-character lowercase hex")
    expect(() => parseInvalid({ ...base, commitSha: "A".repeat(40) })).toThrow("40-character lowercase hex")
    expect(() => parseInvalid({ ...base, version: "v2.5.0" })).toThrow('without whitespace or a "v" prefix')
    expect(() => parseInvalid({ ...base, version: " 2.5.0\n" })).toThrow('without whitespace or a "v" prefix')
    expect(() =>
      parseInvalid({ ...base, artifacts: { "windows-x64": { ...baseArtifact, sha256: "A".repeat(64) } } }),
    ).toThrow("64-character lowercase SHA-256")
    expect(() =>
      parseInvalid({ ...base, artifacts: { ...base.artifacts, "windows-arm64": baseArtifact } }),
    ).toThrow("unsupported target(s): windows-arm64")
    expect(() => parseInvalid({ ...base, artifacts: {} })).toThrow('does not contain an artifact for "windows-x64"')
    expect(() =>
      parseInvalid({ ...base, artifacts: { "windows-x64": { ...baseArtifact, kind: "portable-zip" } } }),
    ).toThrow('must be "pe-executable"')
    expect(() =>
      parseInvalid({ ...base, artifacts: { "windows-x64": { ...baseArtifact, filename: "..\\evil.exe" } } }),
    ).toThrow('must be exactly "jocode.exe"')
    expect(() =>
      parseInvalid({ ...base, artifacts: { "windows-x64": { ...baseArtifact, arch: "arm64" } } }),
    ).toThrow('does not match expected "x64"')
    expect(() =>
      parseInvalid({ ...base, artifacts: { "windows-x64": { ...baseArtifact, size: undefined } } }),
    ).toThrow("positive safe integer")
    expect(() =>
      parseInvalid({ ...base, artifacts: { "windows-x64": { ...baseArtifact, size: 0 } } }),
    ).toThrow("positive safe integer")
    expect(() =>
      parseInvalid({
        ...base,
        artifacts: { "windows-x64": { ...baseArtifact, size: MAX_WINDOWS_EXECUTABLE_BYTES + 1 } },
      }),
    ).toThrow("download ceiling")
    expect(() =>
      parseInvalid({ ...base, artifacts: { "windows-x64": { ...baseArtifact, sha256: "short" } } }),
    ).toThrow("64-character lowercase SHA-256")
    expect(() =>
      parseInvalid({
        ...base,
        artifacts: { "windows-x64": { ...baseArtifact, url: "https://opencode.ai/files/opencode.exe" } },
      }),
    ).toThrow("Refusing upstream OpenCode URL")
    expect(() =>
      parseInvalid({
        ...base,
        artifacts: { "windows-x64": { ...baseArtifact, url: "http://releases.example.test/jocode.exe" } },
      }),
    ).toThrow("must use HTTPS")
    expect(() =>
      parseInvalid({ ...base, artifacts: { "windows-x64": { ...baseArtifact, signing: { status: "authenticode" } } } }),
    ).toThrow('only "unsigned" is accepted')
    expect(() =>
      parseInvalid({ ...base, artifacts: { "windows-x64": { ...baseArtifact, extra: 1 } } }),
    ).toThrow("unexpected field(s): extra")
    expect(() =>
      parseInvalid({
        ...base,
        artifacts: {
          "windows-x64": {
            ...baseArtifact,
            archive: {
              filename: "../evil.zip",
              url: "https://releases.example.test/evil.zip",
              sha256: validZipSha,
              size: 128,
            },
          },
        },
      }),
    ).toThrow(`must be exactly "${JOCODE_PORTABLE_ZIP_NAME}"`)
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
                  const tampered = makePe(0x8664, "tampered-payload")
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
                          sha256: createHash("sha256").update(newBytes).digest("hex"),
                          size: tampered.byteLength,
                          arch: "x64",
                          signing: { status: "unsigned" },
                        },
                      },
                    })
                  }
                  return new Response(tampered, { status: 200 })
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

  test("validates redirect hops manually and bounds manifest response reads", async () => {
    const controller = new AbortController()
    const contacted: string[] = []
    const okRes = await fetchWithValidatedRedirects(
      async (input) => {
        const url = input.toString()
        contacted.push(url)
        if (url === "https://releases.example.test/start") {
          return new Response(null, { status: 302, headers: { location: "/hop-1" } })
        }
        if (url === "https://releases.example.test/hop-1") {
          return new Response(null, { status: 307, headers: { location: "https://cdn.example.test/final.exe" } })
        }
        return new Response("ok", { status: 200 })
      },
      "https://releases.example.test/start",
      { signal: controller.signal, label: "JoCode artifact URL" },
    )
    expect(okRes.status).toBe(200)
    expect(contacted).toEqual([
      "https://releases.example.test/start",
      "https://releases.example.test/hop-1",
      "https://cdn.example.test/final.exe",
    ])

    for (const badLocation of [
      "https://opencode.ai./files/opencode.exe",
      "http://cdn.example.test/insecure.exe",
      "https://user:pass@cdn.example.test/file.exe",
      "https://169.254.169.254/latest/meta-data",
    ]) {
      const seen: string[] = []
      await expect(
        fetchWithValidatedRedirects(
          async (input) => {
            seen.push(input.toString())
            return new Response(null, { status: 302, headers: { location: badLocation } })
          },
          "https://releases.example.test/start",
          { signal: controller.signal, label: "JoCode artifact URL" },
        ),
        badLocation,
      ).rejects.toThrow(PolicyError)
      // Must reject BEFORE contacting the bad redirect destination.
      expect(seen).toEqual(["https://releases.example.test/start"])
    }

    await expect(
      fetchWithValidatedRedirects(
        async (input) => {
          const url = input.toString()
          return new Response(null, {
            status: 302,
            headers: { location: url.endsWith("/a") ? "/b" : "/a" },
          })
        },
        "https://releases.example.test/a",
        { signal: controller.signal, label: "JoCode artifact URL" },
      ),
    ).rejects.toThrow("redirected in a loop")

    await expect(
      fetchWithValidatedRedirects(
        async (input) => {
          const n = Number(new URL(input.toString()).pathname.slice(1))
          return new Response(null, { status: 302, headers: { location: `/${n + 1}` } })
        },
        "https://releases.example.test/0",
        { signal: controller.signal, label: "JoCode artifact URL", maxRedirects: 3 },
      ),
    ).rejects.toThrow("maximum of 3 redirects")

    await expect(
      fetchWithValidatedRedirects(
        async () => new Response(null, { status: 302 }),
        "https://releases.example.test/no-loc",
        { signal: controller.signal, label: "JoCode artifact URL" },
      ),
    ).rejects.toThrow("without a Location header")

    expect(await readBoundedManifestText(new Response('{"ok":true}', { status: 200 }), 64)).toBe('{"ok":true}')
    await expect(
      readBoundedManifestText(
        new Response("{}", { status: 200, headers: { "content-length": String(MAX_MANIFEST_BYTES + 1) } }),
      ),
    ).rejects.toThrow("exceeding limit")
    let manifestStreamCancelled = false
    const hugeManifest = new ReadableStream<Uint8Array>({
      start(ctrl) {
        ctrl.enqueue(new Uint8Array(64))
        ctrl.enqueue(new Uint8Array(64))
      },
      cancel() {
        manifestStreamCancelled = true
      },
    })
    await expect(readBoundedManifestText(new Response(hugeManifest, { status: 200 }), 100)).rejects.toThrow(
      "exceeded 100 bytes",
    )
    expect(manifestStreamCancelled).toBe(true)
    await expect(
      readBoundedManifestText(new Response(new Uint8Array([0xff, 0xfe]), { status: 200 }), 64),
    ).rejects.toThrow("not valid UTF-8")
  })

  test("streams artifact downloads to disk with incremental SHA-256 and cleans up partial files on every failure", async () => {
    const root = await mkdtemp(path.join(os.tmpdir(), "jocode-stream-"))
    try {
      const dest = path.join(root, "jocode.exe")

      let oversizedHeaderCancelled = false
      const headerStream = new ReadableStream<Uint8Array>({
        start(controller) {
          controller.enqueue(new Uint8Array(64))
        },
        cancel() {
          oversizedHeaderCancelled = true
        },
      })
      await expect(
        downloadArtifactToFile(
          new Response(headerStream, { status: 200, headers: { "content-length": "9999" } }),
          dest,
          { expectedSize: 64, expectedSha256: "a".repeat(64), target: "windows-x64" },
        ),
      ).rejects.toThrow("exceeding limit")
      expect(oversizedHeaderCancelled).toBe(true)
      expect(existsSync(dest)).toBe(false)

      let oversizedStreamCancelled = false
      const stream = new ReadableStream<Uint8Array>({
        start(controller) {
          controller.enqueue(new Uint8Array(40))
          controller.enqueue(new Uint8Array(40))
        },
        cancel() {
          oversizedStreamCancelled = true
        },
      })
      await expect(
        downloadArtifactToFile(new Response(stream, { status: 200 }), dest, {
          expectedSize: 64,
          expectedSha256: "a".repeat(64),
          target: "windows-x64",
        }),
      ).rejects.toThrow("Streamed download exceeded 64 bytes")
      expect(oversizedStreamCancelled).toBe(true)
      expect(existsSync(dest)).toBe(false)

      // Gzip-encoded response with short wire Content-Length cannot bypass streaming cap.
      let gzipCancelled = false
      const gzipStream = new ReadableStream<Uint8Array>({
        start(controller) {
          controller.enqueue(new Uint8Array(100))
        },
        cancel() {
          gzipCancelled = true
        },
      })
      await expect(
        downloadArtifactToFile(
          new Response(gzipStream, {
            status: 200,
            headers: { "content-length": "10", "content-encoding": "gzip" },
          }),
          dest,
          { expectedSize: 64, expectedSha256: "a".repeat(64), target: "windows-x64" },
        ),
      ).rejects.toThrow("Streamed download exceeded 64 bytes")
      expect(gzipCancelled).toBe(true)
      expect(existsSync(dest)).toBe(false)

      await expect(
        downloadArtifactToFile(
          new Response(new Uint8Array(10), { status: 200, headers: { "content-length": "12abc" } }),
          dest,
          { expectedSize: 10, expectedSha256: "a".repeat(64), target: "windows-x64" },
        ),
      ).rejects.toThrow("malformed Content-Length")
      expect(existsSync(dest)).toBe(false)

      await expect(
        downloadArtifactToFile(
          new Response(new Uint8Array(16), { status: 200, headers: { "content-length": "16" } }),
          dest,
          { expectedSize: 64, expectedSha256: "a".repeat(64), target: "windows-x64" },
        ),
      ).rejects.toThrow("fewer than expected")
      expect(existsSync(dest)).toBe(false)

      await expect(
        downloadArtifactToFile(new Response(new Uint8Array(16), { status: 200 }), dest, {
          expectedSize: 64,
          expectedSha256: "a".repeat(64),
          target: "windows-x64",
        }),
      ).rejects.toThrow("Expected 64 bytes")
      expect(existsSync(dest)).toBe(false)

      const validX64 = makePe(0x8664, "exact-no-length")
      const validSha = createHash("sha256").update(validX64).digest("hex")
      await expect(
        downloadArtifactToFile(new Response(validX64, { status: 200 }), dest, {
          expectedSize: validX64.byteLength,
          expectedSha256: "b".repeat(64),
          target: "windows-x64",
        }),
      ).rejects.toThrow("SHA-256 mismatch")
      expect(existsSync(dest)).toBe(false)

      const arm64 = makePe(0xaa64, "wrong-arch")
      await expect(
        downloadArtifactToFile(new Response(arm64, { status: 200 }), dest, {
          expectedSize: arm64.byteLength,
          expectedSha256: createHash("sha256").update(arm64).digest("hex"),
          target: "windows-x64",
        }),
      ).rejects.toThrow('downloaded binary targets "arm64"')
      expect(existsSync(dest)).toBe(false)

      const result = await downloadArtifactToFile(new Response(validX64, { status: 200 }), dest, {
        expectedSize: validX64.byteLength,
        expectedSha256: validSha,
        target: "windows-x64",
      })
      expect(result).toEqual({ sha256: validSha, size: validX64.byteLength })
      expect(await readFile(dest)).toEqual(validX64)

      const redirected = new Response(new Uint8Array(8), { status: 200 })
      Object.defineProperty(redirected, "url", { value: "https://opencode.ai./files/opencode.exe" })
      await expect(
        downloadArtifactToFile(redirected, dest, {
          expectedSize: 8,
          expectedSha256: "a".repeat(64),
          target: "windows-x64",
        }),
      ).rejects.toThrow("Refusing upstream OpenCode URL")
    } finally {
      await rm(root, { recursive: true, force: true })
    }
  })

  test("canonicalizes executable paths and handles UNC, symlinks, Windows junctions, hard links, fallback, and casing", async () => {
    expect(isSameExecutablePath("C:\\Tools\\JoCode\\jocode.exe", "c:\\tools\\jocode\\JOCODE.EXE", "win32")).toBe(true)
    expect(isSameExecutablePath("\\\\?\\C:\\Tools\\jocode.exe", "c:\\tools\\jocode.exe", "win32")).toBe(true)
    expect(
      isSameExecutablePath("\\\\?\\UNC\\server\\share\\jocode.exe", "\\\\server\\share\\jocode.exe", "win32"),
    ).toBe(true)
    expect(
      isSameExecutablePath("\\\\?\\unc\\Server\\Share\\JoCode.exe", "\\\\server\\share\\jocode.exe", "win32"),
    ).toBe(true)
    expect(
      isSameExecutablePath("\\\\?\\UNC\\server\\shareA\\jocode.exe", "\\\\server\\shareB\\jocode.exe", "win32"),
    ).toBe(false)
    expect(
      isSameExecutablePath("\\\\?\\UNC\\server\\share\\jocode.exe", "\\\\server\\share\\other.exe", "win32"),
    ).toBe(false)
    expect(isSameExecutablePath("/usr/local/bin/jocode", "/usr/local/bin/JoCode", "linux")).toBe(false)

    const root = await mkdtemp(path.join(os.tmpdir(), "jocode-realpath-"))
    try {
      const realDir = path.join(root, "real-dir")
      const realExe = path.join(realDir, "jocode.exe")
      const missingPath = path.join(root, "missing", "jocode.exe")
      await mkdir(realDir, { recursive: true })
      await writeFile(realExe, makePe(0x8664, "canonical"))

      const resolvedMissing = await Effect.runPromise(
        Effect.gen(function* () {
          const fs = yield* FileSystem.FileSystem
          return yield* canonicalizeExecutablePath(fs, missingPath)
        }).pipe(Effect.provide(NodeServices.layer)),
      )
      expect(resolvedMissing).toBe(path.resolve(missingPath))

      // Mocked realPath failure on an existing path falls back cleanly to path.resolve.
      const failingFs = {
        realPath: () => Effect.fail(new Error("EPERM: realpath blocked")),
      } as unknown as FileSystem.FileSystem
      expect(await Effect.runPromise(canonicalizeExecutablePath(failingFs, realExe))).toBe(path.resolve(realExe))

      if (process.platform === "win32") {
        const junctionDir = path.join(root, "junction-dir")
        await symlink(realDir, junctionDir, "junction")
        const junctionExe = path.join(junctionDir, "jocode.exe")
        const resolvedJunction = await Effect.runPromise(
          Effect.gen(function* () {
            const fs = yield* FileSystem.FileSystem
            return yield* canonicalizeExecutablePath(fs, junctionExe)
          }).pipe(Effect.provide(NodeServices.layer)),
        )
        expect(isSameExecutablePath(resolvedJunction, realExe, "win32")).toBe(true)

        const hardLinkExe = path.join(root, "hardlink-jocode.exe")
        await link(realExe, hardLinkExe)

        // End-to-end Updater.upgrade treats junction AND hard-link aliases as self-running.
        const newBytes = makePe(0x8664, "alias-update")
        const manifestUrl = "https://releases.example.test/jocode/latest.json"
        const artifactUrl = "https://releases.example.test/jocode/2.5.0/jocode.exe"
        for (const aliasExe of [junctionExe, hardLinkExe]) {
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
                    execPath: aliasExe,
                    targetExecutablePath: realExe,
                    manifestUrl,
                    fetch: async (input) => {
                      const url = input instanceof Request ? input.url : input.toString()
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
                              sha256: createHash("sha256").update(newBytes).digest("hex"),
                              size: newBytes.byteLength,
                              arch: "x64",
                              signing: { status: "unsigned" },
                            },
                          },
                        })
                      }
                      return new Response(newBytes, { status: 200 })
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
          ).rejects.toThrow("Windows locks running executables")
          expect(await readFile(realExe)).toEqual(makePe(0x8664, "canonical"))
        }
      }

      const fileLink = path.join(root, "link-jocode.exe")
      const linked = await symlink(realExe, fileLink, "file").then(
        () => true,
        () => false,
      )
      if (linked) {
        const resolvedLink = await Effect.runPromise(
          Effect.gen(function* () {
            const fs = yield* FileSystem.FileSystem
            return yield* canonicalizeExecutablePath(fs, fileLink)
          }).pipe(Effect.provide(NodeServices.layer)),
        )
        expect(isSameExecutablePath(resolvedLink, realExe, process.platform)).toBe(true)
      }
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

      await mkdir(path.join(xdgData, "jocode"), { recursive: true })
      await mkdir(path.join(xdgConfig, "jocode"), { recursive: true })
      await mkdir(path.join(xdgState, "jocode"), { recursive: true })
      await mkdir(path.join(xdgCache, "jocode"), { recursive: true })
      // Upstream OpenCode shares these XDG bases, so uninstalling JoCode must leave its cache alone.
      await mkdir(path.join(xdgCache, "opencode"), { recursive: true })

      const dbFile = path.join(xdgData, "jocode", "jocode.db")
      const cfgFile = path.join(xdgConfig, "jocode", "jocode.json")
      const stateFile = path.join(xdgState, "jocode", "prompt-history.jsonl")
      const cacheFile = path.join(xdgCache, "jocode", "stale-bin.tmp")
      const upstreamCacheFile = path.join(xdgCache, "opencode", "upstream-bin.tmp")
      await writeFile(dbFile, "sqlite-session-data")
      await writeFile(cfgFile, '{"model":"test"}')
      await writeFile(stateFile, '{"prompt":"keep-me"}\n')
      await writeFile(cacheFile, "cache-payload")
      await writeFile(upstreamCacheFile, "upstream-payload")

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
      expect(existsSync(path.join(xdgCache, "jocode"))).toBe(false)
      expect(await readFile(upstreamCacheFile, "utf8")).toBe("upstream-payload")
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
