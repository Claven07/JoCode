// Writes crates/ui/src/theme/generated/themes.json: every built-in theme as the V2 document the TypeScript TUI
// resolves under the `new-designs` experiment, so the Rust resolver starts from the same documents. V1 themes are
// migrated here, once per migration: `mini` is the `migrateV1` document, as mini parses without the experiment.
import { DEFAULT_THEMES, getJoCodeClassicTheme, getJoCodeTheme, parseTheme } from "../../../tui/src/theme/index.ts"
import { fileURLToPath } from "node:url"

const output = fileURLToPath(new URL("../../crates/ui/src/theme/generated/themes.json", import.meta.url))

// The order of the theme context's list (`allThemes`): the V1 defaults, JoCode themes, then persisted legacy aliases.
const themes = [
  ...Object.entries(DEFAULT_THEMES).map(([name, source]) => ({
    name,
    document: parseTheme(source, name, { newDesigns: true }),
    mini: parseTheme(source, name),
  })),
  { name: "jocode", document: getJoCodeTheme() },
  { name: "jocode-classic", document: getJoCodeClassicTheme() },
  { name: "opencode", document: getJoCodeTheme() },
  { name: "opencode-classic", document: getJoCodeClassicTheme() },
]

// One theme per line keeps the committed file small and its diffs readable.
const lines = themes.map((theme) => JSON.stringify(theme)).join(",\n")
await Bun.write(output, `{"themes":[\n${lines}\n]}\n`)
console.log(`themes: wrote ${themes.length} themes to ${output}`)
