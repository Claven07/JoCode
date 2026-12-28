import path from "node:path"
import { readFile } from "node:fs/promises"
import { createRequire } from "node:module"
import { defineConfig, type Plugin, type UserConfig } from "vite"
import solid from "vite-plugin-solid"
import { nodeExecArgv, nodeTarget, type NodeTarget, photonWasmAsset } from "./src/node/target"
import { verifySimulationGraph } from "./script/verify-artifact"

const dir = import.meta.dirname

function rawTextPlugin(modelsSnapshot?: string): Plugin {
  return {
    name: "jocode:raw-text",
    // "pre" is load-bearing for .txt: Vite's built-in asset plugin claims
    // known asset types (.txt among them) ahead of normal-priority plugins,
    // replacing the import with an asset URL string instead of the content.
    // .md only ever worked without it because .md is not a known asset type.
    enforce: "pre",
    async load(id) {
      if (modelsSnapshot && /models-dev[/\\]bundled\.[jt]s$/.test(id)) return modelsSnapshot
      if (!id.endsWith(".md") && !id.endsWith(".txt")) return
      return `export default ${JSON.stringify(await readFile(id, "utf8"))}`
    },
  }
}

/** The web UI archive's SEA asset key. The prelude leaves it in place, and the server reads it from SEA memory. */
export const appArchiveAsset = "app-archive.bin"

function appAssetsPlugin(): Plugin {
  return {
    name: "jocode:app-assets",
    resolveId(id) {
      if (id === "virtual:jocode-app-assets") return "\0virtual:jocode-app-assets"
    },
    load(id) {
      if (id !== "\0virtual:jocode-app-assets") return
      return `import { readFileSync } from "node:fs"
import path from "node:path"
import { getRawAsset, isSea } from "node:sea"
export default () =>
  isSea()
    ? new Uint8Array(getRawAsset(${JSON.stringify(appArchiveAsset)}))
    : readFileSync(path.join(process.env.JOCODE_NODE_ASSETS_DIR ?? process.env.OPENCODE_NODE_ASSETS_DIR, ${JSON.stringify(appArchiveAsset)}))`
    },
  }
}

function runtimeRequirePlugin(): Plugin {
  return {
    name: "jocode:runtime-require",
    enforce: "pre",
    transform(code, id) {
      if (!id.endsWith("turndown/lib/turndown.es.js")) return
      const transformed = code.replace("    var domino = require('@mixmark-io/domino');", "")
      if (transformed === code) this.error("Failed to rewrite Turndown's Domino require")
      return `import domino from "@mixmark-io/domino"\n${transformed}`
    },
  }
}

/** Hands the bundled modules to the build script, for the third-party notices. */
function bundledModulesPlugin(collect: (modules: readonly string[]) => void): Plugin {
  return {
    name: "jocode:bundled-modules",
    generateBundle(_, bundle) {
      collect(
        Object.values(bundle).flatMap((output) =>
          output.type === "chunk"
            ? Object.entries(output.modules)
                .filter(([, module]) => module.renderedLength > 0)
                .map(([id]) => id)
            : [],
        ),
      )
    },
  }
}

function simulationGraphPlugin(): Plugin {
  return {
    name: "jocode:simulation-graph",
    generateBundle() {
      verifySimulationGraph(this.getModuleIds())
    },
  }
}

function fffNodePlugin(): Plugin {
  return {
    name: "jocode:fff-node",
    enforce: "pre",
    transform(code, id) {
      const normalized = id.replaceAll("\\", "/")
      if (normalized.endsWith("/ffi-rs/index.js")) {
        const start = code.indexOf("if (!nativeBinding) {")
        if (start === -1) this.error("Failed to rewrite ffi-rs native binding loader")
        return `const unavailable = () => { throw new Error("ffi-rs native binding unavailable") }
const nativeBinding = globalThis.__JOCODE_FFF_FFI ?? globalThis.__OPENCODE_FFF_FFI ?? {
  DataType: new Proxy({}, { get: (target, key) => target[key] ?? key }),
  PointerType: {},
  FFITypeTag: {},
  open: unavailable,
  close: unavailable,
  load: unavailable,
  isNullPointer: unavailable,
  createPointer: unavailable,
  restorePointer: unavailable,
  unwrapPointer: unavailable,
  wrapPointer: unavailable,
  freePointer: unavailable,
}
const loadError = undefined
${code.slice(start)}`
      }
      if (!normalized.endsWith("/fff-node/dist/src/binary.js")) return
      const transformed = code.replace(
        "export function findBinary() {",
        "export function findBinary() { if (process.env.FFF_BINARY_PATH) return process.env.FFF_BINARY_PATH;",
      )
      if (transformed === code) this.error("Failed to rewrite FFF binary loader")
      return transformed
    },
  }
}

const resolve = {
  alias: [
    { find: /^solid-js\/store$/, replacement: "solid-js/store/dist/store.js" },
    { find: /^solid-js$/, replacement: "solid-js/dist/solid.js" },
    {
      find: /^ws$/,
      replacement: path.join(path.dirname(createRequire(import.meta.url).resolve("ws/package.json")), "wrapper.mjs"),
    },
  ],
  conditions: ["node"],
}

const output = (entryFileNames: string, banner?: string) => ({
  format: "esm" as const,
  entryFileNames,
  inlineDynamicImports: true,
  banner,
})

function nodePrelude(input: NodeBuildInput) {
  const nodePtySpawnHelper =
    input.target.platform === "darwin"
      ? `${input.target.nodePtyPackage}/prebuilds/darwin-${input.target.arch}/spawn-helper`
      : undefined
  const jocodePtyAsset = input.target.jocodePtyAsset
  const promiseModule = `const sdk = globalThis[Symbol.for("jocode.plugin.v2.promise")] ?? globalThis[Symbol.for("opencode.plugin.v2.promise")]
if (!sdk) throw new Error("JoCode Promise plugin SDK is unavailable")
export const Agent = sdk.Agent
export const Command = sdk.Command
export const Connection = sdk.Connection
export const Credential = sdk.Credential
export const Integration = sdk.Integration
export const Model = sdk.Model
export const Plugin = sdk.Plugin
export const Provider = sdk.Provider
export const Reference = sdk.Reference
export const Skill = sdk.Skill`
  const effectModule = promiseModule
    .replace("jocode.plugin.v2.promise", "jocode.plugin.v2.effect")
    .replace("opencode.plugin.v2.promise", "opencode.plugin.v2.effect")
    .replace("Promise plugin", "Effect plugin")
  const promisePluginModule = `const sdk = globalThis[Symbol.for("jocode.plugin.v2.promise")] ?? globalThis[Symbol.for("opencode.plugin.v2.promise")]
if (!sdk) throw new Error("JoCode Promise plugin SDK is unavailable")
export const define = sdk.Plugin.define`
  const effectPluginModule = promisePluginModule
    .replace("jocode.plugin.v2.promise", "jocode.plugin.v2.effect")
    .replace("opencode.plugin.v2.promise", "opencode.plugin.v2.effect")
    .replace("Promise plugin", "Effect plugin")
  const promiseToolModule = `export {}`
  const effectToolModule = `const sdk = globalThis[Symbol.for("jocode.plugin.v2.effect")] ?? globalThis[Symbol.for("opencode.plugin.v2.effect")]
if (!sdk) throw new Error("JoCode Effect plugin SDK is unavailable")
export const Error = sdk.Tool.Error
`
  return `#!/usr/bin/env -S node ${nodeExecArgv.join(" ")}
import __cjs_mod__ from "node:module"
import { chmodSync as __ocChmod, existsSync as __ocExists, lstatSync as __ocLstat, mkdirSync as __ocMkdir, renameSync as __ocRename, rmSync as __ocRm, writeFileSync as __ocWrite } from "node:fs"
import { tmpdir as __ocTmpdir } from "node:os"
import __ocPath from "node:path"
import { getAssetKeys as __ocAssetKeys, getRawAsset as __ocRawAsset, isSea as __ocIsSea } from "node:sea"
import { fileURLToPath as __ocFileURLToPath } from "node:url"
const __filename = import.meta.filename
const __dirname = import.meta.dirname
const require = __cjs_mod__.createRequire(import.meta.url)
const __ocPluginModules = ${JSON.stringify({
    "@jocode/plugin": "jocode:plugin-v2",
    "@jocode/plugin/promise/plugin": "jocode:plugin-promise-plugin",
    "@jocode/plugin/promise/tool": "jocode:plugin-promise-tool",
    "@jocode/plugin/effect": "jocode:plugin-v2-effect",
    "@jocode/plugin/effect/plugin": "jocode:plugin-v2-effect-plugin",
    "@jocode/plugin/effect/tool": "jocode:plugin-v2-effect-tool",
  })}
const __ocPluginSources = ${JSON.stringify({
    "jocode:plugin-v2": promiseModule,
    "jocode:plugin-promise-plugin": promisePluginModule,
    "jocode:plugin-promise-tool": promiseToolModule,
    "jocode:plugin-v2-effect": effectModule,
    "jocode:plugin-v2-effect-plugin": effectPluginModule,
    "jocode:plugin-v2-effect-tool": effectToolModule,
  })}
__cjs_mod__.registerHooks({
  resolve(__ocSpecifier, __ocContext, __ocNextResolve) {
    const __ocUrl = __ocPluginModules[__ocSpecifier]
    return __ocUrl ? { url: __ocUrl, shortCircuit: true } : __ocNextResolve(__ocSpecifier, __ocContext)
  },
  load(__ocUrl, __ocContext, __ocNextLoad) {
    const __ocSource = __ocPluginSources[__ocUrl]
    return __ocSource
      ? { format: "module", source: __ocSource, shortCircuit: true }
      : __ocNextLoad(__ocUrl, __ocContext)
  },
})
const __ocUid = typeof process.getuid === "function" ? process.getuid() : undefined
const __ocCacheRoot = __ocPath.join(__ocTmpdir(), \`jocode-node-\${__ocUid ?? "user"}\`)
if (__ocIsSea()) {
  try {
    __ocMkdir(__ocCacheRoot, { mode: 0o700 })
  } catch (__ocError) {
    if (!__ocExists(__ocCacheRoot)) throw __ocError
  }
  const __ocCacheInfo = __ocLstat(__ocCacheRoot)
  if (!__ocCacheInfo.isDirectory() || __ocCacheInfo.isSymbolicLink()) throw new Error("Unsafe Node asset cache path")
  if (__ocUid !== undefined && __ocCacheInfo.uid !== __ocUid) throw new Error("Node asset cache is owned by another user")
  if (__ocUid !== undefined) __ocChmod(__ocCacheRoot, 0o700)
}
const __ocAssetRoot = __ocIsSea()
  ? __ocPath.join(__ocCacheRoot, ${JSON.stringify(`${input.assetHash}-${input.target.platform}-${input.target.arch}`)})
  : __ocFileURLToPath(new URL("./assets/", import.meta.url))
const __joPersistentPty = ${JSON.stringify(jocodePtyAsset)}
if (__ocIsSea()) {
  const __ocPtySpawnHelper = ${JSON.stringify(nodePtySpawnHelper)}
  for (const __ocKey of __ocAssetKeys()) {
    if (__ocKey === ${JSON.stringify(appArchiveAsset)}) continue
    const __ocTarget = __ocPath.join(__ocAssetRoot, __ocKey)
    if (__ocExists(__ocTarget)) continue
    __ocMkdir(__ocPath.dirname(__ocTarget), { recursive: true })
    const __ocTemporary = \`${"${__ocTarget}"}.${"${process.pid}"}.${"${crypto.randomUUID()}"}.tmp\`
    __ocWrite(__ocTemporary, new Uint8Array(__ocRawAsset(__ocKey)))
    if (
      (__ocKey === __ocPtySpawnHelper || __ocKey === __ocPersistentPty || __ocKey === ${JSON.stringify(input.target.ripgrepAsset)}) &&
      process.platform !== "win32"
    )
      __ocChmod(__ocTemporary, 0o755)
    try {
      __ocRename(__ocTemporary, __ocTarget)
    } catch (__ocError) {
      __ocRm(__ocTemporary, { force: true })
      if (!__ocExists(__ocTarget)) throw __ocError
    }
  }
}
process.env.JOCODE_NODE_ASSETS_DIR = __ocAssetRoot
process.env.OPENCODE_NODE_ASSETS_DIR = __ocAssetRoot
process.env.OTUI_ASSET_ROOT = __ocAssetRoot
process.env.JOCODE_NODE_PTY_PATH = __ocPath.join(__ocAssetRoot, ${JSON.stringify(input.target.nodePtyEntryAsset)})
process.env.OPENCODE_NODE_PTY_PATH = process.env.JOCODE_NODE_PTY_PATH
process.env.JOCODE_PARCEL_WATCHER_PATH = __ocPath.join(__ocAssetRoot, ${JSON.stringify(input.target.parcelWatcherAsset)})
process.env.OPENCODE_PARCEL_WATCHER_PATH = process.env.JOCODE_PARCEL_WATCHER_PATH
process.env.JOCODE_PHOTON_WASM_PATH = __ocPath.join(__ocAssetRoot, ${JSON.stringify(photonWasmAsset)})
process.env.OPENCODE_PHOTON_WASM_PATH = process.env.JOCODE_PHOTON_WASM_PATH
process.env.FFF_BINARY_PATH = __ocPath.join(__ocAssetRoot, ${JSON.stringify(input.target.fffAsset)})
process.env.JOCODE_FFF_FFI_PATH = __ocPath.join(__ocAssetRoot, ${JSON.stringify(input.target.fffFfiAsset)})
process.env.OPENCODE_FFF_FFI_PATH = process.env.JOCODE_FFF_FFI_PATH
process.env.JOCODE_RIPGREP_PATH = __ocPath.join(__ocAssetRoot, ${JSON.stringify(input.target.ripgrepAsset)})
process.env.OPENCODE_RIPGREP_PATH = process.env.JOCODE_RIPGREP_PATH
if (__joPersistentPty && !process.env.JOCODE_PTY_BIN) process.env.JOCODE_PTY_BIN = __ocPath.join(__ocAssetRoot, __joPersistentPty)
try {
  globalThis.__JOCODE_FFF_FFI = require(process.env.JOCODE_FFF_FFI_PATH)
  globalThis.__OPENCODE_FFF_FFI = globalThis.__JOCODE_FFF_FFI
} catch {}
globalThis.__JOCODE_PHOTON_WASM_PATH = process.env.JOCODE_PHOTON_WASM_PATH
globalThis.__OPENCODE_PHOTON_WASM_PATH = globalThis.__JOCODE_PHOTON_WASM_PATH
if (process.platform === "linux") process.env.OPENTUI_LIBC = "glibc"`
}

export type NodeBuildInput = {
  readonly version: string
  readonly channel: string
  readonly highlights?: string
  readonly modelsSnapshot?: string
  readonly assetHash: string
  readonly target: NodeTarget
  readonly onModules?: (modules: readonly string[]) => void
}

export function mainConfig(input: NodeBuildInput): UserConfig {
  return defineConfig({
    root: dir,
    plugins: [
      appAssetsPlugin(),
      rawTextPlugin(input.modelsSnapshot),
      runtimeRequirePlugin(),
      fffNodePlugin(),
      simulationGraphPlugin(),
      ...(input.onModules ? [bundledModulesPlugin(input.onModules)] : []),
      solid({
        solid: {
          generate: "universal",
          moduleName: "@opentui/solid",
        },
      }),
    ],
    resolve,
    esbuild: { jsx: "automatic" },
    define: {
      JOCODE_VERSION: JSON.stringify(input.version),
      JOCODE_CLI_NAME: JSON.stringify("jocode-node"),
      JOCODE_CHANNEL: JSON.stringify(input.channel),
      JOCODE_ARTIFACT: JSON.stringify("cli-node"),
      ...(input.highlights ? { JOCODE_RELEASE_HIGHLIGHTS: JSON.stringify(input.highlights) } : {}),
      JOCODE_LIBC: input.target.platform === "linux" ? JSON.stringify("glibc") : "undefined",
      FFF_LIBC: input.target.platform === "linux" ? JSON.stringify("gnu") : "undefined",
      "process.env.WS_NO_BUFFER_UTIL": JSON.stringify("1"),
    },
    ssr: { noExternal: true },
    build: {
      ssr: "src/node/index.ts",
      target: "node26",
      outDir: "dist-node",
      emptyOutDir: false,
      minify: true,
      rollupOptions: {
        output: output("jocode.mjs", nodePrelude(input)),
      },
    },
  })
}

export default mainConfig({
  version: process.env.JOCODE_VERSION ?? "local",
  channel: process.env.JOCODE_CHANNEL ?? "local",
  assetHash: "local",
  target: nodeTarget(process.platform, process.arch),
})
