import { config } from "~/config"
import { docsUrl, v1DocsUrl } from "~/lib/docs"
import { blocks, codeFence, link } from "~/lib/markdown"

export const docsProducts = [
  { label: "Docs", href: docsUrl() },
  { label: "V1", href: v1DocsUrl() },
]

export const docsPages = [{ label: "Source setup", href: docsUrl() }]
export const docsConfigure: { label: string; href: string }[] = []
export const docsInstalls = [
  { label: "Source checkout", code: "git clone https://github.com/Claven07/JoCode.git && cd JoCode && bun install && bun run dev" },
]
export const cliDownloads: { platform: string; links: string[][] }[] = []
export const desktopDownloads: { platform: string; links: string[][] }[] = []
export const docsToc = [
  { id: "run-from-source", label: "Run from source" },
  { id: "configuration", label: "Configuration" },
  { id: "source", label: "Source" },
]

export const docsIntro = {
  title: "JoCode",
  metaTitle: "JoCode | Run from source",
  description: "Build and run JoCode from its source repository. Standalone installers and release artifacts are not published yet.",
  lead: "JoCode is an independent open-source coding agent. Its source and current build instructions are maintained in the JoCode repository.",
}

export function docsMarkdown() {
  return blocks(
    `# ${docsIntro.title}`,
    docsIntro.lead,
    "## Run from source",
    codeFence("sh", "git clone https://github.com/Claven07/JoCode.git\\ncd JoCode\\nbun install\\nbun run dev"),
    "JoCode does not yet publish binary installers, package-manager artifacts, desktop installers, or container images.",
    "## Configuration",
    "Configuration details are maintained with the source until JoCode publishes its complete reference documentation.",
    "## Source",
    link("JoCode on GitHub", config.github.repoUrl),
  )
}