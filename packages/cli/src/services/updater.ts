import { Global } from "@opencode/util/global"
import { EffectFlock } from "@opencode/util/effect-flock"
import { OPENCODE_CHANNEL, OPENCODE_LOCAL, OPENCODE_VERSION } from "../version"
import { Context, Duration, Effect, FileSystem, Layer, Ref } from "effect"
import { parse, type ParseError } from "jsonc-parser"
import path from "node:path"
import { action, parseReleaseVersion, type Policy } from "./updater-action"
import { errorMessage } from "../util/error"
import {
  JOCODE_REPOSITORY_URL,
  JOCODE_WINDOWS_BINARY,
  manualUpdateCommands,
  parseJoCodeUpdateManifest,
  PolicyError,
  replaceWindowsExecutableSafely,
  resolveConfiguredManifestUrl,
  resolveWindowsTarget,
  validateUpdateChannel,
  validateUpdateUrl,
  verifyWindowsArtifactBytes,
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

export class Service extends Context.Service<Service, Interface>()("@opencode/cli/Updater") {}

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

    const rawVersion = options.version ?? OPENCODE_VERSION
    const rawChannel = options.channel ?? OPENCODE_CHANNEL
    const isLocal = options.local ?? OPENCODE_LOCAL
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
      const values = yield* Effect.forEach(["config.json", "opencode.json", "opencode.jsonc"], (name) =>
        fs.readFileString(path.join(global.config, name)).pipe(
          Effect.map(decodePolicy),
          Effect.orElseSucceed(() => undefined),
        ),
      )
      return values.findLast((value) => value !== undefined) ?? "notify"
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
            fetchFn(manifestUrl, {
              signal: AbortSignal.any([signal, AbortSignal.timeout(10_000)]),
            }),
          catch: (cause) =>
            new UpgradeError(
              {
                title: "Could not check for JoCode updates",
                detail: errorMessage(cause),
                retry: "Check your network or configured JoCode update manifest URL and retry.",
              },
              { cause },
            ),
        })
        if (!response.ok) {
          return yield* Effect.fail(
            new UpgradeError({
              title: "Could not check for JoCode updates",
              detail: `The configured update manifest returned HTTP ${response.status}.`,
              retry: "Verify the JoCode update feed or update manually.",
            }),
          )
        }
        const rawText = yield* Effect.tryPromise({
          try: () => response.text(),
          catch: (cause) =>
            new UpgradeError(
              {
                title: "Could not read JoCode update metadata",
                detail: errorMessage(cause),
                retry: "Try again later or update manually.",
              },
              { cause },
            ),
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
      if (options.selfRunning !== undefined) return options.selfRunning
      const realProc = yieldOrFallbackRealPath(process.execPath)
      return path.resolve(targetBinaryPath).toLowerCase() === realProc.toLowerCase()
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
          const response = yield* Effect.tryPromise({
            try: (signal) =>
              fetchFn(artifactUrl, {
                signal: AbortSignal.any([signal, AbortSignal.timeout(120_000)]),
              }),
            catch: (cause) =>
              new UpgradeError(
                {
                  title: "Could not download JoCode release artifact",
                  detail: errorMessage(cause),
                  retry: "Check your network connection and try again.",
                },
                { cause },
              ),
          })
          if (!response.ok) {
            return yield* Effect.fail(
              new UpgradeError({
                title: "Could not download JoCode release artifact",
                detail: `Artifact download failed with HTTP ${response.status}.`,
                retry: "Verify the release artifact URL or download it manually.",
              }),
            )
          }
          const bytes = yield* Effect.tryPromise({
            try: async () => new Uint8Array(await response.arrayBuffer()),
            catch: (cause) =>
              new UpgradeError(
                {
                  title: "Could not read downloaded JoCode artifact",
                  detail: errorMessage(cause),
                  retry: "Retry the download or install manually.",
                },
                { cause },
              ),
          })

          yield* Effect.try({
            try: () =>
              verifyWindowsArtifactBytes(bytes, {
                sha256: manifest.artifact.sha256,
                size: manifest.artifact.size,
                target: manifest.artifact.target,
              }),
            catch: toUpgradeError,
          })

          const stagedFile = path.join(stagingDir, JOCODE_WINDOWS_BINARY)
          yield* fs.writeFile(stagedFile, bytes)

          if ((options.platform ?? process.platform) === "win32" && isSelfExecutable()) {
            const persistentStageDir = path.join(global.cache, "staged", manifest.version)
            const persistentStageFile = path.join(persistentStageDir, JOCODE_WINDOWS_BINARY)
            yield* fs.makeDirectory(persistentStageDir, { recursive: true })
            yield* fs.writeFile(persistentStageFile, bytes)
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
      if (isLocal || ["1", "true"].includes(envMap.OPENCODE_DISABLE_AUTOUPDATE?.toLowerCase() ?? "")) {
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

function yieldOrFallbackRealPath(target: string) {
  return path.resolve(target)
}

export const makeLayer = (options: UpdaterOptions = {}) => Layer.effect(Service, make(options))

export const layer = makeLayer()

export * as Updater from "./updater"
export { action, type Action, type Policy } from "./updater-action"
