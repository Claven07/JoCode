import { Global } from "@jocode/util/global"
import { EffectFlock } from "@jocode/util/effect-flock"
import { JOCODE_CHANNEL, JOCODE_LOCAL, JOCODE_VERSION } from "../version"
import { Context, Duration, Effect, FileSystem, Layer, Ref } from "effect"
import { parse, type ParseError } from "jsonc-parser"
import { createHash, timingSafeEqual } from "node:crypto"
import { open, stat, unlink } from "node:fs/promises"
import path from "node:path"
import { action, parseReleaseVersion, type Policy } from "./updater-action"
import { errorMessage } from "../util/error"
import {
  expectedPeArchForTarget,
  inspectWindowsPeArch,
  JOCODE_REPOSITORY_URL,
  JOCODE_WINDOWS_BINARY,
  manualUpdateCommands,
  MAX_WINDOWS_EXECUTABLE_BYTES,
  parseJoCodeUpdateManifest,
  PolicyError,
  replaceWindowsExecutableSafely,
  resolveConfiguredManifestUrl,
  resolveWindowsTarget,
  validateUpdateChannel,
  validateUpdateUrl,
  type WindowsTarget,
} from "./windows-update-policy"
import { detectInstallationKind } from "./windows-uninstall"

export const methods = ["curl", "npm", "pnpm", "bun", "yarn", "vp", "brew", "winget"] as const

export type Method = (typeof methods)[number]
export type RunResult = { readonly type: "available" | "installed"; readonly version: string }
export type CheckResult = RunResult | { readonly type: "unavailable"; readonly message: string }

export class UpgradeError extends Error {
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
    this.name = "UpgradeError"
    this.title = input.title
    this.detail = input.detail
    this.command = input.command
    this.retry = input.retry
  }
}

export interface UpdaterOptions {
  readonly version?: string
  readonly channel?: string
  readonly local?: boolean
  readonly execPath?: string
  readonly targetExecutablePath?: string
  readonly argv1?: string
  readonly platform?: string
  readonly arch?: string
  readonly baseline?: boolean
  readonly manifestUrl?: string
  readonly allowLoopbackHttp?: boolean
  readonly selfRunning?: boolean
  readonly env?: Readonly<Record<string, string | undefined>>
  readonly fetch?: (input: string | URL | Request, init?: RequestInit) => Promise<Response>
  readonly fsOps?: Parameters<typeof replaceWindowsExecutableSafely>[0]["fsOps"]
}

export interface Interface {
  readonly run: (onInstall?: (version: string) => void) => Effect.Effect<RunResult | undefined>
  readonly check: () => Effect.Effect<CheckResult | undefined, Error>
  readonly apply: (version: string) => Effect.Effect<void, Error>
  readonly method: () => Effect.Effect<Method | undefined>
  /** Explains why updates are unavailable (development checkout, missing JoCode feed, or manual swap). */
  readonly managed: (version?: string) => Effect.Effect<UpgradeError | undefined, Error>
  readonly latest: (method?: Method) => Effect.Effect<string, Error>
  readonly upgrade: (method: Method, version: string) => Effect.Effect<void, Error>
  readonly removal: (
    method: Method,
  ) => { readonly command: ReadonlyArray<string>; readonly run: Effect.Effect<void, Error> } | undefined
}

export class Service extends Context.Service<Service, Interface>()("@jocode/cli/Updater") {}

export function decodePolicy(text: string): Policy | undefined {
  // The CLI only projects this host-level preference instead of initializing
  // the location-scoped server configuration graph.
  const errors: ParseError[] = []
  const input: unknown = parse(text, errors, { allowTrailingComma: true })
  if (errors.length || typeof input !== "object" || input === null) return
  if ("update" in input) {
    const value = input.update
    if (value === "disable" || value === "notify" || value === "auto") return value
    return
  }
  if (!("autoupdate" in input)) return
  if (input.autoupdate === false) return "disable"
  if (input.autoupdate === "notify") return "notify"
  if (input.autoupdate === true) return "auto"
}

/** OpenCode's preference may turn updates off, but only JoCode's config can install them automatically. */
export function effectivePolicy(
  legacy: readonly (Policy | undefined)[],
  own: readonly (Policy | undefined)[],
): Policy {
  return (
    [...legacy.map((value) => (value === "auto" ? undefined : value)), ...own].findLast(
      (value) => value !== undefined,
    ) ?? "notify"
  )
}

function toUpgradeError(cause: unknown): UpgradeError {
  if (cause instanceof UpgradeError) return cause
  if (cause instanceof PolicyError) {
    return new UpgradeError(
      {
        title: cause.title,
        detail: cause.detail,
        command: cause.command,
        retry: cause.retry,
      },
      { cause },
    )
  }
  return new UpgradeError(
    {
      title: "JoCode update check failed",
      detail: errorMessage(cause),
      retry: `Check configuration or update manually from ${JOCODE_REPOSITORY_URL}.`,
    },
    { cause },
  )
}

function blockedMethodError(method: Exclude<Method, "curl">): UpgradeError {
  if (method === "winget") {
    return new UpgradeError({
      title: "WinGet upgrades are not available for JoCode",
      detail:
        'Upstream WinGet package ID "Anomaly.OpenCode" belongs to OpenCode and cannot be used for JoCode.',
      retry: `Download verified Windows releases manually from ${JOCODE_REPOSITORY_URL}.`,
    })
  }
  if (method === "brew") {
    return new UpgradeError({
      title: "Homebrew upgrades are not available for JoCode",
      detail: "Upstream OpenCode Homebrew formulae target anomalyco/opencode rather than JoCode.",
      retry: `Update JoCode manually from ${JOCODE_REPOSITORY_URL}.`,
    })
  }
  return new UpgradeError({
    title: "Package-manager upgrades are disabled in JoCode",
    detail: `Updating via ${method} would target upstream "@opencode/cli" rather than JoCode. JoCode never installs "@opencode/cli" as its own update.`,
    command: "git pull && bun install",
    retry: `Download a standalone JoCode release from ${JOCODE_REPOSITORY_URL} or update your local checkout.`,
  })
}

function unconfiguredError(executablePath: string): UpgradeError {
  const cmds = manualUpdateCommands({ executablePath })
  return new UpgradeError({
    title: "JoCode self-update is unavailable",
    detail: `No verified JoCode update feed is configured for this standalone build. JoCode never falls back to opencode.ai, @opencode/cli, or Anomaly.OpenCode. Check ${JOCODE_REPOSITORY_URL} for manual releases.`,
    command: cmds.powershell,
    retry: `Download a verified Windows release from ${JOCODE_REPOSITORY_URL}, check its SHA-256 hash, exit JoCode, and replace jocode.exe manually.`,
  })
}

const make = (options: UpdaterOptions = {}) =>
  Effect.gen(function* () {
    const fs = yield* FileSystem.FileSystem
    const global = yield* Global.Service
    const flock = yield* EffectFlock.Service

    const rawVersion = options.version ?? JOCODE_VERSION
    const rawChannel = options.channel ?? JOCODE_CHANNEL
    const isLocal = options.local ?? JOCODE_LOCAL
    const envMap = options.env ?? process.env
    const fetchFn = options.fetch ?? fetch
    const installedVersion = yield* Ref.make(rawVersion)

    const rawExecPath = options.execPath ?? process.execPath
    const executable = yield* fs.realPath(rawExecPath).pipe(Effect.orElseSucceed(() => path.resolve(rawExecPath)))
    const rawArgv1 = options.argv1 ?? process.argv[1]
    const realArgv1 = rawArgv1
      ? yield* fs.realPath(rawArgv1).pipe(Effect.orElseSucceed(() => path.resolve(rawArgv1)))
      : undefined
    const targetBinaryPath = options.targetExecutablePath
      ? path.resolve(options.targetExecutablePath)
      : executable

    const detection = detectInstallationKind({
      execPath: rawExecPath,
      realExecPath: executable,
      argv1: rawArgv1,
      realArgv1,
      local: isLocal,
      home: global.home,
      pathEnv: envMap.PATH,
    })

    const readPolicy = Effect.fnUntraced(function* () {
      const read = (directory: string, names: readonly string[]) =>
        Effect.forEach(names, (name) =>
          fs.readFileString(path.join(directory, name)).pipe(
            Effect.map(decodePolicy),
            Effect.orElseSucceed(() => undefined),
          ),
        )
      const legacy = global.legacyConfig
        ? yield* read(global.legacyConfig, ["config.json", "opencode.json", "opencode.jsonc"])
        : []
      const own = yield* read(global.config, [
        "config.json",
        "opencode.json",
        "opencode.jsonc",
        "jocode.json",
        "jocode.jsonc",
      ])
      return effectivePolicy(legacy, own)
    })

    const configuredManifestUrl = () =>
      Effect.try({
        try: () =>
          resolveConfiguredManifestUrl(envMap, {
            configuredUrl: options.manifestUrl,
            allowLoopbackHttp: options.allowLoopbackHttp,
          }),
        catch: toUpgradeError,
      })

    const validateRuntimeTarget = (): Effect.Effect<
      { readonly channel: ReturnType<typeof validateUpdateChannel>; readonly target: WindowsTarget; readonly manifestUrl: string },
      UpgradeError
    > =>
      Effect.gen(function* () {
        if (detection.kind === "development") {
          const repo = detection.repoRoot ?? "your repository checkout"
          return yield* Effect.fail(
            new UpgradeError({
              title: "JoCode is running from a development checkout",
              detail: `Development and bun link installations (${repo}) cannot self-update and never install upstream "@opencode/cli".`,
              command: "git pull && bun install",
              retry: "Update from your local repository checkout or run a standalone release build.",
            }),
          )
        }
        const channel = yield* Effect.try({
          try: () => validateUpdateChannel(rawChannel),
          catch: toUpgradeError,
        })
        const target = yield* Effect.try({
          try: () =>
            resolveWindowsTarget({
              platform: options.platform,
              arch: options.arch,
              baseline: options.baseline,
            }),
          catch: toUpgradeError,
        })
        const manifestUrl = yield* configuredManifestUrl()
        if (!manifestUrl) return yield* Effect.fail(unconfiguredError(targetBinaryPath))
        return { channel, target, manifestUrl }
      })

    const fetchVerifiedManifest = () =>
      Effect.gen(function* () {
        const { channel, target, manifestUrl } = yield* validateRuntimeTarget()
        const response = yield* Effect.tryPromise({
          try: (signal) =>
            fetchWithValidatedRedirects(fetchFn, manifestUrl, {
              signal: AbortSignal.any([signal, AbortSignal.timeout(10_000)]),
              allowLoopbackHttp: options.allowLoopbackHttp,
              label: "JoCode update manifest URL",
            }),
          catch: (cause) =>
            cause instanceof UpgradeError || cause instanceof PolicyError
              ? toUpgradeError(cause)
              : new UpgradeError(
                  {
                    title: "Could not check for JoCode updates",
                    detail: errorMessage(cause),
                    retry: "Check your network or configured JoCode update manifest URL and retry.",
                  },
                  { cause },
                ),
        })
        if (!response.ok) {
          return yield* Effect.promise(() => cancelResponseBody(response)).pipe(
            Effect.andThen(
              Effect.fail(
                new UpgradeError({
                  title: "Could not check for JoCode updates",
                  detail: `The configured update manifest returned HTTP ${response.status}.`,
                  retry: "Verify the JoCode update feed or update manually.",
                }),
              ),
            ),
          )
        }
        const rawText = yield* Effect.tryPromise({
          try: () => readBoundedManifestText(response),
          catch: toUpgradeError,
        })
        return yield* Effect.try({
          try: () =>
            parseJoCodeUpdateManifest(rawText, {
              channel,
              target,
              allowLoopbackHttp: options.allowLoopbackHttp,
            }),
          catch: toUpgradeError,
        })
      })

    const method = Effect.fnUntraced(function* () {
      if (detection.kind !== "standalone") return undefined as Method | undefined
      const configured = yield* configuredManifestUrl().pipe(Effect.orElseSucceed(() => undefined))
      if (!configured) return undefined as Method | undefined
      const validChannel = yield* Effect.try(() => validateUpdateChannel(rawChannel)).pipe(
        Effect.orElseSucceed(() => undefined),
      )
      const validTarget = yield* Effect.try(() =>
        resolveWindowsTarget({ platform: options.platform, arch: options.arch, baseline: options.baseline }),
      ).pipe(Effect.orElseSucceed(() => undefined))
      if (!validChannel || !validTarget) return undefined as Method | undefined
      return "curl" as Method
    })

    const managed = Effect.fnUntraced(function* (input?: string) {
      if (input !== undefined && !parseReleaseVersion(input)) {
        return yield* Effect.fail(new Error(`Invalid version: ${input}`))
      }
      return yield* validateRuntimeTarget().pipe(
        Effect.as(undefined),
        Effect.catch((error) => Effect.succeed(error)),
      )
    })

    const latest = (selected?: Method) =>
      Effect.gen(function* () {
        if (selected && selected !== "curl") {
          return yield* Effect.fail(blockedMethodError(selected))
        }
        const manifest = yield* fetchVerifiedManifest()
        return manifest.version
      })

    const temporaryDirectory = (prefix: string) =>
      Effect.acquireRelease(fs.makeTempDirectory({ directory: global.cache, prefix }), (directory) =>
        fs.remove(directory, { recursive: true, force: true }).pipe(Effect.ignore),
      )

    const isSelfExecutable = () => {
      if (options.selfRunning !== undefined) return Effect.succeed(options.selfRunning)
      const platform = options.platform ?? process.platform
      // Residual TOCTOU exists between this check and file replacement; Windows image locking and backup/rollback cushion it.
      return canonicalizeExecutablePath(fs, targetBinaryPath).pipe(
        Effect.flatMap((resolvedTarget) => {
          if (isSameExecutablePath(resolvedTarget, executable, platform)) return Effect.succeed(true)
          return Effect.promise(() => isSameFileIdentity(resolvedTarget, executable))
        }),
      )
    }

    const upgrade = Effect.fnUntraced(function* (selected: Method, input: string) {
      if (!parseReleaseVersion(input)) return yield* Effect.fail(new Error(`Invalid version: ${input}`))
      if (selected !== "curl") return yield* Effect.fail(blockedMethodError(selected))

      const requestedVersion = input.trim().replace(/^v/, "")
      yield* Effect.scoped(
        Effect.gen(function* () {
          yield* flock.acquire("cli-upgrade", undefined, { timeoutMs: Duration.toMillis("15 minutes") })
          const manifest = yield* fetchVerifiedManifest()
          if (manifest.version !== requestedVersion) {
            return yield* Effect.fail(
              new UpgradeError({
                title: "Requested version not available from feed",
                detail: `Configured manifest offers JoCode ${manifest.version}, not ${requestedVersion}.`,
                retry: `Run jocode upgrade ${manifest.version} or download ${requestedVersion} manually from ${JOCODE_REPOSITORY_URL}.`,
              }),
            )
          }

          const artifactUrl = yield* Effect.try({
            try: () =>
              validateUpdateUrl(manifest.artifact.url, {
                allowLoopbackHttp: options.allowLoopbackHttp,
                label: "JoCode artifact URL",
              }),
            catch: toUpgradeError,
          })

          yield* fs.makeDirectory(global.cache, { recursive: true })
          const stagingDir = yield* temporaryDirectory("update-")
          const stagedFile = path.join(stagingDir, JOCODE_WINDOWS_BINARY)
          const response = yield* Effect.tryPromise({
            try: (signal) =>
              fetchWithValidatedRedirects(fetchFn, artifactUrl, {
                signal: AbortSignal.any([signal, AbortSignal.timeout(120_000)]),
                allowLoopbackHttp: options.allowLoopbackHttp,
                label: "JoCode artifact URL",
              }),
            catch: (cause) =>
              cause instanceof UpgradeError || cause instanceof PolicyError
                ? toUpgradeError(cause)
                : new UpgradeError(
                    {
                      title: "Could not download JoCode release artifact",
                      detail: errorMessage(cause),
                      retry: "Check your network connection and try again.",
                    },
                    { cause },
                  ),
          })
          if (!response.ok) {
            return yield* Effect.promise(() => cancelResponseBody(response)).pipe(
              Effect.andThen(
                Effect.fail(
                  new UpgradeError({
                    title: "Could not download JoCode release artifact",
                    detail: `Artifact download failed with HTTP ${response.status}.`,
                    retry: "Verify the release artifact URL or download it manually.",
                  }),
                ),
              ),
            )
          }
          yield* Effect.tryPromise({
            try: () =>
              downloadArtifactToFile(response, stagedFile, {
                expectedSize: manifest.artifact.size,
                expectedSha256: manifest.artifact.sha256,
                target: manifest.artifact.target,
                maxBytes: Math.min(manifest.artifact.size, MAX_WINDOWS_EXECUTABLE_BYTES),
                allowLoopbackHttp: options.allowLoopbackHttp,
              }),
            catch: toUpgradeError,
          })

          if ((options.platform ?? process.platform) === "win32" && (yield* isSelfExecutable())) {
            const persistentStageDir = path.join(global.cache, "staged", manifest.version)
            const persistentStageFile = path.join(persistentStageDir, JOCODE_WINDOWS_BINARY)
            yield* fs.makeDirectory(persistentStageDir, { recursive: true })
            yield* fs
              .copyFile(stagedFile, persistentStageFile)
              .pipe(Effect.onError(() => fs.remove(persistentStageFile, { force: true }).pipe(Effect.ignore)))
            const cmds = manualUpdateCommands({
              executablePath: targetBinaryPath,
              stagedPath: persistentStageFile,
            })
            return yield* Effect.fail(
              new UpgradeError({
                title: "Verified update staged; manual swap required while JoCode is running",
                detail: `JoCode ${manifest.version} passed SHA-256 and architecture checks and was staged at ${persistentStageFile}. Windows locks running executables, so exit JoCode first to complete replacement safely.`,
                command: cmds.powershell,
                retry: `Run in PowerShell (${cmds.powershell}) or CMD (${cmds.cmd}), then start JoCode again.`,
              }),
            )
          }

          yield* Effect.tryPromise({
            try: () =>
              replaceWindowsExecutableSafely({
                targetPath: targetBinaryPath,
                stagedPath: stagedFile,
                fsOps: options.fsOps,
              }),
            catch: toUpgradeError,
          })
        }),
      )
    })

    const removal = (_selected: Method) => undefined

    const inspect = Effect.fnUntraced(function* () {
      if (
        isLocal ||
        ["1", "true"].includes(
          (envMap.JOCODE_DISABLE_AUTOUPDATE ?? envMap.OPENCODE_DISABLE_AUTOUPDATE)?.toLowerCase() ?? "",
        )
      ) {
        yield* Effect.logInfo("update check skipped", {
          reason: isLocal ? "local-install" : "disabled",
          version: rawVersion,
          channel: rawChannel,
        })
        return undefined
      }
      const policy = yield* readPolicy()
      if (policy === "disable") {
        yield* Effect.logInfo("update check skipped", { reason: "policy-disabled" })
        return undefined
      }
      const verified = yield* validateRuntimeTarget().pipe(
        Effect.as(true as const),
        Effect.orElseSucceed(() => false as const),
      )
      if (!verified) {
        yield* Effect.logInfo("update check skipped", {
          reason: "unconfigured",
          version: rawVersion,
          channel: rawChannel,
        })
        return undefined
      }
      const current = yield* Ref.get(installedVersion)
      const version = yield* latest("curl")
      yield* Effect.logInfo("update check", { current, latest: version })
      const next = action(current, version, policy)
      if (next === "none") {
        yield* Effect.logInfo("update check done", { action: "up-to-date" })
        return undefined
      }
      yield* Effect.logInfo("JoCode update available", { current, latest: version, action: next })
      return { policy, version }
    })

    const install = Effect.fnUntraced(function* (version: string) {
      const detected = yield* method()
      if (!detected) return false
      const current = yield* Ref.get(installedVersion)
      yield* upgrade(detected, version)
      yield* Ref.set(installedVersion, version)
      yield* Effect.logInfo("updated JoCode", { from: current, to: version, method: detected })
      return true
    })

    const apply = Effect.fn("cli.updater.apply")(function* (version: string) {
      const ok = yield* install(version)
      if (ok) return
      const err = yield* managed(version)
      yield* Effect.fail(err ?? unconfiguredError(targetBinaryPath))
    })

    const check = Effect.fn("cli.updater.check")(function* () {
      const unavailable = yield* validateRuntimeTarget().pipe(
        Effect.as(undefined),
        Effect.catch((error) => Effect.succeed({ type: "unavailable" as const, message: error.detail })),
      )
      if (unavailable) return unavailable
      const version = yield* latest("curl")
      if (!parseReleaseVersion(version)) return yield* Effect.fail(new Error(`Invalid version: ${version}`))
      const current = yield* Ref.get(installedVersion)
      if (action(current, version, "auto") === "none") {
        return action(rawVersion, current, "auto") === "none"
          ? undefined
          : { type: "installed" as const, version: current }
      }
      return { type: "available" as const, version }
    })

    const run = Effect.fn("cli.updater.run")(
      function* (onInstall: (version: string) => void = () => {}) {
        const result = yield* inspect()
        if (!result) return undefined
        if (result.policy === "notify") return { type: "available" as const, version: result.version }
        onInstall(result.version)
        const installed = yield* install(result.version)
        if (!installed) return yield* Effect.fail(new Error("JoCode update source unavailable"))
        return { type: "installed" as const, version: result.version }
      },
      Effect.catch((error) => Effect.logWarning("update check failed", { error }).pipe(Effect.as(undefined))),
    )

    return Service.of({ run, check, apply, method, managed, latest, upgrade, removal })
  })

export const MAX_MANIFEST_BYTES = 1_048_576
export const MAX_REDIRECTS = 5
const REDIRECT_STATUS_CODES = new Set([301, 302, 303, 307, 308])
const PE_HEADER_SAMPLE_BYTES = 0x1008

export function normalizeExecutablePath(target: string, platform: string): string {
  if (platform !== "win32") return path.resolve(target)
  const cleaned = /^\\\\\?\\UNC\\/i.test(target)
    ? `\\\\${target.slice(8)}`
    : /^\\\\\?\\[a-zA-Z]:\\/.test(target)
      ? target.slice(4)
      : target
  return path.win32.resolve(cleaned).toLowerCase()
}

export function isSameExecutablePath(targetPath: string, execPath: string, platform: string): boolean {
  return normalizeExecutablePath(targetPath, platform) === normalizeExecutablePath(execPath, platform)
}

export function canonicalizeExecutablePath(fs: FileSystem.FileSystem, target: string) {
  return fs.realPath(target).pipe(Effect.orElseSucceed(() => path.resolve(target)))
}

async function isSameFileIdentity(firstPath: string, secondPath: string): Promise<boolean> {
  try {
    const [first, second] = await Promise.all([
      stat(firstPath, { bigint: true }),
      stat(secondPath, { bigint: true }),
    ])
    if (first.ino === 0n || second.ino === 0n) return false
    return first.dev === second.dev && first.ino === second.ino
  } catch {
    return false
  }
}

async function cancelResponseBody(response: Response) {
  await response.body?.cancel().catch(() => {})
}

function validateDeclaredContentLength(
  response: Response,
  input: { readonly expectedSize?: number; readonly maxBytes: number; readonly label: string },
) {
  const declared = response.headers.get("content-length")?.trim()
  if (declared === undefined || declared === "") return
  if (!/^\d+$/.test(declared)) {
    throw new UpgradeError({
      title: "Invalid Content-Length header",
      detail: `${input.label} declared malformed Content-Length "${declared}".`,
      retry: "Retry the download or obtain the verified release manually.",
    })
  }
  const contentLength = Number(declared)
  if (contentLength > input.maxBytes || (input.expectedSize !== undefined && contentLength > input.expectedSize)) {
    throw new UpgradeError({
      title: `${input.label} exceeds maximum size`,
      detail: `${input.label} declared ${contentLength} bytes, exceeding limit ${Math.min(input.maxBytes, input.expectedSize ?? input.maxBytes)}.`,
      retry: "Refusing oversized download. Verify the release manifest or download manually.",
    })
  }
  if (
    input.expectedSize !== undefined &&
    !response.headers.get("content-encoding") &&
    contentLength < input.expectedSize
  ) {
    throw new UpgradeError({
      title: "Artifact size check failed",
      detail: `${input.label} declared ${contentLength} bytes, fewer than expected ${input.expectedSize} bytes.`,
      retry: "Retry the download or obtain the verified executable manually.",
    })
  }
}

/** Follows redirects manually, reapplying the full URL security policy before every hop. */
export async function fetchWithValidatedRedirects(
  fetchFn: (input: string | URL | Request, init?: RequestInit) => Promise<Response>,
  initialUrl: string,
  options: {
    readonly signal: AbortSignal
    readonly allowLoopbackHttp?: boolean
    readonly label: string
    readonly maxRedirects?: number
  },
): Promise<Response> {
  const maxRedirects = options.maxRedirects ?? MAX_REDIRECTS
  const visited = new Set<string>()
  let currentUrl = validateUpdateUrl(initialUrl, {
    allowLoopbackHttp: options.allowLoopbackHttp,
    label: options.label,
  })
  for (let hop = 0; ; hop++) {
    visited.add(currentUrl)
    const response = await fetchFn(currentUrl, { redirect: "manual", signal: options.signal })
    if (!REDIRECT_STATUS_CODES.has(response.status)) {
      if (response.url) {
        try {
          validateUpdateUrl(response.url, {
            allowLoopbackHttp: options.allowLoopbackHttp,
            label: options.label,
          })
        } catch (error) {
          await cancelResponseBody(response)
          throw error
        }
      }
      return response
    }
    await cancelResponseBody(response)
    if (hop >= maxRedirects) {
      throw new UpgradeError({
        title: "Too many redirects",
        detail: `${options.label} exceeded the maximum of ${maxRedirects} redirects.`,
        retry: "Verify the release URL or download manually.",
      })
    }
    const location = response.headers.get("location")?.trim()
    if (!location) {
      throw new UpgradeError({
        title: "Invalid redirect response",
        detail: `${options.label} returned HTTP ${response.status} without a Location header.`,
        retry: "Verify the release URL or download manually.",
      })
    }
    let resolved: string
    try {
      resolved = new URL(location, currentUrl).toString()
    } catch (error) {
      throw new UpgradeError(
        {
          title: "Invalid redirect URL",
          detail: `${options.label} redirected to invalid URL "${location}".`,
          retry: "Verify the release URL or download manually.",
        },
        { cause: error },
      )
    }
    const nextUrl = validateUpdateUrl(resolved, {
      allowLoopbackHttp: options.allowLoopbackHttp,
      label: options.label,
    })
    if (visited.has(nextUrl)) {
      throw new UpgradeError({
        title: "Redirect loop detected",
        detail: `${options.label} redirected in a loop to "${nextUrl}".`,
        retry: "Verify the release URL or download manually.",
      })
    }
    currentUrl = nextUrl
  }
}

/** Reads a manifest response body as UTF-8 with strict Content-Length and streaming size enforcement. */
export async function readBoundedManifestText(response: Response, maxBytes = MAX_MANIFEST_BYTES): Promise<string> {
  try {
    validateDeclaredContentLength(response, { maxBytes, label: "Update manifest" })
  } catch (error) {
    await cancelResponseBody(response)
    throw error
  }
  const reader = response.body?.getReader()
  if (!reader) return ""
  const chunks: Uint8Array[] = []
  let totalBytes = 0
  try {
    while (true) {
      const part = await reader.read()
      if (part.done) break
      totalBytes += part.value.byteLength
      if (totalBytes > maxBytes) {
        await reader.cancel().catch(() => {})
        throw new UpgradeError({
          title: "Update manifest exceeds maximum size",
          detail: `Update manifest streamed body exceeded ${maxBytes} bytes.`,
          retry: "Verify the configured JoCode update manifest URL or update manually.",
        })
      }
      chunks.push(part.value)
    }
  } catch (error) {
    if (error instanceof UpgradeError) throw error
    throw new UpgradeError(
      {
        title: "Could not read JoCode update metadata",
        detail: errorMessage(error),
        retry: "Try again later or update manually.",
      },
      { cause: error },
    )
  } finally {
    reader.releaseLock()
  }
  const combined = new Uint8Array(totalBytes)
  let offset = 0
  for (const chunk of chunks) {
    combined.set(chunk, offset)
    offset += chunk.byteLength
  }
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(combined)
  } catch (error) {
    throw new UpgradeError(
      {
        title: "Could not read JoCode update metadata",
        detail: `Update manifest is not valid UTF-8: ${errorMessage(error)}`,
        retry: "Verify the configured JoCode update manifest URL or update manually.",
      },
      { cause: error },
    )
  }
}

/**
 * Streams an artifact response directly to `destPath` while enforcing strict size limits, computing SHA-256
 * incrementally, and verifying the PE header from a tiny fixed sample buffer (bounded memory independent of file size).
 */
export async function downloadArtifactToFile(
  response: Response,
  destPath: string,
  input: {
    readonly expectedSize: number
    readonly expectedSha256: string
    readonly target: WindowsTarget
    readonly maxBytes?: number
    readonly allowLoopbackHttp?: boolean
  },
): Promise<{ readonly sha256: string; readonly size: number }> {
  const maxBytes = Math.min(input.maxBytes ?? MAX_WINDOWS_EXECUTABLE_BYTES, MAX_WINDOWS_EXECUTABLE_BYTES)
  if (!Number.isSafeInteger(input.expectedSize) || input.expectedSize <= 0 || input.expectedSize > maxBytes) {
    await cancelResponseBody(response)
    throw new UpgradeError({
      title: "Artifact download size exceeds limit",
      detail: `Expected artifact size (${input.expectedSize} bytes) is invalid or exceeds the ${maxBytes}-byte ceiling.`,
      retry: "Verify the JoCode update manifest or download manually.",
    })
  }
  if (response.url) {
    try {
      validateUpdateUrl(response.url, {
        allowLoopbackHttp: input.allowLoopbackHttp,
        label: "JoCode artifact URL",
      })
    } catch (error) {
      await cancelResponseBody(response)
      throw error
    }
  }
  try {
    validateDeclaredContentLength(response, {
      expectedSize: input.expectedSize,
      maxBytes,
      label: "Artifact response",
    })
  } catch (error) {
    await cancelResponseBody(response)
    throw error
  }

  const reader = response.body?.getReader()
  if (!reader) {
    throw new UpgradeError({
      title: "Artifact size check failed",
      detail: `Expected ${input.expectedSize} bytes for ${input.target}, received 0 bytes.`,
      retry: "Retry the download or obtain the verified executable manually.",
    })
  }

  const handle = await open(destPath, "w")
  const hash = createHash("sha256")
  const headerChunks: Uint8Array[] = []
  let headerBytes = 0
  let totalBytes = 0
  let succeeded = false
  try {
    while (true) {
      const part = await reader.read()
      if (part.done) break
      const chunk = part.value
      totalBytes += chunk.byteLength
      if (totalBytes > maxBytes || totalBytes > input.expectedSize) {
        await reader.cancel().catch(() => {})
        throw new UpgradeError({
          title: "Artifact download exceeded expected size",
          detail: `Streamed download exceeded ${Math.min(maxBytes, input.expectedSize)} bytes before completing.`,
          retry: "Refusing oversized download. Verify the release manifest or download manually.",
        })
      }
      hash.update(chunk)
      if (headerBytes < PE_HEADER_SAMPLE_BYTES) {
        const take = Math.min(chunk.byteLength, PE_HEADER_SAMPLE_BYTES - headerBytes)
        headerChunks.push(chunk.subarray(0, take))
        headerBytes += take
      }
      let written = 0
      while (written < chunk.byteLength) {
        const res = await handle.write(chunk, written, chunk.byteLength - written)
        if (res.bytesWritten <= 0) {
          throw new Error("Short write produced 0 bytes while staging artifact")
        }
        written += res.bytesWritten
      }
    }

    if (totalBytes !== input.expectedSize) {
      throw new PolicyError({
        title: "Artifact size check failed",
        detail: `Expected ${input.expectedSize} bytes for ${input.target}, received ${totalBytes} bytes.`,
        retry: "Retry the download or obtain the verified executable manually.",
      })
    }

    const actualSha = hash.digest("hex")
    const expectedSha = input.expectedSha256.trim().toLowerCase()
    const actualBuf = Buffer.from(actualSha, "hex")
    const expectedBuf = Buffer.from(expectedSha, "hex")
    if (actualBuf.length !== expectedBuf.length || !timingSafeEqual(actualBuf, expectedBuf)) {
      throw new PolicyError({
        title: "Artifact integrity check failed",
        detail: `SHA-256 mismatch for ${input.target}: expected ${expectedSha}, got ${actualSha}.`,
        retry: "Do not install unverified binaries. Re-download the release and verify its checksum.",
      })
    }

    const header = new Uint8Array(headerBytes)
    let headerOffset = 0
    for (const part of headerChunks) {
      header.set(part, headerOffset)
      headerOffset += part.byteLength
    }
    const requiredArch = expectedPeArchForTarget(input.target)
    const actualArch = inspectWindowsPeArch(header)
    if (!actualArch) {
      throw new PolicyError({
        title: "Invalid Windows executable format",
        detail: `Downloaded file for ${input.target} is not a valid Windows PE executable.`,
        retry: "Download a valid Windows PE executable rather than an archive or HTML error page.",
      })
    }
    if (actualArch !== requiredArch) {
      throw new PolicyError({
        title: "Downloaded executable architecture mismatch",
        detail: `Expected ${requiredArch} Windows binary for ${input.target}, but downloaded binary targets "${actualArch}".`,
        retry: `Download the ${input.target} build instead.`,
      })
    }
    succeeded = true
    return { sha256: actualSha, size: totalBytes }
  } catch (error) {
    if (error instanceof UpgradeError || error instanceof PolicyError) throw error
    throw new UpgradeError(
      {
        title: "Could not read downloaded JoCode artifact",
        detail: errorMessage(error),
        retry: "Retry the download or install manually.",
      },
      { cause: error },
    )
  } finally {
    reader.releaseLock()
    await handle.close().catch(() => {})
    if (!succeeded) await unlink(destPath).catch(() => {})
  }
}

export const makeLayer = (options: UpdaterOptions = {}) => Layer.effect(Service, make(options))

export const layer = makeLayer()

export * as Updater from "./updater"
export { action, type Action, type Policy } from "./updater-action"
