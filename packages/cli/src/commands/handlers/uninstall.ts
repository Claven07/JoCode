import { confirm, intro, log, outro, spinner } from "@clack/prompts"
import { Service } from "@jocode/client/effect/service"
import { Global } from "@jocode/util/global"
import { Effect, FileSystem, Schedule } from "effect"
import path from "node:path"
import { Commands } from "../commands"
import { Runtime } from "../../framework/runtime"
import { ServerConnection } from "../../services/server-connection"
import { RetainedImage } from "../../services/retained-image"
import { buildWindowsUninstallPlan, detectInstallationKind } from "../../services/windows-uninstall"
import { handlePromptErrors, prompt, requireInteractive } from "../../ui/prompt"
import { errorMessage } from "../../util/error"
import { JOCODE_LOCAL } from "../../version"

export default Runtime.handler(
  Commands.commands.uninstall,
  Effect.fn("cli.uninstall")(function* (input) {
    intro("Uninstall JoCode")
    const fs = yield* FileSystem.FileSystem
    const global = yield* Global.Service

    const realExecPath = yield* fs.realPath(process.execPath).pipe(Effect.orElseSucceed(() => path.resolve(process.execPath)))
    const rawArgv1 = process.argv[1]
    const realArgv1 = rawArgv1
      ? yield* fs.realPath(rawArgv1).pipe(Effect.orElseSucceed(() => path.resolve(rawArgv1)))
      : undefined

    const install = detectInstallationKind({
      execPath: process.execPath,
      realExecPath,
      argv1: rawArgv1,
      realArgv1,
      local: JOCODE_LOCAL,
      home: global.home,
      pathEnv: process.env.PATH,
      metadataDir: process.env.JOCODE_INSTALL_METADATA_DIR,
      localAppData: process.env.LOCALAPPDATA,
    })

    // Data, config, and state hold sessions, credentials, settings, and prompt history; uninstall only removes the cache.
    // All channels share the cache. Stop background services before deleting it.
    // Read registrations directly: ServiceConfig.options() can migrate files even during a dry run.
    const services = (yield* fs.exists(global.state))
      ? (yield* fs.readDirectory(global.state)).filter((name) => /^service(?:-.*)?\.json$/.test(name))
      : []

    const plan = buildWindowsUninstallPlan({
      install,
      cacheDir: global.cache,
      dataDir: global.data,
      configDir: global.config,
      stateDir: global.state,
      servicesCount: services.length,
    })

    const isWindows = process.platform === "win32"
    const shell = !isWindows && install.kind === "standalone" ? yield* shellConfigs(global.home, realExecPath) : []

    log.info(`Installation method: ${plan.methodLabel}`)
    if (plan.executablePath) log.info(`Executable: ${plan.executablePath}`)
    if (plan.metadataFile) log.info(`Installer metadata: ${plan.metadataFile}`)
    if (plan.preservedRepository) log.info(`Repository (preserved): ${plan.preservedRepository}`)

    log.message("The following cache and runtime items will be cleaned up:")
    if (yield* fs.exists(global.cache)) log.info(`  Cache: ${global.cache}`)
    services.forEach((name) =>
      log.info(`  Stop background service and persistent terminals: ${path.join(global.state, name)}`),
    )
    shell.forEach((file) => log.info(`  Shell PATH: ${file}`))

    log.message("The following user data directories are preserved by default:")
    plan.preservedDataPaths.forEach((dir) => log.info(`  Preserved: ${dir}`))

    if (isWindows) {
      for (const warning of plan.warnings) log.warn(warning)
      log.message("Windows removal commands (after exiting JoCode):")
      plan.powershellCommands.forEach((cmd) => log.info(`  PowerShell: ${cmd}`))
      plan.cmdCommands.forEach((cmd) => log.info(`  CMD:        ${cmd}`))
      log.message("Optional user-data removal (ONLY run if you want to erase config, credentials, and sessions):")
      plan.optionalDataPowershellCommands.forEach((cmd) => log.info(`  PowerShell: ${cmd}`))
      plan.optionalDataCmdCommands.forEach((cmd) => log.info(`  CMD:        ${cmd}`))
    }

    if (input.dryRun) {
      log.warn("Dry run - no changes made")
      outro("Done")
      return
    }
    if (!input.force) {
      yield* requireInteractive("Use --force to uninstall without an interactive terminal, or --dry-run to preview.")
      const accepted = yield* prompt(() =>
        confirm({ message: "Stop services and clear JoCode cache (user data will be preserved)?", initialValue: false }),
      )
      if (!accepted) {
        outro("Cancelled")
        return
      }
    }

    const progress = spinner()
    if (services.length) {
      progress.start("Stopping background services...")
      yield* Effect.forEach(services, (name) =>
        Effect.gen(function* () {
          const options = { file: path.join(global.state, name) }
          yield* ServerConnection.shutdownPersistentPty(options).pipe(Effect.ignore)
          yield* Service.stop(options)
        }),
      ).pipe(
        Effect.tap(() => Effect.sync(() => progress.stop("Background services stopped"))),
        Effect.tapCause(() => Effect.sync(() => progress.stop("Failed to stop background services", 1))),
      )
    }

    // Links that keep an older executable replaceable may still run; move them so the cache can go.
    if (isWindows) yield* RetainedImage.relocate(global.cache, global.tmp)
    const errors: string[] = []
    progress.start("Removing Cache...")
    yield* fs.remove(global.cache, { recursive: true, force: true }).pipe(
      // Windows reports a terminated service as gone before it releases its file handles,
      // so the first removal can race that teardown.
      Effect.retry({
        while: (error) => isWindows && error.reason._tag === "Busy",
        schedule: Schedule.max([Schedule.spaced("250 millis"), Schedule.recurs(40)]),
      }),
      Effect.tap(() => Effect.sync(() => progress.stop("Removed Cache"))),
      Effect.catch((error) =>
        Effect.sync(() => {
          progress.stop("Failed to remove Cache", 1)
          errors.push(`Cache: ${errorMessage(error)}`)
        }),
      ),
    )
    yield* Effect.forEach(shell, (file) =>
      fs.readFileString(file).pipe(
        Effect.flatMap((content) => fs.writeFileString(file, cleanShellConfig(content))),
        Effect.catch((error) => Effect.sync(() => errors.push(`Shell config ${file}: ${errorMessage(error)}`))),
      ),
    )

    if (!isWindows && install.kind === "standalone") {
      log.message("To finish removing the binary, run:")
      log.info(`  rm '${realExecPath.replaceAll("'", "'\\''")}'`)
    }
    if (errors.length) yield* Effect.fail(new Error(errors.join("\n")))
    outro("Done")
  }, handlePromptErrors),
)

const shellConfigs = Effect.fnUntraced(function* (home: string, executablePath: string) {
  const fs = yield* FileSystem.FileSystem
  const bin = path.dirname(executablePath)
  const dirEntries = yield* fs.readDirectory(bin).pipe(Effect.orElseSucceed(() => [] as string[]))
  if (dirEntries.some((name) => name !== path.basename(executablePath))) return []
  const xdg = process.env.XDG_CONFIG_HOME || path.join(home, ".config")
  const zsh = process.env.ZDOTDIR || home
  const candidates: Record<string, string[]> = {
    fish: [path.join(home, ".config/fish/config.fish"), path.join(xdg, "fish/config.fish")],
    zsh: [
      path.join(zsh, ".zshrc"),
      path.join(zsh, ".zshenv"),
      path.join(xdg, "zsh/.zshrc"),
      path.join(xdg, "zsh/.zshenv"),
    ],
    bash: [
      path.join(home, ".bashrc"),
      path.join(home, ".bash_profile"),
      path.join(home, ".profile"),
      path.join(xdg, "bash/.bashrc"),
      path.join(xdg, "bash/.bash_profile"),
    ],
    ash: [path.join(home, ".ashrc"), path.join(home, ".profile")],
    sh: [path.join(home, ".ashrc"), path.join(home, ".profile")],
  }
  const files = [...new Set(candidates[path.basename(process.env.SHELL || "bash")] ?? candidates.bash)]
  return yield* Effect.filter(files, (file) =>
    fs.readFileString(file).pipe(
      Effect.map((content) => cleanShellConfig(content) !== content),
      Effect.orElseSucceed(() => false),
    ),
  )
})

function cleanShellConfig(content: string) {
  const lines = content.split("\n")
  const entry = (line: string) =>
    /^(?:export PATH=|fish_add_path\s)/.test(line.trim()) && /\.(?:jocode|opencode)[\\/]bin/.test(line)
  return lines
    .filter(
      (line, index) =>
        !entry(line) && !(["# jocode", "# opencode"].includes(line.trim()) && entry(lines[index + 1] ?? "")),
    )
    .join("\n")
}
