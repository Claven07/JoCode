#!/usr/bin/env bun
// Turns the client build into static HTML, one file per page, so content and social metadata need no JavaScript.
//
// SITE_URL (for example https://example.com) adds canonical and absolute Open Graph URLs. Without it those tags are
// left out, because JoCode has no domain yet.
import path from "node:path"

const website = path.resolve(import.meta.dir, "..")
const dist = path.join(website, "dist")
const server = await import(path.join(website, "node_modules/.ssr/entry-server.js"))
const template = await Bun.file(path.join(dist, "index.html")).text()
// Vite has already applied the base path to the template's links.
const base = template.match(/href="([^"]*)favicon\.svg"/)?.[1] ?? "/"
const siteURL = process.env.SITE_URL?.replace(/\/$/, "")

for (const id of server.pageIds) {
  const page = server.pages[id]
  const rendered = server.renderPage(id)
  const file = id === "not-found" ? "404.html" : path.join(page.path.slice(1), "index.html")
  const html = template
    .replace("<title>JoCode</title>", head(id, page))
    .replace("<!--head-->", rendered.hydrationScript)
    .replace('<div id="app"><!--app--></div>', () => `<div id="app" data-page="${id}">${rendered.html}</div>`)
  await Bun.write(path.join(dist, file), html)
  console.log(`prerendered ${file}`)
}

function head(id: string, page: { path: string; title: string; description: string }) {
  const url = siteURL && id !== "not-found" ? siteURL + base.replace(/\/$/, "") + page.path : undefined
  const meta = [
    `<title>${escape(page.title)}</title>`,
    `<meta name="description" content="${escape(page.description)}" />`,
    `<link rel="preload" href="${base}fonts/instrument-sans-latin.woff2" as="font" type="font/woff2" crossorigin />`,
    `<meta property="og:type" content="website" />`,
    `<meta property="og:site_name" content="JoCode" />`,
    `<meta property="og:title" content="${escape(page.title)}" />`,
    `<meta property="og:description" content="${escape(page.description)}" />`,
    `<meta name="twitter:card" content="${siteURL ? "summary_large_image" : "summary"}" />`,
    ...(url ? [`<link rel="canonical" href="${url}" />`, `<meta property="og:url" content="${url}" />`] : []),
    ...(siteURL
      ? [
          `<meta property="og:image" content="${siteURL}${base}og.png" />`,
          `<meta property="og:image:width" content="1200" />`,
          `<meta property="og:image:height" content="630" />`,
          `<meta property="og:image:alt" content="JoCode, an open-source AI coding agent" />`,
        ]
      : []),
    ...(id === "not-found" ? [`<meta name="robots" content="noindex" />`] : []),
  ]
  return meta.join("\n    ")
}

function escape(text: string) {
  return text.replaceAll("&", "&amp;").replaceAll('"', "&quot;").replaceAll("<", "&lt;")
}
