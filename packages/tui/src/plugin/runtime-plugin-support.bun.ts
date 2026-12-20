import { ensurePluginRuntime, provides } from "@jocode/plugin/runtime"
import { Plugin, PluginContextProvider, usePlugin } from "@jocode/plugin/tui"
import { ensureRuntimePluginSupport } from "@opentui/solid/runtime-plugin-support/configure"

ensurePluginRuntime()
ensureRuntimePluginSupport({
  additional: {
    "@jocode/plugin/tui": { Plugin, PluginContextProvider, usePlugin },
  },
  preserve: provides,
})
