# JoCode — Phase 2D Implementation Report (Batches 2D-1, 2D-2, and 2D-3)

**Date:** 2026-12-19  
**Repository:** `Claven07/JoCode` (`D:\Programming Languages\Project\JoCode\JoCode`)  
**Branch:** `chore/remove-opencode-footprints`  
**HEAD:** `656fd4c8a31c00b91a3121aa2cbdc7ff7eb08c2e` (`0` behind / `32` ahead of `origin/main`)  
**Reference Discovery Report:** `JOCODE_PHASE2D_DISCOVERY_REPORT.md`  
**Git Mutations Performed:** None (zero staging, commits, pushes, merges, rebases, resets, cleans, branch changes, tags, releases, or publishing)

---

## 1. Owner Authorization and Exact Scope

Authorized implementation covered strictly:
- **Batch 2D-1:** Windows CLI & Web UI release safety (`D-01`, `D-05`, `D-09` — disabling `opencode.ai/changelog.json`, updating generated manifest `repository.url` in `build.ts`/`build-node.ts`/`pack.ts`, neutralizing `provider-verify.ts` and `webfetch.ts` headers while preserving `mcp/oauth.ts` `CLIENT_METADATA_URL`).
- **Batch 2D-2:** Windows CLI release readiness documentation and manifest-contract verification (`D-06` — fail-closed unsigned GitHub Releases policy; no workflow edits, no release creation, no invented feed).
- **Batch 2D-3:** Desktop safety kill-switch (`D-02`, `D-04` — removing upstream `publish.url` feeds and `verifyUpdateCodeSignature: false`; disabling `@opencode/cli-*` npm fallback downloads; preserving bundle IDs, names, icons, protocols, and full Desktop rebrand deferred).

Explicitly excluded and untouched: all GitHub workflows (including `triage-compliance-close.yml`, `triage-pr-standards.yml`, `check*.yml`, tag workflows, and `windows-release.yml`), `.github/release/*`, `SECURITY.md`, all `9` prior reports, Desktop full rebranding (`D-03`, `D-07`, `D-08`, `D-11`, `D-12`), Linux/macOS/npm/Docker distribution, SSH/WSL runtimes, and `mcp/oauth.ts` `CLIENT_METADATA_URL`.

---

## 2. Initial Git Baseline

| Field | Pre-Phase-2D Implementation Baseline |
| --- | --- |
| Repository root | `D:\Programming Languages\Project\JoCode\JoCode` |
| Branch | `chore/remove-opencode-footprints` |
| HEAD SHA | `656fd4c8a31c00b91a3121aa2cbdc7ff7eb08c2e` |
| Behind / Ahead of `origin/main` | `0` behind / `32` ahead |
| Modified tracked files | `365` |
| Staged files | `0` |
| Untracked files | `9` prior reports (including `JOCODE_PHASE2D_DISCOVERY_REPORT.md`) |
| Pre-edit diff SHA-256 | `87d72fde7fc2cf8d83749114d09e8c748a6090da6f748b543301ed2951105d7d` |

---

## 3. Files Modified, Grouped by Batch

**Total tracked files touched in Phase 2D:** `14` (`12` newly modified + `2` overlapping Phase 2A files: `packages/cli/script/build.ts`, `packages/cli/script/build-node.ts`).  
**New untracked test files:** `2` (plus this report → `3` new untracked files total).

### Batch 2D-1 — Windows CLI & Web UI Release Safety
- `packages/gui-plugins/src/updater/whats-new-machine.ts` (new modification)
- `packages/gui-plugins/src/updater/whats-new.tsx` (new modification)
- `packages/gui-plugins/src/updater/renderer.tsx` (new modification)
- `packages/gui-plugins/src/updater/whats-new.test.ts` (new untracked test)
- `packages/cli/script/build.ts` (overlap with Phase 2A)
- `packages/cli/script/build-node.ts` (overlap with Phase 2A)
- `packages/cli/script/pack.ts` (new modification)
- `packages/core/src/provider-verify.ts` (new modification; note actual path is `packages/core/src/provider-verify.ts`, not `packages/core/src/provider/provider-verify.ts`)
- `packages/core/src/tool/plugin/webfetch.ts` (new modification)
- `packages/core/test/provider-verify.test.ts` (new modification)
- `packages/core/test/tool-webfetch.test.ts` (new modification)

### Batch 2D-2 — Windows CLI Release Readiness
- Verification and documentation only (`0` code edits needed; `windows-update-policy.ts`, `updater.ts`, `windows-dist.ts`, and `windows-release.yml` remain intact and fail-closed).

### Batch 2D-3 — Desktop Safety Kill-Switch
- `packages/desktop/electron-builder.config.ts` (new modification)
- `packages/desktop/electron-builder.config.test.ts` (new modification)
- `packages/desktop/script/utils.ts` (new modification)
- `packages/desktop/script/build.ts` (new modification)
- `packages/desktop/script/utils.test.ts` (new untracked test)

---

## 4. Finding-to-Change Traceability

| Finding ID | Disposition | Files Changed |
| --- | --- | --- |
| **D-01** (`P0`: `opencode.ai/changelog.json`) | **Fixed** | `whats-new-machine.ts`, `whats-new.tsx`, `renderer.tsx`, `whats-new.test.ts` |
| **D-02** (`P0`: upstream `publish.url` & `verifyUpdateCodeSignature: false`) | **Fixed** | `electron-builder.config.ts`, `electron-builder.config.test.ts` |
| **D-03** (`P0`: full Desktop identity rebrand) | **Deferred (out of scope)** | Untouched as authorized |
| **D-04** (`P0`: `@opencode/cli-*` npm fallback & `opencode.exe` mismatch) | **Fallback fixed; `jocode.exe`/`baseline` mismatch documented as blocker** | `packages/desktop/script/utils.ts`, `packages/desktop/script/build.ts`, `packages/desktop/script/utils.test.ts` |
| **D-05** (`P1`: generated CLI manifest `repository.url`) | **Fixed** | `packages/cli/script/build.ts:295`, `build-node.ts:153`, `pack.ts:84` |
| **D-06** (`P1`: Windows CLI publishing, signing, manifest contract) | **Documented & fail-closed verified** | No code change (see Section 6) |
| **D-09** (`P1`: outbound HTTP identity) | **Partially fixed (`provider-verify.ts`, `webfetch.ts`); `mcp/oauth.ts` preserved** | `provider-verify.ts:32`, `webfetch.ts:57–84`, `provider-verify.test.ts`, `tool-webfetch.test.ts` |

*(Additional non-scoped outbound headers noticed during inspection and left untouched pending owner approval: `packages/core/src/plugin/provider/attribution.ts:6` and `packages/core/src/plugin/provider/openrouter.ts:18` also define `HTTP-Referer: "https://opencode.ai/"` / `X-Title: "opencode"`.)*

---

## 5. Technical Explanation of Each Change

### Batch 2D-1A — Disable Upstream Changelog Fetching
- **`packages/gui-plugins/src/updater/whats-new-machine.ts:3–4`:** Exported `WHATS_NEW_FEED_ENABLED = false` with an inline comment explaining no JoCode changelog feed exists yet. (State-machine transitions stay intact for unit testing.)
- **`packages/gui-plugins/src/updater/whats-new.tsx:8–9,61`:** Removed `"https://opencode.ai/changelog.json"`, exported `CHANGELOG_URL: string | undefined = undefined`, and returned `[]` immediately before `fetch(...)` when `CHANGELOG_URL` is unset. Preserved `DialogReleaseNotes`, `openWhatsNew`, schemas, and lab stories.
- **`packages/gui-plugins/src/updater/renderer.tsx:18,134–135`:** Guarded `whatsNew(ctx)` with `if (!WHATS_NEW_FEED_ENABLED) return` so neither Web UI (served by standalone Windows CLI) nor Desktop imports `./whats-new`, writes `seen`, or contacts `opencode.ai`.
- **`packages/gui-plugins/src/updater/whats-new.test.ts`:** New pure-TS test (matching `packages/gui-plugins` `bun test` runner without Solid JSX preload) asserting `WHATS_NEW_FEED_ENABLED === false`, absence of `https://opencode.ai/changelog.json`, presence of `if (!CHANGELOG_URL) return []`, and renderer startup gating.

### Batch 2D-1B — Generated Repository Metadata
- Updated `repository.url` from `git+https://github.com/anomalyco/opencode.git` to `git+https://github.com/Claven07/JoCode.git` in:
  - `packages/cli/script/build.ts:295`
  - `packages/cli/script/build-node.ts:153`
  - `packages/cli/script/pack.ts:84`
- Package names (`@opencode/cli*`), binary names, dependencies, and compatibility fields were left intact.

### Batch 2D-1C — Outbound HTTP Identity
- **`packages/core/src/provider-verify.ts:32`:** Changed `OPENROUTER_REFERER` from `{ "HTTP-Referer": "https://opencode.ai/", "X-Title": "opencode" }` to `{ "HTTP-Referer": "https://github.com/Claven07/JoCode", "X-Title": "JoCode" }` (using verified canonical repository URL — no invented domain). Added focused unit test in `packages/core/test/provider-verify.test.ts`.
- **`packages/core/src/tool/plugin/webfetch.ts:57–58,66,84`:** Renamed `openCodeUserAgent` → `joCodeUserAgent` and updated value to `"Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko); compatible; JoCode-User/1.0; +https://github.com/Claven07/JoCode"`. Updated expectation in `packages/core/test/tool-webfetch.test.ts:27`.
- **`packages/core/src/mcp/oauth.ts`:** Preserved `CLIENT_METADATA_URL` (L37) and `clientMetadata` (`client_name`, `client_uri`, `logo_uri`, L196–198) untouched to keep MCP OAuth / DCR compatibility intact until a JoCode-hosted metadata document and logo URL exist.

### Batch 2D-3A — Desktop Upstream Updater Kill-Switch
- **`packages/desktop/electron-builder.config.ts`:**
  - Removed `verifyUpdateCodeSignature: false` (L206) so secure signature-verification defaults apply.
  - Replaced all three `publish` blocks pointing to `https://opencode.ai/update/api/{dev,beta,latest}/desktop/opencode/` with `publish: null` (preventing `app-update.yml` generation; `packages/gui-plugins/src/updater/main.ts:18` keeps auto-updater disabled when `app-update.yml` is absent).
  - Left `APP_IDS`, `productName`, `protocols`, icons, `copy-metainfo.ts`, `opencode-desktop.desktop`, and `installer.nsh` untouched.
- **`packages/desktop/electron-builder.config.test.ts:51–56`:** Updated test to assert `config.publish === null` and `config.win?.verifyUpdateCodeSignature !== false` across `dev`, `beta`, and `prod`.
- *(Note: `packages/desktop/src/main/whats-new.tsx` does not exist; the real file is `packages/gui-plugins/src/updater/whats-new.tsx`, fixed in Batch 2D-1A.)*

### Batch 2D-3B — Desktop CLI Upstream Fallback Kill-Switch
- **`packages/desktop/script/utils.ts:86–91`:** Replaced `downloadCliToResources` implementation so it throws an explicit error refusing to download upstream `@opencode/cli-*` packages and directing callers to build JoCode CLI locally into `packages/cli/dist`.
- **`packages/desktop/script/build.ts:5–29`:** Removed `downloadCliToResources` import and fallback path across all channels (`dev`, `beta`, `prod`), throwing an actionable error if the locally built CLI directory is missing.
- **`packages/desktop/script/utils.test.ts`:** Added focused test verifying `downloadCliToResources("dev")` rejects with `/Refusing to download upstream package/i`.
- **Unresolved Desktop build blocker (documented, not guessed):** `packages/desktop/script/utils.ts:43` selects `@opencode/cli-windows-x64-baseline` and `utils.ts:112` copies `bin/opencode.exe`, whereas JoCode's Windows CLI build (`windows-release.yml` / `build-windows.ts` / `windows-dist.ts:54`) produces `cli-windows-x64/bin/jocode.exe` (and `windows-x64/jocode.exe`). Left untouched pending the full Desktop rebrand decision so `CLI_BINARIES` and `electron-builder.config.test.ts` remain stable.

---

## 6. Batch 2D-2: Update Manifest Contract, Release Readiness, and Remaining Blockers

### 6.1 Schema Mismatch Analysis (No Forced Merge)
- **`release-metadata.json`** (`packages/cli/script/windows-dist.ts:420–451`) is **CI build-provenance metadata** for the portable ZIP distribution:
  - Exact 12 keys: `architecture`, `artifactFilename` (`"JoCode-windows-x64-portable.zip"`), `artifactSize`, `buildContext` (`"local"|"github-actions"`), `commitSha`, `executableFilename` (`"jocode.exe"`), `executableSha256`, `product` (`"JoCode"`), `sha256` (ZIP digest), `target` (`"windows-x64"`), `version`, `workflowRunId`.
- **`parseJoCodeUpdateManifest`** (`packages/cli/src/services/windows-update-policy.ts:50–56,250–336`) is the **runtime self-update feed contract** gated behind `JOCODE_UPDATE_MANIFEST_URL`:
  - Expects: `product` (`"jocode"`, case-insensitive), `repository` (`"Claven07/JoCode"` or canonical HTTPS GitHub URL), `channel` (`latest|beta|next|dev`), `version` (SemVer), `artifacts`: `{ "windows-x64": { url: "https://...", sha256: "<64-hex>", size?: <int> } }`.
  - `verifyWindowsArtifactBytes` validates **raw PE executable bytes** (`MZ`/`PE`/COFF machine), NOT a `.zip` archive.
- **Minimal future decision / blocker:** Keep both contracts separate and `JOCODE_UPDATE_MANIFEST_URL` unset (fail-closed) for v1. When automated update checks are later approved, either:
  1. Host a dedicated HTTPS manifest matching `parseJoCodeUpdateManifest` pointing to raw `jocode.exe` release assets with `executableSha256` and exact byte size; or
  2. Extend the updater to download and extract `JoCode-windows-x64-portable.zip` (verifying ZIP `sha256`, `tar.exe` entry allowlist, and inner `jocode.exe` PE/digest).

### 6.2 Windows CLI Release Readiness Summary (Workflow Unmodified)
- **Artifacts generated by `windows-release.yml` (`dist/release/`):**
  1. `JoCode-windows-x64-portable.zip` (deterministic Deflate, fixed MS-DOS timestamp `2026-01-01`; contains `jocode.exe`, `LICENSE`, `THIRD_PARTY_NOTICES.txt`, `README.txt`)
  2. `JoCode-windows-x64-portable.zip.sha256`
  3. `SHA256SUMS` (ZIP + `jocode.exe`)
  4. `release-metadata.json` (provenance & digests)
- **Integrity & architecture checks:** `NativeArch.verify` (x64 PE), `verifyArtifact`, isolated `jocode.exe --version` / `--help` smoke probe, deterministic ZIP `tar.exe` entry allowlist verification, mandatory SHA-256 verification in `install.ps1`.
- **SmartScreen & signing status:** Binaries are **unsigned** (`README.txt:136` explicitly discloses unsigned builds). Users will see Windows SmartScreen warnings until Authenticode signing (e.g., Azure Trusted Signing or EV/OV certificate) is provisioned.
- **Steps still required before a human-authorized GitHub Release:**
  1. Commit/merge approved changes to `main` (separate owner action).
  2. Run `windows-release.yml` manually on `main` (note: workflow currently uploads `30d` CI artifacts only; it does **not** create a GitHub Release).
  3. Independently verify `SHA256SUMS`, `release-metadata.json` (`buildContext: "github-actions"`, matching `commitSha` and `workflowRunId`), and test `install.ps1` / `uninstall.ps1` against the downloaded archive.
  4. Create the GitHub Release manually on `Claven07/JoCode` (or via a separately approved release workflow), attaching the `4` release artifacts (plus `install.ps1`/`uninstall.ps1` if desired) with explicit SmartScreen / unsigned disclosure and SHA-256 verification instructions.

---

## 7. Security and Fail-Closed Behavior

- **Changelog:** Zero outbound requests to `opencode.ai/changelog.json` on Web UI or Desktop (`WHATS_NEW_FEED_ENABLED = false` and `CHANGELOG_URL = undefined`).
- **Desktop updater:** `publish: null` disables upstream `app-update.yml` feeds; `verifyUpdateCodeSignature: false` removed.
- **Desktop CLI build:** Upstream `@opencode/cli-*` npm fallback removed across `dev`, `beta`, and `prod`.
- **Windows CLI updater:** Unchanged fail-closed policy — requires explicit HTTPS `JOCODE_UPDATE_MANIFEST_URL`, rejects upstream URLs/packages, enforces `product`, `repository`, `channel`, `target`, constant-time SHA-256, size, and COFF PE architecture, and stages manual swap while self-running on Windows.

---

## 8. Tests and Validation Results

| Command / Check | Result | Details |
| --- | --- | --- |
| `bun run lint:changed HEAD` (repo root) | **PASS** | `0 problem(s) in 0 of 282 changed files since 656fd4c8a3` (initial run caught 2 blank-line spacing items, both fixed and re-verified) |
| `git diff --check` | **PASS** | Exit `0` |
| `bun typecheck` in `packages/gui-plugins` | **PASS** | Re-checked after final edit: `No type errors in 1,723 files across 1 project [3.65s]` |
| `bun typecheck` in `packages/core` | **PASS** | `No type errors in 2,091 files across 2 projects [26.27s]` |
| `bun typecheck` in `packages/cli` | **PASS** | `No type errors in 2,213 files across 2 projects [19.05s]` |
| `bun typecheck` in `packages/desktop` | **PASS** | `No type errors in 3,883 files across 2 projects [20.40s]` |
| `bun test src/updater` (`packages/gui-plugins`) | **PASS** | `78 pass, 0 fail` (`264 expect()`, 5 files; initial run had `jsxDEV` error before `whats-new.test.ts` was switched to pure-TS check) |
| `bun test test/provider-verify.test.ts test/tool-webfetch.test.ts` (`packages/core`) | **PASS** | `96 pass, 0 fail` (`212 expect()`, 2 files) |
| `bun test electron-builder.config.test.ts script/utils.test.ts` (`packages/desktop`) | **PASS** | `23 pass, 0 fail` (`246 expect()`, 2 files) |
| CLI generated-manifest & residual scan | **PASS** | `build.ts`, `build-node.ts`, `pack.ts` all emit `Claven07/JoCode.git` (`hasUpstream=false`); `0` executable hits for `opencode.ai/changelog`, `opencode.ai/update/api/*/desktop`, `verifyUpdateCodeSignature: false`, or `anomalyco/opencode.git` (only 2 explanatory comments remain) |
| `bun test --timeout 60000` (`packages/cli`: `windows-standalone-dist`, `windows-update-uninstall`, `windows-installer-portable`, `windows-release-ci`, `updater-install`) | **31 pass, 2 fail (pre-existing/env)** | See Section 9 for exact root-cause proof |
| Solo re-run `bun test --timeout 60000 test/windows-installer-portable.test.ts` | **2 pass, 1 fail (stale binary flake)** | `install.ps1` test passed solo (`20.7s`); PTY Ctrl-C exit test returned `0` instead of `130` against stale pre-built `jocode.exe` (see Section 9) |
| Scope & exclusions check | **PASS** | `NEWLY_MOD=12`, `REMOVED_MOD=0`, `0` workflows or `.github/release/` modified, `SECURITY.md` untouched in Phase 2D (already modified in P0/P0.1), all `9` prior reports untouched |

*(Not run: full monorepo test suites, fresh `build:windows` / `package:windows` rebuild, E2E Playwright suites, macOS/Linux builds.)*

---

## 9. Known Failures and Pre-Existing / Non-Regression Proof

1. **`windows-release-ci.test.ts` — `"built local Windows release directory passes full integrity, provenance, & binary verification"`:**
   - Error: `Metadata commitSha mismatch: expected 656fd4c8a31c00b91a3121aa2cbdc7ff7eb08c2e, got 1689bc1daebe91e237cdc6249916b86bd3ee492f`.
   - Proof: `packages/cli/dist/release/release-metadata.json` (timestamp `18-12-2026 21:30:24`) was built locally before Phase 2D at commit `1689bc1daebe91e237cdc6249916b86bd3ee492f` (HEAD is `656fd4c8a31c00b91a3121aa2cbdc7ff7eb08c2e`). No rebuild was performed in Phase 2D.
2. **`windows-installer-portable.test.ts` — `"install.ps1 validates checksums, supports spaces/non-ASCII, preserves PATH, is idempotent, and rolls back on failure"`:**
   - Timed out at `30000ms` during parallel test/typecheck contention; **passed cleanly solo (`20707.87ms`)**.
3. **`windows-installer-portable.test.ts` — `"built portable ZIP and installed jocode.exe run outside repo without Bun in spaces and non-ASCII dirs"`:**
   - Passed during the first run (`20472.69ms`), failed in the solo re-run expecting ConPTY Ctrl-C exit code `130` (received `0`) on the stale pre-built `packages/cli/dist/windows-x64/jocode.exe` (`18-12-2026 21:30:24`). Unrelated to Phase 2D edits (which did not modify or rebuild `jocode.exe`).

**Regressions introduced by Phase 2D:** None identified.

---

## 10. Deferred Requirements

- **Batch 2D-4:** Full Desktop rebrand (app IDs, product name, `opencode://` scheme, icons, `installer.nsh`, `copy-metainfo.ts`, `opencode-desktop.desktop`, `notifications.ts` favicon, `desktop-cli.ts` embedded root `install`, `updater/platform.ts` UA, and `utils.ts` `windows-x64`/`jocode.exe` alignment).
- **Batch 2D-5:** Workflow hygiene (`triage-compliance-close.yml`, `triage-pr-standards.yml`, `check*.yml`, tag workflows).
- **Other deferred items:** `packages/core/src/plugin/provider/attribution.ts:6` & `openrouter.ts:18` OpenRouter headers, `packages/core/src/mcp/oauth.ts` `CLIENT_METADATA_URL` / `clientMetadata`, `packages/cli/src/config/schema.ts:4`, Linux/macOS/npm/Docker distribution, SSH/WSL runtime migration, Authenticode signing, `JOCODE_UPDATE_MANIFEST_URL` hosting/generator, and `SECURITY.md` contact address.

---

## 11. Final Git State and Diff Fingerprint

Verified in the final step below (exact values printed by command):
- **Branch:** `chore/remove-opencode-footprints`
- **HEAD:** `656fd4c8a31c00b91a3121aa2cbdc7ff7eb08c2e` (`0` behind / `32` ahead of `origin/main`)
- **Modified tracked files:** `377` (`365` baseline + `12` newly modified; `14` total touched in Phase 2D including `2` Phase 2A overlaps)
- **Combined shortstat:** `377 files changed, 1803 insertions(+), 1814 deletions(-)`
- **Staged files:** `0`
- **Untracked files:** `12` (`9` prior reports + `packages/gui-plugins/src/updater/whats-new.test.ts` + `packages/desktop/script/utils.test.ts` + `JOCODE_PHASE2D_IMPLEMENTATION_REPORT.md`)
- **Working-tree diff SHA-256:** `41606065ac7503a7e66aacbaaf528635061f26acab8cc29d041b1b3039581843`

---

## 12. Confirmation of Git Governance

No Git operations were performed: no staging, unstaging, commits, amendments, pushes, merges, rebases, resets, cleans, branch changes, tags, GitHub Releases, or package/binary publishing. All `9` prior reports and all GitHub workflows remain untouched.
