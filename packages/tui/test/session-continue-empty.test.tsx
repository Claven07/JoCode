import { expect, test } from "bun:test"
import { createTestRenderer } from "@opentui/core/testing"
import { Effect, FileSystem } from "effect"
import { Global } from "@opencode/util/global"
import { createEventStream, createFetch, directory, json } from "./fixture/tui-client"
import { tmpdir } from "./fixture/fixture"

test("TUI --continue on an empty project falls back cleanly to Home without requesting dummy session", async () => {
  await using state = await tmpdir()
  const setup = await createTestRenderer({ width: 100, height: 30, kittyKeyboard: true })
  await setup.renderer.setupTerminal()
  setup.renderer.start()

  const requestedPaths: string[] = []
  const events = createEventStream()
  const calls = createFetch((url) => {
    requestedPaths.push(url.pathname)
    if (url.pathname === "/api/session") return json({ data: [], cursor: {} })
    return undefined
  }, events)
  const server = Bun.serve({ port: 0, fetch: (request) => calls.fetch(request) })

  try {
    const { run } = await import("../src/app")
    const task = Effect.runPromise(
      run({
        app: { name: "test", version: "test", channel: "test" },
        server: { endpoint: { url: server.url.toString() } },
        config: { get: async () => ({ animations: false, tabs: { mode: "off" } }), update: async () => ({}) },
        packages: { prepare: async () => ({ directory: "" }) },
        terminalHandoff: async () => ({ renderer: setup.renderer, mode: "dark", complete: () => {} }),
        args: { continue: true },
        log: () => {},
      }).pipe(Effect.provide(Global.layerWith({ state: state.path })), Effect.provide(FileSystem.layerNoop({}))),
    )

    await setup.waitForFrame((frame) => frame.includes("JoCode") && frame.includes("Ask anything"), { maxPasses: 120 })
    const frame = setup.captureCharFrame()
    expect(frame).not.toContain("Session not found")
    expect(frame).not.toContain("Invalid session ID")
    expect(requestedPaths).not.toContain("/api/session/dummy")

    setup.renderer.destroy()
    await task
  } finally {
    if (!setup.renderer.isDestroyed) setup.renderer.destroy()
    await server.stop()
  }
})

test("TUI --continue opens the latest interrupted session and displays interrupted state clearly", async () => {
  await using state = await tmpdir()
  const setup = await createTestRenderer({ width: 100, height: 30, kittyKeyboard: true })
  await setup.renderer.setupTerminal()
  setup.renderer.start()

  const session = {
    id: "ses_interrupted",
    title: "Interrupted session",
    projectID: "project",
    location: { directory },
    cost: 0,
    tokens: { input: 0, output: 0, reasoning: 0, cache: { read: 0, write: 0 } },
    time: { created: 1, updated: 2, idle: 2 },
    outcome: "interrupted",
  }
  const messages = [
    {
      id: "msg_u1",
      type: "user",
      text: "Write a response",
      time: { created: 1 },
    },
    {
      id: "msg_a1",
      type: "assistant",
      agent: "build",
      model: { providerID: "demo", id: "demo-model" },
      content: [{ type: "text", text: "Partial streamed output" }],
      finish: "error",
      error: { type: "aborted", message: "Step interrupted" },
      time: { created: 2, completed: 2 },
    },
  ]
  const events = createEventStream()
  const calls = createFetch((url) => {
    if (url.pathname === "/api/session") return json({ data: [session], cursor: {} })
    if (url.pathname === "/api/session/ses_interrupted") return json({ data: session })
    if (url.pathname === "/api/session/ses_interrupted/message") return json({ data: messages.toReversed(), cursor: {} })
    if (url.pathname === "/api/session/ses_interrupted/inbox") return json({ data: [] })
    if (url.pathname === "/api/session/ses_interrupted/permission") return json({ data: [] })
    return undefined
  }, events)
  const server = Bun.serve({ port: 0, fetch: (request) => calls.fetch(request) })

  try {
    const { run } = await import("../src/app")
    const task = Effect.runPromise(
      run({
        app: { name: "test", version: "test", channel: "test" },
        server: { endpoint: { url: server.url.toString() } },
        config: { get: async () => ({ animations: false, tabs: { mode: "off" } }), update: async () => ({}) },
        packages: { prepare: async () => ({ directory: "" }) },
        terminalHandoff: async () => ({ renderer: setup.renderer, mode: "dark", complete: () => {} }),
        args: { continue: true },
        log: () => {},
      }).pipe(Effect.provide(Global.layerWith({ state: state.path })), Effect.provide(FileSystem.layerNoop({}))),
    )

    await setup.waitForFrame((frame) => frame.includes("Partial streamed output") && frame.includes("interrupted"), {
      maxPasses: 120,
    })

    setup.renderer.destroy()
    await task
  } finally {
    if (!setup.renderer.isDestroyed) setup.renderer.destroy()
    await server.stop()
  }
})
