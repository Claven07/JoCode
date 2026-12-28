import { Database as SQLite } from "bun:sqlite"
import { describe, expect, test } from "bun:test"
import { existsSync } from "node:fs"
import fs from "node:fs/promises"
import path from "node:path"
import { Effect, Layer } from "effect"
import { SqliteClient } from "@effect/sql-sqlite-bun"
import { Database } from "@jocode/core/database/database"
import { EffectDrizzleSqlite } from "@jocode/core/database/drizzle"
import { LegacyDatabaseImport } from "@jocode/core/database/legacy-import"
import { DatabaseMigration } from "@jocode/core/database/migration"
import { migrations } from "@jocode/core/database/migration.gen"
import { Global } from "@jocode/util/global"
import { tmpdir } from "./fixture/tmpdir"

const secret = "opencode-secret-value"

function importInto(root: string, target: string, source: string) {
  return Effect.runPromise(
    Database.importLegacy({ path: target, importFrom: source }).pipe(
      Effect.provideService(Global.Service, Global.make({ data: root, state: root })),
    ),
  )
}

// A database with JoCode's current schema, standing in for an OpenCode database at the same level.
async function createDatabase(root: string, file: string) {
  await Effect.runPromise(
    Effect.scoped(Layer.build(Database.layer({ path: file }))).pipe(
      Effect.provideService(Global.Service, Global.make({ data: root, state: root })),
    ),
  )
}

const hash = async (file: string) =>
  existsSync(file) ? new Bun.CryptoHasher("sha256").update(await Bun.file(file).bytes()).digest("hex") : undefined

function query<T>(file: string, sql: string) {
  const db = new SQLite(file, { readonly: true })
  try {
    return db.query(sql).all() as T[]
  } finally {
    db.close()
  }
}

function seed(db: SQLite) {
  db.run("PRAGMA foreign_keys = ON")
  db.run(
    "INSERT INTO project (id, worktree, time_created, time_updated, time_active, sandboxes) VALUES ('prj', '/repo', 1, 1, 1, '[]')",
  )
  db.run(
    `INSERT INTO session_v2 (id, project_id, slug, directory, title, version, permission, time_suspended, resume_attempts, time_busy, time_created, time_updated)
     VALUES ('ses', 'prj', 'ses', '/repo', 'Kept session', '1', ?, 1, 2, 1, 1, 1)`,
    [
      JSON.stringify([
        { action: "shell", resource: "*", effect: "allow" },
        { action: "edit", resource: "*", effect: "deny" },
      ]),
    ],
  )
  db.run(
    "INSERT INTO session_message (id, session_id, type, seq, time_created, time_updated, data) VALUES ('msg', 'ses', 'user', 0, 1, 1, '{}')",
  )
  db.run(
    "INSERT INTO session_inbox (id, session_id, type, payload, delivery, wake_on_restart, enqueued_seq, time_created) VALUES ('inb', 'ses', 'prompt', '{}', 'steer', 1, 1, 1)",
  )
  db.run("INSERT INTO credential (id, integration_id, label, value, time_created, time_updated) VALUES ('crd', 'x', 'x', ?, 1, 1)", [secret])
  db.run("INSERT INTO account (id, email, url, access_token, refresh_token, time_created, time_updated) VALUES ('acc', 'a@b', 'u', ?, ?, 1, 1)", [secret, secret])
  db.run("INSERT INTO permission (id, project_id, action, resource, time_created, time_updated) VALUES ('per', 'prj', 'shell', '*', 1, 1)")
  db.run("INSERT INTO machine (id, key, time_created) VALUES ('mac', 'public-key', 1)")
  db.run(
    "INSERT INTO job (notification_id, id, session_id, kind, status, recovery, time_created, time_updated) VALUES ('ntf', 'job', 'ses', 'shell', 'running', '{}', 1, 1)",
  )
  db.run(
    "INSERT INTO automation (id, project_id, directory, name, trigger, tz, action, status, time_created, time_updated) VALUES ('aut', 'prj', '/repo', 'nightly', '{}', 'UTC', '{}', 'active', 1, 1)",
  )
  db.run("INSERT INTO kv (key, value, time_created, time_updated) VALUES ('machine.home-key', ?, 1, 1)", [secret])
  db.run("INSERT INTO kv (key, value, time_created, time_updated) VALUES ('plugin:0061:token', ?, 1, 1)", [secret])
  db.run("INSERT INTO kv (key, value, time_created, time_updated) VALUES ('artifact:item:art', '{}', 1, 1)")
}

describe("LegacyDatabaseImport", () => {
  test("copies a live OpenCode database once, leaving secrets, grants and work in flight behind", async () => {
    await using tmp = await tmpdir()
    const source = path.join(tmp.path, "opencode.db")
    const target = path.join(tmp.path, "jocode.db")
    await createDatabase(tmp.path, source)
    // OpenCode keeps running: rows committed to the WAL come along, the open transaction does not.
    const openCode = new SQLite(source)
    openCode.run("PRAGMA wal_autocheckpoint = 0")
    seed(openCode)
    openCode.run("BEGIN IMMEDIATE")
    openCode.run("UPDATE session_v2 SET title = 'Uncommitted'")
    const before = [await hash(source), await hash(`${source}-wal`)]
    expect(before[1]).toBeDefined()

    try {
      await importInto(tmp.path, target, source)
      expect([await hash(source), await hash(`${source}-wal`)]).toEqual(before)
    } finally {
      openCode.run("ROLLBACK")
      openCode.close()
    }

    expect(query(target, "SELECT title, time_suspended, resume_attempts, time_busy, permission FROM session_v2")).toEqual([
      {
        title: "Kept session",
        time_suspended: null,
        resume_attempts: 0,
        time_busy: null,
        permission: JSON.stringify([{ action: "edit", resource: "*", effect: "deny" }]),
      },
    ])
    expect(query(target, "SELECT id FROM session_message")).toEqual([{ id: "msg" }])
    expect(query(target, "SELECT id, wake_on_restart FROM session_inbox")).toEqual([{ id: "inb", wake_on_restart: 0 }])
    expect(query(target, "SELECT status FROM automation")).toEqual([{ status: "paused" }])
    expect(query(target, "SELECT key FROM kv")).toEqual([{ key: "artifact:item:art" }])
    for (const table of ["credential", "account", "permission", "machine", "job"])
      expect(query(target, `SELECT * FROM ${table}`), table).toEqual([])
    expect((await Bun.file(target).text()).includes(secret)).toBe(false)
    expect(await Bun.file(LegacyDatabaseImport.marker(target)).json()).toMatchObject({
      source,
      removed: { credential: 1, account: 1, permission: 1, machine: 1, job: 1, kv: 2 },
    })
    // The source keeps everything.
    expect(query(source, "SELECT COUNT(*) AS count FROM credential")).toEqual([{ count: 1 }])

    // A later start does not copy again, and deleting the database does not bring OpenCode's data back.
    const changed = new SQLite(source)
    changed.run("UPDATE session_v2 SET title = 'Changed later'")
    changed.close()
    await importInto(tmp.path, target, source)
    expect(query(target, "SELECT title FROM session_v2")).toEqual([{ title: "Kept session" }])
    await Promise.all([target, `${target}-wal`, `${target}-shm`].map((file) => fs.rm(file, { force: true })))
    await importInto(tmp.path, target, source)
    expect(existsSync(target)).toBe(false)
  })

  test("never replaces an existing JoCode database", async () => {
    await using tmp = await tmpdir()
    const source = path.join(tmp.path, "opencode.db")
    const target = path.join(tmp.path, "jocode.db")
    await createDatabase(tmp.path, source)
    await Bun.write(target, "already here")

    await importInto(tmp.path, target, source)

    expect(await Bun.file(target).text()).toBe("already here")
    expect(existsSync(LegacyDatabaseImport.marker(target))).toBe(false)
  })

  test("leaves no database behind when the copy cannot be migrated, and imports on a later start", async () => {
    await using tmp = await tmpdir()
    const source = path.join(tmp.path, "opencode.db")
    const target = path.join(tmp.path, "jocode.db")
    // A journal from a release JoCode does not know.
    const broken = new SQLite(source, { create: true })
    broken.run("CREATE TABLE session (id text PRIMARY KEY)")
    broken.run("CREATE TABLE __drizzle_migrations (id integer PRIMARY KEY, hash text, created_at integer)")
    broken.run("INSERT INTO __drizzle_migrations (hash, created_at) VALUES ('', 1234567890000)")
    broken.close()
    const before = await hash(source)

    await expect(importInto(tmp.path, target, source)).rejects.toThrow("Could not import OpenCode's database")
    expect(await hash(source)).toBe(before)
    expect((await fs.readdir(tmp.path)).filter((name) => name.startsWith("jocode.db"))).toEqual([])

    // An interrupted import left an unstripped copy behind; its process is gone.
    await Bun.write(`${target}.import-999999999`, secret)
    await fs.rm(source)
    await createDatabase(tmp.path, source)
    await importInto(tmp.path, target, source)

    expect(existsSync(target)).toBe(true)
    expect((await fs.readdir(tmp.path)).filter((name) => name.startsWith("jocode.db.import-"))).toEqual([])
  })

  test("upgrades an older OpenCode schema on the copy only", async () => {
    await using tmp = await tmpdir()
    const source = path.join(tmp.path, "opencode.db")
    const target = path.join(tmp.path, "jocode.db")
    const older = migrations.slice(0, migrations.findIndex((item) => item.id.startsWith("20260804233008")))
    await Effect.runPromise(
      Effect.gen(function* () {
        const db = yield* EffectDrizzleSqlite.makeWithDefaults()
        yield* DatabaseMigration.applyOnly(db, older)
        yield* db.run(
          `INSERT INTO account (id, email, url, access_token, refresh_token, time_created, time_updated) VALUES ('acc', 'a@b', 'u', '${secret}', 'r', 1, 1)`,
        )
      }).pipe(
        Effect.provide(SqliteClient.layer({ filename: source })),
        Effect.provideService(Global.Service, Global.make({ data: tmp.path, state: tmp.path })),
      ),
    )
    const before = await hash(source)

    await importInto(tmp.path, target, source)

    expect(await hash(source)).toBe(before)
    expect(query(source, "SELECT COUNT(*) AS count FROM migration")).toEqual([{ count: older.length }])
    expect(query(target, "SELECT COUNT(*) AS count FROM migration")).toEqual([{ count: migrations.length }])
    expect(query(target, "SELECT * FROM account")).toEqual([])
  })

  test("refuses a file that is not an OpenCode database", async () => {
    await using tmp = await tmpdir()
    const source = path.join(tmp.path, "opencode.db")
    const target = path.join(tmp.path, "jocode.db")
    const other = new SQLite(source, { create: true })
    other.run("CREATE TABLE notes (text)")
    other.close()

    await expect(importInto(tmp.path, target, source)).rejects.toThrow("it has no session table")
    expect(existsSync(target)).toBe(false)

    // A damaged file: the message says why, not only that a statement failed.
    await Bun.write(source, new Uint8Array(4096).fill(0x5a))
    await expect(importInto(tmp.path, target, source)).rejects.toThrow("file is not a database")
    expect(existsSync(target)).toBe(false)
  })
})
