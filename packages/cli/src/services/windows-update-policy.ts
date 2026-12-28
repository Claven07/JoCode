import { createHash, randomBytes, timingSafeEqual } from "node:crypto"
import { copyFile, mkdir, rename, rm, stat } from "node:fs/promises"
import path from "node:path"
import { Schema } from "effect"
import { parseReleaseVersion } from "./updater-action"

export const JOCODE_PRODUCT = "jocode"
export const JOCODE_REPOSITORY_URL = "https://github.com/Claven07/JoCode"
export const JOCODE_REPOSITORY_SLUG = "Claven07/JoCode"
export const JOCODE_WINDOWS_BINARY = "jocode.exe"
export const JOCODE_PORTABLE_ZIP_NAME = "JoCode-windows-x64-portable.zip"
export const UPDATE_MANIFEST_SCHEMA_VERSION = 1
// Current Windows x64 standalone binary is ~257 MiB; 1 GiB leaves ~4x headroom while bounding memory/disk exposure.
export const MAX_WINDOWS_EXECUTABLE_BYTES = 1_073_741_824

export const VALID_UPDATE_CHANNELS = ["latest", "beta", "next", "dev"] as const
export type ValidUpdateChannel = (typeof VALID_UPDATE_CHANNELS)[number]

// Only windows-x64 currently has validated packaging, install.ps1, and CI verification.
export const SUPPORTED_WINDOWS_TARGETS = ["windows-x64"] as const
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

const MANIFEST_TOP_LEVEL_KEYS = new Set([
  "schemaVersion",
  "product",
  "repository",
  "channel",
  "version",
  "commitSha",
  "artifacts",
])

const ARTIFACT_ENTRY_KEYS = new Set(["kind", "filename", "url", "sha256", "size", "arch", "archive", "signing"])
const ARCHIVE_ENTRY_KEYS = new Set(["filename", "url", "sha256", "size"])
const SIGNING_ENTRY_KEYS = new Set(["status"])
const SHA256_HEX_PATTERN = /^[0-9a-f]{64}$/
const GIT_COMMIT_SHA_PATTERN = /^[0-9a-f]{40}$/

const decodeJsonRecord = Schema.decodeUnknownOption(Schema.fromJsonString(Schema.Unknown))

export type JoCodeUpdateArchive = {
  readonly filename: typeof JOCODE_PORTABLE_ZIP_NAME
  readonly url: string
  readonly sha256: string
  readonly size: number
}

export type JoCodeUpdateSigning = {
  readonly status: "unsigned"
}

export type JoCodeUpdateArtifact = {
  readonly target: WindowsTarget
  readonly kind: "pe-executable"
  readonly filename: typeof JOCODE_WINDOWS_BINARY
  readonly url: string
  readonly sha256: string
  readonly size: number
  readonly arch: "x64"
  readonly signing: JoCodeUpdateSigning
  readonly archive?: JoCodeUpdateArchive
}

export type JoCodeUpdateManifest = {
  readonly schemaVersion: typeof UPDATE_MANIFEST_SCHEMA_VERSION
  readonly product: typeof JOCODE_PRODUCT
  readonly repository: string
  readonly channel: ValidUpdateChannel
  readonly version: string
  readonly commitSha?: string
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

function normalizeHostname(hostname: string): string {
  const lowered = hostname.trim().toLowerCase()
  const unbracketed = lowered.startsWith("[") && lowered.endsWith("]") ? lowered.slice(1, -1) : lowered
  return unbracketed.replace(/\.+$/, "")
}

function decodePathname(pathname: string): string {
  try {
    return decodeURIComponent(pathname).toLowerCase()
  } catch {
    return pathname.toLowerCase()
  }
}

function parseIpv4Octets(host: string): readonly [number, number, number, number] | undefined {
  const parts = host.split(".")
  if (parts.length !== 4) return
  const octets: number[] = []
  for (const part of parts) {
    if (!/^(?:0|[1-9]\d{0,2})$/.test(part)) return
    const value = Number(part)
    if (value < 0 || value > 255) return
    octets.push(value)
  }
  return [octets[0], octets[1], octets[2], octets[3]]
}

function parseIpv6Bytes(host: string): Uint8Array | undefined {
  if (!host.includes(":") || host.includes("%")) return
  const halves = host.split("::")
  if (halves.length > 2) return
  const expandSide = (side: string): number[] | undefined => {
    if (side === "") return []
    const tokens = side.split(":")
    const groups: number[] = []
    for (let index = 0; index < tokens.length; index++) {
      const token = tokens[index]
      if (token.includes(".")) {
        if (index !== tokens.length - 1) return
        const ipv4 = parseIpv4Octets(token)
        if (!ipv4) return
        groups.push((ipv4[0] << 8) | ipv4[1], (ipv4[2] << 8) | ipv4[3])
        continue
      }
      if (!/^[0-9a-f]{1,4}$/.test(token)) return
      groups.push(parseInt(token, 16))
    }
    return groups
  }
  const left = expandSide(halves[0])
  if (!left) return
  const right = halves.length === 2 ? expandSide(halves[1]) : []
  if (!right) return
  const missing = 8 - (left.length + right.length)
  if ((halves.length === 2 && missing < 0) || (halves.length === 1 && missing !== 0)) return
  const groups = halves.length === 2 ? [...left, ...new Array<number>(missing).fill(0), ...right] : left
  if (groups.length !== 8) return
  const bytes = new Uint8Array(16)
  groups.forEach((group, index) => {
    bytes[index * 2] = (group >> 8) & 0xff
    bytes[index * 2 + 1] = group & 0xff
  })
  return bytes
}

function isLoopbackIpv4(octets: readonly [number, number, number, number]): boolean {
  return octets[0] === 127
}

function isUnsafeIpv4(octets: readonly [number, number, number, number], allowLoopback: boolean): boolean {
  const [a, b, c] = octets
  if (a === 0) return true // Unspecified / "this network" (0.0.0.0/8)
  if (a === 127) return !allowLoopback // Loopback (127.0.0.0/8)
  if (a === 10) return true // RFC1918 private (10.0.0.0/8)
  if (a === 100 && b >= 64 && b <= 127) return true // CGNAT (100.64.0.0/10)
  if (a === 169 && b === 254) return true // Link-local & cloud metadata (169.254.0.0/16)
  if (a === 172 && b >= 16 && b <= 31) return true // RFC1918 private (172.16.0.0/12)
  if (a === 192 && b === 0 && c === 0) return true // IETF protocol assignments (192.0.0.0/24)
  if (a === 192 && b === 168) return true // RFC1918 private (192.168.0.0/16)
  if (a === 198 && (b === 18 || b === 19)) return true // Benchmarking (198.18.0.0/15)
  if (a >= 224) return true // Multicast (224.0.0.0/4) & reserved/broadcast (240.0.0.0/4)
  return false
}

function isIpv4MappedIpv6(bytes: Uint8Array): readonly [number, number, number, number] | undefined {
  for (let index = 0; index < 10; index++) {
    if (bytes[index] !== 0) return
  }
  if (bytes[10] !== 0xff || bytes[11] !== 0xff) return
  return [bytes[12], bytes[13], bytes[14], bytes[15]]
}

function isLoopbackIpv6(bytes: Uint8Array): boolean {
  const mapped = isIpv4MappedIpv6(bytes)
  if (mapped) return isLoopbackIpv4(mapped)
  for (let index = 0; index < 15; index++) {
    if (bytes[index] !== 0) return false
  }
  return bytes[15] === 1
}

function isUnsafeIpv6(bytes: Uint8Array, allowLoopback: boolean): boolean {
  const mapped = isIpv4MappedIpv6(bytes)
  if (mapped) return isUnsafeIpv4(mapped, allowLoopback)
  const isUnspecified = bytes.every((byte) => byte === 0)
  if (isUnspecified) return true
  if (isLoopbackIpv6(bytes)) return !allowLoopback
  if ((bytes[0] & 0xfe) === 0xfc) return true // ULA (fc00::/7, includes fd00:ec2::254 AWS IMDSv6)
  if (bytes[0] === 0xfe && (bytes[1] & 0xc0) === 0x80) return true // Link-local (fe80::/10)
  if (bytes[0] === 0xff) return true // Multicast (ff00::/8)
  // NAT64 well-known prefix (64:ff9b::/96) embeds an IPv4 address in the last 4 bytes.
  if (
    bytes[0] === 0x00 &&
    bytes[1] === 0x64 &&
    bytes[2] === 0xff &&
    bytes[3] === 0x9b &&
    bytes[4] === 0 &&
    bytes[5] === 0 &&
    bytes[6] === 0 &&
    bytes[7] === 0 &&
    bytes[8] === 0 &&
    bytes[9] === 0 &&
    bytes[10] === 0 &&
    bytes[11] === 0
  ) {
    return isUnsafeIpv4([bytes[12], bytes[13], bytes[14], bytes[15]], allowLoopback)
  }
  // 6to4 (2002::/16) embeds an IPv4 address in bytes 2..5.
  if (bytes[0] === 0x20 && bytes[1] === 0x02) {
    return isUnsafeIpv4([bytes[2], bytes[3], bytes[4], bytes[5]], allowLoopback)
  }
  return false
}

function isLoopbackHost(hostname: string): boolean {
  const host = normalizeHostname(hostname)
  if (host === "localhost" || host.endsWith(".localhost")) return true
  const ipv4 = parseIpv4Octets(host)
  if (ipv4) return isLoopbackIpv4(ipv4)
  const ipv6 = parseIpv6Bytes(host)
  if (ipv6) return isLoopbackIpv6(ipv6)
  return false
}

function isUnsafeHost(hostname: string, allowLoopback: boolean): boolean {
  const host = normalizeHostname(hostname)
  if (host === "localhost" || host.endsWith(".localhost")) return !allowLoopback
  if (host === "metadata.google.internal" || host.endsWith(".metadata.google.internal")) return true
  const ipv4 = parseIpv4Octets(host)
  if (ipv4) return isUnsafeIpv4(ipv4, allowLoopback)
  const ipv6 = parseIpv6Bytes(host)
  if (ipv6) return isUnsafeIpv6(ipv6, allowLoopback)
  return false
}

/** Rejects upstream OpenCode hosts and repositories so JoCode never fetches upstream releases. */
export function isBlockedUpstreamUrl(raw: string): boolean {
  const parsed = parseUrl(raw.trim())
  if (!parsed) return false
  const host = normalizeHostname(parsed.hostname)
  if (host === "opencode.ai" || host.endsWith(".opencode.ai")) return true
  if (host === "opncd.ai" || host.endsWith(".opncd.ai")) return true
  if (host === "formulae.brew.sh" || host.endsWith(".formulae.brew.sh")) return true
  const full = raw.toLowerCase()
  const decodedPath = decodePathname(parsed.pathname)
  return full.includes("anomalyco/opencode") || decodedPath.includes("anomalyco/opencode")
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
  if (arch === "x64") {
    if (input?.baseline) {
      throw new PolicyError({
        title: "Unsupported Windows target",
        detail: 'Target "windows-x64-baseline" does not have a validated JoCode Windows package yet.',
        retry: `Use a validated Windows target (${SUPPORTED_WINDOWS_TARGETS.join(", ")}).`,
      })
    }
    return "windows-x64"
  }
  if (arch === "arm64") {
    throw new PolicyError({
      title: "Unsupported Windows CPU architecture",
      detail: 'Architecture "arm64" ("windows-arm64") does not have a validated JoCode Windows package yet.',
      retry: `Use a validated Windows target (${SUPPORTED_WINDOWS_TARGETS.join(", ")}).`,
    })
  }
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

export function expectedPeArchForTarget(target: WindowsTarget): "x64" {
  void target
  return "x64"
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
  if (parsed.username !== "" || parsed.password !== "") {
    throw new PolicyError({
      title: "URL credentials rejected",
      detail: `${label} must not contain embedded username or password credentials.`,
      retry: "Remove credentials from the URL and use a public HTTPS JoCode release URL.",
    })
  }
  if (isBlockedUpstreamUrl(trimmed)) {
    throw new PolicyError({
      title: "Upstream OpenCode update source blocked",
      detail: `Refusing upstream OpenCode URL "${parsed.origin}${parsed.pathname}". JoCode never downloads or installs upstream OpenCode updates.`,
      retry: `Download verified JoCode releases from ${JOCODE_REPOSITORY_URL}.`,
    })
  }
  const allowLoopback = options?.allowLoopbackHttp === true
  const loopbackHttp = allowLoopback && parsed.protocol === "http:" && isLoopbackHost(parsed.hostname)
  if (parsed.protocol !== "https:" && !loopbackHttp) {
    throw new PolicyError({
      title: "Insecure JoCode update URL rejected",
      detail: `${label} must use HTTPS (received "${parsed.protocol}").`,
      retry: "Configure an HTTPS JoCode release URL.",
    })
  }
  if (isUnsafeHost(parsed.hostname, allowLoopback)) {
    throw new PolicyError({
      title: "Unsafe update host rejected",
      detail: `${label} targets a disallowed loopback, private, link-local, or unspecified host ("${parsed.hostname}").`,
      retry: "Use a public HTTPS JoCode release URL.",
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

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}

function rejectUnknownKeys(record: Record<string, unknown>, allowed: ReadonlySet<string>, label: string) {
  const unknown = Object.keys(record).filter((key) => !allowed.has(key))
  if (unknown.length === 0) return
  throw new PolicyError({
    title: "Could not read JoCode update metadata",
    detail: `${label} contains unexpected field(s): ${unknown.toSorted().join(", ")}.`,
    retry: "Use a valid JoCode v1 update manifest.",
  })
}

function requireString(record: Record<string, unknown>, key: string, label: string): string {
  const value = record[key]
  if (typeof value === "string") return value
  throw new PolicyError({
    title: "Could not read JoCode update metadata",
    detail: `${label} field "${key}" must be a string.`,
    retry: "Use a valid JoCode v1 update manifest.",
  })
}

function requireArtifactSize(value: unknown, label: string): number {
  if (typeof value !== "number" || !Number.isSafeInteger(value) || value <= 0) {
    throw new PolicyError({
      title: "Invalid artifact byte size",
      detail: `${label} must be a positive safe integer.`,
      retry: "Use a valid JoCode v1 update manifest.",
    })
  }
  if (value > MAX_WINDOWS_EXECUTABLE_BYTES) {
    throw new PolicyError({
      title: "Artifact byte size exceeds maximum limit",
      detail: `${label} (${value} bytes) exceeds the ${MAX_WINDOWS_EXECUTABLE_BYTES}-byte download ceiling.`,
      retry: "Refusing oversized download. Verify the release manifest or download manually.",
    })
  }
  return value
}

function requireSha256(record: Record<string, unknown>, label: string): string {
  const raw = requireString(record, "sha256", label)
  if (SHA256_HEX_PATTERN.test(raw)) return raw
  throw new PolicyError({
    title: "Missing artifact SHA-256 checksum",
    detail: `${label} does not include a valid 64-character lowercase SHA-256 digest.`,
    retry: "Refusing unverified download. Use a release manifest with valid SHA-256 checksums.",
  })
}

function validateSafeFilename(filename: string, expected: string, label: string) {
  if (filename === expected && !filename.includes("/") && !filename.includes("\\") && !filename.includes("..")) {
    return
  }
  throw new PolicyError({
    title: "Invalid artifact filename in update manifest",
    detail: `${label} must be exactly "${expected}".`,
    retry: "Use a valid JoCode v1 update manifest.",
  })
}

function parseArchiveEntry(
  raw: unknown,
  allowLoopbackHttp: boolean | undefined,
): JoCodeUpdateArchive {
  if (!isPlainObject(raw)) {
    throw new PolicyError({
      title: "Could not read JoCode update metadata",
      detail: "Artifact archive metadata must be an object.",
      retry: "Use a valid JoCode v1 update manifest.",
    })
  }
  rejectUnknownKeys(raw, ARCHIVE_ENTRY_KEYS, "Archive metadata")
  const filename = requireString(raw, "filename", "Archive metadata")
  validateSafeFilename(filename, JOCODE_PORTABLE_ZIP_NAME, "Archive filename")
  const url = validateUpdateUrl(requireString(raw, "url", "Archive metadata"), {
    allowLoopbackHttp,
    label: "JoCode archive URL",
  })
  return {
    filename: JOCODE_PORTABLE_ZIP_NAME,
    url,
    sha256: requireSha256(raw, "Archive metadata"),
    size: requireArtifactSize(raw.size, "Archive size"),
  }
}

function parseSigningEntry(raw: unknown): JoCodeUpdateSigning {
  if (!isPlainObject(raw)) {
    throw new PolicyError({
      title: "Could not read JoCode update metadata",
      detail: "Artifact signing metadata must be an object.",
      retry: "Use a valid JoCode v1 update manifest.",
    })
  }
  rejectUnknownKeys(raw, SIGNING_ENTRY_KEYS, "Signing metadata")
  const status = requireString(raw, "status", "Signing metadata")
  if (status === "unsigned") return { status: "unsigned" }
  throw new PolicyError({
    title: "Unsupported artifact signing status",
    detail: `Signing status "${status}" is not supported yet; only "unsigned" is accepted until signing verification exists.`,
    retry: "Use a valid JoCode v1 update manifest.",
  })
}

/** Parses and strictly validates a canonical JoCode v1 update manifest (distinct from `release-metadata.json`). */
export function parseJoCodeUpdateManifest(
  rawJson: string,
  expected: {
    readonly channel: ValidUpdateChannel
    readonly target: WindowsTarget
    readonly allowLoopbackHttp?: boolean
  },
): JoCodeUpdateManifest {
  const expectedTarget = validateWindowsTarget(expected.target, expected.target)
  const decoded = decodeJsonRecord(rawJson)
  if (decoded._tag === "None" || !isPlainObject(decoded.value)) {
    throw new PolicyError({
      title: "Could not read JoCode update metadata",
      detail: "The update manifest did not match the expected JoCode JSON object schema.",
      retry: "Check the configured JoCode update manifest or update manually.",
    })
  }
  const manifest = decoded.value
  rejectUnknownKeys(manifest, MANIFEST_TOP_LEVEL_KEYS, "Update manifest")
  if (manifest.schemaVersion !== UPDATE_MANIFEST_SCHEMA_VERSION) {
    throw new PolicyError({
      title: "Unsupported update manifest schema version",
      detail: `Expected schemaVersion ${UPDATE_MANIFEST_SCHEMA_VERSION}, received ${String(manifest.schemaVersion)}.`,
      retry: "Use a valid JoCode v1 update manifest.",
    })
  }
  const product = requireString(manifest, "product", "Update manifest")
  if (product !== JOCODE_PRODUCT) {
    throw new PolicyError({
      title: "Unexpected product in update manifest",
      detail: `Expected product "${JOCODE_PRODUCT}", but update metadata identified "${product}".`,
      retry: `Use official JoCode releases from ${JOCODE_REPOSITORY_URL}.`,
    })
  }
  const repository = requireString(manifest, "repository", "Update manifest")
  if (!isJoCodeRepository(repository)) {
    throw new PolicyError({
      title: "Unexpected repository in update manifest",
      detail: `Expected JoCode repository "${JOCODE_REPOSITORY_SLUG}", but manifest specified "${repository}".`,
      retry: `Use official JoCode releases from ${JOCODE_REPOSITORY_URL}.`,
    })
  }
  const channel = validateUpdateChannel(requireString(manifest, "channel", "Update manifest").trim())
  if (channel !== expected.channel) {
    throw new PolicyError({
      title: "Update channel mismatch",
      detail: `Expected channel "${expected.channel}", but manifest returned "${channel}".`,
      retry: "Ensure the update feed matches this build's release channel.",
    })
  }
  const rawVersion = requireString(manifest, "version", "Update manifest")
  if (rawVersion !== rawVersion.trim() || rawVersion.startsWith("v") || !parseReleaseVersion(rawVersion)) {
    throw new PolicyError({
      title: "Invalid version in JoCode update manifest",
      detail: `Manifest version "${rawVersion}" must be a canonical SemVer string without whitespace or a "v" prefix.`,
      retry: "Wait for a valid JoCode release or update manually.",
    })
  }
  const version = rawVersion
  const commitSha =
    manifest.commitSha === undefined ? undefined : requireString(manifest, "commitSha", "Update manifest")
  if (commitSha !== undefined && !GIT_COMMIT_SHA_PATTERN.test(commitSha)) {
    throw new PolicyError({
      title: "Invalid commit SHA in update manifest",
      detail: `Manifest commitSha "${commitSha}" must be a 40-character lowercase hex digest.`,
      retry: "Use a valid JoCode v1 update manifest.",
    })
  }
  if (!isPlainObject(manifest.artifacts)) {
    throw new PolicyError({
      title: "Could not read JoCode update metadata",
      detail: "Update manifest field \"artifacts\" must be an object.",
      retry: "Use a valid JoCode v1 update manifest.",
    })
  }
  const unsupportedTargets = Object.keys(manifest.artifacts).filter(
    (key) => !SUPPORTED_WINDOWS_TARGETS.some((supported) => supported === key),
  )
  if (unsupportedTargets.length > 0) {
    throw new PolicyError({
      title: "Unsupported target in update manifest",
      detail: `Update manifest declares unsupported target(s): ${unsupportedTargets.toSorted().join(", ")}.`,
      retry: `Supported targets: ${SUPPORTED_WINDOWS_TARGETS.join(", ")}.`,
    })
  }
  const entry = manifest.artifacts[expectedTarget]
  if (!isPlainObject(entry)) {
    throw new PolicyError({
      title: "No compatible Windows artifact in release manifest",
      detail: `JoCode release ${version} does not contain an artifact for "${expectedTarget}".`,
      retry: `Download the ${expectedTarget} build manually from ${JOCODE_REPOSITORY_URL}.`,
    })
  }
  rejectUnknownKeys(entry, ARTIFACT_ENTRY_KEYS, `Artifact metadata for "${expectedTarget}"`)
  const kind = requireString(entry, "kind", `Artifact metadata for "${expectedTarget}"`)
  if (kind !== "pe-executable") {
    throw new PolicyError({
      title: "Invalid artifact kind in update manifest",
      detail: `Artifact kind for "${expectedTarget}" must be "pe-executable" (got "${kind}").`,
      retry: "Refusing non-executable artifact payload. Use a valid JoCode v1 update manifest.",
    })
  }
  const filename = requireString(entry, "filename", `Artifact metadata for "${expectedTarget}"`)
  validateSafeFilename(filename, JOCODE_WINDOWS_BINARY, `Artifact filename for "${expectedTarget}"`)
  const requiredArch = expectedPeArchForTarget(expectedTarget)
  const arch = requireString(entry, "arch", `Artifact metadata for "${expectedTarget}"`)
  if (arch !== requiredArch) {
    throw new PolicyError({
      title: "Update architecture mismatch",
      detail: `Artifact arch "${arch}" does not match expected "${requiredArch}" for "${expectedTarget}".`,
      retry: `Download a ${expectedTarget} release artifact instead.`,
    })
  }
  const sha256 = requireSha256(entry, `Artifact metadata for "${expectedTarget}"`)
  const size = requireArtifactSize(entry.size, `Artifact size for "${expectedTarget}"`)
  const artifactUrl = validateUpdateUrl(requireString(entry, "url", `Artifact metadata for "${expectedTarget}"`), {
    allowLoopbackHttp: expected.allowLoopbackHttp,
    label: "JoCode artifact URL",
  })
  const signing = parseSigningEntry(entry.signing)
  const archive = entry.archive === undefined ? undefined : parseArchiveEntry(entry.archive, expected.allowLoopbackHttp)
  return {
    schemaVersion: UPDATE_MANIFEST_SCHEMA_VERSION,
    product: JOCODE_PRODUCT,
    repository: repository.trim(),
    channel,
    version,
    ...(commitSha !== undefined ? { commitSha } : {}),
    artifact: {
      target: expectedTarget,
      kind: "pe-executable",
      filename: JOCODE_WINDOWS_BINARY,
      url: artifactUrl,
      sha256,
      size,
      arch: requiredArch,
      signing,
      ...(archive !== undefined ? { archive } : {}),
    },
  }
}

export type JoCodeUpdateManifestPayload = {
  readonly schemaVersion: typeof UPDATE_MANIFEST_SCHEMA_VERSION
  readonly product: typeof JOCODE_PRODUCT
  readonly repository: typeof JOCODE_REPOSITORY_URL
  readonly channel: ValidUpdateChannel
  readonly version: string
  readonly commitSha: string
  readonly artifacts: Readonly<Record<WindowsTarget, Omit<JoCodeUpdateArtifact, "target">>>
}

/**
 * Builds a canonical unsigned JoCode v1 `update-manifest.json` payload (distinct from `release-metadata.json`)
 * and verifies the serialized output against `parseJoCodeUpdateManifest()` before returning it.
 */
export function buildJoCodeUpdateManifest(input: {
  readonly channel: string
  readonly target?: string
  readonly version: string
  readonly commitSha: string
  readonly executableUrl: string
  readonly executableSha256: string
  readonly executableSize: number
  readonly archive?: {
    readonly url: string
    readonly sha256: string
    readonly size: number
  }
  readonly allowLoopbackHttp?: boolean
}): JoCodeUpdateManifestPayload {
  const channel = validateUpdateChannel(input.channel)
  const target = validateWindowsTarget(input.target ?? "windows-x64", "windows-x64")
  if (!GIT_COMMIT_SHA_PATTERN.test(input.commitSha)) {
    throw new PolicyError({
      title: "Invalid commit SHA in update manifest",
      detail: `Manifest commitSha "${input.commitSha}" must be a 40-character lowercase hex digest.`,
      retry: "Provide the full 40-character lowercase Git commit SHA for the built artifact.",
    })
  }
  const arch = expectedPeArchForTarget(target)
  const artifact: Omit<JoCodeUpdateArtifact, "target"> = {
    kind: "pe-executable",
    filename: JOCODE_WINDOWS_BINARY,
    url: input.executableUrl,
    sha256: input.executableSha256,
    size: input.executableSize,
    arch,
    signing: { status: "unsigned" },
    ...(input.archive !== undefined
      ? {
          archive: {
            filename: JOCODE_PORTABLE_ZIP_NAME,
            url: input.archive.url,
            sha256: input.archive.sha256,
            size: input.archive.size,
          },
        }
      : {}),
  }
  const payload: JoCodeUpdateManifestPayload = {
    schemaVersion: UPDATE_MANIFEST_SCHEMA_VERSION,
    product: JOCODE_PRODUCT,
    repository: JOCODE_REPOSITORY_URL,
    channel,
    version: input.version,
    commitSha: input.commitSha,
    artifacts: { [target]: artifact },
  }
  // Round-trip through the strict runtime parser so emitted manifests can never violate Batch 1/1.1 rules.
  parseJoCodeUpdateManifest(JSON.stringify(payload), {
    channel,
    target,
    allowLoopbackHttp: input.allowLoopbackHttp,
  })
  return payload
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
