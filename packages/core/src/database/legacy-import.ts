export * as LegacyDatabaseImport from "./legacy-import.js"

import { existsSync } from "node:fs"
import { link, open, readdir, rename, rm, writeFile } from "node:fs/promises"
import path from "node:path"
import { Cause, Effect, Option, Schema } from "effect"
import { SqlClient } from "effect/sql"
import { sqliteLayer } from "#sqlite"
import { Permission } from "@jocode/schema/permission"
import { Flock } from "@jocode/util/flock"
import { Global } from "@jocode/util/global"

export class ImportError extends Schema.TaggedError<ImportError>()("Database.ImportError", {
  source: Schema.String,
  target: Schema.String,
  cause: Schema.Defect(),
}) {
  override get message() {
    return [
      `Could not import OpenCode's database ${this.source}: ${reason(this.cause)}`,
      `OpenCode's database was not changed, and ${this.target} was not created.`,
      `Close OpenCode and start JoCode again, or create ${marker(this.target)} to start with an empty database.`,
    ].join("\n")
  }
}

/** Records that `target` was imported, so deleting the database later does not import it again. */
export function marker(target: string) {
  return `${target}.import.json`
}

// Credentials, account tokens, share secrets, saved approvals and paired machines stay with OpenCode, as does work in
// flight: background jobs here, execution claims and automations below. JoCode must not rerun what OpenCode is running.
const clearedTables = [
  "session_share",
  "credential",
  "account_state",
  "account",
  "control_account",
  "permission",
  "machine",
  "job",
]

// Every other key-value entry goes: machine keys, push devices, remote config sources and plugin storage among them.
const keptEntries = [
  "key = 'migration.v1-v2'",
  "key = 'session.search'",
  "key = 'websearch:provider'",
  "key GLOB 'artifact:*'",
  "key GLOB 'video:*'",
].join(" OR ")

const decodeRules = Schema.decodeUnknownOption(Schema.fromJsonString(Permission.Ruleset))

/**
 * Copies another app's database into `target` when `target` does not exist yet. The source is only read. The copy is
 * stripped, migrated by `migrate`, and then given the target's name without ever replacing an existing file.
 */
export const run = Effect.fn("Database.importLegacy")(function* <E, R>(input: {
  readonly source: string
  readonly target: string
  readonly migrate: (copy: string) => Effect.Effect<void, E, R>
}) {
  const done = () => existsSync(input.target) || existsSync(marker(input.target))
  if (done() || !existsSync(input.source)) return
  const global = yield* Global.Service
  yield* Effect.acquireRelease(
    Effect.promise(() => Flock.acquire(input.target, { dir: path.join(global.state, "locks") })),
    (lease) => Effect.promise(() => lease.release()),
  )
  // Another process may have finished while this one waited.
  if (done()) return
  const copy = `${input.target}.import-${process.pid}`
  yield* Effect.promise(() => removeAbandoned(input.target))
  yield* Effect.gen(function* () {
    yield* snapshot(input.source, copy)
    const removed = yield* strip(copy)
    yield* input.migrate(copy)
    if (!(yield* publish(copy, input.target))) return
    yield* Effect.promise(() =>
      writeFile(
        marker(input.target),
        JSON.stringify({ source: input.source, importedAt: new Date().toISOString(), removed }, null, 2) + "\n",
        { mode: 0o600 },
      ),
    )
    yield* Effect.logInfo("imported OpenCode database", { source: input.source, target: input.target, removed })
  }).pipe(
    Effect.catchCause((cause) =>
      Cause.hasInterruptsOnly(cause)
        ? Effect.interrupt
        : Effect.fail(new ImportError({ source: input.source, target: input.target, cause: Cause.squash(cause) })),
    ),
    Effect.ensuring(Effect.promise(() => removeCopy(copy))),
  )
}, Effect.scoped)

// VACUUM INTO reads one consistent snapshot, including committed pages still in the WAL, while OpenCode keeps
// writing. A read-only connection cannot checkpoint or otherwise change the source.
const snapshot = Effect.fnUntraced(function* (source: string, copy: string) {
  yield* Effect.promise(async () => {
    await removeCopy(copy)
    await (await open(copy, "wx", 0o600)).close()
  })
  yield* Effect.gen(function* () {
    const sql = yield* SqlClient.SqlClient
    const tables = yield* sql.unsafe(
      "SELECT name FROM sqlite_master WHERE type = 'table' AND name IN ('session', 'session_v2')",
    )
    if (tables.length === 0) return yield* Effect.fail(new Error("it has no session table"))
    yield* sql.unsafe("VACUUM INTO ?", [copy])
  }).pipe(Effect.provide(sqliteLayer({ filename: source, readonly: true })))
})

const strip = Effect.fnUntraced(function* (copy: string) {
  return yield* Effect.gen(function* () {
    const sql = yield* SqlClient.SqlClient
    const tables = new Set(
      (yield* sql.unsafe<{ name: string }>("SELECT name FROM sqlite_master WHERE type = 'table'")).map((t) => t.name),
    )
    const columns = Effect.fnUntraced(function* (table: string) {
      if (!tables.has(table)) return new Set<string>()
      return new Set(
        (yield* sql.unsafe<{ name: string }>(`SELECT name FROM pragma_table_info('${table}')`)).map((c) => c.name),
      )
    })
    const removed: Record<string, number> = {}
    for (const table of clearedTables.filter((table) => tables.has(table))) {
      removed[table] = (yield* sql.unsafe<{ count: number }>(`SELECT COUNT(*) AS count FROM ${table}`))[0]?.count ?? 0
      yield* sql.unsafe(`DELETE FROM ${table}`)
    }
    if (tables.has("kv")) {
      const before = (yield* sql.unsafe<{ count: number }>("SELECT COUNT(*) AS count FROM kv"))[0]?.count ?? 0
      yield* sql.unsafe(`DELETE FROM kv WHERE NOT (${keptEntries})`)
      const after = (yield* sql.unsafe<{ count: number }>("SELECT COUNT(*) AS count FROM kv"))[0]?.count ?? 0
      removed.kv = before - after
    }
    const sessions = yield* columns("session_v2")
    const claims = [
      ...(sessions.has("time_suspended") ? ["time_suspended = NULL"] : []),
      ...(sessions.has("resume_attempts") ? ["resume_attempts = 0"] : []),
      ...(sessions.has("time_busy") ? ["time_busy = NULL"] : []),
    ]
    if (claims.length > 0) yield* sql.unsafe(`UPDATE session_v2 SET ${claims.join(", ")}`)
    // Saved grants stay behind; restrictions carry over.
    if (sessions.has("permission")) {
      const rows = yield* sql.unsafe<{ id: string; permission: string }>(
        "SELECT id, permission FROM session_v2 WHERE permission IS NOT NULL",
      )
      for (const row of rows) {
        const kept = Option.getOrElse(decodeRules(row.permission), () => []).filter((rule) => rule.effect !== "allow")
        yield* sql.unsafe("UPDATE session_v2 SET permission = ? WHERE id = ?", [
          kept.length === 0 ? null : JSON.stringify(kept),
          row.id,
        ])
      }
    }
    if ((yield* columns("session_inbox")).has("wake_on_restart"))
      yield* sql.unsafe("UPDATE session_inbox SET wake_on_restart = 0")
    if (tables.has("automation")) yield* sql.unsafe("UPDATE automation SET status = 'paused' WHERE status = 'active'")
    // Rebuild the file so deleted secrets do not linger in free pages.
    yield* sql.unsafe("VACUUM")
    return removed
  }).pipe(Effect.provide(sqliteLayer({ filename: copy, disableWAL: true })))
})

// A hard link fails instead of replacing an existing file, so a database another process created is kept.
function publish(copy: string, target: string) {
  return Effect.promise(async () => {
    try {
      await link(copy, target)
    } catch (error) {
      if (existsSync(target)) return false
      // Filesystems without hard links: the import lock already keeps other importers away.
      await rename(copy, target)
    }
    return true
  })
}

// SqlError only says that a statement failed; the innermost cause says why.
function reason(error: unknown): string {
  if (!(error instanceof Error)) return String(error)
  return error.cause ? reason(error.cause) : error.message
}

function removeCopy(copy: string) {
  return Promise.all(
    [copy, `${copy}-journal`, `${copy}-wal`, `${copy}-shm`].map((file) => rm(file, { force: true }).catch(() => {})),
  )
}

// An interrupted import can leave a copy that still holds OpenCode's secrets. Remove copies whose process is gone.
async function removeAbandoned(target: string) {
  const directory = path.dirname(target)
  const prefix = `${path.basename(target)}.import-`
  const names = await readdir(directory).catch(() => [])
  await Promise.all(
    names
      .filter((name) => name.startsWith(prefix) && !running(Number(name.slice(prefix.length).split("-")[0])))
      .map((name) => rm(path.join(directory, name), { force: true }).catch(() => {})),
  )
}

function running(pid: number) {
  try {
    process.kill(pid, 0)
    return true
  } catch (error) {
    return error instanceof Error && "code" in error && error.code === "EPERM"
  }
}
