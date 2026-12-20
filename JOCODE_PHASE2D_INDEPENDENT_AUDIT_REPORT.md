# JoCode — Phase 2D Independent Implementation Audit Report

**Date:** 2026-12-19  
**Mode:** Strictly read-only independent audit (only this new untracked report was created)  
**Audited Report:** `JOCODE_PHASE2D_IMPLEMENTATION_REPORT.md`  
**Repository:** `Claven07/JoCode` (`D:\Programming Languages\Project\JoCode\JoCode`)  
**Branch:** `chore/remove-opencode-footprints`  
**HEAD:** `656fd4c8a31c00b91a3121aa2cbdc7ff7eb08c2e` (`0` behind / `32` ahead of `origin/main`)

---

## 1. Independent Verdict

**`APPROVE WITH NON-BLOCKING FINDINGS`**

All Phase 2D implementation edits (Batches 2D-1, 2D-2, and 2D-3) belong strictly to the authorized scope, preserve prior Phase 1 / 2A / 2B / 2C work, leave all GitHub workflows, `.github/release/`, and prior reports untouched, and introduce **no blocking regressions or security weakenings**. Five non-blocking findings (including an un-updated Playwright E2E spec and two active out-of-scope provider-header plugins) are documented below for owner review.

---

## 2. Finding-by-Finding Assessment

| Finding | Verdict | Key Independent Evidence |
| --- | --- | --- |
| **D-01** (Changelog kill-switch) | **PASS (with non-blocking E2E note)** | `WHATS_NEW_FEED_ENABLED = false` (`whats-new-machine.ts:4`), early return in `renderer.tsx:135`, `CHANGELOG_URL = undefined` and early `return []` in `whats-new.tsx:9,61`. Whole-repo `git grep` found **zero** alternate active production callers bypassing the kill-switch (`services/site/*` is upstream's dormant site, gated by `deploy-site.yml`). Non-blocking: `packages/app/e2e/regression/whats-new.spec.ts:161,210` still mocks `https://opencode.ai/changelog.json` expecting the dialog to open. |
| **D-05** (Generated repo metadata) | **PASS** | `packages/cli/script/build.ts:295`, `build-node.ts:153`, and `pack.ts:84` all emit `repository: { type: "git", url: "git+https://github.com/Claven07/JoCode.git" }`. Prior Phase 2A hunks in `build.ts:139` and `build-node.ts:83` remain intact. Package names (`@opencode/*`), bin names, dependencies, and compatibility identifiers are unchanged. |
| **D-09** (Outbound HTTP identity) | **PASS (scope respected; 2 active provider plugins deferred)** | `provider-verify.ts:32` sends `HTTP-Referer: "https://github.com/Claven07/JoCode"` and `X-Title: "JoCode"` (tested). `webfetch.ts:57–84` sends `JoCode-User/1.0; +https://github.com/Claven07/JoCode` (tested). `mcp/oauth.ts:37,196–198` preserves `CLIENT_METADATA_URL` and `clientMetadata` untouched as authorized. See Section 4 below for `attribution.ts` and `openrouter.ts`. |
| **D-06** (Windows CLI release safety) | **PASS** | `updater.ts`, `windows-update-policy.ts`, and `windows-dist.ts` show **`0` modifications** (`CLI_UPDATER_MOD=NONE`). Fail-closed behavior, upstream URL/package blocklists, constant-time SHA-256 verification, COFF PE checks, and manual-swap staging remain intact. No feed invented or enabled. Schema mismatch between `release-metadata.json` (`product: "JoCode"`, ZIP hash, 12 provenance keys) and `parseJoCodeUpdateManifest` (`product: "jocode"`, `artifacts["windows-x64"]` raw PE `.exe` URL/hash) is accurately documented, as are unsigned/SmartScreen limitations. |
| **D-02** (Desktop updater kill-switch) | **PASS** | `packages/desktop/electron-builder.config.ts` removed `verifyUpdateCodeSignature: false` and set `publish: null` across `dev`, `beta`, and `prod` (verified by `electron-builder.config.test.ts:51–56`). `git grep` confirms **0** `opencode.ai/update/api` or `verifyUpdateCodeSignature: false` occurrences remain in `packages/desktop/electron-builder.config.ts`, `packages/desktop/script/`, or `packages/gui-plugins/src/updater/`. Desktop bundle IDs, product names, protocols, icons, and `copy-metainfo.ts` remain untouched (`copy-metainfo.ts:38` retains `https://opencode.ai` as part of deferred full Desktop rebrand). |
| **D-04** (Desktop CLI npm fallback) | **PASS (blocker accurately recorded)** | `packages/desktop/script/utils.ts:86–91` replaces `downloadCliToResources` with a throwing guard (tested in `script/utils.test.ts`); `packages/desktop/script/build.ts:5–29` drops fallback across `dev`/`beta`/`prod` and fails with an actionable error. `packages/desktop/script/dev.ts:71,79` (`--download-server`) also hits the same guard and refuses upstream `@opencode/cli-*` downloads. Minor hygiene: unused `mkdtemp`, `rm`, `tmpdir` imports remain in `utils.ts:1–2`. `opencode.exe` vs `jocode.exe` (`utils.ts:112`) and `windows-x64-baseline` vs `windows-x64` (`utils.ts:43`) remain accurately documented as a Desktop build blocker. |

---

## 3. Exact File & Line References

### Authorized Phase 2D Changes Independently Verified
- `packages/gui-plugins/src/updater/whats-new-machine.ts:3–4`
- `packages/gui-plugins/src/updater/whats-new.tsx:8–9,61`
- `packages/gui-plugins/src/updater/renderer.tsx:18,134–135`
- `packages/gui-plugins/src/updater/whats-new.test.ts` (untracked pure-TS test)
- `packages/cli/script/build.ts:295` (Phase 2A overlap: L139 preserved)
- `packages/cli/script/build-node.ts:153` (Phase 2A overlap: L83 preserved)
- `packages/cli/script/pack.ts:84`
- `packages/core/src/provider-verify.ts:32`
- `packages/core/src/tool/plugin/webfetch.ts:57–58,66,84`
- `packages/core/test/provider-verify.test.ts:223–247`
- `packages/core/test/tool-webfetch.test.ts:27`
- `packages/desktop/electron-builder.config.ts` (`win` block + `dev`/`beta`/`prod` `publish: null`)
- `packages/desktop/electron-builder.config.test.ts:51–56`
- `packages/desktop/script/build.ts:5–29`
- `packages/desktop/script/utils.ts:86–91`
- `packages/desktop/script/utils.test.ts` (untracked test)

### Additional Non-Blocking Findings
- `packages/app/e2e/regression/whats-new.spec.ts:161,210` — Playwright E2E spec still intercepts `https://opencode.ai/changelog.json` and expects the What's New dialog to render.
- `packages/core/src/plugin/provider/attribution.ts:6,25–55` — Active production header plugin (see Section 4).
- `packages/core/src/plugin/provider/openrouter.ts:18,71–78,92–102` — Active production header plugin (see Section 4).
- `packages/desktop/script/utils.ts:1–2` — Unused imports `mkdtemp`, `rm`, `tmpdir` after disabling `downloadCliToResources` (no lint/typecheck failure).
- `packages/desktop/script/utils.ts:43,112` — Unresolved Desktop build mismatch (`@opencode/cli-windows-x64-baseline` / `bin/opencode.exe` vs `windows-x64` / `jocode.exe`).
- `packages/gui-plugins/src/updater/whats-new.test.ts` — Verifies static source text rather than importing `loadWhatsNewHighlights` directly (appropriate because `packages/gui-plugins` `bun test` has no Solid JSX preload).
- `services/site/script/build.ts:95,103`, `search-palette.tsx:158`, `console-api.ts:91`, `routes/changelog.xml.ts:18` — Upstream dormant site endpoints (not active in JoCode Windows CLI/Web UI).

---

## 4. Security Implications & Active Provider Header Analysis (`attribution.ts` & `openrouter.ts`)

### Security Assessment
- **No security regression introduced.** Phase 2D strictly **improved** release safety by eliminating:
  - Unconditional Web UI / Desktop polling of `https://opencode.ai/changelog.json`.
  - Upstream `opencode.ai/update/api/*/desktop/opencode/` auto-update feeds.
  - The insecure `verifyUpdateCodeSignature: false` Windows override.
  - Silent `@opencode/cli-*` npm fallback downloads during Desktop builds.
- Windows CLI updater security controls (`windows-update-policy.ts`, `updater.ts`) remain completely unmodified and fail-closed.

### Out-of-Scope Active Provider Header Plugins (Unmodified)
1. **`packages/core/src/plugin/provider/attribution.ts`:**
   - **Active?** **Yes** — registers five built-in plugins (`CerebrasPlugin`, `KiloPlugin`, `LLMGatewayPlugin`, `NvidiaPlugin`, `ZenmuxPlugin`) that stamp headers via `ctx.provider.transform(...)`.
   - **Exact headers stamped:**
     - `kilo` (`https://api.kilo.ai/api/gateway`): `HTTP-Referer: "https://opencode.ai/"`, `X-Title: "opencode"` (unconditional)
     - `zenmux` (`https://zenmux.ai/api/v1`): `HTTP-Referer`, `X-Title` (`userWins: true`)
     - `nvidia` (`https://integrate.api.nvidia.com/v1`): `HTTP-Referer`, `X-Title`, `"X-BILLING-INVOKE-ORIGIN": "OpenCode"` (`userWins: ["X-BILLING-INVOKE-ORIGIN"]`)
     - `cerebras` (`@opencode/ai/providers/cerebras`): `"X-Cerebras-3rd-Party-Integration": "opencode"` (unconditional)
     - `llmgateway` (`https://api.llmgateway.io/v1`): `HTTP-Referer`, `X-Title`, `"X-Source": "opencode"` (`configuredOnly`, `activeOnly`)
   - **Scope & risk:** **Out of scope** for Phase 2D (not listed in authorization). In particular, `X-BILLING-INVOKE-ORIGIN`, `X-Cerebras-3rd-Party-Integration`, and `X-Source` may be used by those gateways for partner routing, billing tags, or allowlists — they should **not** be renamed blindly without verifying provider acceptance.
   - **Recommendation:** Request a separate owner decision after confirming whether partner gateways allow/require those header values.
2. **`packages/core/src/plugin/provider/openrouter.ts`:**
   - **Active?** **Yes** — `OpenRouterPlugin` injects `HTTP-Referer: "https://opencode.ai/"` and `X-Title: "opencode"` (L18) on all `@opencode/ai/providers/openrouter` requests (L71–78) and inside `fetchUserModels` (`${baseURL}/models/user?output_modalities=all`, L92–102).
   - **Scope & risk:** **Out of scope** for Phase 2D (not listed in authorization). Lower compatibility risk than partner billing headers — changing to `https://github.com/Claven07/JoCode` / `JoCode` in a follow-up PR aligns runtime OpenRouter traffic with `provider-verify.ts:32`.

---

## 5. Test Failure Classification with Evidence

### A. `packages/cli/test/windows-release-ci.test.ts`
- **Failure:** `"built local Windows release directory passes full integrity, provenance, & binary verification"` — `Metadata commitSha mismatch: expected 656fd4c8a31c00b91a3121aa2cbdc7ff7eb08c2e, got 1689bc1daebe91e237cdc6249916b86bd3ee492f`.
- **Independent evidence:**
  - `packages/cli/dist/release/release-metadata.json` is gitignored (`.gitignore:12:dist`).
  - Commit `1689bc1daebe91e237cdc6249916b86bd3ee492f` exists in history (`1689bc1 core redesign continuing`), is an ancestor of `HEAD` (`IS_ANCESTOR_EXIT=0`), and sits **`33` commits behind `HEAD`**.
- **Classification:** **Confirmed stale local generated artifact (pre-existing, non-regression).** No rebuild was performed.

### B. `packages/cli/test/windows-installer-portable.test.ts`
- **Failure 1 (`install.ps1 validates...`):** Timed out at `30000ms` under parallel CPU/typecheck contention; passed solo in `20.7s` per Phase 2D implementation log.
- **Failure 2 (`built portable ZIP and installed jocode.exe...`, L385–395):**
  - **Code inspected:** Writes `\x03`, sleeps `300ms`, writes `\x03` again to the stale `1689bc1` pre-built `jocode.exe` inside ConPTY, races `exitPromise` against a `4000ms` timeout, and asserts `expect(exited.exitCode).toBe(130)`.
  - **Evidence:** Passed on the earlier parallel batch run (`20.5s`), returned exit `0` instead of `130` on the solo re-run — executing the **stale `1689bc1` binary** (Phase 2D did not touch CLI TUI signal handling or rebuild `jocode.exe`).
- **Classification:** **Timing-sensitive ConPTY / stale-binary exit-code inconsistency (not a Phase 2D regression).** Should be re-verified after an authorized fresh `build:windows` rebuild on current `HEAD`.

---

## 6. Scope, Compatibility, and Independent Validation

### Scope & Compatibility Verification
- `PRE_MOD=365`, `CUR_MOD=377`, `NEWLY=12`, `REM=0` — every single prior Phase 1 / 2A / 2B / 2C modified file remains intact.
- `NEWLY_MOD` matches the exact `12` authorized newly modified files; the `2` overlapping files (`packages/cli/script/build.ts`, `packages/cli/script/build-node.ts`) preserved their Phase 2A hunks.
- `WF_REL_MOD=NONE` (zero `.github/workflows/` or `.github/release/` edits).
- `CLI_UPDATER_MOD=NONE` (`updater.ts`, `windows-update-policy.ts`, `windows-dist.ts` untouched).
- All `9` prior untracked reports remain present and unmodified.

### Safe Read-Only Checks Executed During This Audit
| Command / Check | Result |
| --- | --- |
| `git diff --check` | **PASS** (exit `0`) |
| `bun run lint:changed HEAD` | **PASS** (`0 problem(s) in 0 of 282 changed files since 656fd4c8a3`, exit `0`) |
| Whole-repo changelog `git grep` | **PASS** (zero active production callers outside disabled `whats-new*`; caught `whats-new.spec.ts` E2E note) |
| Desktop `opencode.ai` / `verifyUpdateCodeSignature` grep | **PASS** (`0` active hits in `electron-builder.config.ts`, `script/`, `gui-plugins/src/updater/`) |
| `packages/gui-plugins`: `bun test src/updater` | **PASS** (`gui:0`, all tests passed) |
| `packages/core`: `bun test test/provider-verify.test.ts test/tool-webfetch.test.ts` | **PASS** (`96 pass, 0 fail, 212 expect()`) |
| `packages/desktop`: `bun test electron-builder.config.test.ts script/utils.test.ts` | **PASS** (`23 pass, 0 fail, 246 expect()`) |

*(Not re-run during audit: `packages/cli` tests referencing stale `packages/cli/dist/`, rebuilds, or E2E Playwright specs.)*

---

## 7. Recommended Corrective / Follow-Up Actions (None Required to Approve 2D)

1. **Follow-up (non-blocking):** Update or skip `packages/app/e2e/regression/whats-new.spec.ts` so E2E CI matches the intentionally disabled `WHATS_NEW_FEED_ENABLED = false` behavior until a JoCode changelog feed exists.
2. **Follow-up (owner decision):** Decide whether to align `packages/core/src/plugin/provider/openrouter.ts:18` (and evaluate partner gateway requirements for `attribution.ts:6,25–55`).
3. **Follow-up (trivial):** Remove unused `mkdtemp`, `rm`, `tmpdir` imports in `packages/desktop/script/utils.ts:1–2` when next editing that file.
4. **Before Windows CLI GitHub Release:** Run a fresh `build:windows` / `package:windows` / `validate:windows` build on `main` (via `windows-release.yml` or authorized build) so `release-metadata.json` provenance matches the release commit, and re-verify `windows-installer-portable.test.ts` ConPTY Ctrl-C behavior against the fresh binary.
5. **Before any Desktop release:** Resolve `utils.ts:43,112` (`windows-x64` / `jocode.exe`) alongside Batch 2D-4 full Desktop rebrand.

---

## 8. Final Git State and Zero-Mutation Confirmation

Verified post-audit (only `JOCODE_PHASE2D_INDEPENDENT_AUDIT_REPORT.md` added as untracked):
- **Branch:** `chore/remove-opencode-footprints`
- **HEAD:** `656fd4c8a31c00b91a3121aa2cbdc7ff7eb08c2e` (`0` behind / `32` ahead of `origin/main`)
- **Modified tracked files:** `377` (`377 files changed, 1803 insertions(+), 1814 deletions(-)`)
- **Staged files:** `0`
- **Untracked files:** `13` (`9` prior reports + `2` Phase 2D tests + `JOCODE_PHASE2D_IMPLEMENTATION_REPORT.md` + `JOCODE_PHASE2D_INDEPENDENT_AUDIT_REPORT.md`)
- **Working-tree diff SHA-256:** `41606065ac7503a7e66aacbaaf528635061f26acab8cc29d041b1b3039581843`

**Confirmed:** Zero source, test, configuration, workflow, or existing report edits occurred, and zero Git mutations (staging, commits, pushes, merges, rebases, resets, cleans, branch switches, tags, releases, or publishing) were performed.
