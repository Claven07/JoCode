import { existsSync, readFileSync, realpathSync } from "node:fs"
import path from "node:path"
import { Schema } from "effect"
import { quoteCmdArg, quotePowerShellLiteral } from "./windows-update-policy"

const InstallManifestPayload = Schema.Struct({
  product: Schema.String,
  version: Schema.String,
  architecture: Schema.String,
  installDir: Schema.String,
  installMethod: Schema.String,
  managedFiles: Schema.Array(Schema.String),
  addedToPath: Schema.Boolean,
})

const decodeInstallManifest = Schema.decodeUnknownOption(Schema.fromJsonString(InstallManifestPayload))

export type InstallerManifestRecord = typeof InstallManifestPayload.Type & {
  readonly metadataFile: string
}

export type InstallationDetection =
  | {
      readonly kind: "development"
      readonly runtimeExec: string
      readonly entrypoint?: string
      readonly repoRoot?: string
      readonly bunLinkedPkgDir?: string
    }
  | {
      readonly kind: "user-installer"
      readonly executable: string
      readonly installDir: string
      readonly onPath: boolean
      readonly metadataFile: string
      readonly addedToPath: boolean
      readonly managedFiles: ReadonlyArray<string>
    }
  | {
      readonly kind: "standalone"
      readonly executable: string
      readonly installDir: string
      readonly onPath: boolean
    }
  | {
      readonly kind: "upstream-external"
      readonly executable: string
      readonly reason: string
    }
  | {
      readonly kind: "unknown"
      readonly executable: string
    }

function tryRealPath(target: string): string {
  try {
    return realpathSync(target)
  } catch {
    return path.resolve(target)
  }
}

function findRepoRoot(start: string): string | undefined {
  let current = path.resolve(start)
  for (;;) {
    if (existsSync(path.join(current, ".git")) || existsSync(path.join(current, "bun.lock"))) {
      return current
    }
    const parent = path.dirname(current)
    if (parent === current) return
    current = parent
  }
}

function isDirOnPath(dir: string, pathEnv: string | undefined): boolean {
  if (!pathEnv) return false
  const target = path.resolve(dir).toLowerCase()
  return pathEnv
    .split(path.delimiter)
    .map((entry) => entry.trim().replace(/^"+|"+$/g, ""))
    .filter(Boolean)
    .some((entry) => path.resolve(entry).toLowerCase() === target)
}

/** Reads `install.json` from the dedicated JoCode metadata directory if present and valid. */
export function readInstallerManifest(input?: {
  readonly metadataDir?: string
  readonly localAppData?: string
}): InstallerManifestRecord | undefined {
  const dir =
    input?.metadataDir?.trim() ||
    (input?.localAppData?.trim() ? path.join(input.localAppData.trim(), "JoCode") : undefined)
  if (!dir) return
  const metadataFile = path.join(dir, "install.json")
  if (!existsSync(metadataFile)) return
  try {
    const raw = readFileSync(metadataFile, "utf8")
    const decoded = decodeInstallManifest(raw)
    if (decoded._tag === "None") return
    return { ...decoded.value, metadataFile }
  } catch {
    return undefined
  }
}

/** Detects whether JoCode is running as a development checkout (`bun link`/source), user installer, standalone binary, or upstream binary. */
export function detectInstallationKind(input: {
  readonly execPath: string
  readonly realExecPath: string
  readonly argv1?: string
  readonly realArgv1?: string
  readonly local: boolean
  readonly home: string
  readonly pathEnv?: string
  readonly metadataDir?: string
  readonly localAppData?: string
}): InstallationDetection {
  const runtime = path.basename(input.realExecPath, path.extname(input.realExecPath)).toLowerCase()
  const isScriptRuntime = runtime === "bun" || runtime === "node" || runtime === "nodejs"
  const entrypoint = isScriptRuntime
    ? (input.realArgv1 ?? (input.argv1 ? tryRealPath(input.argv1) : undefined))
    : undefined
  const repoRoot = entrypoint ? findRepoRoot(path.dirname(entrypoint)) : undefined

  if (input.local || isScriptRuntime || repoRoot) {
    const bunGlobalCli = path.join(input.home, ".bun", "install", "global", "node_modules", "@opencode", "cli")
    const bunLinkedPkgDir =
      repoRoot && existsSync(bunGlobalCli) && tryRealPath(bunGlobalCli).toLowerCase().startsWith(repoRoot.toLowerCase())
        ? path.join(repoRoot, "packages", "cli")
        : undefined
    return {
      kind: "development",
      runtimeExec: input.realExecPath,
      ...(entrypoint ? { entrypoint } : {}),
      ...(repoRoot ? { repoRoot } : {}),
      ...(bunLinkedPkgDir ? { bunLinkedPkgDir } : {}),
    }
  }

  const normalizedExe = input.realExecPath.toLowerCase()
  const upstreamWinget = /[\\/]winget[\\/]packages[\\/]anomaly\.opencode_/i.test(input.realExecPath)
  const upstreamCurl =
    path.resolve(input.realExecPath).toLowerCase() ===
    path.resolve(input.home, ".opencode", "bin", "opencode.exe").toLowerCase()
  const insideNodeModules = normalizedExe.split(path.sep).includes("node_modules")

  if (upstreamWinget || upstreamCurl) {
    return {
      kind: "upstream-external",
      executable: input.realExecPath,
      reason: upstreamWinget
        ? "Executable sits in an upstream WinGet Anomaly.OpenCode directory."
        : "Executable sits at the legacy upstream ~/.opencode/bin/opencode.exe path.",
    }
  }

  if (insideNodeModules) {
    return {
      kind: "unknown",
      executable: input.realExecPath,
    }
  }

  const installDir = path.dirname(input.realExecPath)
  const onPath = isDirOnPath(installDir, input.pathEnv)
  const manifest = readInstallerManifest({
    metadataDir: input.metadataDir,
    localAppData: input.localAppData,
  })
  if (manifest && path.resolve(manifest.installDir).toLowerCase() === path.resolve(installDir).toLowerCase()) {
    return {
      kind: "user-installer",
      executable: input.realExecPath,
      installDir,
      onPath,
      metadataFile: manifest.metadataFile,
      addedToPath: manifest.addedToPath,
      managedFiles: manifest.managedFiles,
    }
  }

  return {
    kind: "standalone",
    executable: input.realExecPath,
    installDir,
    onPath,
  }
}

export type WindowsUninstallPlan = {
  readonly methodLabel: string
  readonly willRemoveCache: boolean
  readonly cachePath: string
  readonly preservedDataPaths: ReadonlyArray<string>
  readonly preservedRepository?: string
  readonly executablePath?: string
  readonly metadataFile?: string
  readonly onPath: boolean
  readonly warnings: ReadonlyArray<string>
  readonly powershellCommands: ReadonlyArray<string>
  readonly cmdCommands: ReadonlyArray<string>
  readonly optionalDataPowershellCommands: ReadonlyArray<string>
  readonly optionalDataCmdCommands: ReadonlyArray<string>
}

/** Builds a safe, Windows-compatible uninstall plan that preserves user data and source repositories by default. */
export function buildWindowsUninstallPlan(input: {
  readonly install: InstallationDetection
  readonly cacheDir: string
  readonly dataDir: string
  readonly configDir: string
  readonly stateDir: string
  readonly servicesCount?: number
}): WindowsUninstallPlan {
  const preservedDataPaths = [input.configDir, input.dataDir, input.stateDir]
  const optionalDataPowershellCommands = preservedDataPaths.map(
    (dir) => `Remove-Item -LiteralPath ${quotePowerShellLiteral(dir)} -Recurse -Force`,
  )
  const optionalDataCmdCommands = preservedDataPaths.map((dir) => `rmdir /s /q ${quoteCmdArg(dir)}`)

  if (input.install.kind === "development") {
    const unlinkDir =
      input.install.bunLinkedPkgDir ??
      (input.install.repoRoot ? path.join(input.install.repoRoot, "packages", "cli") : undefined)
    const powershellCommands = unlinkDir
      ? [`Push-Location ${quotePowerShellLiteral(unlinkDir)}; bun unlink; Pop-Location`]
      : ["# No global binary to delete; launch JoCode directly from your source checkout."]
    const cmdCommands = unlinkDir
      ? [`pushd ${quoteCmdArg(unlinkDir)} && bun unlink && popd`]
      : ["rem No global binary to delete; launch JoCode directly from your source checkout."]
    return {
      methodLabel: input.install.bunLinkedPkgDir ? "development (bun link)" : "development (source checkout)",
      willRemoveCache: true,
      cachePath: input.cacheDir,
      preservedDataPaths,
      ...(input.install.repoRoot ? { preservedRepository: input.install.repoRoot } : {}),
      onPath: false,
      warnings: ["Your source repository and unrelated Bun global packages are never modified or deleted."],
      powershellCommands,
      cmdCommands,
      optionalDataPowershellCommands,
      optionalDataCmdCommands,
    }
  }

  if (input.install.kind === "user-installer") {
    const installDir = input.install.installDir
    const managedTargets = input.install.managedFiles.map((file) => path.join(installDir, path.basename(file)))
    const psFiles = [...managedTargets, input.install.metadataFile].map((target) => quotePowerShellLiteral(target)).join(", ")
    const cmdDeletes = [...managedTargets, input.install.metadataFile].map((target) => `del /f /q ${quoteCmdArg(target)}`)
    const dirPs = quotePowerShellLiteral(installDir)
    const warnings = [
      input.install.addedToPath
        ? `User PATH includes ${installDir} (added by JoCode installer); run uninstall.ps1 -InstallDir ${dirPs} after exiting to remove only JoCode files and that PATH entry.`
        : `Run uninstall.ps1 -InstallDir ${dirPs} after exiting to remove managed JoCode files cleanly without touching User PATH.`,
    ]
    return {
      methodLabel: "user-level Windows installer",
      willRemoveCache: true,
      cachePath: input.cacheDir,
      preservedDataPaths,
      executablePath: input.install.executable,
      metadataFile: input.install.metadataFile,
      onPath: input.install.onPath,
      warnings,
      powershellCommands: [
        `Remove-Item -LiteralPath ${psFiles} -Force`,
        `if ((Get-ChildItem -LiteralPath ${dirPs} -Force | Measure-Object).Count -eq 0) { Remove-Item -LiteralPath ${dirPs} -Force }`,
      ],
      cmdCommands: cmdDeletes,
      optionalDataPowershellCommands,
      optionalDataCmdCommands,
    }
  }

  if (input.install.kind === "standalone") {
    const exePs = quotePowerShellLiteral(input.install.executable)
    const exeCmd = quoteCmdArg(input.install.executable)
    const dirPs = quotePowerShellLiteral(input.install.installDir)
    const dirCmd = quoteCmdArg(input.install.installDir)
    const powershellCommands = [
      `Remove-Item -LiteralPath ${exePs} -Force`,
      `# Or remove the standalone distribution folder if dedicated: Remove-Item -LiteralPath ${dirPs} -Recurse -Force`,
    ]
    const cmdCommands = [
      `del /f /q ${exeCmd}`,
      `rem Or remove the standalone distribution folder if dedicated: rmdir /s /q ${dirCmd}`,
    ]
    const warnings = input.install.onPath
      ? [
          `If you added ${input.install.installDir} to User PATH, remove that folder from Environment Variables after deleting the executable.`,
        ]
      : []
    return {
      methodLabel: "standalone",
      willRemoveCache: true,
      cachePath: input.cacheDir,
      preservedDataPaths,
      executablePath: input.install.executable,
      onPath: input.install.onPath,
      warnings,
      powershellCommands,
      cmdCommands,
      optionalDataPowershellCommands,
      optionalDataCmdCommands,
    }
  }

  if (input.install.kind === "upstream-external") {
    const warnings = [
      input.install.reason,
      "JoCode will not automatically remove upstream OpenCode binaries (`Anomaly.OpenCode` or `opencode.exe`).",
    ]
    const exePs = quotePowerShellLiteral(input.install.executable)
    const exeCmd = quoteCmdArg(input.install.executable)
    return {
      methodLabel: "external (upstream OpenCode path)",
      willRemoveCache: true,
      cachePath: input.cacheDir,
      preservedDataPaths,
      executablePath: input.install.executable,
      onPath: false,
      warnings,
      powershellCommands: [`# Remove manually only if intended: Remove-Item -LiteralPath ${exePs} -Force`],
      cmdCommands: [`rem Remove manually only if intended: del /f /q ${exeCmd}`],
      optionalDataPowershellCommands,
      optionalDataCmdCommands,
    }
  }

  const exePs = quotePowerShellLiteral(input.install.executable)
  const exeCmd = quoteCmdArg(input.install.executable)
  return {
    methodLabel: "unknown",
    willRemoveCache: true,
    cachePath: input.cacheDir,
    preservedDataPaths,
    executablePath: input.install.executable,
    onPath: false,
    warnings: ["Could not determine installation method automatically. Cache cleanup leaves your executable intact."],
    powershellCommands: [`Remove-Item -LiteralPath ${exePs} -Force`],
    cmdCommands: [`del /f /q ${exeCmd}`],
    optionalDataPowershellCommands,
    optionalDataCmdCommands,
  }
}
