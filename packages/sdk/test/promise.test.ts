import { expect, test } from "bun:test"
import { mkdir } from "node:fs/promises"
import { join } from "node:path"
import { tmpdir } from "../../core/test/fixture/tmpdir"
import { JoCode, Session } from "../src"

test("Promise host uses the embedded router", async () => {
  await using directory = await tmpdir("jocode-promise-sdk-")
  const config = join(directory.path, "config")
  await mkdir(config)
  const jocode = await JoCode.create({
    events: { persist: true },
    config: { directory: config, project: false, content: "{}" },
  })

  try {
    const location = { directory: directory.path }
    const session = await jocode.sessions.create({ location })
    const selected = await jocode.sessions.get({ sessionID: session.id })
    const page = await jocode.sessions.list({ directory: directory.path })
    const events = Array.fromAsync(jocode.experimental.session.log({ sessionID: session.id }))

    expect(selected.id).toBe(session.id)
    expect(page.data.some((item) => item.id === session.id)).toBe(true)
    expect((await events).some((event) => event.type === "session.created")).toBe(true)

    const missingSessionID = Session.ID.create()
    const missing = await jocode.sessions.get({ sessionID: missingSessionID }).catch((error: unknown) => error)
    expect(missing).toMatchObject({ _tag: "SessionNotFoundError", sessionID: missingSessionID })
  } finally {
    await jocode.close()
    await jocode.close()
  }
})

test("Promise event streams support cancellation", async () => {
  await using directory = await tmpdir("jocode-promise-stream-")
  const config = join(directory.path, "config")
  await mkdir(config)
  {
    await using jocode = await JoCode.create({ config: { directory: config, project: false, content: "{}" } })
    const controller = new AbortController()
    const events = jocode.events.subscribe({ signal: controller.signal })[Symbol.asyncIterator]()
    expect(await events.next()).toMatchObject({ value: { type: "server.connected" }, done: false })
    const pending = events.next()
    controller.abort()
    // A caller abort ends only this subscriber; client tests pin closing the shared transport after the last one.
    expect(await pending).toEqual({ done: true, value: undefined })
    await events.return?.()
  }
})

test("closing cancels active Promise event streams", async () => {
  await using directory = await tmpdir("jocode-promise-stream-close-")
  const config = join(directory.path, "config")
  await mkdir(config)
  const jocode = await JoCode.create({ config: { directory: config, project: false, content: "{}" } })
  const events = jocode.events.subscribe()[Symbol.asyncIterator]()
  expect(await events.next()).toMatchObject({ value: { type: "server.connected" }, done: false })
  // Closing rejects the read before close resolves, so the handler has to be attached first.
  const pending = events.next().catch((error: unknown) => error)

  await jocode.close()
  const error = await pending
  expect(error).toMatchObject({ name: "ClientError", reason: "Transport" })
})
