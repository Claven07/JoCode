import { expect, test } from "bun:test"
import { ServerAuth } from "@jocode/server/auth"
import { Option, Redacted } from "effect"
import { createHmac } from "node:crypto"

test("uses the JoCode username and accepts the legacy username", () => {
  const config = { password: Option.some("secret"), username: "jocode" }
  expect(ServerAuth.authorized({ username: "jocode", password: Redacted.make("secret") }, config)).toBe(true)
  expect(ServerAuth.authorized({ username: "opencode", password: Redacted.make("secret") }, config)).toBe(true)
  expect(ServerAuth.authorized({ username: "custom", password: Redacted.make("secret") }, config)).toBe(false)
})

test("issues JoCode session tokens and accepts legacy signed sessions", () => {
  const config = { password: Option.some("secret"), username: "jocode" }
  const now = Date.now()
  const token = ServerAuth.issueSession(config, now)
  if (!token) throw new Error("Expected a session token")
  expect(ServerAuth.verifySession(token, config, now)).toBe(true)
  expect(ServerAuth.authorized({ username: "jocode", password: Redacted.make(token) }, config)).toBe(true)
  expect(ServerAuth.authorized({ username: "opencode", password: Redacted.make(token) }, config)).toBe(true)

  const expires = String(Math.floor(now / 1000) + ServerAuth.SESSION_TTL_SECONDS)
  const legacyKey = createHmac("sha256", "secret").update("opencode-session-v1").digest()
  const legacySignature = createHmac("sha256", legacyKey).update(expires).digest("base64url")
  expect(ServerAuth.verifySession(`${expires}.${legacySignature}`, config, now)).toBe(true)

  expect(ServerAuth.verifySession(token, config, now + ServerAuth.SESSION_TTL_SECONDS * 1000)).toBe(false)
  expect(ServerAuth.verifySession(`${token}x`, config, now)).toBe(false)
  const parts = token.split(".")
  expect(ServerAuth.verifySession(`${Number(parts[0]) + 1}.${parts[1]}`, config, now)).toBe(false)
  expect(ServerAuth.verifySession(token, { ...config, password: Option.some("rotated") }, now)).toBe(false)
  expect(ServerAuth.issueSession({ ...config, password: Option.none() })).toBeUndefined()
})

test("uses JoCode session cookies and exposes the old cookie name for migration reads", () => {
  expect(ServerAuth.sessionCookieName("localhost:4096")).toBe("jocode_session_4096")
  expect(ServerAuth.legacySessionCookieName("localhost:4096")).toBe("opencode_session_4096")
})
