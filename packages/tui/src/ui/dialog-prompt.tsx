import { TextareaRenderable } from "@opentui/core"
import { Keymap } from "../context/keymap"
import { useTheme } from "../context/theme"
import { DialogButtons, DialogFooter, DialogHeader, DialogLayout, useDialog, type DialogSize } from "./dialog"
import { Show, createEffect, createSignal, onMount, type JSX } from "solid-js"
import { Spinner } from "../component/spinner"
import { useCursorStyle, useNewDesigns } from "../config"
import { useRenderer } from "@opentui/solid"

export type DialogPromptAction = {
  title: string
  /** Keymap command id, bound while the prompt input is focused and shown in the footer. */
  command: string
  /** Keymap command title, e.g. for help listings. Defaults to `title`. */
  commandTitle?: string
  onTrigger: (prompt: { setValue: (value: string) => void }) => void
}

const MASK_CHAR = "•"

export type DialogPromptProps = {
  title: string
  size?: DialogSize
  /** Muted line below the title, under the "new-designs" experiment. */
  subtitle?: string
  description?: () => JSX.Element
  placeholder?: string
  value?: string
  masked?: boolean
  busy?: boolean
  busyText?: string
  actions?: DialogPromptAction[]
  onConfirm?: (value: string) => void
  onCancel?: () => void
}

export function DialogPrompt(props: DialogPromptProps) {
  const dialog = useDialog()
  const renderer = useRenderer()
  const theme = useTheme().surface("dialog")
  const cursorStyle = useCursorStyle()
  const newDesigns = useNewDesigns()
  const [textareaTarget, setTextareaTarget] = createSignal<TextareaRenderable>()
  const [revealed, setRevealed] = createSignal(false)
  let secretValue = props.value ?? ""
  let syncingMask = false
  let textarea: TextareaRenderable

  function currentValue() {
    if (props.masked && !revealed()) return secretValue
    return textarea.plainText
  }

  function applyMaskText(text: string, cursor: number) {
    if (!textarea || textarea.isDestroyed) return
    syncingMask = true
    try {
      textarea.setText(text)
      textarea.cursorOffset = Math.max(0, Math.min(text.length, cursor))
    } finally {
      syncingMask = false
    }
  }

  function handleContentChange() {
    if (!props.masked || revealed() || syncingMask || !textarea || textarea.isDestroyed) return
    const displayed = textarea.plainText
    const expected = MASK_CHAR.repeat(secretValue.length)
    if (displayed === expected) return

    const prevLen = secretValue.length
    if (displayed === MASK_CHAR.repeat(displayed.length) && displayed.length < prevLen) {
      const deleted = prevLen - displayed.length
      const start = Math.max(0, Math.min(prevLen - deleted, textarea.cursorOffset))
      secretValue = secretValue.slice(0, start) + secretValue.slice(start + deleted)
      return
    }

    const minLen = Math.min(displayed.length, prevLen)
    let prefix = 0
    while (prefix < minLen && displayed[prefix] === MASK_CHAR) prefix++
    let suffix = 0
    while (suffix < minLen - prefix && displayed[displayed.length - 1 - suffix] === MASK_CHAR) suffix++
    const inserted = displayed.slice(prefix, displayed.length - suffix)
    secretValue = secretValue.slice(0, prefix) + inserted + secretValue.slice(prevLen - suffix)
    applyMaskText(MASK_CHAR.repeat(secretValue.length), prefix + inserted.length)
  }

  function toggleReveal() {
    if (!props.masked || !textarea || textarea.isDestroyed) return
    const cursor = textarea.cursorOffset
    if (revealed()) {
      secretValue = textarea.plainText
      setRevealed(false)
      applyMaskText(MASK_CHAR.repeat(secretValue.length), cursor)
      return
    }
    setRevealed(true)
    applyMaskText(secretValue, cursor)
  }

  function confirm() {
    if (props.busy) return
    props.onConfirm?.(currentValue())
  }

  const handle = {
    setValue(value: string) {
      secretValue = value
      textarea.setText(props.masked && !revealed() ? MASK_CHAR.repeat(value.length) : value)
      textarea.gotoLineEnd()
    },
  }

  const allActions = () => [
    ...(props.actions ?? []),
    ...(props.masked
      ? [
          {
            title: revealed() ? "hide key" : "show key",
            command: "dialog.prompt.toggle_mask",
            onTrigger: toggleReveal,
          } satisfies DialogPromptAction,
        ]
      : []),
  ]

  const extraActions = () =>
    allActions().map((action) => ({
      title: action.title,
      command: action.command,
      disabled: props.busy,
      onTrigger: () => action.onTrigger(handle),
    }))

  Keymap.createLayer(() => ({
    mode: "modal",
    target: textareaTarget,
    enabled: textareaTarget() !== undefined && !props.busy,
    // Dialog form semantics must win over the global managed textarea input layer.
    priority: 1,
    commands: [
      {
        id: "dialog.prompt.submit",
        title: "Submit dialog prompt",
        group: "Dialog",
        run: confirm,
      },
      ...allActions().map((action) => ({
        id: action.command,
        title: action.commandTitle ?? action.title,
        group: "Dialog",
        run: () => action.onTrigger(handle),
      })),
    ],
  }))

  Keymap.createLayer(() => ({
    mode: "modal",
    enabled: props.onCancel !== undefined,
    priority: 1,
    commands: [
      {
        bind: "escape",
        title: "Back",
        group: "Dialog",
        run: () => {
          if (renderer.getSelection()) {
            renderer.clearSelection()
            return
          }
          if (!props.busy) props.onCancel?.()
        },
      },
    ],
  }))

  onMount(() => {
    dialog.setSize(props.size ?? "medium")
    setTimeout(() => {
      if (!textarea || textarea.isDestroyed) return
      if (props.busy) return
      textarea.focus()
    }, 1)
    textarea.gotoLineEnd()
  })

  createEffect(() => {
    if (!textarea || textarea.isDestroyed) return
    const traits = props.busy
      ? {
          suspend: true,
          status: "BUSY",
        }
      : {}
    textarea.traits = traits
    if (props.busy) {
      textarea.blur()
      return
    }
    textarea.focus()
  })

  return (
    <DialogLayout
      header={
        <DialogHeader
          title={props.title}
          description={props.subtitle}
          onClose={() => {
            if (!props.busy) (props.onCancel ?? dialog.clear)()
          }}
        />
      }
      buttons={
        newDesigns() ? (
          <DialogButtons buttons={[{ label: "Submit", run: confirm }]} active={0} hints={extraActions()} />
        ) : undefined
      }
      legacyFooter={
        <Show when={!props.busy} fallback={<text fg={theme.text.muted}>processing…</text>}>
          <DialogFooter
            actions={{
              secondary: [{ title: "submit", command: "dialog.prompt.submit", onTrigger: confirm }, ...extraActions()],
            }}
          />
        </Show>
      }
    >
      <box gap={1}>
        {props.description?.()}
        <textarea
          height={1}
          wrapMode="none"
          ref={(val: TextareaRenderable) => {
            textarea = val
            setTextareaTarget(val)
          }}
          initialValue={props.masked && !revealed() ? MASK_CHAR.repeat((props.value ?? "").length) : props.value}
          onContentChange={handleContentChange}
          placeholder={props.placeholder ?? "Enter text"}
          placeholderColor={theme.text.muted}
          textColor={props.busy ? theme.text.formfield.disabled : theme.text.formfield.base}
          focusedTextColor={props.busy ? theme.text.formfield.disabled : theme.text.formfield.base}
          cursorColor={props.busy ? theme.background.formfield.disabled : theme.text.base}
          cursorStyle={cursorStyle()}
        />
        <Show when={props.busy}>
          <Spinner color={theme.text.muted}>{props.busyText ?? "Working…"}</Spinner>
        </Show>
      </box>
    </DialogLayout>
  )
}
