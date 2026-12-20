# JoCode — Phase 2E.2 Batch 2: Update Manifest Emission Implementation Report

**Date:** 2026-12-20  
**Repository:** `D:\Programming Languages\Project\JoCode\JoCode` (`Claven07/JoCode`)  
**Branch:** `chore/remove-opencode-footprints`  
**HEAD:** `656fd4c8a31c00b91a3121aa2cbdc7ff7eb08c2e` (`32` ahead / `0` behind `origin/main`)  
**Reference Documents:** `JOCODE_PHASE2E2_RELEASE_INTEGRITY_PLAN.md`, Batch 1 & 1.1 implementation reports, and both independent audit reports.  
**Status:** Complete and verified — **stopped awaiting owner authorization for the final independent audit.**

---

## 1. Implementation Summary & Exact Files Changed

Batch 2 adds **opt-in**, standalone `update-manifest.json` (schemaVersion 1) emission that stays completely outside `dist/release/` and preserves `release-metadata.json` and default packaging untouched:

| File | Status | Role |
| --- | --- | --- |
| `packages/cli/src/services/windows-update-policy.ts` | Modified (`+76 / -0` in Batch 2; total vs `HEAD`: `+502 / -58`) | Added `JoCodeUpdateManifestPayload` and pure `buildJoCodeUpdateManifest()`, reusing Batch 1/1.1 validators and self-verifying every emitted manifest via `parseJoCodeUpdateManifest()` round-trip. |
| `packages/cli/script/emit-update-manifest.ts` | New untracked | Standalone opt-in CLI script exporting `assertSafeManifestOutputPath()` and `emitUpdateManifestFromArtifacts()`. Never invoked by `build-windows.ts`, `package-windows.ts`, `validate-windows-release.ts`, `package.json`, or `windows-release.yml`. |
| `packages/cli/test/emit-update-manifest.test.ts` | New untracked | Focused unit, path-safety, artifact-integrity, tampering, and opt-in CLI invocation tests. |

Zero changes were made to `parseJoCodeUpdateManifest()`, `release-metadata.json` schema/validators, `packages/cli/script/{build-windows,package-windows,validate-windows-release}.ts`, `install.ps1`, `uninstall.ps1`, `packages/cli/package.json` (only prior Phase 2C repository URL diff remains), `.github/workflows/windows-release.yml`, `packages/cli/dist/`, or any prior report.

---

## 2. Manifest Contract & Security Boundaries

### Emitted Schema (`schemaVersion: 1`)
- Hardcodes `schemaVersion: 1`, `product: "jocode"`, `repository: "https://github.com/Claven07/JoCode"`, `kind: "pe-executable"`, `filename: "jocode.exe"`, `arch: "x64"`, and `signing: { status: "unsigned" }` (callers cannot supply or spoof signing status).
- Requires explicit `channel` (`latest | beta | next | dev`), strict canonical `version` (no whitespace, no `"v"` prefix), full 40-char lowercase hex `commitSha` (rejects `"unknown"`, short, or uppercase SHAs), valid HTTPS non-upstream `executableUrl` (Batch 1.1 policy: blocks trailing DNS dots, credentials, private/link-local/metadata/loopback IPs), lowercase 64-char hex `executableSha256`, and required positive safe integer `executableSize <= MAX_WINDOWS_EXECUTABLE_BYTES` (`1 GiB`).
- Supports optional `archive` (`{ filename: "JoCode-windows-x64-portable.zip", url, sha256, size }`) when `--archive-url` is explicitly provided.
- Round-trips `JSON.stringify(payload)` through `parseJoCodeUpdateManifest()` before returning or writing any file.

### Opt-In Emission & Output-Path Safety (`emit-update-manifest.ts`)
- **Explicitly opt-in:** `--channel`, `--executable-url`, and `--output` are mandatory with zero defaults, zero invented URLs, and zero automatic invocation.
- **Output location boundary (`assertSafeManifestOutputPath`):**
  - Requires `.json` extension.
  - Resolves symlinks/junctions via `resolveWithExistingAncestor()` (`realpath` walking up to the nearest existing ancestor).
  - Refuses any output inside `releaseDir`, inside `distDir`, inside any path matching `/[\\/]dist[\\/]release(?:[\\/]|$)/i`, via `..` traversal, or via a junction/symlink aliasing `releaseDir`.
- **Read-only artifact verification (streaming SHA-256, constant memory):**
  - Validates `distDir` via `validateWindowsArtifactDir(distDir, "x64")` (exact 4 files + `x64` PE header).
  - Reads and validates `release-metadata.json` via unchanged `validateWindowsReleaseMetadata()` (strict 12-key contract).
  - Streams `jocode.exe` to verify `sha256 === metadata.executableSha256` and captures exact byte `size`.
  - When `--archive-url` is passed, streams `JoCode-windows-x64-portable.zip` to verify both `size === metadata.artifactSize` and `sha256 === metadata.sha256`.
  - Writes output atomically via temp file + `rename` (with cleanup on error) only after all validations succeed.
- **No feed / no auto-update / no signing claims:** `JOCODE_UPDATE_MANIFEST_URL` stays unconfigured; `signing.status` is strictly `"unsigned"`; `dist/release/` keeps its exact 4-file contract.

---

## 3. Verification Results

| Command | Result | Details |
| --- | --- | --- |
| `packages/cli`: `bun test test/emit-update-manifest.test.ts` (after fixing test fixture to use real `readGitCommitSha(cliDir)` for `GITHUB_SHA`) | **PASS (`4 pass, 0 fail`, `54 expect()`, `3.64s`, `EXIT=0`)** | Covers `buildJoCodeUpdateManifest` round-trip & negative cases, output-path safety incl. Windows junction into `releaseDir`, full emission with/without `archive`, exact 4-file untouched `releaseDir` & `release-metadata.json`, tampered exe/ZIP rejection, `commitSha: "unknown"` rejection, and CLI invocation checks. |
| `packages/cli`: `bun test src/services/updater.test.ts test/updater-install.test.ts test/windows-standalone-dist.test.ts test/windows-update-uninstall.test.ts` (Batch 2 run) | **PASS (`39/39` across those 4 files)** | `updater-install`: `7/7`; `windows-standalone-dist`: `5/5`; `windows-update-uninstall`: `14/14`; `updater`: `13/13`. |
| `packages/cli`: `bun test test/windows-release-ci.test.ts -t "buildWindowsReleaseMetadata\|resolveReleaseProvenance\|resolveWindowsBuildEnv\|validateWindowsReleaseMetadata\|packageWindowsPortable\|windows-release.yml"` | **PASS (`6 pass, 1 filtered out, 0 fail`, `98 expect()`, `2.87s`, `EXIT=0`)** | Excluded only stale local `packages/cli/dist/` provenance test (`1689bc1...`). |
| `packages/cli`: `bun typecheck` (final state) | **PASS (`EXIT=0`)** | `No type errors in 2,215 files across 2 projects [8.04s]`. |
| `packages/cli`: `bun run typecheck:tsc` (final state) | **PASS (`EXIT=0`)** | `tsc -b` exited `0`. |
| `bun run lint:changed HEAD` | **PASS (`EXIT=0`)** | `0 problem(s) in 0 of 283 changed files since 656fd4c8a3` *(covers configured scope only)*. |
| `git -c core.safecrlf=false diff --check` | **PASS (`EXIT=0`)** | Clean whitespace. |

*(Note: `emit-update-manifest.test.ts` ran against synthetic temp dirs and never touched `packages/cli/dist/`. `packages/cli/dist/release/release-metadata.json` mtime remains `2026-12-18T16:00:24.4918259Z`.)*

---

## 4. Final Git State & Diff Fingerprints

| Field | Value |
| --- | --- |
| Branch | `chore/remove-opencode-footprints` |
| HEAD | `656fd4c8a31c00b91a3121aa2cbdc7ff7eb08c2e` (`32` ahead / `0` behind `origin/main`) |
| Modified tracked files | `385` (`378` pre-Batch-1 + `7` Batch 1 / 1.1 / 2) |
| Staged files | `0` |
| Untracked files (including this report) | `23` (`18` prior reports + `2` prior Phase 2D tests + `packages/cli/script/emit-update-manifest.ts` + `packages/cli/test/emit-update-manifest.test.ts` + `JOCODE_PHASE2E2_BATCH2_IMPLEMENTATION_REPORT.md`) |
| Non-target diff SHA-256 (`378` prior files) | `157732581375c33fbb0a04bbba8063b233975481ae3f2b7a20933f4a4ce12336` (**exact match**) |
| Full working-tree diff SHA-256 (`385` tracked files) | `2fb52ab050f1deef8c2b5d3e63f4edb5aa96b5335fc66d4a646b5849dfc3b471` |

### Governance Confirmation
Zero staging, unstaging, commits, amendments, pushes, merges, rebases, resets, cleans, branch changes, tags, releases, publishing, or new dependencies. All earlier work, reports, workflows, `release-metadata.json`, and `packages/cli/dist/` remain preserved.

Stopped after implementation. Waiting for owner authorization for the final independent audit.
