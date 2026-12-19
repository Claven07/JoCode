import { createHash } from "node:crypto"
import { spawnSync } from "node:child_process"
import { copyFile, mkdir, mkdtemp, readdir, readFile, rm, stat } from "node:fs/promises"
import os from "node:os"
import path from "node:path"
import { crc32, deflateRawSync } from "node:zlib"
import { NativeArch } from "../../../script/native-arch"
import { VERSION as RIPGREP_VERSION } from "../../core/src/ripgrep/release"
import { verifyArtifact } from "./verify-artifact"

export type BuildTarget = {
  readonly os: string
  readonly arch: "arm64" | "x64"
  readonly abi?: "musl"
  readonly avx2?: false
}

export const WINDOWS_ARTIFACT_FILES = ["jocode.exe", "LICENSE", "THIRD_PARTY_NOTICES.txt", "README.txt"] as const
export const PORTABLE_ZIP_NAME = "JoCode-windows-x64-portable.zip"
export const CHECKSUM_MANIFEST_NAME = "SHA256SUMS"
export const ZIP_CHECKSUM_NAME = `${PORTABLE_ZIP_NAME}.sha256`
export const RELEASE_METADATA_NAME = "release-metadata.json"
export const WINDOWS_RELEASE_FILES = [
  PORTABLE_ZIP_NAME,
  ZIP_CHECKSUM_NAME,
  CHECKSUM_MANIFEST_NAME,
  RELEASE_METADATA_NAME,
] as const

const FORBIDDEN_ARTIFACT_ENTRIES = [
  "node_modules",
  ".git",
  ".cache",
  ".env",
  ".env.local",
  ".env.development",
  ".env.production",
  ".npmrc",
  "auth.json",
  "credentials.json",
]

const FORBIDDEN_EXTENSIONS = [".map", ".pdb", ".dbg", ".sym", ".tmp", ".temp", ".bak", ".sqlite", ".db", ".wal", ".shm", ".log"]

/** Maps a build target descriptor to its canonical target slug such as `windows-x64`. */
export function platformTarget(item: BuildTarget) {
  return [item.os === "win32" ? "windows" : item.os, item.arch, item.avx2 === false ? "baseline" : undefined, item.abi]
    .filter(Boolean)
    .join("-")
}

/** Returns the user-facing CLI executable base name for a build target. */
export function targetBinaryName(os: string) {
  return os === "win32" ? "jocode" : "opencode"
}

/** Returns the full executable filename including `.exe` on Windows targets. */
export function targetBinaryFile(os: string) {
  const base = targetBinaryName(os)
  return os === "win32" ? `${base}.exe` : base
}

/** Resolves explicit or catalog-backed package specifiers for cross-target `bun install` invocations. */
export function resolveCatalogSpec(
  name: string,
  version: string,
  catalog: Readonly<Record<string, string>> | undefined,
) {
  if (version !== "catalog:") return `${name}@${version}`
  const resolved = catalog?.[name]
  if (!resolved) throw new Error(`Missing catalog entry for ${name}`)
  return `${name}@${resolved}`
}

/** Renders the concise README shipped alongside standalone Windows builds. */
export function renderWindowsReadme(input: { readonly version: string; readonly channel: string }) {
  return [
    "JoCode Standalone Windows Distribution",
    "======================================",
    "",
    `Version: ${input.version}`,
    `Channel: ${input.channel}`,
    "",
    "This folder contains a self-contained Windows build of the JoCode CLI.",
    "No separate Bun runtime or source checkout is required.",
    "",
    "Quick Start (PowerShell or CMD)",
    "-------------------------------",
    "1. Optional: add this directory to your user PATH so `jocode` runs anywhere.",
    "2. Check version and CLI help:",
    "     .\\jocode.exe --version",
    "     .\\jocode.exe --help",
    "3. Launch the TUI in standalone mode for the current project:",
    "     cd C:\\path\\to\\your\\project",
    "     C:\\path\\to\\jocode\\jocode.exe --standalone",
    "4. Or pass a project directory explicitly:",
    "     .\\jocode.exe --standalone C:\\path\\to\\your\\project",
    "5. Start the local HTTP server and Web UI:",
    "     .\\jocode.exe serve --port 4096",
    "     # Or print a browser pairing link against a running server/service:",
    "     .\\jocode.exe pair",
    "",
    "Bundled Runtime Assets",
    "----------------------",
    "- Embedded inside `jocode.exe`: Bun runtime, production Web UI bundle,",
    "  compiled models.dev catalog snapshot, OpenTUI native renderer and tree-sitter",
    "  grammars, Photon image WASM worker, ripgrep 16.0.0 (`rg.exe`),",
    "  the bundled PTY helper (`opencode-pty.exe`, an upstream-compatible asset name),",
    "  `bun-pty` (`rust_pty.dll`), `@parcel/watcher`, and `@number0/iroh`.",
    "- On first use of search or persistent PTY tools, embedded helper binaries are",
    "  verified and extracted under the legacy-compatible",
    "  `%USERPROFILE%\\.cache\\opencode\\bin` directory.",
    "",
    "Data, Config & Environment Overrides",
    "------------------------------------",
    "- JoCode currently preserves OpenCode-compatible XDG storage locations for",
    "  existing installations and migration compatibility. By default these are",
    "  under `%USERPROFILE%`: `.config\\opencode`, `.local\\share\\opencode`,",
    "  `.local\\state\\opencode`, and `.cache\\opencode`.",
    "- Override locations via `XDG_CONFIG_HOME`, `XDG_DATA_HOME`,",
    "  `XDG_STATE_HOME`, and `XDG_CACHE_HOME`. The legacy-compatible",
    "  `OPENCODE_DB` variable can override the SQLite database location.",
    "- Useful flags/env vars:",
    "  - `--standalone` runs a private per-session server instead of sharing the",
    "    background service port.",
    "  - `OPENCODE_DISABLE_FILEWATCHER=1` disables native filesystem watching",
    "    (the variable name is retained for compatibility).",
    "  - `HTTPS_PROXY` / `HTTP_PROXY` / `NO_PROXY` configure proxy routing.",
    "",
    "Optional External Tools & Known Limitations",
    "-------------------------------------------",
    "- `git.exe` (Git for Windows) is optional for CLI startup and sessions, but",
    "  required for Git VCS detection, worktrees, diffs, and snapshots.",
    "- Interactive TUI requires an interactive console / ConPTY (such as Windows",
    "  Terminal); piped/non-TTY stdin should use subcommands (`run`, `serve`, etc.).",
    "- Binaries are unsigned (no Authenticode certificate) unless signed",
    "  separately and may trigger Microsoft Defender SmartScreen warnings.",
    "- Verify the published SHA-256 checksum before running a downloaded archive:",
    "    Get-FileHash .\\JoCode-windows-x64-portable.zip -Algorithm SHA256",
    "    Get-Content .\\SHA256SUMS",
    "- Checksum verification checks file integrity against the published hash",
    "  only; it does not prove publisher identity or replace code signing.",
    "- See `LICENSE` and `THIRD_PARTY_NOTICES.txt` for licensing and attributions.",
    "",
  ].join("\r\n")
}

async function readOptional(file: string) {
  const target = Bun.file(file)
  if (!(await target.exists())) return undefined
  return (await target.text()).trim()
}

/** Builds third-party license and attribution notices for the Windows standalone package. */
export async function renderThirdPartyNotices(repoRoot: string, arch: "x64" | "arm64" = "x64") {
  const rgPlatform = arch === "arm64" ? "aarch64-pc-windows-msvc" : "x86_64-pc-windows-msvc"
  const rgDir = path.join(
    repoRoot,
    "packages",
    "cli",
    ".cache",
    "ripgrep",
    `${RIPGREP_VERSION}-${rgPlatform}`,
    `ripgrep-${RIPGREP_VERSION}-${rgPlatform}`,
  )
  const rootLicense = (await readFile(path.join(repoRoot, "LICENSE"), "utf8")).trim()
  const sections: string[] = [
    "JoCode Standalone Windows Distribution — Third-Party Notices",
    "==============================================================",
    "",
    "JoCode builds on upstream OpenCode and bundles third-party open-source",
    "components. Applicable licenses and notices are reproduced or summarized below.",
    "",
    "--- JoCode / OpenCode (MIT) ---",
    rootLicense,
  ]

  const bundledTexts: ReadonlyArray<{ readonly title: string; readonly paths: readonly string[] }> = [
    {
      title: `ripgrep ${RIPGREP_VERSION} (Dual-licensed: MIT / The Unlicense)`,
      paths: [
        path.join(rgDir, "COPYING"),
        path.join(rgDir, "LICENSE-MIT"),
        path.join(rgDir, "UNLICENSE"),
      ],
    },
    {
      title: "@opentui/core (MIT)",
      paths: [path.join(repoRoot, "packages", "cli", "node_modules", "@opentui", "core", "LICENSE")],
    },
    {
      title: "web-tree-sitter (MIT)",
      paths: [path.join(repoRoot, "packages", "cli", "node_modules", "web-tree-sitter", "LICENSE")],
    },
    {
      title: "bun-pty (MIT)",
      paths: [path.join(repoRoot, "packages", "core", "node_modules", "bun-pty", "LICENSE")],
    },
    {
      title: "@parcel/watcher (MIT)",
      paths: [path.join(repoRoot, "packages", "core", "node_modules", "@parcel", "watcher", "LICENSE")],
    },
    {
      title: "@silvia-odwyer/photon-node (Apache-2.0)",
      paths: [path.join(repoRoot, "packages", "core", "node_modules", "@silvia-odwyer", "photon-node", "LICENSE.md")],
    },
    {
      title: "OpenMono Font Notice (SIL Open Font License 1.1, embedded in Web UI assets)",
      paths: [path.join(repoRoot, "packages", "app", "public", "assets", "OpenMono-OFL.txt")],
    },
    {
      title: "Nerd Fonts Notice (embedded in Web UI assets)",
      paths: [path.join(repoRoot, "packages", "app", "src", "settings", "about", "notices", "nerd-fonts-notice.txt")],
    },
    {
      title: "BetterOffice Notice (Apache-2.0, embedded in Web UI assets)",
      paths: [path.join(repoRoot, "packages", "app", "src", "settings", "about", "notices", "betteroffice-notice.txt")],
    },
  ]

  for (const item of bundledTexts) {
    const parts = (await Promise.all(item.paths.map((file) => readOptional(file)))).filter(
      (part): part is string => Boolean(part),
    )
    if (parts.length === 0) continue
    sections.push("", `--- ${item.title} ---`, ...parts)
  }

  sections.push(
    "",
    "--- Additional Embedded Runtime Components ---",
    "- Bun Runtime: Embedded single-executable runtime (MIT / bundled WebKit/JSC/BoringSSL/zlib/libuv notices per oven-sh/bun).",
    "- @opencode/pty: MIT License.",
    "- @number0/iroh (@number0/iroh-win32-*-msvc): Dual-licensed under MIT OR Apache-2.0.",
    "- Web UI runtime libraries (SolidJS / Effect / Shiki / DOMPurify / etc.): MIT, Apache-2.0, and MPL-2.0 where applicable.",
    "- Additional component notices are also accessible inside the Web UI Settings -> About -> Notices view.",
    "",
  )
  return sections.join("\r\n")
}

/** Assembles the clean, self-contained Windows distribution folder such as `dist/windows-x64/`. */
export async function stageWindowsArtifact(input: {
  readonly repoRoot: string
  readonly binaryPath: string
  readonly distDir: string
  readonly arch: "x64" | "arm64"
  readonly version: string
  readonly channel: string
}) {
  await rm(input.distDir, { recursive: true, force: true })
  await mkdir(input.distDir, { recursive: true })
  const destExe = path.join(input.distDir, "jocode.exe")
  await copyFile(input.binaryPath, destExe)
  await copyFile(path.join(input.repoRoot, "LICENSE"), path.join(input.distDir, "LICENSE"))
  await Bun.write(
    path.join(input.distDir, "THIRD_PARTY_NOTICES.txt"),
    await renderThirdPartyNotices(input.repoRoot, input.arch),
  )
  await Bun.write(
    path.join(input.distDir, "README.txt"),
    renderWindowsReadme({ version: input.version, channel: input.channel }),
  )
  await validateWindowsArtifactDir(input.distDir, input.arch)
  return input.distDir
}

/** Validates that a standalone Windows distribution folder matches the required clean layout. */
export async function validateWindowsArtifactDir(dir: string, expectedArch: "x64" | "arm64") {
  const entries = (await readdir(dir, { withFileTypes: true })).map((entry) => entry.name)
  const expected = [...WINDOWS_ARTIFACT_FILES].toSorted()
  const actual = [...entries].toSorted()
  if (JSON.stringify(actual) !== JSON.stringify(expected)) {
    throw new Error(
      `Unexpected files in standalone Windows artifact ${dir}: expected [${expected.join(", ")}], got [${actual.join(", ")}]`,
    )
  }

  for (const name of entries) {
    const full = path.join(dir, name)
    const info = await stat(full)
    if (!info.isFile() || info.size === 0) {
      throw new Error(`Invalid or empty Windows artifact entry: ${full}`)
    }
    if (
      FORBIDDEN_ARTIFACT_ENTRIES.includes(name.toLowerCase()) ||
      FORBIDDEN_EXTENSIONS.some((ext) => name.toLowerCase().endsWith(ext))
    ) {
      throw new Error(`Forbidden artifact file in ${dir}: ${name}`)
    }
  }

  await NativeArch.verify(path.join(dir, "jocode.exe"), expectedArch)
}

const DETERMINISTIC_DOS_TIME = 0
// 2026-01-01 in MS-DOS date format: ((2026 - 1980) << 9) | (1 << 5) | 1
const DETERMINISTIC_DOS_DATE = ((2026 - 1980) << 9) | (1 << 5) | 1

export type ZipEntryInput = {
  readonly name: string
  readonly bytes: Uint8Array
}

/**
 * Writes a byte-for-byte deterministic standard Deflate ZIP archive with sorted entries and fixed MS-DOS timestamps.
 */
export async function createDeterministicZip(input: {
  readonly entries: ReadonlyArray<ZipEntryInput>
  readonly destPath: string
}) {
  const sorted = [...input.entries].toSorted((left, right) =>
    left.name < right.name ? -1 : left.name > right.name ? 1 : 0,
  )
  const localChunks: Buffer[] = []
  const centralChunks: Buffer[] = []
  let offset = 0
  let totalUncompressedBytes = 0

  for (const entry of sorted) {
    const nameBytes = Buffer.from(entry.name, "utf8")
    const raw = Buffer.from(entry.bytes)
    const compressed = raw.length === 0 ? Buffer.alloc(0) : deflateRawSync(raw, { level: 6 })
    const useDeflate = compressed.length < raw.length
    const method = useDeflate ? 8 : 0
    const payload = useDeflate ? compressed : raw
    const digest = crc32(raw) >>> 0

    // Bit 11 (0x0800): UTF-8 filename encoding
    const flags = 0x0800

    const localHeader = Buffer.alloc(30 + nameBytes.length)
    localHeader.writeUInt32LE(0x04034b50, 0)
    localHeader.writeUInt16LE(20, 4)
    localHeader.writeUInt16LE(flags, 6)
    localHeader.writeUInt16LE(method, 8)
    localHeader.writeUInt16LE(DETERMINISTIC_DOS_TIME, 10)
    localHeader.writeUInt16LE(DETERMINISTIC_DOS_DATE, 12)
    localHeader.writeUInt32LE(digest, 14)
    localHeader.writeUInt32LE(payload.length, 18)
    localHeader.writeUInt32LE(raw.length, 22)
    localHeader.writeUInt16LE(nameBytes.length, 26)
    localHeader.writeUInt16LE(0, 28)
    nameBytes.copy(localHeader, 30)

    const centralHeader = Buffer.alloc(46 + nameBytes.length)
    centralHeader.writeUInt32LE(0x02014b50, 0)
    centralHeader.writeUInt16LE(20, 4)
    centralHeader.writeUInt16LE(20, 6)
    centralHeader.writeUInt16LE(flags, 8)
    centralHeader.writeUInt16LE(method, 10)
    centralHeader.writeUInt16LE(DETERMINISTIC_DOS_TIME, 12)
    centralHeader.writeUInt16LE(DETERMINISTIC_DOS_DATE, 14)
    centralHeader.writeUInt32LE(digest, 16)
    centralHeader.writeUInt32LE(payload.length, 20)
    centralHeader.writeUInt32LE(raw.length, 24)
    centralHeader.writeUInt16LE(nameBytes.length, 28)
    centralHeader.writeUInt16LE(0, 30)
    centralHeader.writeUInt16LE(0, 32)
    centralHeader.writeUInt16LE(0, 34)
    centralHeader.writeUInt16LE(0, 36)
    centralHeader.writeUInt32LE(0, 38)
    centralHeader.writeUInt32LE(offset, 42)
    nameBytes.copy(centralHeader, 46)

    localChunks.push(localHeader, payload)
    centralChunks.push(centralHeader)
    offset += localHeader.length + payload.length
    totalUncompressedBytes += raw.length
  }

  const centralDirectory = Buffer.concat(centralChunks)
  const eocd = Buffer.alloc(22)
  eocd.writeUInt32LE(0x06054b50, 0)
  eocd.writeUInt16LE(0, 4)
  eocd.writeUInt16LE(0, 6)
  eocd.writeUInt16LE(sorted.length, 8)
  eocd.writeUInt16LE(sorted.length, 10)
  eocd.writeUInt32LE(centralDirectory.length, 12)
  eocd.writeUInt32LE(offset, 16)
  eocd.writeUInt16LE(0, 20)

  const archiveBuffer = Buffer.concat([...localChunks, centralDirectory, eocd])
  await mkdir(path.dirname(input.destPath), { recursive: true })
  await Bun.write(input.destPath, archiveBuffer)

  return {
    totalUncompressedBytes,
    zipBytes: archiveBuffer.length,
    compressionRatio: totalUncompressedBytes === 0 ? 1 : archiveBuffer.length / totalUncompressedBytes,
    sha256: createHash("sha256").update(archiveBuffer).digest("hex"),
  }
}

export async function sha256File(filePath: string): Promise<string> {
  const bytes = await readFile(filePath)
  return createHash("sha256").update(bytes).digest("hex")
}

function extractArchiveWithWindowsTools(zipPath: string, extractDir: string) {
  const systemRoot = process.env.SystemRoot || "C:\\Windows"
  const bsdtar = path.join(systemRoot, "System32", "tar.exe")
  const list = spawnSync(bsdtar, ["-tf", zipPath], { encoding: "utf8" })
  if (list.status !== 0) {
    throw new Error(`Failed to list portable ZIP contents via tar.exe: ${list.stderr || list.stdout}`)
  }
  const listedEntries = list.stdout
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .toSorted()
  const expectedEntries = [...WINDOWS_ARTIFACT_FILES].toSorted()
  if (JSON.stringify(listedEntries) !== JSON.stringify(expectedEntries)) {
    throw new Error(
      `Portable ZIP entry mismatch: expected [${expectedEntries.join(", ")}], got [${listedEntries.join(", ")}]`,
    )
  }
  const extract = spawnSync(bsdtar, ["-xf", zipPath, "-C", extractDir], { encoding: "utf8" })
  if (extract.status !== 0) {
    throw new Error(`Failed to extract portable ZIP via tar.exe: ${extract.stderr || extract.stdout}`)
  }
}

export type ReleaseBuildContext = "local" | "github-actions"

export type WindowsReleaseMetadata = {
  readonly product: "JoCode"
  readonly version: string
  readonly target: "windows-x64"
  readonly architecture: "x64"
  readonly buildContext: ReleaseBuildContext
  readonly artifactFilename: typeof PORTABLE_ZIP_NAME
  readonly artifactSize: number
  readonly sha256: string
  readonly executableFilename: "jocode.exe"
  readonly executableSha256: string
  readonly workflowRunId: string
  readonly commitSha: string
}

const SEMVER_PATTERN = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/
const SHA256_PATTERN = /^[0-9a-f]{64}$/
const GIT_SHA_PATTERN = /^[0-9a-f]{40}$/
const EXPECTED_METADATA_KEYS = [
  "architecture",
  "artifactFilename",
  "artifactSize",
  "buildContext",
  "commitSha",
  "executableFilename",
  "executableSha256",
  "product",
  "sha256",
  "target",
  "version",
  "workflowRunId",
] as const

export function buildWindowsReleaseMetadata(input: {
  readonly version: string
  readonly artifactSize: number
  readonly sha256: string
  readonly executableSha256: string
  readonly buildContext?: ReleaseBuildContext
  readonly workflowRunId?: string
  readonly commitSha?: string
}): WindowsReleaseMetadata {
  const version = input.version.trim().replace(/^v/, "")
  if (!SEMVER_PATTERN.test(version)) {
    throw new Error(`Invalid JoCode release version for metadata: "${input.version}"`)
  }
  if (!Number.isSafeInteger(input.artifactSize) || input.artifactSize <= 0) {
    throw new Error(`Invalid release artifact size: ${input.artifactSize}`)
  }
  const sha256 = input.sha256.trim().toLowerCase()
  const executableSha256 = input.executableSha256.trim().toLowerCase()
  if (!SHA256_PATTERN.test(sha256) || !SHA256_PATTERN.test(executableSha256)) {
    throw new Error("Invalid SHA-256 checksum for release metadata")
  }
  const buildContext: ReleaseBuildContext = input.buildContext ?? "local"
  if (buildContext !== "local" && buildContext !== "github-actions") {
    throw new Error(`Invalid buildContext in release metadata: "${String(buildContext)}"`)
  }
  const workflowRunId = input.workflowRunId?.trim() || (buildContext === "local" ? "local" : "")
  const rawCommitSha = input.commitSha?.trim() || "unknown"
  const commitSha = rawCommitSha === "unknown" ? "unknown" : rawCommitSha.toLowerCase()

  if (buildContext === "local") {
    if (workflowRunId !== "local") {
      throw new Error(`Local release metadata must set workflowRunId to "local", got "${workflowRunId}"`)
    }
    if (commitSha !== "unknown" && !/^[0-9a-f]{7,40}$/.test(commitSha)) {
      throw new Error(`Invalid commitSha in local release metadata: "${commitSha}"`)
    }
  } else {
    if (!/^\d+$/.test(workflowRunId)) {
      throw new Error(`GitHub Actions release metadata requires numeric workflowRunId, got "${workflowRunId}"`)
    }
    if (!GIT_SHA_PATTERN.test(commitSha)) {
      throw new Error(`GitHub Actions release metadata requires 40-char commitSha, got "${commitSha}"`)
    }
  }

  return {
    product: "JoCode",
    version,
    target: "windows-x64",
    architecture: "x64",
    buildContext,
    artifactFilename: PORTABLE_ZIP_NAME,
    artifactSize: input.artifactSize,
    sha256,
    executableFilename: "jocode.exe",
    executableSha256,
    workflowRunId,
    commitSha,
  }
}

function isJsonRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}

function parseJsonRecord(rawJson: string): Record<string, unknown> {
  const parsed = (() => {
    try {
      return JSON.parse(rawJson)
    } catch (error) {
      throw new Error(`Invalid release-metadata.json JSON: ${error instanceof Error ? error.message : String(error)}`)
    }
  })()
  if (!isJsonRecord(parsed)) {
    throw new Error("release-metadata.json must be a JSON object")
  }
  return parsed
}

function requireStringField(record: Record<string, unknown>, key: string): string {
  const value = record[key]
  if (typeof value !== "string") {
    throw new Error(`release-metadata.json field "${key}" must be a string`)
  }
  return value
}

function requireNumberField(record: Record<string, unknown>, key: string): number {
  const value = record[key]
  if (typeof value !== "number") {
    throw new Error(`release-metadata.json field "${key}" must be a number`)
  }
  return value
}

export function validateWindowsReleaseMetadata(rawJson: string, expected?: {
  readonly version?: string
  readonly artifactSize?: number
  readonly sha256?: string
  readonly executableSha256?: string
  readonly buildContext?: ReleaseBuildContext
  readonly workflowRunId?: string
  readonly commitSha?: string
}): WindowsReleaseMetadata {
  const record = parseJsonRecord(rawJson)
  const actualKeys = Object.keys(record).toSorted()
  if (JSON.stringify(actualKeys) !== JSON.stringify([...EXPECTED_METADATA_KEYS])) {
    throw new Error(
      `Unexpected keys in release-metadata.json: expected [${EXPECTED_METADATA_KEYS.join(", ")}], got [${actualKeys.join(", ")}]`,
    )
  }
  if (record.product !== "JoCode") throw new Error(`Unexpected product in metadata: ${String(record.product)}`)
  if (record.target !== "windows-x64") throw new Error(`Unexpected target in metadata: ${String(record.target)}`)
  if (record.architecture !== "x64") throw new Error(`Unexpected architecture in metadata: ${String(record.architecture)}`)
  if (record.artifactFilename !== PORTABLE_ZIP_NAME) {
    throw new Error(`Unexpected artifactFilename in metadata: ${String(record.artifactFilename)}`)
  }
  if (record.executableFilename !== "jocode.exe") {
    throw new Error(`Unexpected executableFilename in metadata: ${String(record.executableFilename)}`)
  }
  const buildContextRaw = requireStringField(record, "buildContext")
  if (buildContextRaw !== "local" && buildContextRaw !== "github-actions") {
    throw new Error(`Unexpected buildContext in metadata: ${buildContextRaw}`)
  }
  const normalized = buildWindowsReleaseMetadata({
    version: requireStringField(record, "version"),
    artifactSize: requireNumberField(record, "artifactSize"),
    sha256: requireStringField(record, "sha256"),
    executableSha256: requireStringField(record, "executableSha256"),
    buildContext: buildContextRaw,
    workflowRunId: requireStringField(record, "workflowRunId"),
    commitSha: requireStringField(record, "commitSha"),
  })
  if (expected?.version && normalized.version !== expected.version) {
    throw new Error(`Metadata version mismatch: expected ${expected.version}, got ${normalized.version}`)
  }
  if (expected?.artifactSize !== undefined && normalized.artifactSize !== expected.artifactSize) {
    throw new Error(`Metadata artifactSize mismatch: expected ${expected.artifactSize}, got ${normalized.artifactSize}`)
  }
  if (expected?.sha256 && normalized.sha256 !== expected.sha256.toLowerCase()) {
    throw new Error(`Metadata SHA-256 mismatch: expected ${expected.sha256}, got ${normalized.sha256}`)
  }
  if (expected?.executableSha256 && normalized.executableSha256 !== expected.executableSha256.toLowerCase()) {
    throw new Error(
      `Metadata executableSha256 mismatch: expected ${expected.executableSha256}, got ${normalized.executableSha256}`,
    )
  }
  if (expected?.buildContext && normalized.buildContext !== expected.buildContext) {
    throw new Error(`Metadata buildContext mismatch: expected ${expected.buildContext}, got ${normalized.buildContext}`)
  }
  if (expected?.workflowRunId && normalized.workflowRunId !== expected.workflowRunId) {
    throw new Error(`Metadata workflowRunId mismatch: expected ${expected.workflowRunId}, got ${normalized.workflowRunId}`)
  }
  if (expected?.commitSha && normalized.commitSha !== expected.commitSha.trim().toLowerCase()) {
    throw new Error(`Metadata commitSha mismatch: expected ${expected.commitSha}, got ${normalized.commitSha}`)
  }
  return normalized
}

export function readGitCommitSha(cwd: string): string {
  const res = spawnSync("git", ["rev-parse", "HEAD"], { cwd, encoding: "utf8" })
  if (res.status === 0 && res.stdout.trim()) return res.stdout.trim().toLowerCase()
  return "unknown"
}

export function resolveReleaseProvenance(
  cwd: string,
  env: Readonly<Record<string, string | undefined>> = process.env,
): {
  readonly buildContext: ReleaseBuildContext
  readonly workflowRunId: string
  readonly commitSha: string
} {
  const isGithubActions = env.GITHUB_ACTIONS === "true"
  const checkedOutSha = readGitCommitSha(cwd)
  if (!isGithubActions) {
    return {
      buildContext: "local",
      workflowRunId: "local",
      commitSha: checkedOutSha,
    }
  }
  const runId = env.GITHUB_RUN_ID?.trim() ?? ""
  if (!/^\d+$/.test(runId)) {
    throw new Error(`GitHub Actions environment is missing numeric GITHUB_RUN_ID (got "${runId}")`)
  }
  const envSha = env.GITHUB_SHA?.trim().toLowerCase() ?? ""
  if (!GIT_SHA_PATTERN.test(envSha)) {
    throw new Error(`GitHub Actions environment is missing 40-char GITHUB_SHA (got "${envSha}")`)
  }
  if (checkedOutSha !== "unknown" && checkedOutSha !== envSha) {
    throw new Error(`Checked-out commit SHA (${checkedOutSha}) does not match GITHUB_SHA (${envSha})`)
  }
  return {
    buildContext: "github-actions",
    workflowRunId: runId,
    commitSha: envSha,
  }
}

async function verifyWindowsBinaryIdentity(exePath: string, expectedVersion?: string): Promise<string> {
  const probeRoot = await mkdtemp(path.join(os.tmpdir(), "jocode-bin-probe-"))
  try {
    const home = path.join(probeRoot, "isolated-home")
    const cwd = path.join(probeRoot, "external-cwd")
    await mkdir(home, { recursive: true })
    await mkdir(cwd, { recursive: true })
    const systemRoot = process.env.SystemRoot || "C:\\Windows"
    const execEnv = {
      PATH: [path.join(systemRoot, "System32"), systemRoot].join(path.delimiter),
      SystemRoot: systemRoot,
      COMSPEC: process.env.COMSPEC || path.join(systemRoot, "System32", "cmd.exe"),
      HOME: home,
      USERPROFILE: home,
      XDG_DATA_HOME: path.join(home, "data"),
      XDG_CONFIG_HOME: path.join(home, "config"),
      XDG_STATE_HOME: path.join(home, "state"),
      XDG_CACHE_HOME: path.join(home, "cache"),
      OPENCODE_DISABLE_AUTOUPDATE: "1",
      OPENCODE_DISABLE_MODELS_FETCH: "1",
    }
    const ver = spawnSync(exePath, ["--version"], { cwd, env: execEnv, encoding: "utf8" })
    if (ver.status !== 0) {
      throw new Error(`Executable --version failed (status=${ver.status}): ${ver.stderr.trim() || ver.stdout.trim()}`)
    }
    const match = ver.stdout.trim().match(/^jocode\s+v([^\s]+)$/)
    if (!match) {
      throw new Error(`Unexpected executable --version output: "${ver.stdout.trim()}"`)
    }
    const actualVersion = match[1].trim()
    if (expectedVersion && actualVersion !== expectedVersion.replace(/^v/, "")) {
      throw new Error(`Executable version "${actualVersion}" does not match expected "${expectedVersion}"`)
    }
    const help = spawnSync(exePath, ["--help"], { cwd, env: execEnv, encoding: "utf8" })
    if (help.status !== 0 || !help.stdout.includes("JoCode command line interface")) {
      throw new Error(`Executable --help branding check failed (status=${help.status})`)
    }
    return actualVersion
  } finally {
    await rm(probeRoot, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 }).catch(() => {})
  }
}

function readReadmeVersion(readmeContent: string): string | undefined {
  const match = readmeContent.match(/^Version:\s*([^\r\n]+)$/m)
  return match?.[1]?.trim()
}

function parseChecksumManifest(text: string): Map<string, string> {
  const digests = new Map<string, string>()
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim()
    if (!line || line.startsWith("#")) continue
    const match = line.match(/^([0-9a-fA-F]{64})\s+\*?(.+)$/)
    if (!match) throw new Error(`Malformed SHA256SUMS line: "${line}"`)
    digests.set(match[2].trim(), match[1].toLowerCase())
  }
  return digests
}

/**
 * Packages the staged standalone `windows-x64` directory into a deterministic portable ZIP + SHA-256 checksums
 * and non-sensitive release metadata, then verifies extraction and all artifact invariants.
 */
export async function packageWindowsPortable(input?: {
  readonly distDir?: string
  readonly releaseDir?: string
  readonly expectedArch?: "x64" | "arm64"
  readonly version?: string
  readonly env?: Readonly<Record<string, string | undefined>>
  readonly skipBinaryExec?: boolean
}) {
  const cliRoot = path.resolve(import.meta.dirname, "..")
  const distDir = path.resolve(input?.distDir ?? path.join(cliRoot, "dist", "windows-x64"))
  const releaseDir = path.resolve(input?.releaseDir ?? path.join(cliRoot, "dist", "release"))
  const expectedArch = input?.expectedArch ?? "x64"
  if (expectedArch !== "x64") {
    throw new Error(
      `Unsupported Windows packaging architecture "${expectedArch}": only "x64" ("windows-x64") has validated packaging and release metadata support.`,
    )
  }

  await validateWindowsArtifactDir(distDir, expectedArch)
  await verifyArtifact(distDir)

  const readmeText = await readFile(path.join(distDir, "README.txt"), "utf8")
  const readmeVersion = readReadmeVersion(readmeText)
  if (!readmeVersion) {
    throw new Error(`Could not determine JoCode version from ${path.join(distDir, "README.txt")}`)
  }
  const requestedVersion = input?.version?.trim().replace(/^v/, "") || undefined
  if (requestedVersion && readmeVersion !== requestedVersion) {
    throw new Error(`README.txt version "${readmeVersion}" does not match requested release version "${requestedVersion}"`)
  }
  const resolvedVersion = input?.skipBinaryExec
    ? readmeVersion
    : await verifyWindowsBinaryIdentity(path.join(distDir, "jocode.exe"), readmeVersion)

  const provenance = resolveReleaseProvenance(cliRoot, input?.env ?? process.env)

  const sourceDigests = new Map<string, string>()
  const entries: ZipEntryInput[] = []
  for (const name of [...WINDOWS_ARTIFACT_FILES].toSorted()) {
    const filePath = path.join(distDir, name)
    const bytes = new Uint8Array(await readFile(filePath))
    entries.push({ name, bytes })
    sourceDigests.set(name, createHash("sha256").update(bytes).digest("hex"))
  }

  const exeSha256 = sourceDigests.get("jocode.exe")
  if (!exeSha256) throw new Error("Missing jocode.exe digest")

  await mkdir(releaseDir, { recursive: true })
  const zipPath = path.join(releaseDir, PORTABLE_ZIP_NAME)
  const zipStats = await createDeterministicZip({ entries, destPath: zipPath })

  const sha256SumsPath = path.join(releaseDir, CHECKSUM_MANIFEST_NAME)
  const zipSha256Path = path.join(releaseDir, ZIP_CHECKSUM_NAME)
  const metadataPath = path.join(releaseDir, RELEASE_METADATA_NAME)

  const manifestLines = [`${zipStats.sha256}  ${PORTABLE_ZIP_NAME}`, `${exeSha256}  jocode.exe`, ""].join("\n")
  await Bun.write(sha256SumsPath, manifestLines)
  await Bun.write(zipSha256Path, `${zipStats.sha256}  ${PORTABLE_ZIP_NAME}\n`)

  const metadata = buildWindowsReleaseMetadata({
    version: resolvedVersion,
    artifactSize: zipStats.zipBytes,
    sha256: zipStats.sha256,
    executableSha256: exeSha256,
    buildContext: provenance.buildContext,
    workflowRunId: provenance.workflowRunId,
    commitSha: provenance.commitSha,
  })
  await Bun.write(metadataPath, JSON.stringify(metadata, null, 2) + "\n")

  await validateWindowsReleaseArtifacts({
    distDir,
    releaseDir,
    expectedVersion: metadata.version,
    expectedBuildContext: metadata.buildContext,
    expectedWorkflowRunId: metadata.workflowRunId,
    expectedCommitSha: metadata.commitSha,
    skipBinaryExec: input?.skipBinaryExec,
  })

  return {
    zipPath,
    sha256SumsPath,
    zipSha256Path,
    releaseMetadataPath: metadataPath,
    metadata,
    totalUncompressedBytes: zipStats.totalUncompressedBytes,
    zipBytes: zipStats.zipBytes,
    compressionRatio: zipStats.compressionRatio,
    zipSha256: zipStats.sha256,
    exeSha256,
  }
}

/** Runs complete release artifact integrity validation on both `dist/windows-x64` and `dist/release`. */
export async function validateWindowsReleaseArtifacts(input?: {
  readonly distDir?: string
  readonly releaseDir?: string
  readonly expectedVersion?: string
  readonly expectedBuildContext?: ReleaseBuildContext
  readonly expectedWorkflowRunId?: string
  readonly expectedCommitSha?: string
  readonly skipBinaryExec?: boolean
}) {
  const cliRoot = path.resolve(import.meta.dirname, "..")
  const distDir = path.resolve(input?.distDir ?? path.join(cliRoot, "dist", "windows-x64"))
  const releaseDir = path.resolve(input?.releaseDir ?? path.join(cliRoot, "dist", "release"))

  await validateWindowsArtifactDir(distDir, "x64")
  await verifyArtifact(distDir)

  const readmeText = await readFile(path.join(distDir, "README.txt"), "utf8")
  const licenseText = await readFile(path.join(distDir, "LICENSE"), "utf8")
  const noticesText = await readFile(path.join(distDir, "THIRD_PARTY_NOTICES.txt"), "utf8")

  if (!readmeText.includes("JoCode Standalone Windows Distribution")) {
    throw new Error("README.txt is missing JoCode Standalone Windows Distribution heading")
  }
  const readmeVersion = readReadmeVersion(readmeText)
  if (!readmeVersion) throw new Error("README.txt is missing Version field")
  if (input?.expectedVersion && readmeVersion !== input.expectedVersion.replace(/^v/, "")) {
    throw new Error(`README.txt version ${readmeVersion} does not match expected ${input.expectedVersion}`)
  }
  if (!licenseText.includes("Permission is hereby granted, free of charge")) {
    throw new Error("LICENSE file does not contain expected MIT license text")
  }
  if (!noticesText.includes("JoCode / OpenCode (MIT)") || !noticesText.includes("Bun Runtime")) {
    throw new Error("THIRD_PARTY_NOTICES.txt is missing required attribution notices")
  }

  const releaseEntries = (await readdir(releaseDir, { withFileTypes: true })).map((entry) => entry.name).toSorted()
  const expectedReleaseEntries = [...WINDOWS_RELEASE_FILES].toSorted()
  if (JSON.stringify(releaseEntries) !== JSON.stringify(expectedReleaseEntries)) {
    throw new Error(
      `Unexpected files in Windows release directory ${releaseDir}: expected [${expectedReleaseEntries.join(", ")}], got [${releaseEntries.join(", ")}]`,
    )
  }
  await verifyArtifact(releaseDir)

  const zipPath = path.join(releaseDir, PORTABLE_ZIP_NAME)
  const exePath = path.join(distDir, "jocode.exe")
  const actualZipStat = await stat(zipPath)
  const actualZipSha = await sha256File(zipPath)
  const actualExeSha = await sha256File(exePath)

  const sumsMap = parseChecksumManifest(await readFile(path.join(releaseDir, CHECKSUM_MANIFEST_NAME), "utf8"))
  if (sumsMap.get(PORTABLE_ZIP_NAME) !== actualZipSha) {
    throw new Error(`SHA256SUMS digest mismatch for ${PORTABLE_ZIP_NAME}`)
  }
  if (sumsMap.get("jocode.exe") !== actualExeSha) {
    throw new Error("SHA256SUMS digest mismatch for jocode.exe")
  }

  const singleZipMap = parseChecksumManifest(await readFile(path.join(releaseDir, ZIP_CHECKSUM_NAME), "utf8"))
  if (singleZipMap.get(PORTABLE_ZIP_NAME) !== actualZipSha) {
    throw new Error(`${ZIP_CHECKSUM_NAME} digest mismatch for ${PORTABLE_ZIP_NAME}`)
  }

  const metadata = validateWindowsReleaseMetadata(await readFile(path.join(releaseDir, RELEASE_METADATA_NAME), "utf8"), {
    version: readmeVersion,
    artifactSize: actualZipStat.size,
    sha256: actualZipSha,
    executableSha256: actualExeSha,
    buildContext: input?.expectedBuildContext,
    workflowRunId: input?.expectedWorkflowRunId,
    commitSha: input?.expectedCommitSha,
  })

  const verifyRoot = await mkdtemp(path.join(os.tmpdir(), "jocode-release-verify-"))
  try {
    extractArchiveWithWindowsTools(zipPath, verifyRoot)
    await validateWindowsArtifactDir(verifyRoot, "x64")
    await verifyArtifact(verifyRoot)

    for (const file of WINDOWS_ARTIFACT_FILES) {
      const srcHash = await sha256File(path.join(distDir, file))
      const extHash = await sha256File(path.join(verifyRoot, file))
      if (srcHash !== extHash) {
        throw new Error(`Extracted ${file} checksum mismatch against staged distribution`)
      }
    }

    if (!input?.skipBinaryExec) {
      await verifyWindowsBinaryIdentity(path.join(verifyRoot, "jocode.exe"), metadata.version)
    }
  } finally {
    await rm(verifyRoot, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 }).catch(() => {})
  }

  return { metadata, distDir, releaseDir }
}
