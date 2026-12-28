import { expect, test } from "bun:test"
import { ConfigProvider, Effect, Redacted } from "effect"
import { Env } from "../src/env"

test("the server password never comes from OpenCode's variables", async () => {
  const read = (env: Record<string, string>) =>
    Effect.runPromise(
      Effect.gen(function* () {
        const password = yield* Env.password
        return password && Redacted.value(password)
      }).pipe(Effect.provideService(ConfigProvider.ConfigProvider, ConfigProvider.fromEnv({ env }))),
    )

  expect(await read({ OPENCODE_PASSWORD: "upstream", OPENCODE_SERVER_PASSWORD: "upstream" })).toBeUndefined()
  expect(await read({ OPENCODE_PASSWORD: "upstream", JOCODE_SERVER_PASSWORD: "own" })).toBe("own")
  expect(await read({ JOCODE_PASSWORD: "primary", JOCODE_SERVER_PASSWORD: "own" })).toBe("primary")
})

test("session environment omits server credentials", () => {
  const previousPassword = process.env.OPENCODE_PASSWORD
  const previousLegacyPassword = process.env.OPENCODE_SERVER_PASSWORD
  const previousValue = process.env.OPENCODE_SESSION_ENV_TEST
  process.env.OPENCODE_PASSWORD = "password"
  process.env.OPENCODE_SERVER_PASSWORD = "legacy"
  process.env.OPENCODE_SESSION_ENV_TEST = "included"

  const environment = Env.session()

  if (previousPassword === undefined) delete process.env.OPENCODE_PASSWORD
  else process.env.OPENCODE_PASSWORD = previousPassword
  if (previousLegacyPassword === undefined) delete process.env.OPENCODE_SERVER_PASSWORD
  else process.env.OPENCODE_SERVER_PASSWORD = previousLegacyPassword
  if (previousValue === undefined) delete process.env.OPENCODE_SESSION_ENV_TEST
  else process.env.OPENCODE_SESSION_ENV_TEST = previousValue

  expect(environment.OPENCODE_PASSWORD).toBeUndefined()
  expect(environment.OPENCODE_SERVER_PASSWORD).toBeUndefined()
  expect(environment.OPENCODE_SESSION_ENV_TEST).toBe("included")
})
