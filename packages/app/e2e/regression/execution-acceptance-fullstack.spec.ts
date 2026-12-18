import { expect, test } from "@playwright/test"
import { timelinePresets } from "@opencode/session-ui/timeline/detail"
import { spawn, type ChildProcess } from "node:child_process"
import fs from "node:fs"
import path from "node:path"
import { seed, sessionHref } from "../utils/app"
import { expectSessionTitle } from "../utils/waits"

type DaemonInfo = {
  appUrl: string
  ctrlUrl: string
  workspace: string
  dbPath: string
  modelRef: { providerID: string; id: string }
}

async function startAcceptanceDaemon(): Promise<{ info: DaemonInfo; stop: () => Promise<void> }> {
  const daemonScript = path.resolve(import.meta.dirname, "../../../server/test/fixture/acceptance-daemon.ts")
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
      reject(new Error(`Timed out waiting for daemon startup.\nstdout: ${allStdout}\nstderr: ${stderr}`))
    }, 30_000)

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
      reject(new Error(`Daemon exited early (${code}).\nstdout: ${allStdout}\nstderr: ${stderr}`))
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

const baseDetailed = timelinePresets[2]!.value
const detailed = {
  ...baseDetailed,
  thinking: { placement: "separate", details: "expanded" },
  tools: { ...baseDetailed.tools, placement: "separate", details: "expanded" },
  shell: { placement: "separate", details: "expanded" },
  edit: { placement: "separate", details: "expanded" },
} as const

test("Browser executes end-to-end against real JoCode HTTP server, Core runtime, tools, SQLite DB, and SSE restart", async ({
  page,
}) => {
  test.setTimeout(120_000)

  const pageErrors: string[] = []
  page.on("pageerror", (error) => pageErrors.push(error.message))

  const daemon = await startAcceptanceDaemon()
  try {
    const { appUrl, ctrlUrl, workspace, modelRef } = daemon.info

    await ctrlPost(ctrlUrl, "/_control/workspace-file", {
      path: "alpha.txt",
      content: "BROWSER_ALPHA_CONTENT_111\n",
    })
    await ctrlPost(ctrlUrl, "/_control/workspace-file", {
      path: "beta.txt",
      content: "BROWSER_BETA_CONTENT_222\n",
    })

    const locationRes = await fetch(
      `${appUrl}/api/location?${new URLSearchParams({ directory: workspace }).toString()}`,
    )
    expect(locationRes.ok).toBe(true)
    const location = (await locationRes.json()) as { project: { id: string } }

    const createSessionRes = await fetch(`${appUrl}/api/session`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        title: "Acceptance Browser Session",
        location: { directory: workspace },
        model: modelRef,
        permissions: [
          { action: "read", resource: "*", effect: "allow" },
          { action: "edit", resource: "*", effect: "ask" },
        ],
      }),
    })
    expect(createSessionRes.status).toBe(200)
    const sessionBody = (await createSessionRes.json()) as { data: { id: string } }
    const sessionID = sessionBody.data.id

    await page.setViewportSize({ width: 1440, height: 900 })
    await seed(page, {
      servers: [appUrl],
      usedProjects: { [appUrl]: [location.project.id] },
      tabs: [{ session: sessionID, server: appUrl }],
      theme: { id: "oc-2", scheme: "dark" },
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
    })

    await page.goto(sessionHref(sessionID, appUrl))
    await expectSessionTitle(page, "Acceptance Browser Session")
    const editor = page.locator('[data-component="composer-editor"]')
    await expect(editor).toBeEditable({ timeout: 30_000 })

    // 1. User prompt -> real streamed assistant text over live SSE.
    await ctrlPost(ctrlUrl, "/_control/scenario", {
      kind: "echo_stream",
      chunks: ["Streamed ", "from real JoCode browser stack!"],
    })
    await editor.click()
    await editor.fill("Stream a greeting")
    await editor.press("Enter")
    await expect(page.getByText("Streamed from real JoCode browser stack!")).toBeVisible()

    // 2-4. Real `read` tool executes -> output feeds assistant -> final answer rendered.
    await ctrlPost(ctrlUrl, "/_control/scenario", {
      kind: "read_file",
      path: "alpha.txt",
      summaryPrefix: "Read verified",
    })
    await editor.click()
    await editor.fill("Inspect alpha.txt")
    await editor.press("Enter")
    await expect(page.getByText("Read verified: alpha.txt")).toBeVisible()
    const observedRead = await ctrlGet<{ observedToolOutput: string }>(ctrlUrl, "/_control/observed")
    expect(observedRead.observedToolOutput).toContain("BROWSER_ALPHA_CONTENT_111")

    // 5. Multiple tool calls associated with the correct assistant message.
    await ctrlPost(ctrlUrl, "/_control/scenario", {
      kind: "multi_read",
      paths: ["alpha.txt", "beta.txt"],
    })
    await editor.click()
    await editor.fill("Read both alpha and beta")
    await editor.press("Enter")
    await expect(page.getByText("Verified both alpha.txt and beta.txt.")).toBeVisible()
    const observedMulti = await ctrlGet<{ observedToolOutput: string }>(ctrlUrl, "/_control/observed")
    expect(observedMulti.observedToolOutput).toContain("BROWSER_ALPHA_CONTENT_111")
    expect(observedMulti.observedToolOutput).toContain("BROWSER_BETA_CONTENT_222")

    const dbAfterMulti = await ctrlGet<{
      parts: Array<{ message_id: string; type: string; call_id: string | null }>
    }>(ctrlUrl, `/_control/db/session?sessionID=${encodeURIComponent(sessionID)}`)
    const m1 = dbAfterMulti.parts.find((p) => p.call_id === "call_daemon_m1")
    const m2 = dbAfterMulti.parts.find((p) => p.call_id === "call_daemon_m2")
    expect(m1).toBeDefined()
    expect(m2).toBeDefined()
    expect(m1?.message_id).toBe(m2?.message_id)

    // 6. Permission-required `write` waits for approval, resumes after "Allow once", and writes file to disk.
    await ctrlPost(ctrlUrl, "/_control/scenario", {
      kind: "write_file",
      path: "browser-approved.txt",
      content: "BROWSER_APPROVED_DISK",
    })
    await editor.click()
    await editor.fill("Write browser-approved.txt")
    await editor.press("Enter")

    const permissionDock = page.locator('[data-component="dock-prompt"][data-kind="permission"]')
    await expect(permissionDock).toBeVisible()
    expect(
      await ctrlGet<{ exists: boolean }>(ctrlUrl, "/_control/workspace-file?path=browser-approved.txt"),
    ).toMatchObject({ exists: false })

    await permissionDock.getByRole("button", { name: "Allow once" }).click()
    await expect(permissionDock).toHaveCount(0)
    await expect(page.getByText("Wrote browser-approved.txt after approval.")).toBeVisible()
    expect(
      await ctrlGet<{ exists: boolean; content?: string }>(ctrlUrl, "/_control/workspace-file?path=browser-approved.txt"),
    ).toEqual({ exists: true, content: "BROWSER_APPROVED_DISK" })

    // 7. Rejected permission ("Deny") does NOT execute the protected write.
    await ctrlPost(ctrlUrl, "/_control/scenario", {
      kind: "write_file",
      path: "browser-rejected.txt",
      content: "BROWSER_REJECTED_DISK",
    })
    await editor.click()
    await editor.fill("Write browser-rejected.txt")
    await editor.press("Enter")

    await expect(permissionDock).toBeVisible()
    await permissionDock.getByRole("button", { name: "Deny" }).click()
    await expect(permissionDock).toHaveCount(0)
    expect(
      await ctrlGet<{ exists: boolean }>(ctrlUrl, "/_control/workspace-file?path=browser-rejected.txt"),
    ).toMatchObject({ exists: false })

    // 8. Genuine tool failure surfaces as error state in SQLite and browser UI.
    await ctrlPost(ctrlUrl, "/_control/scenario", {
      kind: "read_missing",
      path: "missing-browser-check.txt",
    })
    await editor.click()
    await editor.fill("Read missing file")
    await editor.press("Enter")
    await expect(page.getByText("Reported failure reading missing-browser-check.txt.")).toBeVisible()
    const dbAfterFail = await ctrlGet<{
      parts: Array<{ call_id: string | null; data: string }>
    }>(ctrlUrl, `/_control/db/session?sessionID=${encodeURIComponent(sessionID)}`)
    const missingPart = dbAfterFail.parts.find((p) => p.call_id === "call_daemon_missing")
    expect(missingPart).toBeDefined()
    expect(JSON.parse(missingPart!.data).state.status).toBe("error")

    // 11. Secret-bearing provider error is redacted before reaching Browser DOM.
    await ctrlPost(ctrlUrl, "/_control/scenario", {
      kind: "secret_error",
      bearer: "browser_top_secret_token_999",
      queryKey: "browser_query_secret_888",
    })
    await editor.click()
    await editor.fill("Trigger secret error")
    await editor.press("Enter")
    await expect(page.getByText(/\[REDACTED\]/).first()).toBeVisible()
    const htmlWithError = await page.content()
    expect(htmlWithError).not.toContain("browser_top_secret_token_999")
    expect(htmlWithError).not.toContain("browser_query_secret_888")

    // 9. User cancellation via composer Stop button interrupts active execution.
    await ctrlPost(ctrlUrl, "/_control/scenario", {
      kind: "hang_stream",
      initialText: "Browser streaming chunk before Stop",
    })
    await editor.click()
    await editor.fill("Start work to stop")
    await editor.press("Enter")
    await expect(page.getByText("Browser streaming chunk before Stop")).toBeVisible()

    const stopButton = page.locator('[data-action="composer-submit"][aria-label="Stop"]')
    await expect(stopButton).toBeVisible()
    await stopButton.click()

    await expect
      .poll(async () => {
        const state = await ctrlGet<{ sessionRow: { idle_outcome: string | null } }>(
          ctrlUrl,
          `/_control/db/session?sessionID=${encodeURIComponent(sessionID)}`,
        )
        return state.sessionRow.idle_outcome
      })
      .toBe("interrupted")

    const dbBeforeRestart = await ctrlGet<{ messages: Array<{ id: string }> }>(
      ctrlUrl,
      `/_control/db/session?sessionID=${encodeURIComponent(sessionID)}`,
    )

    // 10 & Part 4. Restart local HTTP server over SAME SQLite DB, then reload Chromium page.
    await ctrlPost(ctrlUrl, "/_control/restart", { resumeSuspended: false })
    await page.reload()
    await expectSessionTitle(page, "Acceptance Browser Session")
    await expect(page.getByText("Browser streaming chunk before Stop")).toHaveCount(1)
    await expect(page.getByText("Reported failure reading missing-browser-check.txt.")).toHaveCount(1)

    // Scroll up via real mouse wheel so follow-tail clears and virtualized/paginated history loads Turn 1 cleanly.
    const scroller = page.getByRole("region", { name: "scrollable content" })
    const box = await scroller.boundingBox()
    if (!box) throw new Error("Missing scrollable timeline bounding box")
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
    await expect
      .poll(
        async () => {
          await page.mouse.wheel(0, -2500)
          return await page.getByText("Streamed from real JoCode browser stack!").count()
        },
        { timeout: 15_000 },
      )
      .toBe(1)

    const jumpToLatest = page.getByRole("button", { name: "Jump to latest" })
    if (await jumpToLatest.isVisible()) {
      await jumpToLatest.click()
    }

    const dbAfterReload = await ctrlGet<{ messages: Array<{ id: string }> }>(
      ctrlUrl,
      `/_control/db/session?sessionID=${encodeURIComponent(sessionID)}`,
    )
    expect(dbAfterReload.messages.length).toBe(dbBeforeRestart.messages.length)
    expect(new Set(dbAfterReload.messages.map((m) => m.id)).size).toBe(dbBeforeRestart.messages.length)

    // Post-restart prompt continues cleanly through real server -> SSE -> Browser UI.
    await ctrlPost(ctrlUrl, "/_control/scenario", {
      kind: "text",
      text: "Continued cleanly after browser reload.",
    })
    await expect(editor).toBeEditable()
    await editor.click()
    await editor.fill("Final post-restart check")
    await editor.press("Enter")
    await expect(page.getByText("Continued cleanly after browser reload.")).toBeVisible()

    const screenshotDir = process.env.SAVE_SCREENSHOTS_DIR
    if (screenshotDir) {
      fs.mkdirSync(screenshotDir, { recursive: true })
      await page.screenshot({
        path: path.join(screenshotDir, "web-fullstack-acceptance-dark.png"),
        fullPage: false,
      })
    }

    expect(pageErrors).toEqual([])
  } finally {
    await daemon.stop()
  }
})
