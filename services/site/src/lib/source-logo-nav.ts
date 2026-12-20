import { siteLinks } from "~/component/site/links"
import { navDefaults } from "~/component/site/settings"
import { translator } from "~/i18n"
import { docsUrl } from "~/lib/docs"

const descriptions: Record<string, string> = {
  "/product": "source availability and build instructions",
  [docsUrl()]: "JoCode guides and technical reference",
  "/changelog": "JoCode release notes",
}

const extra = [
  { label: "Source", href: "https://github.com/Claven07/JoCode", description: "JoCode source repository" },
  { label: "Contribute", href: "https://github.com/Claven07/JoCode/blob/main/CONTRIBUTING.md", description: "contributor guide" },
]

const secondaryDescriptions: Record<string, string> = {
  "/press": "JoCode press materials are not published",
  "/brand": "JoCode brand assets are not published",
}

function defaultSecondary() {
  const links = siteLinks(translator("en"), (path) => path)
  return links.secondary
    .filter((item) => !("social" in item))
    .map((item) => ({ label: ("community" in item && item.community) || item.label, href: item.href }))
    .map((item) => ({ ...item, description: secondaryDescriptions[item.href] }))
}

export function defaultNav() {
  const nav = siteLinks(translator("en"), (path) => path).nav
  return navDefaults
    .filter((entry) => entry.visible)
    .flatMap((entry) => nav.filter((item) => item.id === entry.id))
    .map((item) => ({ label: item.label, href: item.href }))
}

export function forHumansRows() {
  const rows = [...defaultNav(), ...defaultSecondary(), ...extra].filter(
    (row, index, all) => all.findIndex((item) => item.href === row.href) === index,
  )
  const sized = rows.map((row) => ({
    ...row,
    description: ("description" in row ? row.description : undefined) ?? descriptions[row.href] ?? "",
  }))
  const path = Math.max(...sized.map((row) => row.href.length)) + 2
  return sized
    .map((row) => `  ├── ${row.label.padEnd(15)}${row.description ? row.href.padEnd(path) + row.description : row.href}`.trimEnd())
    .join("\n")
}
