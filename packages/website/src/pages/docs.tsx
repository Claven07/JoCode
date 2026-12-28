import { For } from "solid-js"
import { href, links } from "../site"

const groups = [
  {
    title: "Start here",
    items: [
      {
        title: "Getting started",
        url: href("/docs/getting-started"),
        text: "Install from source and run each interface.",
      },
      { title: "README", url: links.readme, text: "Features, components, architecture and model providers." },
    ],
  },
  {
    title: "Windows",
    items: [
      { title: "Installation guide", url: links.windowsInstall, text: "Install a Windows build you made yourself." },
      { title: "Standalone distribution", url: links.windowsStandalone, text: "Build the jocode.exe and its archive." },
      {
        title: "Update and uninstall",
        url: links.windowsUpdate,
        text: "Why self-update is off and how to remove JoCode.",
      },
    ],
  },
  {
    title: "Security",
    items: [
      {
        title: "Permissions and isolation",
        url: links.permissions,
        text: "Path checks, shell approval and the limits.",
      },
      { title: "Security policy", url: links.security, text: "Threat model and how to report a vulnerability." },
    ],
  },
  {
    title: "Contributing",
    items: [
      { title: "Contributing guide", url: links.contributing, text: "Development, verification and pull requests." },
    ],
  },
]

export function Docs() {
  return (
    <div class="wrap page">
      <h1 class="display page-title">Docu&shy;men&shy;ta&shy;tion</h1>
      <p class="lead">JoCode's documentation lives in its repository. Start with setup, then read what you need.</p>
      <div class="mt-14 grid gap-12">
        <For each={groups}>
          {(group) => (
            <section class="doc-group" aria-label={group.title}>
              <h2>{group.title}</h2>
              <ul>
                <For each={group.items}>
                  {(item) => (
                    <li>
                      <a href={item.url} class="doc-link">
                        <strong>{item.title}</strong>
                        <span>{item.text}</span>
                        <span class="doc-source">{item.url.startsWith("http") ? "On GitHub" : "On this site"}</span>
                      </a>
                    </li>
                  )}
                </For>
              </ul>
            </section>
          )}
        </For>
      </div>
    </div>
  )
}
