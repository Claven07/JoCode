import type { Locale } from "~/lib/language"

// LEGACY REDIRECTS, every one to be removed later. Old URLs that outside links, bookmarks, scripts
// and older app versions still request, answered here so they keep working. Nothing in this repo may
// link to any of them. Each says why it exists and who still uses it.
//
// `path` is the request path with its locale prefix already stripped (middleware.ts); `locale` is
// that prefix, or null.

type Legacy = { path: string; search: string; method: string; locale: Locale | null }

export function legacyRedirect(request: Legacy): Response | undefined {
  const read = request.method === "GET" || request.method === "HEAD"

  // Historical download URLs must not route a JoCode visitor to upstream OpenCode artifacts.
  const download = request.path.match(/^\/download\/([^/]+)\/([^/]+)$/)
  if (download && read) return new Response("JoCode release artifacts are not published yet.", { status: 410 })

  // These inherited product pages and services belong to upstream OpenCode infrastructure. The
  // `/zen/v1/*` and `/zen/go/v1/*` inference routes remain an external API compatibility contract.
  const path = request.path.replace(/\/$/, "") || "/"
  if (["/go", "/zen", "/zen/go", "/pricing", "/models", "/teams", "/enterprise", "/black"].includes(path))
    return new Response("JoCode does not provide these hosted services.", { status: 410 })

  // These inherited hosted applications and sitemaps are not JoCode services.
  if (/^\/(console|data)(\/|$)/.test(path))
    return new Response("JoCode does not provide this hosted service.", { status: 410 })

  // These inherited app pages and release notes describe products or releases JoCode has not published.
  if (/^\/(desktop|mobile|terminal|extensions)(\/|$)/.test(path) || /^\/product\//.test(path))
    return new Response("JoCode has not published these product downloads or release notes.", { status: 410 })
  if (/^\/changelog(?:\/|\.|$)/.test(path))
    return new Response("JoCode release notes have not been published.", { status: 410 })

  // JoCode does not operate the inherited OpenCode Console or login service.
  if (/^\/(auth|workspace)(\/|$)/.test(request.path))
    return new Response("JoCode does not provide a hosted Console or account service.", { status: 410 })

  if (request.path === "/font" || request.path === "/product/browse")
    return new Response("This legacy product page is not part of JoCode.", { status: 410 })

  // The inherited press and brand pages contain upstream company claims and assets.
  if (["/brand", "/press"].includes(path))
    return new Response("JoCode has not published brand or press materials yet.", { status: 410 })

  // Static assets for inherited apps, the font product, and the upstream brand kit are no longer served.
  if (
    request.path === "/opencode-brand-assets.zip" ||
    request.path === "/product-videos.json" ||
    /^\/(apps|press-media|product-videos|font)(\/|$)/.test(path) ||
    /^\/arcade404\//.test(path) ||
    path.startsWith("/brand/") ||
    /^\/web-app-manifest-(?:192x192|512x512)\.png$/.test(path)
  )
    return new Response("This inherited product asset is not part of JoCode.", { status: 410 })

  if (request.path === "/brand.md" || request.path === "/press.md")
    return new Response("JoCode has not published these materials in Markdown.", { status: 410 })

  // The inherited legal policies name Anomaly and describe upstream hosted services. JoCode has
  // not published its own legal notices yet, so these paths must not present upstream terms as ours.
  if (/^\/legal(?:\/|$)/.test(request.path))
    return new Response("JoCode legal notices have not been published.", { status: 410 })

  // The inherited usage dashboard is not a JoCode service.
  if (/^\/stats(\/|$)/.test(request.path))
    return new Response("JoCode does not provide a usage dashboard.", { status: 410 })

  // V1 share URLs are owned by the upstream service.
  const share = request.path.match(/^\/s\/([^/]+)\/?$/)
  if (share) return new Response("This legacy share link is not served by JoCode.", { status: 410 })

  // The IDE extensions page, removed in Nov 2026: its V1 docs page covers the extensions. Old links and
  // search results.
  if (/^\/ide\/?$/.test(request.path) && read) return redirect(301, `/v1/docs/ide/${request.search}`)

  // Historical V2 documentation URLs still resolve under /docs for existing users and search links.
  const v2 = v2DocsPath(request.path)
  if (v2 && read) return redirect(301, `${v2}${request.search}`)
}

/** Where a /v2 docs URL lives under /docs, or undefined for any other path. */
function v2DocsPath(path: string) {
  const match = path.match(/^\/v2(\/.*)?$/)
  if (!match || path === "/v2/install" || path === "/v2/cli.json") return
  const rest = match[1] ?? "/"
  // The intro's Markdown twin.
  if (rest === "/docs.md") return "/docs/index.md"
  return `/docs${rest.replace(/^\/docs(?=$|\/)/, "") || "/"}`
}

function redirect(status: number, location: string, cache?: string) {
  return new Response(null, {
    status,
    headers: { Location: location, ...(cache ? { "Cache-Control": cache } : {}) },
  })
}
