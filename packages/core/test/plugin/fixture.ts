import { Agent } from "@jocode/core/agent"
import { App } from "@jocode/core/app"
import { Artifact } from "@jocode/core/artifact"
import { BlobStore } from "@jocode/core/blob-store"
import { AISDK } from "@jocode/core/aisdk"
import { Automation } from "@jocode/core/automation"
import { Command } from "@jocode/core/command"
import { Config } from "@jocode/core/config"
import { Credential } from "@jocode/core/credential"
import { Database } from "@jocode/core/database/database"
import { Environment } from "@jocode/core/environment/index"
import { FileAccess } from "@jocode/core/file-access"
import { Flag } from "@jocode/core/flag"
import { LayerNodePlatform } from "@jocode/util/effect/app-node-platform"
import { AppProcess } from "@jocode/util/process"
import { LayerNode } from "@jocode/util/effect/layer-node"
import { Bus } from "@jocode/core/bus"
import { FileSystem } from "@jocode/core/filesystem"
import { FSUtil } from "@jocode/util/fs-util"
import { Global } from "@jocode/util/global"
import { Form } from "@jocode/core/form"
import { Generate } from "@jocode/core/generate"
import { InstructionDiscovery } from "@jocode/core/instruction-discovery"
import { Integration } from "@jocode/core/integration"
import { Job } from "@jocode/core/job"
import { KV } from "@jocode/core/kv"
import { Location } from "@jocode/core/location"
import { Machines } from "@jocode/core/machine/machines"
import { Mcp } from "@jocode/core/mcp/index"
import { Model } from "@jocode/core/model"
import { ModelsDev } from "@jocode/core/models-dev"
import { Npm } from "@jocode/util/npm"
import { Plugin } from "@jocode/core/plugin"
import { PluginHooks } from "@jocode/core/plugin/hooks"
import { Provider } from "@jocode/core/provider"
import { PushList } from "@jocode/core/push/list"
import { PushSender } from "@jocode/core/push/sender"
import { Session } from "@jocode/core/session"
import { SessionInbox } from "@jocode/core/session/inbox"
import { SharedCache } from "@jocode/core/shared-cache"
import { InstructionEntry } from "@jocode/core/session/instruction-entry"
import { PersistentPty } from "@jocode/core/persistent-pty"
import { LocationServiceMap } from "@jocode/core/location-service-map"
import { AppNodeBuilder } from "@jocode/core/effect/app-node-builder"
import { Permission } from "@jocode/core/permission"
import { Reference } from "@jocode/core/reference"
import { Rpc } from "@jocode/core/rpc"
import { Skill } from "@jocode/core/skill"
import { SkillDiscovery } from "@jocode/core/skill/discovery"
import { Watcher } from "@jocode/core/filesystem/watcher"
import { Tool } from "@jocode/core/tool"
import { Vcs } from "@jocode/core/vcs"
import { VideoGeneration } from "@jocode/core/video-generation"
import { WebSearch } from "@jocode/core/websearch"
import { Worktree } from "@jocode/core/worktree"
import { WorktreeStrategies } from "@jocode/core/worktree/strategies"
import { Effect, Layer } from "effect"
import { tempLocationLayer } from "../fixture/location"
import { emptyMcpLayer } from "../fixture/mcp"
import { offlineModels } from "../fixture/models"

const npmLayer = Layer.succeed(
  Npm.Service,
  Npm.Service.of({
    add: (name) => Effect.succeed({ directory: "", name }),
    resolve: (name) => Effect.succeed({ directory: "", name }),
    check: () => Effect.succeed(false),
    update: (name) => Effect.succeed({ directory: "", name }),
    follows: () => Effect.succeed(false),
    reject: () => Effect.succeed(false),
    which: () => Effect.undefined,
  }),
)

const generateLayer = Layer.succeed(
  Generate.Service,
  Generate.Service.of({
    text: () => Effect.succeed(""),
    image: () => Effect.die("unused"),
    decisions: () => Effect.die("unused"),
    video: {
      start: () => Effect.die("unused"),
      status: () => Effect.die("unused"),
      result: () => Effect.die("unused"),
      cancel: () => Effect.die("unused"),
    },
  }),
)

const configLayer = Config.testLayer()

const permissionLayer = Layer.succeed(
  Permission.Service,
  Permission.Service.of({
    close: Effect.void,
    ask: (input) => Effect.succeed({ id: input.id ?? Permission.ID.create(), effect: "ask" }),
    assert: () => Effect.void,
    assertNotDenied: () => Effect.void,
    allows: () => Effect.succeed(false),
    reply: () => Effect.void,
    get: () => Effect.succeed(undefined),
    forSession: () => Effect.succeed([]),
    list: () => Effect.succeed([]),
    nested: () => Effect.void,
  }),
)

export const makePluginTestLayer = (
  permission = permissionLayer,
  generate = generateLayer,
  replacements: LayerNode.Replacements = [],
) =>
  AppNodeBuilder.build(
    LayerNode.group([
      App.node,
      AppProcess.node,
      FileSystem.node,
      FSUtil.node,
      Location.node,
      Npm.node,
      Credential.node,
      Config.node,
      Flag.node,
      Database.node,
      Environment.node,
      FileAccess.node,
      Global.node,
      Bus.node,
      Form.node,
      Generate.node,
      LayerNodePlatform.httpClient,
      Plugin.node,
      Agent.node,
      Artifact.node,
      AISDK.node,
      Automation.node,
      BlobStore.node,
      Provider.node,
      Model.node,
      ModelsDev.node,
      Command.node,
      InstructionDiscovery.node,
      Integration.node,
      Job.node,
      KV.node,
      Machines.node,
      Mcp.node,
      SessionInbox.node,
      Session.node,
      SharedCache.node,
      InstructionEntry.node,
      PersistentPty.node,
      LocationServiceMap.node,
      Permission.node,
      PluginHooks.node,
      PushList.node,
      PushSender.node,
      Reference.node,
      Rpc.node,
      Skill.node,
      SkillDiscovery.node,
      Tool.node,
      Vcs.node,
      VideoGeneration.node,
      Watcher.node,
      WebSearch.node,
      Worktree.node,
      WorktreeStrategies.node,
    ]),
    [
      Location.node.replace(tempLocationLayer),
      Npm.node.replace(npmLayer),
      Config.node.replace(configLayer),
      Mcp.node.replace(emptyMcpLayer),
      Generate.node.replace(generate),
      Permission.node.replace(permission),
      offlineModels,
      ...replacements,
    ],
  ).pipe(Layer.provideMerge(configLayer))

export const PluginTestLayer = makePluginTestLayer()
