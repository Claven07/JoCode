import { describe, expect, test } from "bun:test"
import { resolveAndParseConfig } from "@cloudflare/config"

describe("site deploy identity", () => {
  test("uses JoCode-owned deployment values and worker names", async () => {
    const previous = {
      account: process.env.JOCODE_CF_ACCOUNT_ID,
      dev: process.env.JOCODE_SITE_DEV_DOMAIN,
      production: process.env.JOCODE_SITE_PRODUCTION_DOMAIN,
    }
    process.env.JOCODE_CF_ACCOUNT_ID = "00000000000000000000000000000000"
    process.env.JOCODE_SITE_DEV_DOMAIN = "dev.jocode.invalid"
    process.env.JOCODE_SITE_PRODUCTION_DOMAIN = "jocode.invalid"

    try {
      for (const [mode, name, host] of [
        ["dev", "jocode-site-dev", "dev.jocode.invalid"],
        ["production", "jocode-site-production", "jocode.invalid"],
      ] as const) {
        const parsed = await resolveAndParseConfig((await import("../cloudflare.config")).default, {
          isPreview: false,
          mode,
        })
        expect(parsed.success).toBe(true)
        if (!parsed.success) continue
        expect(parsed.data.worker?.name).toBe(name)
        expect(parsed.data.worker?.domains).toEqual([host])
        expect(parsed.data.worker?.triggers).toEqual([
          { type: "fetch", pattern: host, zone: host },
          { type: "fetch", pattern: `${host}/*`, zone: host },
        ])
      }
      process.env.JOCODE_SITE_PRODUCTION_DOMAIN = "opencode.ai"
      await expect(
        resolveAndParseConfig((await import("../cloudflare.config")).default, {
          isPreview: false,
          mode: "production",
        }),
      ).rejects.toThrow("JoCode site domains cannot use upstream OpenCode hosts")
    } finally {
      if (previous.account === undefined) delete process.env.JOCODE_CF_ACCOUNT_ID
      else process.env.JOCODE_CF_ACCOUNT_ID = previous.account
      if (previous.dev === undefined) delete process.env.JOCODE_SITE_DEV_DOMAIN
      else process.env.JOCODE_SITE_DEV_DOMAIN = previous.dev
      if (previous.production === undefined) delete process.env.JOCODE_SITE_PRODUCTION_DOMAIN
      else process.env.JOCODE_SITE_PRODUCTION_DOMAIN = previous.production
    }
  })
})
