#!/usr/bin/env bun
// Writes a packaged app's licenses into its resources: JoCode's LICENSE, and THIRD_PARTY_NOTICES.txt for what
// electron-vite bundled (listed by script/build.ts) and what app.asar carries. The bundled CLI ships its own notices,
// and Electron's are LICENSE.electron.txt and LICENSES.chromium.html beside the app. electron-builder's afterPack
// runs this with the resources directory.
import { asarNotices, renderNotices, webUiNotices } from "@jocode/script/notices"
import { copyFile } from "node:fs/promises"
import path from "node:path"
import { BUNDLED_MODULES } from "./utils"

const resources = process.argv[2]

if (!resources) throw new Error("Usage: bun script/notices.ts <resources directory>")

const dir = path.resolve(import.meta.dir, "..")

await Bun.write(
  path.join(resources, "THIRD_PARTY_NOTICES.txt"),
  await renderNotices("JoCode Desktop", [
    ...(await webUiNotices(path.join(dir, BUNDLED_MODULES), { serviceWorker: false })),
    ...(await asarNotices(path.join(resources, "app.asar"))),
  ]),
)

await copyFile(path.resolve(dir, "../../LICENSE"), path.join(resources, "LICENSE"))
