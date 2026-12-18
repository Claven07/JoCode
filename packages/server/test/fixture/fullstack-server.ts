import { Database as BunSQLite } from "bun:sqlite"
import fs from "node:fs/promises"
import { createServer, type Server } from "node:http"
import { tmpdir } from "node:os"
import path from "node:path"
import { AI, StreamEvent } from "../../../ai/src/effect"
import { TestLLM } from "../../../ai/src/testing"
import { ModelsDev } from "@opencode/core/models-dev"
import { Watcher } from "@opencode/core/filesystem/watcher"
import { FileWatch } from "@opencode/core/filesystem/file-watch"
import { aiClient } from "@opencode/core/effect/app-node-platform"
import { LocationServiceMap } from "@opencode/core/location-service-map"
import { Plugin } from "@opencode/core/plugin"
import { Session } from "@opencode/core/session"
import { SessionRestart } from "@opencode/core/session/execution/restart"
import { Location } from "@opencode/schema/location"
import { AbsolutePath } from "@opencode/schema/schema"
import type { LayerNode } from "@opencode/util/effect/layer-node"
import { Global } from "@opencode/util/global"
import { NodeFileSystem, NodeHttpServer } from "@effect/platform-node"
import { Context, Effect, Exit, Layer, Scope } from "effect"
import { HttpMiddleware, HttpRouter, HttpServer } from "effect/http"
import { isAllowedCorsOrigin } from "../../src/cors"
import { RequestSite } from "../../src/request-site"
import { createRoutes } from "../../src/routes"

export const TEST_PROVIDER_ID = "custom"
export const TEST_MODEL_ID = "mock-model"
export const TEST_MODEL_REF = { providerID: TEST_PROVIDER_ID, id: TEST_MODEL_ID } as const

export type FullStackServerOptions = {
  readonly port?: number
  readonly permissions?: ReadonlyArray<{
    readonly action: string
    readonly resource: string
    readonly effect: "allow" | "ask" | "deny"
  }>
  readonly config?: Record<string, unknown>
  readonly fallback?: TestLLM.Responder
}

type ServerRuntime = {
  readonly context: Context.Context<never>
  readonly scope: Scope.Closeable
  readonly rawServer: Server
  readonly closed: Promise<void>
  readonly port: number
  readonly baseUrl: string
  readonly sessions: Session.Interface
  readonly restartService: SessionRestart.Interface
  readonly locations: LocationServiceMap.Interface
}

export async function startFullStackServer(options: FullStackServerOptions = {}) {
  const root = await fs.mkdtemp(path.join(tmpdir(), "jocode-fullstack-"))
  const data = path.join(root, "data")
  const cache = path.join(root, "cache")
  const configDir = path.join(root, "config")
  const workspace = path.join(root, "workspace")
  await fs.mkdir(workspace, { recursive: true })
  await fs.mkdir(configDir, { recursive: true })

  const dbPath = path.join(data, "jocode-acceptance.db")
  const global = Global.layerWith({
    home: path.join(root, "home"),
    data,
    cache,
    config: configDir,
    state: path.join(root, "state"),
    tmp: path.join(root, "tmp"),
    bin: path.join(cache, "bin"),
    log: path.join(data, "log"),
    repos: path.join(data, "repos"),
  })

  const configObject = {
    model: `${TEST_PROVIDER_ID}/${TEST_MODEL_ID}`,
    providers: {
      [TEST_PROVIDER_ID]: {
        name: "Mock Acceptance Provider",
        package: "@opencode/ai/providers/openai/chat",
        settings: { apiKey: "sk-acceptance-test-key" },
        models: {
          [TEST_MODEL_ID]: {
            name: "Mock Acceptance Model",
            limit: { context: 200_000, output: 8_192 },
            capabilities: { tools: true, input: ["text"], output: ["text"] },
          },
        },
      },
    },
    ...options.config,
  }
  const configContent = JSON.stringify(configObject)

  const llmScope = Effect.runSync(Scope.make())
  const llmContext = await Effect.runPromise(Layer.buildWithScope(TestLLM.testLayer(), llmScope))
  const llm = Context.get(llmContext, TestLLM.Test)
  const aiLayer = Layer.succeedContext(Context.pick(AI.Service)(llmContext))

  const queuedResponses: Array<TestLLM.Responder | TestLLM.Response> = []
  let customResponder: TestLLM.Responder | undefined = options.fallback

  const responder: TestLLM.Responder = (request) => {
    // Title generation runs concurrently without tools and must never consume scripted turn responses.
    if (request.tools.length === 0) return TestLLM.text("Accepted Session", "title_auto")
    if (customResponder) return customResponder(request)
    const next = queuedResponses.shift()
    if (!next) return TestLLM.text("Default mock reply", "text_default")
    return typeof next === "function" ? next(request) : next
  }
  await Effect.runPromise(llm.serve(responder))

  const boot = async (port: number, resumeSuspended: boolean): Promise<ServerRuntime> => {
    const scope = Effect.runSync(Scope.make())
    const rawServer = createServer()
    const closed = new Promise<void>((resolve) => {
      rawServer.once("close", () => resolve())
    })
    let boundPort = port
    let baseUrl = `http://127.0.0.1:${port}`

    const runtimeEffect = Effect.gen(function* () {
      const http = yield* NodeHttpServer.make(() => rawServer, { host: "127.0.0.1", port })
      const addr = rawServer.address()
      if (addr && typeof addr !== "string") {
        boundPort = addr.port
        baseUrl = `http://127.0.0.1:${addr.port}`
      }
      const routeOptions = {
        app: { version: "acceptance-test" },
        database: { path: dbPath },
        config: {
          directory: configDir,
          project: false,
          claude: false,
          content: configContent,
        },
        instructions: { claude: false },
        models: { fetch: false, snapshot: false },
        fs: { filewatcher: false, fff: false },
        cors: [] as ReadonlyArray<string>,
      }
      const replacements: LayerNode.Replacements = [
        Global.node.replace(global),
        ModelsDev.node.replace(ModelsDev.configured({ fetch: false, snapshot: false })),
        Watcher.node.replace(Watcher.configured({ enabled: false })),
        FileWatch.node.replace(FileWatch.configured({ enabled: false })),
        aiClient.replace(aiLayer),
      ]
      const context = yield* Layer.buildWithScope(
        createRoutes(routeOptions, () => [baseUrl], replacements).pipe(Layer.provideMerge(HttpServer.layerServices)),
        scope,
      )
      const routerApp = Context.get(context, HttpRouter.HttpRouter)
        .asHttpEffect()
        .pipe(
          RequestSite.middleware(routeOptions),
          HttpMiddleware.cors({
            allowedOrigins: (origin) => isAllowedCorsOrigin(origin, routeOptions),
            maxAge: 86_400,
          }),
        )
      yield* http
        .serve(routerApp)
        .pipe(Effect.provide(NodeHttpServer.layerHttpServices), Effect.provideService(Scope.Scope, scope))

      const locations = Context.get(context, LocationServiceMap.Service)
      const sessions = Context.get(context, Session.Service)
      const restartService = Context.get(context, SessionRestart.Service)

      // Activate built-in tool plugins and configured provider before callers list models or submit prompts.
      yield* Plugin.awaitActivation.pipe(
        Effect.provide(locations.get(Location.Ref.make({ directory: AbsolutePath.make(workspace) }))),
      )
      if (resumeSuspended) {
        yield* Effect.forkIn(restartService.resumeSuspendedSessions, scope)
      }
      return { context, sessions, restartService, locations }
    }).pipe(Effect.provide(NodeFileSystem.layer), Scope.provide(scope))

    try {
      const built = await Effect.runPromise(runtimeEffect)
      return {
        ...built,
        scope,
        rawServer,
        closed,
        port: boundPort,
        baseUrl,
      }
    } catch (error) {
      rawServer.closeAllConnections()
      await Effect.runPromise(Scope.close(scope, Exit.void))
      throw error
    }
  }

  let current: ServerRuntime | undefined = await boot(options.port ?? 0, false)
  const fixedPort = current.port

  const stopInstance = async () => {
    const running = current
    if (!running) return
    current = undefined
    running.rawServer.closeAllConnections()
    running.rawServer.closeIdleConnections?.()
    await Effect.runPromise(Scope.close(running.scope, Exit.void))
    await running.closed
  }

  return {
    root,
    workspace,
    dbPath,
    llm,
    get baseUrl() {
      if (!current) throw new Error("FullStackServer is stopped")
      return current.baseUrl
    },
    get port() {
      return fixedPort
    },
    get sessions() {
      if (!current) throw new Error("FullStackServer is stopped")
      return current.sessions
    },
    get restartService() {
      if (!current) throw new Error("FullStackServer is stopped")
      return current.restartService
    },
    enqueue(...items: Array<TestLLM.Responder | TestLLM.Response>) {
      queuedResponses.push(...items)
    },
    setResponder(fn: TestLLM.Responder | undefined) {
      customResponder = fn
    },
    clearQueue() {
      queuedResponses.length = 0
    },
    openSqlite() {
      return new BunSQLite(dbPath, { readonly: true })
    },
    async awaitActivation(directory = workspace) {
      if (!current) throw new Error("FullStackServer is stopped")
      const locations = current.locations
      await Effect.runPromise(
        Plugin.awaitActivation.pipe(
          Effect.provide(locations.get(Location.Ref.make({ directory: AbsolutePath.make(directory) }))),
        ),
      )
    },
    async stopServer() {
      await stopInstance()
    },
    async startServer(opts?: { resumeSuspended?: boolean; port?: number }) {
      if (current) throw new Error("Server already running")
      current = await boot(opts?.port ?? fixedPort, opts?.resumeSuspended ?? true)
      return current.baseUrl
    },
    async restart(opts?: { resumeSuspended?: boolean; port?: number }) {
      await stopInstance()
      current = await boot(opts?.port ?? fixedPort, opts?.resumeSuspended ?? true)
      return current.baseUrl
    },
    async [Symbol.asyncDispose]() {
      await stopInstance()
      await Effect.runPromise(Scope.close(llmScope, Exit.void))
      await fs.rm(root, { recursive: true, force: true })
    },
  }
}

export { StreamEvent, TestLLM }
