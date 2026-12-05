import { existsSync, readdirSync, readFileSync, statSync } from "node:fs"
import type { Plugin } from "vite"
import manifest from "./manifest.json" with { type: "json" }

function mimeType(name: string) {
  if (name.endsWith(".ico")) return "image/x-icon"

  if (name.endsWith(".svg")) return "image/svg+xml"

  return "image/png"
}

function resolvePublicAssetStubs() {
  const publicDir = new URL("./public/", import.meta.url)

  return readdirSync(publicDir, { withFileTypes: true }).flatMap((entry) => {
    if (!entry.isFile() || !/\.(?:ico|png|svg)$/.test(entry.name)) return []
    const stubUrl = new URL(entry.name, publicDir)

    if (statSync(stubUrl).size > 256) return []
    const target = readFileSync(stubUrl, "utf8").trim()

    if (!target.startsWith("../../ui/src/assets/")) return []
    const targetUrl = new URL(target, publicDir)

    if (!existsSync(targetUrl)) return []

    return [{ fileName: entry.name, source: readFileSync(targetUrl), type: mimeType(entry.name) }]
  })
}

export function icons(channel: string): Plugin {
  const selected = channel === "beta" || channel === "prod" ? channel : "dev"
  const prefix = `icons/${selected}`
  const iconRoot = selected === "prod" ? "../ui/src/assets/favicon/" : `./channel-icons/${selected}/`

  const iconFiles = [
    ...[
      "favicon.ico",
      "favicon.svg",
      "favicon-96x96.png",
      "apple-touch-icon.png",
      "web-app-manifest-192x192.png",
      "web-app-manifest-512x512.png",
    ].map((name) => ({
      fileName: `${prefix}/${name}`,
      source: readFileSync(new URL(`${iconRoot}${name}`, import.meta.url)),
      type: mimeType(name),
    })),
  ]

  const publicStubs = resolvePublicAssetStubs()

  // Vite's resolved `base`, such as `/opencode/` for `vite build --base=/opencode/`.
  let base = "/"

  const webManifest = () => ({
    fileName: "site.webmanifest",
    source: JSON.stringify({
      ...manifest,
      id: base,
      start_url: base,
      scope: base,
      icons: manifest.icons.map((icon) => ({ ...icon, src: `${base}${prefix}${icon.src}` })),
    }),
    type: "application/manifest+json",
  })

  const files = () => [...iconFiles, ...publicStubs, webManifest()]

  return {
    name: "opencode-app:icons",
    configResolved(config) {
      base = config.base
    },
    generateBundle() {
      files().forEach((file) => this.emitFile({ type: "asset", fileName: file.fileName, source: file.source }))
    },
    configureServer(server) {
      server.middlewares.use((request, response, next) => {
        const file = files().find((file) => `${base}${file.fileName}` === request.url?.split("?")[0])

        if (!file) return next()
        response.setHeader("Content-Type", file.type)
        response.end(file.source)
      })
    },
    transformIndexHtml: {
      order: "pre",
      handler(html) {
        return html
          .replace("%OPENCODE_FAVICON%", `${base}${prefix}/favicon.ico`)
          .replace("%OPENCODE_APPLE_TOUCH_ICON%", `${base}${prefix}/apple-touch-icon.png`)
      },
    },
  }
}
