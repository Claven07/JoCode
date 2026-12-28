#!/usr/bin/env bun

import path from "node:path"
import pkg from "../package.json"

const SEMVER_PATTERN = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/

export function resolveWindowsBuildEnv(
  env: Readonly<Record<string, string | undefined>>,
  args: readonly string[],
  fallbackVersion = pkg.version,
): {
  readonly version: string
  readonly channel: string
  readonly target: string
  readonly addSkipInstall: boolean
} {
  const targetArg = args.find((arg) => arg.startsWith("--target="))?.slice("--target=".length).trim()
  const hasBaselineArg = args.includes("--baseline")
  const rawVersion = env.JOCODE_VERSION?.trim() || env.OPENCODE_VERSION?.trim()
  const version = (rawVersion || fallbackVersion).replace(/^v/, "")
  if (!SEMVER_PATTERN.test(version)) {
    throw new Error(`Invalid JoCode Windows build version: "${rawVersion || fallbackVersion}"`)
  }
  const rawChannel = env.JOCODE_CHANNEL?.trim() || env.OPENCODE_CHANNEL?.trim()
  const channel = rawChannel || (version.startsWith("0.0.0-") ? "dev" : "latest")
  if (!/^[a-zA-Z0-9._-]+$/.test(channel)) {
    throw new Error(`Invalid JoCode Windows build channel: "${channel}"`)
  }
  const target = targetArg || env.JOCODE_TARGET?.trim() || env.OPENCODE_TARGET?.trim() || (hasBaselineArg ? "windows-x64-baseline" : "windows-x64")
  if (!target.startsWith("windows-")) {
    throw new Error(`build-windows.ts only supports Windows targets, got "${target}"`)
  }
  const addSkipInstall = !args.includes("--skip-install") && !hasBaselineArg && !target.endsWith("-baseline")
  return { version, channel, target, addSkipInstall }
}

if (import.meta.main) {
  const args = process.argv.slice(2)
  const resolved = resolveWindowsBuildEnv(process.env, args)
  process.env.JOCODE_VERSION = resolved.version
  process.env.JOCODE_CHANNEL = resolved.channel
  process.env.JOCODE_TARGET = resolved.target
  if (resolved.addSkipInstall) {
    // Host-native Windows builds use workspace-installed packages without mutating lockfiles.
    process.argv.push("--skip-install")
  }

  await import(path.resolve(import.meta.dirname, "build.ts"))
}
