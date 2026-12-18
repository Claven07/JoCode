import { Button } from "@opencode/ui/button"
import { useDialog } from "@opencode/ui/context/dialog"
import { Icon } from "@opencode/ui/icon"
import { For, Show } from "solid-js"
import { useProviders } from "@/providers/catalog/providers"
import { useIntegrations } from "@/providers/catalog/integrations"
import { ProviderModelIcon } from "@/providers/models/provider-group"
import { useLanguage } from "@/runtime/i18n/language"
import { Persist, persisted } from "@/runtime/persistence/storage"
import { useSettingsDialog } from "@/settings/command"
import { ProviderTipSchema } from "./tip"

const DISMISSAL_DURATION_MS = 30 * 24 * 60 * 60 * 1000
const QUICK_CONNECT_LIMIT = 4

export type OnboardingStatus = {
  readonly visible: boolean
  readonly canDismiss: boolean
  readonly hasModels: boolean
}

export function selectOnboardingState(input: {
  readonly ready: boolean
  readonly anyConnection: boolean | undefined
  readonly modelCount: number
  readonly dismissedAt: number
  readonly now?: number
}): OnboardingStatus {
  const hasModels = input.modelCount > 0

  if (!input.ready || input.anyConnection === undefined) {
    return { visible: false, canDismiss: true, hasModels }
  }

  const noModels = !hasModels
  const needsSetup = input.anyConnection === false || noModels

  if (!needsSetup) return { visible: false, canDismiss: true, hasModels }

  if (noModels) return { visible: true, canDismiss: false, hasModels: false }

  const dismissedRecently = (input.now ?? Date.now()) - input.dismissedAt < DISMISSAL_DURATION_MS

  return { visible: !dismissedRecently, canDismiss: true, hasModels }
}

export function ProviderOnboardingCard(props: {
  directory?: string
  defaultLocation?: boolean
  onConnected?: (provider: string) => void
}) {
  const language = useLanguage()
  const dialog = useDialog()
  const openProviderSettings = useSettingsDialog("providers")
  const providers = useProviders(() => props.directory)
  const integrations = useIntegrations(() => props.directory)

  const [tipState, setTipState, , tipReady] = persisted(Persist.global("new-session.provider-tip"), ProviderTipSchema, {
    dismissedAt: 0,
  })

  const usableModelCount = () =>
    providers.connected().reduce(
      (sum, provider) => sum + Object.values(provider.models).filter((model) => model.status !== "deprecated").length,
      0,
    )

  const status = () =>
    selectOnboardingState({
      ready: tipReady() && providers.ready() && integrations.ready(),
      anyConnection: providers.anyConnection(),
      modelCount: usableModelCount(),
      dismissedAt: tipState.dismissedAt,
    })

  const quickProviders = () => {
    const connectedIds = new Set(
      integrations
        .list()
        .filter((item) => item.connections.length > 0)
        .map((item) => item.id),
    )

    return providers
      .popular()
      .filter((provider) => provider.id !== "opencode" && !connectedIds.has(provider.id))
      .slice(0, QUICK_CONNECT_LIMIT)
  }

  const openConnect = (providerID?: string) => {
    void import("@/providers/connect/dialog").then(({ DialogConnectProvider, useProviderConnectController }) => {
      const controller = useProviderConnectController()
      controller.select(providerID)
      void dialog.show(() => (
        <DialogConnectProvider
          controller={controller}
          directory={props.directory}
          defaultLocation={props.defaultLocation ?? props.directory === undefined}
          onConnected={props.onConnected}
        />
      ))
    })
  }

  return (
    <Show when={status().visible}>
      <section
        data-component="provider-onboarding-card"
        aria-label={language.t(status().hasModels ? "provider.onboarding.title" : "provider.onboarding.requiredTitle")}
        class="mt-4 flex flex-col gap-3 rounded-[10px] border border-v2-border-border-base bg-v2-background-bg-layer-01 px-4 py-3.5 shadow-[var(--v2-elevation-raised)]"
      >
        <div class="flex items-start justify-between gap-3">
          <div class="flex min-w-0 items-start gap-2.5">
            <div class="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-md border border-v2-border-border-muted bg-v2-background-bg-layer-02 text-v2-icon-icon-base">
              <Icon name="key" size="small" />
            </div>
            <div class="flex min-w-0 flex-col gap-1">
              <h2 class="text-[13px] font-[530] leading-5 tracking-[-0.04px] text-v2-text-text-base">
                {language.t(status().hasModels ? "provider.onboarding.title" : "provider.onboarding.requiredTitle")}
              </h2>
              <p class="text-[12px] leading-[18px] text-v2-text-text-muted">
                {language.t("provider.onboarding.description")}
              </p>
            </div>
          </div>
          <Show when={status().canDismiss}>
            <button
              type="button"
              data-action="provider-onboarding-dismiss"
              aria-label={language.t("provider.onboarding.dismiss")}
              class="flex size-6 shrink-0 items-center justify-center rounded-[4px] text-v2-icon-icon-faint hover:bg-v2-overlay-simple-overlay-hover hover:text-v2-text-text-base"
              onClick={() => setTipState("dismissedAt", Date.now())}
            >
              <Icon name="close" size="small" />
            </button>
          </Show>
        </div>

        <Show when={quickProviders().length > 0}>
          <div class="flex flex-wrap items-center gap-1.5">
            <For each={quickProviders()}>
              {(provider) => (
                <button
                  type="button"
                  data-action="provider-onboarding-quick"
                  data-provider-id={provider.id}
                  class="inline-flex h-7 items-center gap-1.5 rounded-md border border-v2-border-border-muted bg-v2-background-bg-layer-02 px-2.5 text-[12px] font-[500] text-v2-text-text-base transition-colors hover:border-v2-border-border-strong hover:bg-v2-background-bg-layer-03"
                  onClick={() => openConnect(provider.id)}
                >
                  <ProviderModelIcon provider={provider} class="size-3.5 shrink-0 text-v2-icon-icon-base" />
                  <span>{provider.name}</span>
                </button>
              )}
            </For>
          </div>
        </Show>

        <div class="flex flex-wrap items-center gap-2 pt-0.5">
          <Button
            type="button"
            variant="primary"
            size="small"
            icon="plus"
            data-action="provider-onboarding-connect"
            onClick={() => openConnect()}
          >
            {language.t("provider.onboarding.connectProvider")}
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="small"
            data-action="provider-onboarding-settings"
            onClick={openProviderSettings}
          >
            {language.t("provider.onboarding.openSettings")}
          </Button>
        </div>
      </section>
    </Show>
  )
}
