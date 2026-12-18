import fs from "node:fs/promises"
import path from "node:path"
import { parseArgs } from "node:util"
import { Effect, Stream } from "effect"
import { AIError, AuthenticationError, StreamEvent } from "../../../ai/src/effect"
import { startFullStackServer, TEST_MODEL_REF, TestLLM } from "./fullstack-server"

type ScenarioCommand =
  | { readonly kind: "echo_stream"; readonly chunks?: readonly string[] }
  | { readonly kind: "read_file"; readonly path: string; readonly summaryPrefix?: string }
  | { readonly kind: "multi_read"; readonly paths: readonly [string, string] }
  | { readonly kind: "write_file"; readonly path: string; readonly content: string }
  | { readonly kind: "read_missing"; readonly path?: string }
  | { readonly kind: "secret_error"; readonly bearer: string; readonly queryKey: string }
  | { readonly kind: "hang_stream"; readonly initialText?: string }
  | { readonly kind: "text"; readonly text: string }

const args = parseArgs({
  options: {
    port: { type: "string" },
  },
}).values

const server = await startFullStackServer({
  port: args.port ? Number(args.port) : undefined,
})

let currentScenario: ScenarioCommand = { kind: "text", text: "Ready." }
let stepIndex = 0
let lastObservedMessages = ""
let observedToolOutput = ""

function applyScenario() {
  stepIndex = 0
  server.setResponder((request) => {
    stepIndex += 1
    lastObservedMessages = JSON.stringify(request.messages)
    switch (currentScenario.kind) {
      case "echo_stream": {
        const chunks = currentScenario.chunks ?? ["Hello ", "through live SSE!"]
        return Stream.fromIterable([
          StreamEvent.textStart({ id: "t_echo" }),
          StreamEvent.textDelta({ id: "t_echo", text: chunks[0] ?? "" }),
        ]).pipe(
          Stream.concat(
            Stream.fromEffect(Effect.sleep("70 millis")).pipe(
              Stream.flatMap(() =>
                Stream.fromIterable([
                  ...chunks.slice(1).map((text) => StreamEvent.textDelta({ id: "t_echo", text })),
                  StreamEvent.textEnd({ id: "t_echo" }),
                  StreamEvent.finish({ reason: "stop" }),
                ]),
              ),
            ),
          ),
        )
      }
      case "read_file": {
        if (stepIndex === 1) {
          return TestLLM.toolCall("call_daemon_read", "read", { path: currentScenario.path })
        }
        observedToolOutput = lastObservedMessages
        return TestLLM.text(
          `${currentScenario.summaryPrefix ?? "Read verified"}: ${currentScenario.path}`,
          "t_read_done",
        )
      }
      case "multi_read": {
        if (stepIndex === 1) {
          return TestLLM.toolCalls(
            StreamEvent.toolCall({ id: "call_daemon_m1", name: "read", input: { path: currentScenario.paths[0] } }),
            StreamEvent.toolCall({ id: "call_daemon_m2", name: "read", input: { path: currentScenario.paths[1] } }),
          )
        }
        observedToolOutput = lastObservedMessages
        return TestLLM.text(
          `Verified both ${currentScenario.paths[0]} and ${currentScenario.paths[1]}.`,
          "t_multi_done",
        )
      }
      case "write_file": {
        if (stepIndex === 1) {
          return TestLLM.toolCall("call_daemon_write", "write", {
            path: currentScenario.path,
            content: currentScenario.content,
          })
        }
        observedToolOutput = lastObservedMessages
        if (lastObservedMessages.includes("declined") || lastObservedMessages.includes("rejected")) {
          return TestLLM.text(`Permission rejected for ${currentScenario.path}.`, "t_write_rejected")
        }
        return TestLLM.text(`Wrote ${currentScenario.path} after approval.`, "t_write_done")
      }
      case "read_missing": {
        const missing = currentScenario.path ?? "missing-file-acceptance.txt"
        if (stepIndex === 1) {
          return TestLLM.toolCall("call_daemon_missing", "read", { path: missing })
        }
        observedToolOutput = lastObservedMessages
        return TestLLM.text(`Reported failure reading ${missing}.`, "t_missing_done")
      }
      case "secret_error": {
        return TestLLM.failAfter(
          new AIError({
            reason: new AuthenticationError({
              message: `Auth error Bearer ${currentScenario.bearer} at https://api.example.com?api_key=${currentScenario.queryKey}`,
            }),
          }),
          StreamEvent.textStart({ id: "t_secret" }),
          StreamEvent.textDelta({ id: "t_secret", text: "Started before error" }),
        )
      }
      case "hang_stream": {
        return TestLLM.hangAfter(
          StreamEvent.textStart({ id: "t_hang" }),
          StreamEvent.textDelta({ id: "t_hang", text: currentScenario.initialText ?? "Streaming before cancel" }),
        )
      }
      case "text": {
        return TestLLM.text(currentScenario.text, "t_plain")
      }
    }
  })
}

applyScenario()

const control = Bun.serve({
  hostname: "127.0.0.1",
  port: 0,
  async fetch(request) {
    const url = new URL(request.url)
    if (request.method === "POST" && url.pathname === "/_control/scenario") {
      currentScenario = (await request.json()) as ScenarioCommand
      observedToolOutput = ""
      applyScenario()
      return Response.json({ ok: true })
    }
    if (request.method === "POST" && url.pathname === "/_control/workspace-file") {
      const body = (await request.json()) as { path: string; content: string }
      const target = path.join(server.workspace, body.path)
      await fs.mkdir(path.dirname(target), { recursive: true })
      await fs.writeFile(target, body.content, "utf8")
      return Response.json({ path: target })
    }
    if (request.method === "GET" && url.pathname === "/_control/workspace-file") {
      const rel = url.searchParams.get("path") ?? ""
      const target = path.join(server.workspace, rel)
      const exists = await fs.access(target).then(
        () => true,
        () => false,
      )
      const content = exists ? await fs.readFile(target, "utf8") : undefined
      return Response.json({ exists, content })
    }
    if (request.method === "GET" && url.pathname === "/_control/observed") {
      return Response.json({ lastObservedMessages, observedToolOutput })
    }
    if (request.method === "GET" && url.pathname === "/_control/db/session") {
      const sessionID = url.searchParams.get("sessionID") ?? ""
      using db = server.openSqlite()
      const sessionRow = db
        .query<Record<string, unknown>, [string]>(`SELECT id, title, idle_outcome, time_suspended FROM session_v2 WHERE id = ?`)
        .get(sessionID)
      const messages = db
        .query<{ id: string; type: string; seq: number; data: string }, [string]>(
          `SELECT id, type, seq, data FROM session_message WHERE session_id = ? ORDER BY seq ASC`,
        )
        .all(sessionID)
      const parts = db
        .query<{ message_id: string; ordinal: number; type: string; call_id: string | null; data: string }, [string]>(
          `SELECT message_id, ordinal, type, call_id, data FROM session_part WHERE session_id = ? ORDER BY message_id, ordinal`,
        )
        .all(sessionID)
      return Response.json({ sessionRow, messages, parts })
    }
    if (request.method === "POST" && url.pathname === "/_control/restart") {
      const body = (await request.json().catch(() => ({}))) as { resumeSuspended?: boolean }
      const nextUrl = await server.restart({ resumeSuspended: body.resumeSuspended ?? false })
      return Response.json({ appUrl: nextUrl })
    }
    if (request.method === "POST" && url.pathname === "/_control/shutdown") {
      setTimeout(async () => {
        control.stop(true)
        await server[Symbol.asyncDispose]()
        process.exit(0)
      }, 20)
      return Response.json({ ok: true })
    }
    return new Response("Not Found", { status: 404 })
  },
})

const info = {
  appUrl: server.baseUrl,
  ctrlUrl: control.url.toString().replace(/\/$/, ""),
  workspace: server.workspace,
  dbPath: server.dbPath,
  modelRef: TEST_MODEL_REF,
}

process.stdout.write(`ACCEPTANCE_DAEMON_READY:${JSON.stringify(info)}\n`)
