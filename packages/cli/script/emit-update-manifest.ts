#!/usr/bin/env bun

import { createHash, randomBytes } from "node:crypto"
import { createReadStream } from "node:fs"
import { mkdir, readFile, realpath, rename, rm, stat } from "node:fs/promises"
import path from "node:path"
import {
  buildJoCodeUpdateManifest,
  JOCODE_PORTABLE_ZIP_NAME,
  JOCODE_WINDOWS_BINARY,
  type JoCodeUpdateManifestPayload,
  PolicyError,
} from "../src/services/windows-update-policy"
import {
  PORTABLE_ZIP_NAME,
  RELEASE_METADATA_NAME,
  validateWindowsArtifactDir,
  validateWindowsReleaseMetadata,
} from "./windows-dist"

const cliDir = path.resolve(import.meta.dirname, "..")
const DIST_RELEASE_SEGMENT = /[\\/]dist[\\/]release(?:[\\/]|$)/i

function normalizeForComparison(value: string): string {
  const cleaned =
    process.platform === "win32"
      ? /^\\\\\?\\UNC\\/i.test(value)
        ? `\\\\${value.slice(8)}`
        : /^\\\\\?\\[a-zA-Z]:\\/.test(value)
          ? value.slice(4)
          : value
      : value
  const resolved = path.resolve(cleaned)
  return process.platform === "win32" ? resolved.toLowerCase() : resolved
}

function isInsideDirectory(candidate: string, dir: string): boolean {
  const rel = path.relative(dir, candidate)
  return rel === "" || (!rel.startsWith("..") && !path.isAbsolute(rel))
}

async function resolveWithExistingAncestor(target: string): Promise<string> {
  const absolute = path.resolve(target)
  const suffix: string[] = []
  let current = absolute
  while (true) {
    try {
      const resolved = await realpath(current)
      return suffix.length === 0 ? resolved : path.join(resolved, ...suffix.toReversed())
    } catch {
      const parent = path.dirname(current)
      if (parent === current) return absolute
      suffix.push(path.basename(current))
      current = parent
    }
  }
}

/** Ensures opt-in manifest emission never writes inside `dist/release/`, `releaseDir`, or `distDir`. */
export async function assertSafeManifestOutputPath(input: {
  readonly outputPath: string
  readonly distDir: string
  readonly releaseDir: string
}): Promise<string> {
  const trimmed = input.outputPath.trim()
  if (!trimmed) {
    throw new Error("Missing required --output=<path> for update manifest emission.")
  }
  if (!trimmed.toLowerCase().endsWith(".json")) {
    throw new Error(`Update manifest output path must end with ".json" (got "${input.outputPath}").`)
  }
  const [resolvedOutput, resolvedDist, resolvedRelease] = await Promise.all([
    resolveWithExistingAncestor(trimmed),
    resolveWithExistingAncestor(input.distDir),
    resolveWithExistingAncestor(input.releaseDir),
  ])
  const outputCmp = normalizeForComparison(resolvedOutput)
  const distCmp = normalizeForComparison(resolvedDist)
  const releaseCmp = normalizeForComparison(resolvedRelease)
  if (isInsideDirectory(outputCmp, releaseCmp)) {
    throw new Error(
      `Refusing to write update manifest inside release directory "${input.releaseDir}". Choose an output path outside dist/release/.`,
    )
  }
  if (isInsideDirectory(outputCmp, distCmp)) {
    throw new Error(
      `Refusing to write update manifest inside staged distribution directory "${input.distDir}".`,
    )
  }
  if (DIST_RELEASE_SEGMENT.test(outputCmp) || DIST_RELEASE_SEGMENT.test(normalizeForComparison(trimmed))) {
    throw new Error(
      `Refusing to write update manifest inside a "dist/release" directory ("${input.outputPath}").`,
    )
  }
  return path.resolve(trimmed)
}

async function streamSha256AndSize(filePath: string): Promise<{ readonly sha256: string; readonly size: number }> {
  const info = await stat(filePath)
  if (!info.isFile() || info.size <= 0) {
    throw new Error(`Artifact file is missing or empty: ${filePath}`)
  }
  const hash = createHash("sha256")
  await new Promise<void>((resolve, reject) => {
    const stream = createReadStream(filePath)
    stream.on("data", (chunk) => {
      hash.update(chunk)
    })
    stream.on("error", reject)
    stream.on("end", () => resolve())
  })
  return { sha256: hash.digest("hex"), size: info.size }
}

function readReadmeVersion(readmeContent: string): string | undefined {
  const match = readmeContent.match(/^Version:\s*([^\r\n]+)$/m)
  return match?.[1]?.trim()
}

async function writeFileAtomically(destPath: string, content: string): Promise<void> {
  const dir = path.dirname(destPath)
  await mkdir(dir, { recursive: true })
  const tempPath = path.join(dir, `.${path.basename(destPath)}.${process.pid}-${randomBytes(4).toString("hex")}.tmp`)
  try {
    await Bun.write(tempPath, content)
    await rename(tempPath, destPath)
  } catch (error) {
    await rm(tempPath, { force: true }).catch(() => {})
    throw error
  }
}

/**
 * Generates an opt-in unsigned `update-manifest.json` (schemaVersion 1) outside `dist/release/`
 * from verified `dist/windows-x64` and `release-metadata.json` artifacts without modifying either directory.
 */
export async function emitUpdateManifestFromArtifacts(input: {
  readonly distDir?: string
  readonly releaseDir?: string
  readonly channel: string
  readonly executableUrl: string
  readonly archiveUrl?: string
  readonly outputPath: string
  readonly allowLoopbackHttp?: boolean
}): Promise<{ readonly outputPath: string; readonly manifest: JoCodeUpdateManifestPayload }> {
  const distDir = path.resolve(input.distDir ?? path.join(cliDir, "dist", "windows-x64"))
  const releaseDir = path.resolve(input.releaseDir ?? path.join(cliDir, "dist", "release"))
  const outputPath = await assertSafeManifestOutputPath({
    outputPath: input.outputPath,
    distDir,
    releaseDir,
  })

  await validateWindowsArtifactDir(distDir, "x64")

  const metadataPath = path.join(releaseDir, RELEASE_METADATA_NAME)
  const rawMetadata = await readFile(metadataPath, "utf8")
  const readmeVersion = readReadmeVersion(await readFile(path.join(distDir, "README.txt"), "utf8"))
  if (!readmeVersion) {
    throw new Error(`Could not determine version from ${path.join(distDir, "README.txt")}`)
  }

  const exeStats = await streamSha256AndSize(path.join(distDir, JOCODE_WINDOWS_BINARY))
  const metadata = validateWindowsReleaseMetadata(rawMetadata, {
    version: readmeVersion,
    executableSha256: exeStats.sha256,
  })
  if (metadata.commitSha === "unknown") {
    throw new Error('Cannot emit update manifest from release-metadata.json with commitSha "unknown".')
  }

  const archiveUrl = input.archiveUrl
  const archiveInput = archiveUrl
    ? await (async () => {
        if (PORTABLE_ZIP_NAME !== JOCODE_PORTABLE_ZIP_NAME) {
          throw new Error("Portable ZIP filename constant mismatch between packager and updater policy.")
        }
        const zipPath = path.join(releaseDir, JOCODE_PORTABLE_ZIP_NAME)
        const zipStats = await streamSha256AndSize(zipPath)
        if (zipStats.size !== metadata.artifactSize || zipStats.sha256 !== metadata.sha256) {
          throw new Error(
            `Portable ZIP integrity mismatch against ${RELEASE_METADATA_NAME} (expected ${metadata.artifactSize} bytes / ${metadata.sha256}, got ${zipStats.size} bytes / ${zipStats.sha256}).`,
          )
        }
        return {
          url: archiveUrl,
          sha256: zipStats.sha256,
          size: zipStats.size,
        }
      })()
    : undefined

  const manifest = buildJoCodeUpdateManifest({
    channel: input.channel,
    target: metadata.target,
    version: metadata.version,
    commitSha: metadata.commitSha,
    executableUrl: input.executableUrl,
    executableSha256: exeStats.sha256,
    executableSize: exeStats.size,
    archive: archiveInput,
    allowLoopbackHttp: input.allowLoopbackHttp,
  })

  await writeFileAtomically(outputPath, JSON.stringify(manifest, null, 2) + "\n")
  return { outputPath, manifest }
}

function readArg(argv: readonly string[], prefix: string): string | undefined {
  return argv.find((arg) => arg.startsWith(prefix))?.slice(prefix.length).trim() || undefined
}

if (import.meta.main) {
  const argv = process.argv.slice(2)
  const channel = readArg(argv, "--channel=")
  const executableUrl = readArg(argv, "--executable-url=")
  const outputPath = readArg(argv, "--output=")
  if (!channel || !executableUrl || !outputPath) {
    throw new Error(
      "Usage: bun script/emit-update-manifest.ts --channel=<latest|beta|next|dev> --executable-url=<https://...> --output=<path-outside-dist-release.json> [--archive-url=<https://...>] [--dist-dir=<path>] [--release-dir=<path>]",
    )
  }
  const distArg = readArg(argv, "--dist-dir=")
  const releaseArg = readArg(argv, "--release-dir=")
  const archiveUrl = readArg(argv, "--archive-url=")
  try {
    const result = await emitUpdateManifestFromArtifacts({
      distDir: distArg ? path.resolve(cliDir, distArg) : undefined,
      releaseDir: releaseArg ? path.resolve(cliDir, releaseArg) : undefined,
      channel,
      executableUrl,
      archiveUrl,
      outputPath: path.resolve(outputPath),
    })
    console.log(
      JSON.stringify(
        {
          emitted: true,
          outputPath: result.outputPath,
          schemaVersion: result.manifest.schemaVersion,
          version: result.manifest.version,
          channel: result.manifest.channel,
          signing: result.manifest.artifacts["windows-x64"].signing,
        },
        null,
        2,
      ),
    )
  } catch (error) {
    if (error instanceof PolicyError) {
      console.error(`${error.title}: ${error.detail}`)
      process.exit(1)
    }
    throw error
  }
}
