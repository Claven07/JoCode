import type { JoCode } from "./client.js"
import type { EventSubscribeOutput } from "./generated/types.js"

export * from "./generated/index.js"
export { JoCode, OpenCode } from "./client.js"
export { mediaHashFromUri, withMediaRefs, type MediaRequestOptions } from "./media.js"
export type {
  AgentApi,
  CommandApi,
  ConfigApi,
  EventApi,
  IntegrationApi,
  ModelApi,
  PluginApi,
  ProviderApi,
  ReferenceApi,
  RpcApi,
  RpcCallOptions,
  RpcClient,
  RpcEventPayload,
  WebSearchApi,
  SessionApi,
  SkillApi,
} from "./api.js"
export type { EventSubscribeOutput as JoCodeEvent } from "./generated/types.js"
/** @deprecated Use JoCodeEvent. Removed in the next minor. */
export type OpenCodeEvent = EventSubscribeOutput
export type {
  MediaFileAttachment as PromptMediaFileAttachment,
  Attachment as PromptAttachment,
} from "@jocode/schema/prompt"
export type JoCodeClient = ReturnType<typeof JoCode.make>
/** @deprecated Use JoCodeClient. Removed in the next minor. */
export type OpenCodeClient = JoCodeClient
