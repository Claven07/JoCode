import { createSignal, For } from "solid-js"
import { setups } from "../content/setup"
import { CodeBlock } from "./code"

export function SetupTabs() {
  const [active, setActive] = createSignal(0)
  const tabs: HTMLButtonElement[] = []

  const onKeyDown = (event: KeyboardEvent) => {
    const offset = event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0
    if (!offset) return
    event.preventDefault()
    const next = (active() + offset + setups.length) % setups.length
    setActive(next)
    tabs[next]?.focus()
  }

  return (
    <div>
      <div role="tablist" aria-label="Ways to run JoCode" class="tabs">
        <For each={setups}>
          {(setup, index) => (
            <button
              ref={(element) => (tabs[index()] = element)}
              type="button"
              role="tab"
              id={`tab-${setup.id}`}
              aria-controls={`panel-${setup.id}`}
              aria-selected={active() === index()}
              tabindex={active() === index() ? 0 : -1}
              class="tab"
              onClick={() => setActive(index())}
              onKeyDown={onKeyDown}
            >
              {setup.tab}
            </button>
          )}
        </For>
      </div>
      <For each={setups}>
        {(setup, index) => (
          <div
            role="tabpanel"
            id={`panel-${setup.id}`}
            aria-labelledby={`tab-${setup.id}`}
            hidden={active() !== index()}
            class="mt-5 grid gap-4"
          >
            <For each={setup.blocks}>{(block) => <CodeBlock title={block.title} code={block.code} />}</For>
            <p class="note">{setup.note}</p>
          </div>
        )}
      </For>
    </div>
  )
}
