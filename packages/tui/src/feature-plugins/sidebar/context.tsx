import { Plugin } from "@opencode/plugin/tui"
import { createMemo, Show } from "solid-js"
import { contextUsage } from "../../util/session"

const money = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
})

export function SidebarContext(props: { context: Plugin.Context; sessionID: string }) {
  const theme = props.context.theme
  const msg = createMemo(() => props.context.data.session.message.list(props.sessionID))
  const session = createMemo(() => props.context.data.session.get(props.sessionID))
  const cost = createMemo(() => props.context.data.session.cost(props.sessionID))

  const state = createMemo(() =>
    contextUsage(msg(), props.context.data.location.model.list(session()?.location), session()?.revert?.messageID),
  )

  const barColor = (percent: number | undefined) => {
    if (percent !== undefined && percent >= 85) return theme.text.feedback?.error?.base ?? theme.text.base
    if (percent !== undefined && percent >= 65) return theme.text.feedback?.warning?.base ?? theme.text.base
    return theme.hue?.accent?.[400] ?? theme.text.base
  }

  return (
    <Show when={state() || cost() > 0}>
      <box>
        <text fg={theme.text.base}>
          <b>Context</b>
        </text>
        <Show when={state()}>
          {(value) => {
            const pct = value().percent
            const barWidth = 18
            const filled = pct !== undefined ? Math.min(barWidth, Math.max(0, Math.round((pct / 100) * barWidth))) : 0
            return (
              <>
                <Show when={pct !== undefined}>
                  <text wrapMode="none">
                    <span style={{ fg: barColor(pct) }}>{"━".repeat(filled)}</span>
                    <span style={{ fg: theme.border?.base ?? theme.text.muted }}>
                      {"─".repeat(Math.max(0, barWidth - filled))}
                    </span>
                  </text>
                </Show>
                <text fg={theme.text.muted}>{value().tokens.toLocaleString()} tokens</text>
                <Show when={pct !== undefined}>
                  <text fg={theme.text.muted}>{pct}% used</text>
                </Show>
              </>
            )
          }}
        </Show>
        <Show when={cost() > 0}>
          <text fg={theme.text.muted}>{money.format(cost())} spent</text>
        </Show>
      </box>
    </Show>
  )
}

export default Plugin.define({
  id: "opencode.sidebar.context",
  setup(context) {
    context.ui.slot({
      append: "sidebar.content",
      render: (props) => <SidebarContext context={context} sessionID={props.sessionID} />,
    })
  },
})
