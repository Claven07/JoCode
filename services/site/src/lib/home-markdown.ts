import { config } from "~/config"
import { docsUrl } from "~/lib/docs"
import { blocks, link, type MarkdownContext } from "~/lib/markdown"

/** The home page as Markdown, for `/index.md` and the in-page Markdown view. */
export function homeMarkdown(context: MarkdownContext) {
  return blocks(
    "# JoCode",
    "JoCode is an independent open-source coding agent. The source repository contains the current build instructions.",
    "## Run from source",
    "```sh\ngit clone https://github.com/Claven07/JoCode.git\ncd JoCode\nbun install\nbun run dev\n```",
    "JoCode does not yet publish binary installers, package-manager artifacts, desktop or mobile builds, hosted services, or container images.",
    "## Documentation",
    link("JoCode documentation", context.route(docsUrl())),
    "## Source",
    link("JoCode on GitHub", config.github.repoUrl),
  )
}
