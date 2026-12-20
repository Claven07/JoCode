import {
  Agent,
  Command,
  Connection,
  Credential,
  Integration,
  Model,
  Plugin,
  Provider,
  Reference,
  Skill,
} from "@jocode/plugin"

const key: unique symbol = Symbol.for("jocode.plugin.v2.promise")
const legacyKey: unique symbol = Symbol.for("opencode.plugin.v2.promise")
const sdk = {
  Agent,
  Command,
  Connection,
  Credential,
  Integration,
  Model,
  Plugin,
  Provider,
  Reference,
  Skill,
}
const runtime = globalThis as typeof globalThis & { [key]?: unknown; [legacyKey]?: unknown }
runtime[key] = sdk
runtime[legacyKey] = sdk
