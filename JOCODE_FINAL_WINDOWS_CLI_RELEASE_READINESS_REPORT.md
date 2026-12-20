# JoCode — Final Windows CLI Release Readiness Report

**Date:** 2026-12-20 (`2026-12-19T21:42Z–21:46Z` UTC)  
**Repository:** `D:\Programming Languages\Project\JoCode\JoCode` (`Claven07/JoCode`)  
**Branch:** `chore/remove-opencode-footprints`  
**HEAD:** `656fd4c8a31c00b91a3121aa2cbdc7ff7eb08c2e` (`0` behind / `32` ahead of `origin/main`)  
**Outcome:** **PASS — All authorized P2 documentation and validation work is complete.** The Windows x64 CLI is technically ready to proceed to an owner-approved commit/release step, with zero code, packaging, security, or ConPTY defects.

---

## 1. Baseline Recorded Before Edits

- Branch: `chore/remove-opencode-footprints`
- HEAD: `656fd4c8a31c00b91a3121aa2cbdc7ff7eb08c2e` (`0` behind / `32` ahead of `origin/main`)
- Modified tracked files: `385`
- Staged files: `0`
- Untracked files: `26`
- Baseline `FULL_DIFF_SHA256`: `2fb52ab050f1deef8c2b5d3e63f4edb5aa96b5335fc66d4a646b5849dfc3b471` (`787149` bytes)
- `git diff --check`: `EXIT=0`

---

## 2. Changes Implemented & Exact Files Modified

Four targeted documentation edits were made (zero runtime/logic changes, zero workflow edits, zero dependency changes, zero historical report edits):

| File | Status | Change Summary |
| --- | --- | --- |
| `packages/cli/script/windows-dist.ts` (`L136-142`) | Already modified (Batch 1), updated `renderWindowsReadme` | Replaced single `"unsigned developer/community builds"` line with explicit Microsoft Defender SmartScreen warning, built-in PowerShell `Get-FileHash` / `Get-Content .\SHA256SUMS` commands, and explicit statement that checksums verify integrity against the published hash only (not publisher identity or code signing). |
| `docs/release/WINDOWS_INSTALLATION_GUIDE.md` (`L205`) | Newly modified | Fixed misleading `"or verify checksums"` wording in Section 9 to state unsigned binaries may trigger SmartScreen (*"Windows protected your PC"*), instructs PowerShell `Get-FileHash` verification before running, and explicitly states checksums do **not** prove publisher identity, replace Authenticode code signing, or suppress SmartScreen warnings. |
| `docs/release/WINDOWS_RELEASE_CI.md` (`L141`) | Newly modified | Aligned Current Limitations bullet with SmartScreen warning, PowerShell `Get-FileHash` verification, and integrity-only caveat. |
| `docs/release/WINDOWS_STANDALONE_DISTRIBUTION.md` (`L136`) | Newly modified | Aligned Known Limitations bullet with SmartScreen warning, PowerShell `Get-FileHash` verification, and integrity-only caveat. |

### SmartScreen & Checksum Documentation Evidence

Verified inside the repackaged `D:\jocode-val-2e2\packages\cli\dist\release\JoCode-windows-x64-portable.zip` (`README.txt` extracted via `tar.exe -xf`):

```text
- Binaries are unsigned (no Authenticode certificate) unless signed
  separately and may trigger Microsoft Defender SmartScreen warnings.
- Verify the published SHA-256 checksum before running a downloaded archive:
    Get-FileHash .\JoCode-windows-x64-portable.zip -Algorithm SHA256
    Get-Content .\SHA256SUMS
- Checksum verification checks file integrity against the published hash
  only; it does not prove publisher identity or replace code signing.
```

Existing localized/root READMEs and `docs/release/WINDOWS_INSTALLATION_GUIDE.md` Section 1 (`L36-41`) were preserved without unnecessary rewrites.

---

## 3. Real-Commit Manifest Validation Evidence

> [!IMPORTANT]
> **Distinction — Validation Harness vs. Genuine Committed Release Build:**  
> To supply a genuine existing 40-character commit SHA without creating commits, creating worktrees (which write `.git/worktrees/`), or altering the repository, the repo's `.git` directory (`108.08 MB`, excluding `worktrees` and `*.lock`) was copied read-only into the existing isolated validation directory **`D:\jocode-val-2e2\.git`** (`ROBOCOPY_GIT_EXIT=1`). `D:\jocode-val-2e2` therefore resolves the **genuine existing base commit SHA** `656fd4c8a31c00b91a3121aa2cbdc7ff7eb08c2e` while holding the **uncommitted working-tree source** (`388` modified files + `4` untracked source/test files). This closes the `.git`-exclusion test and manifest-emission gap, but does **not** substitute for a genuine committed release build from `main`.

### Isolated Repackage & Manifest Emission Steps (`D:\jocode-val-2e2\packages\cli`)

1. Synced updated `packages/cli/script/windows-dist.ts` into `D:\jocode-val-2e2\packages\cli\script\windows-dist.ts`, refreshed `dist/windows-x64/README.txt` via `renderWindowsReadme({ version: "2.4.4", channel: "latest" })`, and ran:
   - `bun run package:windows` → `PACKAGE_EXIT=0` (`totalUncompressedBytes: 269271361`, `zipBytes: 134606717`, `compressionRatio: 0.4999`, `spaceSavingsPercent: 50.01`).
   - `bun run validate:windows` → `VALIDATE_EXIT=0`, `verified: true`, `release-metadata.json` (`12` keys) recorded `buildContext: "local"`, `workflowRunId: "local"`, `commitSha: "656fd4c8a31c00b91a3121aa2cbdc7ff7eb08c2e"`.
2. Executed `emit-update-manifest.ts` to an output path **outside** `dist/release/`:
   ```powershell
   bun script/emit-update-manifest.ts --channel=latest --executable-url=https://github.com/Claven07/JoCode/releases/download/v2.4.4/jocode.exe --archive-url=https://github.com/Claven07/JoCode/releases/download/v2.4.4/JoCode-windows-x64-portable.zip --output=D:\jocode-val-2e2\update-manifest-validation.json
   ```
   Result: **`EMIT_REAL_EXIT=0`**, wrote `D:\jocode-val-2e2\update-manifest-validation.json`:
   - `schemaVersion: 1`, `product: "jocode"`, `repository: "https://github.com/Claven07/JoCode"`, `channel: "latest"`, `version: "2.4.4"`, `commitSha: "656fd4c8a31c00b91a3121aa2cbdc7ff7eb08c2e"`
   - `jocode.exe`: `size: 269239296`, `sha256: "0c4261dba55b48f9a51b6bdb385d194a35016c19c20a853c88cfc8227d00e39d"`, `arch: "x64"`, `signing: { status: "unsigned" }`
   - `JoCode-windows-x64-portable.zip`: `size: 134606717`, `sha256: "c524f80273ba20adfdcefa2dc2a8219a330f47a88cbbc5a6e69b4175331e0e2d"`
3. Independent production-parser and negative checks (`PARSER_CHECK_EXIT=0`):
   - `parseJoCodeUpdateManifest()` returned `parserOk: true` with matching `product`, `schemaVersion`, `commitSha`, and `signing.status: "unsigned"`.
   - Disk SHA-256 and byte sizes of both `jocode.exe` and `JoCode-windows-x64-portable.zip` matched the emitted manifest identically.
   - `release-metadata.json` inside `D:\jocode-val-2e2\packages\cli\dist\release\` remained unchanged.
   - `assertSafeManifestOutputPath()` refused both `dist/release/update-manifest.json` and `dist/release/release-metadata.json`.
   - `buildJoCodeUpdateManifest()` rejected `"unknown"`, `"656fd4c"` (7-char), and `"656FD4C8A31C00B91A3121AA2CBDC7FF7EB08C2E"` (uppercase). *(Prior fresh-build run also confirmed CLI `emit-update-manifest.ts` rejects `release-metadata.json` with `commitSha: "unknown"` with exit `1` and zero file written.)*

---

## 4. Five Triage Workflows — Read-Only Review

**Zero workflow files were modified.** All five lack a `github.repository == 'anomalyco/opencode'` guard.

| Workflow | Triggers & Permissions | `dev` Branch / Repo Assumptions | Can Incorrectly Close Issues/PRs Under `main`-Only Policy? | Recommended Owner Disposition & Proposed Change | Risk of Proposed Change |
| --- | --- | --- | --- | --- | --- |
| `triage-close-issues.yml` | `schedule` (`0 2 * * *`), `workflow_dispatch` (`dry-run: true` default); `contents: read`, `issues: write` | No `dev` ref. Calls `script/github/close-issues.ts`, which **hardcodes `const repo = "anomalyco/opencode"` (`L5`)** and reads `.github/TEAM_MEMBERS` from checked-out `main` (`L104`). | **No today** (403 against `anomalyco/opencode` using JoCode's token), **but YES immediately if `repo` is ever parameterized without a guard**; runs noisy failing cron jobs if Actions schedules are enabled. | **Disable or guard** (`if: github.repository == 'anomalyco/opencode'`, or remove workflow until JoCode adopts stale-issue automation). | Very low (stops failing scheduled runs; preserves manual opt-in if kept disabled). |
| `triage-close-prs.yml` | `schedule` (`0 22 * * *`), `workflow_dispatch` (`dry-run: true`, `max-close: "50"`); `timeout-minutes: 240`; `contents: read`, `issues: write`, `pull-requests: write` | No `dev` ref. Passes `--execute` on schedule (`L44-45`) to `script/github/close-prs.ts`, which **hardcodes `defaultRepo = "anomalyco/opencode"` (`L5`)**. | **No today** (targets upstream repo with JoCode's token), **but HIGH RISK if `defaultRepo` is changed to JoCode** (auto-closes >1-month PRs with <2 positive reactions!). Wastes Actions quota/time if scheduled. | **Disable or guard** (`if: github.repository == 'anomalyco/opencode'`, or remove workflow). | Very low. |
| `triage-contributor.yml` | `pull_request_target` (`types: [opened]`); `pull-requests: write`, `issues: write` | No `dev` ref. Uses `context.repo.owner`/`context.repo.repo`; adds `'contributor'` label when `author_association === 'CONTRIBUTOR'`. | **No** — label-only, never closes issues or PRs. | **Keep or disable based on preference** (safe on `main`, though ensure the `'contributor'` label exists and note `pull_request_target` executes trusted base-branch script only). | Low (label call fails softly if label missing). |
| `triage-compliance-close.yml` | `schedule` (`*/30 * * * *`), `workflow_dispatch`; `contents: read`, `issues: write`, `pull-requests: write` | Uses `context.repo` (**targets `Claven07/JoCode`**). Fetches `.github/TEAM_MEMBERS` with **`ref: 'dev'` (`L44`)**; links **`../blob/dev/CONTRIBUTING.md` (`L121-122`)**; exempts `opencode-agent[bot]` (`L38`) and `release-v*` (`L73`). | **Fails 404 today** because `dev` does not exist. **YES — would actively close JoCode issues/PRs labeled `needs:compliance` after 72h** if `ref: 'dev'` were changed to `'main'` without disabling/gating. | **Disable or guard** (`if: github.repository == 'anomalyco/opencode'`, or delete until JoCode wants 72h auto-close). Only migrate to `main` + JoCode bot/policy review if explicitly desired. | Low to disable; **high** if naively changed to `ref: 'main'`. |
| `triage-pr-standards.yml` | `pull_request_target` (`[opened, edited, synchronize]`); `contents: read`, `pull-requests: write` | Uses `context.repo` (**targets `Claven07/JoCode`**). Fetches `.github/TEAM_MEMBERS` at **`ref: 'dev'` (`L47,215`)**; links `../blob/dev/CONTRIBUTING.md` (`L117,169,329`) and `../blob/dev/.github/pull_request_template.md` (`L237,329`); notes `default branch (dev)` (`L151`). | **Does not close directly** (fails 404 today on `ref: 'dev'`). **If changed to `main`**, adds `needs:title`, `needs:issue`, `needs:compliance` labels and 72h auto-close warning comments — feeding `triage-compliance-close.yml`. | **Disable or guard** until JoCode approves automated PR-standards enforcement for `main` (if enabled later, update `ref: 'main'`, links to `main`, and remove 72h close threat unless auto-close is approved). | Low to disable; medium if migrated without aligning with `CONTRIBUTING.md`. |

---

## 5. `SECURITY.md` Contact Disposition

**No edit needed.**

Inspected all `50` lines of `SECURITY.md`:
- `L41-42`: Links to `https://github.com/Claven07/JoCode/security/advisories/new`, explicitly qualified with `(if enabled on the repository)`.
- `L47-48`: `[!WARNING]` clearly states `security@anoma.ly` is inherited from upstream OpenCode, is **not** a verified JoCode security channel, and instructs researchers not to send confidential JoCode vulnerability details to that address unless independently confirmed.
- `L50`: Explicitly states no dedicated JoCode security escalation email has been published yet and the inherited 6-business-day escalation policy has not been verified for JoCode.

Nothing in `SECURITY.md` is misleading, no replacement contact was invented, no unverified Private Vulnerability Reporting status is claimed, and no unverified SLA is published.

---

## 6. Validation Results

All checks executed sequentially with zero CPU contention:

| Location & Command | Result | Details |
| --- | --- | --- |
| `D:\jocode-val-2e2\packages\cli`: `bun test --timeout 60000 test/emit-update-manifest.test.ts test/windows-release-ci.test.ts test/windows-standalone-dist.test.ts` | **PASS (`16 pass, 0 fail`, `208 expect()`, `15.28s`, `EXIT=0`)** | `emit-update-manifest`: `4/4`; `windows-release-ci`: `7/7`; `windows-standalone-dist`: `5/5`. All `3` prior `.git`-exclusion failures now pass. |
| `D:\jocode-val-2e2\packages\cli`: `emit-update-manifest.ts` + parser & negative probe | **PASS (`EMIT_REAL_EXIT=0`, `PARSER_CHECK_EXIT=0`)** | Real base SHA `656fd4c8...`, matching exe/zip hashes & sizes, protected paths rejected, invalid commits (`"unknown"`, `"656fd4c"`, uppercase) rejected. |
| `packages/cli`: `bun typecheck` | **PASS (`EXIT=0`)** | `No type errors in 2,215 files across 2 projects [4.19s]`. |
| `packages/cli`: `bun run typecheck:tsc` | **PASS (`EXIT=0`)** | `tsc -b` exited `0`. |
| Repo root: `bun run lint:changed HEAD` | **PASS (`EXIT=0`)** | `0 problem(s) in 0 of 283 changed files since 656fd4c8a3` *(note: covers configured linter scope; markdown/docs outside TS rules)*. |
| Repo root: `git -c core.safecrlf=false diff --check` | **PASS (`EXIT=0`)** | Clean whitespace across all `388` modified tracked files. |
| Lingering `jocode` processes | **`NONE`** | Confirmed after all checks. |

**Environment / baseline note:** `emit-update-manifest.test.ts` and `windows-release-ci.test.ts` ran inside `D:\jocode-val-2e2` (`.git` copy + uncommitted working tree) rather than the repo root so original `packages/cli/dist/` stayed untouched. No genuine failures remain.

---

## 7. Remaining Release Blockers (Before Publishing Externally)

1. **Committed release build from `main` (P1):** Reconcile/commit the approved working-tree changes (`388` modified tracked files + untracked source/test files) onto `main` (per owner decision on the `32`-commit divergence from `origin/main`) and execute `windows-release.yml` (or clean committed local build) so published artifacts record a committed `40`-char `commitSha`.
2. **Owner decision on 5 triage workflows (P2 repo ops):** Guard or disable `triage-close-issues.yml`, `triage-close-prs.yml`, `triage-compliance-close.yml`, and `triage-pr-standards.yml` (plus decide on label-only `triage-contributor.yml`) before enabling scheduled Actions or updating `ref: 'dev'`.
3. **Optional `SECURITY.md` contact / PVR confirmation (P2 governance):** Current warning is safe; publish a verified JoCode security contact or confirm Private Vulnerability Reporting enablement whenever available.
4. **Deferred Batch 4 & non-Windows surfaces:** Hosted HTTPS update feed, host allowlist, raw `jocode.exe` release upload, Authenticode signing / detached manifest signatures, Desktop packaging/rebrand, WSL/SSH runtimes, provider attribution headers, MCP OAuth metadata, npm/Linux/macOS distribution, `6` What's New E2E tests, and `4` pre-existing `desktop-native.test.ts` failures.
5. **Isolated validation copy:** `D:\jocode-val-2e2` (including `update-manifest-validation.json` and `.git` copy) remains outside the repository for optional inspection and may be deleted when no longer needed.

---

## 8. Confirmation Original `packages/cli/dist/` Is Unchanged

All `10` files in `D:\Programming Languages\Project\JoCode\JoCode\packages\cli\dist\` match the pre-task snapshot identically across byte size, UTC timestamp, and SHA-256:

| Relative Path | Size (bytes) | LastWriteTimeUtc | SHA-256 | Match |
| --- | ---: | --- | --- | --- |
| `cli-windows-x64\bin\jocode.exe` | `269191168` | `2026-12-18T16:00:16.9914912Z` | `fc3c4cd63156e00621f009b6ab0a593c9f6ce973b2782e32dafd93685c79f2ef` | Exact |
| `cli-windows-x64\package.json` | `237` | `2026-12-18T16:00:17.1439559Z` | `159e6af19382d0effa9ee44df7b03bd9143d8226d97b3db53edfe8d8b4f39946` | Exact |
| `release\JoCode-windows-x64-portable.zip` | `134576439` | `2026-12-18T16:00:24.4212247Z` | `f02ccaa2024b39efbd00c0ad10a64b98fe410c87b61cc879fb860ff0a773ff0b` | Exact |
| `release\JoCode-windows-x64-portable.zip.sha256` | `98` | `2026-12-18T16:00:24.4918259Z` | `308e74db63738697401ae473301777db90de3e47ca4a5f7e7e091f69f3944431` | Exact |
| `release\release-metadata.json` | `508` | `2026-12-18T16:00:24.4918259Z` | `98c3676955a35474160172c299c1ce6862deabf9540da11447d9c2da12e38f16` | Exact |
| `release\SHA256SUMS` | `175` | `2026-12-18T16:00:24.4909187Z` | `9b05c268684f22711193eb2a196b0ed3931fc72ec2176f0e933df7e450f89901` | Exact |
| `windows-x64\jocode.exe` | `269191168` | `2026-12-18T16:00:16.9914912Z` | `fc3c4cd63156e00621f009b6ab0a593c9f6ce973b2782e32dafd93685c79f2ef` | Exact |
| `windows-x64\LICENSE` | `1065` | `2026-12-04T12:35:51.6061093Z` | `625f0f619133f89bbbb2abe37369613dfa1885eba1e50d02170deb62bb42cb6b` | Exact |
| `windows-x64\README.txt` | `2684` | `2026-12-18T16:00:17.7213505Z` | `93e30dd266792809054cd8e8ee0449eeacd76e26d698fcdd052d77410b82058c` | Exact |
| `windows-x64\THIRD_PARTY_NOTICES.txt` | `27671` | `2026-12-18T16:00:17.7207581Z` | `485faed12468a44b7ba22bf5bf767152028eeed0a05c31209ef9c4c89c135bfd` | Exact |

---

## 9. Final Git State & Zero-Git-Mutation Confirmation

- **Branch:** `chore/remove-opencode-footprints`
- **HEAD:** `656fd4c8a31c00b91a3121aa2cbdc7ff7eb08c2e` (`0` behind / `32` ahead of `origin/main`)
- **Modified tracked files:** `388` (`385` baseline + `3` newly modified `docs/release/*.md` files; `packages/cli/script/windows-dist.ts` was already tracked-modified)
- **Staged files:** `0`
- **Untracked files:** `26` prior → **`27`** after creating `JOCODE_FINAL_WINDOWS_CLI_RELEASE_READINESS_REPORT.md`
- **`git diff --check`:** `EXIT=0`
- **`FULL_DIFF_SHA256`:** `6cbc9ae84ecc96258044e642684074278e2d806ce73d76348a2cf294cea4ecba` (`793280` bytes)
- **Git operations performed:** **None** (no staging, unstaging, commits, amendments, pushes, merges, rebases, resets, cleans, branch changes, worktrees, tags, or releases).
- **Workflow / dependency / historical report edits:** **None**.

Completed and stopped for owner review.
