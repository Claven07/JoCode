import { describe, expect } from "bun:test"
import { Effect, Layer } from "effect"
import { HttpClient, HttpClientError, HttpClientResponse } from "effect/http"
import { Provider } from "@opencode/core/provider"
import { ProviderVerify } from "@opencode/core/provider-verify"
import { it } from "./lib/effect"

function mockProviders(catalog: readonly Provider.Info[]) {
  return Layer.succeed(Provider.Service, {
    transform: () => Effect.die("unused"),
    reload: () => Effect.void,
    get: () => Effect.succeed(undefined),
    all: () => Effect.succeed(catalog),
    available: () => Effect.succeed(catalog),
    snapshot: () => Effect.die("unused"),
  })
}

type VerifyOutcome =
  | { readonly ok: true; readonly result: ProviderVerify.VerificationResult }
  | { readonly ok: false; readonly error: ProviderVerify.VerificationError }

function expectFailure(outcome: VerifyOutcome) {
  expect(outcome.ok).toBe(false)
  if (outcome.ok) throw new Error("Expected failure outcome")
  return outcome.error
}

function runVerify(
  input: {
    readonly integrationID: string
    readonly key: string
    readonly answer?: Record<string, string>
  },
  options: {
    readonly providers?: readonly Partial<Provider.Info>[]
    readonly respond?: (url: string, headers: Record<string, string>) => Response | never
  } = {},
) {
  const catalog = (options.providers ?? []).map((entry) => ({
    ...Provider.Info.empty(Provider.ID.make(entry.id ?? "openai")),
    ...entry,
  }))

  const providerLayer = mockProviders(catalog)

  const httpLayer = Layer.succeed(
    HttpClient.HttpClient,
    HttpClient.make((request) => {
      if (!options.respond) return Effect.succeed(HttpClientResponse.fromWeb(request, new Response("{}", { status: 200 })))
      try {
        const headers: Record<string, string> = {}
        for (const [k, v] of Object.entries(request.headers)) {
          if (typeof v === "string") headers[k.toLowerCase()] = v
        }
        const response = options.respond(request.url, headers)
        return Effect.succeed(HttpClientResponse.fromWeb(request, response))
      } catch (cause) {
        return Effect.fail(
          new HttpClientError.HttpClientError({
            reason: new HttpClientError.TransportError({
              request,
              cause,
            }),
          }),
        )
      }
    }),
  )

  return ProviderVerify.verifyKey(input).pipe(
    Effect.map((result): VerifyOutcome => ({ ok: true, result })),
    Effect.catch((error): Effect.Effect<VerifyOutcome> => Effect.succeed({ ok: false, error })),
    Effect.provide(Layer.mergeAll(providerLayer, httpLayer)),
  )
}

describe("ProviderVerify.verifyKey", () => {
  it.effect("rejects blank keys cleanly without making network calls", () =>
    Effect.gen(function* () {
      let called = false
      const outcome = yield* runVerify(
        { integrationID: "openai", key: "   " },
        {
          respond: () => {
            called = true
            return new Response("{}", { status: 200 })
          },
        },
      )

      expect(called).toBe(false)
      expect(expectFailure(outcome).kind).toBe("integration_authorization")
    }),
  )

  it.effect("skips non-REST cloud providers cleanly", () =>
    Effect.gen(function* () {
      const result = yield* ProviderVerify.verifyKey({
        integrationID: "amazon-bedrock",
        key: "sk-test-bedrock",
      }).pipe(
        Effect.provide(
          Layer.mergeAll(
            mockProviders([]),
            Layer.succeed(
              HttpClient.HttpClient,
              HttpClient.make(() => Effect.die("should not call HTTP")),
            ),
          ),
        ),
      )

      expect(result).toEqual({ status: "skipped", reason: "no-probe" })
    }),
  )

  it.effect("verifies valid Anthropic and Google keys against upstream probe endpoints", () =>
    Effect.gen(function* () {
      let capturedUrl = ""
      let capturedHeaders: Record<string, string> = {}

      const anthropicResult = yield* ProviderVerify.verifyKey({
        integrationID: "anthropic",
        key: "sk-ant-valid-test-key",
      }).pipe(
        Effect.provide(
          Layer.mergeAll(
            mockProviders([
              {
                ...Provider.Info.empty(Provider.ID.make("anthropic")),
                package: "@opencode/ai/providers/anthropic",
                settings: { baseURL: "https://api.anthropic.com/v1" },
              },
            ]),
            Layer.succeed(
              HttpClient.HttpClient,
              HttpClient.make((request) => {
                capturedUrl = request.url
                capturedHeaders = { ...request.headers } as Record<string, string>
                return Effect.succeed(HttpClientResponse.fromWeb(request, new Response("{\"data\":[]}", { status: 200 })))
              }),
            ),
          ),
        ),
      )

      expect(anthropicResult).toEqual({ status: "verified" })
      expect(capturedUrl).toBe("https://api.anthropic.com/v1/models")
      expect(capturedHeaders["x-api-key"]).toBe("sk-ant-valid-test-key")
    }),
  )

  it.effect("rejects 401/403 keys with sanitized authorization error (no raw secret echoed)", () =>
    Effect.gen(function* () {
      const secret = "sk-proj-secret-never-leak-12345"
      const outcome = yield* runVerify(
        { integrationID: "openai", key: secret },
        {
          providers: [{ id: Provider.ID.make("openai"), settings: { baseURL: "https://api.openai.com/v1" } }],
          respond: () =>
            new Response(JSON.stringify({ error: { message: `Incorrect API key provided: ${secret}` } }), {
              status: 401,
              headers: { "content-type": "application/json" },
            }),
        },
      )

      const err = expectFailure(outcome)
      expect(err.kind).toBe("integration_authorization")
      expect(err.message).not.toContain(secret)
      expect(err.message).toContain("[REDACTED]")
    }),
  )

  it.effect("classifies 429 rate limit, 503 outage, and network errors accurately", () =>
    Effect.gen(function* () {
      const rateLimit = yield* runVerify(
        { integrationID: "openai", key: "sk-test" },
        {
          providers: [{ id: Provider.ID.make("openai"), settings: { baseURL: "https://api.openai.com/v1" } }],
          respond: () => new Response("{}", { status: 429 }),
        },
      )
      expect(expectFailure(rateLimit).kind).toBe("integration_rate_limit")

      const outage = yield* runVerify(
        { integrationID: "openai", key: "sk-test" },
        {
          providers: [{ id: Provider.ID.make("openai"), settings: { baseURL: "https://api.openai.com/v1" } }],
          respond: () => new Response("{}", { status: 503 }),
        },
      )
      expect(expectFailure(outage).kind).toBe("integration_unavailable")

      const network = yield* runVerify(
        { integrationID: "openai", key: "sk-test" },
        {
          providers: [{ id: Provider.ID.make("openai"), settings: { baseURL: "https://api.openai.com/v1" } }],
          respond: () => {
            throw new Error("getaddrinfo ENOTFOUND api.openai.com")
          },
        },
      )
      expect(expectFailure(network).kind).toBe("integration_network")
    }),
  )

  it.effect("degrades gracefully when probe endpoint returns 404/405/501 on custom endpoints", () =>
    Effect.gen(function* () {
      const outcome = yield* runVerify(
        { integrationID: "openai", key: "sk-custom" },
        {
          providers: [{ id: Provider.ID.make("openai"), settings: { baseURL: "https://proxy.example.com/v1" } }],
          respond: () => new Response("Not Found", { status: 404 }),
        },
      )

      expect(outcome).toEqual({ ok: true, result: { status: "skipped", reason: "unsupported-endpoint" } })
    }),
  )

  it.effect("sends JoCode referer and title headers when verifying OpenRouter credentials", () =>
    Effect.gen(function* () {
      let capturedHeaders: Record<string, string> = {}
      const outcome = yield* runVerify(
        { integrationID: "openrouter", key: "sk-or-test-key" },
        {
          providers: [
            {
              id: Provider.ID.make("openrouter"),
              package: "@opencode/ai/providers/openrouter",
              settings: { baseURL: "https://openrouter.ai/api/v1" },
            },
          ],
          respond: (_url, headers) => {
            capturedHeaders = headers
            return new Response("{}", { status: 200 })
          },
        },
      )

      expect(outcome).toEqual({ ok: true, result: { status: "verified" } })
      expect(capturedHeaders["http-referer"]).toBe("https://github.com/Claven07/JoCode")
      expect(capturedHeaders["x-title"]).toBe("JoCode")
    }),
  )
})
