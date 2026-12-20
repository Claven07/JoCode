export * as CodeModeApi from "./api.js"

import { makeGlobalNode } from "@jocode/util/effect/app-node"
import { Context, Effect, Layer } from "effect"

export interface Interface {
  readonly fetch: (request: Request) => Effect.Effect<Response, Error>
}

/** Sends a Code Mode `jocode://` request to this process's JoCode API. The server provides the real one. */
export class Service extends Context.Service<Service, Interface>()("@jocode/CodeModeApi") {}

const failing = (message: string): Interface => ({ fetch: () => Effect.fail(new Error(message)) })

export const unavailable = failing("jocode:// URLs are unavailable in this environment.")

export const disabled = failing(
  'jocode:// URLs are off. In a local or dev build, enable them with JOCODE_FLAGS=jocode_api (OPENCODE_FLAGS is still accepted) or "experimental": { "jocode_api": true }.',
)

export const node = makeGlobalNode({
  service: Service,
  layer: Layer.succeed(Service, unavailable),
  deps: [],
})

/**
 * The API path and query a `jocode:///api/...` URL names, with `/api/session/current` naming the calling session.
 * Legacy `opencode:///api/...` URLs remain accepted. No host is accepted and nothing outside `/api/` is reachable.
 */
export function path(raw: string, sessionID: string) {
  const parsed = URL.parse(raw)
  if (!parsed || !["jocode:///", "opencode:///"].some((prefix) => raw.startsWith(prefix)) || !parsed.pathname.startsWith("/api/"))
    return Effect.fail(
      new TypeError(`Invalid JoCode URI "${raw}": use jocode:///api/..., for example "jocode:///api/session".`),
    )
  const pathname = parsed.pathname.replace(/^\/api\/session\/current(?=\/|$)/, `/api/session/${sessionID}`)
  return Effect.succeed(`${pathname}${parsed.search}`)
}
