import type { ConfigEntry } from "@opencode/client/promise"
import type { useModels } from "@/providers/models/models"
import type { ModelSelection } from "@/providers/models/selection"
import { globalConfigDocuments } from "@/settings/general/controllers"
import {
  createModelSettingController,
  createModelSettingSelection,
  formatConfigModelSelection,
  parseTitleModelRef,
} from "./title-model"

export const parseDefaultModelRef = parseTitleModelRef

export function extractGlobalDefaultModel(entries: readonly ConfigEntry[]) {
  const latest = globalConfigDocuments(entries)
    .flatMap((entry) => (entry.info.model !== undefined ? [entry.info.model] : []))
    .at(-1)

  return formatConfigModelSelection(latest)
}

export function createDefaultModelController() {
  return createModelSettingController({
    extract: extractGlobalDefaultModel,
    write: async (value, sdk) => {
      await sdk.api.experimental.config.update({
        model: value || null,
      })
    },
  })
}

export function createDefaultModelSelection(
  models: Pick<ReturnType<typeof useModels>, "ready" | "listed" | "find" | "favorite" | "setVisibility">,
  controller: Pick<ReturnType<typeof createDefaultModelController>, "current" | "select">,
): ModelSelection {
  return createModelSettingSelection(models, controller)
}
