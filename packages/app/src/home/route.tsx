import { useNavigate } from "@solidjs/router"
import { onMount, Show } from "solid-js"
import { useLayout } from "@/shell/state/layout"
import { useSettings } from "@/settings/model"
import { useProjectNavigation } from "@/shell/project-navigation"
import { ServerConnection } from "@/runtime/server/registry"
import { ProjectLanding } from "./projects/landing"
import { createHomeController } from "./model"
import { createHomeProjectsController } from "./projects/controller"
import { createHomeSessionSearchController } from "./sessions/search"
import { createHomeSessionsController } from "./sessions/controller"
import { HomeView } from "./view"
import { HomeLaunchpadLiveBridge } from "./live-composer"

export function Home() {
  const settings = useSettings()

  const projectNavigation = useProjectNavigation()

  return (
    <Show when={settings.ready()}>
      <Show when={projectNavigation()} fallback={<HomeOverview />}>
        <ProjectLanding />
      </Show>
    </Show>
  )
}

function HomeOverview() {
  const layout = useLayout()
  const settings = useSettings()
  const home = createHomeController()
  const navigate = useNavigate()

  const projects = createHomeProjectsController(home, {
    automations: { open: () => navigate("/automations") },
  })

  const sessions = createHomeSessionsController(home)
  const search = createHomeSessionSearchController(home, sessions, settings.appearance.homeSearch)

  onMount(() => {
    // Without a search dialog, Home's search field starts focused.
    if (layout.home.searchFocus.take() || settings.appearance.homeSearch()) search.query.focus()
  })

  return (
    <HomeView
      projects={projects}
      sessions={sessions}
      search={search}
      searchInline={settings.appearance.homeSearch()}
      // The sidebar already lists sessions in side tabs, List and Sessions, so Home drops its project column and picks
      // the project from the search field instead. Top tabs have no sidebar and keep Home's column.
      projectScope={settings.appearance.homeSearch() && settings.appearance.tabLayout() === "vertical"}
      renderComposer={(conn, project, selectDirectory) => (
        <HomeLaunchpadLiveBridge
          conn={conn}
          project={project}
          onSelectProject={(directory, serverKey) => {
            if (ServerConnection.key(conn) === serverKey) selectDirectory(directory)
          }}
        />
      )}
    />
  )
}
