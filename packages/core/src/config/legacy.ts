export * as ConfigLegacy from "./legacy.js"

import { isDeepStrictEqual } from "node:util"
import { Info } from "@jocode/schema/config"

/**
 * What an OpenCode config may contribute: preferences, and settings that only restrict. Credentials, endpoints, granted
 * permissions and everything that runs code stay behind until the user puts them in a JoCode config. The list is what
 * stays, so a setting added later stays behind until it is reviewed.
 */
export function restrict(info: Info) {
  return new Info({
    $schema: info.$schema,
    model: info.model,
    username: info.username,
    timezone: info.timezone,
    snapshots: info.snapshots,
    compaction: info.compaction,
    tool_output: info.tool_output,
    watcher: info.watcher,
    media: info.media,
    permissions: info.permissions?.filter((rule) => rule.effect !== "allow"),
    policies: info.policies?.filter((policy) => policy.effect === "deny"),
    share: info.share === "auto" ? undefined : info.share,
    update: info.update === "auto" ? undefined : info.update,
    automations: info.automations === false ? false : undefined,
  })
}

/** The settings `restrict` left out or narrowed, for the warning. */
export function removed(info: Info, kept: Info) {
  const after = new Map<string, unknown>(Object.entries(kept))
  return Object.entries(info).flatMap(([key, value]) => (isDeepStrictEqual(value, after.get(key)) ? [] : [key]))
}
