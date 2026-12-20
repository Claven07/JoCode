// TODO: Keep additional network capabilities inside Schema and Protocol as the client grows; /effect must never import
// Core or Server. Preserve these datatype exports so internal model reorganizations do not require caller migrations.
import type { Effect } from "effect"
import type { JoCode } from "./client.js"
import type { JoCodeEvent } from "@jocode/protocol/groups/event"

export * from "./generated/index"
export { JoCode, OpenCode } from "./client.js"
export type {
  AgentApi,
  AppApi,
  CommandApi,
  ConfigApi,
  EventApi,
  IntegrationApi,
  ModelApi,
  PluginApi,
  ProviderApi,
  ReferenceApi,
  RpcApi,
  RpcClient,
  WebSearchApi,
  SessionApi,
  SkillApi,
} from "./api.js"
export { Agent } from "@jocode/schema/agent"
export { Command } from "@jocode/schema/command"
export { Config } from "@jocode/schema/config"
export { Credential } from "@jocode/schema/credential"
export { Event } from "@jocode/schema/event"
export { EventLog } from "@jocode/schema/event-log"
export { FileSystem } from "@jocode/schema/filesystem"
export { Form } from "@jocode/schema/form"
export { Integration } from "@jocode/schema/integration"
export { Location } from "@jocode/schema/location"
export { Model } from "@jocode/schema/model"
export { Permission } from "@jocode/schema/permission"
export { PermissionSaved } from "@jocode/schema/permission-saved"
export { Project } from "@jocode/schema/project"
export { Worktree } from "@jocode/schema/worktree"
export { Vcs } from "@jocode/schema/vcs"
export { Provider } from "@jocode/schema/provider"
export { Pty } from "@jocode/schema/pty"
export { Question } from "@jocode/schema/question"
export { Reference } from "@jocode/schema/reference"
export { WebSearch } from "@jocode/schema/websearch"
export { AbsolutePath, RelativePath } from "@jocode/schema/schema"
export { Session } from "@jocode/schema/session"
export { SessionInbox } from "@jocode/schema/session-inbox"
export { SessionMessage } from "@jocode/schema/session-message"
export { Skill } from "@jocode/schema/skill"
export { Prompt } from "@jocode/schema/prompt"
export { PromptInput } from "@jocode/schema/prompt-input"
export type { JoCodeEvent } from "@jocode/protocol/groups/event"
/** @deprecated Use JoCodeEvent. Removed in the next minor. */
export type OpenCodeEvent = JoCodeEvent
export type JoCodeClient = Effect.Success<ReturnType<typeof JoCode.make>>
/** @deprecated Use JoCodeClient. Removed in the next minor. */
export type OpenCodeClient = JoCodeClient
