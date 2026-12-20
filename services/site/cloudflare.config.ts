import { bindings, defineConfig, triggers } from "cf/config"
import { docsSets } from "./src/docs/config"
import { LOCALES } from "./src/lib/language"

export default defineConfig(({ mode }) => {
  const dev = mode === "dev"
  const host = dev ? process.env.JOCODE_SITE_DEV_DOMAIN : process.env.JOCODE_SITE_PRODUCTION_DOMAIN
  const accountId = process.env.JOCODE_CF_ACCOUNT_ID
  if (!host)
    throw new Error(`Set ${dev ? "JOCODE_SITE_DEV_DOMAIN" : "JOCODE_SITE_PRODUCTION_DOMAIN"} before deploying JoCode site`)
  if (/(^|\.)opencode\.ai$/i.test(host) || /(^|\.)opncd\.ai$/i.test(host))
    throw new Error("JoCode site domains cannot use upstream OpenCode hosts")
  if (!accountId) throw new Error("Set JOCODE_CF_ACCOUNT_ID before deploying JoCode site")

  return {
    accountId,
    worker: {
      name: dev ? "jocode-site-dev" : "jocode-site-production",
      compatibilityDate: "2026-07-25",
      compatibilityFlags: ["nodejs_compat"],
      assets: {
        htmlHandling: "drop-trailing-slash",
        runWorkerFirst: [
          "/opencode-brand-assets.zip",
          "/brand",
          "/brand/*",
          "/brand.md",
          "/press",
          "/press/*",
          "/press.md",
          "/feishu",
          "/font",
          "/download/*",
          "/desktop",
          "/mobile",
          "/terminal",
          "/sdk",
          "/mini",
          "/extensions/*",
          "/product/*",
          "/changelog",
          "/changelog/*",
          "/changelog.json",
          "/changelog.xml",
          "/product-videos.json",
          "/legal",
          "/legal/*",
          "/go",
          "/zen",
          "/zen/*",
          "/models",
          "/models/*",
          "/pricing",
          "/teams",
          "/enterprise",
          "/black",
          "/console",
          "/console/*",
          "/data",
          "/data/*",
          "/auth",
          "/auth/*",
          "/workspace",
          "/workspace/*",
          "/apps/*",
          "/press-media/*",
          "/product-videos/*",
          "/font/*",
          "/web-app-manifest-*.png",
          "/arcade404/*",
          ...docsSets.flatMap((set) => [
            set.base.slice(0, -1),
            `${set.base}*`,
            ...set.files.map((file) => `!${set.base}${file}${file.includes(".") ? "" : "/*"}`),
          ]),
          ...LOCALES.filter((locale) => locale !== "en").flatMap((locale) => [
            `/${locale}/docs`,
            `/${locale}/docs/*`,
            `!/${locale}/docs/pagefind/*`,
          ]),
        ],
      },
      env: {
        ASSETS: bindings.assets(),
        STAGE: bindings.text(dev ? "dev" : "production"),
      },
      triggers: [triggers.fetch({ pattern: host, zone: host }), triggers.fetch({ pattern: `${host}/*`, zone: host })],
      domains: [host],
      workersDev: false,
      previewUrls: false,
      observability: { enabled: true },
    },
  }
})
