#!/usr/bin/env bun

import { existsSync } from "node:fs"
import path from "node:path"
import { packageWindowsPortable } from "./windows-dist"

const cliDir = path.resolve(import.meta.dirname, "..")
const distDir = path.resolve(
  cliDir,
  process.argv.find((arg) => arg.startsWith("--dist-dir="))?.slice("--dist-dir=".length) ?? path.join("dist", "windows-x64"),
)
const releaseDir = path.resolve(
  cliDir,
  process.argv.find((arg) => arg.startsWith("--release-dir="))?.slice("--release-dir=".length) ??
    path.join("dist", "release"),
)

if (!existsSync(path.join(distDir, "jocode.exe"))) {
  throw new Error(`Missing standalone build at ${distDir}. Run "bun run build:windows" first.`)
}

const result = await packageWindowsPortable({
  distDir,
  releaseDir,
  expectedArch: "x64",
  version: process.env.JOCODE_VERSION?.trim() || process.env.OPENCODE_VERSION?.trim() || undefined,
})
const savingsPercent = ((1 - result.compressionRatio) * 100).toFixed(2)
console.log(
  JSON.stringify(
    {
      zipPath: result.zipPath,
      sha256SumsPath: result.sha256SumsPath,
      zipSha256Path: result.zipSha256Path,
      releaseMetadataPath: result.releaseMetadataPath,
      metadata: result.metadata,
      totalUncompressedBytes: result.totalUncompressedBytes,
      zipBytes: result.zipBytes,
      compressionRatio: Number(result.compressionRatio.toFixed(4)),
      spaceSavingsPercent: Number(savingsPercent),
    },
    null,
    2,
  ),
)
