const HEADER_SECRET =
  /((?:authorization|proxy-authorization|x-api-key|x-goog-api-key|api-key)\s*[:=]\s*["']?)(?:(?:bearer|basic)\s+)?([^\s"',;}{]{6,})/gi
const BEARER_TOKEN = /\b(bearer|basic)\s+([A-Za-z0-9._~+/=-]{8,})/gi
const QUERY_SECRET = /([?&#](?:api_?key|access_token|refresh_token|id_token|client_secret|secret|key)=)([^\s&#"']+)/gi
const TOKEN_PREFIX =
  /\b(?:sk-(?:proj|ant|svcacct|live|test|or-v1)-?[A-Za-z0-9_-]{8,}|sk-[A-Za-z0-9_-]{12,}|AIza[0-9A-Za-z_-]{16,}|gsk_[0-9A-Za-z_-]{12,}|xai-[0-9A-Za-z_-]{12,}|gh[pous]_[0-9A-Za-z_]{12,}|github_pat_[0-9A-Za-z_]{16,}|hf_[0-9A-Za-z]{12,})\b/g

/**
 * Redacts API keys, bearer/basic credentials, auth header values, and secret query
 * parameters before text enters logs, persisted session errors, or user-facing UI.
 */
export function redactSecrets(input: string): string {
  if (!input) return input
  return input
    .replace(HEADER_SECRET, (_match, prefix: string) => `${prefix}[REDACTED]`)
    .replace(BEARER_TOKEN, (_match, scheme: string) => `${scheme} [REDACTED]`)
    .replace(QUERY_SECRET, (_match, prefix: string) => `${prefix}[REDACTED]`)
    .replace(TOKEN_PREFIX, "[REDACTED]")
}
