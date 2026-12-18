import { createHash, randomBytes, timingSafeEqual } from "node:crypto"
import { copyFile, mkdir, rename, rm, stat } from "node:fs/promises"
import path from "node:path"
import { Schema } from "effect"
import { parseReleaseVersion } from "./updater-action"

export const JOCODE_PRODUCT = "jocode"
export const JOCODE_REPOSITORY_URL = "https://github.com/Claven07/JoCode"
export const JOCODE_REPOSITORY_SLUG = "Claven07/JoCode"
export const JOCODE_WINDOWS_BINARY = "jocode.exe"

export const VALID_UPDATE_CHANNELS = ["latest", "beta", "next", "dev"] as const
export type ValidUpdateChannel = (typeof VALID_UPDATE_CHANNELS)[number]

export const SUPPORTED_WINDOWS_TARGETS = ["windows-x64", "windows-x64-baseline", "windows-arm64"] as const
export type WindowsTarget = (typeof SUPPORTED_WINDOWS_TARGETS)[number]

export class PolicyError extends Error {
  readonly title: string
  readonly detail: string
  readonly command?: string
  readonly retry: string

  constructor(
    input: {
      readonly title: string
      readonly detail: string
      readonly command?: string
      readonly retry: string
    },
    options?: ErrorOptions,
  ) {
    super(input.detail, options)
    this.name = "PolicyError"
    this.title = input.title
    this.detail = input.detail
    this.command = input.command
    this.retry = input.retry
  }
}

const blockedPackages = new Set(["opencode", "opencode-ai", "anomaly.opencode", "opencode-beta", "opencode-v2"])

const ArtifactEntry = Schema.Struct({
  url: Schema.String,
  sha256: Schema.String,
  size: Schema.optional(Schema.Number),
})

const ManifestPayload = Schema.Struct({
  product: Schema.String,
  repository: Schema.String,
  channel: Schema.String,
  version: Schema.String,
  artifacts: Schema.Record(Schema.String, ArtifactEntry),
})

const decodeManifestJson = Schema.decodeUnknownOption(Schema.fromJsonString(ManifestPayload))

export type JoCodeUpdateArtifact = {
  readonly target: WindowsTarget
  readonly url: string
  readonly sha256: string
  readonly size?: number
}

export type JoCodeUpdateManifest = {
  readonly product: typeof JOCODE_PRODUCT
  readonly repository: string
  readonly channel: ValidUpdateChannel
  readonly version: string
  readonly artifact: JoCodeUpdateArtifact
}

const peMachines: Readonly<Record<number, "x64" | "arm64" | "x86" | "arm">> = {
  0x8664: "x64",
  0xaa64: "arm64",
  0x014c: "x86",
  0x01c4: "arm",
}

function parseUrl(raw: string): URL | undefined {
  if (!URL.canParse(raw)) return
  return new URL(raw)
}

/** Rejects upstream OpenCode hosts and repositories so JoCode never fetches upstream releases. */
export function isBlockedUpstreamUrl(raw: string): boolean {
  const parsed = parseUrl(raw.trim())
  if (!parsed) return false
  const host = parsed.hostname.toLowerCase()
  if (host === "opencode.ai" || host.endsWith(".opencode.ai")) return true
  if (host === "opncd.ai" || host.endsWith(".opncd.ai")) return true
  if (host === "formulae.brew.sh") return true
  const full = raw.toLowerCase()
  return full.includes("anomalyco/opencode")
}

/** Rejects upstream OpenCode package names so JoCode never installs `@opencode/cli` or `Anomaly.OpenCode`. */
export function isBlockedUpstreamPackage(packageName: string): boolean {
  const normalized = packageName.trim().toLowerCase()
  if (!normalized) return false
  if (/^@opencode(?:-ai)?\/cli(?:-node)?$/.test(normalized)) return true
  if (normalized.startsWith("anomalyco/")) return true
  return blockedPackages.has(normalized)
}

/** Validates explicit JoCode release channels, rejecting `local` and unknown values cleanly. */
export function validateUpdateChannel(channel: string): ValidUpdateChannel {
  if (channel === "local") {
    throw new PolicyError({
      title: "Updates are unavailable on local development builds",
      detail: `Channel "local" runs from a development checkout rather than a published release channel.`,
      command: "git pull && bun install",
      retry: "Update from your local Git repository or run a packaged release build.",
    })
  }
  const matched = VALID_UPDATE_CHANNELS.find((item) => item === channel)
  if (!matched) {
    throw new PolicyError({
      title: "Invalid JoCode update channel",
      detail: `Update channel "${channel}" is not supported. Allowed channels: ${VALID_UPDATE_CHANNELS.join(", ")}.`,
      retry: "Use a build configured with a valid release channel.",
    })
  }
  return matched
}

/** Resolves and validates the expected Windows distribution target for this runtime. */
export function resolveWindowsTarget(input?: {
  readonly platform?: string
  readonly arch?: string
  readonly baseline?: boolean
}): WindowsTarget {
  const platform = input?.platform ?? process.platform
  const arch = input?.arch ?? process.arch
  if (platform !== "win32") {
    throw new PolicyError({
      title: "Unsupported platform for Windows updater",
      detail: `The Windows standalone updater cannot run on platform "${platform}".`,
      retry: "Update JoCode using the workflow for your operating system.",
    })
  }
  if (arch === "x64") return input?.baseline ? "windows-x64-baseline" : "windows-x64"
  if (arch === "arm64") return "windows-arm64"
  throw new PolicyError({
    title: "Unsupported Windows CPU architecture",
    detail: `Architecture "${arch}" is not a supported Windows standalone release target.`,
    retry: `Use a supported Windows target (${SUPPORTED_WINDOWS_TARGETS.join(", ")}).`,
  })
}

/** Validates that a candidate target matches the active Windows target exactly. */
export function validateWindowsTarget(target: string, expected: WindowsTarget): WindowsTarget {
  const matched = SUPPORTED_WINDOWS_TARGETS.find((item) => item === target)
  if (!matched) {
    throw new PolicyError({
      title: "Invalid update target architecture",
      detail: `Update target "${target}" is not a valid Windows target (${SUPPORTED_WINDOWS_TARGETS.join(", ")}).`,
      retry: "Select a Windows artifact matching your machine architecture.",
    })
  }
  if (matched !== expected) {
    throw new PolicyError({
      title: "Update architecture mismatch",
      detail: `Update target "${matched}" does not match this Windows host target "${expected}".`,
      retry: `Download a ${expected} release artifact instead.`,
    })
  }
  return matched
}

export function expectedPeArchForTarget(target: WindowsTarget): "x64" | "arm64" {
  return target === "windows-arm64" ? "arm64" : "x64"
}

function isLoopbackHost(hostname: string) {
  const host = hostname.toLowerCase()
  return host === "127.0.0.1" || host === "localhost" || host === "::1" || host === "[::1]"
}

/** Validates an explicit external JoCode release URL without ever inventing a default remote URL. */
export function validateUpdateUrl(
  rawUrl: string,
  options?: { readonly allowLoopbackHttp?: boolean; readonly label?: string },
): string {
  const label = options?.label ?? "Update source URL"
  const trimmed = rawUrl.trim()
  const parsed = parseUrl(trimmed)
  if (!parsed) {
    throw new PolicyError({
      title: "Invalid JoCode update URL",
      detail: `${label} is not a valid URL: ${rawUrl}`,
      retry: "Configure a valid HTTPS JoCode update manifest URL or update manually.",
    })
  }
  if (isBlockedUpstreamUrl(trimmed)) {
    throw new PolicyError({
      title: "Upstream OpenCode update source blocked",
      detail: `Refusing upstream OpenCode URL "${parsed.origin}${parsed.pathname}". JoCode never downloads or installs upstream OpenCode updates.`,
      retry: `Download verified JoCode releases from ${JOCODE_REPOSITORY_URL}.`,
    })
  }
  const loopbackHttp = options?.allowLoopbackHttp === true && parsed.protocol === "http:" && isLoopbackHost(parsed.hostname)
  if (parsed.protocol !== "https:" && !loopbackHttp) {
    throw new PolicyError({
      title: "Insecure JoCode update URL rejected",
      detail: `${label} must use HTTPS (received "${parsed.protocol}").`,
      retry: "Configure an HTTPS JoCode release URL.",
    })
  }
  return parsed.toString()
}

/**
 * Resolves an explicitly configured JoCode update manifest URL from environment or explicit config.
 * Returns `undefined` when unconfigured so JoCode never falls back to `opencode.ai`.
 */
export function resolveConfiguredManifestUrl(
  env: Readonly<Record<string, string | undefined>> = process.env,
  options?: { readonly configuredUrl?: string; readonly allowLoopbackHttp?: boolean },
): string | undefined {
  const candidate = (options?.configuredUrl ?? env.JOCODE_UPDATE_MANIFEST_URL)?.trim()
  if (!candidate) return
  return validateUpdateUrl(candidate, {
    allowLoopbackHttp: options?.allowLoopbackHttp,
    label: "JoCode update manifest URL",
  })
}

function normalizeRepo(value: string) {
  return value
    .trim()
    .replace(/^git\+/, "")
    .replace(/\.git$/i, "")
    .replace(/\/+$/, "")
    .toLowerCase()
}

function isJoCodeRepository(repository: string) {
  const norm = normalizeRepo(repository)
  return (
    norm === JOCODE_REPOSITORY_URL.toLowerCase() ||
    norm === `https://github.com/${JOCODE_REPOSITORY_SLUG.toLowerCase()}` ||
    norm === JOCODE_REPOSITORY_SLUG.toLowerCase()
  )
}

/** Parses and strictly validates a JoCode update manifest for product identity, channel, target, version, and SHA-256. */
export function parseJoCodeUpdateManifest(
  rawJson: string,
  expected: {
    readonly channel: ValidUpdateChannel
    readonly target: WindowsTarget
    readonly allowLoopbackHttp?: boolean
  },
): JoCodeUpdateManifest {
  const decoded = decodeManifestJson(rawJson)
  if (decoded._tag === "None") {
    throw new PolicyError({
      title: "Could not read JoCode update metadata",
      detail: "The update manifest did not match the expected JoCode JSON schema.",
      retry: "Check the configured JoCode update manifest or update manually.",
    })
  }
  const manifest = decoded.value
  if (manifest.product.trim().toLowerCase() !== JOCODE_PRODUCT) {
    throw new PolicyError({
      title: "Unexpected product in update manifest",
      detail: `Expected product "${JOCODE_PRODUCT}", but update metadata identified "${manifest.product}".`,
      retry: `Use official JoCode releases from ${JOCODE_REPOSITORY_URL}.`,
    })
  }
  if (!isJoCodeRepository(manifest.repository)) {
    throw new PolicyError({
      title: "Unexpected repository in update manifest",
      detail: `Expected JoCode repository "${JOCODE_REPOSITORY_SLUG}", but manifest specified "${manifest.repository}".`,
      retry: `Use official JoCode releases from ${JOCODE_REPOSITORY_URL}.`,
    })
  }
  const channel = validateUpdateChannel(manifest.channel.trim())
  if (channel !== expected.channel) {
    throw new PolicyError({
      title: "Update channel mismatch",
      detail: `Expected channel "${expected.channel}", but manifest returned "${channel}".`,
      retry: "Ensure the update feed matches this build's release channel.",
    })
  }
  const version = manifest.version.trim().replace(/^v/, "")
  if (!parseReleaseVersion(manifest.version)) {
    throw new PolicyError({
      title: "Invalid version in JoCode update manifest",
      detail: `Manifest version "${manifest.version}" is not a valid release version.`,
      retry: "Wait for a valid JoCode release or update manually.",
    })
  }
  const entry = manifest.artifacts[expected.target]
  if (!entry) {
    throw new PolicyError({
      title: "No compatible Windows artifact in release manifest",
      detail: `JoCode release ${version} does not contain an artifact for "${expected.target}".`,
      retry: `Download the ${expected.target} build manually from ${JOCODE_REPOSITORY_URL}.`,
    })
  }
  const sha256 = entry.sha256.trim().toLowerCase()
  if (!/^[0-9a-f]{64}$/.test(sha256)) {
    throw new PolicyError({
      title: "Missing artifact SHA-256 checksum",
      detail: `Artifact metadata for "${expected.target}" does not include a valid 64-character SHA-256 digest.`,
      retry: "Refusing unverified download. Use a release manifest with valid SHA-256 checksums.",
    })
  }
  if (entry.size !== undefined && (!Number.isInteger(entry.size) || entry.size <= 0)) {
    throw new PolicyError({
      title: "Invalid artifact byte size",
      detail: `Artifact size for "${expected.target}" must be a positive integer.`,
      retry: "Use a valid JoCode release manifest.",
    })
  }
  const artifactUrl = validateUpdateUrl(entry.url, {
    allowLoopbackHttp: expected.allowLoopbackHttp,
    label: "JoCode artifact URL",
  })
  return {
    product: JOCODE_PRODUCT,
    repository: manifest.repository.trim(),
    channel,
    version,
    artifact: {
      target: expected.target,
      url: artifactUrl,
      sha256,
      ...(entry.size !== undefined ? { size: entry.size } : {}),
    },
  }
}

export function computeSha256Hex(bytes: Uint8Array): string {
  return createHash("sha256").update(bytes).digest("hex")
}

/** Reads the COFF Machine type from a Windows PE executable header. */
export function inspectWindowsPeArch(bytes: Uint8Array): string | undefined {
  if (bytes.length < 0x46) return
  if (bytes[0] !== 0x4d || bytes[1] !== 0x5a) return
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const peOffset = view.getUint32(0x3c, true)
  if (peOffset < 0x40 || peOffset > 0x1000 || peOffset + 6 > bytes.length) return
  if (view.getUint32(peOffset, true) !== 0x4550) return
  const machine = view.getUint16(peOffset + 4, true)
  return peMachines[machine] ?? `machine-0x${machine.toString(16)}`
}

/** Verifies byte size, SHA-256 checksum, and Windows PE architecture before touching any installed binary. */
export function verifyWindowsArtifactBytes(
  bytes: Uint8Array,
  expected: { readonly sha256: string; readonly size?: number; readonly target: WindowsTarget },
): void {
  if (expected.size !== undefined && bytes.byteLength !== expected.size) {
    throw new PolicyError({
      title: "Artifact size check failed",
      detail: `Expected ${expected.size} bytes for ${expected.target}, received ${bytes.byteLength} bytes.`,
      retry: "Retry the download or obtain the verified executable manually.",
    })
  }
  const actualSha = computeSha256Hex(bytes)
  const expectedSha = expected.sha256.trim().toLowerCase()
  const actualBuf = Buffer.from(actualSha, "hex")
  const expectedBuf = Buffer.from(expectedSha, "hex")
  if (actualBuf.length !== expectedBuf.length || !timingSafeEqual(actualBuf, expectedBuf)) {
    throw new PolicyError({
      title: "Artifact integrity check failed",
      detail: `SHA-256 mismatch for ${expected.target}: expected ${expectedSha}, got ${actualSha}.`,
      retry: "Do not install unverified binaries. Re-download the release and verify its checksum.",
    })
  }
  const requiredArch = expectedPeArchForTarget(expected.target)
  const actualArch = inspectWindowsPeArch(bytes)
  if (!actualArch) {
    throw new PolicyError({
      title: "Invalid Windows executable format",
      detail: `Downloaded file for ${expected.target} is not a valid Windows PE executable.`,
      retry: "Download a valid Windows PE executable rather than an archive or HTML error page.",
    })
  }
  if (actualArch !== requiredArch) {
    throw new PolicyError({
      title: "Downloaded executable architecture mismatch",
      detail: `Expected ${requiredArch} Windows binary for ${expected.target}, but downloaded binary targets "${actualArch}".`,
      retry: `Download the ${expected.target} build instead.`,
    })
  }
}

export function quotePowerShellLiteral(value: string): string {
  return `'${value.replaceAll("'", "''")}'`
}

export function quoteCmdArg(value: string): string {
  return `"${value.replaceAll('"', '\\"')}"`
}

/** Formats explicit manual Windows replacement commands in both PowerShell and CMD, safely quoting spaces/non-ASCII. */
export function manualUpdateCommands(input: { readonly executablePath: string; readonly stagedPath?: string }) {
  const targetPs = quotePowerShellLiteral(input.executablePath)
  const targetCmd = quoteCmdArg(input.executablePath)
  if (input.stagedPath) {
    const stagedPs = quotePowerShellLiteral(input.stagedPath)
    const stagedCmd = quoteCmdArg(input.stagedPath)
    return {
      powershell: `jocode service stop; Move-Item -LiteralPath ${stagedPs} -Destination ${targetPs} -Force`,
      cmd: `jocode service stop && move /y ${stagedCmd} ${targetCmd}`,
    }
  }
  const backupPs = quotePowerShellLiteral(`${input.executablePath}.bak`)
  return {
    powershell: `Get-FileHash <downloaded.exe> -Algorithm SHA256; Move-Item -LiteralPath ${targetPs} -Destination ${backupPs} -Force; Move-Item -LiteralPath <downloaded.exe> -Destination ${targetPs} -Force`,
    cmd: `certutil -hashfile "<downloaded.exe>" SHA256 && move /y "<downloaded.exe>" ${targetCmd}`,
  }
}

type FsOps = {
  readonly copyFile: (src: string, dest: string) => Promise<void>
  readonly rename: (src: string, dest: string) => Promise<void>
  readonly rm: (target: string, options?: { readonly force?: boolean }) => Promise<void>
  readonly exists: (target: string) => Promise<boolean>
}

const defaultFsOps: FsOps = {
  copyFile,
  rename,
  rm: (target, options) => rm(target, options),
  exists: async (target) => {
    const ok = await stat(target).then(
      () => true,
      () => false,
    )
    return ok
  },
}

const RETRYABLE_LOCK_CODES = new Set(["EBUSY", "EPERM"])

function errorCode(cause: unknown): string | undefined {
  if (typeof cause === "object" && cause !== null && "code" in cause && typeof cause.code === "string") {
    return cause.code
  }
  return undefined
}

async function renameWithRetry(ops: FsOps, src: string, dest: string, delays: ReadonlyArray<number>) {
  for (let index = 0; ; index++) {
    try {
      await ops.rename(src, dest)
      return
    } catch (error) {
      const code = errorCode(error)
      if (!code || !RETRYABLE_LOCK_CODES.has(code) || index >= delays.length) throw error
      await Bun.sleep(delays[index])
    }
  }
}

/**
 * Replaces an existing unlocked Windows executable using same-directory staging and atomic NTFS backup/rollback.
 * Never deletes the existing binary before the new file is staged in the target directory.
 */
export async function replaceWindowsExecutableSafely(input: {
  readonly targetPath: string
  readonly stagedPath: string
  readonly retryDelaysMs?: ReadonlyArray<number>
  readonly fsOps?: FsOps
}): Promise<void> {
  const ops = input.fsOps ?? defaultFsOps
  const delays = input.retryDelaysMs ?? [50, 150, 300]
  const dir = path.dirname(input.targetPath)
  const base = path.basename(input.targetPath)
  const nonce = `${process.pid}-${randomBytes(4).toString("hex")}`
  const siblingStage = path.join(dir, `.${base}.${nonce}.stage.tmp`)
  const backupPath = path.join(dir, `.${base}.${nonce}.bak`)

  await mkdir(dir, { recursive: true })
  try {
    await ops.copyFile(input.stagedPath, siblingStage)
  } catch (error) {
    await ops.rm(siblingStage, { force: true }).catch(() => {})
    throw new PolicyError(
      {
        title: "Cannot stage update in target directory",
        detail: `Failed to write staged binary near ${input.targetPath}: ${error instanceof Error ? error.message : String(error)}`,
        retry: "Ensure you have write permissions to the installation directory (or run from an elevated shell) and retry.",
      },
      { cause: error },
    )
  }

  const hadExisting = await ops.exists(input.targetPath)
  let movedToBackup = false
  try {
    if (hadExisting) {
      await renameWithRetry(ops, input.targetPath, backupPath, delays)
      movedToBackup = true
    }
    await renameWithRetry(ops, siblingStage, input.targetPath, delays)
    if (movedToBackup) {
      await ops.rm(backupPath, { force: true }).catch(() => {})
    }
  } catch (error) {
    if (movedToBackup) {
      await renameWithRetry(ops, backupPath, input.targetPath, delays).catch(() => {})
    }
    await ops.rm(siblingStage, { force: true }).catch(() => {})
    throw new PolicyError(
      {
        title: "Windows executable replacement failed",
        detail: `Could not replace ${input.targetPath} cleanly (the original executable was preserved): ${error instanceof Error ? error.message : String(error)}`,
        retry: "Close running JoCode sessions or background services (`jocode service stop`) and verify write permissions before replacing manually.",
      },
      { cause: error },
    )
  }
}
