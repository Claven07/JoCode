import { existsSync } from "node:fs"
import path from "node:path"
import { JOCODE_CHANNEL } from "./version"

export function databasePath(data: string, legacyData?: string) {
  const configured = process.env.JOCODE_DB ?? process.env.OPENCODE_DB
  if (configured === ":memory:") return configured

  const disabledChannelDatabase = process.env.JOCODE_DISABLE_CHANNEL_DB ?? process.env.OPENCODE_DISABLE_CHANNEL_DB
  const filename = configured ??
    (["latest", "dev", "beta", "next", "prod"].includes(JOCODE_CHANNEL) ||
    disabledChannelDatabase === "1" ||
    disabledChannelDatabase === "true"
      ? "jocode.db"
      : `jocode-${JOCODE_CHANNEL.replace(/[^a-zA-Z0-9._-]/g, "-")}.db`)
  if (configured) return path.resolve(data, filename)

  const primary = path.resolve(data, filename)
  const legacyFilename = filename === "jocode.db" ? "opencode.db" : filename.replace(/^jocode-/, "opencode-")
  const legacy = legacyData ? path.resolve(legacyData, legacyFilename) : undefined
  return !existsSync(primary) && legacy && existsSync(legacy) ? legacy : primary
}
