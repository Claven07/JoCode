import { config } from "~/config"
import { docsUrl } from "~/lib/docs"
import type { Translate } from "~/i18n"

/** The sidebar and footer links, shared by the layout and the Markdown versions of the pages. */
export function siteLinks(t: Translate, route: (path: string) => string) {
  return {
    // Every item the primary nav can show, in the default order (settings.ts navDefaults says which
    // show by default). Design mode reorders, hides and renames them (settings navConfig); the links
    // stay fixed. Items that leave the site carry the arrow.
    nav: [
      // The docs live on this site under /docs, so no arrow.
      { id: "docs", label: t("nav.docs"), href: route(docsUrl()), demo: undefined },
      { id: "products", label: t("site.nav.product"), href: route("/product"), demo: undefined },
      // Also the GitHub mark in the top-right corner (site.tsx).
      { id: "github", label: t("nav.github"), href: config.github.repoUrl, external: true, arrow: true, demo: undefined },
    ],
    // The GitHub mark in the top-right corner (site.tsx), outside the numbered nav.
    github: { label: t("nav.github"), href: config.github.repoUrl },
    secondary: [
      { label: t("nav.docs"), href: route(docsUrl()) },
      { label: t("nav.github"), href: config.github.repoUrl, external: true },
      // Settings › Footer links: "community" (default) drops X and names Discord "Community".
      ...(config.social.twitter ? [{ label: t("footer.x"), href: config.social.twitter, external: true, social: true }] : []),
      ...(config.social.discord
        ? [{ label: t("footer.discord"), href: config.social.discord, community: t("site.footer.community") }]
        : []),
    ],
    // JoCode-owned products and project resources.
    columns: [
      {
        title: t("site.nav.product"),
        links: [{ label: t("site.nav.product"), href: route("/product") }],
      },
      {
        title: t("site.footer.resources"),
        links: [
          { label: t("nav.docs"), href: route(docsUrl()) },
          { label: t("nav.github"), href: config.github.repoUrl, external: true },
        ],
      },
      {
        title: t("site.footer.community"),
        links: [
          { label: t("nav.github"), href: config.github.repoUrl, external: true },
          {
            label: t("site.footer.contributing"),
            href: `${config.github.repoUrl}/blob/main/CONTRIBUTING.md`,
            external: true,
          },
          { label: t("site.footer.security"), href: `${config.github.repoUrl}/blob/main/SECURITY.md`, external: true },
          // Settings › Footer links applies here too, as in the list footer.
          ...(config.social.discord
            ? [{ label: t("footer.discord"), href: config.social.discord, community: t("site.footer.community") }]
            : []),
          ...(config.social.twitter
            ? [{ label: t("footer.x"), href: config.social.twitter, external: true, social: true }]
            : []),
        ],
      },
    ],
  }
}

// Anomaly's shipped open source apps, as listed in Abattoir (content/projects/*.md with
// `stage: shipped` and a public repo). A category line sits under each name, like an app store.
// The description and icon (public/apps) are for /product. Browse has a page on this site, so its
// href is a path (see appLink); the others are other sites.
export const anomalyApps = [
  {
    id: "browse",
    name: "Browse",
    category: "Browser control for agents",
    body: "Let your agent use your real browser, with your logins and tabs.",
    icon: "/apps/browse.png",
    href: "/product/browse",
  },
  {
    id: "hex",
    name: "Hex",
    category: "Voice dictation",
    body: "On-device voice dictation for any app.",
    icon: "/apps/hex.png",
    href: "https://anoma.ly/hex",
  },
  // Isocast is left out for now; to bring it back everywhere (More from Anomaly, the footer and the
  // Markdown pages), uncomment it:
  // {
  //   id: "isocast",
  //   name: "Isocast",
  //   category: "Screen recording",
  //   body: "An OBS alternative for Mac that records each source to its own file.",
  //   icon: "/apps/isocast.png",
  //   href: "https://isocast.xyz",
  // },
  {
    id: "opentunnel",
    name: "OpenTunnel",
    category: "Local tunnels",
    body: "Public HTTPS URLs for local apps.",
    icon: "/apps/opentunnel.png",
    href: "https://opentunnel.xyz",
  },
] as const

/**
 * "More from Anomaly" on the product pages: the apps above, then OpenTUI from the press kit
 * (lib/press-content.ts), which has no app icon (the list draws its logo mark).
 */
export const anomalyProducts = [
  ...anomalyApps,
  {
    id: "opentui",
    name: "OpenTUI",
    category: "Library",
    body: "A library for terminal user interfaces.",
    href: "https://opentui.com",
  },
] as const

/** Where an app links: a page on this site in the reader's language, or another site in a new tab. */
export function appLink(app: { href: string }, route: (path: string) => string) {
  const external = !app.href.startsWith("/")
  return { href: external ? app.href : route(app.href), external }
}
