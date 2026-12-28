import { existsSync, realpathSync } from "node:fs"
import path from "node:path"
import { JOCODE_CHANNEL } from "./version"

/** JoCode's own database. OpenCode's is only ever read, to copy it once; see `importSource`. */
export function databasePath(data: string) {
  const configured = process.env.JOCODE_DB
  if (configured === ":memory:") return configured
  return path.resolve(data, configured ?? filename())
}

/** The OpenCode database to copy when JoCode has none yet. An explicit JOCODE_DB is never filled from OpenCode's. */
export function importSource(legacyData: string) {
  if (process.env.JOCODE_DB !== undefined) return undefined
  return openCodeDatabase(legacyData)
}

/** Refuses a database that is OpenCode's, which JoCode would migrate in place. */
export function assertOwnDatabase(database: string, legacyData: string) {
  if (database === ":memory:") return
  const source = openCodeDatabase(legacyData)
  const relative = path.relative(real(legacyData), real(database))
  const inside = !relative.startsWith("..") && !path.isAbsolute(relative)
  if (!inside && (source === undefined || path.relative(real(source), real(database)) !== "")) return
  throw new Error(
    `${database} belongs to OpenCode, and JoCode never changes OpenCode's database. Set JOCODE_DB to another path, or unset it to work on a copy.`,
  )
}

// OPENCODE_DB says where OpenCode keeps its database.
function openCodeDatabase(legacyData: string) {
  const configured = process.env.OPENCODE_DB
  if (configured === ":memory:") return undefined
  return path.resolve(legacyData, configured ?? filename().replace(/^jocode/, "opencode"))
}

function filename() {
  const disabledChannelDatabase = process.env.JOCODE_DISABLE_CHANNEL_DB ?? process.env.OPENCODE_DISABLE_CHANNEL_DB
  return ["latest", "dev", "beta", "next", "prod"].includes(JOCODE_CHANNEL) ||
    disabledChannelDatabase === "1" ||
    disabledChannelDatabase === "true"
    ? "jocode.db"
    : `jocode-${JOCODE_CHANNEL.replace(/[^a-zA-Z0-9._-]/g, "-")}.db`
}

// Resolves links, so a JoCode path that is a link to OpenCode's database is recognized. A file that does not exist
// yet resolves through its directory.
function real(file: string): string {
  if (existsSync(file)) return realpathSync.native(file)
  const parent = path.dirname(file)
  return parent === file ? file : path.join(real(parent), path.basename(file))
}
