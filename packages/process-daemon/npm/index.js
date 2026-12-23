import { createRequire } from "node:module"
import path from "node:path"
import { existsSync } from "node:fs"

const require = createRequire(import.meta.url)
const supported = process.platform === "darwin" || process.platform === "linux" || process.platform === "win32"
const arch = process.arch === "arm64" || process.arch === "x64" ? process.arch : undefined
const libc = process.platform === "linux" ? (process.report.getReport().header.glibcVersionRuntime ? "gnu" : "musl") : ""
const suffix = [process.platform, arch, libc].filter(Boolean).join("-")

const nativeBin = supported && arch ? nativePackageBin(suffix) : undefined
const primaryBinary = nativeBin && path.join(nativeBin, process.platform === "win32" ? "jocode-pty.exe" : "jocode-pty")
const legacyBinary = nativeBin && path.join(nativeBin, process.platform === "win32" ? "opencode-pty.exe" : "opencode-pty")

export const binaryPath = primaryBinary && (existsSync(primaryBinary) ? primaryBinary : legacyBinary)

function nativePackageBin(suffix) {
  try {
    return path.join(path.dirname(require.resolve(`@jocode/pty-${suffix}/package.json`)), "bin")
  } catch (error) {
    if (error?.code === "MODULE_NOT_FOUND" || error?.code === "ERR_MODULE_NOT_FOUND") return undefined
    throw error
  }
}
