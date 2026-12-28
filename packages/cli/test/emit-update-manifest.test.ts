import { describe, expect, test } from "bun:test"
import { createHash } from "node:crypto"
import { existsSync } from "node:fs"
import { mkdir, mkdtemp, readdir, readFile, rm, symlink, writeFile } from "node:fs/promises"
import os from "node:os"
import path from "node:path"
import { jocodePtyHelper } from "@jocode/script/notices"
import { assertSafeManifestOutputPath, emitUpdateManifestFromArtifacts } from "../script/emit-update-manifest"
import {
  buildWindowsReleaseMetadata,
  packageWindowsPortable,
  PORTABLE_ZIP_NAME,
  readGitCommitSha,
  RELEASE_METADATA_NAME,
  validateWindowsReleaseMetadata,
  WINDOWS_RELEASE_FILES,
} from "../script/windows-dist"
import {
  buildJoCodeUpdateManifest,
  JOCODE_REPOSITORY_URL,
  MAX_WINDOWS_EXECUTABLE_BYTES,
  parseJoCodeUpdateManifest,
  PolicyError,
} from "../src/services/windows-update-policy"

const SAMPLE_COMMIT = "a".repeat(40)
const SAMPLE_EXE_SHA = "b".repeat(64)
const SAMPLE_ZIP_SHA = "c".repeat(64)
const SAMPLE_EXE_URL = "https://github.com/Claven07/JoCode/releases/download/v2.4.4/jocode.exe"
const SAMPLE_ZIP_URL = `https://github.com/Claven07/JoCode/releases/download/v2.4.4/${PORTABLE_ZIP_NAME}`

function makeSyntheticPe(machine: number, payload = "synthetic-jocode") {
  const buf = Buffer.alloc(256 + payload.length, 0)
  buf.write("MZ", 0, "ascii")
  buf.writeUInt32LE(0x40, 0x3c)
  buf.writeUInt32LE(0x4550, 0x40)
  buf.writeUInt16LE(machine, 0x44)
  buf.write(payload, 256, "utf8")
  return buf
}

async function createSyntheticDist(dir: string, options?: { readonly arch?: "x64" | "arm64"; readonly version?: string }) {
  const arch = options?.arch ?? "x64"
  const version = options?.version ?? "2.4.4"
  await mkdir(dir, { recursive: true })
  const exeBytes = makeSyntheticPe(arch === "arm64" ? 0xaa64 : 0x8664, `jocode-${version}`.repeat(32))
  await writeFile(path.join(dir, "jocode.exe"), exeBytes)
  await writeFile(
    path.join(dir, "LICENSE"),
    "MIT License\n\nPermission is hereby granted, free of charge, to any person obtaining a copy of this software\n",
  )
  await writeFile(
    path.join(dir, "THIRD_PARTY_NOTICES.txt"),
    `JoCode / OpenCode (MIT)\nBun Runtime\n${jocodePtyHelper.name}\n`,
  )
  await writeFile(
    path.join(dir, "README.txt"),
    `JoCode Standalone Windows Distribution\r\nVersion: ${version}\r\nChannel: latest\r\n`,
  )
  return exeBytes
}

describe("buildJoCodeUpdateManifest", () => {
  test("builds canonical unsigned v1 manifest that round-trips through strict parser", () => {
    const manifest = buildJoCodeUpdateManifest({
      channel: "latest",
      version: "2.4.4",
      commitSha: SAMPLE_COMMIT,
      executableUrl: SAMPLE_EXE_URL,
      executableSha256: SAMPLE_EXE_SHA,
      executableSize: 1024,
      archive: {
        url: SAMPLE_ZIP_URL,
        sha256: SAMPLE_ZIP_SHA,
        size: 512,
      },
    })

    expect(manifest).toEqual({
      schemaVersion: 1,
      product: "jocode",
      repository: JOCODE_REPOSITORY_URL,
      channel: "latest",
      version: "2.4.4",
      commitSha: SAMPLE_COMMIT,
      artifacts: {
        "windows-x64": {
          kind: "pe-executable",
          filename: "jocode.exe",
          url: SAMPLE_EXE_URL,
          sha256: SAMPLE_EXE_SHA,
          size: 1024,
          arch: "x64",
          signing: { status: "unsigned" },
          archive: {
            filename: PORTABLE_ZIP_NAME,
            url: SAMPLE_ZIP_URL,
            sha256: SAMPLE_ZIP_SHA,
            size: 512,
          },
        },
      },
    })

    const parsed = parseJoCodeUpdateManifest(JSON.stringify(manifest), {
      channel: "latest",
      target: "windows-x64",
    })
    expect(parsed.schemaVersion).toBe(1)
    expect(parsed.product).toBe("jocode")
    expect(parsed.commitSha).toBe(SAMPLE_COMMIT)
    expect(parsed.artifact.kind).toBe("pe-executable")
    expect(parsed.artifact.signing).toEqual({ status: "unsigned" })
    expect(parsed.artifact.archive?.sha256).toBe(SAMPLE_ZIP_SHA)
  })

  test("rejects unsupported targets, invalid metadata, unsafe URLs, and oversized sizes", () => {
    const base = {
      channel: "latest",
      version: "2.4.4",
      commitSha: SAMPLE_COMMIT,
      executableUrl: SAMPLE_EXE_URL,
      executableSha256: SAMPLE_EXE_SHA,
      executableSize: 1024,
    }
    expect(() => buildJoCodeUpdateManifest({ ...base, channel: "local" })).toThrow(PolicyError)
    expect(() => buildJoCodeUpdateManifest({ ...base, channel: "nightly" })).toThrow(PolicyError)
    expect(() => buildJoCodeUpdateManifest({ ...base, target: "windows-arm64" })).toThrow(PolicyError)
    expect(() => buildJoCodeUpdateManifest({ ...base, target: "windows-x64-baseline" })).toThrow(PolicyError)
    expect(() => buildJoCodeUpdateManifest({ ...base, commitSha: "unknown" })).toThrow("40-character lowercase hex")
    expect(() => buildJoCodeUpdateManifest({ ...base, commitSha: "A".repeat(40) })).toThrow("40-character lowercase hex")
    expect(() => buildJoCodeUpdateManifest({ ...base, version: "v2.4.4" })).toThrow('without whitespace or a "v" prefix')
    expect(() => buildJoCodeUpdateManifest({ ...base, executableSha256: "B".repeat(64) })).toThrow(
      "64-character lowercase SHA-256",
    )
    expect(() => buildJoCodeUpdateManifest({ ...base, executableSize: 0 })).toThrow("positive safe integer")
    expect(() =>
      buildJoCodeUpdateManifest({ ...base, executableSize: MAX_WINDOWS_EXECUTABLE_BYTES + 1 }),
    ).toThrow("download ceiling")
    expect(() =>
      buildJoCodeUpdateManifest({ ...base, executableUrl: "https://opencode.ai./files/jocode.exe" }),
    ).toThrow("Refusing upstream OpenCode URL")
    expect(() =>
      buildJoCodeUpdateManifest({ ...base, executableUrl: "https://user:pass@releases.example.test/jocode.exe" }),
    ).toThrow("must not contain embedded")
    expect(() =>
      buildJoCodeUpdateManifest({ ...base, executableUrl: "https://169.254.169.254/jocode.exe" }),
    ).toThrow("disallowed")
    expect(() =>
      buildJoCodeUpdateManifest({
        ...base,
        archive: { url: "http://releases.example.test/archive.zip", sha256: SAMPLE_ZIP_SHA, size: 512 },
      }),
    ).toThrow("must use HTTPS")
  })
})

describe("emitUpdateManifestFromArtifacts & output-path safety", () => {
  test.skipIf(process.platform !== "win32")(
    "refuses output paths inside dist/release, releaseDir, distDir, non-json paths, and junctions into releaseDir",
    async () => {
      const root = await mkdtemp(path.join(os.tmpdir(), "jocode-manifest-path-"))
      try {
        const distDir = path.join(root, "dist", "windows-x64")
        const releaseDir = path.join(root, "dist", "release")
        await mkdir(distDir, { recursive: true })
        await mkdir(releaseDir, { recursive: true })

        await expect(
          assertSafeManifestOutputPath({ outputPath: "", distDir, releaseDir }),
        ).rejects.toThrow("Missing required --output")
        await expect(
          assertSafeManifestOutputPath({ outputPath: path.join(root, "manifest.txt"), distDir, releaseDir }),
        ).rejects.toThrow('must end with ".json"')
        await expect(
          assertSafeManifestOutputPath({
            outputPath: path.join(releaseDir, "update-manifest.json"),
            distDir,
            releaseDir,
          }),
        ).rejects.toThrow("inside release directory")
        await expect(
          assertSafeManifestOutputPath({
            outputPath: path.join(releaseDir, "..", "release", "update-manifest.json"),
            distDir,
            releaseDir,
          }),
        ).rejects.toThrow("inside release directory")
        await expect(
          assertSafeManifestOutputPath({
            outputPath: path.join(distDir, "update-manifest.json"),
            distDir,
            releaseDir,
          }),
        ).rejects.toThrow("inside staged distribution directory")
        await expect(
          assertSafeManifestOutputPath({
            outputPath: path.join(root, "other", "dist", "release", "update-manifest.json"),
            distDir,
            releaseDir,
          }),
        ).rejects.toThrow('inside a "dist/release" directory')

        const junctionToRelease = path.join(root, "release-alias")
        await symlink(releaseDir, junctionToRelease, "junction")
        await expect(
          assertSafeManifestOutputPath({
            outputPath: path.join(junctionToRelease, "update-manifest.json"),
            distDir,
            releaseDir,
          }),
        ).rejects.toThrow("inside release directory")

        const safeOut = path.join(root, "feed-out", "update-manifest.json")
        expect(await assertSafeManifestOutputPath({ outputPath: safeOut, distDir, releaseDir })).toBe(
          path.resolve(safeOut),
        )
      } finally {
        await rm(root, { recursive: true, force: true })
      }
    },
  )

  test.skipIf(process.platform !== "win32")(
    "emits verified manifest outside dist/release without modifying release-metadata.json or release inventory",
    async () => {
      const root = await mkdtemp(path.join(os.tmpdir(), "jocode-emit-manifest-"))
      try {
        const distDir = path.join(root, "staged-win-x64")
        const releaseDir = path.join(root, "packaged-release")
        const outputDir = path.join(root, "out-feed")
        const outputPath = path.join(outputDir, "update-manifest.json")
        const exeBytes = await createSyntheticDist(distDir, { version: "2.4.4" })
        const cliDir = path.resolve(import.meta.dirname, "..")
        const headSha = readGitCommitSha(cliDir)
        const packed = await packageWindowsPortable({
          distDir,
          releaseDir,
          version: "2.4.4",
          env: {
            GITHUB_ACTIONS: "true",
            GITHUB_RUN_ID: "777888",
            GITHUB_SHA: headSha,
          },
          skipBinaryExec: true,
        })
        const metadataBefore = await readFile(path.join(releaseDir, RELEASE_METADATA_NAME), "utf8")
        const expectedExeSha = createHash("sha256").update(exeBytes).digest("hex")

        // Emit with executable + archive URLs.
        const emitted = await emitUpdateManifestFromArtifacts({
          distDir,
          releaseDir,
          channel: "latest",
          executableUrl: SAMPLE_EXE_URL,
          archiveUrl: SAMPLE_ZIP_URL,
          outputPath,
        })
        const writtenRaw = await readFile(outputPath, "utf8")
        const parsed = parseJoCodeUpdateManifest(writtenRaw, { channel: "latest", target: "windows-x64" })
        expect(parsed.version).toBe("2.4.4")
        expect(parsed.commitSha).toBe(headSha)
        expect(parsed.artifact.sha256).toBe(expectedExeSha)
        expect(parsed.artifact.size).toBe(exeBytes.byteLength)
        expect(parsed.artifact.arch).toBe("x64")
        expect(parsed.artifact.signing).toEqual({ status: "unsigned" })
        expect(parsed.artifact.archive?.sha256).toBe(packed.zipSha256)
        expect(parsed.artifact.archive?.size).toBe(packed.zipBytes)
        expect(emitted.manifest.artifacts["windows-x64"].sha256).toBe(packed.metadata.executableSha256)

        // Emit without optional archive URL.
        const minOut = path.join(outputDir, "update-manifest-min.json")
        await emitUpdateManifestFromArtifacts({
          distDir,
          releaseDir,
          channel: "latest",
          executableUrl: SAMPLE_EXE_URL,
          outputPath: minOut,
        })
        const parsedMin = parseJoCodeUpdateManifest(await readFile(minOut, "utf8"), {
          channel: "latest",
          target: "windows-x64",
        })
        expect(parsedMin.artifact.archive).toBeUndefined()

        // Existing release directory and release-metadata.json remain strictly untouched (exact 4 files).
        expect((await readdir(releaseDir)).toSorted()).toEqual([...WINDOWS_RELEASE_FILES].toSorted())
        const metadataAfter = await readFile(path.join(releaseDir, RELEASE_METADATA_NAME), "utf8")
        expect(metadataAfter).toBe(metadataBefore)
        expect(validateWindowsReleaseMetadata(metadataAfter).product).toBe("JoCode")

        // Reject tampered jocode.exe (digest mismatch vs release-metadata.json).
        const badExeOut = path.join(outputDir, "should-not-exist-exe.json")
        await writeFile(path.join(distDir, "jocode.exe"), makeSyntheticPe(0x8664, "tampered".repeat(64)))
        await expect(
          emitUpdateManifestFromArtifacts({
            distDir,
            releaseDir,
            channel: "latest",
            executableUrl: SAMPLE_EXE_URL,
            outputPath: badExeOut,
          }),
        ).rejects.toThrow("executableSha256 mismatch")
        expect(existsSync(badExeOut)).toBe(false)
        await writeFile(path.join(distDir, "jocode.exe"), exeBytes)

        // Reject tampered portable ZIP when --archive-url is requested.
        const badZipOut = path.join(outputDir, "should-not-exist-zip.json")
        const zipPath = path.join(releaseDir, PORTABLE_ZIP_NAME)
        const origZip = await readFile(zipPath)
        await writeFile(zipPath, Buffer.from("corrupted-zip-data"))
        await expect(
          emitUpdateManifestFromArtifacts({
            distDir,
            releaseDir,
            channel: "latest",
            executableUrl: SAMPLE_EXE_URL,
            archiveUrl: SAMPLE_ZIP_URL,
            outputPath: badZipOut,
          }),
        ).rejects.toThrow("Portable ZIP integrity mismatch")
        expect(existsSync(badZipOut)).toBe(false)
        await writeFile(zipPath, origZip)

        // Reject commitSha "unknown" in release-metadata.json.
        const unknownShaMeta = buildWindowsReleaseMetadata({
          version: "2.4.4",
          artifactSize: packed.zipBytes,
          sha256: packed.zipSha256,
          executableSha256: expectedExeSha,
          buildContext: "local",
          commitSha: "unknown",
        })
        await writeFile(path.join(releaseDir, RELEASE_METADATA_NAME), JSON.stringify(unknownShaMeta))
        const unknownOut = path.join(outputDir, "should-not-exist-unknown.json")
        await expect(
          emitUpdateManifestFromArtifacts({
            distDir,
            releaseDir,
            channel: "latest",
            executableUrl: SAMPLE_EXE_URL,
            outputPath: unknownOut,
          }),
        ).rejects.toThrow('commitSha "unknown"')
        expect(existsSync(unknownOut)).toBe(false)

        // Restore valid metadata and test opt-in CLI script invocation.
        await writeFile(path.join(releaseDir, RELEASE_METADATA_NAME), metadataBefore)
        const scriptPath = path.join(cliDir, "script", "emit-update-manifest.ts")

        const missingArgs = Bun.spawn([process.execPath, scriptPath], {
          cwd: cliDir,
          stdout: "pipe",
          stderr: "pipe",
        })
        expect(await missingArgs.exited).not.toBe(0)

        const cliOut = path.join(outputDir, "cli-update-manifest.json")
        const okCli = Bun.spawn(
          [
            process.execPath,
            scriptPath,
            `--dist-dir=${distDir}`,
            `--release-dir=${releaseDir}`,
            "--channel=latest",
            `--executable-url=${SAMPLE_EXE_URL}`,
            `--archive-url=${SAMPLE_ZIP_URL}`,
            `--output=${cliOut}`,
          ],
          { cwd: cliDir, stdout: "pipe", stderr: "pipe" },
        )
        const [stdout, stderr, code] = await Promise.all([
          new Response(okCli.stdout).text(),
          new Response(okCli.stderr).text(),
          okCli.exited,
        ])
        expect(code, stderr).toBe(0)
        expect(JSON.parse(stdout).signing).toEqual({ status: "unsigned" })
        expect(
          parseJoCodeUpdateManifest(await readFile(cliOut, "utf8"), { channel: "latest", target: "windows-x64" })
            .version,
        ).toBe("2.4.4")

        // CLI rejects writing inside releaseDir.
        const badCli = Bun.spawn(
          [
            process.execPath,
            scriptPath,
            `--dist-dir=${distDir}`,
            `--release-dir=${releaseDir}`,
            "--channel=latest",
            `--executable-url=${SAMPLE_EXE_URL}`,
            `--output=${path.join(releaseDir, "update-manifest.json")}`,
          ],
          { cwd: cliDir, stdout: "pipe", stderr: "pipe" },
        )
        expect(await badCli.exited).not.toBe(0)
        expect(existsSync(path.join(releaseDir, "update-manifest.json"))).toBe(false)
      } finally {
        await rm(root, { recursive: true, force: true })
      }
    },
    30_000,
  )
})
