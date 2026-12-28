import { Match, Switch } from "solid-js"
import { Footer } from "./components/footer"
import { Header } from "./components/header"
import { About } from "./pages/about"
import { Docs } from "./pages/docs"
import { GettingStarted } from "./pages/getting-started"
import { Home } from "./pages/home"
import { NotFound } from "./pages/not-found"
import type { PageId } from "./site"

export function App(props: { page: PageId }) {
  return (
    <>
      <a href="#main" class="skip-link">
        Skip to content
      </a>
      <Header page={props.page} />
      <main id="main" tabindex="-1">
        <Switch fallback={<NotFound />}>
          <Match when={props.page === "home"}>
            <Home />
          </Match>
          <Match when={props.page === "docs"}>
            <Docs />
          </Match>
          <Match when={props.page === "getting-started"}>
            <GettingStarted />
          </Match>
          <Match when={props.page === "about"}>
            <About />
          </Match>
        </Switch>
      </main>
      <Footer />
    </>
  )
}
