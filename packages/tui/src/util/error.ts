import { isRecord } from "./record"
import { classifyProviderError, formatProviderSessionError } from "@jocode/util/provider-error"
import { redactSecrets } from "@jocode/util/redact"

type ConfigIssue = { message: string; path: string[] }

export function cliErrorMessage(input: unknown): string | undefined {
  if (input instanceof Error && isRecord(input.cause) && "body" in input.cause) {
    const formatted = cliErrorMessage(input.cause.body)
    if (formatted) return formatted
  }

  if (tagged(input, "CliError")) {
    if (typeof input.exitCode === "number") process.exitCode = input.exitCode
    return redactSecrets(field(input, "message") ?? "")
  }
  if (tagged(input, "AccountServiceError") || tagged(input, "AccountTransportError")) {
    return redactSecrets(field(input, "message") ?? "")
  }

  const model = configData(input, "ProviderModelNotFoundError")
  if (model) {
    const suggestions = Array.isArray(model.suggestions)
      ? model.suggestions.filter((item): item is string => typeof item === "string")
      : []
    return [
      `Model not found: ${field(model, "providerID")}/${field(model, "modelID")}`,
      ...(suggestions.length ? ["Did you mean: " + suggestions.join(", ")] : []),
      "Try: `jocode models` to list available models",
      "Or check your config (jocode.json or legacy opencode.json) provider/model names",
    ].join("\n")
  }

  const provider = configData(input, "ProviderInitError")
  if (provider)
    return `Failed to initialize provider "${field(provider, "providerID")}". Check credentials and configuration.`

  const json = configData(input, "ConfigJsonError")
  if (json) {
    const message = field(json, "message")
    return `Config file at ${field(json, "path")} is not valid JSON(C)` + (message ? `: ${message}` : "")
  }

  const directory = configData(input, "ConfigDirectoryTypoError")
  if (directory) {
    return `Directory "${field(directory, "dir")}" in ${field(directory, "path")} is not valid. Rename the directory to "${field(directory, "suggestion")}" or remove it. This is a common typo.`
  }

  const frontmatter = configData(input, "ConfigFrontmatterError")
  if (frontmatter) return field(frontmatter, "message") ?? ""

  const invalid = configData(input, "ConfigInvalidError")
  if (invalid) {
    const path = field(invalid, "path")
    const message = field(invalid, "message")
    const issues = Array.isArray(invalid.issues)
      ? invalid.issues.filter((issue): issue is ConfigIssue => {
          return (
            isRecord(issue) &&
            typeof issue.message === "string" &&
            Array.isArray(issue.path) &&
            issue.path.every((item) => typeof item === "string")
          )
        })
      : []
    return [
      `Configuration is invalid${path && path !== "config" ? ` at ${path}` : ""}` + (message ? `: ${message}` : ""),
      ...issues.map((issue) => "↳ " + issue.message + " " + issue.path.join(".")),
    ].join("\n")
  }

  if (tagged(input, "UICancelledError") || named(input, "UICancelledError")) return ""
  return undefined
}

function tagged(input: unknown, tag: string): input is Record<string, unknown> {
  return isRecord(input) && input._tag === tag
}

function named(input: unknown, name: string) {
  return isRecord(input) && (input.name === name || input._tag === name)
}

function configData(input: unknown, tag: string) {
  if (!isRecord(input)) return undefined
  if (input.name === tag && isRecord(input.data)) return input.data
  if (input._tag === tag) return input
  return undefined
}

function field(input: Record<string, unknown>, key: string) {
  return typeof input[key] === "string" ? input[key] : undefined
}

export function errorFormat(error: unknown): string {
  if (error instanceof Error) {
    return error.stack ?? `${error.name}: ${error.message}`
  }

  if (typeof error === "object" && error !== null) {
    try {
      const json = JSON.stringify(error, null, 2)
      // Plain objects whose own properties are all non-enumerable (or empty)
      // serialize to "{}", which prints as a useless bare `{}` on stderr.
      // Fall back to a custom toString first, then to ctor name + own prop names.
      if (json === "{}") {
        const str = String(error)
        if (str && str !== "[object Object]") return str
        const ctor = error.constructor?.name
        const prefix = ctor && ctor !== "Object" ? ctor : "Error"
        const names = Object.getOwnPropertyNames(error)
        return names.length === 0 ? `${prefix} (no message)` : `${prefix} { ${names.join(", ")} }`
      }
      return json
    } catch {
      return "Unexpected error (unserializable)"
    }
  }

  return String(error)
}

export function errorMessage(error: unknown): string {
  if (error instanceof Error) {
    if (error.message) return redactSecrets(error.message)
    if (error.name) return error.name
  }

  if (isRecord(error) && typeof error.message === "string" && error.message) {
    return redactSecrets(error.message)
  }

  if (isRecord(error) && isRecord(error.data) && typeof error.data.message === "string" && error.data.message) {
    return redactSecrets(error.data.message)
  }

  const text = String(error)
  if (text && text !== "[object Object]") return redactSecrets(text)

  const formatted = errorFormat(error)
  if (formatted) return redactSecrets(formatted)
  return "unknown error"
}

export function formatSessionProviderError(
  error:
    | {
        readonly type?: string
        readonly message?: string
        readonly status?: number
      }
    | undefined,
) {
  if (!error) return ""
  return formatProviderSessionError(error, errorMessage(error))
}

export function isSkippableConnectError(error: unknown): boolean {
  const status =
    isRecord(error) && typeof error.status === "number"
      ? error.status
      : isRecord(error) && isRecord(error.cause) && typeof error.cause.status === "number"
        ? error.cause.status
        : undefined
  if (status === 400 || status === 401 || status === 403) return false

  const body = isRecord(error) && isRecord(error.cause) && isRecord(error.cause.body) ? error.cause.body : error
  const kindValue = isRecord(body) && typeof body.kind === "string" ? body.kind : undefined
  const code = isRecord(body) && typeof body.code === "string" ? body.code : undefined
  if (kindValue === "integration_authorization" || code === "auth" || code === "invalid_form") return false
  if (
    kindValue === "integration_rate_limit" ||
    kindValue === "integration_unavailable" ||
    kindValue === "integration_network" ||
    code === "rate_limit" ||
    code === "outage" ||
    code === "network"
  ) {
    return true
  }

  const message = errorMessage(error)
  if (/invalid[_ -]?api[_ -]?key|unauthorized|forbidden|authentication failed|\b(401|403)\b/i.test(message)) {
    return false
  }
  const kind = classifyProviderError({ status, message })
  return kind === "network" || kind === "outage" || kind === "rate_limit"
}
