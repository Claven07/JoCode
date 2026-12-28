import { createSignal, For, onCleanup, onMount } from "solid-js"
import { href, links, navigation, type PageId } from "../site"
import { CloseIcon, GitHubIcon, MenuIcon } from "./icons"
import { Mark, Wordmark } from "./logo"

export function Header(props: { page: PageId }) {
  const [open, setOpen] = createSignal(false)
  const current = (path: string) =>
    (path === "/about" && props.page === "about") ||
    (path === "/docs" && (props.page === "docs" || props.page === "getting-started"))

  const menu: { button?: HTMLButtonElement; panel?: HTMLElement } = {}

  onMount(() => {
    const close = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || !open()) return
      // Closing hides the panel, so focus inside it returns to the button that opened it.
      if (menu.panel?.contains(document.activeElement)) menu.button?.focus()
      setOpen(false)
    }
    window.addEventListener("keydown", close)
    onCleanup(() => window.removeEventListener("keydown", close))
  })

  return (
    <header class="site-header">
      <div class="wrap flex h-16 items-center justify-between gap-2">
        <a href={href("/")} class="flex items-center gap-3" aria-label="JoCode home">
          <Mark class="size-8" />
          <Wordmark class="h-[21px] w-auto" />
        </a>
        <nav aria-label="Main" class="hidden items-center gap-8 md:flex">
          <For each={navigation}>
            {(item) => (
              <a href={href(item.path)} class="nav-link" aria-current={current(item.path) ? "page" : undefined}>
                {item.label}
              </a>
            )}
          </For>
        </nav>
        <div class="flex items-center gap-2">
          <a href={links.repository} class="button button-secondary button-small max-sm:hidden">
            <GitHubIcon />
            View on GitHub
          </a>
          <button
            ref={(element) => (menu.button = element)}
            type="button"
            class="menu-button md:hidden"
            aria-expanded={open()}
            aria-controls="mobile-menu"
            aria-label={open() ? "Close menu" : "Open menu"}
            onClick={() => setOpen(!open())}
          >
            {open() ? <CloseIcon /> : <MenuIcon />}
          </button>
        </div>
      </div>
      <nav
        ref={(element) => (menu.panel = element)}
        id="mobile-menu"
        aria-label="Main"
        class="mobile-menu md:hidden"
        hidden={!open()}
      >
        <div class="wrap flex flex-col pb-4">
          <For each={navigation}>
            {(item) => (
              <a
                href={href(item.path)}
                class="mobile-link"
                aria-current={current(item.path) ? "page" : undefined}
                onClick={() => setOpen(false)}
              >
                {item.label}
              </a>
            )}
          </For>
          <a href={links.repository} class="mobile-link flex items-center gap-2" onClick={() => setOpen(false)}>
            <GitHubIcon />
            View on GitHub
          </a>
        </div>
      </nav>
    </header>
  )
}
