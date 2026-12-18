import { createEffect, createSignal, ErrorBoundary, Match, on, Show, Switch, type JSX } from "solid-js"
import { Button } from "@opencode/ui/button"
import { Mark } from "@opencode/ui/logo"
import { displayName } from "@opencode/ui/project-avatar"
import { useLanguage } from "@/runtime/i18n/language"
import { ProviderOnboardingCard } from "@/providers/connect/onboarding"
import { ServerProvider } from "@/runtime/server/current"
import {
  isServerFailed,
  isServerHealthy,
  isServerIncompatible,
  isServerUnauthorized,
  type ServerHealth,
} from "@/runtime/server/health-machine"
import { ServerConnection } from "@/runtime/server/registry"
import { ServerHealthIndicator } from "@/servers/registry/row"
import type { LocalProject } from "@/shell/state/layout"
import type { HomeSessionsListView } from "./sessions/load-machine"
import "./launchpad.css"

const signInRequired = (server: ServerConnection.Any, health: ServerHealth | undefined) =>
  (server.type === "plugin" && server.status.type === "auth") ||
  (server.type === "http" && isServerUnauthorized(health))

export function HomeLaunchpadBrand(props: { class?: string }) {
  return (
    <div
      data-slot="home-launchpad-brand"
      class={`inline-flex min-w-0 items-center gap-2 select-none ${props.class ?? ""}`}
    >
      <Mark class="h-[18px] w-auto shrink-0" />
      <span class="truncate text-[15px] leading-5 tracking-[-0.02em] text-v2-text-text-base [font-weight:600]">
        JoCode
      </span>
    </div>
  )
}

export type HomeLaunchpadHeroProps = {
  language: ReturnType<typeof useLanguage>
  server: ServerConnection.Any | undefined
  serverLabel: string | undefined
  health: ServerHealth | undefined
  project: LocalProject | undefined
  projectCount: number
  listStatus: HomeSessionsListView["status"]
  onChooseProject: (server: ServerConnection.Any) => void
  onSelectProject: (server: ServerConnection.Any, directory: string) => void
  renderComposer?: (
    server: ServerConnection.Any,
    project: LocalProject,
    selectDirectory: (directory: string) => void,
  ) => JSX.Element
}

export function HomeLaunchpadHero(props: HomeLaunchpadHeroProps) {
  const unavailable = () => props.listStatus === "error" || props.listStatus === "unavailable"
  const healthy = () => !unavailable() && (!props.server || isServerHealthy(props.health))
  const authNeeded = () => !!props.server && signInRequired(props.server, props.health)
  const incompatible = () => isServerIncompatible(props.health)
  const serverUrl = () => (props.server?.type === "http" ? props.server.http.url : undefined)
  const [composerProject, setComposerProject] = createSignal<LocalProject | undefined>(undefined)

  createEffect(
    on(
      () => props.project?.worktree,
      () => setComposerProject(undefined),
    ),
  )

  const displayProject = () => composerProject() ?? props.project

  const headline = () => {
    if (unavailable() || (props.server && isServerFailed(props.health))) {
      if (authNeeded()) return props.language.t("server.status.authentication")

      if (incompatible()) return props.language.t("session.error.incompatible")

      return props.serverLabel ?? props.language.t("home.title")
    }

    if (props.project) return props.language.t("command.session.new")

    if (props.projectCount === 0 && props.listStatus !== "loading") return props.language.t("home.project.add")

    return props.language.t("command.session.new")
  }

  return (
    <header data-slot="home-launchpad-hero" class="flex min-w-0 flex-col pt-5 pb-2 md:pt-8 md:pb-3">
      <div class="flex flex-wrap items-center gap-2">
        <Show
          when={props.server}
          fallback={
            <span
              data-slot="home-launchpad-status"
              class="inline-flex h-6 items-center gap-2 rounded-full border border-v2-border-border-muted bg-v2-background-bg-layer-01 px-2.5 text-[12px] leading-4 text-v2-text-text-muted"
            >
              <span class="size-1.5 shrink-0 rounded-full bg-v2-icon-icon-faint" aria-hidden="true" />
              <span class="truncate">Local workspace</span>
            </span>
          }
        >
          {(server) => (
            <span
              data-slot="home-launchpad-status"
              class="inline-flex h-6 max-w-full items-center gap-2 rounded-full border border-v2-border-border-muted bg-v2-background-bg-layer-01 px-2.5 text-[12px] leading-4 text-v2-text-text-muted"
            >
              <ServerHealthIndicator health={props.health} />
              <bdi class="min-w-0 truncate [font-weight:530] text-v2-text-text-base">
                {props.serverLabel ?? ServerConnection.key(server())}
              </bdi>
              <Show when={healthy() ? displayProject() : undefined}>
                {(project) => (
                  <>
                    <span class="text-v2-text-text-faint" aria-hidden="true">
                      /
                    </span>
                    <bdi class="min-w-0 truncate text-v2-text-text-muted">{displayName(project())}</bdi>
                  </>
                )}
              </Show>
            </span>
          )}
        </Show>
        <Show when={(unavailable() || isServerFailed(props.health)) && serverUrl()}>
          {(url) => (
            <span class="min-w-0 truncate font-mono text-[12px] leading-4 text-v2-text-text-faint">{url()}</span>
          )}
        </Show>
      </div>

      <h1
        data-slot="home-launchpad-title"
        class="mt-3 text-[22px] leading-[28px] tracking-[-0.025em] text-v2-text-text-base [font-weight:600] sm:text-[24px] sm:leading-[30px]"
      >
        {headline()}
      </h1>

      <Switch>
        <Match when={unavailable()}>
          <div class="hidden" aria-hidden="true" />
        </Match>
        <Match when={healthy() && props.server && props.project && props.renderComposer}>
          {(_) => (
            <div data-slot="home-launchpad-composer-shell" class="relative mt-4 flex flex-col gap-1">
              {props.renderComposer!(props.server!, props.project!, (directory) => {
                setComposerProject({
                  worktree: directory,
                  id: "",
                  name: directory.split(/[\\/]/).filter(Boolean).pop(),
                } as LocalProject)
                props.onSelectProject(props.server!, directory)
              })}
            </div>
          )}
        </Match>
        <Match when={healthy() && props.server && props.projectCount === 0 && props.listStatus !== "loading"}>
          <div class="mt-4 flex flex-col items-start justify-between gap-4 rounded-[10px] border border-v2-border-border-base bg-v2-background-bg-layer-01 px-5 py-4 sm:flex-row sm:items-center">
            <div class="flex min-w-0 flex-col gap-1">
              <div class="text-[14px] leading-5 text-v2-text-text-base [font-weight:530]">
                {props.language.t("command.project.open")}
              </div>
              <p class="text-[13px] leading-5 text-v2-text-text-muted">
                {props.language.t("home.sessions.empty.description")}
              </p>
            </div>
            <Button
              data-action="home-add-project-hero"
              variant="primary"
              size="normal"
              icon="folder-add-left"
              onClick={() => props.onChooseProject(props.server!)}
            >
              {props.language.t("home.project.add")}
            </Button>
          </div>
        </Match>
      </Switch>
      <Show when={healthy() && props.server} keyed>
        {(server) => (
          <ErrorBoundary fallback={() => null}>
            <ServerProvider conn={server}>
              <ProviderOnboardingCard defaultLocation />
            </ServerProvider>
          </ErrorBoundary>
        )}
      </Show>
    </header>
  )
}
