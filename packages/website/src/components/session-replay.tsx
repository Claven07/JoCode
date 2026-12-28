import { createSignal, For, Show } from "solid-js"
import capture from "../content/session.json"
import { TerminalFrame } from "./terminal-frame"

// Step IDs match the frames written by script/capture.ts.
const steps = [
  {
    id: "prompt",
    label: "Ask",
    caption: "Describe the problem in plain words. Here, a rate limiter lets one extra request through.",
  },
  {
    id: "permission",
    label: "Permission",
    caption: "The agent finds the code and reads it. Reading .env needs your approval first.",
  },
  {
    id: "reproduce",
    label: "Reproduce",
    caption: "Before changing anything, it runs the tests. Two pass and one fails.",
  },
  {
    id: "edit",
    label: "Fix",
    caption: "One comparison changes from > to >=, and the diff appears in the session.",
  },
  {
    id: "done",
    label: "Verify",
    caption: "The tests run again. All three pass.",
  },
]

export function SessionReplay() {
  const [active, setActive] = createSignal(1)
  const tabs: HTMLButtonElement[] = []

  const select = (index: number) => {
    const next = (index + steps.length) % steps.length
    setActive(next)
    tabs[next]?.focus()
  }

  const onKeyDown = (event: KeyboardEvent) => {
    const target =
      event.key === "ArrowRight"
        ? active() + 1
        : event.key === "ArrowLeft"
          ? active() - 1
          : event.key === "Home"
            ? 0
            : event.key === "End"
              ? steps.length - 1
              : undefined
    if (target === undefined) return
    event.preventDefault()
    select(target)
  }

  const frames = () => capture.steps.find((step) => step.id === steps[active()].id)

  return (
    <figure class="replay">
      <div role="tablist" aria-label="Steps of the session" class="replay-steps">
        <For each={steps}>
          {(step, index) => (
            <button
              ref={(element) => (tabs[index()] = element)}
              type="button"
              role="tab"
              id={`step-${step.id}`}
              aria-controls="session-frame"
              aria-selected={active() === index()}
              tabindex={active() === index() ? 0 : -1}
              class="replay-step"
              data-done={index() < active()}
              onClick={() => setActive(index())}
              onKeyDown={onKeyDown}
            >
              {step.label}
            </button>
          )}
        </For>
      </div>
      <div id="session-frame" role="tabpanel" aria-labelledby={`step-${steps[active()].id}`} class="terminal">
        <Show when={frames()} keyed>
          {(step) => (
            <div class="terminal-screen">
              <TerminalFrame
                class="max-md:hidden"
                frame={step.wide}
                palette={capture.palette}
                label={`Terminal interface. ${steps[active()].caption}`}
              />
              <TerminalFrame
                class="mx-auto max-w-[30rem] md:hidden"
                frame={step.narrow}
                palette={capture.palette}
                label={`Terminal interface. ${steps[active()].caption}`}
              />
            </div>
          )}
        </Show>
      </div>
      <figcaption class="mt-5 grid gap-2 md:grid-cols-[1fr_1fr] md:gap-10">
        <p class="text-chalk" aria-live="polite">
          {steps[active()].caption}
        </p>
        <p class="text-sm text-fog">
          Captured from JoCode running from source on a sample project. A local stand-in model supplies the replies so
          the run can be repeated. The file reads, the permission prompt, the edit and the test runs are real.
        </p>
      </figcaption>
    </figure>
  )
}
