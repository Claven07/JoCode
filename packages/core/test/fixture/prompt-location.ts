import type { FileSystem } from "@jocode/core/filesystem"
import { Bus } from "@jocode/core/bus"
import { Image } from "@jocode/core/image"
import { LocationServiceMap } from "@jocode/core/location-service-map"
import { makeLocationServiceMap } from "./location-service-map"
import type { LocationServices } from "@jocode/core/location-services"
import { Plugin } from "@jocode/core/plugin"
import { PluginHooks } from "@jocode/core/plugin/hooks"
import { Skill } from "@jocode/core/skill"
import type { Location } from "@jocode/schema/location"
import { makeGlobalNode } from "@jocode/util/effect/app-node"
import { LayerNode } from "@jocode/util/effect/layer-node"
import { Effect, Layer } from "effect"

// Plain-prompt unit fixtures use virtual directories.
export const promptLocationNode = makeGlobalNode({
  service: LocationServiceMap.Service,
  layer: Layer.effect(
    LocationServiceMap.Service,
    Effect.gen(function* () {
      const bus = yield* Bus.Service
      return yield* makeLocationServiceMap(
        (_ref: Location.Ref) =>
          LayerNode.compile(LayerNode.group([PluginHooks.node, Image.node, Skill.node, Plugin.node]), {
            replacements: [
              Bus.node.replace(Layer.succeed(Bus.Service, bus)),
              Plugin.node.replace(Layer.mock(Plugin.Service, { awaitActivation: Effect.void })),
            ],
          }) as unknown as Layer.Layer<LocationServices, FileSystem.DirectoryNotFoundError>,
      )
    }),
  ),
  deps: [Bus.node],
})
