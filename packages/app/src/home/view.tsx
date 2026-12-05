import { ScrollView } from "@opencode/ui/scroll-view"
import { createMediaQuery } from "@solid-primitives/media"
import { createMemo, Show, type JSX } from "solid-js"
import type { LocalProject } from "@/shell/state/layout"
import { ServerConnection } from "@/runtime/server/registry"
import { CollapsedSidebarToggleSpace } from "@/shell/sidebar-toggle"
import { pathKey } from "@/workspaces/path-key"
import { createHomeProjectsController } from "./projects/controller"
import { HomeUtilityNav } from "./projects/view"
import { HomeProjects } from "./projects/region"
import { createHomeScrollController } from "./scroll"
import { createHomeSessionSearchController } from "./sessions/search"
import { createHomeSessionsController } from "./sessions/controller"
import { HomeSessions } from "./sessions/region"
import { HomeLaunchpadBrand, HomeLaunchpadHero } from "./launchpad"

export function HomeView(props: {
  projects: ReturnType<typeof createHomeProjectsController>
  sessions: ReturnType<typeof createHomeSessionsController>
  search: ReturnType<typeof createHomeSessionSearchController>
  /** The navigation prototype's project picker, at the end of the search field in place of the projects column. */
  projectScope?: boolean
  /** Search filters the list in place rather than opening a results panel. */
  searchInline?: boolean
  providerTipSlot?: JSX.Element
  renderComposer?: (
    server: ServerConnection.Any,
    project: LocalProject,
    selectDirectory: (directory: string) => void,
  ) => JSX.Element
}) {
  const mobile = createMediaQuery("(max-width: 767px)")
  // Between md and lg the projects column has no room beside the sessions, so the picker moves into the search field.
  const tablet = createMediaQuery("(min-width: 768px) and (max-width: 1023px)")
  const scoped = () => props.projectScope || tablet()

  const scroll = createHomeScrollController(props.search.result.groups)

  const focusedServer = createMemo(() => {
    const key = props.projects.selection.value().server
    const listed = props.projects.server.list()

    return listed.find((item) => ServerConnection.key(item) === key) ?? listed[0]
  })

  const focusedServerHealth = createMemo(() => {
    const item = focusedServer()

    return item ? props.projects.server.health(item) : undefined
  })

  const focusedServerLabel = createMemo(() => {
    const item = focusedServer()

    return item ? props.projects.server.label(item) : undefined
  })

  return (
    <div
      data-slot="home-panel"
      class={`
        mx-[var(--shell-inline-inset,8px)] mb-[var(--shell-bottom-inset,8px)] mt-[var(--shell-top-inset,8px)] flex min-h-0 flex-1 flex-col self-stretch overflow-hidden rounded-[10px]
        bg-v2-background-bg-base shadow-[var(--v2-elevation-raised)]
      `}
    >
      <Show when={mobile() || scoped()}>
        <div
          data-slot="home-launchpad-topbar"
          class="relative z-40 flex min-h-12 shrink-0 items-center justify-between gap-2 border-b border-v2-border-border-muted/70 px-3 py-2 sm:px-4"
        >
          <div class="flex min-w-0 items-center gap-2">
            <CollapsedSidebarToggleSpace start={20} class="lg:hidden" />
            <HomeLaunchpadBrand />
          </div>
          <div class="flex min-w-0 items-center gap-1.5">
            <Show when={mobile() && !props.projectScope}>
              <div class="w-40 min-w-0 sm:w-48">
                <HomeProjects projects={props.projects} scroll={scroll} dropdown />
              </div>
            </Show>
            <HomeUtilityNav
              compact
              class="flex"
              onOpenSettings={props.projects.utility.settings}
              onOpenHelp={props.projects.utility.help}
              automations={props.projects.utility.automations}
              language={props.projects.copy.language}
            />
          </div>
        </div>
      </Show>
      <div class="relative flex min-h-0 flex-1 flex-col">
        <ScrollView
          class="isolate min-h-0 flex-1 [container-type:size]"
          thumbContainer={scroll.viewport.thumbTrack()}
          thumbHoverTarget={scroll.viewport.hoverTarget()}
          viewportRef={scroll.viewport.setViewport}
          onScroll={(event) => scroll.viewport.update(event.currentTarget.scrollTop)}
        >
          <div
            class={
              scoped()
                ? "mx-auto grid min-h-full w-full max-w-[768px] grid-rows-[minmax(0,1fr)] px-4 lg:px-6"
                : `
            mx-auto grid min-h-full w-full max-w-[1068px] grid-rows-[auto_minmax(0,1fr)] gap-4 px-4
            max-md:grid-rows-[minmax(0,1fr)] lg:grid-cols-[248px_minmax(0,740px)] lg:grid-rows-1 lg:gap-8 lg:px-6
          `
            }
          >
            <Show when={!mobile() && !scoped()}>
              <HomeProjects projects={props.projects} scroll={scroll} />
            </Show>
            <HomeSessions
              sessions={props.sessions}
              search={props.search}
              scroll={scroll}
              serverLabel={focusedServerLabel()}
              serverUrl={(() => {
                const item = focusedServer()
                return item?.type === "http" ? item.http.url : undefined
              })()}
              onOpenSettings={props.projects.utility.settings}
              onAuthenticateServer={() => {
                const item = focusedServer()
                if (item) props.projects.server.authenticate(item)
              }}
              hero={
                <HomeLaunchpadHero
                  language={props.projects.copy.language}
                  server={focusedServer()}
                  serverLabel={focusedServerLabel()}
                  health={focusedServerHealth()}
                  project={props.projects.project.newSession()}
                  projectCount={props.projects.project.list().length}
                  listStatus={props.sessions.data.listView().status}
                  onChooseProject={props.projects.project.choose}
                  onSelectProject={(server, directory) => {
                    const current = props.projects.selection.value().directory
                    if (current && pathKey(current) === pathKey(directory)) return
                    if (current) props.projects.project.select(server, directory)
                  }}
                  renderComposer={props.renderComposer}
                />
              }
              searchScope={
                scoped() ? (
                  <HomeProjects
                    projects={props.projects}
                    dropdown
                    scope
                    // A pick from the column clears the search by pressing outside it, but this picker is inside the
                    // field. Inline search filters the list in place, so the query carries over to the new project.
                    onPick={props.searchInline ? undefined : props.search.query.close}
                  />
                ) : undefined
              }
              searchInline={props.searchInline}
            />
          </div>
        </ScrollView>
        {props.providerTipSlot}
      </div>
    </div>
  )
}
