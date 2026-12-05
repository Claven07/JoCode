import fs from "node:fs/promises"
import path from "node:path"
import { expect } from "bun:test"
import { Effect } from "effect"
import { tmpdirScoped } from "../../core/test/fixture/tmpdir"
import { it } from "../../core/test/lib/effect"
import { startServer } from "./fixture/server"

const dirLinkType = process.platform === "win32" ? "junction" : "dir"

async function tryFileSymlink(target: string, linkPath: string) {
  try {
    await fs.symlink(target, linkPath, "file")
    return true
  } catch (error) {
    if (
      process.platform === "win32" &&
      error !== null &&
      typeof error === "object" &&
      "code" in error &&
      error.code === "EPERM"
    ) {
      return false
    }
    throw error
  }
}

it.live(
  "enforces HTTP filesystem list, read, write, staging, auth, origin, and location boundaries",
  () =>
    Effect.gen(function* () {
      const tmp = yield* tmpdirScoped("jocode-fs-sec-")
      const projectA = path.join(tmp.path, "project-a")
      const projectB = path.join(tmp.path, "project-b")
      const outside = path.join(tmp.path, "outside")
      const realSub = path.join(projectA, "real-sub")
      const configDir = path.join(tmp.path, "config")
      const bSecret = path.join(projectB, "secret-b.txt")
      const outsideSecret = path.join(outside, "outside-secret.txt")

      const hasFileSymlink = yield* Effect.promise(async () => {
        await fs.mkdir(realSub, { recursive: true })
        await fs.mkdir(projectB, { recursive: true })
        await fs.mkdir(outside, { recursive: true })
        await fs.mkdir(configDir, { recursive: true })

        await fs.writeFile(path.join(projectA, "alpha.txt"), "alpha-content")
        await fs.writeFile(path.join(realSub, "inside.txt"), "inside-sub")
        await fs.writeFile(bSecret, "project-b-secret")
        await fs.writeFile(outsideSecret, "outside-secret")

        // Legitimate internal link vs escaping links (junctions + nested chains + broken links)
        await fs.symlink(realSub, path.join(projectA, "internal-link"), dirLinkType)
        await fs.symlink(outside, path.join(projectA, "ext-outside"), dirLinkType)
        await fs.symlink(projectB, path.join(projectA, "ext-b"), dirLinkType)
        await fs.symlink(path.join(projectA, "ext-outside"), path.join(projectA, "chain-outside"), dirLinkType)
        await fs.symlink(path.join(tmp.path, "missing-dir"), path.join(projectA, "broken-dir"), dirLinkType)

        const fileLinkOk = await tryFileSymlink(outsideSecret, path.join(projectA, "file-link.txt"))
        if (fileLinkOk) {
          await tryFileSymlink(path.join(outside, "broken-target.txt"), path.join(projectA, "broken-file.txt"))
        }
        return fileLinkOk
      })

      const server = yield* startServer(configDir)

      const fetchAuth = (urlPath: string, init?: BunFetchRequestInit) =>
        Effect.promise(() =>
          fetch(new URL(urlPath, server.base), {
            ...init,
            headers: {
              ...server.headers,
              ...init?.headers,
            },
          }),
        )

      const makeUrl = (pathname: string, directory?: string, extra?: Record<string, string>) => {
        const url = new URL(pathname, server.base)
        if (directory !== undefined) url.searchParams.set("location[directory]", directory)
        for (const [key, value] of Object.entries(extra ?? {})) {
          url.searchParams.set(key, value)
        }
        return url.toString()
      }

      // 1. Auth & cross-site boundaries gate every filesystem route
      for (const req of [
        { method: "GET", url: makeUrl("/api/fs/list", projectA) },
        { method: "GET", url: makeUrl("/api/fs/read/alpha.txt", projectA) },
        { method: "POST", url: makeUrl("/api/experimental/fs/write", projectA, { path: "unauth.txt" }), body: "x" },
      ]) {
        const unauth = yield* Effect.promise(() => fetch(req.url, { method: req.method, body: req.body }))
        expect(unauth.status).toBe(401)
      }

      const crossSite = yield* fetchAuth(makeUrl("/api/fs/read/alpha.txt", projectA), {
        headers: {
          "sec-fetch-site": "cross-site",
          origin: "https://evil.example",
        },
      })
      expect(crossSite.status).toBe(403)

      // 2. Listing: active project, permitted external sibling, and another project's directory work (names only, symlink entries omitted)
      const listA = yield* fetchAuth(makeUrl("/api/fs/list", projectA))
      expect(listA.status).toBe(200)
      const listedA = (yield* Effect.promise(() => listA.json())) as {
        data: { path: string; type: string }[]
      }
      expect(listedA.data.map((entry) => entry.path)).toEqual(["real-sub" + path.sep, "alpha.txt"])

      const listExternal = yield* fetchAuth(makeUrl("/api/fs/list", projectA, { path: outside }))
      expect(listExternal.status).toBe(200)
      expect(yield* Effect.promise(() => listExternal.json())).toMatchObject({
        location: { directory: projectA },
        data: [{ path: path.relative(projectA, outsideSecret), type: "file" }],
      })

      const listB = yield* fetchAuth(makeUrl("/api/fs/list", projectA, { path: projectB }))
      expect(listB.status).toBe(200)
      expect(yield* Effect.promise(() => listB.json())).toMatchObject({
        location: { directory: projectA },
        data: [{ path: path.relative(projectA, bSecret), type: "file" }],
      })

      // Invalid NUL-byte list returns 404 FileNotFoundError instead of crashing 500
      const listNul = yield* fetchAuth(makeUrl("/api/fs/list", projectA, { path: "bad\u0000dir" }))
      expect(listNul.status).toBe(404)

      // 3. Reading: internal & internal-symlink files work; escaping symlinks, junctions, nested chains, broken links, and traversal return 404
      const okInternal = yield* fetchAuth(makeUrl("/api/fs/read/internal-link/inside.txt", projectA))
      expect(okInternal.status).toBe(200)
      expect(yield* Effect.promise(() => okInternal.text())).toBe("inside-sub")

      const forbiddenReads = [
        "/api/fs/read/..%2Foutside%2Foutside-secret.txt",
        "/api/fs/read/..%2Fproject-b%2Fsecret-b.txt",
        "/api/fs/read/ext-outside/outside-secret.txt",
        "/api/fs/read/ext-b/secret-b.txt",
        "/api/fs/read/chain-outside/outside-secret.txt",
        "/api/fs/read/broken-dir/file.txt",
        "/api/fs/read/alpha%00.txt",
        ...(hasFileSymlink ? ["/api/fs/read/file-link.txt", "/api/fs/read/broken-file.txt"] : []),
        ...(process.platform === "win32" ? ["/api/fs/read/C:secret.txt"] : []),
      ]
      for (const readPath of forbiddenReads) {
        const res = yield* fetchAuth(makeUrl(readPath, projectA))
        expect({ readPath, status: res.status }).toEqual({ readPath, status: 404 })
      }

      // 4. Writing/staging: inside active location & server staging tmp succeed; cross-project, external, symlink/junction escapes, and invalid paths fail cleanly
      const writeInternal = yield* fetchAuth(makeUrl("/api/experimental/fs/write", projectA, { path: "new/ok.txt" }), {
        method: "POST",
        headers: { "content-type": "application/octet-stream" },
        body: "inside-write",
      })
      expect(writeInternal.status).toBe(200)
      expect(yield* Effect.promise(() => fs.readFile(path.join(projectA, "new", "ok.txt"), "utf8"))).toBe("inside-write")

      const writeInternalLink = yield* fetchAuth(
        makeUrl("/api/experimental/fs/write", projectA, { path: "internal-link/written.txt" }),
        {
          method: "POST",
          headers: { "content-type": "application/octet-stream" },
          body: "internal-link-write",
        },
      )
      expect(writeInternalLink.status).toBe(200)
      expect(yield* Effect.promise(() => fs.readFile(path.join(realSub, "written.txt"), "utf8"))).toBe(
        "internal-link-write",
      )

      const infoRes = yield* fetchAuth("/api/info")
      expect(infoRes.status).toBe(200)
      const info = (yield* Effect.promise(() => infoRes.json())) as { paths: { tmp: string } }
      const stagingId = `fs-sec-${crypto.randomUUID()}`
      const stagingDir = path.join(info.paths.tmp, "uploads", stagingId)
      const stagingEscapeLink = path.join(info.paths.tmp, `bad-link-${stagingId}`)
      yield* Effect.acquireRelease(
        Effect.promise(async () => {
          await fs.symlink(outside, stagingEscapeLink, dirLinkType)
        }),
        () =>
          Effect.promise(async () => {
            await fs.rm(stagingDir, { recursive: true, force: true }).catch(() => {})
            await fs.rm(stagingEscapeLink, { recursive: true, force: true }).catch(() => {})
          }),
      )

      const stagedTarget = path.join(stagingDir, "upload.txt")
      const stageOk = yield* fetchAuth(makeUrl("/api/experimental/fs/write", projectA, { path: stagedTarget }), {
        method: "POST",
        headers: { "content-type": "application/octet-stream" },
        body: "staged-upload-bytes",
      })
      expect(stageOk.status).toBe(200)
      expect(yield* Effect.promise(() => fs.readFile(stagedTarget, "utf8"))).toBe("staged-upload-bytes")

      // External writes, cross-project writes, and symlink/junction escapes fail with 403 ForbiddenError
      const forbiddenWrites = [
        path.join(projectB, "pwned-b.txt"),
        path.join(outside, "pwned-out.txt"),
        "../outside/pwned-rel.txt",
        "../project-b/pwned-rel-b.txt",
        "ext-outside/pwned-junc.txt",
        "ext-outside/sub/pwned-junc.txt",
        "ext-b/pwned-b-junc.txt",
        "chain-outside/pwned-chain.txt",
        "broken-dir/pwned-broken.txt",
        ".",
        path.join(stagingEscapeLink, "escaped-from-tmp.txt"),
        `${stagingDir}/../../../outside-tmp-escape.txt`,
        ...(hasFileSymlink ? ["file-link.txt", "broken-file.txt"] : []),
      ]
      for (const badPath of forbiddenWrites) {
        const res = yield* fetchAuth(makeUrl("/api/experimental/fs/write", projectA, { path: badPath }), {
          method: "POST",
          headers: { "content-type": "application/octet-stream" },
          body: "malicious-write",
        })
        expect({ badPath, status: res.status }).toEqual({ badPath, status: 403 })
        expect(yield* Effect.promise(() => res.json())).toMatchObject({ _tag: "ForbiddenError" })
      }

      // Invalid write syntax (NUL byte, Windows drive-relative) returns 400 InvalidRequestError
      for (const invalidPath of ["bad\u0000.txt", ...(process.platform === "win32" ? ["C:drive-rel.txt"] : [])]) {
        const res = yield* fetchAuth(makeUrl("/api/experimental/fs/write", projectA, { path: invalidPath }), {
          method: "POST",
          headers: { "content-type": "application/octet-stream" },
          body: "invalid",
        })
        expect({ invalidPath, status: res.status }).toEqual({ invalidPath, status: 400 })
        expect(yield* Effect.promise(() => res.json())).toMatchObject({ _tag: "InvalidRequestError" })
      }

      // Confirm outside and Project B secrets stayed untouched and no rogue files were created
      expect(yield* Effect.promise(() => fs.readFile(outsideSecret, "utf8"))).toBe("outside-secret")
      expect(yield* Effect.promise(() => fs.readFile(bSecret, "utf8"))).toBe("project-b-secret")
      for (const absent of [
        path.join(projectB, "pwned-b.txt"),
        path.join(projectB, "pwned-rel-b.txt"),
        path.join(projectB, "pwned-b-junc.txt"),
        path.join(outside, "pwned-out.txt"),
        path.join(outside, "pwned-rel.txt"),
        path.join(outside, "pwned-junc.txt"),
        path.join(outside, "sub", "pwned-junc.txt"),
        path.join(outside, "pwned-chain.txt"),
        path.join(outside, "escaped-from-tmp.txt"),
        path.join(outside, "broken-target.txt"),
        path.join(tmp.path, "missing-dir", "pwned-broken.txt"),
      ]) {
        expect(yield* Effect.promise(() => fs.stat(absent).then(() => true, () => false))).toBe(false)
      }

      // 5. Missing or invalid location[directory] context handling
      const missingContext = yield* fetchAuth(makeUrl("/api/fs/list"))
      expect(missingContext.status).toBe(200)
      const defaultInfo = (yield* Effect.promise(() => missingContext.json())) as { location: { directory: string } }
      expect(path.resolve(defaultInfo.location.directory)).toBe(path.resolve(process.cwd()))

      for (const badLocation of [
        path.join(tmp.path, "does-not-exist"),
        path.join(projectA, "alpha.txt"),
        "relative-project-dir",
        "../outside",
        path.join(projectA, "bad\u0000dir"),
        ...(process.platform === "win32" ? ["C:relative-drive"] : []),
      ]) {
        const res = yield* fetchAuth(makeUrl("/api/fs/read/", badLocation))
        expect({ badLocation, status: res.status }).toEqual({ badLocation, status: 404 })
        expect(yield* Effect.promise(() => res.json())).toMatchObject({ _tag: "LocationNotFoundError" })
      }
    }),
  30_000,
)
