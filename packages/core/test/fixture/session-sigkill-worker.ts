import path from "node:path"
import { AI, LanguageModel, StreamEvent } from "@jocode/ai/effect"
import { OpenAIChat } from "@jocode/ai/internal/protocols"
import { TestLLM } from "@jocode/ai/testing"
import { Agent } from "@jocode/core/agent"
import { Bus } from "@jocode/core/bus"
import { Database } from "@jocode/core/database/database"
import { AppNodeBuilder } from "@jocode/core/effect/app-node-builder"
import { LayerNodePlatform } from "@jocode/core/effect/app-node-platform"
import { Environment } from "@jocode/core/environment/index"
import { Watcher } from "@jocode/core/filesystem/watcher"
import { LocationServiceMap } from "@jocode/core/location-service-map"
import { Model } from "@jocode/core/model"
import { Permission } from "@jocode/core/permission"
import { PersistentPty } from "@jocode/core/persistent-pty"
import { Plugin } from "@jocode/core/plugin"
import { Provider } from "@jocode/core/provider"
import { AbsolutePath } from "@jocode/core/schema"
import { Session } from "@jocode/core/session"
import { SessionEvent } from "@jocode/core/session/event"
import { SessionRestart } from "@jocode/core/session/execution/restart"
import { SessionRunnerModel } from "@jocode/core/session/runner/model"
import { Shell } from "@jocode/core/shell"
import { Tool } from "@jocode/core/tool"
import { LayerNode } from "@jocode/util/effect/layer-node"
import { Global } from "@jocode/util/global"
import { Context, Deferred, Effect, Layer, Schema } from "effect"
import { hostEnvironmentLayer } from "./environment"
import { offlineModels } from "./models"
import { fakeDaemon } from "./persistent-pty-daemon"
import { permissionLayer } from "../lib/permission"

const [rootDir, dbPath, projectDir] = process.argv.slice(2)
if (!rootDir || !dbPath || !projectDir) {
  throw new Error("Usage: session-sigkill-worker.ts <rootDir> <dbPath> <projectDir>")
}

const model = SessionRunnerModel.node.replace(
  Layer.succeed(SessionRunnerModel.Service, {
    select: (session) => Effect.fail(new SessionRunnerModel.ModelNotSelectedError({ sessionID: session.id })),
    resolve: () =>
      Effect.succeed(
        SessionRunnerModel.resolved(
          LanguageModel.make({
            id: "restart",
            provider: "test",
            api: OpenAIChat.api.with({ baseURL: "https://api.openai.com/v1", metadataKey: "openai" }),
          }),
          {
            capabilities: { tools: true, input: ["text"], output: ["text"] },
            cost: [],
            limit: { context: 200_000, output: 32_000 },
          },
        ),
      ),
  }),
)

const program = Effect.gen(function* () {
  const daemon = yield* fakeDaemon()
  const data = path.join(rootDir, "data")
  const global = Global.layerWith({
    data,
    cache: path.join(rootDir, "cache"),
    config: path.join(rootDir, "config"),
    state: path.join(rootDir, "state"),
    tmp: path.join(rootDir, "tmp"),
    bin: path.join(rootDir, "cache", "bin"),
    log: path.join(data, "log"),
    repos: path.join(data, "repos"),
  })
  const llm = yield* Layer.build(
    TestLLM.testLayer({
      fallback: TestLLM.hangAfter(
        StreamEvent.textStart({ id: "t-1" }),
        StreamEvent.textDelta({ id: "t-1", text: "Partial streamed " }),
        StreamEvent.textDelta({ id: "t-1", text: "text before SIGKILL" }),
      ),
    }),
  )
  const app = yield* Layer.build(
    AppNodeBuilder.build(
      LayerNode.group([
        Bus.node,
        PersistentPty.node,
        Shell.daemonNode,
        Session.node,
        LocationServiceMap.node,
        SessionRestart.node,
      ]),
      [
        Global.node.replace(global),
        Database.node.replace(Database.configured({ path: dbPath })),
        LayerNodePlatform.aiClient.replace(Layer.succeedContext(Context.pick(AI.Service)(llm))),
        PersistentPty.node.replace(PersistentPty.configured(daemon.options)),
        Environment.node.replace(hostEnvironmentLayer),
        Permission.node.replace(permissionLayer({ assert: () => Effect.void })),
        Watcher.node.replace(Watcher.configured({ enabled: false })),
        offlineModels,
        model,
      ],
    ),
  )

  const bus = Context.get(app, Bus.Service)
  const sessions = Context.get(app, Session.Service)
  const deltaFlushed = yield* Deferred.make<void>()
  yield* bus.listen((event) =>
    event.type === SessionEvent.Text.Delta.type ? Deferred.succeed(deltaFlushed, undefined).pipe(Effect.asVoid) : Effect.void,
  )

  const session = yield* sessions.create({
    location: { directory: AbsolutePath.make(projectDir) },
    agent: Agent.ID.make("build"),
    model: Model.Ref.make({ id: Model.ID.make("restart"), providerID: Provider.ID.make("test") }),
    title: "Crash Recovery Session",
  })

  // Also register a slow hanging tool for step-level testing if desired, while ensuring plugin activation completes.
  const located = Context.get(app, LocationServiceMap.Service).get(session.location)
  yield* Plugin.Service.use((plugins) => plugins.awaitActivation).pipe(Effect.provide(located))
  yield* Tool.Service.use((tools) =>
    tools.transform((editor) =>
      editor.add({
        name: "noop_tool",
        description: "Test tool",
        input: Schema.Struct({}),
        options: { codemode: false },
        execute: () => Effect.never.pipe(Effect.as({ content: "never" })),
      }),
    ),
  ).pipe(Effect.provide(located))

  yield* sessions.prompt({ sessionID: session.id, text: "crash mid-stream" })
  yield* Deferred.await(deltaFlushed)
  // Wait briefly after delta listener ran so SQLite WAL has the committed delta row cleanly on disk.
  yield* Effect.sleep("50 millis")
  process.stdout.write(`STREAMED ${session.id}\n`)
  yield* Effect.never
}).pipe(Effect.scoped)

await Effect.runPromise(program)
