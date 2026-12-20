/**
 * A page's link preview card: its file (a site path) and alt text, rendered by script/og.ts.
 * Cards from OG Studio can also have a video (og:video) and a translated image for each locale.
 */
export type OgImage = { src: string; alt: string; video?: string; locales?: Record<string, { src: string; alt: string }> }

const fallback: OgImage = { src: "/jocode-share.svg", alt: "JoCode, an independent open-source coding agent" }

/**
 * The card for a page, by its English path. ShareMeta picks the locale's image when there is one. script/og.ts
 * renders one for every page that has ShareMeta, and a page it doesn't know gets the home card.
 */
export function ogImage(path: string): OgImage {
  return fallback
}
