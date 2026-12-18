import { createMemo, Show } from "solid-js"
import { providerErrorRecoveryHint } from "@opencode/util/provider-error"
import { redactSecrets } from "@opencode/util/redact"
import { Card } from "@opencode/ui/card"
import { Icon } from "@opencode/ui/icon"
import { LinkedText } from "./linked-text"

export function SessionErrorMessage(props: { message: string; links?: boolean }) {
  const content = createMemo(() => {
    // Only a colon before the first URL ends a title, so a scheme or port never splits a URL.
    const url = props.message.search(/https?:\/\//)
    const separator = props.message.slice(0, url === -1 ? undefined : url).indexOf(":")

    if (separator === -1) return { detail: props.message }

    return {
      title: props.message.slice(0, separator + 1),
      detail: props.message.slice(separator + 1),
    }
  })

  return (
    <>
      <Show when={content().title}>{(title) => <strong class="font-[530]">{title()}</strong>}</Show>
      <Show when={props.links} fallback={content().detail}>
        <LinkedText text={content().detail} />
      </Show>
    </>
  )
}

export function SessionError(props: { message: string }) {
  const safeMessage = createMemo(() => redactSecrets(props.message))
  const recoveryHint = createMemo(() => {
    const hint = providerErrorRecoveryHint({ message: safeMessage() })
    if (!hint) return undefined
    const normalized = safeMessage().toLowerCase()
    const keyPhrase = hint.slice(0, 24).toLowerCase()
    return normalized.includes(keyPhrase) ? undefined : hint
  })

  return (
    <Card variant="error" class="error-card" data-kind="session-error-card">
      <div class="flex w-full min-w-0 items-start gap-2">
        <Icon name="outline-hexagonal-warning" class="shrink-0 text-v2-state-fg-danger" />
        <div class="min-w-0">
          <SessionErrorMessage message={safeMessage()} links />
          <Show when={recoveryHint()}>
            {(hint) => (
              <p data-slot="session-error-hint" class="mt-1 text-[12px] leading-4 text-v2-text-text-muted">
                {hint()}
              </p>
            )}
          </Show>
        </div>
      </div>
    </Card>
  )
}
