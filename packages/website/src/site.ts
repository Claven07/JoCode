export const repository = "https://github.com/Claven07/JoCode"

const file = (path: string) => `${repository}/blob/main/${path}`

export const links = {
  repository,
  readme: `${repository}#readme`,
  issues: `${repository}/issues`,
  license: file("LICENSE"),
  contributing: file("CONTRIBUTING.md"),
  security: file("SECURITY.md"),
  permissions: file("docs/security/PERMISSIONS_AND_ISOLATION.md"),
  windowsInstall: file("docs/release/WINDOWS_INSTALLATION_GUIDE.md"),
  windowsStandalone: file("docs/release/WINDOWS_STANDALONE_DISTRIBUTION.md"),
  windowsUpdate: file("docs/release/WINDOWS_UPDATE_AND_UNINSTALL.md"),
  upstream: "https://github.com/anomalyco/opencode",
  bun: "https://bun.sh",
  modelsDev: "https://models.dev",
}

export type PageId = "home" | "docs" | "getting-started" | "about" | "not-found"

export const pages: Record<PageId, { path: string; title: string; description: string }> = {
  home: {
    path: "/",
    title: "JoCode: open-source AI coding agent",
    description:
      "An open-source AI coding agent for developers who want control over their workflow. Run it from source, choose your model and set permission rules.",
  },
  docs: {
    path: "/docs",
    title: "Documentation | JoCode",
    description: "Setup, Windows builds, permissions, security and contribution guides for JoCode.",
  },
  "getting-started": {
    path: "/docs/getting-started",
    title: "Getting started | JoCode",
    description: "Run JoCode from source: terminal interface, web app and Windows standalone build.",
  },
  about: {
    path: "/about",
    title: "About | JoCode",
    description: "What JoCode is, where its code comes from, how it is built and what it does not do yet.",
  },
  "not-found": {
    path: "/404",
    title: "Page not found | JoCode",
    description: "This page does not exist.",
  },
}

export const navigation = [
  { label: "Product", path: "/#product" },
  { label: "Features", path: "/#features" },
  { label: "Documentation", path: "/docs" },
  { label: "About", path: "/about" },
]

// Vite replaces BASE_URL at build time. It always ends with a slash.
const base = import.meta.env.BASE_URL.replace(/\/$/, "")

export function href(path: string) {
  return base + path
}

export const pageIds: PageId[] = ["home", "docs", "getting-started", "about", "not-found"]

export function pageFor(pathname: string): PageId {
  const local = pathname.startsWith(base) ? pathname.slice(base.length) : pathname
  const path = local.replace(/index\.html$/, "").replace(/\/+$/, "") || "/"
  return pageIds.find((id) => pages[id].path === path) ?? "not-found"
}
