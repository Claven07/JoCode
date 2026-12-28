import { generateHydrationScript, renderToString } from "solid-js/web"
import { App } from "./app"
import type { PageId } from "./site"

export { pageIds, pages } from "./site"

export function renderPage(page: PageId) {
  return { html: renderToString(() => <App page={page} />), hydrationScript: generateHydrationScript() }
}
