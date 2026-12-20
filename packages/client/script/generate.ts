import { NodeFileSystem } from "@effect/platform-node"
import { compile, emitEffectImported, emitEffectShape, emitPromise, write } from "@jocode/httpapi-codegen"
import {
  ClientApi,
  clientNamespace,
  deprecatedClientPaths,
  effectOmitEndpoints,
  groupNames,
  promiseOmitEndpoints,
} from "@jocode/protocol/client"
import { Agent } from "@jocode/schema/agent"
import { Artifact } from "@jocode/schema/artifact"
import { Automation } from "@jocode/schema/automation"
import { BlobStore } from "@jocode/schema/blob-store"
import { Command } from "@jocode/schema/command"
import { Config } from "@jocode/schema/config"
import { Credential } from "@jocode/schema/credential"
import { Event } from "@jocode/schema/event"
import { EventLog } from "@jocode/schema/event-log"
import { FileDiff } from "@jocode/schema/file-diff"
import { FileSystem } from "@jocode/schema/filesystem"
import { Form } from "@jocode/schema/form"
import { Generate } from "@jocode/schema/generate"
import { Instruction } from "@jocode/schema/instruction"
import { InstructionEntry } from "@jocode/schema/instruction-entry"
import { Integration } from "@jocode/schema/integration"
import { Job } from "@jocode/schema/job"
import { Location } from "@jocode/schema/location"
import { Mcp } from "@jocode/schema/mcp"
import { Model } from "@jocode/schema/model"
import { Money } from "@jocode/schema/money"
import { Permission } from "@jocode/schema/permission"
import { PermissionSaved } from "@jocode/schema/permission-saved"
import { Plugin } from "@jocode/schema/plugin"
import { Project } from "@jocode/schema/project"
import { Worktree } from "@jocode/schema/worktree"
import { AgentAttachment, FileAttachment, Prompt, PromptMention } from "@jocode/schema/prompt"
import { PromptInput } from "@jocode/schema/prompt-input"
import { Provider } from "@jocode/schema/provider"
import { Pty } from "@jocode/schema/pty"
import { Push } from "@jocode/schema/push"
import { PtyTicket } from "@jocode/schema/pty-ticket"
import { Question } from "@jocode/schema/question"
import { Reference } from "@jocode/schema/reference"
import { AbsolutePath, RelativePath } from "@jocode/schema/schema"
import { Session } from "@jocode/schema/session"
import { SessionMessage } from "@jocode/schema/session-message"
import { SessionInbox } from "@jocode/schema/session-inbox"
import { Shell } from "@jocode/schema/shell"
import { Skill } from "@jocode/schema/skill"
import { Snapshot } from "@jocode/schema/snapshot"
import { UsageLimits } from "@jocode/schema/usage-limits"
import { Vcs } from "@jocode/schema/vcs"
import { WebSearch } from "@jocode/schema/websearch"
import { Workspace } from "@jocode/schema/workspace"
import { Effect, Schema } from "effect"
import { fileURLToPath } from "url"

const promiseContract = compile(ClientApi, {
  groupNames,
  omitEndpoints: promiseOmitEndpoints,
  namespace: clientNamespace,
  aliases: deprecatedClientPaths,
})
const effectContract = compile(ClientApi, {
  groupNames,
  omitEndpoints: effectOmitEndpoints,
  namespace: clientNamespace,
  aliases: deprecatedClientPaths,
})
const effectTypeReferences = [
  ...namespaceTypes("Agent", "@jocode/schema/agent", Agent),
  ...namespaceTypes("Artifact", "@jocode/schema/artifact", Artifact),
  ...namespaceTypes("BlobStore", "@jocode/schema/blob-store", BlobStore),
  ...namespaceTypes("Automation", "@jocode/schema/automation", Automation),
  ...namespaceTypes("Command", "@jocode/schema/command", Command),
  ...namespaceTypes("Config", "@jocode/schema/config", Config),
  ...namespaceTypes("Credential", "@jocode/schema/credential", Credential),
  ...namespaceTypes("Event", "@jocode/schema/event", Event),
  ...namespaceTypes("EventLog", "@jocode/schema/event-log", EventLog),
  ...namespaceTypes("FileDiff", "@jocode/schema/file-diff", FileDiff),
  ...namespaceTypes("FileSystem", "@jocode/schema/filesystem", FileSystem),
  ...namespaceTypes("Form", "@jocode/schema/form", Form),
  ...namespaceTypes("Generate", "@jocode/schema/generate", Generate),
  ...namespaceTypes("Instruction", "@jocode/schema/instruction", Instruction),
  ...namespaceTypes("InstructionEntry", "@jocode/schema/instruction-entry", InstructionEntry),
  ...namespaceTypes("Integration", "@jocode/schema/integration", Integration),
  ...namespaceTypes("Job", "@jocode/schema/job", Job),
  typeReference("Location.PublicRef", "@jocode/schema/location", Location.PublicRef),
  typeReference("Location.PublicInfo", "@jocode/schema/location", Location.PublicInfo),
  ...namespaceTypes("Mcp", "@jocode/schema/mcp", Mcp),
  ...namespaceTypes("Model", "@jocode/schema/model", Model),
  ...namespaceTypes("Money", "@jocode/schema/money", Money),
  ...namespaceTypes("Permission", "@jocode/schema/permission", Permission),
  ...namespaceTypes("PermissionSaved", "@jocode/schema/permission-saved", PermissionSaved),
  ...namespaceTypes("Plugin", "@jocode/schema/plugin", Plugin),
  ...namespaceTypes("Project", "@jocode/schema/project", Project),
  ...namespaceTypes("Worktree", "@jocode/schema/worktree", Worktree),
  ...namespaceTypes("PromptInput", "@jocode/schema/prompt-input", PromptInput),
  ...namespaceTypes("Provider", "@jocode/schema/provider", Provider),
  ...namespaceTypes("Pty", "@jocode/schema/pty", Pty),
  ...namespaceTypes("Push", "@jocode/schema/push", Push),
  ...namespaceTypes("PtyTicket", "@jocode/schema/pty-ticket", PtyTicket),
  ...namespaceTypes("Question", "@jocode/schema/question", Question),
  ...namespaceTypes("Reference", "@jocode/schema/reference", Reference),
  ...namespaceTypes("Session", "@jocode/schema/session", Session),
  ...namespaceTypes("SessionMessage", "@jocode/schema/session-message", SessionMessage),
  ...namespaceTypes("SessionInbox", "@jocode/schema/session-inbox", SessionInbox),
  ...namespaceTypes("Shell", "@jocode/schema/shell", Shell),
  ...namespaceTypes("Skill", "@jocode/schema/skill", Skill),
  ...namespaceTypes("Snapshot", "@jocode/schema/snapshot", Snapshot),
  ...namespaceTypes("UsageLimits", "@jocode/schema/usage-limits", UsageLimits),
  ...namespaceTypes("Vcs", "@jocode/schema/vcs", Vcs),
  ...namespaceTypes("WebSearch", "@jocode/schema/websearch", WebSearch),
  ...namespaceTypes("Workspace", "@jocode/schema/workspace", Workspace),
  typeReference("Prompt", "@jocode/schema/prompt", Prompt),
  typeReference("PromptMention", "@jocode/schema/prompt", PromptMention),
  typeReference("FileAttachment", "@jocode/schema/prompt", FileAttachment),
  typeReference("AgentAttachment", "@jocode/schema/prompt", AgentAttachment),
  typeReference("AbsolutePath", "@jocode/schema/schema", AbsolutePath),
  typeReference("RelativePath", "@jocode/schema/schema", RelativePath),
]

await Effect.runPromise(
  Effect.all(
    [
      write(
        emitPromise(promiseContract, {
          mutableOutputs: true,
        }),
        fileURLToPath(new URL("../src/promise/generated", import.meta.url)),
      ),
      write(
        emitEffectImported(effectContract, {
          module: "../../contract",
          api: "ClientApi",
          shapeModule: "../api/api.js",
        }),
        fileURLToPath(new URL("../src/effect/generated", import.meta.url)),
      ),
      write(
        emitEffectShape(effectContract, {
          typeReferences: effectTypeReferences,
          outputTypes: {
            "event.subscribe": {
              name: "JoCodeEvent",
              import: 'import type { JoCodeEvent } from "@jocode/protocol/groups/event"',
            },
          },
        }),
        fileURLToPath(new URL("../src/effect/api", import.meta.url)),
      ),
    ],
    { concurrency: 3, discard: true },
  ).pipe(Effect.provide(NodeFileSystem.layer)),
)

function namespaceTypes(namespace: string, module: string, values: object) {
  return Object.entries(values).flatMap(([name, schema]) =>
    Schema.isSchema(schema) ? [typeReference(`${namespace}.${name}`, module, schema)] : [],
  )
}

function typeReference(name: string, module: string, schema: Schema.Top) {
  return {
    schema,
    name,
    import: `import type { ${name.split(".")[0]} } from ${JSON.stringify(module)}`,
  }
}
