import { expect, test } from "@playwright/test"
import type { OpenCodeEvent } from "@opencode/client/promise"
import { EventManifest } from "@opencode/schema/event-manifest"
import { timelinePresets } from "@opencode/session-ui/timeline/detail"
import fs from "node:fs"
import path from "node:path"
import { fileDiff, openSession } from "../utils/workspace"

const viewports = [
  { name: "desktop-1440", width: 1440, height: 900 },
  { name: "laptop-1280", width: 1280, height: 800 },
  { name: "tablet-768", width: 768, height: 1024 },
] as const

const schemes = ["dark", "light"] as const
const baseDetailed = timelinePresets[2]!.value
const detailed = {
  ...baseDetailed,
  thinking: { placement: "separate", details: "expanded" },
  tools: { ...baseDetailed.tools, placement: "separate" },
  shell: { placement: "separate", details: "expanded" },
  edit: { placement: "separate", details: "expanded" },
} as const

for (const scheme of schemes) {
  for (const viewport of viewports) {
    test(`agent execution lifecycle renders cleanly at ${viewport.name} (${scheme})`, async ({ page }) => {
      const pageErrors: string[] = []
      page.on("pageerror", (error) => pageErrors.push(error.message))

      await page.setViewportSize({ width: viewport.width, height: viewport.height })

      const prompts: Array<{ id?: string; prompt?: string; delivery?: string }> = []
      const replies: { sessionID: string; permissionID: string; body: unknown }[] = []

      const view = await openSession(page, {
        name: `Exec_${viewport.width}_${scheme}`,
        seed: {
          theme: { id: "oc-2", scheme },
          settings: {
            general: {
              newTimeline: true,
              timelineDetail: detailed,
              editToolPartsExpanded: true,
              shellToolPartsExpanded: true,
              showReasoningSummaries: true,
              showSessionProgressBar: true,
            },
          },
        },
        onPrompt: (input) => void prompts.push(input.body as { id?: string; prompt?: string; delivery?: string }),
        onPermissionReply: (reply) => void replies.push(reply),
      })

      const sessionID = view.session.id
      const assistantID = `msg_exec_${viewport.width}_${scheme}`
      let eventSeq = 0
      let durableSeq = 0

      const pushEvent = async (
        type: OpenCodeEvent["type"],
        data: Record<string, unknown>,
        metadata?: Record<string, unknown>,
      ) => {
        eventSeq += 1
        const definition = EventManifest.ServerDefinitions.find((item) => item.type === type)
        if (!definition) throw new Error(`Unknown SSE event: ${type}`)
        const payload: Record<string, unknown> = {
          id: `evt_web_${viewport.width}_${scheme}_${eventSeq}`,
          created: 1_700_000_000_000 + eventSeq * 100,
          type,
          location: { directory: view.directory },
          data: { sessionID, ...data },
          ...(metadata ? { metadata } : {}),
        }
        if (definition.durability === "durable") {
          durableSeq += 1
          payload.durable = {
            aggregateID: sessionID,
            seq: durableSeq,
            version: definition.durable.version,
          }
        }
        await view.push([payload as unknown as OpenCodeEvent])
      }

      // 1. User prompt from composer.
      await view.editor.click()
      await view.editor.fill("Inspect app.ts, update mode, and summarize")
      await view.editor.press("Enter")
      await expect.poll(() => prompts.length).toBe(1)

      const userPromptID = prompts[0]?.id ?? `inb_web_${viewport.width}_${scheme}`
      await pushEvent("session.inbox.enqueued", {
        inboxID: userPromptID,
        item: {
          type: "user",
          payload: { text: "Inspect app.ts, update mode, and summarize" },
          delivery: "steer",
        },
      })
      await pushEvent("session.inbox.delivered", { inboxID: userPromptID })

      // 2. Execution started, reasoning stream, and active running tool + permission dock.
      await pushEvent("session.execution.started", {})
      await pushEvent(
        "session.step.started",
        {
          assistantMessageID: assistantID,
          agent: "build",
          model: { providerID: "opencode", id: "mock-model" },
          started: 1_700_000_000_250,
        },
        { parentID: userPromptID },
      )
      await pushEvent("session.reasoning.started", { assistantMessageID: assistantID, ordinal: 0 })
      await pushEvent("session.reasoning.delta", {
        assistantMessageID: assistantID,
        ordinal: 0,
        delta: "Checking existing value in src/app.ts before updating.",
      })
      await pushEvent("session.reasoning.ended", {
        assistantMessageID: assistantID,
        ordinal: 0,
        text: "Checking existing value in src/app.ts before updating.",
      })

      // Running permission-gated shell check.
      await pushEvent("session.tool.input.started", {
        assistantMessageID: assistantID,
        id: "call_shell_perm",
        name: "shell",
      })
      await pushEvent("session.tool.input.ended", {
        assistantMessageID: assistantID,
        id: "call_shell_perm",
        text: JSON.stringify({ command: "git status" }),
      })
      await pushEvent("session.tool.called", {
        assistantMessageID: assistantID,
        id: "call_shell_perm",
        input: { command: "git status" },
        executed: true,
      })
      await pushEvent("permission.asked", {
        id: `per_web_${viewport.width}_${scheme}`,
        action: "shell",
        resources: ["git status"],
        metadata: {},
        save: ["git status *"],
        source: { type: "tool", messageID: assistantID, id: "call_shell_perm" },
      })

      const permissionDock = page.locator('[data-component="dock-prompt"][data-kind="permission"]')
      await expect(permissionDock).toBeVisible()
      await expect(permissionDock.getByText("git status")).toBeVisible()

      await permissionDock.getByRole("button", { name: "Allow once" }).click()
      await expect.poll(() => replies.length).toBe(1)
      expect(replies[0]?.body).toEqual({ decision: "once" })

      await pushEvent("permission.replied", {
        requestID: `per_web_${viewport.width}_${scheme}`,
        reply: "once",
      })
      await expect(permissionDock).toHaveCount(0)

      await pushEvent("session.tool.success", {
        assistantMessageID: assistantID,
        id: "call_shell_perm",
        executed: true,
        content: [{ type: "text", text: "On branch main\nnothing to commit" }],
        metadata: { exit: 0, output: "On branch main\nnothing to commit" },
      })

      // 3. Stopped script tool must render neutral "Stopped" badge rather than danger "Failed".
      await pushEvent("session.tool.input.started", {
        assistantMessageID: assistantID,
        id: "call_script_stopped",
        name: "execute",
      })
      await pushEvent("session.tool.input.ended", {
        assistantMessageID: assistantID,
        id: "call_script_stopped",
        text: JSON.stringify({ code: "await read('src/app.ts')" }),
      })
      await pushEvent("session.tool.called", {
        assistantMessageID: assistantID,
        id: "call_script_stopped",
        input: { code: "await read('src/app.ts')" },
        executed: true,
      })
      await pushEvent("session.tool.failed", {
        assistantMessageID: assistantID,
        id: "call_script_stopped",
        executed: true,
        error: { type: "aborted", message: "Tool execution interrupted" },
        metadata: {},
      })

      const stoppedScript = page.locator('[data-component="script-tool-row"]').first()
      await expect(stoppedScript).toBeVisible()
      await expect(stoppedScript.getByText("Stopped", { exact: true })).toBeVisible()
      await expect(stoppedScript.getByText("Failed", { exact: true })).toHaveCount(0)

      // 4. Genuine failed tool + successful file edit diff + final response.
      await pushEvent("session.tool.input.started", {
        assistantMessageID: assistantID,
        id: "call_shell_error",
        name: "shell",
      })
      await pushEvent("session.tool.input.ended", {
        assistantMessageID: assistantID,
        id: "call_shell_error",
        text: JSON.stringify({ command: "bun test failing.test.ts" }),
      })
      await pushEvent("session.tool.called", {
        assistantMessageID: assistantID,
        id: "call_shell_error",
        input: { command: "bun test failing.test.ts" },
        executed: true,
      })
      await pushEvent("session.tool.failed", {
        assistantMessageID: assistantID,
        id: "call_shell_error",
        executed: true,
        error: { type: "tool.execution", message: "Exit code 2" },
        metadata: { exit: 2 },
      })

      await pushEvent("session.tool.input.started", {
        assistantMessageID: assistantID,
        id: "call_patch_1",
        name: "patch",
      })
      await pushEvent("session.tool.input.ended", {
        assistantMessageID: assistantID,
        id: "call_patch_1",
        text: JSON.stringify({ path: "src/app.ts" }),
      })
      await pushEvent("session.tool.called", {
        assistantMessageID: assistantID,
        id: "call_patch_1",
        input: { path: "src/app.ts" },
        executed: true,
      })
      await pushEvent("session.tool.success", {
        assistantMessageID: assistantID,
        id: "call_patch_1",
        executed: true,
        content: [{ type: "text", text: "Patched src/app.ts" }],
        metadata: {
          files: [fileDiff("src/app.ts", { additions: 1, deletions: 1, status: "modified" })],
        },
      })

      await pushEvent("session.text.started", { assistantMessageID: assistantID, ordinal: 0 })
      await pushEvent("session.text.delta", {
        assistantMessageID: assistantID,
        ordinal: 0,
        delta: "Updated src/app.ts to after. One diagnostic command failed with exit code 2.",
      })
      await pushEvent("session.text.ended", {
        assistantMessageID: assistantID,
        ordinal: 0,
        text: "Updated src/app.ts to after. One diagnostic command failed with exit code 2.",
      })
      await pushEvent("session.step.ended", {
        assistantMessageID: assistantID,
        finish: "stop",
        cost: 0,
        tokens: { input: 100, output: 80, reasoning: 20, cache: { read: 0, write: 0 } },
      })
      await pushEvent("session.execution.succeeded", {})

      await expect(page.getByText("Exit code 2", { exact: true })).toBeVisible()
      await expect(page.getByText("Updated src/app.ts to after.")).toBeVisible()

      // 5. Post-completion composer remains ready for follow-up prompt.
      await expect(view.editor).toBeEditable()
      await view.editor.click()
      await view.editor.fill("Follow-up check")

      const screenshotDir = process.env.SAVE_SCREENSHOTS_DIR
      if (screenshotDir) {
        fs.mkdirSync(screenshotDir, { recursive: true })
        await page.screenshot({
          path: path.join(screenshotDir, `web-${viewport.width}x${viewport.height}-${scheme}.png`),
          fullPage: false,
        })
      }

      await view.editor.press("Enter")
      await expect.poll(() => prompts.length).toBe(2)
      expect(pageErrors).toEqual([])
    })
  }
}
