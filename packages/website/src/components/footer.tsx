import { For } from "solid-js"
import { href, links } from "../site"
import { Mark, Wordmark } from "./logo"

const columns = [
  {
    label: "Project",
    items: [
      { label: "GitHub", url: links.repository },
      { label: "Issues", url: links.issues },
      { label: "Contributing", url: links.contributing },
      { label: "Security", url: links.security },
      { label: "MIT License", url: links.license },
    ],
  },
  {
    label: "Documentation",
    items: [
      { label: "Getting started", url: href("/docs/getting-started") },
      { label: "All documentation", url: href("/docs") },
      { label: "About JoCode", url: href("/about") },
    ],
  },
]

export function Footer() {
  return (
    <footer class="border-t border-line">
      <div class="wrap grid gap-10 py-14 sm:grid-cols-2 md:grid-cols-[2fr_1fr_1fr]">
        <div class="max-w-sm sm:col-span-2 md:col-span-1">
          <a href={href("/")} class="flex w-fit items-center gap-3" aria-label="JoCode home">
            <Mark class="size-8" />
            <Wordmark class="h-[21px] w-auto" />
          </a>
          <p class="mt-4 text-sm text-mist">An independent open-source AI coding agent you run from source.</p>
        </div>
        <For each={columns}>
          {(column) => (
            <nav aria-label={column.label}>
              <h2 class="text-sm font-semibold">{column.label}</h2>
              <ul class="mt-3 grid gap-2 text-sm">
                <For each={column.items}>
                  {(item) => (
                    <li>
                      <a href={item.url} class="text-mist hover:text-chalk">
                        {item.label}
                      </a>
                    </li>
                  )}
                </For>
              </ul>
            </nav>
          )}
        </For>
      </div>
      <div class="wrap">
        <p class="border-t border-line py-6 text-sm text-fog">
          JoCode is an independent derivative of{" "}
          <a href={links.upstream} class="link">
            OpenCode
          </a>
          , used under the MIT License, Copyright © 2025 opencode. It is not affiliated with OpenCode or Anomaly
          Innovations, Inc.
        </p>
      </div>
    </footer>
  )
}
