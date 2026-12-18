import { afterAll, describe, expect, test } from "bun:test"
import fs from "node:fs/promises"
import path from "node:path"
import { Effect, Stream } from "effect"
import { AIError, AuthenticationError, StreamEvent } from "../../ai/src/effect"
import { TestLLM } from "../../ai/src/testing"
import { OpenCode, type OpenCodeEvent, type SessionMessageAssistant } from "@opencode/client/promise"
import { startFullStackServer, TEST_MODEL_REF } from "./fixture/fullstack-server"

type CollectedEvents = {
  readonly all: OpenCodeEvent[]
  readonly waitFor: (
    predicate: (event: OpenCodeEvent) => boolean,
    label: string,
    timeoutMs?: number,
  ) => Promise<OpenCodeEvent>
  readonly close: () => void
}

async function subscribeEvents(api: ReturnType<typeof OpenCode.make>): Promise<CollectedEvents> {
  const abort = new AbortController()
  const all: OpenCodeEvent[] = []
  const waiters = new Set<{
    predicate: (event: OpenCodeEvent) => boolean
    resolve: (event: OpenCodeEvent) => void
  }>()
  const connected = Promise.withResolvers<void>()

  const iterator = api.event.subscribe({ signal: abort.signal })[Symbol.asyncIterator]()
  void (async () => {
    try {
      while (!abort.signal.aborted) {
        const next = await iterator.next()
        if (next.done) break
        const event = next.value
        all.push(event)
        if (event.type === "server.connected") connected.resolve()
        for (const waiter of Array.from(waiters)) {
          if (waiter.predicate(event)) {
            waiters.delete(waiter)
            waiter.resolve(event)
          }
        }
      }
    } catch {
      connected.resolve()
    }
  })()

  await Promise.race([
    connected.promise,
    new Promise((_, reject) => setTimeout(() => reject(new Error("Timed out waiting for SSE connect")), 5000)),
  ])

  return {
    all,
    waitFor(predicate, label, timeoutMs = 15_000) {
      const existing = all.find(predicate)
      if (existing) return Promise.resolve(existing)
      return new Promise<OpenCodeEvent>((resolve, reject) => {
        const entry = {
          predicate,
          resolve: (event: OpenCodeEvent) => {
            clearTimeout(timer)
            resolve(event)
          },
        }
        const timer = setTimeout(() => {
          waiters.delete(entry)
          reject(new Error(`Timed out waiting for SSE event: ${label}`))
        }, timeoutMs)
        waiters.add(entry)
      })
    },
    close() {
      abort.abort()
    },
  }
}

async function fileExists(target: string) {
  return fs.access(target).then(
    () => true,
    () => false,
  )
}

async function listMessages(api: ReturnType<typeof OpenCode.make>, sessionID: string) {
  return (await api.message.list({ sessionID, order: "asc", limit: 100 })).data
}

describe("Phase 7.1 full-stack HTTP + Core + SQLite + SSE execution acceptance gate", () => {
  const disposables: Array<AsyncDisposable> = []

  afterAll(async () => {
    for (const item of disposables.splice(0)) {
      await Promise.resolve(item[Symbol.asyncDispose]()).catch(() => {})
    }
  })

  test("executes streaming, single/multi tool calls, permission approval/rejection, failures, cancellation, secret redaction, and server restart persistence", async () => {
    const server = await startFullStackServer()
    disposables.push(server)

    const sampleA = path.join(server.workspace, "alpha.txt")
    const sampleB = path.join(server.workspace, "beta.txt")
    const approvedOut = path.join(server.workspace, "approved-write.txt")
    const rejectedOut = path.join(server.workspace, "rejected-write.txt")
    await fs.writeFile(sampleA, "ALPHA_CONTENT_111\n", "utf8")
    await fs.writeFile(sampleB, "BETA_CONTENT_222\n", "utf8")

    const client = OpenCode.make({ baseUrl: server.baseUrl })
    let events = await subscribeEvents(client)

    // Verify configured deterministic provider & model appear natively through /api/provider and /api/model.
    const providers = await client.provider.list({ location: { directory: server.workspace } })
    expect(providers.data.some((p) => p.id === "custom")).toBe(true)

    const created = await client.session.create({
      title: "Acceptance Full-Stack Session",
      location: { directory: server.workspace },
      model: TEST_MODEL_REF,
      permissions: [
        { action: "read", resource: "*", effect: "allow" },
        { action: "edit", resource: "*", effect: "ask" },
      ],
    })
    const sessionID = created.id

    // --- Scenario 1: Streamed assistant text across real incremental chunks ---
    let streamTurn = 0
    server.setResponder(() => {
      streamTurn += 1
      return Stream.fromIterable([
        StreamEvent.textStart({ id: "t_stream" }),
        StreamEvent.textDelta({ id: "t_stream", text: "Hello " }),
      ]).pipe(
        Stream.concat(
          Stream.fromEffect(Effect.sleep("80 millis")).pipe(
            Stream.flatMap(() =>
              Stream.fromIterable([
                StreamEvent.textDelta({ id: "t_stream", text: "from local stack!" }),
                StreamEvent.textEnd({ id: "t_stream" }),
                StreamEvent.finish({ reason: "stop" }),
              ]),
            ),
          ),
        ),
      )
    })

    await client.session.prompt({ sessionID, text: "Say hello" })
    await events.waitFor(
      (e) => e.type === "session.text.delta" && e.data.sessionID === sessionID && e.data.delta.includes("Hello "),
      "scenario 1 first incremental text delta",
    )
    await events.waitFor(
      (e) => e.type === "session.execution.succeeded" && e.data.sessionID === sessionID,
      "scenario 1 succeeded",
    )

    expect(streamTurn).toBe(1)
    const streamedText = events.all
      .filter((e) => e.type === "session.text.delta" && e.data.sessionID === sessionID)
      .map((e) => (e.type === "session.text.delta" ? e.data.delta : ""))
      .join("")
    expect(streamedText).toContain("Hello from local stack!")

    const afterTurn1 = await listMessages(client, sessionID)
    const assistant1 = afterTurn1.find((m): m is SessionMessageAssistant => m.type === "assistant")
    expect(assistant1?.content).toEqual([{ type: "text", text: "Hello from local stack!" }])

    // --- Scenarios 2, 3, 4: Assistant invokes real `read` tool, receives real file output, produces final answer ---
    let seenReadOutput = ""
    let turn2Step = 0
    server.setResponder((request) => {
      turn2Step += 1
      if (turn2Step === 1) {
        return TestLLM.toolCall("call_read_a", "read", { path: "alpha.txt" })
      }
      seenReadOutput = JSON.stringify(request.messages)
      return TestLLM.text("Verified alpha content via real read tool.", "t_read_final")
    })

    const beforeTurn2Count = afterTurn1.length
    const countBefore2 = events.all.length
    await client.session.prompt({ sessionID, text: "Read alpha.txt and confirm" })
    await events.waitFor(
      (e) =>
        events.all.indexOf(e) >= countBefore2 &&
        e.type === "session.execution.succeeded" &&
        e.data.sessionID === sessionID,
      "scenario 2-4 succeeded",
    )

    expect(turn2Step).toBe(2)
    expect(seenReadOutput).toContain("ALPHA_CONTENT_111")
    const afterTurn2 = await listMessages(client, sessionID)
    const turn2Assistants = afterTurn2.slice(beforeTurn2Count).filter((m): m is SessionMessageAssistant => m.type === "assistant")
    const readToolPart = turn2Assistants.flatMap((m) => m.content).find((p) => p.type === "tool" && p.id === "call_read_a")
    expect(readToolPart?.type === "tool" ? readToolPart.state.status : undefined).toBe("completed")
    expect(turn2Assistants.at(-1)?.content.some((p) => p.type === "text" && p.text.includes("Verified alpha content"))).toBe(true)

    // --- Scenario 5: Multiple tool calls associated with the correct assistant message ---
    let seenMultiOutput = ""
    let turn3Step = 0
    server.setResponder((request) => {
      turn3Step += 1
      if (turn3Step === 1) {
        return TestLLM.toolCalls(
          StreamEvent.toolCall({ id: "call_multi_a", name: "read", input: { path: "alpha.txt" } }),
          StreamEvent.toolCall({ id: "call_multi_b", name: "read", input: { path: "beta.txt" } }),
        )
      }
      seenMultiOutput = JSON.stringify(request.messages)
      return TestLLM.text("Combined alpha and beta reads.", "t_multi_final")
    })

    const beforeTurn3Count = afterTurn2.length
    const countBefore3 = events.all.length
    await client.session.prompt({ sessionID, text: "Read both alpha.txt and beta.txt" })
    await events.waitFor(
      (e) =>
        events.all.indexOf(e) >= countBefore3 &&
        e.type === "session.execution.succeeded" &&
        e.data.sessionID === sessionID,
      "scenario 5 succeeded",
    )

    expect(seenMultiOutput).toContain("ALPHA_CONTENT_111")
    expect(seenMultiOutput).toContain("BETA_CONTENT_222")
    const afterTurn3 = await listMessages(client, sessionID)
    const turn3Assistants = afterTurn3.slice(beforeTurn3Count).filter((m): m is SessionMessageAssistant => m.type === "assistant")
    const multiToolOwner = turn3Assistants.find((m) =>
      m.content.some((p) => p.type === "tool" && p.id === "call_multi_a"),
    )
    const multiToolIds = (multiToolOwner?.content ?? [])
      .filter((p) => p.type === "tool" && p.state.status === "completed")
      .map((p) => (p.type === "tool" ? p.id : ""))
    expect(multiToolIds).toEqual(["call_multi_a", "call_multi_b"])

    // --- Scenario 6: Permission-required tool waits for approval and resumes after approval ---
    let turn4Step = 0
    server.setResponder(() => {
      turn4Step += 1
      if (turn4Step === 1) {
        return TestLLM.toolCall("call_write_ok", "write", {
          path: "approved-write.txt",
          content: "APPROVED_DISK_CONTENT",
        })
      }
      return TestLLM.text("Approved file written.", "t_write_ok")
    })

    const countBefore4 = events.all.length
    await client.session.prompt({ sessionID, text: "Write approved-write.txt" })
    const permAsked1 = await events.waitFor(
      (e) => events.all.indexOf(e) >= countBefore4 && e.type === "permission.asked" && e.data.sessionID === sessionID,
      "scenario 6 permission.asked",
    )
    if (permAsked1.type !== "permission.asked") throw new Error("Expected permission.asked")

    // Tool is still waiting; file must not exist on disk yet.
    expect(await fileExists(approvedOut)).toBe(false)
    const pendingList = await client.permission.list({ sessionID })
    expect(pendingList.some((item) => item.id === permAsked1.data.id)).toBe(true)

    await client.permission.reply({
      sessionID,
      requestID: permAsked1.data.id,
      decision: "once",
    })
    await events.waitFor(
      (e) =>
        events.all.indexOf(e) >= countBefore4 &&
        e.type === "session.execution.succeeded" &&
        e.data.sessionID === sessionID,
      "scenario 6 resumed after approval",
    )
    expect(await fs.readFile(approvedOut, "utf8")).toBe("APPROVED_DISK_CONTENT")

    // --- Scenario 7: Rejected permission does NOT execute the protected tool ---
    let turn5Step = 0
    server.setResponder(() => {
      turn5Step += 1
      if (turn5Step === 1) {
        return TestLLM.toolCall("call_write_reject", "write", {
          path: "rejected-write.txt",
          content: "SHOULD_NOT_EXIST",
        })
      }
      return TestLLM.text("Unexpected continuation after reject", "t_unexpected")
    })

    const countBefore5 = events.all.length
    await client.session.prompt({ sessionID, text: "Write rejected-write.txt" })
    const permAsked2 = await events.waitFor(
      (e) => events.all.indexOf(e) >= countBefore5 && e.type === "permission.asked" && e.data.sessionID === sessionID,
      "scenario 7 permission.asked",
    )
    if (permAsked2.type !== "permission.asked") throw new Error("Expected permission.asked")

    await client.permission.reply({
      sessionID,
      requestID: permAsked2.data.id,
      decision: "reject",
    })
    await events.waitFor(
      (e) =>
        events.all.indexOf(e) >= countBefore5 &&
        (e.type === "session.execution.failed" ||
          e.type === "session.execution.interrupted" ||
          e.type === "session.execution.succeeded") &&
        e.data.sessionID === sessionID,
      "scenario 7 terminal after reject",
    )
    expect(await fileExists(rejectedOut)).toBe(false)

    // --- Scenario 8: Tool failure appears as a genuine failure, not successful completion ---
    let turn6Step = 0
    server.setResponder(() => {
      turn6Step += 1
      if (turn6Step === 1) {
        return TestLLM.toolCall("call_read_missing", "read", { path: "does-not-exist-anywhere.txt" })
      }
      return TestLLM.text("Reported missing file error.", "t_missing_final")
    })

    const beforeTurn6Count = (await listMessages(client, sessionID)).length
    const countBefore6 = events.all.length
    await client.session.prompt({ sessionID, text: "Read missing file" })
    await events.waitFor(
      (e) =>
        events.all.indexOf(e) >= countBefore6 &&
        e.type === "session.execution.succeeded" &&
        e.data.sessionID === sessionID,
      "scenario 8 succeeded after tool failure",
    )
    const afterTurn6 = await listMessages(client, sessionID)
    const turn6Assistants = afterTurn6.slice(beforeTurn6Count).filter((m): m is SessionMessageAssistant => m.type === "assistant")
    const failedTool = turn6Assistants.flatMap((m) => m.content).find((p) => p.type === "tool" && p.id === "call_read_missing")
    expect(failedTool?.type === "tool" ? failedTool.state.status : undefined).toBe("error")

    // --- Scenario 11: Secret-bearing provider errors are redacted before reaching SSE / HTTP / SQLite ---
    server.setResponder(() =>
      TestLLM.failAfter(
        new AIError({
          reason: new AuthenticationError({
            message:
              "Auth rejected Bearer super_secret_provider_token_123 at https://api.example.com?api_key=query_secret_abc",
          }),
        }),
        StreamEvent.textStart({ id: "t_secret_fail" }),
        StreamEvent.textDelta({ id: "t_secret_fail", text: "Started before error" }),
      ),
    )

    const countBefore7 = events.all.length
    await client.session.prompt({ sessionID, text: "Trigger provider error" })
    const failedEvent = await events.waitFor(
      (e) =>
        events.all.indexOf(e) >= countBefore7 &&
        e.type === "session.execution.failed" &&
        e.data.sessionID === sessionID,
      "scenario 11 failed event",
    )
    if (failedEvent.type !== "session.execution.failed") throw new Error("Expected failed event")
    expect(failedEvent.data.error.message).not.toContain("super_secret_provider_token_123")
    expect(failedEvent.data.error.message).not.toContain("query_secret_abc")
    expect(failedEvent.data.error.message).toContain("[REDACTED]")

    const afterSecretErr = await listMessages(client, sessionID)
    const assistant7 = afterSecretErr.filter((m): m is SessionMessageAssistant => m.type === "assistant").at(-1)!
    expect(assistant7.error?.message).toBeDefined()
    expect(assistant7.error?.message ?? "").not.toContain("super_secret_provider_token_123")
    expect(assistant7.error?.message ?? "").not.toContain("query_secret_abc")
    expect(assistant7.error?.message ?? "").toContain("[REDACTED]")

    // --- Scenario 9: User cancellation interrupts active execution ---
    server.setResponder(() =>
      TestLLM.hangAfter(
        StreamEvent.textStart({ id: "t_cancel" }),
        StreamEvent.textDelta({ id: "t_cancel", text: "Partial work before cancel" }),
      ),
    )

    const countBefore8 = events.all.length
    await client.session.prompt({ sessionID, text: "Start long work to cancel" })
    await events.waitFor(
      (e) =>
        events.all.indexOf(e) >= countBefore8 &&
        e.type === "session.text.delta" &&
        e.data.delta === "Partial work before cancel",
      "scenario 9 partial text delta",
    )

    const interrupted = await client.session.interrupt({ sessionID })
    expect(interrupted.interrupted).toBe(true)
    await events.waitFor(
      (e) =>
        events.all.indexOf(e) >= countBefore8 &&
        e.type === "session.execution.interrupted" &&
        e.data.sessionID === sessionID,
      "scenario 9 execution interrupted",
    )

    const sessionAfterCancel = await client.session.get({ sessionID })
    expect(sessionAfterCancel.outcome).toBe("interrupted")

    // Verify SQLite rows directly before server shutdown.
    const preRestartCount = (await listMessages(client, sessionID)).length
    {
      using db = server.openSqlite()
      const msgRows = db
        .query<{ id: string; type: string; data: string }, [string]>(
          `SELECT id, type, data FROM session_message WHERE session_id = ? ORDER BY seq ASC`,
        )
        .all(sessionID)
      expect(msgRows.length).toBe(preRestartCount)
      const partRows = db
        .query<{ message_id: string; type: string; call_id: string | null }, [string]>(
          `SELECT message_id, type, call_id FROM session_part WHERE session_id = ?`,
        )
        .all(sessionID)
      expect(partRows.some((p) => p.type === "tool" && p.call_id === "call_multi_a")).toBe(true)
      expect(partRows.some((p) => p.type === "tool" && p.call_id === "call_multi_b")).toBe(true)
      expect(partRows.some((p) => p.type === "tool" && p.call_id === "call_read_missing")).toBe(true)
      const dumped = JSON.stringify(msgRows)
      expect(dumped).not.toContain("super_secret_provider_token_123")
      expect(dumped).not.toContain("query_secret_abc")
    }

    // --- Scenario 10 & Part 4: Shut down during an unsettled running turn, restart Server 2 on SAME SQLite DB ---
    const restartSession = await client.session.create({
      title: "Restart Interrupted Session",
      location: { directory: server.workspace },
      model: TEST_MODEL_REF,
    })
    server.setResponder(() =>
      TestLLM.hangAfter(
        StreamEvent.textStart({ id: "t_shutdown" }),
        StreamEvent.textDelta({ id: "t_shutdown", text: "In-flight before server shutdown" }),
      ),
    )
    const countBeforeShutdown = events.all.length
    await client.session.prompt({ sessionID: restartSession.id, text: "Run until server shutdown" })
    await events.waitFor(
      (e) =>
        events.all.indexOf(e) >= countBeforeShutdown &&
        e.type === "session.text.delta" &&
        e.data.delta === "In-flight before server shutdown",
      "restart session partial text delta",
    )

    events.close()
    await server.stopServer()

    // Restart Server 2 against the SAME temporary SQLite file without auto-resume so interrupted state is inspectable.
    await server.startServer({ resumeSuspended: false })
    const client2 = OpenCode.make({ baseUrl: server.baseUrl })

    // Reopening completed + cancelled session creates zero duplicate messages and preserves all tool relationships.
    const reloadedMain = await client2.session.get({ sessionID })
    expect(reloadedMain.outcome).toBe("interrupted")
    const reloadedMessages = await listMessages(client2, sessionID)
    expect(reloadedMessages.length).toBe(preRestartCount)
    const uniqueMainIds = new Set(reloadedMessages.map((m) => m.id))
    expect(uniqueMainIds.size).toBe(reloadedMessages.length)

    // Cancelled assistant message stays aborted (not falsely marked finished: "stop").
    const cancelledAssistant = reloadedMessages
      .filter((m): m is SessionMessageAssistant => m.type === "assistant")
      .at(-1)!
    expect(cancelledAssistant.finish).not.toBe("stop")

    // Unsettled shutdown turn in restartSession was NOT falsely marked completed.
    const restartedMsgs = await listMessages(client2, restartSession.id)
    const shutdownAssistant = restartedMsgs.find((m): m is SessionMessageAssistant => m.type === "assistant")
    expect(shutdownAssistant).toBeDefined()
    expect(shutdownAssistant?.finish).not.toBe("stop")
    const shutdownSessionInfo = await client2.session.get({ sessionID: restartSession.id })
    expect(shutdownSessionInfo.outcome).not.toBe("succeeded")

    // Reopening the same session via HTTP a second time yields identical message IDs (zero duplicates).
    const reloadedAgain = await listMessages(client2, restartSession.id)
    expect(reloadedAgain.map((m) => m.id)).toEqual(restartedMsgs.map((m) => m.id))

    // --- Scenario 12: New turn after restart streams cleanly over reconnected SSE ---
    events = await subscribeEvents(client2)
    server.setResponder(() => TestLLM.text("Clean continuation after restart.", "t_post_restart"))
    await client2.session.prompt({ sessionID, text: "Continue after server restart" })
    await events.waitFor(
      (e) => e.type === "session.execution.succeeded" && e.data.sessionID === sessionID,
      "post-restart continuation succeeded",
    )
    events.close()

    const finalMsgs = await listMessages(client2, sessionID)
    const lastFinal = finalMsgs.filter((m): m is SessionMessageAssistant => m.type === "assistant").at(-1)!
    expect(lastFinal.content.some((p) => p.type === "text" && p.text === "Clean continuation after restart.")).toBe(
      true,
    )
  }, 45_000)

  test("settles unsettled permission-blocked tools on server restart and prevents duplicate messages on reconnect", async () => {
    const server = await startFullStackServer()
    disposables.push(server)
    const protectedPath = path.join(server.workspace, "unapproved.txt")

    const client1 = OpenCode.make({ baseUrl: server.baseUrl })
    const events1 = await subscribeEvents(client1)
    const created = await client1.session.create({
      title: "Unsettled Tool Restart Session",
      location: { directory: server.workspace },
      model: TEST_MODEL_REF,
      permissions: [{ action: "edit", resource: "*", effect: "ask" }],
    })

    let resumedAfterRestart = false
    let capturedAfterRestart = ""
    server.setResponder((request) => {
      const serialized = JSON.stringify(request.messages)
      if (serialized.includes("Continue after settled tool")) {
        resumedAfterRestart = true
        capturedAfterRestart = serialized
        return TestLLM.text("Recovered after unsettled tool shutdown.", "t_resumed_tool")
      }
      return TestLLM.toolCall("call_unsettled_write", "write", {
        path: "unapproved.txt",
        content: "MUST_NOT_WRITE",
      })
    })

    await client1.session.prompt({ sessionID: created.id, text: "Start permission-blocked write before restart" })
    await events1.waitFor(
      (e) => e.type === "permission.asked" && e.data.sessionID === created.id,
      "unsettled permission.asked",
    )
    events1.close()

    // Graceful shutdown while the permission-blocked tool is still pending in execution.
    await server.stopServer()
    expect(await fileExists(protectedPath)).toBe(false)

    // Restart Server 2 against the same SQLite DB WITHOUT auto-resume first to inspect settled interrupted state.
    await server.startServer({ resumeSuspended: false })
    const client2 = OpenCode.make({ baseUrl: server.baseUrl })
    const msgsAfterRestart = await listMessages(client2, created.id)
    const openTool = msgsAfterRestart
      .filter((m): m is SessionMessageAssistant => m.type === "assistant")
      .flatMap((m) => m.content)
      .find((p) => p.type === "tool" && p.id === "call_unsettled_write")

    expect(openTool?.type === "tool" ? openTool.state.status : undefined).toBe("error")
    expect(await fileExists(protectedPath)).toBe(false)

    // Follow-up prompt after restart sees the settled tool state and completes cleanly with no duplicate messages.
    const events2 = await subscribeEvents(client2)
    await client2.session.prompt({ sessionID: created.id, text: "Continue after settled tool" })
    await events2.waitFor(
      (e) => e.type === "session.execution.succeeded" && e.data.sessionID === created.id,
      "follow-up succeeded after restart",
    )
    events2.close()

    expect(resumedAfterRestart).toBe(true)
    expect(capturedAfterRestart).toContain("call_unsettled_write")
    const afterContinue = await listMessages(client2, created.id)
    expect(new Set(afterContinue.map((m) => m.id)).size).toBe(afterContinue.length)
  }, 45_000)

  test("handles duplicate prompt IDs and mid-turn SSE disconnect/reconnect without corrupting final message or tool state", async () => {
    const server = await startFullStackServer()
    disposables.push(server)
    await fs.writeFile(path.join(server.workspace, "reconnect.txt"), "RECONNECT_FILE_DATA\n", "utf8")

    const client = OpenCode.make({ baseUrl: server.baseUrl })
    const created = await client.session.create({
      title: "Reconnect & Duplicate Resilience Session",
      location: { directory: server.workspace },
      model: TEST_MODEL_REF,
    })

    let step = 0
    server.setResponder((request) => {
      step += 1
      if (step === 1) {
        return TestLLM.toolCall("call_reconnect_read", "read", { path: "reconnect.txt" })
      }
      return TestLLM.text("Completed cleanly across SSE reconnect.", "t_reconnect_done")
    })

    const stream1 = await subscribeEvents(client)
    const promptID = "msg_000000000000000000000dupcheck"
    await client.session.prompt({ sessionID: created.id, id: promptID, text: "Run with reconnect" })

    // Duplicate retry on the same session with the same durable prompt ID is idempotent (200) and keeps the original text.
    const dupRes = await fetch(`${server.baseUrl}/api/session/${encodeURIComponent(created.id)}/prompt`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ id: promptID, text: "Duplicate prompt body" }),
    })
    expect(dupRes.status).toBe(200)
    const dupBody = (await dupRes.json()) as { data: { id: string; text?: string } }
    expect(dupBody.data.id).toBe(promptID)

    // Reusing the same durable ID on a different session fails cleanly with 409 Conflict.
    const otherSession = await client.session.create({
      title: "Other Session Conflict Check",
      location: { directory: server.workspace },
      model: TEST_MODEL_REF,
    })
    const conflictRes = await fetch(`${server.baseUrl}/api/session/${encodeURIComponent(otherSession.id)}/prompt`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ id: promptID, text: "Cross session conflict" }),
    })
    expect(conflictRes.status).toBe(409)

    // Drop the first SSE subscription immediately mid-turn and reconnect a fresh SSE subscriber.
    stream1.close()
    const stream2 = await subscribeEvents(client)

    const waitDeadline = Date.now() + 15_000
    while (Date.now() < waitDeadline) {
      const info = await client.session.get({ sessionID: created.id })
      if (info.outcome === "succeeded") break
      await Bun.sleep(25)
    }
    stream2.close()

    const msgs = await listMessages(client, created.id)
    const userMsgs = msgs.filter((m) => m.type === "user")
    expect(userMsgs.length).toBe(1)
    expect(userMsgs[0]?.id).toBe(promptID)
    expect(userMsgs[0] && "text" in userMsgs[0] ? userMsgs[0].text : undefined).toBe("Run with reconnect")

    const assistants = msgs.filter((m): m is SessionMessageAssistant => m.type === "assistant")
    const toolPart = assistants.flatMap((a) => a.content).find((p) => p.type === "tool" && p.id === "call_reconnect_read")
    expect(toolPart?.type === "tool" ? toolPart.state.status : undefined).toBe("completed")
    expect(assistants.at(-1)?.content).toEqual([{ type: "text", text: "Completed cleanly across SSE reconnect." }])
  }, 45_000)
})
