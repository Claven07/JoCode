import { expect, test } from "bun:test"
import { Effect } from "effect"
import { durable, durablePhases, idempotent, isIdempotent } from "../src/tool.js"

test("tool markers keep compatibility with existing OpenCode plugins", () => {
  const legacyIdempotent = Object.assign(() => Effect.void, { [Symbol.for("@opencode/Tool/idempotent")]: true })
  const legacyPhases = { start: "legacy" }
  const legacyDurable = Object.assign(() => Effect.void, { [Symbol.for("@opencode/Tool/durable")]: legacyPhases })
  const currentIdempotent = idempotent(() => Effect.succeed({}))
  const currentDurable = durable({ start: () => Effect.succeed({}), wait: () => Effect.succeed({}), cancel: () => Effect.void })

  expect(isIdempotent(legacyIdempotent)).toBe(true)
  expect(durablePhases(legacyDurable)).toBeDefined()
  expect(Symbol.for("@opencode/Tool/idempotent") in currentIdempotent).toBe(true)
  expect(Symbol.for("@opencode/Tool/durable") in currentDurable).toBe(true)
})
