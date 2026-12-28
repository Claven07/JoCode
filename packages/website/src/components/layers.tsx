import { For } from "solid-js"

// The workspace packages grouped by role, following the README's Components and Architecture sections.
const layers = [
  {
    role: "Interfaces",
    packages: ["tui", "app", "desktop", "cli"],
    text: "Terminal, web and desktop clients, and the jocode command",
  },
  { role: "Server", packages: ["server", "protocol"], text: "The HTTP API and its definitions" },
  { role: "Core", packages: ["core"], text: "Sessions, agents, tools, permissions, providers and storage" },
  { role: "Contracts", packages: ["schema"], text: "Shared wire and storage types" },
  {
    role: "For your code",
    packages: ["client", "sdk", "plugin"],
    text: "Typed API client, in-process host and plugin API",
  },
]

export function Layers() {
  return (
    <dl class="layers">
      <For each={layers}>
        {(layer) => (
          <div class="layer">
            <dt>{layer.role}</dt>
            <dd class="flex flex-wrap gap-2">
              <For each={layer.packages}>{(name) => <code class="package">{name}</code>}</For>
            </dd>
            <dd class="text-sm text-mist">{layer.text}</dd>
          </div>
        )}
      </For>
    </dl>
  )
}
