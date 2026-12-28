#!/usr/bin/env bun
import { $ } from "bun"
import { assertPtyHelper } from "@jocode/script/notices"
import { copyFile, exists, mkdir, rm } from "node:fs/promises"
import path from "node:path"
import { BUNDLED_MODULES, copyBuiltCliToResources, getCurrentCli, resolveChannel } from "./utils"
import { verifyBundles } from "./verify-bundles"

// Prepares resources/ (icons, metainfo, the bundled CLI) for JOCODE_CHANNEL and builds the app into out/.
// Desktop builds require a locally built CLI in ../cli/dist; upstream npm downloads are disabled.
const dir = path.resolve(import.meta.dir, "..")

const cli = path.resolve(dir, process.env.JOCODE_CLI_DIST ?? process.env.OPENCODE_CLI_DIST ?? "../cli/dist")

const channel = resolveChannel()

process.chdir(dir)

await $`bun ./script/copy-icons.ts ${channel}`

await $`bun ./script/copy-metainfo.ts ${channel}`

const targetPkg = getCurrentCli().package.replace("@jocode/", "")

const built = await exists(path.join(cli, targetPkg))

if (!built)
  throw new Error(
    `Missing locally built CLI artifact at ${path.join(cli, targetPkg)}. Build the JoCode CLI locally first; downloading upstream @opencode/cli packages is disabled.`,
  )

if (getCurrentCli().os === "win32")
  assertPtyHelper(path.join(cli, targetPkg), await Bun.file(path.join(cli, targetPkg, "THIRD_PARTY_NOTICES.txt")).text())

await copyBuiltCliToResources(cli)

// The bundled CLI's own third-party notices ship next to it.
await copyFile(path.join(cli, targetPkg, "THIRD_PARTY_NOTICES.txt"), "resources/jocode-cli.notices.txt")

// electron-vite lists what it bundles, for the packaged app's notices.
await mkdir(path.dirname(BUNDLED_MODULES), { recursive: true })

await rm(BUNDLED_MODULES, { force: true })

await $`bunx electron-vite build`.env({ ...process.env, JOCODE_BUNDLED_MODULES: path.join(dir, BUNDLED_MODULES) })

await verifyBundles(path.join(dir, "out"))
