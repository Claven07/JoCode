import { expect } from "bun:test"
import { Context, Effect, Layer } from "effect"
import { HttpEffect, HttpRouter, HttpServer } from "effect/http"
import { tmpdirScoped } from "../../core/test/fixture/tmpdir"
import { it } from "../../core/test/lib/effect"
import { createRoutes } from "../src/routes"
import { pluginsLoaded } from "./fixture/routes"

it.live("validates API keys via upstream probe, allows offline fallback on outages, and persists global default model", () =>
  Effect.gen(function* () {
    const tmp = yield* tmpdirScoped("opencode-provider-onboarding-")
    let upstreamMode: "200" | "401" | "503" = "401"

    const upstream = Bun.serve({
      port: 0,
      hostname: "127.0.0.1",
      fetch(req) {
        const url = new URL(req.url)
        if (url.pathname.endsWith("/models")) {
          if (upstreamMode === "401") {
            return Response.json(
              { error: { message: "Invalid key provided: sk-proj-badsecret12345" } },
              { status: 401 },
            )
          }
          if (upstreamMode === "503") {
            return Response.json({ error: { message: "Upstream temporarily overloaded" } }, { status: 503 })
          }
          return Response.json({ data: [{ id: "gpt-4.1" }] }, { status: 200 })
        }
        return new Response("Not found", { status: 404 })
      },
    })

    const upstreamBaseURL = `http://127.0.0.1:${upstream.port}/v1`

    const result = yield* Effect.ensuring(
      Effect.gen(function* () {
        const context = yield* Layer.build(
          createRoutes({
            password: "secret",
            database: { path: ":memory:" },
            models: { fetch: false },
            fs: { filewatcher: false },
            config: {
              directory: tmp.path,
              project: false,
              content: JSON.stringify({
                providers: {
                  custom: {
                    name: "Mock OpenAI",
                    package: "@opencode/ai/providers/openai-compatible",
                    settings: { baseURL: upstreamBaseURL },
                    models: { "gpt-4.1": {} },
                  },
                },
              }),
            },
          }).pipe(Layer.provide(HttpServer.layerServices)),
        )

        const handler = Context.get(context, HttpRouter.HttpRouter)
          .asHttpEffect()
          .pipe(HttpEffect.toWebHandlerWith(context))

        const request = (method: "GET" | "POST" | "PATCH" | "DELETE", route: string, body?: unknown) =>
          Effect.promise(async (signal) => {
            const url = new URL(route, "http://opencode.local")
            url.searchParams.set("location[directory]", tmp.path)
            const response = await handler(
              new Request(url, {
                method,
                headers: {
                  authorization: `Basic ${btoa("opencode:secret")}`,
                  ...(body === undefined ? {} : { "content-type": "application/json" }),
                },
                body: body === undefined ? undefined : JSON.stringify(body),
                signal,
              }),
            )
            return {
              status: response.status,
              body: response.status === 204 ? undefined : await response.json(),
            }
          })

        yield* pluginsLoaded(context, tmp.path)

        // 1. Invalid key with validate: true fails without saving credential and redacts the key.
        upstreamMode = "401"
        const rejected = yield* request("POST", "/api/integration/custom/connect/key", {
          key: "sk-proj-badsecret12345",
          validate: true,
        })
        expect(rejected.status).toBe(400)
        expect(rejected.body).toMatchObject({ _tag: "InvalidRequestError", kind: "integration_authorization" })
        expect(JSON.stringify(rejected.body)).not.toContain("sk-proj-badsecret12345")
        expect((yield* request("GET", "/api/credential")).body.data).toEqual([])

        // 2. Transient outage fails verification with outage kind, then saving with validate: false succeeds.
        upstreamMode = "503"
        const outage = yield* request("POST", "/api/integration/custom/connect/key", {
          key: "sk-proj-outagekey12345",
          validate: true,
        })
        expect(outage.status).toBe(400)
        expect(outage.body).toMatchObject({ _tag: "InvalidRequestError", kind: "integration_unavailable" })
        expect((yield* request("GET", "/api/credential")).body.data).toEqual([])

        const skipped = yield* request("POST", "/api/integration/custom/connect/key", {
          key: "sk-proj-outagekey12345",
          validate: false,
        })
        expect(skipped.status).toBe(204)
        const storedAfterSkip = (yield* request("GET", "/api/credential")).body.data as Array<{
          id: string
          integrationID: string
        }>
        expect(storedAfterSkip.length).toBe(1)
        expect(storedAfterSkip[0]?.integrationID).toBe("custom")
        const integrationsAfterSkip = yield* request("GET", "/api/integration")
        expect(JSON.stringify(integrationsAfterSkip.body)).not.toContain("sk-proj-outagekey12345")

        // Remove skipped credential before testing verified save.
        yield* request("DELETE", `/api/credential/${encodeURIComponent(storedAfterSkip[0]!.id)}`)

        // 3. Valid key with validate: true succeeds and /api/integration listing never echoes the secret.
        upstreamMode = "200"
        const verified = yield* request("POST", "/api/integration/custom/connect/key", {
          key: "sk-proj-goodsecret9999",
          validate: true,
        })
        expect(verified.status).toBe(204)
        const credentials = (yield* request("GET", "/api/credential")).body.data as Array<{ id: string }>
        expect(credentials.length).toBe(1)
        const integrationsAfterSave = yield* request("GET", "/api/integration")
        expect(JSON.stringify(integrationsAfterSave.body)).not.toContain("sk-proj-goodsecret9999")

        // 4. Patch global default model and clear it cleanly back to automatic.
        const patched = yield* request("PATCH", "/api/experimental/config", { model: "custom/gpt-4.1" })
        expect(patched.status).toBe(204)
        const cfg1 = (yield* request("GET", "/api/config")).body as Array<{
          type: string
          info?: { model?: unknown }
        }>
        expect(
          cfg1.some((entry) => {
            if (entry.type !== "document" || !entry.info?.model) return false
            if (typeof entry.info.model === "string") return entry.info.model === "custom/gpt-4.1"
            const m = entry.info.model as { providerID?: string; model?: string }
            return m.providerID === "custom" && m.model === "gpt-4.1"
          }),
        ).toBe(true)

        const cleared = yield* request("PATCH", "/api/experimental/config", { model: null })
        expect(cleared.status).toBe(204)
        const cfg2 = (yield* request("GET", "/api/config")).body as Array<{
          type: string
          info?: { model?: unknown }
        }>
        expect(cfg2.some((entry) => entry.type === "document" && entry.info?.model !== undefined)).toBe(false)
      }),
      Effect.sync(() => {
        void upstream.stop(true)
      }),
    )

    return result
  }),
)
