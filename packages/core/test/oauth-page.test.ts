import { describe, expect, test } from "bun:test"
import { OauthCallbackPage } from "../src/oauth/page"

describe("OauthCallbackPage", () => {
  test("renders a neutral page when sign-in is cancelled", () => {
    const html = OauthCallbackPage.cancelled({ provider: "Poe" })

    expect(html).toContain("Authorization cancelled")
    expect(html).toContain("You didn't connect JoCode to Poe.")
    expect(html).toContain("<title>Authorization cancelled · JoCode</title>")
    expect(html).toContain('aria-label="JoCode"')
    expect(html).toContain('data-status="cancelled"')
    expect(html).not.toContain("Authorization failed")
    expect(html).not.toContain("OpenCode")
    expect(html).not.toContain("<script>")
  })

  test("renders JoCode branding across success and error pages", () => {
    const ok = OauthCallbackPage.success({ provider: "Poe" })
    expect(ok).toContain("JoCode is now connected to Poe.")
    expect(ok).not.toContain("OpenCode")

    const err = OauthCallbackPage.error("denied", { provider: "Poe" })
    expect(err).toContain("JoCode couldn't finish connecting to Poe.")
    expect(err).toContain("Close this window and try again from JoCode.")
    expect(err).not.toContain("OpenCode")
  })

  test("escapes bootstrap options embedded in the inline script", () => {
    const html = OauthCallbackPage.bootstrap({
      provider: `xAI</script><script>alert("provider")</script>`,
      tokenPath: `/token</script><script>alert("path")</script>`,
    })

    expect(html.match(/<\/script>/g)).toHaveLength(1)
    expect(html).toContain(`xAI\\u003c/script>\\u003cscript>alert(\\\"provider\\\")\\u003c/script>`)
    expect(html).toContain(`/token\\u003c/script>\\u003cscript>alert(\\\"path\\\")\\u003c/script>`)
  })
})
