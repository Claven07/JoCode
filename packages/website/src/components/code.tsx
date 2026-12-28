import { createSignal, For } from "solid-js"
import { CheckIcon, CopyIcon } from "./icons"

export function CodeBlock(props: { title: string; code: string; language?: "json" }) {
  return (
    <div class="code">
      <div class="code-bar">
        <span>{props.title}</span>
        <CopyButton text={props.code} label={props.title} />
      </div>
      <pre tabindex="0">
        <code>
          <For each={tokens(props.code, props.language)}>
            {(token) => (token.kind ? <span class={`token-${token.kind}`}>{token.text}</span> : token.text)}
          </For>
        </code>
      </pre>
    </div>
  )
}

function CopyButton(props: { text: string; label: string }) {
  const [status, setStatus] = createSignal<"idle" | "copied" | "failed">("idle")
  const copy = async () => {
    setStatus((await writeClipboard(props.text)) ? "copied" : "failed")
    setTimeout(() => setStatus("idle"), 2000)
  }
  return (
    <button type="button" class="copy" onClick={copy} aria-label={`Copy: ${props.label}`}>
      {status() === "copied" ? <CheckIcon /> : <CopyIcon />}
      <span aria-live="polite">
        {status() === "copied" ? "Copied" : status() === "failed" ? "Press Ctrl+C" : "Copy"}
      </span>
    </button>
  )
}

// The clipboard API needs a secure context. A selected textarea still works on a plain HTTP preview.
async function writeClipboard(text: string) {
  if (navigator.clipboard) {
    return navigator.clipboard.writeText(text).then(
      () => true,
      () => false,
    )
  }
  const area = document.createElement("textarea")
  area.value = text
  document.body.append(area)
  area.select()
  const copied = document.execCommand("copy")
  area.remove()
  return copied
}

// Enough highlighting for the short JSON examples on the site: keys, strings, comments and literals.
function tokens(code: string, language?: "json") {
  if (language !== "json") return [{ text: code, kind: "" }]
  return code
    .split(/(\/\/[^\n]*|"(?:\\.|[^"\\])*"(?=\s*:)|"(?:\\.|[^"\\])*"|\b(?:true|false|null)\b|\b\d+\b)/)
    .map((text, index) => ({
      text,
      kind: index % 2 === 0 ? "" : text.startsWith("//") ? "comment" : text.startsWith('"') ? "string" : "literal",
    }))
    .map((token, index, all) =>
      token.kind === "string" && all[index + 1]?.text.startsWith(":") ? { ...token, kind: "key" } : token,
    )
}
