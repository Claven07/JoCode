import { Config } from "effect"

// Every environment variable the CLI reads, in one place. Consumers yield
// these instead of touching process.env so the full surface stays visible,
// typed, and redacted where secret.

// The JoCode server password: sent by clients connecting to an explicit
// --server, and adopted by a manually run or standalone server. OpenCode's
// password variables are not read, so its password never reaches a JoCode
// server or one JoCode connects to.
export const password = Config.Redacted("JOCODE_PASSWORD").pipe(
  Config.orElse(() => Config.Redacted("JOCODE_SERVER_PASSWORD")),
  Config.withDefault(undefined),
)

export function session() {
  return Object.fromEntries(
    Object.entries(process.env).filter(
      (entry): entry is [string, string] =>
        entry[1] !== undefined &&
        !["JOCODE_PASSWORD", "JOCODE_SERVER_PASSWORD", "OPENCODE_PASSWORD", "OPENCODE_SERVER_PASSWORD"].includes(
          entry[0],
        ),
    ),
  )
}

export * as Env from "./env"
