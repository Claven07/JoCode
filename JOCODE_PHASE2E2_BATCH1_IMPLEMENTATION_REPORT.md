# JoCode — Phase 2E.2 Batch 1: Updater & Policy Hardening Implementation Report

**Date:** 2026-12-20  
**Repository:** `D:\Programming Languages\Project\JoCode\JoCode` (`Claven07/JoCode`)  
**Branch:** `chore/remove-opencode-footprints`  
**HEAD:** `656fd4c8a31c00b91a3121aa2cbdc7ff7eb08c2e` (`32` ahead / `0` behind `origin/main`)  
**Reference Plan:** `JOCODE_PHASE2E2_RELEASE_INTEGRITY_PLAN.md`  
**Status:** Complete and verified — **stopped awaiting owner review before any further batch.**

---

## 1. Exact Files Changed (`7` tracked files; `798` insertions, `116` deletions)

| File | Stat | Role |
| --- | --- | --- |
| `packages/cli/src/services/windows-update-policy.ts` | `+271 / -69` | RI-01 size ceiling constant, RI-03 target alignment (`windows-x64` only), strict canonical `update-manifest.json` v1 parser |
| `packages/cli/script/windows-dist.ts` | `+5 / -0` | RI-03 fail-closed guard in `packageWindowsPortable` rejecting `expectedArch !== "x64"` (`release-metadata.json` untouched) |
| `packages/cli/src/services/updater-action.ts` | `+42 / -9` | RI-04 `compareReleaseVersions()` SemVer precedence and strict upgrade-only `action()` *(actual repo path; prompt referenced `packages/cli/src/updater-action.ts`)* |
| `packages/cli/src/services/updater.ts` | `+136 / -17` | RI-01 bounded streaming `downloadArtifactBytes()` + redirect URL check + partial-stage cleanup; RI-02 `fs.realPath`-based `canonicalizeExecutablePath()` + `isSameExecutablePath()` |
| `packages/cli/src/services/updater.test.ts` | `+24 / -4` | RI-04 downgrade, SemVer prerelease ordering, and invalid current/latest version tests |
| `packages/cli/test/updater-install.test.ts` | `+29 / -15` | Updated the 2 synthetic manifest fixtures to canonical v1 format |
| `packages/cli/test/windows-update-uninstall.test.ts` | `+341 / -52` | RI-01, RI-02, RI-03, and strict canonical v1 manifest validation unit & integration tests |

*(Combined `git diff --stat`: `7 files changed, 798 insertions(+), 116 deletions(-)`.)*

Zero changes were made to `release-metadata.json` schema/validators, `.github/workflows/`, Desktop packaging, `packages/cli/dist/`, any prior phase report, or any non-Batch-1 file.

---

## 2. Findings Addressed & Technical Decisions

### RI-01 — Bounded Updater Downloads (`updater.ts`, `windows-update-policy.ts`)
- **Selected ceiling:** `MAX_WINDOWS_EXECUTABLE_BYTES = 1_073_741_824` (`1 GiB`).
  - **Rationale:** Current standalone `packages/cli/dist/windows-x64/jocode.exe` is `269,191,168` bytes (`~256.7 MiB`) and the portable ZIP is `134,576,439` bytes (`~128.3 MiB`). `1 GiB` provides `~4×` headroom for future bundled grammars/runtime assets while strictly bounding memory/disk exposure.
- **Implementation (`downloadArtifactBytes`):**
  - Replaced unbounded `response.arrayBuffer()` with explicit `response.body.getReader()` streaming.
  - Validates `expectedSize` is a positive safe integer `<= maxBytes` (capped at `MAX_WINDOWS_EXECUTABLE_BYTES`).
  - Re-validates `response.url` (when populated) via `validateUpdateUrl()` so redirects to plaintext HTTP or blocked upstream hosts (`opencode.ai`, `anomalyco/opencode`, etc.) cancel the stream and fail before reading body bytes.
  - Validates `Content-Length` when present: rejects malformed non-digit strings, rejects declared lengths `> maxBytes` or `> expectedSize`, and rejects declared lengths `< expectedSize` (when no `Content-Encoding` header is set), cancelling the response body immediately in each case.
  - Cancels the stream immediately via `reader.cancel()` if actual streamed bytes exceed `expectedSize` or `maxBytes`, and releases the reader lock in `finally`.
  - Preserves exact byte-size, constant-time `timingSafeEqual` SHA-256, and COFF PE architecture verification in `verifyWindowsArtifactBytes()` before writing any file.
  - Preserves `temporaryDirectory` scoped cleanup and adds `Effect.onError` removal of partial `persistentStageFile` on self-running staging write failure.
  - Preserves `replaceWindowsExecutableSafely()` atomic NTFS backup/rollback behavior untouched.

### RI-02 — Correct Executable Path Canonicalization (`updater.ts`)
- Removed the broken `yieldOrFallbackRealPath(target) { return path.resolve(target) }` implementation.
- Added `canonicalizeExecutablePath(fs, target)` using Effect `FileSystem.realPath()` with safe fallback to `path.resolve(target)` when canonicalization fails (e.g., missing file or broken link).
- Added `normalizeExecutablePath(target, platform)` and `isSameExecutablePath(targetPath, execPath, platform)`:
  - On `win32`: strips extended verbatim prefix `\\?\`, resolves via `path.resolve`, and lowercases for case-insensitive comparison.
  - On non-Windows: preserves case sensitivity.
- Updated `isSelfExecutable()` to canonicalize `targetBinaryPath` via `fs.realPath` and compare against already-canonicalized `executable` (`fs.realPath(rawExecPath)`), so symlinks and Windows junctions pointing at the executing binary trigger safe persistent staging and refuse destructive live overwrite.

### RI-03 — Windows Target Capability Consistency (`windows-update-policy.ts`, `windows-dist.ts`)
- Aligned `SUPPORTED_WINDOWS_TARGETS` strictly with actual validated packaging, `install.ps1`, and CI capabilities: `["windows-x64"] as const` (`WindowsTarget = "windows-x64"`).
- `resolveWindowsTarget()` now explicitly fails closed with `PolicyError` for `windows-x64-baseline` (`baseline: true`) and `windows-arm64` (`arch: "arm64"`), as well as non-Windows platforms and unsupported architectures (e.g., `ia32`).
- `validateWindowsTarget()` rejects anything outside `["windows-x64"]`.
- `packageWindowsPortable()` in `packages/cli/script/windows-dist.ts` now explicitly throws when `expectedArch !== "x64"` instead of silently emitting `target: "windows-x64"` metadata.
- Developer compile target helpers (`build-windows.ts:30`, `platformTarget()` in `windows-dist.ts:44`) remain untouched so existing internal target formatting and `build-windows` tests remain intact.

### RI-04 — Downgrade Protection (`packages/cli/src/services/updater-action.ts`)
- Added `compareReleaseVersions(current, latest)` comparing `major`, `minor`, and `patch` using `BigInt` for exact precision up to SemVer component limits (`9007199254740991`), followed by SemVer 2.0.0 §11 prerelease precedence (stable > prerelease, numeric < non-numeric, ASCII lexical comparison for non-numeric identifiers, shorter < longer prefix).
- Preserved IEEE-754 `Number()` comparison for numeric prerelease identifiers so existing test `"preserves equality for oversized numeric prerelease identifiers"` (`1.0.0-9007199254740992` vs `1.0.0-9007199254740993` → equal / `"none"`) continues to pass accurately.
- Updated `action(current, latest, policy)` to return `"none"` whenever `compareReleaseVersions(currentVersion, latestVersion) >= 0` (covering equal versions AND downgrades). Only strictly newer valid releases return `"notify"` or `"auto"`.
- No automatic rollback mechanism exists. Note that the previously existing test `"reports when latest is lower (rollback)"` was intentionally updated to assert `"none"`, and `"0.0.0-next-17403"` vs `"0.0.0-beta-17404"` now reflects true ASCII SemVer precedence (`beta < next`).

---

## 3. Canonical `update-manifest.json` v1 Validation Rules

Implemented strictly inside `parseJoCodeUpdateManifest()` (`windows-update-policy.ts`) while keeping `release-metadata.json` (`WindowsReleaseMetadata` / `EXPECTED_METADATA_KEYS`) completely unchanged:

- **Top-level exact allowlist:** `schemaVersion`, `product`, `repository`, `channel`, `version`, `artifacts`, optional `commitSha`. Unknown keys rejected.
- `schemaVersion`: strict literal `1`.
- `product`: exact literal `"jocode"` (rejects `"JoCode"`, `"opencode"`, etc.).
- `repository`: must normalize to `https://github.com/Claven07/JoCode`.
- `channel`: valid channel (`latest | beta | next | dev`) matching runtime expected channel.
- `version`: strict SemVer via `parseReleaseVersion()`.
- `commitSha` (optional): 40-char hex digest (`^[0-9a-f]{40}$`).
- `artifacts`: plain object; **every** key must be in `SUPPORTED_WINDOWS_TARGETS` (`["windows-x64"]`), rejecting unsupported targets such as `windows-arm64` or `windows-x64-baseline`, and must include the requested `expected.target`.
- **Artifact entry exact allowlist:** `kind`, `filename`, `url`, `sha256`, `size`, `arch`, `signing`, optional `archive`. Unknown keys rejected.
  - `kind`: literal `"pe-executable"`.
  - `filename`: exact `"jocode.exe"` (no `/`, `\`, or `..`; never trusted as a local filesystem destination — updater always writes `path.join(stagingDir, JOCODE_WINDOWS_BINARY)`).
  - `arch`: exact `"x64"`, matching `expectedPeArchForTarget(target)`.
  - `size`: **required** positive safe integer `<= MAX_WINDOWS_EXECUTABLE_BYTES` (`1_073_741_824`).
  - `sha256`: 64-char hex digest.
  - `url`: validated via `validateUpdateUrl()` (HTTPS-only; loopback HTTP only under explicit test option; blocks upstream hosts/repos).
  - `signing`: exact object `{ status: "unsigned" }`; rejects any other status or extra keys until signing verification exists.
- **Optional `archive` exact allowlist:** `filename` (exact `"JoCode-windows-x64-portable.zip"`), `url`, `sha256`, `size` (positive safe integer `<= 1 GiB`).
- No manifest generator or hosted feed was created; `JOCODE_UPDATE_MANIFEST_URL` remains unconfigured and `jocode upgrade` remains fail-closed/manual.

---

## 4. Windows Target Capability Matrix (RI-03)

| Target | `build-windows` / `platformTarget` | `packageWindowsPortable` | `validateWindowsReleaseArtifacts` | `install.ps1` | `windows-release.yml` | `SUPPORTED_WINDOWS_TARGETS` / Updater |
| --- | --- | --- | --- | --- | --- | --- |
| `windows-x64` | Supported | Supported | Supported (`x64` PE) | Supported (`0x8664`) | Supported | **Supported** |
| `windows-x64-baseline` | Dev compile target only | Rejected (`expectedArch !== "x64"` / no baseline pack) | Not supported | Not validated separately | Not built | **Rejected (fail-closed)** |
| `windows-arm64` | Dev compile target only | Rejected (`expectedArch !== "x64"`) | Rejected (expects `x64`) | Rejected (`0x8664` only) | Not built | **Rejected (fail-closed)** |
| Non-Windows / `ia32` | Rejected | Rejected | Rejected | N/A | N/A | **Rejected (fail-closed)** |

---

## 5. Tests & Actual Outputs

| Command | Result | Details |
| --- | --- | --- |
| `packages/cli`: `bun test src/services/updater.test.ts test/updater-install.test.ts test/windows-standalone-dist.test.ts` (initial batch) | **PASS** | `updater.test.ts`: `13/13` pass; `updater-install.test.ts`: `7/7` pass; `windows-standalone-dist.test.ts`: `5/5` pass. |
| `packages/cli`: `bun test test/windows-update-uninstall.test.ts` (after aligning 2 test regexes with `UpgradeError.detail` vs `.title`) | **PASS (`13 pass, 0 fail`, `134 expect()`, `22.10s`, `EXIT=0`)** | Includes real Windows junction alias end-to-end refusal test inside `Updater.upgrade`, oversized `Content-Length` & streamed-body cancellation, malformed/missing/truncated `Content-Length`, redirect URL block, canonical v1 manifest validation, and `packageWindowsPortable({ expectedArch: "arm64" })` refusal. |
| `packages/cli`: `bun test test/windows-release-ci.test.ts -t "buildWindowsReleaseMetadata\|resolveReleaseProvenance\|resolveWindowsBuildEnv\|validateWindowsReleaseMetadata\|packageWindowsPortable\|windows-release.yml"` | **PASS (`6 pass, 1 filtered out, 0 fail`, `98 expect()`, `3.47s`, `EXIT=0`)** | Filtered out only the stale local `packages/cli/dist/` provenance test (`1689bc1...`). |
| `packages/cli`: `bun typecheck` | **PASS (`EXIT=0`)** | `No type errors in 2,213 files across 2 projects [9.36s]`. |
| `packages/cli`: `bun run typecheck:tsc` | **PASS (`EXIT=0`)** | `tsc -b` exited `0`. |
| `bun run lint:changed HEAD` | **PASS (`EXIT=0`)** | `0 problem(s) in 0 of 283 changed files since 656fd4c8a3`. |
| `git -c core.safecrlf=false diff --check` | **PASS (`EXIT=0`)** | Clean whitespace. |

### Tests Not Run / Host Limitations
- `windows-release-ci.test.ts` (`"built local Windows release directory..."`) and `windows-installer-portable.test.ts` were intentionally **not run** because they depend on the stale `1689bc1` `packages/cli/dist/` artifact (no rebuild permitted).
- `bun typecheck` and `typecheck:tsc` ran before the 2-line test assertion string tweak in `windows-update-uninstall.test.ts` (string literals only; zero type impact).
- Windows file symlinks (`symlink(..., "file")`) require Developer Mode or elevated privileges on Windows; the test handles that conditionally, while the Windows directory **junction** test ran and passed unconditionally.
- Real live HTTPS downloads, multi-hop HTTP redirects over a live server, and POSIX case-sensitive filesystem symlink execution were **not** exercised (mocked `Response` / unit-tested only).
- `lint:changed HEAD` only covers its configured scope (does not lint all `packages/cli` files).

---

## 6. Known Limitations & Preserved Deferred Findings

- **No manifest generation or hosted feed:** Batch 2 (`buildJoCodeUpdateManifest` / opt-in `--output-manifest`) and Batch 4 (publishing raw `jocode.exe` + `update-manifest.json` + signing) are NOT implemented.
- **Downgrade/unsigned future risks:** `update-manifest.json` strictly allows only `{ status: "unsigned" }`; Authenticode signing and detached manifest signatures remain required before enabling any default hosted URL.
- **Local `packages/cli/dist/` untouched:** `packages/cli/dist/release/release-metadata.json` mtime remains `2026-12-18T16:00:24.4918259Z` (`commitSha: 1689bc1...`).
- **All unrelated deferred findings preserved untouched:** 6 deferred What's New E2E tests, `serveChangelog` naming drift, `desktop-native.test.ts` (`hr`/`hu`/`is`/`lt`), `openrouter.ts`/`attribution.ts` headers, un-gated `triage-*.yml` workflows, Desktop `opencode.exe`/`windows-x64-baseline` mismatch, `SECURITY.md` unverified contact, MCP OAuth `CLIENT_METADATA_URL`, WSL/SSH runtimes, native-speaker review, and `32`-commit divergence from `origin/main`.

---

## 7. Final Git State & Diff Fingerprints

| Field | Value |
| --- | --- |
| Branch | `chore/remove-opencode-footprints` |
| HEAD | `656fd4c8a31c00b91a3121aa2cbdc7ff7eb08c2e` (`32` ahead / `0` behind `origin/main`) |
| Modified tracked files | `385` (`378` pre-Batch-1 + `7` Batch 1 files) |
| Staged files | `0` |
| Untracked files (including this report) | `17` (`14` prior reports + `2` prior Phase 2D tests + `JOCODE_PHASE2E2_BATCH1_IMPLEMENTATION_REPORT.md`) |
| Non-target diff SHA-256 (`378` pre-Batch-1 files) | `157732581375c33fbb0a04bbba8063b233975481ae3f2b7a20933f4a4ce12336` (**exact byte-for-byte match** to pre-Batch-1 baseline) |
| Full working-tree diff SHA-256 (`385` files) | `a9ccca19db360d74d6535ac31341723a94dae8de999f2a1ec5081ceec86f455e` |

### Confirmation of Zero Git Operations
Confirmed: no staging, unstaging, commits, amendments, pushes, merges, rebases, resets, cleans, branch changes, tags, releases, or publishing occurred. Existing generated artifacts in `packages/cli/dist/` were not rebuilt or overwritten.

Stopped after implementation and verification. Waiting for owner review before any further batch.
