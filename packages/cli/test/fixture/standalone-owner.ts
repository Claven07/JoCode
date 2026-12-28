import { Effect } from "effect"
import { Service } from "@jocode/client/effect/service"
import path from "node:path"
import { Standalone } from "../../src/services/standalone"

process.chdir(path.join(import.meta.dir, "../../../.."))

await Effect.runPromise(
  Effect.scoped(
    Effect.gen(function* () {
      const endpoint = yield* Standalone.start({
        // Outside packages/cli, Bun does not load its bunfig.toml, so the source server needs the Solid preload that
        // selfCommand() would add.
        command: [
          process.execPath,
          `--preload=${path.join(import.meta.dir, "../../node_modules/@opentui/solid/scripts/preload.js")}`,
          path.join(import.meta.dir, "../../src/index.ts"),
          "serve",
        ],
      })
      const response = yield* Effect.promise(() =>
        fetch(new URL("/api/info", endpoint.url), { headers: Service.headers(endpoint) }),
      )
      console.log(`STANDALONE_READY ${endpoint.pid} ${endpoint.url} ${response.status}`)
      return yield* Effect.never
    }),
  ),
)
