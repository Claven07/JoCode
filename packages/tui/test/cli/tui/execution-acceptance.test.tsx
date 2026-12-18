import { afterAll, expect, test } from "bun:test"
import { TextareaRenderable } from "@opentui/core"
import { OpenCode } from "@opencode/client"
import { spawn, type ChildProcess } from "node:child_process"
import path from "node:path"
import { takeDraft } from "../../../src/component/prompt/draft-stash"
import { createAppFixture } from "../../fixture/app"
import { tmpdir } from "../../fixture/fixture"

type DaemonInfo = {
  appUrl: string
  ctrlUrl: string
  workspace: string
  dbPath: string
  modelRef: { providerID: string; id: string }
}

async function startAcceptanceDaemon(): Promise<{ info: DaemonInfo; stop: () => Promise<void> }> {
  const daemonScript = path.resolve(import.meta.dir, "../../../../server/test/fixture/acceptance-daemon.ts")
  const proc: ChildProcess = spawn("bun", ["run", daemonScript], {
    stdio: ["ignore", "pipe", "pipe"],
    env: {
      ...process.env,
      NO_PROXY: "127.0.0.1,localhost,::1",
      no_proxy: "127.0.0.1,localhost,::1",
    },
  })

  const info = await new Promise<DaemonInfo>((resolve, reject) => {
    let buffer = ""
    let allStdout = ""
    let stderr = ""
    const timer = setTimeout(() => {
      proc.kill()
      reject(new Error(`Timed out waiting for acceptance daemon startup. stdout: ${allStdout}\nstderr: ${stderr}`))
    }, 25_000)

    proc.stdout?.on("data", (chunk: Buffer) => {
      const text = chunk.toString("utf8")
      allStdout += text
      buffer += text
      const lines = buffer.split(/\r?\n/)
      buffer = lines.pop() ?? ""
      for (const raw of lines) {
        const line = raw.trim()
        if (!line.startsWith("ACCEPTANCE_DAEMON_READY:")) continue
        clearTimeout(timer)
        resolve(JSON.parse(line.slice("ACCEPTANCE_DAEMON_READY:".length)) as DaemonInfo)
        return
      }
    })
    proc.stderr?.on("data", (chunk: Buffer) => {
      stderr += chunk.toString("utf8")
    })
    proc.once("exit", (code) => {
      clearTimeout(timer)
      reject(new Error(`Daemon exited early (${code}). stderr: ${stderr}`))
    })
  })

  return {
    info,
    async stop() {
      await fetch(`${info.ctrlUrl}/_control/shutdown`, { method: "POST" }).catch(() => {})
      await new Promise<void>((resolve) => {
        const timer = setTimeout(() => {
          proc.kill()
          resolve()
        }, 2000)
        proc.once("exit", () => {
          clearTimeout(timer)
          resolve()
        })
      })
    },
  }
}

async function ctrlPost(ctrlUrl: string, route: string, body?: unknown) {
  const response = await fetch(`${ctrlUrl}${route}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: body === undefined ? "{}" : JSON.stringify(body),
  })
  if (!response.ok) throw new Error(`Control ${route} failed (${response.status})`)
  return (await response.json()) as Record<string, unknown>
}

async function ctrlGet<T>(ctrlUrl: string, route: string): Promise<T> {
  const response = await fetch(`${ctrlUrl}${route}`)
  if (!response.ok) throw new Error(`Control GET ${route} failed (${response.status})`)
  return (await response.json()) as T
}

describeCleanup()

let stopDaemon: (() => Promise<void>) | undefined
function describeCleanup() {
  afterAll(async () => {
    if (stopDaemon) {
      await stopDaemon().catch(() => {})
      stopDaemon = undefined
    }
  })
}

test(
  "TUI drives real local server: streaming, tool read/result, permission approve/reject, failure, cancel, and reopen after restart",
  async () => {
    takeDraft(undefined)
    const daemon = await startAcceptanceDaemon()
    stopDaemon = daemon.stop
    const { appUrl, ctrlUrl, workspace, modelRef } = daemon.info

    await ctrlPost(ctrlUrl, "/_control/workspace-file", {
      path: "alpha.txt",
      content: "TUI_REAL_DISK_ALPHA\n",
    })

    const api = OpenCode.make({ baseUrl: appUrl })
    const created = await api.session.create({
      title: "TUI Acceptance Session",
      location: { directory: workspace },
      model: modelRef,
      permissions: [
        { action: "read", resource: "*", effect: "allow" },
        { action: "edit", resource: "*", effect: "ask" },
      ],
    })
    const sessionID = created.id

    await using state1 = await tmpdir()
    let messageCountBeforeReopen = 0

    {
      await using setup = await createAppFixture({
        width: 120,
        height: 36,
        state: state1.path,
        serverUrl: appUrl,
        directory: workspace,
        config: {
          animations: false,
          experimental: { "new-designs": true },
          theme: { name: "opencode", mode: "dark" },
          session: { sidebar: "hide", verbosity: "high" },
        },
        args: { sessionID },
      })

      await setup.ready
      await setup.waitFor(() => setup.renderer.currentFocusedEditor instanceof TextareaRenderable, { maxPasses: 300 })
      await setup.waitForFrame((frame) => frame.includes("TUI Acceptance Session"), { maxPasses: 300 })

      // 1. Streamed output via real SSE + HTTP POST /prompt.
      await ctrlPost(ctrlUrl, "/_control/scenario", {
        kind: "echo_stream",
        chunks: ["Hello ", "from real TUI stack!"],
      })
      await setup.mockInput.typeText("Stream a reply")
      setup.mockInput.pressEnter()
      await setup.waitForFrame((frame) => frame.includes("Hello from real TUI stack!"), { maxPasses: 300 })

      // 2. Real `read` tool execution and result passed back into assistant reply.
      await ctrlPost(ctrlUrl, "/_control/scenario", {
        kind: "read_file",
        path: "alpha.txt",
        summaryPrefix: "Read file ok",
      })
      await setup.mockInput.typeText("Read alpha.txt")
      setup.mockInput.pressEnter()
      await setup.waitForFrame((frame) => frame.includes("Read file ok: alpha.txt"), { maxPasses: 300 })
      const observedRead = await ctrlGet<{ observedToolOutput: string }>(ctrlUrl, "/_control/observed")
      expect(observedRead.observedToolOutput).toContain("TUI_REAL_DISK_ALPHA")

      // 3. Permission approval flow (`write` asks -> Enter confirms -> writes file on disk).
      await ctrlPost(ctrlUrl, "/_control/scenario", {
        kind: "write_file",
        path: "tui-approved.txt",
        content: "TUI_APPROVED_WRITE",
      })
      await setup.mockInput.typeText("Write tui-approved.txt")
      setup.mockInput.pressEnter()
      await setup.waitForFrame((frame) => frame.includes("Permission required"), { maxPasses: 300 })
      expect(
        await ctrlGet<{ exists: boolean }>(ctrlUrl, "/_control/workspace-file?path=tui-approved.txt"),
      ).toMatchObject({ exists: false })

      setup.mockInput.pressEnter()
      await setup.waitForFrame((frame) => frame.includes("Wrote tui-approved.txt after approval."), { maxPasses: 300 })
      expect(
        await ctrlGet<{ exists: boolean; content?: string }>(ctrlUrl, "/_control/workspace-file?path=tui-approved.txt"),
      ).toEqual({ exists: true, content: "TUI_APPROVED_WRITE" })

      // 4. Permission rejection flow (`write` asks -> Escape rejects -> file never written).
      await ctrlPost(ctrlUrl, "/_control/scenario", {
        kind: "write_file",
        path: "tui-rejected.txt",
        content: "TUI_MUST_NOT_WRITE",
      })
      await setup.mockInput.typeText("Write tui-rejected.txt")
      setup.mockInput.pressEnter()
      await setup.waitForFrame((frame) => frame.includes("Permission required"), { maxPasses: 300 })
      setup.mockInput.pressEscape()
      await setup.waitForFrame(
        (frame) => frame.includes("Write tui-rejected.txt") && frame.includes("interrupted"),
        { maxPasses: 300 },
      )
      expect(
        await ctrlGet<{ exists: boolean }>(ctrlUrl, "/_control/workspace-file?path=tui-rejected.txt"),
      ).toMatchObject({ exists: false })

      // 5. Genuine tool failure + redacted secret error.
      await ctrlPost(ctrlUrl, "/_control/scenario", {
        kind: "read_missing",
        path: "nope-missing.txt",
      })
      await setup.mockInput.typeText("Read missing")
      setup.mockInput.pressEnter()
      await setup.waitForFrame((frame) => frame.includes("Reported failure reading nope-missing.txt."), {
        maxPasses: 300,
      })
      expect(setup.captureCharFrame()).toMatch(/nope-missing\.txt|Error|fail/i)

      await ctrlPost(ctrlUrl, "/_control/scenario", {
        kind: "secret_error",
        bearer: "tui_secret_token_42",
        queryKey: "tui_query_secret_99",
      })
      await setup.mockInput.typeText("Trigger secret error")
      setup.mockInput.pressEnter()
      await setup.waitForFrame((frame) => frame.includes("[REDACTED]"), { maxPasses: 300 })
      const errFrame = setup.captureCharFrame()
      expect(errFrame).not.toContain("tui_secret_token_42")
      expect(errFrame).not.toContain("tui_query_secret_99")

      // 6. User cancellation via double-Escape on an in-flight streaming turn.
      await ctrlPost(ctrlUrl, "/_control/scenario", {
        kind: "hang_stream",
        initialText: "TUI partial stream before interrupt",
      })
      await setup.mockInput.typeText("Start stream to cancel")
      setup.mockInput.pressEnter()
      await setup.waitForFrame((frame) => frame.includes("TUI partial stream before interrupt"), { maxPasses: 300 })

      setup.mockInput.pressEscape()
      await setup.waitForFrame((frame) => frame.includes("esc again to interrupt"), { maxPasses: 100 })
      setup.mockInput.pressEscape()
      await setup.waitForFrame((frame) => !frame.includes("esc again to interrupt"), { maxPasses: 300 })

      const dbBeforeRestart = await ctrlGet<{
        sessionRow: { idle_outcome: string | null }
        messages: Array<{ id: string }>
      }>(ctrlUrl, `/_control/db/session?sessionID=${encodeURIComponent(sessionID)}`)
      expect(dbBeforeRestart.sessionRow.idle_outcome).toBe("interrupted")
      messageCountBeforeReopen = dbBeforeRestart.messages.length
    }

    // 7. Restart actual HTTP JoCode server against SAME SQLite DB, then reopen persisted session in a fresh TUI instance.
    await ctrlPost(ctrlUrl, "/_control/restart", { resumeSuspended: false })

    await using state2 = await tmpdir()
    await using reopened = await createAppFixture({
      width: 120,
      height: 36,
      state: state2.path,
      serverUrl: appUrl,
      directory: workspace,
      config: {
        animations: false,
        experimental: { "new-designs": true },
        theme: { name: "opencode", mode: "dark" },
        session: { sidebar: "hide", verbosity: "high" },
      },
      args: { sessionID },
    })

    await reopened.ready
    await reopened.waitForFrame((frame) => frame.includes("TUI partial stream before interrupt"), {
      maxPasses: 300,
    })
    const reopenedFrame = reopened.captureCharFrame()
    expect(reopenedFrame).toContain("TUI Acceptance Session")
    expect(reopenedFrame).not.toContain("tui_secret_token_42")
    expect(reopenedFrame).not.toContain("tui_query_secret_99")

    // Reopening created zero duplicate messages in SQLite.
    const dbAfterReopen = await ctrlGet<{ messages: Array<{ id: string }> }>(
      ctrlUrl,
      `/_control/db/session?sessionID=${encodeURIComponent(sessionID)}`,
    )
    expect(dbAfterReopen.messages.length).toBe(messageCountBeforeReopen)
    expect(new Set(dbAfterReopen.messages.map((m) => m.id)).size).toBe(messageCountBeforeReopen)
  },
  60_000,
)
