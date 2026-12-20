export * as Provider from "./provider.js"

import { Context, Effect, Layer, Option, Schema, Stream, Struct } from "effect"
import { Provider } from "@jocode/schema/provider"
import { Model } from "@jocode/schema/model"
import { makeLocationNode } from "@jocode/util/effect/app-node"
import { HttpTimeout } from "@jocode/ai/effect"
import type { ProviderPackage } from "@jocode/ai/internal"
import { Npm } from "@jocode/util/npm"
import type { DeepMutable } from "./schema.js"
import { importModule, resolveModule } from "@jocode/util/runtime-import"
import { Bus } from "./bus.js"
import { Integration } from "./integration.js"
import { State } from "./state.js"
import { IntegrationConnection } from "./integration/connection.js"
import { Credential } from "@jocode/schema/credential"
import { Location } from "./location.js"
import { freeze } from "immer"
import { AISDKNative } from "./aisdk-native.js"

export { AISDK_PREFIX, aisdk, isAISDK, mergeHeaders, mergeOverlay, packageName } from "./aisdk-native.js"

export const ID = Provider.ID
export type ID = typeof ID.Type

export class LoadError extends Schema.TaggedError<LoadError>()("Provider.LoadError", {
  package: Schema.String,
  cause: Schema.Defect(),
}) {}

const packages = new Map<string, Promise<unknown>>()
const builtins = new Map<string, () => Promise<unknown>>([
  ["@jocode/ai/providers/alibaba", () => import("@jocode/ai/providers/alibaba")],
  ["@jocode/ai/providers/alibaba/chat", () => import("@jocode/ai/providers/alibaba/chat")],
  ["@jocode/ai/providers/alibaba/messages", () => import("@jocode/ai/providers/alibaba/messages")],
  ["@jocode/ai/providers/alibaba/responses", () => import("@jocode/ai/providers/alibaba/responses")],
  ["@jocode/ai/providers/alibaba/images", () => import("@jocode/ai/providers/alibaba/images")],
  ["@jocode/ai/providers/alibaba/embeddings", () => import("@jocode/ai/providers/alibaba/embeddings")],
  ["@jocode/ai/providers/amazon-bedrock", () => import("@jocode/ai/providers/amazon-bedrock")],
  ["@jocode/ai/providers/amazon-bedrock/mantle", () => import("@jocode/ai/providers/amazon-bedrock/mantle")],
  [
    "@jocode/ai/providers/amazon-bedrock/mantle/chat",
    () => import("@jocode/ai/providers/amazon-bedrock/mantle/chat"),
  ],
  [
    "@jocode/ai/providers/amazon-bedrock/mantle/messages",
    () => import("@jocode/ai/providers/amazon-bedrock/mantle/messages"),
  ],
  [
    "@jocode/ai/providers/amazon-bedrock/mantle/responses",
    () => import("@jocode/ai/providers/amazon-bedrock/mantle/responses"),
  ],
  ["@jocode/ai/providers/anthropic", () => import("@jocode/ai/providers/anthropic")],
  ["@jocode/ai/providers/anthropic-compatible", () => import("@jocode/ai/providers/anthropic-compatible")],
  ["@jocode/ai/providers/azure", () => import("@jocode/ai/providers/azure")],
  ["@jocode/ai/providers/azure/chat", () => import("@jocode/ai/providers/azure/chat")],
  ["@jocode/ai/providers/azure/responses", () => import("@jocode/ai/providers/azure/responses")],
  ["@jocode/ai/providers/azure/images", () => import("@jocode/ai/providers/azure/images")],
  ["@jocode/ai/providers/azure/embeddings", () => import("@jocode/ai/providers/azure/embeddings")],
  ["@jocode/ai/providers/azure/messages", () => import("@jocode/ai/providers/azure/messages")],
  ["@jocode/ai/providers/baseten", () => import("@jocode/ai/providers/baseten")],
  ["@jocode/ai/providers/baseten/decisions", () => import("@jocode/ai/providers/baseten/decisions")],
  ["@jocode/ai/providers/byteplus/videos", () => import("@jocode/ai/providers/byteplus/videos")],
  ["@jocode/ai/providers/cerebras", () => import("@jocode/ai/providers/cerebras")],
  ["@jocode/ai/providers/cloudflare-ai-gateway", () => import("@jocode/ai/providers/cloudflare-ai-gateway")],
  [
    "@jocode/ai/providers/cloudflare-ai-gateway/decisions",
    () => import("@jocode/ai/providers/cloudflare-ai-gateway/decisions"),
  ],
  ["@jocode/ai/providers/cloudflare-workers-ai", () => import("@jocode/ai/providers/cloudflare-workers-ai")],
  [
    "@jocode/ai/providers/cloudflare-workers-ai/decisions",
    () => import("@jocode/ai/providers/cloudflare-workers-ai/decisions"),
  ],
  [
    "@jocode/ai/providers/cloudflare-workers-ai/images",
    () => import("@jocode/ai/providers/cloudflare-workers-ai/images"),
  ],
  ["@jocode/ai/providers/cohere", () => import("@jocode/ai/providers/cohere")],
  ["@jocode/ai/providers/cohere/chat", () => import("@jocode/ai/providers/cohere/chat")],
  ["@jocode/ai/providers/cohere/embeddings", () => import("@jocode/ai/providers/cohere/embeddings")],
  ["@jocode/ai/providers/deepinfra", () => import("@jocode/ai/providers/deepinfra")],
  ["@jocode/ai/providers/deepinfra/embeddings", () => import("@jocode/ai/providers/deepinfra/embeddings")],
  ["@jocode/ai/providers/deepseek", () => import("@jocode/ai/providers/deepseek")],
  ["@jocode/ai/providers/digitalocean", () => import("@jocode/ai/providers/digitalocean")],
  ["@jocode/ai/providers/digitalocean/decisions", () => import("@jocode/ai/providers/digitalocean/decisions")],
  ["@jocode/ai/providers/digitalocean/embeddings", () => import("@jocode/ai/providers/digitalocean/embeddings")],
  ["@jocode/ai/providers/digitalocean/images", () => import("@jocode/ai/providers/digitalocean/images")],
  ["@jocode/ai/providers/digitalocean/responses", () => import("@jocode/ai/providers/digitalocean/responses")],
  ["@jocode/ai/providers/fireworks", () => import("@jocode/ai/providers/fireworks")],
  ["@jocode/ai/providers/fireworks/embeddings", () => import("@jocode/ai/providers/fireworks/embeddings")],
  ["@jocode/ai/providers/google", () => import("@jocode/ai/providers/google")],
  ["@jocode/ai/providers/google/decisions", () => import("@jocode/ai/providers/google/decisions")],
  ["@jocode/ai/providers/google/interactions", () => import("@jocode/ai/providers/google/interactions")],
  ["@jocode/ai/providers/google/embeddings", () => import("@jocode/ai/providers/google/embeddings")],
  ["@jocode/ai/providers/google/images", () => import("@jocode/ai/providers/google/images")],
  ["@jocode/ai/providers/google/videos", () => import("@jocode/ai/providers/google/videos")],
  ["@jocode/ai/providers/google-vertex", () => import("@jocode/ai/providers/google-vertex")],
  ["@jocode/ai/providers/google-vertex/chat", () => import("@jocode/ai/providers/google-vertex/chat")],
  ["@jocode/ai/providers/google-vertex/gemini", () => import("@jocode/ai/providers/google-vertex/gemini")],
  [
    "@jocode/ai/providers/google-vertex/interactions",
    () => import("@jocode/ai/providers/google-vertex/interactions"),
  ],
  ["@jocode/ai/providers/google-vertex/messages", () => import("@jocode/ai/providers/google-vertex/messages")],
  ["@jocode/ai/providers/google-vertex/mistral", () => import("@jocode/ai/providers/google-vertex/mistral")],
  ["@jocode/ai/providers/google-vertex/responses", () => import("@jocode/ai/providers/google-vertex/responses")],
  ["@jocode/ai/providers/google-vertex/embeddings", () => import("@jocode/ai/providers/google-vertex/embeddings")],
  ["@jocode/ai/providers/google-vertex/images", () => import("@jocode/ai/providers/google-vertex/images")],
  ["@jocode/ai/providers/google-vertex-messages", () => import("@jocode/ai/providers/google-vertex-messages")],
  ["@jocode/ai/providers/groq", () => import("@jocode/ai/providers/groq")],
  ["@jocode/ai/providers/meta", () => import("@jocode/ai/providers/meta")],
  ["@jocode/ai/providers/meta/chat", () => import("@jocode/ai/providers/meta/chat")],
  ["@jocode/ai/providers/meta/images", () => import("@jocode/ai/providers/meta/images")],
  ["@jocode/ai/providers/meta/messages", () => import("@jocode/ai/providers/meta/messages")],
  ["@jocode/ai/providers/meta/responses", () => import("@jocode/ai/providers/meta/responses")],
  ["@jocode/ai/providers/minimax", () => import("@jocode/ai/providers/minimax")],
  ["@jocode/ai/providers/minimax/chat", () => import("@jocode/ai/providers/minimax/chat")],
  ["@jocode/ai/providers/minimax/images", () => import("@jocode/ai/providers/minimax/images")],
  ["@jocode/ai/providers/minimax/messages", () => import("@jocode/ai/providers/minimax/messages")],
  ["@jocode/ai/providers/minimax/responses", () => import("@jocode/ai/providers/minimax/responses")],
  ["@jocode/ai/providers/minimax/videos", () => import("@jocode/ai/providers/minimax/videos")],
  ["@jocode/ai/providers/mistral", () => import("@jocode/ai/providers/mistral")],
  ["@jocode/ai/providers/moonshot", () => import("@jocode/ai/providers/moonshot")],
  ["@jocode/ai/providers/moonshot/chat", () => import("@jocode/ai/providers/moonshot/chat")],
  ["@jocode/ai/providers/moonshot/messages", () => import("@jocode/ai/providers/moonshot/messages")],
  ["@jocode/ai/providers/moonshot/responses", () => import("@jocode/ai/providers/moonshot/responses")],
  ["@jocode/ai/providers/openai", () => import("@jocode/ai/providers/openai")],
  ["@jocode/ai/providers/openai/chat", () => import("@jocode/ai/providers/openai/chat")],
  ["@jocode/ai/providers/openai/responses", () => import("@jocode/ai/providers/openai/responses")],
  ["@jocode/ai/providers/openai/images", () => import("@jocode/ai/providers/openai/images")],
  ["@jocode/ai/providers/openai/embeddings", () => import("@jocode/ai/providers/openai/embeddings")],
  ["@jocode/ai/providers/openai-compatible", () => import("@jocode/ai/providers/openai-compatible")],
  [
    "@jocode/ai/providers/openai-compatible/responses",
    () => import("@jocode/ai/providers/openai-compatible/responses"),
  ],
  ["@jocode/ai/providers/openai-compatible/images", () => import("@jocode/ai/providers/openai-compatible/images")],
  [
    "@jocode/ai/providers/openai-compatible/decisions",
    () => import("@jocode/ai/providers/openai-compatible/decisions"),
  ],
  [
    "@jocode/ai/providers/openai-compatible/embeddings",
    () => import("@jocode/ai/providers/openai-compatible/embeddings"),
  ],
  [
    "@jocode/ai/providers/openai-compatible-responses",
    () => import("@jocode/ai/providers/openai-compatible-responses"),
  ],
  ["@jocode/ai/providers/opencode/decisions", () => import("@jocode/ai/providers/opencode/decisions")],
  ["@jocode/ai/providers/openrouter", () => import("@jocode/ai/providers/openrouter")],
  ["@jocode/ai/providers/openrouter/decisions", () => import("@jocode/ai/providers/openrouter/decisions")],
  ["@jocode/ai/providers/openrouter/embeddings", () => import("@jocode/ai/providers/openrouter/embeddings")],
  ["@jocode/ai/providers/openrouter/images", () => import("@jocode/ai/providers/openrouter/images")],
  ["@jocode/ai/providers/openrouter/videos", () => import("@jocode/ai/providers/openrouter/videos")],
  ["@jocode/ai/providers/openrouter/responses", () => import("@jocode/ai/providers/openrouter/responses")],
  ["@jocode/ai/providers/togetherai", () => import("@jocode/ai/providers/togetherai")],
  ["@jocode/ai/providers/typesafe-ai/decisions", () => import("@jocode/ai/providers/typesafe-ai/decisions")],
  ["@jocode/ai/providers/venice", () => import("@jocode/ai/providers/venice")],
  ["@jocode/ai/providers/venice/responses", () => import("@jocode/ai/providers/venice/responses")],
  ["@jocode/ai/providers/volcengine/videos", () => import("@jocode/ai/providers/volcengine/videos")],
  ["@jocode/ai/providers/vercel-ai-gateway", () => import("@jocode/ai/providers/vercel-ai-gateway")],
  ["@jocode/ai/providers/vercel-ai-gateway/chat", () => import("@jocode/ai/providers/vercel-ai-gateway/chat")],
  [
    "@jocode/ai/providers/vercel-ai-gateway/messages",
    () => import("@jocode/ai/providers/vercel-ai-gateway/messages"),
  ],
  [
    "@jocode/ai/providers/vercel-ai-gateway/responses",
    () => import("@jocode/ai/providers/vercel-ai-gateway/responses"),
  ],
  [
    "@jocode/ai/providers/vercel-ai-gateway/decisions",
    () => import("@jocode/ai/providers/vercel-ai-gateway/decisions"),
  ],
  ["@jocode/ai/providers/vercel-ai-gateway/images", () => import("@jocode/ai/providers/vercel-ai-gateway/images")],
  [
    "@jocode/ai/providers/vercel-ai-gateway/embeddings",
    () => import("@jocode/ai/providers/vercel-ai-gateway/embeddings"),
  ],
  ["@jocode/ai/providers/xai", () => import("@jocode/ai/providers/xai")],
  ["@jocode/ai/providers/xai/images", () => import("@jocode/ai/providers/xai/images")],
  ["@jocode/ai/providers/xai/videos", () => import("@jocode/ai/providers/xai/videos")],
  ["@jocode/ai/providers/zai", () => import("@jocode/ai/providers/zai")],
  ["@jocode/ai/providers/zai/chat", () => import("@jocode/ai/providers/zai/chat")],
  ["@jocode/ai/providers/zai/images", () => import("@jocode/ai/providers/zai/images")],
  ["@jocode/ai/providers/zai-coding-plan", () => import("@jocode/ai/providers/zai-coding-plan")],
  ["@jocode/ai/providers/zai-coding-plan/chat", () => import("@jocode/ai/providers/zai-coding-plan/chat")],
  ["@jocode/ai/providers/zai-coding-plan/messages", () => import("@jocode/ai/providers/zai-coding-plan/messages")],
  [
    "@jocode/ai/providers/zai-coding-plan/responses",
    () => import("@jocode/ai/providers/zai-coding-plan/responses"),
  ],
])

/** Native `@jocode/ai/providers/*` entrypoints bundled with Core and loadable by name from config. */
export const builtinPackages: ReadonlySet<string> = new Set(builtins.keys())

export const loadPackage = Effect.fn("Provider.loadPackage")(function* (input: string, npm?: Npm.Interface) {
  const specifier = AISDKNative.packageName(input)
  const builtin = builtins.get(specifier)
  if (builtin) return yield* importPackage(specifier, specifier, builtin)
  const resolved = yield* Effect.sync(() => {
    if (specifier.startsWith("file://") || specifier.startsWith("@jocode/ai/")) return specifier
    try {
      return import.meta.resolve(specifier)
    } catch {
      return undefined
    }
  })
  if (resolved) return yield* importPackage(specifier, resolved)
  if (!npm) {
    return yield* new LoadError({
      package: specifier,
      cause: new Error(`Provider package ${specifier} is not installed`),
    })
  }
  const parts = specifier.split("/")
  const root = specifier.startsWith("@") ? parts.slice(0, 2).join("/") : (parts[0] ?? specifier)
  const installed = yield* npm.add(root).pipe(Effect.mapError((cause) => new LoadError({ package: specifier, cause })))
  const entrypoint = yield* Effect.try({
    try: () => resolveModule(specifier, installed.directory),
    catch: (cause) => new LoadError({ package: specifier, cause }),
  })
  return yield* importPackage(specifier, entrypoint)
})

const settingsKeys = Struct.keys(Provider.Settings.schema.fields)
const providerOnlyKeys = settingsKeys.filter((key) => !(key in Model.Settings.schema.fields))

/** The provider options: every settings key OpenCode doesn't read itself. */
export function nativeSettings(settings: Settings) {
  return Struct.omit(settings, settingsKeys)
}

/** Settings a model inherits from its provider. */
export function modelSettings(settings: Settings | undefined) {
  return settings && Struct.omit(settings, providerOnlyKeys)
}

const decodeTimeout = Schema.decodeUnknownOption(HttpTimeout)

/** Applied to `headerTimeout` when provider settings leave it unset or invalid. */
export const DEFAULT_TIMEOUT_MS = 300_000

/**
 * Replaces `DEFAULT_TIMEOUT_MS` for model families that can send no response headers for minutes: Gemini while it
 * thinks before a large tool call, and DeepSeek while a request waits in its queue.
 */
export const LONG_HEADER_TIMEOUT_MS = 600_000
const longHeaderFamilies = ["gemini", "deepseek"]

/**
 * Applied to `chunkTimeout` when provider settings leave it unset or invalid. Some providers, such as DeepSeek, have
 * specifically asked clients to allow at least 15 minutes, because their models can stream nothing for minutes while
 * they reason.
 */
export const DEFAULT_CHUNK_TIMEOUT_MS = 900_000

/** One timeout setting without a default; invalid values are dropped. */
export function timeout(value: unknown) {
  return Option.getOrUndefined(decodeTimeout(value))
}

/**
 * Request timeouts from provider settings, resolved for every route. `timeout` has no default. The model's catalog
 * `family` (`gemini-pro`, `deepseek-flash`, ...) picks the `headerTimeout` default.
 */
export function timeouts(settings: Readonly<Record<string, unknown>>, family?: string) {
  return {
    timeout: timeout(settings.timeout),
    headerTimeout:
      timeout(settings.headerTimeout) ??
      (longHeaderFamilies.some((prefix) => family?.startsWith(prefix)) ? LONG_HEADER_TIMEOUT_MS : DEFAULT_TIMEOUT_MS),
    chunkTimeout: timeout(settings.chunkTimeout) ?? DEFAULT_CHUNK_TIMEOUT_MS,
  }
}

const decodeEncoding = Schema.decodeUnknownOption(Provider.Encoding)

/** Request body encoding from provider or model settings; invalid values are dropped. */
export function encoding(settings: Readonly<Record<string, unknown>>) {
  return Option.getOrUndefined(decodeEncoding(settings.encoding))
}

const decodeTls = Schema.decodeUnknownOption(Provider.Tls)

/** Client certificate from provider settings. An empty `cert` or `key`, such as a missing `{file:}`, leaves it unset. */
export function tls(settings: Readonly<Record<string, unknown>>) {
  const value = Option.getOrUndefined(decodeTls(settings.tls))
  return value?.cert && value.key ? value : undefined
}

export const Request = Provider.Request
export type Request = Provider.Request

export const Compaction = Provider.Compaction
export type Compaction = Provider.Compaction

export const Cache = Provider.Cache
export type Cache = Provider.Cache

export const Transport = Provider.Transport
export type Transport = Provider.Transport

export const Settings = Provider.Settings
export type Settings = Provider.Settings

export const Info = Provider.Info
export type Info = Provider.Info

export type MutableInfo = DeepMutable<Info>

export { Event } from "@jocode/schema/provider"

/** Provider metadata owns its drafts; model definitions remain immutable inputs. */
export type Definition = {
  readonly provider: Info
  readonly models: ReadonlyMap<Model.ID, Model.Info>
  readonly sourceConnection?: IntegrationConnection.Info
}

export interface Editor {
  readonly list: () => readonly Definition[]
  readonly get: (providerID: ID) => Definition | undefined
  readonly add: (definition: {
    readonly info: Info
    readonly models: readonly Model.Info[]
    readonly sourceConnection?: IntegrationConnection.Info
  }) => void
  readonly update: (providerID: ID, update: (provider: MutableInfo) => void) => void
  readonly remove: (providerID: ID) => void
  readonly models: {
    readonly set: (providerID: ID, models: readonly Model.Info[]) => void
    readonly update: (providerID: ID, modelID: Model.ID, update: (model: DeepMutable<Model.Info>) => void) => void
    readonly remove: (providerID: ID, modelID: Model.ID) => void
  }
}

export interface Snapshot {
  readonly records: ReadonlyMap<ID, Definition>
  readonly available: readonly Definition[]
  readonly providers: readonly Info[]
}

export interface Interface extends State.Transformable<Editor> {
  readonly get: (providerID: ID) => Effect.Effect<Info | undefined>
  readonly all: () => Effect.Effect<readonly Info[]>
  readonly available: () => Effect.Effect<readonly Info[]>
  /** Internal definition/access snapshot; raw model inventories never cross the HTTP API. */
  readonly snapshot: () => Effect.Effect<Snapshot>
}

export class Service extends Context.Service<Service, Interface>()("@jocode/Provider") {}

// Every location references the same index for a shared immutable definition array.
const definitions = new WeakMap<readonly Model.Info[], Map<ID, ReadonlyMap<Model.ID, Model.Info>>>()
function index(providerID: ID, models: readonly Model.Info[]) {
  const indexes = definitions.get(models) ?? new Map<ID, ReadonlyMap<Model.ID, Model.Info>>()
  const cached = indexes.get(providerID)
  if (cached) return cached
  // Model shares these definitions without copying, so a foreign definition takes this provider's identity here.
  const result = freeze(
    new Map(models.map((model) => [model.id, model.providerID === providerID ? model : { ...model, providerID }])),
    true,
  )
  indexes.set(providerID, result)
  definitions.set(models, indexes)
  return result
}

const layer = Layer.effect(
  Service,
  Effect.gen(function* () {
    const bus = yield* Bus.Service
    const integrations = yield* Integration.Service
    const location = yield* Location.Service
    const state = State.create<
      Map<
        ID,
        {
          provider: MutableInfo
          models: ReadonlyMap<Model.ID, Model.Info>
          sourceConnection?: IntegrationConnection.Info
        }
      >,
      Editor
    >({
      name: "provider",
      initial: () => new Map(),
      editor: (records) => {
        const maps = new WeakSet<ReadonlyMap<Model.ID, Model.Info>>()
        const models = new WeakSet<Model.Info>()
        const entry = (id: ID) => {
          const current = records.get(id)
          if (current) return current
          const added = { provider: Info.empty(id) as MutableInfo, models: new Map<Model.ID, Model.Info>() }
          records.set(id, added)
          maps.add(added.models)
          return added
        }
        const writable = (id: ID) => {
          const record = entry(id)
          if (maps.has(record.models)) return record.models as Map<Model.ID, Model.Info>
          const owned = new Map(record.models)
          record.models = owned
          maps.add(owned)
          return owned
        }
        return {
          list: () => Array.from(records.values()),
          get: (id) => records.get(id),
          add: (definition) => {
            records.set(definition.info.id, {
              provider: structuredClone(definition.info) as MutableInfo,
              models: index(definition.info.id, definition.models),
              sourceConnection: definition.sourceConnection,
            })
          },
          update: (id, update) => {
            const record = entry(id)
            update(record.provider)
            record.provider.id = id
            AISDKNative.rewrite(record.provider, {
              builtins: builtinPackages,
              specifier: record.provider.package,
              providerID: id,
              canonical: record.provider.canonical,
            })
          },
          remove: (id) => {
            records.delete(id)
          },
          models: {
            set: (id, values) => {
              entry(id).models = index(id, values)
            },
            update: (providerID, modelID, update) => {
              const record = entry(providerID)
              const target = writable(providerID)
              const current = target.get(modelID)
              const model = // An earlier add/set can publish and freeze an owned model within this fold.
                (
                  current && models.has(current) && !Object.isFrozen(current)
                    ? current
                    : current
                      ? structuredClone(current)
                      : Model.Info.default(providerID, modelID)
                ) as DeepMutable<Model.Info>
              update(model)
              model.id = modelID
              model.providerID = providerID
              AISDKNative.rewrite(model, {
                builtins: builtinPackages,
                specifier: model.package ?? record.provider.package,
                providerID,
                canonical: model.canonical ?? record.provider.canonical,
                modelID: model.modelID ?? modelID,
              })
              models.add(model)
              target.set(modelID, model)
            },
            remove: (providerID, modelID) => {
              if (!records.has(providerID)) return
              writable(providerID).delete(modelID)
            },
          },
        }
      },
      notify: () => notify,
    })
    // Registrations may outlive a borrowed service layer; their later disposal must
    // not query dependencies that have already closed.
    yield* Effect.addFinalizer(() => State.shutdown(state.reload()))
    let cached: { records: Snapshot["records"]; value: Snapshot } | undefined
    const snapshot = Effect.fn("Provider.snapshot")(function* () {
      while (true) {
        const revision = integrations.revision()
        const records = state.get()
        // Connection presence decides availability; resolving OAuth tokens belongs to execution.
        const connections = yield* integrations.list()
        // Either fold can disable a plugin that also contributed to the other domain.
        if (revision !== integrations.revision() || records !== state.get()) continue
        const byID = new Map(connections.map((integration) => [integration.id, integration]))
        const available = Array.from(records.values()).filter((record) => {
          if (record.provider.activation === "disabled") return false
          const integration = byID.get(record.provider.integrationID ?? Integration.ID.make(record.provider.id))
          // Never combine the previous account's discovered endpoints/models with a new connection.
          if (
            record.sourceConnection &&
            IntegrationConnection.key(record.sourceConnection) !==
              IntegrationConnection.key(integration?.connections[0])
          )
            return false
          if (record.provider.activation === "enabled") return true
          if (integration?.connections.length) return true
          return record.provider.integrationID === undefined && !integration
        })
        // A credential change that leaves the same definitions available is not a catalog change.
        if (
          cached?.records === records &&
          cached.value.available.length === available.length &&
          cached.value.available.every((record, index) => record === available[index])
        )
          return cached.value
        const value = freeze({ records, available, providers: available.map((record) => record.provider) }, true)
        cached = { records, value }
        return value
      }
    })
    let published: Snapshot | undefined
    const notify: Effect.Effect<void> = Effect.gen(function* () {
      const value = yield* snapshot()
      if (value === published) return
      published = value
      yield* bus.publish(
        Provider.Event.Updated,
        {},
        {
          location: { directory: location.directory, workspaceID: location.workspaceID },
        },
      )
    })
    yield* bus.subscribe([Integration.Event.Updated, Credential.Event.Switched]).pipe(
      Stream.runForEach(() => notify),
      Effect.forkScoped({ startImmediately: true }),
    )
    return Service.of({
      transform: state.transform,
      reload: state.reload,
      get: Effect.fn("Provider.get")((id) => Effect.sync(() => freeze(state.get().get(id)?.provider, true))),
      all: Effect.fn("Provider.all")(() =>
        Effect.sync(() => Array.from(state.get().values(), (record) => freeze(record.provider, true))),
      ),
      available: Effect.fn("Provider.available")(() => snapshot().pipe(Effect.map((value) => value.providers))),
      snapshot,
    })
  }),
)

export const node = makeLocationNode({ service: Service, layer, deps: [Bus.node, Integration.node, Location.node] })

const importPackage = Effect.fn("Provider.importPackage")(function* (
  specifier: string,
  entrypoint: string,
  load = () => importModule(entrypoint),
) {
  const module = yield* Effect.tryPromise({
    try: () => {
      const existing = packages.get(entrypoint)
      if (existing) return existing
      const loaded = load()
      packages.set(entrypoint, loaded)
      return loaded
    },
    catch: (cause) => new LoadError({ package: specifier, cause }),
  })
  if (typeof module !== "object" || module === null || typeof (module as { model?: unknown }).model !== "function") {
    return yield* new LoadError({
      package: specifier,
      cause: new Error(`Provider package ${specifier} does not export model(modelID, settings)`),
    })
  }
  return module as ProviderPackage.Definition
})
