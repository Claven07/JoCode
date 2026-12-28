#!/usr/bin/env bun
// Serves the built site the way a static host does: a directory serves its index.html and unknown paths get 404.html.
import path from "node:path"

const dist = path.resolve(import.meta.dir, "../dist")
const port = Number(process.env.PORT ?? 4322)

const server = Bun.serve({
  port,
  hostname: "127.0.0.1",
  async fetch(request) {
    const pathname = decodeURIComponent(new URL(request.url).pathname)
    const target = path.join(dist, pathname)
    if (target !== dist && !target.startsWith(dist + path.sep)) return new Response("Not found", { status: 404 })
    const found = [target, path.join(target, "index.html")].find(
      (candidate) => path.extname(candidate) && Bun.file(candidate).size > 0,
    )
    if (found) return new Response(Bun.file(found))
    return new Response(Bun.file(path.join(dist, "404.html")), { status: 404 })
  },
})

console.log(`Serving dist at http://${server.hostname}:${server.port}`)
