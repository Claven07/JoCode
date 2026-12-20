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
} from "@jocode/plugin/effect"
import { Tool } from "@jocode/schema/tool"

const key: unique symbol = Symbol.for("jocode.plugin.v2.effect")
const legacyKey: unique symbol = Symbol.for("opencode.plugin.v2.effect")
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
  Tool: { Error: Tool.Error },
}
const runtime = globalThis as typeof globalThis & { [key]?: unknown; [legacyKey]?: unknown }
runtime[key] = sdk
runtime[legacyKey] = sdk
