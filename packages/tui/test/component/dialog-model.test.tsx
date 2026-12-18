import { expect, test } from "bun:test"
import { DialogModel, openAfterSignIn } from "../../src/component/dialog-model"
import { model, renderLocal } from "../fixture/local"
import { directory, json } from "../fixture/tui-client"

test("lists models of a provider declared only in config", async () => {
  await using setup = await renderLocal({
    config: { experimental: { "new-designs": true } },
    models: [
      {
        ...model("free"),
        providerID: "opencode",
        name: "Free Model",
        cost: [freeCost],
      },
      { ...model("local"), providerID: "ollama", name: "Local Model" },
    ],
    fetch: (url) => {
      if (url.pathname === "/api/integration")
        return json({
          location: { directory },
          data: [
            {
              id: "ollama",
              name: "Ollama",
              methods: [{ type: "key" }],
              connections: [],
            },
          ],
        })
      if (url.pathname === "/api/provider")
        return json({
          location: { directory },
          data: [
            {
              id: "opencode",
              name: "OpenCode",
              activation: "auto",
              package: "opencode",
            },
            {
              id: "ollama",
              name: "Ollama",
              activation: "enabled",
              package: "openai-compatible",
            },
          ],
        })
    },
  })
  setup.dialog.replace(() => <DialogModel />)
  await setup.renderOnce()
  const frame = setup.captureCharFrame()
  expect(frame).not.toContain("Free models")
  expect(frame).toContain("Local Model")
})

test("opens the free models list without a connection or a configured provider", async () => {
  await using setup = await renderLocal({
    config: { experimental: { "new-designs": true } },
    models: [
      {
        ...model("free"),
        providerID: "opencode",
        name: "Free Model",
        cost: [freeCost],
      },
    ],
    fetch: (url) => {
      if (url.pathname === "/api/provider")
        return json({
          location: { directory },
          data: [
            {
              id: "opencode",
              name: "OpenCode",
              activation: "auto",
              package: "opencode",
            },
          ],
        })
    },
  })
  setup.dialog.replace(() => <DialogModel />)
  await setup.renderOnce()
  expect(setup.captureCharFrame()).toContain("Free models")
})

test("checks the connection in the session location instead of the launch directory", async () => {
  const sessionDirectory = `${directory}/session`
  await using setup = await renderLocal({
    config: { experimental: { "new-designs": true } },
    fetch: (url) => {
      const location = { directory: url.searchParams.get("location[directory]") ?? directory }
      const inSession = location.directory === sessionDirectory
      if (url.pathname === "/api/model")
        return json({
          location,
          data: [
            { ...model("free"), providerID: "opencode", name: "Free Model", cost: [freeCost] },
            ...(inSession ? [{ ...model("paid"), providerID: "deepseek", name: "Paid Model" }] : []),
          ],
        })
      if (url.pathname === "/api/integration")
        return json({
          location,
          data: inSession
            ? [
                {
                  id: "deepseek",
                  name: "DeepSeek",
                  methods: [{ type: "key" }],
                  connections: [{ type: "credential", id: "cred_1", label: "Key", active: true }],
                },
              ]
            : [],
        })
      if (url.pathname === "/api/provider")
        return json({
          location,
          data: [
            { id: "opencode", name: "OpenCode", activation: "auto", package: "opencode" },
            ...(inSession
              ? [
                  {
                    id: "deepseek",
                    name: "DeepSeek",
                    integrationID: "deepseek",
                    activation: "enabled",
                    package: "deepseek",
                  },
                ]
              : []),
          ],
        })
    },
  })
  setup.location.set({ directory: sessionDirectory })
  await setup.data.location.sync({ directory: sessionDirectory })
  setup.dialog.replace(() => <DialogModel />)
  await setup.renderOnce()
  const frame = setup.captureCharFrame()
  expect(frame).not.toContain("Free models")
  expect(frame).toContain("Paid Model")
})

test("lists every provider of the integration just connected", async () => {
  await using setup = await renderLocal({
    config: { experimental: { "new-designs": true } },
    models: [
      { ...model("zen"), providerID: "opencode", name: "Zen Model" },
      { ...model("go"), providerID: "opencode-go", name: "Go Model" },
      { ...model("local"), providerID: "ollama", name: "Local Model" },
    ],
    fetch: (url) => {
      if (url.pathname === "/api/integration")
        return json({
          location: { directory },
          data: [
            {
              id: "opencode",
              name: "OpenCode",
              methods: [{ type: "oauth", label: "OpenCode account" }],
              connections: [{ type: "credential", id: "cred_1", label: "Personal", active: true }],
            },
          ],
        })
      if (url.pathname === "/api/provider")
        return json({
          location: { directory },
          data: [
            {
              id: "opencode",
              name: "Personal / OpenCode",
              integrationID: "opencode",
              activation: "enabled",
              package: "opencode",
            },
            {
              id: "opencode-go",
              name: "OpenCode Go",
              integrationID: "opencode",
              activation: "enabled",
              package: "opencode",
            },
            { id: "ollama", name: "Ollama", activation: "enabled", package: "openai-compatible" },
          ],
        })
    },
  })
  setup.dialog.replace(() => <DialogModel integrationID="opencode" />)
  await setup.renderOnce()
  const frame = setup.captureCharFrame()
  expect(frame).toContain("Zen Model")
  expect(frame).toContain("Go Model")
  expect(frame).not.toContain("Local Model")
})

const freeCost = {
  input: 0,
  output: 0,
  cache: { read: 0, write: 0 },
}

test("selects Gemini 4 Hydrogen at high right after a Google AI plan sign-in", async () => {
  await using setup = await renderLocal({
    models: [
      { ...model("gemini-4-neon", ["low", "high"]), providerID: "google-ai-plan" },
      { ...model("gemini-4-hydrogen", ["low", "high"]), providerID: "google-ai-plan" },
    ],
  })
  openAfterSignIn(setup.local, setup.dialog, "google-ai-plan")
  expect(setup.local.model.current()).toEqual({ providerID: "google-ai-plan", modelID: "gemini-4-hydrogen" })
  expect(setup.local.model.variant.current()).toBe("high")
  expect(setup.dialog.stack).toHaveLength(0)
})

test("displays provider onboarding guidance when zero models are available", async () => {
  await using setup = await renderLocal({
    config: { experimental: { "new-designs": false } },
    models: [],
    fetch: (url) => {
      if (url.pathname === "/api/integration") return json({ location: { directory }, data: [] })
      if (url.pathname === "/api/provider") return json({ location: { directory }, data: [] })
    },
  })
  setup.dialog.replace(() => <DialogModel />)
  await setup.renderOnce()
  const frame = setup.captureCharFrame()
  expect(frame).toContain("No models available yet")
  expect(frame).toContain("Ctrl+A")
})

test("sets selected model as global default on Ctrl+D", async () => {
  const patches: Array<{ model?: string | null }> = []
  await using setup = await renderLocal({
    config: { experimental: { "new-designs": false } },
    models: [
      { ...model("gpt-4.1"), providerID: "openai", name: "GPT-4.1" },
    ],
    fetch: async (url, request) => {
      if (url.pathname === "/api/integration") {
        return json({
          location: { directory },
          data: [{ id: "openai", name: "OpenAI", methods: [{ type: "key" }], connections: [{ type: "credential", method: "key", id: "cred_1", label: "Work" }] }],
        })
      }
      if (url.pathname === "/api/provider") {
        return json({
          location: { directory },
          data: [{ id: "openai", name: "OpenAI", activation: "enabled", package: "@opencode/ai/providers/openai" }],
        })
      }
      if (request.method === "PATCH" && url.pathname === "/api/experimental/config") {
        patches.push((await request.json()) as { model?: string | null })
        return new Response(null, { status: 204 })
      }
    },
  })

  setup.dialog.replace(() => <DialogModel />)
  await setup.renderOnce()
  expect(setup.captureCharFrame()).toContain("GPT-4.1")
  setup.mockInput.pressKey("d", { ctrl: true })
  await Bun.sleep(30)
  expect(patches).toEqual([{ model: "openai/gpt-4.1" }])
})
