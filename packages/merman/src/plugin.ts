import { Plugin } from "@jocode/plugin/tui"
import { createMermaidCodeBlockRenderer } from "./markdown.js"
import { resolveJoCodeDiagramPalette } from "./palette.js"

export default Plugin.define({
  id: "jocode.merman",
  setup(context) {
    context.markdown.registerCodeBlockRenderer(
      "mermaid",
      createMermaidCodeBlockRenderer(context.renderer, () => ({
        colors: resolveJoCodeDiagramPalette(context.theme, context.themeMode),
      })),
    )
  },
})
