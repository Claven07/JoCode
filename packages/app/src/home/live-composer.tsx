import { createEffect, createMemo, ErrorBoundary, on, Show } from "solid-js"
import { createStore } from "solid-js/store"
import { CommentsProvider } from "@/composer/comments"
import { Composer } from "@/composer/composer"
import { ComposerDropzone } from "@/composer/dropzone"
import { createComposerModel } from "@/composer/model"
import { ComposerPersistenceProvider, useComposerState } from "@/composer/persistence"
import { useComposerCommands } from "@/composer/commands"
import { createNewSessionComposerAdapter, createNewSessionStartStore } from "@/new-session/composer-adapter"
import { useNewSessionCommands } from "@/new-session/commands"
import { useNewSessionLocationDialog } from "@/new-session/location/dialog"
import { createDraftMcpControls } from "@/new-session/mcp"
import { createPromptProjectController } from "@/new-session/project/selector"
import { NewSessionLocation, WorkspaceOnboardingSchema } from "@/new-session/view"
import { createNewSessionWorkspaceController } from "@/new-session/workspace/controller"
import { ModelsProvider } from "@/providers/models/models"
import { Persist, persisted } from "@/runtime/persistence/storage"
import { ServerProvider, useServer } from "@/runtime/server/current"
import { ServerConnection, useServers } from "@/runtime/server/registry"
import { SessionUIProvider } from "@/shell/routes/session-ui-provider"
import type { LocalProject } from "@/shell/state/layout"
import { useTabs } from "@/shell/tabs/tabs"
import { FileProvider } from "@/workspaces/files/model"
import { LocationProvider } from "@/workspaces/location"
import { uuid } from "@opencode/util/uuid"

export function HomeLaunchpadLiveBridge(props: {
  conn: ServerConnection.Any
  project: LocalProject
  onSelectProject: (directory: string, serverKey: string) => void
}) {
  const servers = useServers()
  const [target, setTarget] = createStore<{
    serverKey: string
    directory: string
    worktree?: string
    branch?: string
  }>({
    serverKey: ServerConnection.key(props.conn),
    directory: props.project.worktree,
  })

  createEffect(
    on(
      () => [ServerConnection.key(props.conn), props.project.worktree] as const,
      ([serverKey, directory]) => {
        setTarget({ serverKey, directory, worktree: undefined, branch: undefined })
      },
      { defer: true },
    ),
  )

  const activeConn = createMemo(
    () => servers.list.find((item) => ServerConnection.key(item) === target.serverKey) ?? props.conn,
  )

  return (
    <ErrorBoundary fallback={() => null}>
      <Show when={`${ServerConnection.key(activeConn())}\0${target.directory}`} keyed>
        <ServerProvider conn={activeConn()}>
          <ModelsProvider directory={target.directory}>
            <LocationProvider directory={target.directory}>
              <SessionUIProvider directory={target.directory} server={ServerConnection.key(activeConn())}>
                <FileProvider>
                  <ComposerPersistenceProvider>
                    <CommentsProvider>
                      <HomeLaunchpadComposerInner
                        directory={target.directory}
                        worktree={target.worktree}
                        branch={target.branch}
                        onWorktreeChange={(worktree) => setTarget("worktree", worktree)}
                        onBranchChange={(branch) => setTarget("branch", branch)}
                        onSelectProject={(directory, serverKey, worktree) => {
                          setTarget({ serverKey, directory, worktree, branch: undefined })
                          props.onSelectProject(directory, serverKey)
                        }}
                      />
                    </CommentsProvider>
                  </ComposerPersistenceProvider>
                </FileProvider>
              </SessionUIProvider>
            </LocationProvider>
          </ModelsProvider>
        </ServerProvider>
      </Show>
    </ErrorBoundary>
  )
}

function HomeLaunchpadComposerInner(props: {
  directory: string
  worktree?: string
  branch?: string
  onWorktreeChange: (worktree?: string) => void
  onBranchChange: (branch?: string) => void
  onSelectProject: (directory: string, serverKey: string, worktree?: string) => void
}) {
  const server = useServer()
  const tabs = useTabs()
  const persistence = useComposerState()
  const draftID = createMemo(() => {
    void props.directory

    return uuid()
  })

  const [onboarding, setOnboarding, , onboardingReady] = persisted(
    Persist.global("workspace-onboarding"),
    WorkspaceOnboardingSchema,
    { used: false },
  )

  const workspace = createNewSessionWorkspaceController({
    selectedWorktree: () => props.worktree,
    selectedBranch: () => props.branch,
    setSelectedWorktree: props.onWorktreeChange,
    setSelectedBranch: props.onBranchChange,
  })

  const start = createNewSessionStartStore()

  const mcp = createDraftMcpControls({
    draftID: draftID(),
    worktree: workspace.selection.value,
    preparing: () => start.view().preparingMcp,
  })

  const composer = createNewSessionComposerAdapter({
    draftID: draftID(),
    worktree: workspace.selection.value,
    root: workspace.project.root,
    branch: workspace.bar.branch,
    submitted: () => {
      workspace.selection.remember()
      persistence.reset()
    },
    mcp,
    start,
    preserveDraft: true,
    onSelectProject: props.onSelectProject,
    beforeStart: () => {
      const worktreeValue = workspace.selection.value()
      tabs.stageDraft({
        draftID: draftID(),
        server: server.key,
        directory: workspace.project.root(),
        worktree: worktreeValue === "main" ? undefined : worktreeValue,
        branch: workspace.bar.branch(),
        prompt: persistence.current(),
        model: persistence.model.current(),
      })
    },
  })

  const model = createComposerModel(composer.adapter)
  useComposerCommands({ model: composer.model })

  const project = createPromptProjectController({ controls: composer.project })
  const location = useNewSessionLocationDialog({ project, workspace, onDone: model.restoreFocus })

  useNewSessionCommands({
    restoreFocus: model.restoreFocus,
    project: {
      empty: project.empty,
      open: () => location(),
    },
    workspace: {
      enabled: workspace.bar.visible,
      cycle: workspace.selection.cycle,
    },
  })

  const openLocation = (item?: ReturnType<typeof project.selected>) =>
    location({
      project: item,
      onWorkspace: (value) => {
        if (value !== "main") setOnboarding("used", true)
      },
    })

  return (
    <>
      <ComposerDropzone
        active={model.state.drag === "active"}
        input={model.model.selection.current()?.capabilities.input}
      />
      <div class="relative z-10">
        <Composer model={model} />
      </div>
      <Show when={project.selected()}>
        {(selected) => (
          <NewSessionLocation
            project={selected()}
            workspace={workspace}
            onDone={model.restoreFocus}
            onboarding={onboardingReady() && !onboarding.used && workspace.bar.visible()}
            onProjects={() => openLocation()}
            onWorktree={selected().id && selected().vcs === "git" ? () => openLocation(selected()) : undefined}
          />
        )}
      </Show>
    </>
  )
}
