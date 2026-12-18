import { Database as BunSQLite } from "bun:sqlite"
import { expect } from "bun:test"
import { rm } from "node:fs/promises"
import path from "node:path"
import { OpenCode } from "@opencode/client/promise"
import { Effect } from "effect"
import { HttpServer } from "effect/http"
import { Scope } from "effect"
import { Global } from "@opencode/util/global"
import { tmpdirScoped } from "../../core/test/fixture/tmpdir"
import { it } from "../../core/test/lib/effect"
import { ServerProcess } from "../src/process"

it.live("persists and resumes sessions across full HTTP ServerProcess restarts, including missing directory recovery and corrupt-row isolation", () =>
  Effect.gen(function* () {
    const root = (yield* tmpdirScoped()).path
    const data = path.join(root, "data")
    const dbPath = path.join(data, "server-restart.db")
    const projValid = (yield* tmpdirScoped()).path
    const projMissing = (yield* tmpdirScoped()).path
    const projReplacement = (yield* tmpdirScoped()).path

    const global = Global.layerWith({
      data,
      cache: path.join(root, "cache"),
      config: path.join(root, "config"),
      state: path.join(root, "state"),
      tmp: path.join(root, "tmp"),
      bin: path.join(root, "cache", "bin"),
      log: path.join(data, "log"),
      repos: path.join(data, "repos"),
    })

    const bootServer = (scope: Scope.Scope) =>
      ServerProcess.start<never, Global.Service>(
        {
          hostname: "127.0.0.1",
          port: 0,
          password: "secret",
          app: { version: "test-restart" },
          database: { path: dbPath },
          fs: { filewatcher: false },
          models: { fetch: false },
        },
        undefined,
        undefined,
      ).pipe(
        Effect.provide(global),
        Scope.provide(scope),
      )

    // Boot HTTP Server 1 over file-backed SQLite database.
    const s1 = yield* Scope.make()
    const server1 = yield* bootServer(s1)
    const client1 = OpenCode.make({
      baseUrl: HttpServer.formatAddress(server1.address),
      headers: { authorization: `Basic ${btoa("opencode:secret")}` },
    })

    const valid = yield* Effect.promise(() =>
      client1.session.create({ title: "HTTP Durable Session", location: { directory: projValid } }),
    )
    const missing = yield* Effect.promise(() =>
      client1.session.create({ title: "HTTP Missing Dir Session", location: { directory: projMissing } }),
    )
    const corrupted = yield* Effect.promise(() =>
      client1.session.create({ title: "HTTP Corrupted Session", location: { directory: projValid } }),
    )
    const doomed = yield* Effect.promise(() =>
      client1.session.create({ title: "HTTP Deleted Session", location: { directory: projValid } }),
    )

    yield* Effect.promise(() => client1.session.update({ sessionID: valid.id, archived: true }))
    yield* Effect.promise(() => client1.session.remove({ sessionID: doomed.id }))

    // Shut down Server 1.
    yield* Scope.close(s1, Effect.succeed(undefined) as never)

    // Remove projMissing and corrupt one message row of `corrupted` directly on disk before Server 2 starts.
    yield* Effect.promise(() => rm(projMissing, { recursive: true, force: true }))
    const raw = new BunSQLite(dbPath)
    raw.run(
      `INSERT INTO session_message (id, session_id, type, seq, time_created, time_updated, data) VALUES (?, ?, 'assistant', 1, 1, 1, '{"invalid":true}')`,
      ["msg_corrupt_http", corrupted.id],
    )
    raw.close()

    // Boot HTTP Server 2 against the same SQLite database.
    const s2 = yield* Scope.make()
    yield* Effect.addFinalizer(() => Scope.close(s2, Effect.succeed(undefined) as never))
    const server2 = yield* bootServer(s2)
    const client2 = OpenCode.make({
      baseUrl: HttpServer.formatAddress(server2.address),
      headers: { authorization: `Basic ${btoa("opencode:secret")}` },
    })

    // Deleted session stays deleted.
    expect(
      yield* Effect.promise(() => client2.session.get({ sessionID: doomed.id }).then(() => false, () => true)),
    ).toBe(true)

    // Archived valid session persists & unarchives over HTTP.
    const fetchedValid = yield* Effect.promise(() => client2.session.get({ sessionID: valid.id }))
    expect(fetchedValid.title).toBe("HTTP Durable Session")
    expect(fetchedValid.time.archived).toBeNumber()
    yield* Effect.promise(() => client2.session.update({ sessionID: valid.id, archived: false }))
    expect((yield* Effect.promise(() => client2.session.get({ sessionID: valid.id }))).time.archived).toBeUndefined()

    // Missing-directory session remains readable (including x-opencode-media: refs) and can be moved to a valid directory.
    const missingGet = yield* Effect.promise(() => client2.session.get({ sessionID: missing.id }))
    expect(missingGet.title).toBe("HTTP Missing Dir Session")
    const missingRefsRes = yield* Effect.promise(() =>
      fetch(new URL(`/api/session/${missing.id}/message`, HttpServer.formatAddress(server2.address)), {
        headers: {
          authorization: `Basic ${btoa("opencode:secret")}`,
          "x-opencode-media": "refs",
        },
      }),
    )
    expect(missingRefsRes.status).toBe(200)
    yield* Effect.promise(() => missingRefsRes.arrayBuffer())

    yield* Effect.promise(() => client2.session.move({ sessionID: missing.id, directory: projReplacement }))
    expect((yield* Effect.promise(() => client2.session.get({ sessionID: missing.id }))).location.directory).toBe(
      projReplacement,
    )

    // Corrupt message fails its endpoint cleanly without breaking healthy session queries.
    const corruptMsgsRes = yield* Effect.promise(() =>
      fetch(new URL(`/api/session/${corrupted.id}/message`, HttpServer.formatAddress(server2.address)), {
        headers: { authorization: `Basic ${btoa("opencode:secret")}` },
      }),
    )
    expect(corruptMsgsRes.status).toBe(500)
    yield* Effect.promise(() => corruptMsgsRes.arrayBuffer())

    const healthyMsgs = yield* Effect.promise(() => client2.message.list({ sessionID: valid.id }))
    expect(healthyMsgs.data).toEqual([])
  }),
  30_000,
)
