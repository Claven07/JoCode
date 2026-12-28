import { hydrate, render } from "solid-js/web"
import { App } from "./app"
import { pageFor } from "./site"
import "./styles.css"

const root = document.getElementById("app")
if (root) {
  const page = pageFor(window.location.pathname)
  // Pre-rendered HTML carries its page ID. Hydrate it only when it matches the address; otherwise (the dev server, or a
  // host that answers an unknown path with another page) render from scratch.
  if (root.dataset.page === page) hydrate(() => <App page={page} />, root)
  else {
    root.textContent = ""
    render(() => <App page={page} />, root)
  }
}
