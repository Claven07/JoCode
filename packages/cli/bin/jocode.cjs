#!/usr/bin/env node

const childProcess = require("child_process")
const fs = require("fs")
const os = require("os")
const path = require("path")

const forwardedSignals =
  process.platform === "win32" ? ["SIGINT", "SIGTERM", "SIGHUP"] : ["SIGINT", "SIGTERM", "SIGHUP", "SIGUSR1"]

function run(target, args) {
  // Spawn without overriding cwd so JoCode always inherits the caller's working directory.
  const child = childProcess.spawn(target, args, { stdio: "inherit" })
  child.on("error", (error) => {
    console.error(error.message)
    process.exit(1)
  })
  const forwarders = {}
  for (const signal of forwardedSignals) {
    forwarders[signal] = () => {
      try {
        child.kill(signal)
      } catch {}
    }
    process.on(signal, forwarders[signal])
  }
  child.on("exit", (code, signal) => {
    for (const forwardedSignal of forwardedSignals) process.removeListener(forwardedSignal, forwarders[forwardedSignal])
    if (signal) return process.kill(process.pid, signal)
    process.exit(typeof code === "number" ? code : 0)
  })
}

const scriptDir = path.dirname(fs.realpathSync(__filename))
const cliRoot = path.dirname(scriptDir)
const envPath = process.env.JOCODE_BIN_PATH || process.env.OPENCODE_BIN_PATH
const platform = { darwin: "darwin", linux: "linux", win32: "windows" }[os.platform()] || os.platform()
const arch = { x64: "x64", arm64: "arm64", arm: "arm" }[os.arch()] || os.arch()
const base = `@jocode/cli-${platform}-${arch}`
const binaries = platform === "windows" ? ["jocode.exe", "opencode.exe"] : ["jocode", "opencode"]
const cached = path.join(scriptDir, ".jocode")
const legacyCached = path.join(scriptDir, ".opencode")

function findBinary(startDir) {
  let current = startDir
  for (;;) {
    const modules = path.join(current, "node_modules")
    if (fs.existsSync(modules)) {
      for (const name of [base, `${base}-baseline`]) {
        for (const binary of binaries) {
          const candidate = path.join(modules, name, "bin", binary)
          if (fs.existsSync(candidate)) return candidate
        }
      }
    }
    const parent = path.dirname(current)
    if (parent === current) return
    current = parent
  }
}

function findBun() {
  if (process.env.BUN) return process.env.BUN
  const name = process.platform === "win32" ? "bun.exe" : "bun"
  const local = path.join(os.homedir(), ".bun", "bin", name)
  if (fs.existsSync(local)) return local
  return name
}

const resolved = envPath || (fs.existsSync(cached) ? cached : fs.existsSync(legacyCached) ? legacyCached : findBinary(scriptDir))
if (resolved) {
  run(resolved, process.argv.slice(2))
} else {
  const sourceEntry = path.join(cliRoot, "src", "index.ts")
  const solidPreload = path.join(cliRoot, "node_modules", "@opentui", "solid", "scripts", "preload.js")
  if (!fs.existsSync(sourceEntry)) {
    console.error("Failed to locate a compiled JoCode binary or source entrypoint.")
    process.exit(1)
  }
  const sourceArgs = fs.existsSync(solidPreload)
    ? [`--preload=${solidPreload}`, sourceEntry, ...process.argv.slice(2)]
    : [sourceEntry, ...process.argv.slice(2)]
  run(findBun(), sourceArgs)
}
