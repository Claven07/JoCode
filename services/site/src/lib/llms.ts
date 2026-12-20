import { config } from "~/config"
import { docsUrl } from "~/lib/docs"
import type { Locale } from "~/lib/language"
import { blocks, feedbackLine, link, markdownPath, sourceNote } from "~/lib/markdown"
import { markdownContext, pageMarkdown } from "~/lib/page-markdown"

/** The llms.txt index (https://llmstxt.org): what JoCode is and its currently published pages. */
export async function llmsText(locale: Locale) {
  const context = await markdownContext(locale)
  const page = (path: string) =>
    `- ${link(pageMarkdown[path].title, context.route(markdownPath(path)))}: ${pageMarkdown[path].description}`
  return blocks(
    "# JoCode",
    "> JoCode is an independent open-source coding agent.",
    "JoCode source code and build instructions are available in the repository. JoCode does not yet publish release installers, package-manager artifacts, hosted services, or a canonical production website. The website presents JoCode-owned source information only.",
    `Build JoCode from source using ${link("the repository README", `${config.github.repoUrl}#development`)}.`,
    "## Site",
    [page("/"), page("/product")].join("\n"),
    "## Documentation",
    `- ${link("Source setup", context.route(docsUrl()))}: build JoCode from the source repository.`,
    "## Optional",
    [
      config.social.discord && `- ${link("Discord", config.social.discord)}: the JoCode community`,
      `- ${link("humans.txt", context.route("/humans.txt"))}: source and contributor information`,
      config.social.twitter && `- ${link("X", config.social.twitter)}: JoCode announcements`,
    ].join("\n"),
  )
}

/** The currently published JoCode site pages in one Markdown file. */
export async function llmsFullText(locale: Locale) {
  const context = await markdownContext(locale)
  const paths = ["/", "/product"]
  const contexts = await Promise.all(paths.map((path) => markdownContext(locale, pageMarkdown[path])))
  return blocks(
    "# JoCode: the full site",
    [sourceNote, "> Each page below starts with a heading that links its canonical URL. Cite that URL, not this file."].join("\n"),
    ...paths.map((path, index) =>
      blocks(
        "---",
        `# ${link(pageMarkdown[path].title, context.route(path))}`,
        demote(pageMarkdown[path].markdown(contexts[index])).trimEnd(),
      ).trimEnd(),
    ),
    "---",
    feedbackLine,
  )
}

/** Moves every heading down one level so each page sits under its own heading. Code fences stay as they are. */
function demote(markdown: string) {
  return markdown
    .split(/(^```[\s\S]*?^```$)/m)
    .map((part) => (part.startsWith("```") ? part : part.replace(/^(#{1,5}) /gm, "#$1 ")))
    .join("")
}
