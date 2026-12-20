import type { install } from "./console-api"

/** Set when the visitor quits JoCode Lite, so it does not start again until jocode.try(). */
export const liteQuitKey = "jocode-site-lite-quit"
export const legacyLiteQuitKey = "opencode-lite-quit"

/**
 * window.jocode before anyone uses it: one line in the console, and a getter that loads the console
 * API (console-api.ts) the first time `jocode` is read there. Until it has loaded, a call on any
 * path (jocode.help(), jocode.install.pick()) waits for it, so the first command typed works.
 * On desktop, Text.js's onConsoleIntent also starts JoCode Lite once the visitor shows they want
 * the console (console-api.ts).
 */
export function installConsoleStub() {
  if (import.meta.env.PROD || Object.hasOwn(window, "jocode") || Object.hasOwn(window, "opencode")) return
  if (!localStorage.getItem(liteQuitKey)) {
    const legacy = localStorage.getItem(legacyLiteQuitKey)
    if (legacy !== null) {
      localStorage.setItem(liteQuitKey, legacy)
      localStorage.removeItem(legacyLiteQuitKey)
    }
  }
  let loading: Promise<ReturnType<typeof install>> | undefined
  const load = () =>
    (loading ??= import("./console-api").then((module) => {
      delete (window as { jocode?: unknown }).jocode
      delete (window as { opencode?: unknown }).opencode
      return module.install()
    }))
  let greeted = false
  const greet = () =>
    void load().then((loaded) => {
      if (greeted) return
      greeted = true
      loaded.greet()
    })
  const later = (path: string[]): unknown =>
    new Proxy(() => {}, {
      // Never a thenable, so `await jocode` doesn't wait forever.
      get: (_, key) => (typeof key === "string" && key !== "then" ? later([...path, key]) : undefined),
      apply: (_, __, args: unknown[]) =>
        load().then((loaded) =>
          (
            path.reduce<unknown>((object, key) => (object as Record<string, unknown>)[key], loaded.api) as (
              ...args: unknown[]
            ) => unknown
          )(...args),
        ),
    })
  const get = () => {
    greet()
    return later([])
  }
  Object.defineProperty(window, "jocode", { configurable: true, get })
  Object.defineProperty(window, "opencode", { configurable: true, get })
  console.log("Type jocode to use JoCode site tools from DevTools.")
  if (matchMedia("(hover: none) and (pointer: coarse)").matches || localStorage.getItem(liteQuitKey)) return
  void import("@textjs/core/experimental").then((textjs) =>
    textjs.onConsoleIntent(
      // Settings › Other › Console API removes both globals when it is turned off, and Lite may have
      // been started by hand and quit since this page loaded. If Lite can't load, the greeting shows.
      (event) =>
        Object.hasOwn(window, "jocode") &&
        !localStorage.getItem(liteQuitKey) &&
        void load().then((loaded) => loaded.startLite(event.reason).catch(greet)),
      { engageSelector: false },
    ),
    () => undefined,
  )
}
