import { DialogBody, DialogTitle } from "@opencode/ui/dialog"
import { SearchHighlight, SearchList } from "@opencode/ui/search-list"
import { createEffect, createMemo, createSignal, For, on, Show } from "solid-js"
import { matchesModelSearch } from "@/providers/models/search"
import { useLanguage } from "@/runtime/i18n/language"
import { modelKey } from "./controller"
import { RemoteServerLabel } from "./remote"
import "@/shell/commands/dialog.css"
import "@/providers/models/select-dialog.css"

export type ConnectionModel = {
  id: string
  name: string
  providerID: string
  limit?: { context?: number }
  capabilities?: {
    reasoning?: boolean
    toolcall?: boolean
    input?: readonly string[] | { image?: boolean }
  }
}

type ConnectionGroup = { provider: { id: string; name: string }; models: ConnectionModel[] }

type Row = { id: string; model: ConnectionModel; provider: ConnectionGroup["provider"] }

export function formatContextLimit(context: number | undefined): string | undefined {
  if (!context || !Number.isFinite(context) || context <= 0) return undefined
  if (context >= 1_000_000) {
    const millions = context / 1_000_000
    return `${Number.isInteger(millions) ? millions : millions.toFixed(1)}M`
  }
  if (context >= 1_000) return `${Math.round(context / 1_000)}K`
  return String(context)
}

export function connectedModelMetadataTags(
  model: ConnectionModel,
  labels: {
    readonly context: (limit: string) => string
    readonly tools: string
    readonly reasoning: string
    readonly vision: string
  },
): string[] {
  const tags: string[] = []
  const ctx = formatContextLimit(model.limit?.context)
  if (ctx) tags.push(labels.context(ctx))
  if (model.capabilities?.toolcall) tags.push(labels.tools)
  if (model.capabilities?.reasoning) tags.push(labels.reasoning)
  const input = model.capabilities?.input
  if (Array.isArray(input) ? input.includes("image") : input && "image" in input && input.image) {
    tags.push(labels.vision)
  }
  return tags
}

/**
 * The model picker's search and rows, over only the models a new connection brought. It needs no composer: choosing a
 * model hands it back, and the connect dialog decides whether it goes to the caller's session or a new one.
 */
export function ConnectedModelPicker(props: {
  providerName: string
  /** The remote server a Console sign-in is stored on. */
  server?: string
  groups: ConnectionGroup[]
  hasDefaultModel?: boolean
  onSelect: (model: ConnectionModel, options?: { setDefault?: boolean }) => void
}) {
  const language = useLanguage()
  const [query, setQuery] = createSignal("")
  const [makeDefault, setMakeDefault] = createSignal(!(props.hasDefaultModel ?? false))

  createEffect(
    on(
      () => props.hasDefaultModel,
      (configured) => {
        if (configured !== undefined) setMakeDefault(!configured)
      },
    ),
  )

  const metadataTags = (model: ConnectionModel) =>
    connectedModelMetadataTags(model, {
      context: (limit) => language.t("provider.connect.models.context", { limit }),
      tools: language.t("provider.connect.models.tools"),
      reasoning: language.t("provider.connect.models.reasoning"),
      vision: language.t("provider.connect.models.vision"),
    })

  const rows = createMemo(() => {
    const search = query().trim()

    return props.groups.flatMap((group) =>
      group.models.flatMap((model): Row[] =>
        !search || matchesModelSearch(search, [model.name, model.id, group.provider.name])
          ? [{ id: modelKey(model), model, provider: group.provider }]
          : [],
      ),
    )
  })

  return (
    <>
      <div class="sr-only">
        <DialogTitle>{language.t("provider.connect.models.title", { provider: props.providerName })}</DialogTitle>
      </div>
      <DialogBody class="command-palette-body">
        <SearchList
          topFade={false}
          // Without the picker's check column, the search icon, section headers and names share one inset.
          class={[
            "[&_[data-slot=text-input-v2-leading-icon]]:ms-0.5 [&_[data-slot=search-list-row]]:!ps-2.5 [&_[data-slot=search-list-header]]:!ps-4",
            props.groups.length > 1 ? "" : "[&_[data-slot=search-list-results]]:!pt-1.5",
          ].join(" ")}
          query={query()}
          onQuery={setQuery}
          trailing={<Show when={props.server}>{(server) => <RemoteServerLabel server={server()} class="me-2" />}</Show>}
          placeholder={language.t("provider.connect.models.search", { provider: props.providerName })}
          label={language.t("provider.connect.models.list", { provider: props.providerName })}
          items={rows()}
          key={(row) => row.id}
          // One provider needs no header; a Console workspace or a multi-provider plan names each one.
          section={props.groups.length > 1 ? (row) => row.provider.id : undefined}
          header={
            props.groups.length > 1
              ? (row) => (
                  <span data-slot="model-dialog-header-label" class="flex min-w-0 items-center gap-1.5">
                    <span class="min-w-0 truncate">{row.provider.name}</span>
                  </span>
                )
              : undefined
          }
          empty={language.t("dialog.model.empty")}
          onSelect={(row) => props.onSelect(row.model, { setDefault: makeDefault() })}
        >
          {(row, attrs) => {
            const tags = () => metadataTags(row().model)

            return (
              <button type="button" {...attrs} data-option-key={row().id}>
                <span data-slot="model-dialog-name" class="min-w-0 flex-1">
                  <span class="min-w-0 truncate">
                    <SearchHighlight text={row().model.name} />
                  </span>
                </span>
                <Show when={tags().length > 0}>
                  <span class="ms-2 flex shrink-0 items-center gap-1.5 text-[11px] font-[440] text-v2-text-text-faint">
                    <For each={tags()}>
                      {(tag) => (
                        <span class="rounded-[4px] border border-v2-border-border-muted bg-v2-background-bg-layer-02 px-1.5 py-0.5 leading-none">
                          {tag}
                        </span>
                      )}
                    </For>
                  </span>
                </Show>
              </button>
            )
          }}
        </SearchList>
        <div class="flex flex-wrap items-center justify-between gap-2 border-t border-v2-border-border-muted px-4 py-2.5 text-[12px] text-v2-text-text-muted">
          <label class="inline-flex cursor-pointer items-center gap-2 select-none text-v2-text-text-base">
            <input
              type="checkbox"
              data-action="connected-model-set-default"
              class="size-3.5 rounded border-v2-border-border-strong accent-v2-accent-brand"
              checked={makeDefault()}
              onChange={(event) => setMakeDefault(event.currentTarget.checked)}
            />
            <span>{language.t("provider.connect.models.setDefault")}</span>
          </label>
          <span class="text-v2-text-text-faint">{language.t("provider.connect.models.description")}</span>
        </div>
      </DialogBody>
    </>
  )
}
