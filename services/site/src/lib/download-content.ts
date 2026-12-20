import {
  androidSoon,
  installs,
  mobileStores,
  sdkDocs,
  type PageSlug,
} from "~/component/site/product-data"
import type { Translate } from "~/i18n"
import { v1DocsUrl } from "~/lib/docs"
import { desktopBuilds, desktopInstall, getDownloadHref } from "~/lib/download"
import { homeFaq } from "~/lib/faq-content"
import { sdkInstalls } from "~/lib/install-commands"
import { blocks, codeFence, link, richToMarkdown, type MarkdownContext } from "~/lib/markdown"

/** The download lists' copy (product pages and /product), for the pages and their Markdown. `route` localizes a site path. */
export function downloadContent(t: Translate, route: (path: string) => string) {
  return {
    title: t("download.title"),
    // Only the English description names Android; the translations name no phones yet.
    description:
      androidSoon && /android/i.test(t("download.meta.description"))
        ? t("download.meta.descriptionAndroidSoon")
        : t("download.meta.description"),
    desktop: {
      title: "Desktop",
      builds: desktopBuilds.map((build) => ({
        id: build.id,
        platform: build.platform,
        label: t(build.label),
        href: getDownloadHref(build.id),
      })),
      install: desktopInstall,
    },
    mobile: {
      title: "Mobile",
      stores: mobileStores.map((store) => ({
        ...store,
        href: store.href.startsWith("/") ? route(store.href) : store.href,
      })),
    },
    terminal: { title: "Terminal", installs },
    extensions: {
      title: "Extensions",
      items: ["VS Code", "Cursor", "Zed", "Windsurf", "VSCodium"].map((label) => ({
        label,
        href: v1DocsUrl("/ide/"),
      })),
    },
    actions: { download: t("download.action.download"), install: t("download.action.install") },
    faq: homeFaq(t, route),
  }
}

/**
 * The download sections. `apps: false` leaves out Desktop, Terminal and
 * Mobile, as at the bottom of /product.
 */
export function downloadSectionsMarkdown(
  context: MarkdownContext,
  options?: { apps?: boolean; editors?: boolean; beforeFaq?: string },
) {
  const content = downloadContent(context.t, context.route)
  return blocks(
    options?.apps !== false && downloadAppsMarkdown(context),
    options?.editors !== false && `## ${content.extensions.title}`,
    options?.editors !== false && content.extensions.items.map((item) => `- ${link(item.label, item.href)}`).join("\n"),
    options?.beforeFaq,
    `## ${content.faq.title}`,
    ...content.faq.items.map((item) => blocks(`### ${item.question}`, richToMarkdown(item.answer)).trimEnd()),
  )
}

/**
 * What a product page's Download section shows beyond the shared lists (desktop builds, mobile
 * stores): its lead, commands to copy, links and a docs link. Shared by the page and its Markdown.
 */
export function productDownloads(slug: PageSlug, route: (path: string) => string) {
  const none = { lead: undefined, commandsLead: undefined, commands: [], links: [], more: undefined }
  const result: {
    lead?: string
    /** A line above the commands, when something else comes between them and the lead. */
    commandsLead?: string
    commands: readonly { id: string; command: string }[]
    links: readonly { label: string; href: string; external?: boolean }[]
    more?: { label: string; href: string }
  } =
    slug === "mobile"
      ? {
          ...none,
        }
      : slug === "terminal"
        ? { ...none, commands: installs }
        : slug === "sdk"
          ? { ...none, commands: sdkInstalls, more: { label: "Read the SDK docs", href: route(sdkDocs) } }
          : slug === "mini"
            ? {
                ...none,
                lead: "Mini comes with the OpenCode CLI. Install it with any of these, then run opencode mini.",
                commands: [...installs, { id: "run", command: "opencode mini" }],
              }
            : none
  return result
}

/** Shape retained for locale content validation; JoCode mobile release instructions are unavailable. */
export function pairContent() {
  return {
    title: "Connect your phone",
    cardTitle: "JoCode mobile releases are not published yet",
    intro: "Mobile downloads and pairing instructions will be added once JoCode publishes its own mobile app.",
    command: "",
    steps: [] as { title: string; body: string; command?: string }[],
    note: "",
    facts: [] as string[],
  }
}

/** A product page's Download section (Install on the Terminal page) as Markdown. */
export function productDownloadMarkdown(slug: PageSlug, context: MarkdownContext) {
  const content = downloadContent(context.t, context.route)
  const details = productDownloads(slug, context.route)
  return blocks(
    slug === "terminal" ? "## Install" : "## Download",
    details.lead,
    slug === "desktop" &&
      blocks(
        content.desktop.builds.map((build) => `- ${link(build.label, build.href)}`).join("\n"),
        codeFence("bash", content.desktop.install.command),
      ).trimEnd(),
    slug === "mobile" && content.mobile.stores.map((store) => `- ${storeMarkdown(store)}`).join("\n"),
    slug === "mobile" && pairMarkdown(),
    details.links.length > 0 && details.links.map((item) => `- ${link(item.label, item.href)}`).join("\n"),
    details.commandsLead,
    details.commands.length > 0 &&
      codeFence("bash", details.commands.map((item) => `# ${item.id}\n${item.command}`).join("\n\n")),
    details.more && link(details.more.label, details.more.href),
  ).trimEnd()
}

/** A store as Markdown: its link and device, or, while it is coming soon, its name with no link. */
export function storeMarkdown(store: { label: string; device: string; href: string; soon: boolean; beta: boolean }) {
  if (store.soon) return `${store.label} (${store.device}, coming soon)`
  if (store.beta) return `${link(store.label, store.href)} (${store.device}, public beta)`
  return `${link(store.label, store.href)} (${store.device})`
}

/** The Desktop, Terminal and Mobile download sections. */
function downloadAppsMarkdown(context: MarkdownContext) {
  const content = downloadContent(context.t, context.route)
  return blocks(
    `## ${content.desktop.title}`,
    content.desktop.builds.map((build) => `- ${link(build.label, build.href)}`).join("\n"),
    codeFence("bash", content.desktop.install.command),
    `## ${content.terminal.title}`,
    codeFence("bash", content.terminal.installs.map((item) => `# ${item.id}\n${item.command}`).join("\n\n")),
    `## ${content.mobile.title}`,
    content.mobile.stores.map((store) => `- ${storeMarkdown(store)}`).join("\n"),
  ).trimEnd()
}

/** "Connect your phone" as Markdown. */
function pairMarkdown() {
  return "JoCode mobile downloads and pairing instructions are not published yet."
}
