import { describe, expect, test } from "bun:test"
import { classifyProviderError, formatProviderSessionError } from "./provider-error.js"

describe("provider-error", () => {
  test("classifies auth, quota, rate limit, network, outage, and model errors accurately", () => {
    expect(classifyProviderError({ status: 401, message: "Unauthorized" })).toBe("auth")
    expect(classifyProviderError({ status: 403, message: "Invalid x-api-key" })).toBe("auth")
    expect(classifyProviderError({ status: 429, message: "You exceeded your current quota" })).toBe("quota")
    expect(classifyProviderError({ status: 429, message: "Rate limit exceeded" })).toBe("rate_limit")
    expect(classifyProviderError({ message: "getaddrinfo ENOTFOUND api.openai.com" })).toBe("network")
    expect(classifyProviderError({ status: 503, message: "Service unavailable" })).toBe("outage")
    expect(classifyProviderError({ message: "The model `gpt-4z` does not exist or you do not have access" })).toBe(
      "model_unavailable",
    )
  })

  test("formats provider-neutral actionable guidance without attributing upstream failures to JoCode", () => {
    const authText = formatProviderSessionError(
      { type: "provider.auth", status: 401 },
      "Incorrect API key provided: sk-proj-supersecret987654321",
    )
    expect(authText).not.toContain("sk-proj-supersecret987654321")
    expect(authText).toContain("[REDACTED]")
    expect(authText.toLowerCase()).toContain("api key")

    const quotaText = formatProviderSessionError(
      { type: "provider.quota", status: 429 },
      "You exceeded your current quota, please check your plan and billing details.",
    )
    expect(quotaText.toLowerCase()).toContain("provider")
    expect(quotaText.toLowerCase()).not.toContain("jocode quota")

    const modelText = formatProviderSessionError(
      { type: "provider.no-route", message: "model unavailable" },
      "No route for requested model",
    )
    expect(modelText.toLowerCase()).toContain("available model")
  })

  test("preserves dedicated starter and ChatGPT limit error messages verbatim aside from redaction", () => {
    const raw = "Free tier limit reached"
    expect(formatProviderSessionError({ type: "provider.free-limit" }, raw)).toBe(raw)
    expect(formatProviderSessionError({ type: "provider.chatgpt-limit" }, "ChatGPT limit")).toBe("ChatGPT limit")
  })
})
