import { describe, expect, test } from "bun:test"
import { existsSync } from "node:fs"
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises"
import os from "node:os"
import path from "node:path"
import { jocodePtyHelper } from "@jocode/script/notices"
import cliPkg from "../package.json"
import { resolveWindowsBuildEnv } from "../script/build-windows"
import { resolveValidationExpectations } from "../script/validate-windows-release"
import {
  buildWindowsReleaseMetadata,
  CHECKSUM_MANIFEST_NAME,
  packageWindowsPortable,
  PORTABLE_ZIP_NAME,
  readGitCommitSha,
  RELEASE_METADATA_NAME,
  resolveReleaseProvenance,
  validateWindowsReleaseArtifacts,
  validateWindowsReleaseMetadata,
  WINDOWS_RELEASE_FILES,
  ZIP_CHECKSUM_NAME,
} from "../script/windows-dist"

const cliDir = path.resolve(import.meta.dirname, "..")
const repoRoot = path.resolve(cliDir, "..", "..")
const workflowPath = path.join(repoRoot, ".github", "workflows", "windows-release.yml")
const builtExePath = path.join(cliDir, "dist", "windows-x64", "jocode.exe")
const builtZipPath = path.join(cliDir, "dist", "release", PORTABLE_ZIP_NAME)
const builtMetadataPath = path.join(cliDir, "dist", "release", RELEASE_METADATA_NAME)

const SAMPLE_ZIP_SHA = "a".repeat(64)
const SAMPLE_EXE_SHA = "b".repeat(64)
const SAMPLE_COMMIT_SHA = "1689bc1daebe91e237cdc6249916b86bd3ee492f"

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}

function makeSyntheticPe(machine: number, payload = "synthetic-jocode") {
  const buf = Buffer.alloc(256 + payload.length, 0)
  buf.write("MZ", 0, "ascii")
  buf.writeUInt32LE(0x40, 0x3c)
  buf.writeUInt32LE(0x4550, 0x40)
  buf.writeUInt16LE(machine, 0x44)
  buf.write(payload, 256, "utf8")
  return buf
}

async function createCleanSyntheticDist(dir: string, options?: { readonly arch?: "x64" | "arm64"; readonly version?: string }) {
  const arch = options?.arch ?? "x64"
  const version = options?.version ?? "2.4.4"
  await mkdir(dir, { recursive: true })
  await writeFile(path.join(dir, "jocode.exe"), makeSyntheticPe(arch === "arm64" ? 0xaa64 : 0x8664, `jocode-${version}`.repeat(32)))
  await writeFile(
    path.join(dir, "LICENSE"),
    "MIT License\n\nPermission is hereby granted, free of charge, to any person obtaining a copy of this software\n",
  )
  await writeFile(
    path.join(dir, "THIRD_PARTY_NOTICES.txt"),
    `JoCode / OpenCode (MIT)\nBun Runtime\n${jocodePtyHelper.name}\n`,
  )
  await writeFile(
    path.join(dir, "README.txt"),
    `JoCode Standalone Windows Distribution\r\nVersion: ${version}\r\nChannel: latest\r\n`,
  )
}

describe("Windows release metadata, provenance & CI validation", () => {
  test("buildWindowsReleaseMetadata distinguishes local vs github-actions metadata and rejects spoofing", () => {
    const githubMeta = buildWindowsReleaseMetadata({
      version: "v2.4.4",
      artifactSize: 123456,
      sha256: SAMPLE_ZIP_SHA.toUpperCase(),
      executableSha256: SAMPLE_EXE_SHA,
      buildContext: "github-actions",
      workflowRunId: "987654321",
      commitSha: SAMPLE_COMMIT_SHA.toUpperCase(),
    })

    expect(githubMeta).toEqual({
      product: "JoCode",
      version: "2.4.4",
      target: "windows-x64",
      architecture: "x64",
      buildContext: "github-actions",
      artifactFilename: PORTABLE_ZIP_NAME,
      artifactSize: 123456,
      sha256: SAMPLE_ZIP_SHA,
      executableFilename: "jocode.exe",
      executableSha256: SAMPLE_EXE_SHA,
      workflowRunId: "987654321",
      commitSha: SAMPLE_COMMIT_SHA,
    })

    const localMeta = buildWindowsReleaseMetadata({
      version: "2.4.4",
      artifactSize: 123456,
      sha256: SAMPLE_ZIP_SHA,
      executableSha256: SAMPLE_EXE_SHA,
      buildContext: "local",
      commitSha: SAMPLE_COMMIT_SHA,
    })
    expect(localMeta.buildContext).toBe("local")
    expect(localMeta.workflowRunId).toBe("local")

    // Prevent claiming local context with a CI run ID, or github-actions context with "local"/"unknown"
    expect(() =>
      buildWindowsReleaseMetadata({
        version: "2.4.4",
        artifactSize: 100,
        sha256: SAMPLE_ZIP_SHA,
        executableSha256: SAMPLE_EXE_SHA,
        buildContext: "local",
        workflowRunId: "987654321",
      }),
    ).toThrow(/Local release metadata must set workflowRunId to "local"/)

    expect(() =>
      buildWindowsReleaseMetadata({
        version: "2.4.4",
        artifactSize: 100,
        sha256: SAMPLE_ZIP_SHA,
        executableSha256: SAMPLE_EXE_SHA,
        buildContext: "github-actions",
        workflowRunId: "local",
        commitSha: SAMPLE_COMMIT_SHA,
      }),
    ).toThrow(/requires numeric workflowRunId/)

    expect(() =>
      buildWindowsReleaseMetadata({
        version: "2.4.4",
        artifactSize: 100,
        sha256: SAMPLE_ZIP_SHA,
        executableSha256: SAMPLE_EXE_SHA,
        buildContext: "github-actions",
        workflowRunId: "987654321",
        commitSha: "unknown",
      }),
    ).toThrow(/requires 40-char commitSha/)

    expect(() =>
      buildWindowsReleaseMetadata({
        version: "invalid",
        artifactSize: 100,
        sha256: SAMPLE_ZIP_SHA,
        executableSha256: SAMPLE_EXE_SHA,
      }),
    ).toThrow(/Invalid JoCode release version/)
  })

  test("resolveReleaseProvenance enforces local vs hosted GitHub context and rejects commit mismatches", () => {
    const headSha = readGitCommitSha(cliDir)
    expect(headSha).toMatch(/^[0-9a-f]{40}$/)

    // Outside GitHub Actions, ambient GITHUB_RUN_ID or GITHUB_SHA cannot forge hosted metadata
    const localProv = resolveReleaseProvenance(cliDir, {
      GITHUB_ACTIONS: "false",
      GITHUB_RUN_ID: "999999",
      GITHUB_SHA: "0".repeat(40),
    })
    expect(localProv).toEqual({
      buildContext: "local",
      workflowRunId: "local",
      commitSha: headSha,
    })

    // Inside GitHub Actions, run ID and checked-out SHA are mandatory and cross-checked
    const ciProv = resolveReleaseProvenance(cliDir, {
      GITHUB_ACTIONS: "true",
      GITHUB_RUN_ID: "12345678",
      GITHUB_SHA: headSha,
    })
    expect(ciProv).toEqual({
      buildContext: "github-actions",
      workflowRunId: "12345678",
      commitSha: headSha,
    })

    expect(() =>
      resolveReleaseProvenance(cliDir, {
        GITHUB_ACTIONS: "true",
        GITHUB_RUN_ID: "12345678",
        GITHUB_SHA: "f".repeat(40),
      }),
    ).toThrow(/does not match GITHUB_SHA/)

    expect(() =>
      resolveReleaseProvenance(cliDir, {
        GITHUB_ACTIONS: "true",
        GITHUB_RUN_ID: "local",
        GITHUB_SHA: headSha,
      }),
    ).toThrow(/missing numeric GITHUB_RUN_ID/)

    // Local validation defaults to local context so forged hosted metadata is caught
    const localValidation = resolveValidationExpectations(cliDir, [], { JOCODE_VERSION: "" })
    expect(localValidation.expectedBuildContext).toBe("local")
    expect(localValidation.expectedWorkflowRunId).toBe("local")
    expect(localValidation.expectedVersion).toBeUndefined()

    const ciValidation = resolveValidationExpectations(cliDir, [], {
      GITHUB_ACTIONS: "true",
      GITHUB_RUN_ID: "555666",
      GITHUB_SHA: headSha,
      JOCODE_VERSION: "v2.4.4",
    })
    expect(ciValidation).toEqual({
      expectedVersion: "2.4.4",
      expectedBuildContext: "github-actions",
      expectedWorkflowRunId: "555666",
      expectedCommitSha: headSha,
    })
  })

  test("resolveWindowsBuildEnv handles blank and explicit version/channel inputs", () => {
    expect(resolveWindowsBuildEnv({}, [], "2.4.4")).toEqual({
      version: "2.4.4",
      channel: "latest",
      target: "windows-x64",
      addSkipInstall: true,
    })

    expect(
      resolveWindowsBuildEnv({ JOCODE_VERSION: "   ", JOCODE_CHANNEL: "  ", OPENCODE_TARGET: "" }, [], "2.4.4"),
    ).toEqual({
      version: "2.4.4",
      channel: "latest",
      target: "windows-x64",
      addSkipInstall: true,
    })

    expect(
      resolveWindowsBuildEnv({ JOCODE_VERSION: " v2.5.0-beta.1 ", JOCODE_CHANNEL: "beta" }, [], "2.4.4"),
    ).toEqual({
      version: "2.5.0-beta.1",
      channel: "beta",
      target: "windows-x64",
      addSkipInstall: true,
    })

    expect(resolveWindowsBuildEnv({ JOCODE_VERSION: "0.0.0-dev-1" }, ["--baseline"], "2.4.4")).toEqual({
      version: "0.0.0-dev-1",
      channel: "dev",
      target: "windows-x64-baseline",
      addSkipInstall: false,
    })

    // windows-release.yml passes the workflow inputs under the OPENCODE_ names.
    expect(resolveWindowsBuildEnv({ OPENCODE_VERSION: "2.5.0", OPENCODE_CHANNEL: "beta" }, [], "2.4.4")).toMatchObject({
      version: "2.5.0",
      channel: "beta",
    })
    expect(resolveValidationExpectations(cliDir, [], { OPENCODE_VERSION: "2.5.0" }).expectedVersion).toBe("2.5.0")

    expect(() => resolveWindowsBuildEnv({ JOCODE_VERSION: "not-semver" }, [], "2.4.4")).toThrow(
      /Invalid JoCode Windows build version/,
    )
    expect(() => resolveWindowsBuildEnv({ OPENCODE_TARGET: "linux-x64" }, [], "2.4.4")).toThrow(
      /only supports Windows targets/,
    )
  })

  test("validateWindowsReleaseMetadata rejects unexpected keys, wrong types, upstream branding, and mismatches", () => {
    const valid = buildWindowsReleaseMetadata({
      version: "2.4.4",
      artifactSize: 2048,
      sha256: SAMPLE_ZIP_SHA,
      executableSha256: SAMPLE_EXE_SHA,
      buildContext: "github-actions",
      workflowRunId: "1001",
      commitSha: SAMPLE_COMMIT_SHA,
    })
    const validJson = JSON.stringify(valid)

    expect(
      validateWindowsReleaseMetadata(validJson, {
        version: "2.4.4",
        artifactSize: 2048,
        sha256: SAMPLE_ZIP_SHA,
        executableSha256: SAMPLE_EXE_SHA,
        buildContext: "github-actions",
        workflowRunId: "1001",
        commitSha: SAMPLE_COMMIT_SHA,
      }),
    ).toEqual(valid)

    expect(() => validateWindowsReleaseMetadata("{bad json")).toThrow(/Invalid release-metadata\.json JSON/)
    expect(() => validateWindowsReleaseMetadata(JSON.stringify({ ...valid, hostedVerified: true }))).toThrow(
      /Unexpected keys/,
    )
    expect(() => validateWindowsReleaseMetadata(JSON.stringify({ ...valid, product: "OpenCode" }))).toThrow(
      /Unexpected product/,
    )
    expect(() => validateWindowsReleaseMetadata(JSON.stringify({ ...valid, target: "linux-x64" }))).toThrow(
      /Unexpected target/,
    )
    expect(() => validateWindowsReleaseMetadata(JSON.stringify({ ...valid, architecture: "arm64" }))).toThrow(
      /Unexpected architecture/,
    )
    expect(() => validateWindowsReleaseMetadata(JSON.stringify({ ...valid, artifactSize: "2048" }))).toThrow(
      /must be a number/,
    )
    expect(() => validateWindowsReleaseMetadata(validJson, { buildContext: "local" })).toThrow(
      /Metadata buildContext mismatch/,
    )
    expect(() => validateWindowsReleaseMetadata(validJson, { workflowRunId: "2002" })).toThrow(
      /Metadata workflowRunId mismatch/,
    )
    expect(() => validateWindowsReleaseMetadata(validJson, { commitSha: "f".repeat(40) })).toThrow(
      /Metadata commitSha mismatch/,
    )
    expect(() => validateWindowsReleaseMetadata(validJson, { sha256: "c".repeat(64) })).toThrow(/SHA-256 mismatch/)
  })

  test.skipIf(process.platform !== "win32")(
    "packageWindowsPortable & validateWindowsReleaseArtifacts enforce provenance and detect tampering",
    async () => {
      const root = await mkdtemp(path.join(os.tmpdir(), "jocode-rel-ci-"))
      const headSha = readGitCommitSha(cliDir)
      try {
        const distDir = path.join(root, "dist", "windows-x64")
        const releaseDir = path.join(root, "dist", "release")
        await createCleanSyntheticDist(distDir, { version: "2.4.4" })

        // Local packaging ignores ambient CI run variables
        const localPack = await packageWindowsPortable({
          distDir,
          releaseDir,
          version: "2.4.4",
          env: { GITHUB_RUN_ID: "999999", GITHUB_SHA: "0".repeat(40) },
          skipBinaryExec: true,
        })
        expect(localPack.metadata.buildContext).toBe("local")
        expect(localPack.metadata.workflowRunId).toBe("local")
        expect(localPack.metadata.commitSha).toBe(headSha)

        // Cannot pass validation if falsely asserting hosted GitHub provenance against a local bundle
        await expect(
          validateWindowsReleaseArtifacts({
            distDir,
            releaseDir,
            expectedBuildContext: "github-actions",
            skipBinaryExec: true,
          }),
        ).rejects.toThrow(/Metadata buildContext mismatch/)

        // Explicit hosted CI env produces validated github-actions provenance
        const ciPack = await packageWindowsPortable({
          distDir,
          releaseDir,
          version: "2.4.4",
          env: {
            GITHUB_ACTIONS: "true",
            GITHUB_RUN_ID: "424242",
            GITHUB_SHA: headSha,
          },
          skipBinaryExec: true,
        })
        expect(ciPack.metadata.buildContext).toBe("github-actions")
        expect(ciPack.metadata.workflowRunId).toBe("424242")
        expect(ciPack.metadata.commitSha).toBe(headSha)

        await validateWindowsReleaseArtifacts({
          distDir,
          releaseDir,
          expectedVersion: "2.4.4",
          expectedBuildContext: "github-actions",
          expectedWorkflowRunId: "424242",
          expectedCommitSha: headSha,
          skipBinaryExec: true,
        })

        // Local validation without hosted override rejects forged/CI metadata
        await expect(
          validateWindowsReleaseArtifacts({
            distDir,
            releaseDir,
            expectedBuildContext: "local",
            expectedWorkflowRunId: "local",
            skipBinaryExec: true,
          }),
        ).rejects.toThrow(/Metadata buildContext mismatch/)

        // Reject forbidden extra files (.env, .pdb, temp artifacts) in releaseDir or distDir
        await writeFile(path.join(releaseDir, ".env"), "SECRET=1\n")
        await expect(validateWindowsReleaseArtifacts({ distDir, releaseDir, skipBinaryExec: true })).rejects.toThrow(
          /Unexpected files/,
        )
        await rm(path.join(releaseDir, ".env"))

        await writeFile(path.join(distDir, "jocode.pdb"), "debug-symbols")
        await expect(validateWindowsReleaseArtifacts({ distDir, releaseDir, skipBinaryExec: true })).rejects.toThrow(
          /Unexpected files/,
        )
        await rm(path.join(distDir, "jocode.pdb"))

        await writeFile(path.join(distDir, "staging.tmp"), "temp-file")
        await expect(validateWindowsReleaseArtifacts({ distDir, releaseDir, skipBinaryExec: true })).rejects.toThrow(
          /Unexpected files/,
        )
        await rm(path.join(distDir, "staging.tmp"))

        // Reject checksum tampering in SHA256SUMS and single-file .sha256
        const origSums = await readFile(path.join(releaseDir, CHECKSUM_MANIFEST_NAME), "utf8")
        await writeFile(path.join(releaseDir, CHECKSUM_MANIFEST_NAME), `${"0".repeat(64)}  ${PORTABLE_ZIP_NAME}\n`)
        await expect(validateWindowsReleaseArtifacts({ distDir, releaseDir, skipBinaryExec: true })).rejects.toThrow(
          /digest mismatch/,
        )
        await writeFile(path.join(releaseDir, CHECKSUM_MANIFEST_NAME), origSums)

        const origZipSum = await readFile(path.join(releaseDir, ZIP_CHECKSUM_NAME), "utf8")
        await writeFile(path.join(releaseDir, ZIP_CHECKSUM_NAME), `${"0".repeat(64)}  ${PORTABLE_ZIP_NAME}\n`)
        await expect(validateWindowsReleaseArtifacts({ distDir, releaseDir, skipBinaryExec: true })).rejects.toThrow(
          /digest mismatch/,
        )
        await writeFile(path.join(releaseDir, ZIP_CHECKSUM_NAME), origZipSum)

        // Reject tampered release-metadata.json fields
        const origMeta = await readFile(path.join(releaseDir, RELEASE_METADATA_NAME), "utf8")
        await writeFile(
          path.join(releaseDir, RELEASE_METADATA_NAME),
          JSON.stringify({ ...ciPack.metadata, commitSha: "f".repeat(40) }),
        )
        await expect(
          validateWindowsReleaseArtifacts({
            distDir,
            releaseDir,
            expectedCommitSha: headSha,
            skipBinaryExec: true,
          }),
        ).rejects.toThrow(/commitSha mismatch/)
        await writeFile(path.join(releaseDir, RELEASE_METADATA_NAME), origMeta)

        // Reject requested version mismatch against packaged artifact
        await expect(
          packageWindowsPortable({
            distDir,
            releaseDir,
            version: "9.9.9",
            skipBinaryExec: true,
          }),
        ).rejects.toThrow(/does not match requested release version/)

        // Reject non-x64 PE binary (ARM64)
        const armDist = path.join(root, "dist", "windows-arm64")
        await createCleanSyntheticDist(armDist, { arch: "arm64", version: "2.4.4" })
        await expect(
          validateWindowsReleaseArtifacts({
            distDir: armDist,
            releaseDir,
            skipBinaryExec: true,
          }),
        ).rejects.toThrow(/must contain only x64 code, but has PE arm64/)
      } finally {
        await rm(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 }).catch(() => {})
      }
    },
  )

  test("windows-release.yml workflow defines clean, fresh, safe manual Windows x64 CI", async () => {
    const raw = await readFile(workflowPath, "utf8")
    const parsed = Bun.YAML.parse(raw)
    expect(isRecord(parsed)).toBe(true)
    if (!isRecord(parsed)) return

    expect(parsed.name).toBe("windows-release")
    expect(parsed.permissions).toEqual({ contents: "read" })

    const onConfig = parsed.on
    expect(isRecord(onConfig)).toBe(true)
    if (isRecord(onConfig)) {
      expect(Object.keys(onConfig)).toEqual(["workflow_dispatch"])
      expect(onConfig.push).toBeUndefined()
      const dispatch = onConfig.workflow_dispatch
      expect(isRecord(dispatch) && isRecord(dispatch.inputs)).toBe(true)
      if (isRecord(dispatch) && isRecord(dispatch.inputs)) {
        expect(isRecord(dispatch.inputs.version) ? dispatch.inputs.version.default : undefined).toBe("")
        expect(isRecord(dispatch.inputs.channel) ? dispatch.inputs.channel.default : undefined).toBe("latest")
      }
    }

    const jobs = parsed.jobs
    expect(isRecord(jobs)).toBe(true)
    if (!isRecord(jobs)) return
    const job = jobs["windows-x64"]
    expect(isRecord(job)).toBe(true)
    if (!isRecord(job)) return

    expect(job["runs-on"]).toBe("windows-2025")
    expect(job["timeout-minutes"]).toBe(60)
    expect(isRecord(job.defaults) && isRecord(job.defaults.run) ? job.defaults.run.shell : undefined).toBe("pwsh")

    const steps = Array.isArray(job.steps) ? job.steps.filter(isRecord) : []

    const checkout = steps.find(
      (step) => typeof step.uses === "string" && step.uses === "actions/checkout@34e114876b0b11c390a56381ad16ebd13914f8d5",
    )
    expect(checkout).toBeDefined()
    expect(isRecord(checkout?.with) ? checkout.with["persist-credentials"] : undefined).toBe(false)
    expect(isRecord(checkout?.with) ? checkout.with.clean : undefined).toBe(true)

    expect(steps.some((step) => step.uses === "./.github/actions/setup-bun")).toBe(true)

    // Verify clean workspace + commit/runId verification + safe env propagation without expression injection
    const prepStep = steps.find((step) => step.name === "Prepare clean workspace and verify workflow context")
    expect(prepStep).toBeDefined()
    expect(isRecord(prepStep?.env) ? prepStep.env.INPUT_VERSION : undefined).toBe("${{ inputs.version }}")
    expect(isRecord(prepStep?.env) ? prepStep.env.INPUT_CHANNEL : undefined).toBe("${{ inputs.channel }}")
    expect(String(prepStep?.run ?? "")).toContain("Remove-Item -Recurse -Force")
    expect(String(prepStep?.run ?? "")).toContain("RELEASE_BUILD_STARTED_UTC")
    expect(String(prepStep?.run ?? "")).toContain("git rev-parse HEAD")
    expect(String(prepStep?.run ?? "")).toContain("utf8NoBOM")

    // The executable embeds the jocode-pty helper built from this checkout.
    const helperStep = steps.find((step) => step.name === "Build the jocode-pty helper")
    expect(String(helperStep?.run ?? "")).toContain("cargo build --locked --release")
    expect(helperStep?.["working-directory"]).toBe("packages/process-daemon")
    // Verify fresh build timestamp + binary identity check before packaging
    const buildStep = steps.find((step) => step.name === "Build standalone Windows x64 executable")
    expect(isRecord(buildStep?.env) ? buildStep.env.JOCODE_PTY_BIN : undefined).toBe(
      "${{ github.workspace }}/packages/process-daemon/target/release/jocode-pty.exe",
    )
    expect(steps.indexOf(helperStep!)).toBeLessThan(steps.indexOf(buildStep!))
    expect(String(buildStep?.run ?? "")).toContain("bun run build:windows")
    expect(String(buildStep?.run ?? "")).toContain("LastWriteTimeUtc")

    expect(steps.some((step) => typeof step.run === "string" && step.run.includes("bun run package:windows"))).toBe(true)
    expect(steps.some((step) => typeof step.run === "string" && step.run.includes("bun run validate:windows"))).toBe(true)
    expect(steps.some((step) => typeof step.run === "string" && step.run.includes("bun run script/service-smoke.ts"))).toBe(
      true,
    )
    expect(steps.some((step) => typeof step.run === "string" && step.run.includes("bun run typecheck:tsc"))).toBe(true)

    // Failure diagnostics must run in runner.temp without leaking secrets
    const diagStep = steps.find((step) => step.name === "Collect safe failure diagnostics")
    expect(diagStep?.if).toBe("failure()")
    expect(String(diagStep?.run ?? "")).toContain("jocode-ci-diagnostics")
    expect(String(diagStep?.run ?? "")).not.toContain("Get-ChildItem Env:")
    expect(String(diagStep?.run ?? "")).not.toContain("secrets.")

    const releaseUpload = steps.find(
      (step) =>
        typeof step.uses === "string" &&
        step.uses === "actions/upload-artifact@ea165f8d65b6e75b540449e92b4886f43607fa02" &&
        isRecord(step.with) &&
        step.with.name === "jocode-windows-x64",
    )
    expect(releaseUpload).toBeDefined()
    if (releaseUpload && isRecord(releaseUpload.with)) {
      expect(releaseUpload.if).toBe("success()")
      expect(releaseUpload.with["if-no-files-found"]).toBe("error")
      const uploadedPaths = String(releaseUpload.with.path ?? "")
      for (const expectedFile of WINDOWS_RELEASE_FILES) {
        expect(uploadedPaths).toContain(`packages/cli/dist/release/${expectedFile}`)
      }
    }

    // Never auto-publish, tag, push, inject raw inputs inside run:, use upstream guards, or touch opencode.ai
    expect(raw).not.toContain("anomalyco/opencode")
    expect(raw).not.toContain("gh release create")
    expect(raw).not.toContain("npm publish")
    expect(raw).not.toContain("git push")
    expect(raw).not.toContain("git tag")
    expect(raw).not.toContain("opencode.ai")
    expect(raw).not.toMatch(/run:\s*\|[\s\S]*\$\{\{\s*inputs\./)
  })

  test.skipIf(process.platform !== "win32" || !existsSync(builtExePath) || !existsSync(builtZipPath) || !existsSync(builtMetadataPath))(
    "built local Windows release directory passes full integrity, provenance, & binary verification",
    async () => {
      const expectedBuiltVersion =
        (process.env.JOCODE_VERSION?.trim() || process.env.OPENCODE_VERSION?.trim())?.replace(/^v/, "") ||
        cliPkg.version
      const expected = resolveReleaseProvenance(cliDir, process.env)
      const result = await validateWindowsReleaseArtifacts({
        expectedVersion: expectedBuiltVersion,
        expectedBuildContext: expected.buildContext,
        expectedWorkflowRunId: expected.workflowRunId,
        expectedCommitSha: expected.commitSha === "unknown" ? undefined : expected.commitSha,
      })
      expect(result.metadata.product).toBe("JoCode")
      expect(result.metadata.target).toBe("windows-x64")
      expect(result.metadata.architecture).toBe("x64")
      expect(result.metadata.version).toBe(expectedBuiltVersion)
      expect(result.metadata.buildContext).toBe(expected.buildContext)
      expect(result.metadata.workflowRunId).toBe(expected.workflowRunId)
      expect(result.metadata.artifactFilename).toBe(PORTABLE_ZIP_NAME)
      expect(result.metadata.executableFilename).toBe("jocode.exe")
    },
    60_000,
  )
})
