export * as ProviderVerify from "./provider-verify.js"

import { redactSecrets } from "@opencode/util/redact"
import { Effect, Option, Schema } from "effect"
import { HttpClient, HttpClientRequest } from "effect/http"
import { App } from "./app.js"
import { Config } from "./config.js"
import type { Form } from "./form.js"
import { Provider } from "./provider.js"
import { foldSettings } from "./plugin/provider/configured.js"

export class VerificationError extends Schema.TaggedError<VerificationError>()("ProviderVerify.VerificationError", {
  kind: Schema.Literals([
    "integration_authorization",
    "integration_rate_limit",
    "integration_unavailable",
    "integration_network",
  ]),
  message: Schema.String,
}) {}

export type VerificationResult =
  | { readonly status: "verified" }
  | { readonly status: "skipped"; readonly reason: "no-probe" | "unsupported-endpoint" }

type ProbeSpec = {
  readonly url: string
  readonly headers: Record<string, string>
}

const DEFAULT_ANTHROPIC_VERSION = "2023-06-01"
const OPENROUTER_REFERER = { "HTTP-Referer": "https://github.com/Claven07/JoCode", "X-Title": "JoCode" }
const NON_PROBE_INTEGRATIONS = new Set(["amazon-bedrock", "google-vertex", "azure"])

/**
 * Validates an API-key credential against the provider's configured or catalogued upstream endpoint
 * using the existing `Provider`, `Config`, and `HttpClient` infrastructure. Never logs secrets.
 */
export const verifyKey = Effect.fn("ProviderVerify.verifyKey")(function* (input: {
  readonly integrationID: string
  readonly key: string
  readonly answer?: Form.Answer
}) {
  const apiKey = input.key.trim()
  if (!apiKey) {
    return yield* new VerificationError({
      kind: "integration_authorization",
      message: "API key is required.",
    })
  }

  if (NON_PROBE_INTEGRATIONS.has(input.integrationID)) {
    return { status: "skipped", reason: "no-probe" } satisfies VerificationResult
  }

  const providers = yield* Provider.Service
  const config = yield* Effect.serviceOption(Config.Service)
  const app = yield* Effect.serviceOption(App.Service)
  const entries = Option.isSome(config) ? yield* config.value.entries() : []
  const all = yield* providers.all()

  const candidate = all.find(
    (provider) => provider.id === input.integrationID || provider.integrationID === input.integrationID,
  )
  const settings = candidate ? foldSettings(entries, candidate.id, candidate.settings) : foldSettings(entries, input.integrationID, undefined)
  const answerBaseURL = readAnswerString(input.answer, ["baseURL", "endpoint", "url"])
  const rawBaseURL =
    answerBaseURL ?? (typeof settings?.baseURL === "string" ? settings.baseURL : undefined)
  if (!rawBaseURL || !/^https?:\/\//i.test(rawBaseURL) || /[{}]/.test(rawBaseURL)) {
    return { status: "skipped", reason: "no-probe" } satisfies VerificationResult
  }

  const probe = buildProbeSpec({
    integrationID: input.integrationID,
    packageName: candidate?.package,
    baseURL: rawBaseURL.replace(/\/+$/, ""),
    apiKey,
    headers: stringRecord(settings?.headers),
    userAgent: Option.isSome(app) ? App.useragent(app.value) : "JoCode",
  })

  const http = yield* HttpClient.HttpClient
  const req = HttpClientRequest.get(probe.url).pipe(
    HttpClientRequest.acceptJson,
    HttpClientRequest.setHeaders(probe.headers),
  )

  const response = yield* http.execute(req).pipe(
    Effect.timeout("8 seconds"),
    Effect.mapError((cause: unknown) => {
      const host = URL.parse(probe.url)?.hostname ?? "the provider"
      const message =
        cause instanceof Error
          ? redactSecrets(cause.message)
          : typeof cause === "object" && cause !== null && "_tag" in cause && cause._tag === "TimeoutException"
            ? "Verification request timed out"
            : ""
      return new VerificationError({
        kind: "integration_network",
        message: message
          ? `Could not reach ${host} to verify credentials (${message}). Check your network or Base URL.`
          : `Could not reach ${host} to verify credentials. Check your network or Base URL.`,
      })
    }),
  )

  if (response.status >= 200 && response.status < 300) {
    return { status: "verified" } satisfies VerificationResult
  }

  if (response.status === 401 || response.status === 403) {
    const detail = yield* readErrorDetail(response)
    return yield* new VerificationError({
      kind: "integration_authorization",
      message: detail
        ? `Provider rejected your API credentials (HTTP ${response.status}): ${detail}`
        : `Provider rejected your API credentials (HTTP ${response.status}). Check your API key and permissions.`,
    })
  }

  if (response.status === 429) {
    const detail = yield* readErrorDetail(response)
    return yield* new VerificationError({
      kind: "integration_rate_limit",
      message: detail
        ? `Upstream provider rate limit or quota reached while verifying credentials (HTTP 429): ${detail}`
        : "Upstream provider rate limit or quota reached while verifying credentials (HTTP 429). Check your provider quota or retry shortly.",
    })
  }

  // Some custom proxies / inference-only endpoints don't implement model listing; do not block valid setups.
  if (response.status === 404 || response.status === 405 || response.status === 501) {
    return { status: "skipped", reason: "unsupported-endpoint" } satisfies VerificationResult
  }

  if (response.status >= 500) {
    return yield* new VerificationError({
      kind: "integration_unavailable",
      message: `Upstream provider returned HTTP ${response.status} while checking credentials. Retry shortly or save without verifying.`,
    })
  }

  const detail = yield* readErrorDetail(response)
  return yield* new VerificationError({
    kind: "integration_unavailable",
    message: detail
      ? `Provider verification failed (HTTP ${response.status}): ${detail}`
      : `Provider verification failed (HTTP ${response.status}).`,
  })
})

function buildProbeSpec(input: {
  readonly integrationID: string
  readonly packageName?: string
  readonly baseURL: string
  readonly apiKey: string
  readonly headers?: Record<string, string>
  readonly userAgent: string
}): ProbeSpec {
  const baseHeaders: Record<string, string> = {
    ...(input.headers ?? {}),
    "User-Agent": input.userAgent,
  }
  const pkg = input.packageName ?? ""
  if (input.integrationID === "anthropic" || pkg.includes("/anthropic")) {
    return {
      url: input.baseURL.endsWith("/models") ? input.baseURL : `${input.baseURL}/models`,
      headers: {
        ...baseHeaders,
        "x-api-key": input.apiKey,
        "anthropic-version": baseHeaders["anthropic-version"] ?? DEFAULT_ANTHROPIC_VERSION,
      },
    }
  }
  if (input.integrationID === "google" || pkg === "@opencode/ai/providers/google") {
    return {
      url: input.baseURL.endsWith("/models") ? input.baseURL : `${input.baseURL}/models`,
      headers: {
        ...baseHeaders,
        "x-goog-api-key": input.apiKey,
      },
    }
  }
  if (input.integrationID === "openrouter" || pkg.includes("/openrouter")) {
    return {
      url: `${input.baseURL}/models/user?output_modalities=all`,
      headers: {
        ...baseHeaders,
        ...OPENROUTER_REFERER,
        Authorization: `Bearer ${input.apiKey}`,
      },
    }
  }
  if (input.integrationID === "ollama") {
    return {
      url: `${input.baseURL.replace(/\/v1$/, "")}/api/tags`,
      headers: {
        ...baseHeaders,
        Authorization: `Bearer ${input.apiKey}`,
      },
    }
  }
  if (input.integrationID === "lmstudio") {
    return {
      url: `${input.baseURL.replace(/\/v1$/, "")}/api/v1/models`,
      headers: {
        ...baseHeaders,
        Authorization: `Bearer ${input.apiKey}`,
      },
    }
  }
  return {
    url: input.baseURL.endsWith("/models") ? input.baseURL : `${input.baseURL}/models`,
    headers: {
      ...baseHeaders,
      Authorization: `Bearer ${input.apiKey}`,
    },
  }
}

function stringRecord(value: unknown): Record<string, string> | undefined {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return undefined
  const out: Record<string, string> = {}
  for (const [key, entry] of Object.entries(value)) {
    if (typeof entry === "string") out[key] = entry
  }
  return Object.keys(out).length > 0 ? out : undefined
}

function readAnswerString(answer: Form.Answer | undefined, keys: readonly string[]) {
  if (!answer) return undefined
  for (const key of keys) {
    const value = answer[key]
    if (typeof value === "string" && value.trim()) return value.trim()
  }
  return undefined
}

const ErrorEnvelope = Schema.decodeUnknownOption(
  Schema.Struct({
    error: Schema.optionalKey(Schema.Struct({ message: Schema.optionalKey(Schema.String) })),
    message: Schema.optionalKey(Schema.String),
  }),
)

function readErrorDetail(response: { readonly json: Effect.Effect<unknown, unknown> }) {
  return response.json.pipe(
    Effect.map((body) => {
      const parsed = Option.getOrUndefined(ErrorEnvelope(body))
      const raw = parsed?.error?.message ?? parsed?.message
      return raw ? redactSecrets(raw.trim()).slice(0, 220) : undefined
    }),
    Effect.catch(() => Effect.succeed(undefined)),
  )
}
