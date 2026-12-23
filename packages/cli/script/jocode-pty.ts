import { createHash } from "node:crypto"
import { existsSync } from "node:fs"
import { readFile } from "node:fs/promises"
import { createRequire } from "node:module"
import path from "node:path"

export type JoCodePtyAsset = {
  readonly source: string
  readonly version: string
  readonly sha256: string
}

type Target = {
  readonly platform: string
  readonly arch: string
  readonly libc?: "glibc" | "musl"
}

const core = createRequire(path.resolve(import.meta.dirname, "../../core/package.json"))
const pty = createRequire(core.resolve("@jocode/pty/package.json"))

export async function resolveJoCodePty(target: Target): Promise<JoCodePtyAsset | undefined> {
  if (target.platform !== "darwin" && target.platform !== "linux" && target.platform !== "win32") return undefined
  if (target.arch !== "arm64" && target.arch !== "x64") return undefined

  const suffix = [target.platform, target.arch, target.platform === "linux" ? (target.libc ?? "glibc") : undefined]
    .filter(Boolean)
    .map((value) => (value === "glibc" ? "gnu" : value))
    .join("-")
  const name = `@jocode/pty-${suffix}`
  const local = process.env.JOCODE_PTY_BIN ?? process.env.OPENCODE_PTY_BIN
  if (local && (target.platform !== process.platform || target.arch !== process.arch))
    throw new Error("JOCODE_PTY_BIN can only be embedded in a build for the current platform and architecture")
  // Platform binaries are optional; cross-target builds must still work before every target package is published.
  const packagePath = local
    ? undefined
    : (() => {
        try {
          return pty.resolve(`${name}/package.json`)
        } catch (error) {
          if (
            error instanceof Error &&
            "code" in error &&
            (error.code === "MODULE_NOT_FOUND" || error.code === "ERR_MODULE_NOT_FOUND")
          )
            return undefined
          throw error
        }
      })()
  if (!local && !packagePath) return undefined
  const directory = packagePath ? path.dirname(packagePath) : undefined
  const binary = target.platform === "win32" ? "jocode-pty.exe" : "jocode-pty"
  const legacy = target.platform === "win32" ? "opencode-pty.exe" : "opencode-pty"
  const primary = directory && path.join(directory, "bin", binary)
  const source = local ? path.resolve(local) : primary && existsSync(primary) ? primary : path.join(directory ?? "", "bin", legacy)
  const manifest: unknown = local ? { version: "local" } : JSON.parse(await readFile(packagePath!, "utf8"))
  if (!manifest || typeof manifest !== "object" || !("version" in manifest) || typeof manifest.version !== "string")
    throw new Error(`Invalid package metadata for ${name}`)

  return {
    source,
    version: manifest.version,
    sha256: createHash("sha256")
      .update(await readFile(source))
      .digest("hex"),
  }
}
