# JoCode — Remaining Deferred Findings Review

**Review Date:** 2026-12-20  
**Repository:** `D:\Programming Languages\Project\JoCode\JoCode` (`Claven07/JoCode`)  
**Branch:** `chore/remove-opencode-footprints`  
**HEAD:** `656fd4c8a31c00b91a3121aa2cbdc7ff7eb08c2e` (`0` behind / `32` ahead of `origin/main`)  
**Mode:** Strictly read-only audit and release-scope assessment (zero edits to source, tests, configs, workflows, dependencies, generated artifacts, or existing reports; zero Git mutations; only this new untracked report was created)

---

## 1. Executive Verdict

**Release Readiness Assessment (Windows x64 CLI, Initial Unsigned Manual GitHub Release):**  
**READY AFTER 1 RELEASE-PROVENANCE GATE (+ 3 RECOMMENDED P2 GOVERNANCE/DOC ITEMS).**

- **Zero code, security, packaging, or ConPTY P0/P1 defects** exist in the freshly validated Windows x64 CLI (`0c4261db...`, `PE x64`, ConPTY Ctrl-C exit `130`, `service-smoke.ts` exit `0`, fail-closed `jocode upgrade`).
- **One P0/P1 release gate (`RI-PROV`)** blocks cutting a real external Windows x64 release right now: the validated build came from an uncommitted working tree (`385` modified tracked files) in a `.git`-free isolated copy (`commitSha: "unknown"`), while the repo's `packages/cli/dist/` is stale (`1689bc1...`, `33` commits behind `HEAD`). Publishing requires committing/reconciling the approved work onto `main`, building cleanly with a real 40-char `commitSha`, and confirming the 3 `.git`-dependent tests pass there.
- **Four P2 items** should be resolved before an external release announcement: explicit **Windows SmartScreen + SHA-256 verification** wording in `README.txt` / release notes, real-commit verification of `emit-update-manifest.ts` & the 3 `.git`-dependent tests, guarding/disabling un-gated **triage/auto-close workflows** (especially cron-scheduled `triage-close-issues.yml` / `triage-close-prs.yml`), and owner disposition on **`SECURITY.md`** unverified contact status.
- **All Batch 1.1 updater P3 notes** are acceptable documented limitations with zero active exposure under the current unconfigured/offline manual updater.
- **Desktop, WSL/SSH, provider attribution headers, MCP OAuth metadata, npm/Linux/macOS distribution, hosted update feeds/Authenticode, Figma README prose, What's New E2E tests, and `desktop-native.test.ts`** have **zero blocking dependency** on the standalone Windows x64 CLI release and remain explicitly deferred.

---

## 2. Verified Baseline

| Field | Value |
| --- | --- |
| Branch | `chore/remove-opencode-footprints` |
| HEAD | `656fd4c8a31c00b91a3121aa2cbdc7ff7eb08c2e` |
| Relation to `origin/main` | `0` behind / `32` ahead |
| Modified tracked files | `385` |
| Staged files | `0` |
| Untracked files (before this report) | `25` |
| `git diff --check` | Exit `0` |
| `FULL_DIFF_SHA256` | `2fb52ab050f1deef8c2b5d3e63f4edb5aa96b5335fc66d4a646b5849dfc3b471` (`787149` bytes) |

---

## 3. Category-by-Category Source Evidence Review

### A. Windows CLI Updater (Remaining Batch 1.1 P3 Findings)

Because `resolveConfiguredManifestUrl()` (`packages/cli/src/services/windows-update-policy.ts:430`) has **no default URL** and `git grep` confirms zero defaults anywhere under `packages/` or `.github/`, `validateRuntimeTarget()` (`packages/cli/src/services/updater.ts:244-245`) always exits via `unconfiguredError()` (`updater.ts:157-165`) before making any network request. None of the notes below affect the current offline/manual updater or block a Windows x64 release.

| Finding | Source Location | Reproducibility & Attack Surface | Affects Offline/Manual Updater? | Blocks Windows x64 Release? | Category |
| --- | --- | --- | --- | --- | --- |
| Obscure IPv6 transition/special-use prefixes (`[::127.0.0.1]`, `[::ffff:0:127.0.0.1]`, `[64:ff9b:1::a9fe:a9fe]`, Teredo `2001:0000::/32`, discard `100::/64`), doc IPv4 (`192.0.2.1`), and double-encoded path (`anomalyco%252fopencode`) | `windows-update-policy.ts:118-124,181-246,268-277` | Reproducible via direct `validateUpdateUrl()` call. No active path today; GitHub does not route `%252f` as `/`. Moot once Batch 4 enforces an explicit HTTPS host allowlist. | **No** (no feed configured) | **No** | **P3** |
| DNS rebinding (hostname checked as string, not resolved TCP peer IP) | `windows-update-policy.ts:375-420`, `updater.ts:628-690` | Requires attacker-controlled DNS + configured manifest URL pointing to attacker domain. Zero surface today; mitigated later by host allowlist + TLS/signing. | **No** | **No** | **P3** |
| TOCTOU — `isSelfExecutable()` → `replaceWindowsExecutableSafely()` | `updater.ts:340-349` | Theoretical swap between path/inode check and file replacement. Cushioned on Windows by mandatory running-image locking and atomic backup/rollback. | **No** | **No** | **P3** |
| TOCTOU — `assertSafeManifestOutputPath()` parent-dir swap | `emit-update-manifest.ts:42-95` | Requires concurrent local filesystem mutation while an operator runs the opt-in emission script; outside remote attack surface. | **No** | **No** | **P3** |
| `JSON.parse()` duplicate-key last-key-wins semantics | `windows-update-policy.ts:569` (`Schema.fromJsonString`), `windows-dist.ts:517` | Malicious duplicate keys in a JSON manifest take last value. Only reachable via configured HTTPS manifest or local tampered metadata (covered by SHA-256). | **No** | **No** | **P3** |
| `signing.status` accepts only `"unsigned"` | `windows-update-policy.ts:555-559` | Intentional until detached signature / Authenticode verification ships in Batch 4; rejects unknown/spoofed signing claims. | **No** (intentional fail-closed) | **No** | **Validated** |
| Empty `--archive-url=` flag silently treated as omitted (`readArg()` uses `.trim() \|\| undefined`) | `emit-update-manifest.ts:209-211` | Reproducible via CLI invocation with `--archive-url=`. Cannot produce an unsafe manifest; minor ergonomics quirk only. | **No** | **No** | **P3** |
| Header sample buffer uses `chunk.subarray(0, take)` instead of `.slice(0, take)` | `updater.ts:843` | Only matters if a custom `ReadableStream` mutates yielded backing buffers before `inspectWindowsPeArch()` (`updater.ts:878-886`); standard `fetch` streams do not. SHA-256 still gates integrity. | **No** | **No** | **P3** |
| SemVer edge case: oversized numeric prerelease identifiers (`> 2^53 - 1`) compare via `Number()` | `updater-action.ts:63-69` | Deliberately preserves IEEE-754 equality parity covered by `src/services/updater.test.ts`; core `major.minor.patch` uses `BigInt` (`L47-50`). Note `parseReleaseVersion()` allows optional `"v"`/trim while `parseJoCodeUpdateManifest()` (`windows-update-policy.ts:614`) rejects both. | **No** | **No** | **P3** |
| OS-dependent 8.3 short names / `subst` drives & conditional Windows file-symlink test | `updater.ts:558-575` | `fs.realPath` behavior varies with Windows config; file-symlink test requires Developer Mode/elevation (junction & NTFS hard-link tests pass unconditionally). | **No** | **No** | **P3** |

---

### B. Release Integrity

#### Precisely What Is Validated vs. What Remains Unvalidated

**Validated (directly verified in `JOCODE_PHASE2E_WINDOWS_FRESH_BUILD_VALIDATION_REPORT.md`):**
- Clean isolated Windows x64 build (`D:\jocode-val-2e2\packages\cli\dist\`): `jocode.exe` (`269,239,296` B, SHA-256 `0c4261dba55b48f9a51b6bdb385d194a35016c19c20a853c88cfc8227d00e39d`, PE `0x8664`, `NotSigned`) and `JoCode-windows-x64-portable.zip` (`134,606,509` B, SHA-256 `19ee9621fd1f5bcec57b9db20e2bbbc90ddb7206bcb3cd14ed6fad310009c0ad`, exact 4 files: `LICENSE`, `README.txt`, `THIRD_PARTY_NOTICES.txt`, `jocode.exe`).
- `SHA256SUMS` and `JoCode-windows-x64-portable.zip.sha256` match exact fresh hashes; `README.txt` has `0` upstream branding matches (`opencode.ai`, `anomalyco`, `@opencode/cli`, `Anomaly.OpenCode`).
- Exact **12-key `release-metadata.json` contract** preserved (`windows-dist.ts:420-457`): `architecture,artifactFilename,artifactSize,buildContext,commitSha,executableFilename,executableSha256,product,sha256,target,version,workflowRunId` (`product: "JoCode"`).
- Separate updater-facing **`update-manifest.json`** (`schemaVersion: 1`, `product: "jocode"`, `signing: { status: "unsigned" }`) round-trips cleanly through `parseJoCodeUpdateManifest()` (`windows-update-policy.ts:717-777`) and rejects `commitSha: "unknown"` (`emit-update-manifest.ts:168-169`, `EMIT_EXIT=1`, no file created).
- Unconfigured feed & fail-closed upgrade: `JOCODE_UPDATE_MANIFEST_URL` unconfigured everywhere; `jocode.exe upgrade` exits `1` without upstream fallback (`updater.ts:157-165`).
- ConPTY Ctrl-C (`windows-installer-portable.test.ts`: `3/3`, `71 expect()`, exit **`130`** on fresh `0c4261db...` binary in spaces/non-ASCII path without Bun; `0` lingering processes) and `script/service-smoke.ts` (`EXIT=0`, `4051ms`, `0` lingering processes).
- Original `packages/cli/dist/` (`10` files, `release-metadata.json` dated `2026-12-18T16:00:24.4918259Z`) untouched.

**Unvalidated / Remaining Gaps:**
1. **Committed 40-char `commitSha` release build (`P0/P1`):** Fresh build ran without `.git` against uncommitted edits (`385` modified tracked files), yielding `commitSha: "unknown"`. Stale repo `packages/cli/dist/` has `commitSha: "1689bc1daebe91e237cdc6249916b86bd3ee492f"` (`33` commits behind `HEAD`).
2. **Three `.git`-exclusion test failures (`P2` — verify on committed tree):**
   - `packages/cli/test/emit-update-manifest.test.ts:232` (`readGitCommitSha()` returned `"unknown"` → `windows-dist.ts:641`).
   - `packages/cli/test/windows-release-ci.test.ts:150` (`readGitCommitSha()` expected `/^[0-9a-f]{40}$/`, got `"unknown"`).
   - `packages/cli/test/windows-release-ci.test.ts:338` (same `GITHUB_SHA: "unknown"` guard at `windows-dist.ts:641`).
   All `3` are isolation artifacts; they still must be re-run against a committed `.git` checkout alongside a real-commit `emit-update-manifest.ts` invocation.
3. **SmartScreen / unsigned-binary disclosure gap (`P2`):** `packages/cli/script/windows-dist.ts:136` (rendered into `README.txt:59`) states only: `"- Binaries are unsigned developer/community builds unless signed separately."` Repo search across `packages/cli/` and `.github/workflows/windows-release.yml` returned **`0` hits for `smartscreen`**. Initial unsigned GitHub Releases should explicitly disclose Windows SmartScreen prompts and SHA-256 verification steps in `README.txt` and release notes.
4. **Live hosted update feed & Authenticode/detached signing (`Deferred`):** Not built, configured, or tested because initial release policy is unsigned manual GitHub Releases.

---

### C. GitHub Workflows (Scan of All `25` Workflows in `.github/workflows/`)

- **`windows-release.yml:4-100` (`Validated`):** Triggered solely by `workflow_dispatch`, `permissions: contents: read`, clean workspace wipe, enforces 40-char `GITHUB_SHA`, and has **zero** `dev`/`beta` dependency. Compatible with `main`-only policy.
- **`0` workflows trigger on `main`** (aside from manual `workflow_dispatch` and cron/event workflows). CI check workflows (`check.yml:5-7`, `check-cli-rs.yml:12`, `check-nix.yml:5-7`, `check-process-daemon.yml:10`, `check-test.yml:9-12`) still reference `dev`/`beta`.
- **Un-gated triage/auto-close workflows (`P2` — high repo-ops hazard if enabled on `main`):**
  - `triage-compliance-close.yml:4-6,44,121-153` — runs `cron: "*/30 * * * *"`, `issues: write`, `ref: 'dev'`, **no `github.repository` guard**. Do **not** blindly switch `ref: 'dev'` → `'main'` without disabling or adding a guard.
  - `triage-pr-standards.yml:4,47,215,329-336` — runs on `pull_request_target`, `ref: 'dev'`, **no `github.repository` guard**.
  - `triage-close-issues.yml:5,38` — runs `cron: "0 2 * * *"`, `issues: write`, checks out default branch (`main`) with **no `github.repository` guard** and executes `bun script/github/close-issues.ts` (without `--dry-run` on schedule).
  - `triage-close-prs.yml:5,44-50` — runs `cron: "0 22 * * *"`, `pull-requests: write`, checks out default branch (`main`) with **no `github.repository` guard** and passes `--execute` on schedule.
  - `triage-contributor.yml:4-22` — `pull_request_target`, `issues: write`, **no `github.repository` guard**.
- **Inert upstream-gated workflows (`Deferred`, `10` files):** `backfill-blockmaps.yml`, `bot-nix-hashes.yml`, `deploy.yml`, `deploy-files.yml`, `deploy-site.yml`, `deploy-update.yml`, `nightly-beta.yml`, `release.yml`, `triage-close-linked.yml`, `triage-slop.yml` — all contain `github.repository == 'anomalyco/opencode'`.

---

### D. Deferred Distribution Surfaces (No Direct Windows x64 CLI Dependency)

| Surface | Evidence | Impact on Windows x64 CLI Release | Category |
| --- | --- | --- | --- |
| Desktop packaging mismatch & identity | `packages/desktop/script/utils.ts:42-46,86-91,104` (`@opencode/cli-windows-x64-baseline`, `bin/opencode.exe`, fail-closed `downloadCliToResources`); `electron-builder.config.ts:45-47,245-281` (`ai.opencode.desktop*`, `OpenCode*`, `publish: null`) | **None** — separate Electron app; not built or invoked by CLI. | **Deferred** |
| WSL / SSH remote runtime dependencies | `packages/gui-plugins/src/wsl/remote-cli.ts:16,46-47`; `packages/gui-plugins/src/ssh/remote-cli.ts:28,79,91-92,97` (`anomalyco/opencode/v2/install`, `@opencode/cli-*`, `$HOME/.opencode/bin/opencode`); `7` WSL locale keys; SSH `error.service`; updater `migration.description` | **None** — targets remote Linux/macOS CLI binaries; unaffected by Windows x64 standalone release. | **Deferred** |
| Hosted update feed, raw `jocode.exe` upload & Authenticode signing | `JOCODE_UPDATE_MANIFEST_URL` unconfigured (`windows-update-policy.ts:430`); `signing.status: "unsigned"` (`L555,752`); `windows-release.yml` uploads unsigned ZIP artifact only | **None for manual unsigned release** — required only for Batch 4 automated updates/signing. | **Deferred** |
| npm / Linux / macOS CLI distribution | Owner priority: Windows x64 CLI first; no published JoCode npm package | **None** | **Deferred** |

---

### E. Non-Release Cleanup & External Governance Items

| Item | Evidence | Assessment | Category |
| --- | --- | --- | --- |
| `SECURITY.md` unverified contact | `SECURITY.md:45-50` (explicitly warns `security@anoma.ly` is unverified upstream contact; GitHub Advisory URL qualified with `(if enabled on the repository)`) | Safe against accidental disclosure today, but owner should publish/confirm a real JoCode security channel before public release. | **P2** |
| Provider attribution headers | `packages/core/src/plugin/provider/openrouter.ts:18` (`HTTP-Referer`, `X-Title`); `attribution.ts:6,25-54` (`kilo`, `zenmux`, `nvidia` `X-BILLING-INVOKE-ORIGIN`, `cerebras` `X-Cerebras-3rd-Party-Integration`, `llmgateway` `X-Source`) | Active runtime headers; partner gateways may depend on them for routing/billing. Do not alter without vendor confirmation. Unrelated to packaging/release safety. | **Deferred** |
| MCP OAuth upstream metadata | `packages/core/src/mcp/oauth.ts:37,196-198,601` (`CLIENT_METADATA_URL`, `client_name`, `client_uri`, `logo_uri`, `clientInfo`) | Deliberately preserved until JoCode hosts a verified OAuth client metadata JSON. | **Deferred** |
| Figma plugin README residual OpenCode prose | `packages/plugins/figma/README.md:3,34,42,44` (install/remove already point to `Claven07/JoCode` and `jocode plugin add/remove`; `opencode.jsonc` and `config.json` schema are compatibility refs) | Unrelated plugin documentation polish. | **Deferred** |
| Unused Desktop imports (`mkdtemp`, `rm`, `tmpdir`) | `packages/desktop/script/utils.ts:1-2` | Unrelated Desktop script hygiene; zero CLI impact. | **Deferred** |
| Empty `tips` array + discarded `checkAppExists("hex")` | `packages/app/src/tips/model.ts:40-41,57` | Harmless no-op in Web UI; zero CLI impact. | **P3** |
| `6` deferred What's New E2E tests + `serveChangelog` drift | `packages/app/e2e/regression/whats-new.spec.ts:66,105,128,196,206,227` (`WHATS_NEW_FEED_ENABLED = false`) | Web E2E test debt; zero CLI runtime impact (`206`/`227` naming drift is P3; 6 tests deferred). | **Deferred** *(drift: P3)* |
| `4` pre-existing `desktop-native.test.ts` failures | `packages/app/src/runtime/i18n/desktop-native.test.ts:16-19,27` (`hr`, `hu`, `is`, `lt` `desktop.menu.ariaLabel`) | Pre-existing Web/Desktop test mismatch with zero diff; zero CLI impact. | **Deferred** |
| Native-speaker localization review | Phase 2B/2C `i18n` edits (all import cleanly with `0` placeholder mismatches) | Polish only; non-blocking. | **P3** |
| `packages/core/test/mcp/quirks.test.ts` default timeout | 40-sample FastCheck test passes in `7639ms` with `--timeout 20000` | Timing ceiling, not a product defect. | **P3** |
| `32`-commit divergence from `origin/main` | `0` behind / `32` ahead | Separate PR/merge strategy decision (separate from committing the 385 edits for the release build). | **Deferred** |

---

## 4. Consolidated Final Classification

### 1. P0/P1 — Must resolve before Windows CLI release
1. **Committed `40`-char `commitSha` release build (`RI-PROV`):** Commit/reconcile the approved working-tree changes onto `main` and produce the release artifact from a clean committed checkout (via `windows-release.yml` or equivalent committed local build) so `release-metadata.json` records a verified 40-char `commitSha` instead of `"unknown"` (isolated copy) or stale `1689bc1` (repo `packages/cli/dist/`).

### 2. P2 — Should resolve before release
1. **SmartScreen & SHA-256 verification disclosure:** Add explicit Windows SmartScreen warning and SHA-256 verification steps to `packages/cli/script/windows-dist.ts:136` (`README.txt`) and the GitHub Release notes.
2. **Real-commit verification of `emit-update-manifest.ts` & `.git`-dependent tests:** Re-run `test/emit-update-manifest.test.ts`, `test/windows-release-ci.test.ts`, and (optionally) a real-commit dry-run of `emit-update-manifest.ts` on the committed checkout (resolves all 3 `.git`-exclusion test failures).
3. **Un-gated GitHub triage/auto-close workflows & `dev`→`main` workflow hygiene:** Guard or disable `triage-close-issues.yml`, `triage-close-prs.yml`, `triage-contributor.yml`, `triage-compliance-close.yml`, and `triage-pr-standards.yml` (especially before enabling Actions schedules or updating `ref: 'dev'` on `main`); separately decide which `check*.yml` CI workflows should target `main`.
4. **`SECURITY.md` security channel confirmation:** Publish a verified JoCode security contact or confirm GitHub Private Vulnerability Reporting is enabled on `Claven07/JoCode` (current inline warning already prevents misleading researchers).

### 3. P3 — Acceptable documented limitation
- Batch 1.1 updater notes: obscure IPv6 transition/special-use prefixes & `%252f` double-encoding (`windows-update-policy.ts`), DNS rebinding, TOCTOU windows (`updater.ts:340-349`, `emit-update-manifest.ts:42-95`), `JSON.parse()` duplicate-key semantics, empty `--archive-url=` normalization (`emit-update-manifest.ts:209-211`), `chunk.subarray(0, take)` (`updater.ts:843`), IEEE-754 numeric prerelease comparison (`updater-action.ts:63-69`), Windows 8.3/`subst` & conditional file-symlink test.
- Minor non-CLI notes: `tips/model.ts:40-41` discarded `checkAppExists("hex")`, `whats-new.spec.ts:206,227` `serveChangelog` naming drift, `quirks.test.ts` default 5s timeout, native-speaker localization review.

### 4. Deferred — Separate future scope
- Desktop packaging mismatch (`windows-x64-baseline` / `bin/opencode.exe`), rebrand, `publish: null`, unused `utils.ts` imports.
- WSL/SSH remote runtime dependencies (`remote-cli.ts`, 7 WSL locale keys, SSH `error.service`, updater `migration.description`).
- Batch 4 hosted HTTPS update feed, host allowlist, raw `jocode.exe` asset upload, Authenticode signing, detached manifest signatures.
- npm / Linux / macOS CLI distribution.
- Active provider attribution headers (`openrouter.ts`, `attribution.ts`) and MCP OAuth `CLIENT_METADATA_URL` (`oauth.ts`).
- `10` upstream-gated `anomalyco/opencode` workflows, `32`-commit `origin/main` divergence strategy, Figma README prose polish, `6` deferred What's New E2E tests, and `4` pre-existing `desktop-native.test.ts` failures.

### 5. Validated — No further action required
- Fresh isolated Windows x64 portable build (`jocode.exe` `0c4261db...`, `PE x64`, `NotSigned`; ZIP `19ee9621...`, exact 4 files; matching `SHA256SUMS`/`.sha256`; `0` upstream branding hits in `README.txt`).
- Existing 12-key `release-metadata.json` contract (`windows-dist.ts:420-457`) and strict `signing.status: "unsigned"` fail-closed policy (`windows-update-policy.ts:555-559`).
- Fail-closed `jocode upgrade` (`EXIT=1`, zero upstream fallback) and unconfigured `JOCODE_UPDATE_MANIFEST_URL`.
- ConPTY Ctrl-C exit `130` (`windows-installer-portable.test.ts` `3/3`), `service-smoke.ts` (`EXIT=0`), `0` lingering `jocode` processes.
- Batch 1/1.1 hardening (`A-01`–`A-08`), Batch 2 opt-in manifest emission contract & `commitSha: "unknown"` refusal (`EMIT_EXIT=1`).
- `windows-release.yml` (`workflow_dispatch`, `contents: read`, `main`-only compatible).
- Preserved compatibility identifiers (`@opencode/*`, `OPENCODE_*`, `opencode.json*`, `.opencode/`, `opencode://`, `skill://opencode`, `x-opencode-*`, `tools.opencode.*`, `OpenCode Go`/`Console`, `LICENSE`, `THIRD_PARTY_NOTICES.txt`) and untouched original `packages/cli/dist/`.

---

## 5. Recommended Next Action

No additional corrective cleanup phase is needed for updater code or OpenCode branding. Recommended sequence upon owner approval:

1. Approve a **small pre-release checklist commit** (optional SmartScreen/SHA-256 lines in `windows-dist.ts` `renderWindowsReadme`, guard/disable the 5 un-gated triage workflows, confirm `SECURITY.md` contact disposition).
2. Reconcile/commit the approved working-tree changes onto `main` (resolving the `32`-commit divergence strategy explicitly).
3. Run `windows-release.yml` (or a clean committed local build) to produce the release artifact with a verified 40-char `commitSha`, re-run `emit-update-manifest.test.ts` + `windows-release-ci.test.ts` on that `.git` tree, and delete `D:\jocode-val-2e2` when no longer needed.
4. Keep Desktop, WSL/SSH, Batch 4 hosted updates/signing, provider headers, and non-Windows platforms deferred until separately prioritized.

---

## 6. Final Git State & Zero-Mutation Confirmation

- **Branch:** `chore/remove-opencode-footprints`
- **HEAD:** `656fd4c8a31c00b91a3121aa2cbdc7ff7eb08c2e` (`0` behind / `32` ahead of `origin/main`)
- **Modified tracked files:** `385`
- **Staged files:** `0`
- **Untracked files:** `25` prior → **`26`** after creating `JOCODE_REMAINING_DEFERRED_FINDINGS_REVIEW.md`
- **`git diff --check`:** `EXIT=0`
- **`FULL_DIFF_SHA256`:** `2fb52ab050f1deef8c2b5d3e63f4edb5aa96b5335fc66d4a646b5849dfc3b471` (`787149` bytes)
- **Mutations:** Zero source, test, config, workflow, dependency, artifact, or prior-report edits; zero Git mutations.

Stopped after completing this review and awaiting owner approval.
