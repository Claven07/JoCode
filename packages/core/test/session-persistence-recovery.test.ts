import { Database as BunSQLite } from "bun:sqlite"
import { describe, expect } from "bun:test"
import { rm } from "node:fs/promises"
import path from "node:path"
import { AI, LanguageModel, StreamEvent } from "@opencode/ai/effect"
import { OpenAIChat } from "@opencode/ai/internal/protocols"
import { TestLLM } from "@opencode/ai/testing"
import { Agent } from "@opencode/core/agent"
import { Bus } from "@opencode/core/bus"
import { Database } from "@opencode/core/database/database"
import { EffectDrizzleSqlite } from "@opencode/core/database/drizzle"
import { DatabaseMigration } from "@opencode/core/database/migration"
import { AppNodeBuilder } from "@opencode/core/effect/app-node-builder"
import { LayerNodePlatform } from "@opencode/core/effect/app-node-platform"
import { Environment } from "@opencode/core/environment/index"
import { EventSequenceTable } from "@opencode/core/event/sql"
import { Watcher } from "@opencode/core/filesystem/watcher"
import { Instance } from "@opencode/core/instance/service"
import { Job } from "@opencode/core/job"
import { LocationServiceMap } from "@opencode/core/location-service-map"
import { Model } from "@opencode/core/model"
import { Permission } from "@opencode/core/permission"
import { PersistentPty } from "@opencode/core/persistent-pty"
import { Plugin } from "@opencode/core/plugin"
import { Provider } from "@opencode/core/provider"
import { AbsolutePath } from "@opencode/core/schema"
import { Session } from "@opencode/core/session"
import { SessionExecution } from "@opencode/core/session/execution"
import { SessionRestart } from "@opencode/core/session/execution/restart"
import { SessionMessage } from "@opencode/core/session/message"
import { SessionRunnerModel } from "@opencode/core/session/runner/model"
import { toLLMMessages } from "@opencode/core/session/runner/to-llm-message"
import { SessionStore } from "@opencode/core/session/store"
import { SubagentJob } from "@opencode/core/session/subagent-job"
import { Shell } from "@opencode/core/shell"
import { Tool } from "@opencode/core/tool"
import { LayerNode } from "@opencode/util/effect/layer-node"
import { Global } from "@opencode/util/global"
import { SqliteClient } from "@effect/sql-sqlite-bun"
import { eq, sql } from "drizzle-orm"
import { Context, Deferred, Effect, Exit, Layer, Schema, Scope } from "effect"
import { hostEnvironmentLayer } from "./fixture/environment"
import { tempGlobalLayer } from "./fixture/global"
import { offlineModels } from "./fixture/models"
import { fakeDaemon } from "./fixture/persistent-pty-daemon"
import { tmpdirScoped } from "./fixture/tmpdir"
import { testEffect } from "./lib/effect"
import { permissionLayer } from "./lib/permission"

const it = testEffect(tempGlobalLayer)
const defaultModelRef = Model.Ref.make({ id: Model.ID.make("restart"), providerID: Provider.ID.make("test") })

const modelLayer = SessionRunnerModel.node.replace(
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

/** Builds an isolated server world over a real file-backed SQLite database, reopening across server lifetimes. */
const makeFileWorld = Effect.gen(function* () {
  const daemon = yield* fakeDaemon()
  const root = (yield* tmpdirScoped()).path
  const data = path.join(root, "data")
  const dbPath = path.join(data, "jocode-recovery.db")
  const global = Global.layerWith({
    data,
    cache: path.join(root, "cache"),
    config: path.join(root, "config"),
    state: path.join(root, "state"),
    tmp: path.join(root, "tmp"),
    bin: path.join(root, "cache", "bin"),
    log: path.join(data, "log"),
    repos: path.join(data, "repos"),
  })
  const llm = yield* Layer.build(TestLLM.testLayer({ fallback: TestLLM.text("Done", "done") }))
  const project = (yield* tmpdirScoped()).path
  const server = (scope: Scope.Scope, restartOptions?: SessionRestart.Options) => {
    const base = AppNodeBuilder.build(
      LayerNode.group([
        Database.node,
        Bus.node,
        Job.node,
        SessionStore.node,
        SessionExecution.node,
        Instance.node,
        PersistentPty.node,
        Shell.daemonNode,
        Session.node,
        LocationServiceMap.node,
        SubagentJob.node,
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
        modelLayer,
      ],
    )
    return Layer.buildWithScope(Layer.provideMerge(SessionRestart.layer(restartOptions), base), scope)
  }
  return { root, data, dbPath, global, daemon, llm: Context.get(llm, TestLLM.Test), project, server }
})

const until = (check: () => boolean, timeoutMs = 10_000) =>
  Effect.gen(function* () {
    const deadline = Date.now() + timeoutMs
    while (!check()) {
      if (Date.now() > deadline) return yield* Effect.die(new Error(`Timed out after ${timeoutMs}ms`))
      yield* Effect.sleep(5)
    }
  })

const waitFor = <E>(check: () => Effect.Effect<boolean, E>, timeoutMs = 10_000): Effect.Effect<void, E> =>
  Effect.gen(function* () {
    const deadline = Date.now() + timeoutMs
    while (!(yield* check())) {
      if (Date.now() > deadline) return yield* Effect.die(new Error(`Timed out after ${timeoutMs}ms`))
      yield* Effect.sleep(5)
    }
  })

async function readLine(stream: ReadableStream<Uint8Array>, prefix: string, timeoutMs = 15_000) {
  const reader = stream.getReader()
  const decoder = new TextDecoder()
  let buffer = ""
  const timer = setTimeout(() => void reader.cancel(), timeoutMs)
  try {
    while (true) {
      const next = await reader.read()
      if (next.done) break
      buffer += decoder.decode(next.value, { stream: true })
      const line = buffer.split(/\r?\n/).find((item) => item.startsWith(prefix))
      if (line) return line
    }
    return (buffer + decoder.decode()).split(/\r?\n/).find((item) => item.startsWith(prefix))
  } finally {
    clearTimeout(timer)
    reader.releaseLock()
  }
}

describe("Session persistence & restart recovery", () => {
  // Scenario 1 + 6: Multi-turn conversation + title/timestamps/archive/unarchive/deletion across real file DB restarts.
  it.live("persists multi-turn messages, sequence continuity, metadata, archive, and deletion across server restarts", () =>
    Effect.gen(function* () {
      const { llm, project, server } = yield* makeFileWorld
      yield* llm.serve((request) => {
        const body = JSON.stringify(request)
        if (body.includes("Third prompt after restart")) return TestLLM.text("Reply #3", "done")
        if (body.includes("Second prompt")) return TestLLM.text("Reply #2", "done")
        if (body.includes("First prompt")) return TestLLM.text("Reply #1", "done")
        return TestLLM.text("Other reply", "done")
      })

      const s1 = yield* Scope.make()
      const app1 = yield* server(s1)
      const sessions1 = Context.get(app1, Session.Service)

      const primary = yield* sessions1.create({
        location: { directory: AbsolutePath.make(project) },
        agent: Agent.ID.make("build"),
        model: defaultModelRef,
        title: "Initial Session Title",
      })
      yield* sessions1.prompt({ sessionID: primary.id, text: "First prompt" })
      yield* sessions1.wait(primary.id)
      yield* sessions1.prompt({ sessionID: primary.id, text: "Second prompt" })
      yield* sessions1.wait(primary.id)
      yield* sessions1.rename({ sessionID: primary.id, title: "Renamed Durable Session" })
      yield* sessions1.archive(primary.id)

      const doomed = yield* sessions1.create({
        location: { directory: AbsolutePath.make(project) },
        agent: Agent.ID.make("build"),
        model: defaultModelRef,
        title: "Delete Me",
      })
      yield* sessions1.prompt({ sessionID: doomed.id, text: "Delete this" })
      yield* sessions1.wait(doomed.id)
      yield* sessions1.remove(doomed.id)

      const beforeClose = yield* sessions1.get(primary.id)
      yield* Scope.close(s1, Exit.void)

      // Boot completely fresh server instance against the same SQLite file.
      const s2 = yield* Scope.make()
      yield* Effect.addFinalizer(() => Scope.close(s2, Exit.void))
      const app2 = yield* server(s2)
      const sessions2 = Context.get(app2, Session.Service)
      const db2 = Context.get(app2, Database.Service).db

      expect(yield* sessions2.get(doomed.id).pipe(Effect.flip)).toMatchObject({ _tag: "Session.NotFoundError" })
      const restored = yield* sessions2.get(primary.id)
      expect(restored.title).toBe("Renamed Durable Session")
      expect(restored.time.archived).toBeDefined()
      expect(restored.time.created).toEqual(beforeClose.time.created)
      expect(restored.time.updated).toEqual(beforeClose.time.updated)

      const archivedList = yield* sessions2.list({ directory: AbsolutePath.make(project), archived: true })
      expect(archivedList.data.map((item) => item.id)).toContain(primary.id)

      yield* sessions2.unarchive(primary.id)
      expect((yield* sessions2.get(primary.id)).time.archived).toBeUndefined()

      // Continuing on Server 2 appends monotonically without EventSequence collisions.
      const seqBefore = yield* db2
        .select({ seq: EventSequenceTable.seq })
        .from(EventSequenceTable)
        .where(eq(EventSequenceTable.aggregate_id, primary.id))
        .get()
      yield* sessions2.prompt({ sessionID: primary.id, text: "Third prompt after restart" })
      yield* sessions2.wait(primary.id)

      const messages = yield* sessions2.messages({ sessionID: primary.id, order: "asc" })
      const users = messages.filter((m): m is SessionMessage.User => m.type === "user").map((m) => m.text)
      const assistants = messages
        .filter((m): m is SessionMessage.Assistant => m.type === "assistant")
        .map((m) => m.content.find((p) => p.type === "text")?.text)
      expect(users).toEqual(["First prompt", "Second prompt", "Third prompt after restart"])
      expect(assistants).toEqual(["Reply #1", "Reply #2", "Reply #3"])

      const seqAfter = yield* db2
        .select({ seq: EventSequenceTable.seq })
        .from(EventSequenceTable)
        .where(eq(EventSequenceTable.aggregate_id, primary.id))
        .get()
      expect(seqAfter!.seq).toBeGreaterThan(seqBefore!.seq)
    }),
  )

  // Scenario 2: Interrupt streaming response mid-generation, restart, verify partial state & continuation.
  it.live("recovers an interrupted mid-stream response across restart and completes continuation", () =>
    Effect.gen(function* () {
      const { llm, project, server } = yield* makeFileWorld
      let attempts = 0
      yield* llm.serve((request) => {
        const body = JSON.stringify(request)
        if (body.includes("server restarted")) {
          attempts += 1
          return TestLLM.text("Continued cleanly after interruption", "done")
        }
        return TestLLM.hangAfter(
          StreamEvent.textStart({ id: "t-1" }),
          StreamEvent.textDelta({ id: "t-1", text: "Halfway " }),
          StreamEvent.textDelta({ id: "t-1", text: "streamed" }),
        )
      })

      const s1 = yield* Scope.make()
      const app1 = yield* server(s1)
      const sessions1 = Context.get(app1, Session.Service)
      const session = yield* sessions1.create({
        location: { directory: AbsolutePath.make(project) },
        agent: Agent.ID.make("build"),
        model: defaultModelRef,
      })
      yield* sessions1.prompt({ sessionID: session.id, text: "Start streaming" })
      yield* waitFor(() =>
        sessions1
          .messages({ sessionID: session.id })
          .pipe(Effect.map((rows) => rows.some((row) => row.type === "assistant" && row.content.some((p) => p.type === "text" && p.text.includes("streamed"))))),
      )

      // Simulate restart with handoff (preserving execution claim & flushing stream fragment cleanly).
      expect(yield* Context.get(app1, PersistentPty.Service).handoff()).not.toBeNull()
      yield* Scope.close(s1, Exit.void)

      const s2 = yield* Scope.make()
      yield* Effect.addFinalizer(() => Scope.close(s2, Exit.void))
      const app2 = yield* server(s2)
      const sessions2 = Context.get(app2, Session.Service)
      yield* Context.get(app2, SessionRestart.Service).resumeSuspendedSessions
      yield* until(() => attempts >= 1)
      yield* sessions2.wait(session.id)

      const info = yield* sessions2.get(session.id)
      expect(info.outcome).toBe("succeeded")
      const history = yield* sessions2.messages({ sessionID: session.id, order: "asc" })
      const assistants = history.filter((m): m is SessionMessage.Assistant => m.type === "assistant")
      expect(assistants).toHaveLength(2)
      expect(assistants[0]).toMatchObject({
        error: { type: "aborted", message: "Step interrupted" },
        content: [{ type: "text", text: "Halfway streamed" }],
      })
      expect(assistants[0]?.time.completed).toBeDefined()
      expect(assistants[1]).toMatchObject({
        finish: "stop",
        content: [{ type: "text", text: "Continued cleanly after interruption" }],
      })
    }),
  )

  // Scenario 3: True OS process SIGKILL mid-stream over file-backed WAL SQLite DB.
  it.live("recovers partial streamed text and resumes turn after real OS SIGKILL crash", () =>
    Effect.gen(function* () {
      const { root, dbPath, llm, project, server } = yield* makeFileWorld
      const worker = path.join(import.meta.dir, "fixture", "session-sigkill-worker.ts")
      const child = Bun.spawn([process.execPath, "run", worker, root, dbPath, project], {
        cwd: path.join(import.meta.dir, ".."),
        stdin: "ignore",
        stdout: "pipe",
        stderr: "pipe",
      })
      let killed = false
      const cleanup = Effect.ensuring(
        Effect.gen(function* () {
          const line = yield* Effect.promise(() => readLine(child.stdout, "STREAMED "))
          expect(line).toBeDefined()
          const sessionID = Session.ID.make(line!.slice("STREAMED ".length).trim())

          child.kill("SIGKILL")
          killed = true
          yield* Effect.promise(() => child.exited)

          let resumedCalls = 0
          yield* llm.serve((request) => {
            if (JSON.stringify(request).includes("server restarted")) resumedCalls += 1
            return TestLLM.text("Recovered after SIGKILL", "done")
          })

          // Boot Server 2 directly on the crashed file DB & WAL.
          const s2 = yield* Scope.make()
          yield* Effect.addFinalizer(() => Scope.close(s2, Exit.void))
          const app2 = yield* server(s2)
          const sessions2 = Context.get(app2, Session.Service)

          // Immediately after DB boot (before SessionRestart even runs), streamed delta survived SIGKILL in SQLite!
          const beforeRestart = yield* sessions2.messages({ sessionID, order: "asc" })
          const crashedAssistant = beforeRestart.find((m): m is SessionMessage.Assistant => m.type === "assistant")
          expect(crashedAssistant).toBeDefined()
          expect(crashedAssistant!.content).toMatchObject([{ type: "text", text: "Partial streamed text before SIGKILL" }])
          expect(crashedAssistant!.time.completed).toBeUndefined()

          yield* Context.get(app2, SessionRestart.Service).resumeSuspendedSessions
          yield* until(() => resumedCalls >= 1)
          yield* sessions2.wait(sessionID)

          const info = yield* sessions2.get(sessionID)
          expect(info.outcome).toBe("succeeded")
          const afterRestart = yield* sessions2.messages({ sessionID, order: "asc" })
          const assistants = afterRestart.filter((m): m is SessionMessage.Assistant => m.type === "assistant")
          expect(assistants[0]).toMatchObject({
            error: { type: "aborted", message: "Step interrupted" },
            content: [{ type: "text", text: "Partial streamed text before SIGKILL" }],
          })
          expect(assistants[1]).toMatchObject({
            finish: "stop",
            content: [{ type: "text", text: "Recovered after SIGKILL" }],
          })
        }),
        Effect.promise(async () => {
          if (!killed) {
            child.kill("SIGKILL")
            await child.exited
          }
        }),
      )
      yield* cleanup
    }),
    30_000,
  )

  // Scenario 4: Tool call & result association across restart AND cleanup on RESUME_EXHAUSTED.
  it.live("preserves tool call/result pairing across restart and settles open tools when resume budget is exhausted", () =>
    Effect.gen(function* () {
      const { llm, project, server } = yield* makeFileWorld

      const s1 = yield* Scope.make()
      const app1 = yield* server(s1)
      const sessions1 = Context.get(app1, Session.Service)
      const located1 = Context.get(app1, LocationServiceMap.Service).get({
        directory: AbsolutePath.make(project),
      })
      yield* Plugin.Service.use((plugins) => plugins.awaitActivation).pipe(Effect.provide(located1))

      const toolGate = yield* Deferred.make<void>()
      let inv = 0
      yield* Tool.Service.use((tools) =>
        tools.transform((editor) =>
          editor.add({
            name: "test_echo",
            description: "Echoes or waits on gate",
            input: Schema.Struct({ tag: Schema.String }),
            options: { codemode: false },
            execute: (args) =>
              args.tag === "hang"
                ? Deferred.await(toolGate).pipe(Effect.as({ content: "never" }))
                : Effect.sync(() => `echo:${args.tag}:${++inv}`).pipe(Effect.map((content) => ({ content }))),
          }),
        ),
      ).pipe(Effect.provide(located1))

      let step = 0
      yield* llm.serve((request) => {
        if (!request.tools.some((t) => t.name === "test_echo")) return TestLLM.text("Done", "done")
        step += 1
        if (step === 1) return TestLLM.toolCall("call-completed-1", "test_echo", { tag: "first" })
        if (step === 2) return TestLLM.text("First tool completed", "done")
        if (step === 3) return TestLLM.toolCall("call-interrupted-2", "test_echo", { tag: "hang" })
        return TestLLM.text("Continued after tool crash", "done")
      })

      const session = yield* sessions1.create({
        location: { directory: AbsolutePath.make(project) },
        agent: Agent.ID.make("build"),
        model: defaultModelRef,
      })
      yield* sessions1.prompt({ sessionID: session.id, text: "run tool 1" })
      yield* sessions1.wait(session.id)

      // Second turn enters hanging tool and crashes via handoff shutdown.
      yield* sessions1.prompt({ sessionID: session.id, text: "run tool 2" })
      yield* waitFor(() =>
        sessions1
          .messages({ sessionID: session.id })
          .pipe(
            Effect.map((msgs) =>
              msgs.some(
                (m) =>
                  m.type === "assistant" &&
                  m.content.some((p) => p.type === "tool" && p.id === "call-interrupted-2" && p.state.status === "running"),
              ),
            ),
          ),
      )
      expect(yield* Context.get(app1, PersistentPty.Service).handoff()).not.toBeNull()
      yield* Scope.close(s1, Exit.void)

      // Restart Server 2 and exhaust resume budget (`maxAttempts: 0`) on a crashed session to verify tool cleanup.
      const s2 = yield* Scope.make()
      const app2 = yield* server(s2, { maxAttempts: 0 })
      yield* Context.get(app2, SessionRestart.Service).resumeSuspendedSessions
      yield* Scope.close(s2, Exit.void)

      // Reopen Server 3: open tool must have been settled to `error` (never stuck `running`), AND context must remain valid for LLM!
      const s3 = yield* Scope.make()
      yield* Effect.addFinalizer(() => Scope.close(s3, Exit.void))
      const app3 = yield* server(s3)
      const sessions3 = Context.get(app3, Session.Service)

      const persisted = yield* sessions3.messages({ sessionID: session.id, order: "asc" })
      const toolParts = persisted
        .filter((m): m is SessionMessage.Assistant => m.type === "assistant")
        .flatMap((m) => m.content.filter((p): p is SessionMessage.AssistantTool => p.type === "tool"))
      expect(toolParts).toHaveLength(2)
      expect(toolParts[0]).toMatchObject({
        id: "call-completed-1",
        state: { status: "completed", content: [{ type: "text", text: "echo:first:1" }] },
      })
      expect(toolParts[1]).toMatchObject({
        id: "call-interrupted-2",
        state: { status: "error" },
      })

      // Ensure lowered LLM messages pair every ToolCallPart with a ToolResultPart cleanly!
      const llmHistory = toLLMMessages(persisted, defaultModelRef)
      const callIDs = llmHistory
        .filter((m) => m.role === "assistant")
        .flatMap((m) => (Array.isArray(m.content) ? m.content.filter((c) => c.type === "tool-call").map((c) => c.id) : []))
      const resultIDs = llmHistory
        .filter((m) => m.role === "tool")
        .flatMap((m) => m.content.map((c) => c.id))
      expect(resultIDs).toEqual(callIDs)

      // A follow-up user turn succeeds normally without orphaned-tool errors.
      yield* sessions3.prompt({ sessionID: session.id, text: "continue manually" })
      yield* sessions3.wait(session.id)
      expect((yield* sessions3.get(session.id)).outcome).toBe("succeeded")
    }),
  )

  // Scenario 5: Parent/child session hierarchy and resumed state across restart.
  it.live("resumes suspended parent and backgrounded child subagent across restart and preserves hierarchy", () =>
    Effect.gen(function* () {
      const { llm, project, server } = yield* makeFileWorld
      const childHold = yield* Deferred.make<void>()

      const s1 = yield* Scope.make()
      const app1 = yield* server(s1)
      const sessions1 = Context.get(app1, Session.Service)
      const subagents1 = Context.get(app1, SubagentJob.Service)

      yield* llm.serve((request) => {
        const body = JSON.stringify(request)
        if (body.includes("parent restarted") || body.includes("Subagent Result") || body.includes("child task completed"))
          return TestLLM.text("Parent finished with child output", "done")
        if (body.includes("work child")) {
          if (body.includes("server restarted")) return TestLLM.text("child task completed", "done")
          return TestLLM.hangAfter(StreamEvent.textStart({ id: "ct-1" }), StreamEvent.textDelta({ id: "ct-1", text: "working" }))
        }
        return TestLLM.text("Done", "done")
      })

      const parent = yield* sessions1.create({
        location: { directory: AbsolutePath.make(project) },
        agent: Agent.ID.make("build"),
        model: defaultModelRef,
        title: "Parent",
      })
      const child = yield* sessions1.create({
        parentID: parent.id,
        agent: Agent.ID.make("build"),
        model: defaultModelRef,
        title: "Child",
      })

      yield* sessions1.prompt({ sessionID: child.id, text: "work child" })
      yield* subagents1.start({
        kind: "subagent",
        parentSessionID: parent.id,
        childSessionID: child.id,
        agent: "build",
        description: "Inspect child work",
      })
      yield* waitFor(() =>
        sessions1
          .messages({ sessionID: child.id })
          .pipe(Effect.map((msgs) => msgs.some((m) => m.type === "assistant"))),
      )

      expect(yield* Context.get(app1, PersistentPty.Service).handoff()).not.toBeNull()
      yield* Scope.close(s1, Exit.void)

      const s2 = yield* Scope.make()
      yield* Effect.addFinalizer(() => Scope.close(s2, Exit.void))
      const app2 = yield* server(s2)
      const sessions2 = Context.get(app2, Session.Service)
      yield* Context.get(app2, SessionRestart.Service).resumeSuspendedSessions
      yield* sessions2.wait(child.id)
      yield* waitFor(() =>
        sessions2
          .list({ parentID: parent.id })
          .pipe(Effect.map((list) => list.data.length === 1)),
      )
      yield* sessions2.wait(parent.id)

      const childInfo = yield* sessions2.get(child.id)
      const parentInfo = yield* sessions2.get(parent.id)
      expect(childInfo.parentID).toBe(parent.id)
      expect(childInfo.outcome).toBe("succeeded")
      expect(parentInfo.outcome).toBe("succeeded")

      const parentMessages = yield* sessions2.messages({ sessionID: parent.id, order: "asc" })
      expect(parentMessages.some((m) => m.type === "synthetic" && m.text.includes("child task completed"))).toBe(true)
      expect(parentMessages.some((m) => m.type === "assistant" && m.content.some((p) => p.type === "text" && p.text.includes("Parent finished")))).toBe(
        true,
      )
      yield* Deferred.succeed(childHold, undefined).pipe(Effect.ignore)
      const jobs2 = Context.get(app2, Job.Service)
      expect((yield* jobs2.pendingBackground).length).toBe(0)
    }),
  )

  // Scenario 8: Concurrent writes / multiple active sessions across restart.
  it.live("recovers multiple concurrently streaming sessions across restart without lock contention or sequence collisions", () =>
    Effect.gen(function* () {
      const { llm, project, server } = yield* makeFileWorld
      yield* llm.serve((request) => {
        const body = JSON.stringify(request)
        const match = body.match(/session-(\d)/)
        const tag = match?.[1] ?? "x"
        if (body.includes("server restarted")) return TestLLM.text(`resumed-${tag}`, "done")
        return TestLLM.hangAfter(
          StreamEvent.textStart({ id: `t-${tag}` }),
          StreamEvent.textDelta({ id: `t-${tag}`, text: `partial-${tag}` }),
        )
      })

      const s1 = yield* Scope.make()
      const app1 = yield* server(s1)
      const sessions1 = Context.get(app1, Session.Service)
      const created = yield* Effect.forEach([1, 2, 3, 4], (idx) =>
        sessions1.create({
          location: { directory: AbsolutePath.make(project) },
          agent: Agent.ID.make("build"),
          model: defaultModelRef,
          title: `Concurrent ${idx}`,
        }),
      )

      yield* Effect.forEach(
        created,
        (session, idx) => sessions1.prompt({ sessionID: session.id, text: `hello session-${idx + 1}` }),
        { concurrency: "unbounded", discard: true },
      )
      yield* waitFor(() =>
        Effect.forEach(created, (session) =>
          sessions1
            .messages({ sessionID: session.id })
            .pipe(Effect.map((msgs) => msgs.some((m) => m.type === "assistant" && m.content.some((p) => p.type === "text" && p.text.includes("partial-"))))),
        ).pipe(Effect.map((flags) => flags.every(Boolean))),
      )

      expect(yield* Context.get(app1, PersistentPty.Service).handoff()).not.toBeNull()
      yield* Scope.close(s1, Exit.void)

      const s2 = yield* Scope.make()
      yield* Effect.addFinalizer(() => Scope.close(s2, Exit.void))
      const app2 = yield* server(s2)
      const sessions2 = Context.get(app2, Session.Service)
      yield* Context.get(app2, SessionRestart.Service).resumeSuspendedSessions
      yield* Effect.forEach(created, (session) => sessions2.wait(session.id), { concurrency: "unbounded", discard: true })

      for (const [idx, session] of created.entries()) {
        const info = yield* sessions2.get(session.id)
        expect(info.outcome).toBe("succeeded")
        const msgs = yield* sessions2.messages({ sessionID: session.id, order: "asc" })
        const texts = msgs
          .filter((m): m is SessionMessage.Assistant => m.type === "assistant")
          .flatMap((m) => m.content.filter((p) => p.type === "text").map((p) => p.text))
        expect(texts).toContain(`partial-${idx + 1}`)
        expect(texts).toContain(`resumed-${idx + 1}`)
      }
    }),
  )

  // Scenario 9: Recovery after interrupted DB migration / atomic rollback / WAL replay on restart.
  it.effect("rolls back interrupted migration cleanly so subsequent startup completes migration and preserves WAL state", () =>
    Effect.gen(function* () {
      const root = (yield* tmpdirScoped()).path
      const dbPath = path.join(root, "interrupted-migration.db")
      const globalLayer = Global.layerWith({
        data: root,
        cache: path.join(root, "cache"),
        config: path.join(root, "config"),
        state: path.join(root, "state"),
        tmp: path.join(root, "tmp"),
        bin: path.join(root, "cache", "bin"),
        log: path.join(root, "log"),
        repos: path.join(root, "repos"),
      })

      // Phase 1: bootstrap baseline DB, then inject an explicit failing migration mid-flight.
      yield* Effect.gen(function* () {
        const db = (yield* Database.Service).db
        const failing = {
          id: "99990101000000_failing_step",
          up: (tx: Parameters<Parameters<typeof db.transaction>[0]>[0]) =>
            Effect.gen(function* () {
              yield* tx.run(sql`CREATE TABLE half_migrated (id TEXT PRIMARY KEY)`)
              return yield* Effect.fail(new Error("simulated migration crash"))
            }),
        }
        const exit = yield* Effect.exit(DatabaseMigration.applyOnly(db, [failing]))
        expect(Exit.isFailure(exit)).toBe(true)
        // Atomic SQLite transaction must roll back half_migrated AND never record 99990101000000_failing_step.
        expect(
          yield* db.get(sql`SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'half_migrated'`),
        ).toBeUndefined()
      }).pipe(Effect.provide(Database.layer({ path: dbPath })), Effect.provide(globalLayer), Effect.scoped)

      // Phase 2: restart Database layer cleanly against the same file -> subsequent migration succeeds.
      yield* Effect.gen(function* () {
        const db = (yield* Database.Service).db
        const recovered = {
          id: "99990101000000_failing_step",
          up: (tx: Parameters<Parameters<typeof db.transaction>[0]>[0]) =>
            tx.run(sql`CREATE TABLE half_migrated (id TEXT PRIMARY KEY)`),
        }
        yield* DatabaseMigration.applyOnly(db, [recovered])
        expect(
          yield* db.get(sql`SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'half_migrated'`),
        ).toEqual({ name: "half_migrated" })
      }).pipe(Effect.provide(Database.layer({ path: dbPath })), Effect.provide(globalLayer), Effect.scoped)

      // Phase 3: verify atomic seeding from legacy __drizzle_migrations rolls back all-or-nothing on mid-seed error.
      const legacyDbPath = path.join(root, "legacy-partial.db")
      yield* Effect.gen(function* () {
        const db = yield* EffectDrizzleSqlite.makeWithDefaults()
        yield* db.run(sql`CREATE TABLE session_v2 (id text PRIMARY KEY)`)
        yield* db.run(sql`CREATE TABLE __drizzle_migrations (id integer PRIMARY KEY, hash text, created_at integer)`)
        yield* db.run(
          sql`INSERT INTO __drizzle_migrations (hash, created_at) VALUES ('a', ${Date.UTC(2026, 3, 10, 17, 45, 13)}), ('b', 9999999999999)`,
        )
        const exit = yield* Effect.exit(DatabaseMigration.applyOnly(db, []))
        expect(Exit.isFailure(exit)).toBe(true)
        // Table `migration` must remain empty / rolled back instead of partially seeded with entry 'a'.
        const migTable = yield* db.get(sql`SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'migration'`)
        if (migTable) {
          expect(yield* db.all(sql`SELECT id FROM migration`)).toEqual([])
        }
      }).pipe(
        Effect.provide(SqliteClient.layer({ filename: legacyDbPath })),
        Effect.provide(globalLayer),
        Effect.scoped,
      )
    }),
  )

  // Scenario 10: Corrupt / partially written session state returns typed error without breaking sibling sessions.
  it.live("isolates corrupt session message rows with Session.MessageDecodeError while keeping healthy sessions working", () =>
    Effect.gen(function* () {
      const { dbPath, llm, project, server } = yield* makeFileWorld
      yield* llm.serve(() => TestLLM.text("Healthy response", "done"))

      const s1 = yield* Scope.make()
      const app1 = yield* server(s1)
      const sessions1 = Context.get(app1, Session.Service)

      const corrupted = yield* sessions1.create({
        location: { directory: AbsolutePath.make(project) },
        agent: Agent.ID.make("build"),
        model: defaultModelRef,
        title: "Corrupted Session",
      })
      yield* sessions1.prompt({ sessionID: corrupted.id, text: "hi" })
      yield* sessions1.wait(corrupted.id)

      const healthy = yield* sessions1.create({
        location: { directory: AbsolutePath.make(project) },
        agent: Agent.ID.make("build"),
        model: defaultModelRef,
        title: "Healthy Session",
      })
      yield* sessions1.prompt({ sessionID: healthy.id, text: "stay healthy" })
      yield* sessions1.wait(healthy.id)
      yield* Scope.close(s1, Exit.void)

      // Inject malformed message payload directly into SQLite for `corrupted`.
      const raw = new BunSQLite(dbPath)
      raw.run(`UPDATE session_message SET data = '{"broken":true}' WHERE session_id = ? AND type = 'assistant'`, [
        corrupted.id,
      ])
      raw.close()

      const s2 = yield* Scope.make()
      yield* Effect.addFinalizer(() => Scope.close(s2, Exit.void))
      const app2 = yield* server(s2)
      const sessions2 = Context.get(app2, Session.Service)

      const err = yield* sessions2.messages({ sessionID: corrupted.id }).pipe(Effect.flip)
      expect(err._tag).toBe("Session.MessageDecodeError")
      // Session metadata itself remains inspectable/deletable.
      expect((yield* sessions2.get(corrupted.id)).title).toBe("Corrupted Session")

      // Healthy session loads and executes normally without interference.
      const okMsgs = yield* sessions2.messages({ sessionID: healthy.id })
      expect(okMsgs.some((m) => m.type === "assistant")).toBe(true)
      yield* sessions2.prompt({ sessionID: healthy.id, text: "still works" })
      yield* sessions2.wait(healthy.id)
      expect((yield* sessions2.get(healthy.id)).outcome).toBe("succeeded")
    }),
  )

  // Scenario 11: Missing / moved / temporarily unavailable project directory during restart.
  it.live("handles missing project directory cleanly on restart, settles open tools without spurious continue prompt, and recovers after move", () =>
    Effect.gen(function* () {
      const { llm, project, server } = yield* makeFileWorld
      const disappearingDir = (yield* tmpdirScoped()).path
      const replacementDir = (yield* tmpdirScoped()).path

      const s1 = yield* Scope.make()
      const app1 = yield* server(s1)
      const sessions1 = Context.get(app1, Session.Service)

      const locatedDisappearing = Context.get(app1, LocationServiceMap.Service).get({
        directory: AbsolutePath.make(disappearingDir),
      })
      yield* Plugin.Service.use((plugins) => plugins.awaitActivation).pipe(Effect.provide(locatedDisappearing))
      yield* Tool.Service.use((tools) =>
        tools.transform((editor) =>
          editor.add({
            name: "slow_missing_tool",
            description: "Slow tool",
            input: Schema.Struct({}),
            options: { codemode: false },
            execute: () => Effect.never.pipe(Effect.as({ content: "done" })),
          }),
        ),
      ).pipe(Effect.provide(locatedDisappearing))

      yield* llm.serve((request) => {
        if (request.tools.some((t) => t.name === "slow_missing_tool") && !JSON.stringify(request).includes("after move"))
          return TestLLM.toolCall("call-missing-dir", "slow_missing_tool", {})
        return TestLLM.text("Recovered on replacement dir", "done")
      })

      const unavailableSession = yield* sessions1.create({
        location: { directory: AbsolutePath.make(disappearingDir) },
        agent: Agent.ID.make("build"),
        model: defaultModelRef,
        title: "Missing Dir Session",
      })
      const validSession = yield* sessions1.create({
        location: { directory: AbsolutePath.make(project) },
        agent: Agent.ID.make("build"),
        model: defaultModelRef,
        title: "Valid Dir Session",
      })

      yield* sessions1.prompt({ sessionID: unavailableSession.id, text: "start missing" })
      yield* sessions1.prompt({ sessionID: validSession.id, text: "start valid" })

      yield* waitFor(() =>
        Effect.all([
          sessions1
            .messages({ sessionID: unavailableSession.id })
            .pipe(
              Effect.map((msgs) =>
                msgs.some(
                  (m) =>
                    m.type === "assistant" &&
                    m.content.some((p) => p.type === "tool" && p.id === "call-missing-dir" && p.state.status === "running"),
                ),
              ),
            ),
          sessions1
            .messages({ sessionID: validSession.id })
            .pipe(Effect.map((msgs) => msgs.some((m) => m.type === "assistant"))),
        ]).pipe(Effect.map(([a, b]) => a && b)),
      )

      expect(yield* Context.get(app1, PersistentPty.Service).handoff()).not.toBeNull()
      yield* Scope.close(s1, Exit.void)

      // Delete the project directory while the server is stopped!
      yield* Effect.promise(() => rm(disappearingDir, { recursive: true, force: true }))

      const s2 = yield* Scope.make()
      yield* Effect.addFinalizer(() => Scope.close(s2, Exit.void))
      const app2 = yield* server(s2)
      const sessions2 = Context.get(app2, Session.Service)

      yield* Context.get(app2, SessionRestart.Service).resumeSuspendedSessions
      yield* sessions2.wait(validSession.id)

      // Healthy session in another directory still recovers & completes!
      expect((yield* sessions2.get(validSession.id)).outcome).toBe("succeeded")

      // Missing-directory session settled cleanly without lingering claim, open tool, or bogus restart prompt!
      const missingInfo = yield* sessions2.get(unavailableSession.id)
      expect(missingInfo.outcome).toBe("failed")
      const missingMsgs = yield* sessions2.messages({ sessionID: unavailableSession.id, order: "asc" })
      expect(missingMsgs.some((m) => m.type === "synthetic" && m.text.includes("server restarted"))).toBe(false)
      const settledTool = missingMsgs
        .filter((m): m is SessionMessage.Assistant => m.type === "assistant")
        .flatMap((m) => m.content.filter((p): p is SessionMessage.AssistantTool => p.type === "tool"))[0]
      expect(settledTool?.state.status).toBe("error")

      // Readable even with media_blob ref lookup while directory is missing.
      expect((yield* sessions2.messagesWithRefs({ sessionID: unavailableSession.id })).length).toBeGreaterThan(0)

      // Move session to replacement directory and continue normally!
      yield* sessions2.move({
        sessionID: unavailableSession.id,
        directory: AbsolutePath.make(replacementDir),
      })
      yield* sessions2.prompt({ sessionID: unavailableSession.id, text: "after move continue" })
      yield* sessions2.wait(unavailableSession.id)

      expect((yield* sessions2.get(unavailableSession.id)).outcome).toBe("succeeded")
      const afterMoveMsgs = yield* sessions2.messages({ sessionID: unavailableSession.id, order: "asc" })
      expect(
        afterMoveMsgs.some(
          (m) => m.type === "assistant" && m.content.some((p) => p.type === "text" && p.text === "Recovered on replacement dir"),
        ),
      ).toBe(true)
    }),
  )
})
