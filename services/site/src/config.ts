/**
 * Application-wide constants and configuration
 */
const configuredBaseUrl = import.meta.env.VITE_JOCODE_SITE_URL

if (import.meta.env.PROD && !configuredBaseUrl)
  throw new Error("Set VITE_JOCODE_SITE_URL to the JoCode website origin before building for production")

const baseUrl = configuredBaseUrl ?? "http://localhost:3000"
const base = new URL(baseUrl)
if (base.pathname !== "/" || base.search || base.hash) throw new Error("VITE_JOCODE_SITE_URL must be a site origin")
if (/(^|\.)opencode\.ai$/i.test(base.hostname) || /(^|\.)opncd\.ai$/i.test(base.hostname))
  throw new Error("VITE_JOCODE_SITE_URL cannot use an upstream OpenCode host")

export const config = {
  consoleMarketingEnabled: false,
  productMarketingEnabled: false,
  baseUrl: base.origin,
  github: {
    repoUrl: "https://github.com/Claven07/JoCode",
  },
  social: {
    twitter: import.meta.env.VITE_JOCODE_X_URL,
    discord: import.meta.env.VITE_JOCODE_DISCORD_URL,
  },
} as const
