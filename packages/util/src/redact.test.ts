import { describe, expect, test } from "bun:test"
import { redactSecrets } from "./redact.js"

describe("redactSecrets", () => {
  test("redacts common API key prefixes", () => {
    const samples = [
      "Invalid key sk-proj-abc123def456ghi789",
      "Auth failed for sk-ant-api03-verysecretvalue1234",
      "Rejected sk-or-v1-0123456789abcdef",
      "Error using AIzaSyD_exampleSecretToken1234567",
      "Bad token gsk_secretGroqKey1234567",
      "Bad token xai-secretXaiKey1234567",
      "Bad token ghp_secretGitHubToken1234567",
      "Bad token github_pat_11ABCDEF0123456789",
      "Bad token hf_secretHuggingFaceKey123456",
    ]

    for (const sample of samples) {
      const result = redactSecrets(sample)
      expect(result).toContain("[REDACTED]")
      expect(result).not.toMatch(/sk-|AIza|gsk_|xai-|ghp_|github_pat_|hf_/)
    }
  })

  test("redacts auth headers and query string secrets", () => {
    const raw =
      "Request failed: Authorization: Bearer topsecret123 x-api-key: keyval999 https://generativelanguage.googleapis.com/v1/models?key=AIzaSySecretQuery12345&foo=bar"
    const clean = redactSecrets(raw)

    expect(clean).not.toContain("topsecret123")
    expect(clean).not.toContain("keyval999")
    expect(clean).not.toContain("AIzaSySecretQuery12345")
    expect(clean).toContain("foo=bar")
  })

  test("preserves normal error text without secrets", () => {
    const message = "Provider returned HTTP 503 Service Unavailable"
    expect(redactSecrets(message)).toBe(message)
  })
})
