import { redactSecrets } from "./redact.js"

export type ProviderErrorCategory =
  | "auth"
  | "rate_limit"
  | "quota"
  | "network"
  | "outage"
  | "model_unavailable"
  | "discovery"
  | "unknown"

export type ProviderSessionErrorInput = {
  readonly type?: string
  readonly message?: string
  readonly status?: number
}

const AUTH_PATTERNS = /invalid[_ -]?api[_ -]?key|unauthorized|authentication|incorrect api key|invalid x-api-key|forbidden|\b401\b|\b403\b/i
const QUOTA_PATTERNS = /insufficient[_ -]?quota|quota exceeded|billing|exceeded your current quota|credit balance|credits exhausted/i
const RATE_LIMIT_PATTERNS = /rate[_ -]?limit|too many requests|\b429\b/i
const NETWORK_PATTERNS = /enotfound|econnrefused|etimedout|econnreset|network|fetch failed|unable to connect|can't reach|timed out/i
const OUTAGE_PATTERNS = /service unavailable|bad gateway|gateway timeout|overloaded|internal server error|\b50[0234]\b/i
const MODEL_PATTERNS = /no model|model not found|model unavailable|unsupported model|does not exist or you do not have access/i

/**
 * Classifies an upstream provider or connection error without exposing secrets or blaming JoCode
 * when an external AI provider refuses, throttles, or fails a request.
 */
export function classifyProviderError(input: ProviderSessionErrorInput & { readonly kind?: string }): ProviderErrorCategory {
  if (input.kind === "integration_authorization" || input.type === "provider.auth" || input.status === 401 || input.status === 403)
    return "auth"
  if (input.kind === "integration_rate_limit" || input.type === "provider.rate-limit") return "rate_limit"
  if (input.type === "provider.quota") return "quota"
  if (input.kind === "integration_network" || input.type === "provider.transport" || input.type === "provider.timeout")
    return "network"
  if (input.kind === "integration_unavailable" || input.type === "provider.internal") return "outage"
  if (input.type === "provider.no-route" || input.type === "provider.unsupported-operation") return "model_unavailable"

  const text = input.message ?? ""
  if (AUTH_PATTERNS.test(text)) return "auth"
  if (QUOTA_PATTERNS.test(text)) return "quota"
  if (input.status === 429 || RATE_LIMIT_PATTERNS.test(text)) return "rate_limit"
  if (MODEL_PATTERNS.test(text)) return "model_unavailable"
  if (NETWORK_PATTERNS.test(text)) return "network"
  if ((input.status !== undefined && input.status >= 500) || OUTAGE_PATTERNS.test(text)) return "outage"
  return "unknown"
}

export function providerErrorRecoveryHint(
  input: ProviderSessionErrorInput & { readonly kind?: string },
): string | undefined {
  if (
    input.type === "provider.free-limit" ||
    input.type === "provider.go-limit" ||
    input.type === "provider.budget-limit" ||
    input.type === "provider.model-budget-limit" ||
    input.type === "provider.chatgpt-limit" ||
    input.type === "provider.chatgpt-workspace-limit"
  ) {
    return undefined
  }

  const category = classifyProviderError(input)
  if (category === "auth") return "Update or reconnect your API key in Settings or /connect."
  if (category === "quota") {
    return "Check your billing or usage limits with the provider, switch models, or connect another provider."
  }
  if (category === "rate_limit") return "Wait briefly and retry, or switch to another model."
  if (category === "network") return "Check your internet connection and provider base URL."
  if (category === "outage") return "Try again shortly or switch to another provider."
  if (category === "model_unavailable") return "Choose an available model in the model selector or connect a provider."
  return undefined
}

/**
 * Adds actionable, provider-neutral recovery guidance to upstream provider session errors while
 * preserving explicit starter/workspace limit notices handled by dedicated UI banners.
 */
export function formatProviderSessionError(error: ProviderSessionErrorInput, rawText: string): string {
  const safe = redactSecrets(rawText).trim()
  if (!error.type) return safe

  const hint = providerErrorRecoveryHint({ ...error, message: safe || error.message })
  if (!hint) return safe

  const category = classifyProviderError({ ...error, message: safe || error.message })
  const fallback =
    category === "auth"
      ? "The provider rejected your credentials."
      : category === "quota"
        ? "Upstream provider quota exhausted."
        : category === "rate_limit"
          ? "Upstream provider rate limit reached."
          : category === "network"
            ? "Could not reach the provider endpoint."
            : category === "outage"
              ? "The upstream provider returned a temporary server error."
              : "The selected model is unavailable or unsupported."

  return appendGuidance(safe || fallback, hint)
}

function appendGuidance(message: string, hint: string): string {
  const normalized = message.toLowerCase()
  const keyPhrase = hint.slice(0, 24).toLowerCase()
  if (normalized.includes(keyPhrase)) return message
  const sep = /[.!?]$/.test(message) ? " " : ". "
  return `${message}${sep}${hint}`
}
