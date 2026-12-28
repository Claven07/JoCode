#!/usr/bin/env bun
// Regenerates the product visuals on the website from the current checkout:
//
//   src/content/session.json          terminal frames drawn on the home page
//   src/assets/web-session-*.webp     the same session in the web app
//
// It runs JoCode from source in a throwaway profile, drives the terminal interface headlessly (Drive mode) and takes
// web app screenshots with Playwright. A local stand-in model replies with a fixed script, so no provider account is
// used. Every tool call the script asks for really runs, inside the sample project.
//
//   bun run capture        (needs ports 4597, 4611 and 40900, and Playwright's Chromium)
import { chromium, type Page } from "@playwright/test"
import { randomBytes } from "node:crypto"
import fs from "node:fs/promises"
import os from "node:os"
import path from "node:path"

const website = path.resolve(import.meta.dir, "..")
const repo = path.resolve(website, "../..")
const root = path.join(process.env.CAPTURE_DIR ?? os.tmpdir(), "jocode-website-capture")
const home = path.join(root, "home")
const project = path.join(home, "limiter")
const serverURL = "http://127.0.0.1:4597"
const appURL = "http://127.0.0.1:4611"
const password = randomBytes(24).toString("base64url")
const token = btoa(`opencode:${password}`)
const sizes = { wide: { cols: 104, rows: 28 }, narrow: { cols: 48, rows: 34 } }
const prompt = "The limiter lets one extra request through. Find the bug and fix it."

const sample = {
  "package.json": `{ "name": "limiter", "type": "module", "private": true, "scripts": { "test": "bun test" } }\n`,
  "README.md": "# limiter\n\nA small fixed-window rate limiter.\n",
  ".env": "RATE_LIMIT=3\nWINDOW_MS=1000\n",
  "src/limiter.ts": `export interface LimiterOptions {
  limit: number
  windowMs: number
}

export function createLimiter(options: LimiterOptions) {
  const hits = new Map<string, number[]>()

  return function allow(key: string, now = Date.now()) {
    const recent = (hits.get(key) ?? []).filter((at) => now - at < options.windowMs)
    if (recent.length > options.limit) {
      hits.set(key, recent)
      return false
    }
    hits.set(key, [...recent, now])
    return true
  }
}
`,
  "test/limiter.test.ts": `import { expect, test } from "bun:test"
import { createLimiter } from "../src/limiter"

test("allows requests up to the limit", () => {
  const allow = createLimiter({ limit: 3, windowMs: 1000 })
  expect([1, 2, 3].map((time) => allow("ip", time))).toEqual([true, true, true])
})

test("rejects the request after the limit", () => {
  const allow = createLimiter({ limit: 3, windowMs: 1000 })
  for (const time of [1, 2, 3]) allow("ip", time)
  expect(allow("ip", 4)).toBe(false)
})

test("opens again once the window passes", () => {
  const allow = createLimiter({ limit: 1, windowMs: 1000 })
  allow("ip", 0)
  expect(allow("ip", 1000)).toBe(true)
})
`,
}

// The stand-in model's replies, in order. The index is the number of tool results already in the conversation.
const script: { text?: string; tool?: { name: string; input: Record<string, string> } }[] = [
  { text: "I'll find the limiter and its tests.", tool: { name: "glob", input: { pattern: "**/*.ts" } } },
  { tool: { name: "read", input: { path: "src/limiter.ts" } } },
  {
    text: "The limit comes from configuration. Checking the environment file.",
    tool: { name: "read", input: { path: ".env" } },
  },
  { text: "Running the tests to reproduce it.", tool: { name: "shell", input: { command: "bun test" } } },
  {
    text: "`recent` holds the requests already accepted in this window, so the next one must be rejected once it reaches the limit. With `>` one extra request gets through.",
    tool: {
      name: "edit",
      input: {
        path: "src/limiter.ts",
        oldString: "if (recent.length > options.limit) {",
        newString: "if (recent.length >= options.limit) {",
      },
    },
  },
  { text: "Running the tests again.", tool: { name: "shell", input: { command: "bun test" } } },
  { text: "Fixed. `allow` now rejects the request after the limit, and all three tests pass." },
]

// The stand-in holds these replies until the frame before them is captured.
const gates = new Map([4, 5].map((index) => [index, gate()]))

function gate() {
  const arrived = Promise.withResolvers<void>()
  const released = Promise.withResolvers<void>()
  return { arrived, released }
}

await fs.rm(root, { recursive: true, force: true })
await Promise.all(
  ["config", "tmp", "xdg", "home/AppData/Roaming", "home/AppData/Local"].map((dir) =>
    fs.mkdir(path.join(root, dir), { recursive: true }),
  ),
)
await Promise.all(Object.entries(sample).map(([file, text]) => Bun.write(path.join(project, file), text)))

const processes: ReturnType<typeof Bun.spawn>[] = []
const model = Bun.serve({ hostname: "127.0.0.1", port: 0, idleTimeout: 120, fetch: reply })

try {
  await capture()
} finally {
  processes.forEach((child) => child.kill())
  await model.stop(true)
}

async function capture() {
  await Bun.write(path.join(root, "models.json"), "{}")
  // "high" verbosity shows tool calls, diffs and command output in the transcript.
  await Bun.write(
    path.join(root, "config/cli.json"),
    JSON.stringify({ session: { verbosity: "high", tps: false }, debug: { devtools: false } }),
  )
  await Bun.write(
    path.join(root, "config/jocode.json"),
    JSON.stringify({
      update: "disable",
      model: "demo/scripted",
      providers: {
        demo: {
          name: "Demo",
          package: "aisdk:@ai-sdk/openai-compatible",
          settings: { apiKey: "demo", baseURL: `http://127.0.0.1:${model.port}/v1` },
          models: {
            scripted: {
              name: "Scripted model",
              capabilities: { tools: true, input: ["text"], output: ["text"] },
              cost: { input: 0, output: 0 },
              limit: { context: 200_000, output: 16_000 },
            },
          },
        },
      },
    }),
  )

  const env = isolatedEnv()
  const cli = [
    process.execPath,
    "--preload",
    path.join(repo, "packages/cli/node_modules/@opentui/solid/scripts/preload.js"),
    path.join(repo, "packages/cli/src/index.ts"),
  ]
  const cors = ["--cors", appURL, "--cors", appURL.replace("127.0.0.1", "localhost")]
  spawn("server", [...cli, "serve", "--hostname", "127.0.0.1", "--port", new URL(serverURL).port, ...cors], repo, env)
  await waitFor("server", () => reachable(serverURL), 180_000)

  spawn("tui", [...cli, "--server", serverURL, project], repo, {
    ...env,
    OPENCODE_DRIVE: "1",
    OPENCODE_DRIVE_RENDERER: "headless",
  })
  const frames = await record(await drive())
  await Bun.write(path.join(website, "src/content/session.json"), JSON.stringify(compact(frames)) + "\n")

  const node = Bun.which("node") ?? process.execPath
  const app = path.join(repo, "packages/app")
  spawn(
    "app",
    [node, "node_modules/vite/bin/vite.js", "--host", "127.0.0.1", "--port", new URL(appURL).port, "--strictPort"],
    app,
    { ...process.env, VITE_JOCODE_SERVER_HOST: "127.0.0.1", VITE_JOCODE_SERVER_PORT: new URL(serverURL).port },
  )
  await waitFor("web app", () => reachable(appURL), 180_000)
  await screenshotWebApp()
  console.log("Wrote src/content/session.json and src/assets/web-session-*.webp")
}

// The script runs in a profile of its own, so it never touches real sessions, credentials or configuration.
function isolatedEnv(): Record<string, string | undefined> {
  return {
    ...process.env,
    HOME: home,
    USERPROFILE: home,
    APPDATA: path.join(home, "AppData/Roaming"),
    LOCALAPPDATA: path.join(home, "AppData/Local"),
    TEMP: path.join(root, "tmp"),
    TMP: path.join(root, "tmp"),
    XDG_CONFIG_HOME: path.join(root, "xdg/config"),
    XDG_DATA_HOME: path.join(root, "xdg/data"),
    XDG_STATE_HOME: path.join(root, "xdg/state"),
    XDG_CACHE_HOME: path.join(root, "xdg/cache"),
    // Drive mode and these variables are read only under their OPENCODE_ names.
    OPENCODE_TEST_HOME: home,
    OPENCODE_CONFIG_DIR: undefined,
    OPENCODE_CONFIG: undefined,
    OPENCODE_CONFIG_CONTENT: undefined,
    JOCODE_CONFIG: undefined,
    JOCODE_CONFIG_DIR: path.join(root, "config"),
    JOCODE_CONFIG_CONTENT: undefined,
    JOCODE_DB: path.join(root, "jocode.db"),
    OPENCODE_MODELS_PATH: path.join(root, "models.json"),
    OPENCODE_DISABLE_MODELS_FETCH: "true",
    OPENCODE_DISABLE_AUTOUPDATE: "true",
    JOCODE_DISABLE_MODELS_FETCH: "1",
    JOCODE_DISABLE_FREE_MODELS: "1",
    JOCODE_PASSWORD: password,
    JOCODE_TUI_CHANNEL: "latest",
    // Turn off local-build experiments that change how tools run or add UI.
    JOCODE_FLAGS: "-full_codemode,-artifacts,-console_watches,-home_memory,-jocode_api",
  }
}

async function reply(request: Request) {
  if (new URL(request.url).pathname !== "/v1/chat/completions") return new Response("Not found", { status: 404 })
  const body = (await request.json()) as { tools?: unknown[]; messages: { role: string }[] }
  // Requests without tools are the background title and summary calls.
  if (!body.tools?.length) {
    const system = JSON.stringify(body.messages.filter((message) => message.role === "system"))
    return completion({ text: /title/i.test(system) ? "Fix rate limiter off-by-one" : "Fixed the rate limiter." })
  }
  const lastUser = body.messages.map((message) => message.role).lastIndexOf("user")
  const index = body.messages.slice(lastUser + 1).filter((message) => message.role === "tool").length
  const held = gates.get(index)
  if (held) {
    held.arrived.resolve()
    await held.released.promise
  }
  return completion(script[Math.min(index, script.length - 1)], `call_${index}`)
}

function completion(turn: (typeof script)[number], callID = "call_0") {
  const chunks = [
    ...(turn.text ? [{ choices: [{ delta: { role: "assistant", content: turn.text } }] }] : []),
    ...(turn.tool
      ? [
          {
            choices: [
              {
                delta: {
                  tool_calls: [
                    { index: 0, id: callID, type: "function", function: { name: turn.tool.name, arguments: "" } },
                  ],
                },
              },
            ],
          },
          {
            choices: [
              { delta: { tool_calls: [{ index: 0, function: { arguments: JSON.stringify(turn.tool.input) } }] } },
            ],
          },
        ]
      : []),
    { choices: [{ delta: {}, finish_reason: turn.tool ? "tool_calls" : "stop" }] },
    // Zero usage keeps made-up token counts and prices out of the interface.
    { choices: [], usage: { prompt_tokens: 0, completion_tokens: 0, total_tokens: 0 } },
  ]
  return new Response(chunks.map((chunk) => `data: ${JSON.stringify(chunk)}\n\n`).join("") + "data: [DONE]\n\n", {
    headers: { "content-type": "text/event-stream" },
  })
}

// Connects to the terminal interface's Drive socket (see packages/simulation).
async function drive() {
  const socket = await waitFor(
    "terminal interface",
    () =>
      new Promise<WebSocket | undefined>((resolve) => {
        const socket = new WebSocket("ws://127.0.0.1:40900")
        socket.onopen = () => resolve(socket)
        socket.onerror = () => resolve(undefined)
      }),
    180_000,
  )
  const pending = new Map<number, (message: { result?: unknown; error?: { message: string } }) => void>()
  const counter = { id: 0 }
  socket.onmessage = (event) => {
    const message = JSON.parse(String(event.data))
    pending.get(message.id)?.(message)
  }
  const send = (method: string, params: unknown, timeout: number) =>
    new Promise<unknown>((resolve, reject) => {
      const id = ++counter.id
      const timer = setTimeout(() => reject(new Error(`${method} got no reply`)), timeout)
      pending.set(id, (message) => {
        clearTimeout(timer)
        pending.delete(id)
        if (message.error) return reject(new Error(message.error.message))
        resolve(message.result)
      })
      socket.send(JSON.stringify({ jsonrpc: "2.0", id, method, ...(params ? { params } : {}) }))
    })
  // Reads of a busy frame buffer get no reply, so they are retried. Input is sent once.
  const read = async (method: string, params?: unknown): Promise<unknown> =>
    waitFor(
      method,
      () =>
        send(method, params, 5_000).then(
          (value) => ({ value }),
          () => undefined,
        ),
      60_000,
    ).then((answer) => answer.value)
  return {
    read,
    type: (text: string) => send("ui.type", { text }, 15_000),
    enter: () => send("ui.enter", undefined, 15_000),
    sees: (text: string) =>
      read("ui.matches", { text }).then(
        (result) => result === true || (result as { matches?: boolean }).matches === true,
      ),
  }
}

type Span = { text: string; fg: number[]; bg: number[]; attributes: number; width: number }
type Captured = { cols: number; rows: number; lines: { spans: Span[] }[] }

async function record(ui: Awaited<ReturnType<typeof drive>>) {
  const frames: { id: string; wide: Captured; narrow: Captured }[] = []
  const snapshot = async (id: string) => {
    await Bun.sleep(900)
    const wide = (await ui.read("ui.capture")) as Captured
    await ui.read("ui.resize", sizes.narrow)
    await Bun.sleep(900)
    const narrow = (await ui.read("ui.capture")) as Captured
    await ui.read("ui.resize", sizes.wide)
    await Bun.sleep(600)
    frames.push({ id, wide, narrow })
    console.log(`captured ${id}`)
  }

  await waitFor("home screen", () => ui.sees("Ask anything"), 120_000)
  await ui.read("ui.resize", sizes.wide)
  await Bun.sleep(1500)
  await ui.type(prompt)
  await snapshot("prompt")
  await ui.enter()
  await waitFor("permission prompt", () => ui.sees("Permission required"), 90_000)
  await snapshot("permission")
  // Enter accepts the focused "Allow once".
  await ui.enter()
  await gates.get(4)!.arrived.promise
  await snapshot("reproduce")
  gates.get(4)!.released.resolve()
  await gates.get(5)!.arrived.promise
  await snapshot("edit")
  gates.get(5)!.released.resolve()
  await waitFor("final answer", () => ui.sees("tests pass"), 90_000)
  await Bun.sleep(1500)
  await snapshot("done")
  return frames
}

// Turns the captured cells into the compact form the website draws, with colors in a shared palette.
function compact(frames: { id: string; wide: Captured; narrow: Captured }[]) {
  const palette = ["#09090b"]
  const color = ([r, g, b, a]: number[]) => {
    const value =
      a === 255
        ? "#" + [r, g, b].map((channel) => channel.toString(16).padStart(2, "0")).join("")
        : `rgba(${r},${g},${b},${(a / 255).toFixed(3)})`
    const index = palette.indexOf(value)
    return index === -1 ? palette.push(value) - 1 : index
  }
  const frame = (captured: Captured) => ({
    cols: captured.cols,
    rows: captured.rows,
    lines: captured.lines.map((line) => {
      const position = { x: 0 }
      return line.spans.flatMap((span) => {
        if (Array.from(span.text).length !== span.width) throw new Error(`wide characters in frame: ${span.text}`)
        assertNoPersonalData(span.text)
        const x = position.x
        position.x += span.width
        const cells = { x, w: span.width, t: span.text.trimEnd(), f: color(span.fg), b: color(span.bg) }
        return cells.t || cells.b !== 0 ? [{ ...cells, m: span.attributes }] : []
      })
    }),
  })
  return {
    palette,
    steps: frames.map((step) => ({ id: step.id, wide: frame(step.wide), narrow: frame(step.narrow) })),
  }
}

async function screenshotWebApp() {
  const sessions = (await fetch(`${serverURL}/api/session`, {
    headers: { Authorization: `Basic ${token}` },
  }).then((response) => response.json())) as { data: { id: string }[] }
  const key = btoa(serverURL).replace(/=+$/, "")
  const url = `${appURL}/server/${key}/session/${sessions.data[0].id}?auth_token=${token}`
  const browser = await chromium.launch()
  const opened = (page: Page) =>
    page
      .waitForFunction(() => document.body.innerText.includes("tests pass"), undefined, { timeout: 90_000 })
      .then(
        () => true,
        () => false,
      )
  try {
    // On its first visit the dev server is still preparing dependencies and may reload the page, so warm it up.
    const warmup = await browser.newPage()
    await waitFor(
      "web app session",
      async () => {
        await warmup.goto(url, { waitUntil: "domcontentloaded", timeout: 120_000 }).catch(() => undefined)
        return opened(warmup)
      },
      600_000,
    )
    await warmup.close()
    for (const shot of [
      { name: "wide", width: 1180, height: 820, outputs: [2360, 1180] },
      { name: "narrow", width: 400, height: 780, outputs: [800] },
    ]) {
      const context = await browser.newContext({
        viewport: { width: shot.width, height: shot.height },
        deviceScaleFactor: 2,
        colorScheme: "dark",
        reducedMotion: "reduce",
      })
      const page = await context.newPage()
      await page.goto(url, { waitUntil: "domcontentloaded", timeout: 180_000 })
      if (!(await opened(page))) throw new Error(`The web app did not show the session. Logs: ${root}`)
      await page.waitForTimeout(3_000)
      await page.getByRole("button", { name: /Used\s*1\s*Edit/ }).click()
      await page.waitForTimeout(1_000)
      await page.getByText("limiter.ts").first().click()
      await page.waitForTimeout(2_500)
      await page.mouse.move(shot.width - 2, shot.height - 2)
      await page.waitForTimeout(500)
      assertNoPersonalData(await page.locator("body").innerText())
      const png = (await page.screenshot()).toString("base64")
      for (const width of shot.outputs) {
        const webp = await page.evaluate(
          async ([source, width]) => {
            const image = new Image()
            image.src = `data:image/png;base64,${source}`
            await image.decode()
            const canvas = document.createElement("canvas")
            canvas.width = Number(width)
            canvas.height = Math.round((image.height * canvas.width) / image.width)
            const drawing = canvas.getContext("2d")!
            drawing.imageSmoothingQuality = "high"
            drawing.drawImage(image, 0, 0, canvas.width, canvas.height)
            return canvas.toDataURL("image/webp", 0.9).split(",")[1]
          },
          [png, String(width)],
        )
        const suffix = shot.outputs.length > 1 ? `-${width}` : ""
        await Bun.write(
          path.join(website, `src/assets/web-session-${shot.name}${suffix}.webp`),
          Buffer.from(webp, "base64"),
        )
      }
      await context.close()
    }
  } finally {
    await browser.close()
  }
}

// The captures are published, so they must not show who ran the script.
function assertNoPersonalData(text: string) {
  const found = [os.hostname(), os.userInfo().username].find((value) =>
    text.toLowerCase().includes(value.toLowerCase()),
  )
  if (found)
    throw new Error("A capture shows this machine's host or user name. Nothing was published; remove it first.")
}

function spawn(name: string, command: string[], cwd: string, env: Record<string, string | undefined>) {
  processes.push(
    Bun.spawn(command, {
      cwd,
      env,
      stdout: Bun.file(path.join(root, `${name}.log`)),
      stderr: Bun.file(path.join(root, `${name}-error.log`)),
    }),
  )
}

async function reachable(url: string) {
  return fetch(url).then(
    () => true,
    () => false,
  )
}

async function waitFor<T>(label: string, check: () => Promise<T | undefined | false>, timeout: number): Promise<T> {
  const deadline = Date.now() + timeout
  while (Date.now() < deadline) {
    const value = await check()
    if (value) return value
    await Bun.sleep(250)
  }
  throw new Error(`Timed out waiting for the ${label}. Logs: ${root}`)
}
