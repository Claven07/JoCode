import { Option, Schema } from "effect"

declare const JOCODE_VERSION: string
declare const JOCODE_CHANNEL: string
declare const JOCODE_ARTIFACT: string
declare const JOCODE_CLI_NAME: string
declare const JOCODE_RELEASE_HIGHLIGHTS: string

const version = typeof JOCODE_VERSION === "string" ? JOCODE_VERSION : "local"
const channel = typeof JOCODE_CHANNEL === "string" ? JOCODE_CHANNEL : "local"
const artifact = typeof JOCODE_ARTIFACT === "string" ? JOCODE_ARTIFACT : "cli"
const cliName = typeof JOCODE_CLI_NAME === "string" ? JOCODE_CLI_NAME : "jocode"
// Stable release builds embed the release notes' Highlights; every other build has none.
const highlights =
  typeof JOCODE_RELEASE_HIGHLIGHTS === "string"
    ? Option.getOrElse(
        Schema.decodeUnknownOption(
          Schema.fromJsonString(Schema.Array(Schema.Struct({ title: Schema.String, body: Schema.String }))),
        )(JOCODE_RELEASE_HIGHLIGHTS),
        () => [],
      )
    : []

export {
  version as JOCODE_VERSION,
  channel as JOCODE_CHANNEL,
  artifact as JOCODE_ARTIFACT,
  cliName as JOCODE_CLI_NAME,
  highlights as JOCODE_HIGHLIGHTS,
}
export const JOCODE_LOCAL = channel === "local"
