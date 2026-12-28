import path from "path"
import fs from "fs"
import os from "os"
import { Context, Effect, Layer } from "effect"
// XDG on runtimes with a home directory; one tmp-rooted directory on workerd.
// The variants resolve through the `workerd` bundle condition, like the
// native-module stubs, so no runtime sniffing happens here.
import { roots } from "#global-roots"
import { Flock } from "./flock.js"
import { makeGlobalNode } from "./effect/app-node.js"

const { data, cache, config, state, tmp } = roots("jocode")
const legacy = roots("opencode")

const paths = {
  get home() {
    return process.env.JOCODE_TEST_HOME ?? process.env.OPENCODE_TEST_HOME ?? os.homedir()
  },
  data,
  legacyData: legacy.data,
  bin: path.join(cache, "bin"),
  log: path.join(data, "log"),
  repos: path.join(data, "repos"),
  cache,
  // OpenCode's variable only says where OpenCode keeps its config. It never moves JoCode's own, which holds the
  // service password and remote access settings.
  config: process.env.JOCODE_CONFIG_DIR ?? config,
  legacyConfig: process.env.OPENCODE_CONFIG_DIR ?? legacy.config,
  state,
  legacyState: legacy.state,
  tmp,
}

export const Path = paths

/** Reads the JoCode environment key first and the former OpenCode key as a compatibility fallback. */
export function env(name: string) {
  return process.env[`JOCODE_${name}`] ?? process.env[`OPENCODE_${name}`]
}

Flock.setGlobal({ state })

export class Service extends Context.Service<Service, Interface>()("@jocode/Global") {}

export interface Interface {
  readonly home: string
  readonly data: string
  readonly legacyData?: string
  readonly cache: string
  readonly config: string
  readonly legacyConfig?: string
  readonly state: string
  readonly legacyState?: string
  readonly tmp: string
  readonly bin: string
  readonly log: string
  readonly repos: string
}

export function make(input: Partial<Interface> = {}): Interface {
  // The acquired service canonicalizes default tmp; use it instead of Path.tmp for path comparisons.
  return {
    home: Path.home,
    data: Path.data,
    legacyData: input.data ? undefined : Path.legacyData,
    cache: Path.cache,
    config: Path.config,
    legacyConfig: input.config ? input.legacyConfig : Path.legacyConfig,
    state: Path.state,
    legacyState: input.state ? input.legacyState : Path.legacyState,
    tmp: input.tmp ?? Path.tmp,
    bin: Path.bin,
    log: Path.log,
    repos: Path.repos,
    ...input,
  }
}

const acquire = (input: Partial<Interface>) =>
  Effect.gen(function* () {
    const service = Service.of(make(input))
    yield* Effect.promise(() =>
      Promise.all(
        [service.data, service.config, service.state, service.log, service.bin, service.repos, service.tmp].map(
          (directory) => fs.promises.mkdir(directory, { recursive: true }),
        ),
      ),
    )
    const canonicalTmp = yield* Effect.promise(() => fs.promises.realpath(service.tmp))
    return Service.of({ ...service, tmp: input.tmp ?? canonicalTmp })
  })

const layer = Layer.effect(
  Service,
  Effect.suspend(() => acquire({ config: Path.config })),
)

export const node = makeGlobalNode({ service: Service, layer: layer, deps: [] })

export const layerWith = (input: Partial<Interface>) => Layer.effect(Service, acquire(input))

export * as Global from "./global.js"
