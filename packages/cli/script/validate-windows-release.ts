#!/usr/bin/env bun

import path from "node:path"
import {
  type ReleaseBuildContext,
  resolveReleaseProvenance,
  validateWindowsReleaseArtifacts,
} from "./windows-dist"

const cliDir = path.resolve(import.meta.dirname, "..")

function readArg(argv: readonly string[], prefix: string): string | undefined {
  return argv.find((arg) => arg.startsWith(prefix))?.slice(prefix.length).trim() || undefined
}

export function resolveValidationExpectations(
  cwd: string,
  argv: readonly string[],
  env: Readonly<Record<string, string | undefined>>,
): {
  readonly expectedVersion: string | undefined
  readonly expectedBuildContext: ReleaseBuildContext
  readonly expectedWorkflowRunId: string
  readonly expectedCommitSha: string | undefined
} {
  const expectedVersion = (env.JOCODE_VERSION?.trim() || env.OPENCODE_VERSION?.trim())?.replace(/^v/, "") || undefined
  if (env.GITHUB_ACTIONS === "true") {
    const provenance = resolveReleaseProvenance(cwd, env)
    return {
      expectedVersion,
      expectedBuildContext: provenance.buildContext,
      expectedWorkflowRunId: provenance.workflowRunId,
      expectedCommitSha: provenance.commitSha,
    }
  }

  const cliContext = readArg(argv, "--expected-build-context=")
  if (cliContext === "github-actions") {
    const runId = readArg(argv, "--expected-run-id=")
    const commitSha = readArg(argv, "--expected-commit=")
    if (!runId || !commitSha) {
      throw new Error("--expected-build-context=github-actions requires --expected-run-id= and --expected-commit=")
    }
    return {
      expectedVersion,
      expectedBuildContext: "github-actions",
      expectedWorkflowRunId: runId,
      expectedCommitSha: commitSha,
    }
  }
  if (cliContext && cliContext !== "local") {
    throw new Error(`Invalid --expected-build-context value: "${cliContext}"`)
  }

  const provenance = resolveReleaseProvenance(cwd, env)
  return {
    expectedVersion,
    expectedBuildContext: provenance.buildContext,
    expectedWorkflowRunId: provenance.workflowRunId,
    expectedCommitSha: provenance.commitSha === "unknown" ? undefined : provenance.commitSha,
  }
}

if (import.meta.main) {
  const argv = process.argv.slice(2)
  const distDir = path.resolve(cliDir, readArg(argv, "--dist-dir=") ?? path.join("dist", "windows-x64"))
  const releaseDir = path.resolve(cliDir, readArg(argv, "--release-dir=") ?? path.join("dist", "release"))
  const expectations = resolveValidationExpectations(cliDir, argv, process.env)

  const verified = await validateWindowsReleaseArtifacts({
    distDir,
    releaseDir,
    expectedVersion: expectations.expectedVersion,
    expectedBuildContext: expectations.expectedBuildContext,
    expectedWorkflowRunId: expectations.expectedWorkflowRunId,
    expectedCommitSha: expectations.expectedCommitSha,
  })

  console.log(
    JSON.stringify(
      {
        verified: true,
        distDir: verified.distDir,
        releaseDir: verified.releaseDir,
        metadata: verified.metadata,
      },
      null,
      2,
    ),
  )
}
