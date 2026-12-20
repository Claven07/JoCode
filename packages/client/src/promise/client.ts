export * as JoCode from "./client.js"
/** @deprecated Use JoCode. Removed in the next minor. */
export * as OpenCode from "./client.js"

import { SharedEvents } from "../shared-events.js"
import { JoCode } from "./generated/index.js"
import type { ClientOptions } from "./generated/client.js"
import { makeRpc } from "./rpc.js"

export type { ClientOptions, RequestOptions } from "./generated/client.js"

export function make(options: ClientOptions) {
  const raw = JoCode.make(options)
  const events = SharedEvents.make((signal, onActivity) => raw.event.subscribe(undefined, { signal, onActivity }))
  return {
    ...raw,
    rpc: Object.assign(makeRpc(raw, events), raw.rpc),
    event: events,
  }
}
