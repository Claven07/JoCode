import { expect, test } from "bun:test"
import { TextareaRenderable } from "@opentui/core"
import type { OpenCodeEvent, PermissionRequest, SessionInfo } from "@opencode/client"
import fs from "node:fs"
import path from "node:path"
import { takeDraft } from "../../../src/component/prompt/draft-stash"
import { createAppFixture } from "../../fixture/app"
import { tmpdir } from "../../fixture/fixture"
import { directory, json } from "../../fixture/tui-client"

const viewports = [
  { name: "desktop", width: 120, height: 36 },
  { name: "laptop", width: 100, height: 30 },
  { name: "narrow", width: 80, height: 24 },
] as const

const editPatch = [
  "diff --git a/src/app.ts b/src/app.ts",
  "--- a/src/app.ts",
  "+++ b/src/app.ts",
  "@@ -1 +1 @@",
  "-export const mode = 'old'",
  "+export const mode = 'new'",
].join("\n")

for (const viewport of viewports) {
  test(`agent execution lifecycle renders cleanly at ${viewport.name} (${viewport.width}x${viewport.height})`, async () => {
    takeDraft(undefined)
    await using state = await tmpdir()
    const location = { directory, project: { id: "proj_exec", directory, canonical: directory } }
    const session: SessionInfo = {
      id: "ses_exec_lifecycle",
      title: "Agent execution lifecycle",
      agent: "build",
      model: { providerID: "provider", id: "model" },
      projectID: "proj_exec",
      location: { directory },
      cost: 0,
      tokens: { input: 0, output: 0, reasoning: 0, cache: { read: 0, write: 0 } },
      time: { created: 1, updated: 1 },
    }
    const prompts: unknown[] = []
    const interrupts: string[] = []
    const permissionReplies: { id: string; body: unknown }[] = []

    await using setup = await createAppFixture({
      width: viewport.width,
      height: viewport.height,
      state: state.path,
      config: {
        animations: false,
        experimental: { "new-designs": true },
        theme: { name: "opencode", mode: "dark" },
        session: { sidebar: "hide", verbosity: "low" },
      },
      args: { sessionID: session.id },
      fetch: async (url, request) => {
        if (url.pathname === "/api/location") return json(location)
        if (url.pathname === "/api/agent")
          return json({ location, data: [{ id: "build", name: "Build", mode: "primary", hidden: false, permissions: [] }] })
        if (url.pathname === "/api/model")
          return json({ location, data: [{ id: "model", providerID: "provider", name: "Model", variants: [] }] })
        if (url.pathname === "/api/provider")
          return json({ location, data: [{ id: "provider", name: "Provider" }] })
        if (url.pathname === "/api/session") return json({ data: [session], cursor: {} })
        if (url.pathname === `/api/session/${session.id}`) return json({ data: session })
        if (url.pathname === `/api/session/${session.id}/message`) return json({ data: [], cursor: {} })
        if (url.pathname === `/api/session/${session.id}/inbox`) return json({ data: [] })
        if (url.pathname === `/api/session/${session.id}/permission`) return json({ data: [] })
        if (url.pathname === `/api/session/${session.id}/prompt` && request.method === "POST") {
          prompts.push(await request.json())
          return json({ data: {} })
        }
        if (url.pathname === `/api/session/${session.id}/interrupt` && request.method === "POST") {
          interrupts.push(session.id)
          return json({ data: { interrupted: true } })
        }
        const replyMatch = url.pathname.match(/^\/api\/session\/[^/]+\/permission\/([^/]+)\/reply$/)
        if (replyMatch && request.method === "POST") {
          permissionReplies.push({ id: replyMatch[1]!, body: await request.json() })
          return new Response(null, { status: 204 })
        }
        return undefined
      },
    })

    await setup.ready
    await setup.waitFor(() => setup.renderer.currentFocusedEditor instanceof TextareaRenderable)
    await setup.waitForFrame((frame) => frame.includes("Agent execution lifecycle"))

    // 1. Submit initial user prompt from the composer.
    await setup.mockInput.typeText("Inspect and fix src/app.ts")
    setup.mockInput.pressEnter()
    await setup.waitFor(() => prompts.length === 1)

    let seq = 0
    const emit = (type: OpenCodeEvent["type"], data: Record<string, unknown>) => {
      seq += 1
      setup.events.emit({
        id: `evt_tui_${viewport.name}_${seq}`,
        created: 100 + seq,
        type,
        durable: { aggregateID: session.id, seq, version: 1 },
        data,
      } as unknown as OpenCodeEvent)
    }

    const msgID = "msg_tui_exec_1"
    emit("session.execution.started", { sessionID: session.id })
    emit("session.step.started", {
      sessionID: session.id,
      assistantMessageID: msgID,
      agent: "build",
      model: session.model,
      started: 101,
    })

    // 2. Running grep tool first (shows explicit busy label), then Esc arms interrupt cleanly.
    emit("session.tool.input.started", {
      sessionID: session.id,
      assistantMessageID: msgID,
      id: "call_grep_1",
      name: "grep",
    })
    emit("session.tool.called", {
      sessionID: session.id,
      assistantMessageID: msgID,
      id: "call_grep_1",
      input: { pattern: "mode" },
      executed: true,
    })

    const runningFrame = await setup.waitForFrame((frame) => frame.includes("Running grep"))
    expect(runningFrame).toContain("Running grep")

    setup.mockInput.pressEscape()
    const armedFrame = await setup.waitForFrame((frame) => frame.includes("again to interrupt"))
    expect(armedFrame).toContain("again to interrupt")

    emit("session.reasoning.started", { sessionID: session.id, assistantMessageID: msgID, ordinal: 0 })
    emit("session.reasoning.delta", {
      sessionID: session.id,
      assistantMessageID: msgID,
      ordinal: 0,
      delta: "Check how mode is initialized before editing.",
    })
    emit("session.reasoning.ended", {
      sessionID: session.id,
      assistantMessageID: msgID,
      ordinal: 0,
      text: "Check how mode is initialized before editing.",
    })

    // Complete grep and launch edit tool needing permission approval.
    emit("session.tool.success", {
      sessionID: session.id,
      assistantMessageID: msgID,
      id: "call_grep_1",
      executed: true,
      content: [{ type: "text", text: "src/app.ts:1: export const mode = 'old'" }],
      metadata: { matches: 1 },
    })
    emit("session.tool.input.started", {
      sessionID: session.id,
      assistantMessageID: msgID,
      id: "call_edit_1",
      name: "edit",
    })
    emit("session.tool.called", {
      sessionID: session.id,
      assistantMessageID: msgID,
      id: "call_edit_1",
      input: { path: "src/app.ts" },
      executed: true,
    })

    const editRequest: PermissionRequest = {
      id: "per_tui_edit",
      sessionID: session.id,
      action: "edit",
      resources: ["src/app.ts"],
      metadata: { diff: editPatch },
      source: { type: "tool", messageID: msgID, id: "call_edit_1" },
    }
    emit("permission.asked", editRequest as unknown as Record<string, unknown>)

    const permissionFrame = await setup.waitForFrame(
      (frame) => frame.includes("Permission required") && frame.includes("Edit src/app.ts"),
    )
    expect(permissionFrame).toContain("Permission required")
    expect(permissionFrame).toContain("Edit src/app.ts")

    // 3. Approve permission once with Enter.
    setup.mockInput.pressEnter()
    await setup.waitFor(() => permissionReplies.length === 1)
    expect(permissionReplies[0]?.id).toBe("per_tui_edit")
    emit("permission.replied", { sessionID: session.id, requestID: "per_tui_edit", reply: "once" })

    emit("session.tool.success", {
      sessionID: session.id,
      assistantMessageID: msgID,
      id: "call_edit_1",
      executed: true,
      content: [{ type: "text", text: "Updated src/app.ts" }],
      metadata: {
        files: [
          {
            status: "modified",
            file: "src/app.ts",
            filePath: `${directory}/src/app.ts`,
            patch: editPatch,
            additions: 1,
            deletions: 1,
          },
        ],
      },
    })

    // Add a failing verification shell call so collapsed low activity shows `(1 failed)`.
    emit("session.tool.input.started", {
      sessionID: session.id,
      assistantMessageID: msgID,
      id: "call_shell_fail",
      name: "shell",
    })
    emit("session.tool.called", {
      sessionID: session.id,
      assistantMessageID: msgID,
      id: "call_shell_fail",
      input: { command: "bun test" },
      executed: true,
    })
    emit("session.tool.failed", {
      sessionID: session.id,
      assistantMessageID: msgID,
      id: "call_shell_fail",
      executed: true,
      error: { type: "tool.execution", message: "Exit code 1" },
      metadata: {},
    })

    // 4. Final response settles turn.
    emit("session.text.started", { sessionID: session.id, assistantMessageID: msgID, ordinal: 0 })
    emit("session.text.delta", {
      sessionID: session.id,
      assistantMessageID: msgID,
      ordinal: 0,
      delta: "Updated src/app.ts to mode = 'new'; one check command failed.",
    })
    emit("session.text.ended", {
      sessionID: session.id,
      assistantMessageID: msgID,
      ordinal: 0,
      text: "Updated src/app.ts to mode = 'new'; one check command failed.",
    })
    emit("session.step.ended", {
      sessionID: session.id,
      assistantMessageID: msgID,
      finish: "stop",
      cost: 0,
      tokens: session.tokens,
    })
    emit("session.execution.succeeded", { sessionID: session.id })

    const completedFrame = await setup.waitForFrame(
      (frame) =>
        frame.includes("Updated src/app.ts to mode = 'new'") &&
        frame.includes("(1 failed)"),
    )
    expect(completedFrame).toContain("(1 failed)")
    expect(completedFrame).toContain("Updated src/app.ts to mode = 'new'")

    // Verify composer stays interactive for follow-up prompts after completion/failure.
    await setup.waitFor(() => setup.renderer.currentFocusedEditor instanceof TextareaRenderable)
    await setup.mockInput.typeText("Run focused check next")
    setup.mockInput.pressEnter()
    await setup.waitFor(() => prompts.length === 2)

    const captureTarget = process.env.TUI_FRAMES_OUT
    if (captureTarget) {
      fs.mkdirSync(path.dirname(captureTarget), { recursive: true })
      const section = [
        `=== TUI VIEWPORT ${viewport.name} (${viewport.width}x${viewport.height}) ===`,
        `--- Running / Armed Interrupt ---`,
        armedFrame,
        `--- Permission Prompt ---`,
        permissionFrame,
        `--- Completed + Failed Activity Indicator ---`,
        completedFrame,
        "",
      ].join("\n")
      fs.appendFileSync(captureTarget, section, "utf8")
    }
  })
}
