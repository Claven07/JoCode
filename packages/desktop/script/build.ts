#!/usr/bin/env bun
import { $ } from "bun"
import { exists } from "node:fs/promises"
import path from "node:path"
import { copyBuiltCliToResources, getCurrentCli, resolveChannel } from "./utils"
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
    `Missing locally built CLI artifact at ${path.join(cli, targetPkg)}. Build the JoCode CLI locally first; downloading upstream @jocode/cli packages is disabled.`,
  )

await copyBuiltCliToResources(cli)

await $`bunx electron-vite build`

await verifyBundles(path.join(dir, "out"))
