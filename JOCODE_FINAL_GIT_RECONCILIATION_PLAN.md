# JoCode — Final Git Reconciliation Plan

**Date:** 2026-12-20 (`2026-12-19T21:55Z` UTC)  
**Repository:** `D:\Programming Languages\Project\JoCode\JoCode` (`Claven07/JoCode`)  
**Mode:** Strictly **READ-ONLY** assessment (zero Git mutations, zero source/config/workflow/historical-report edits; only this new untracked report was created)

---

## 1. Verified Baseline

| Field | Value |
| --- | --- |
| Current branch | `chore/remove-opencode-footprints` (tracks `origin/chore/remove-opencode-footprints` at `656fd4c`) |
| `HEAD` | `656fd4c8a31c00b91a3121aa2cbdc7ff7eb08c2e` |
| `origin/main` | `0d2c716e4c821bda7c3d4b8b80d6dfb38cb1f5fa` (`feat: complete JoCode Windows release readiness`, `2026-12-18 21:42:57 +0530`) |
| Local `main` | `0d2c716e4c821bda7c3d4b8b80d6dfb38cb1f5fa` (matches `origin/main`) |
| Merge base (`origin/main`, `HEAD`) | `0d2c716e4c821bda7c3d4b8b80d6dfb38cb1f5fa` (`HEAD` is a **strict fast-forward descendant** of `origin/main`) |
| Ahead / Behind (`origin/main...HEAD`) | `32` ahead / `0` behind |
| Stale `packages/cli/dist/` commit | `1689bc1daebe91e237cdc6249916b86bd3ee492f` (`core redesign continuing`, `2026-12-05 21:49:03 +0530` — parent of `origin/main`) |
| Modified tracked files | `392` (`3482 insertions(+), 2050 deletions(-)`) |
| Staged files | `0` |
| Untracked files (before this report) | `28` (`24` `JOCODE_*.md` reports + `4` source/test files) |
| `git diff --check` | `EXIT=0` |
| `FULL_DIFF_SHA256` | `90aec0a58cfa0a391ed591f4bd73ab4c35c0d9f269782594cfb65ef016113f66` (`797530` bytes) |

`origin/main` has **zero** commits not already in `HEAD`. Remote `origin` is `https://github.com/Claven07/JoCode.git`.

---

## 2. Complete Inventory of the 32 Commits (`origin/main..HEAD`)

All `32` commits were authored by `Omansh Bhatnagar` on `2026-12-18 22:18–22:58 +0530`. `git cherry -v origin/main HEAD` returns `+` for **all `32` commits** (none are patch-equivalent to commits in `origin/main`). **Zero** are upstream OpenCode commits, **zero** are mixed upstream/JoCode commits, and **zero** are obsolete/unrelated. Total commit range diff: `76 files changed, 1482 insertions(+), 1395 deletions(-)`.

| # | Hash | Date (+0530) | Files | Subject | Classification | Dependencies / Notes | In `origin/main`? |
| --- | --- | --- | --- | --- | --- | --- | --- |
| C01 | `4f7a67a` | 2026-12-18 22:18:35 | `packages/cli/script/windows-dist.ts` (`+13/-9`) | `chore(branding): clarify JoCode identity in windows-dist.ts` | JoCode | Base for working-tree Phase 2E.2 + SmartScreen edits (**overlap**) | No (`+`) |
| C02 | `0e38cd7` | 2026-12-18 22:18:40 | `packages/core/src/plugin/skill/opencode.md` (`+63/-40`) | `chore(branding): clarify JoCode identity in opencode.md` | JoCode | Independent | No (`+`) |
| C03 | `170ee15` | 2026-12-18 22:21:12 | `packages/tui/src/theme/index.ts` (`+20/-13`) | `feat(tui): brand built-in themes as JoCode with legacy aliases` | JoCode | Base for C04–C09 and working-tree `dialog-config.tsx`/`mini/theme.ts` | No (`+`) |
| C04 | `dbe36ee` | 2026-12-18 22:21:14 | `packages/tui/src/context/theme.tsx` (`+18/-10`) | `feat(tui): make JoCode the default theme identity` | JoCode | Depends on C03 | No (`+`) |
| C05 | `1a6071a` | 2026-12-18 22:21:16 | `packages/tui/src/component/dialog-theme-list.tsx` (`+9/-1`) | `feat(tui): hide duplicate legacy theme aliases` | JoCode | Depends on C03–C04 | No (`+`) |
| C06 | `b6d5dee` | 2026-12-18 22:21:29 | `packages/tui/test/theme.test.ts` (`+18/-3`) | `test(tui): cover JoCode theme names and legacy aliases` | JoCode | Depends on C03 | No (`+`) |
| C07 | `3d23067` | 2026-12-18 22:21:31 | `packages/tui/test/context/theme.test.tsx` (`+14/-12`) | `test(tui): assert JoCode default and legacy theme compatibility` | JoCode | Depends on C03–C05; refined by C08, C09 | No (`+`) |
| C08 | `20fa769` | 2026-12-18 22:21:46 | `packages/tui/test/context/theme.test.tsx` (`+5/-3`) | `test(tui): fix JoCode theme compatibility assertions` | JoCode (fixup) | Follows C07; refined by C09 | No (`+`) |
| C09 | `dc1747c` | 2026-12-18 22:22:02 | `packages/tui/test/context/theme.test.tsx` (`+2/-2`) | `test(tui): correct JoCode default theme assertions` | JoCode (fixup) | Follows C07–C08 | No (`+`) |
| C10 | `24cf91e` | 2026-12-18 22:22:11 | `packages/cli/script/build.ts` (`+4/-2`) | `build(cli): prefer JoCode target naming with legacy aliases` | JoCode | Base for working-tree `build.ts` (**overlap**). *Note: `build` type not in `AGENTS.md` 6-type list.* | No (`+`) |
| C11 | `9e39981` | 2026-12-18 22:22:38 | `package.json` (`+2/-2`) | `chore(cli): use JoCode command in live development scripts` | JoCode | Independent | No (`+`) |
| C12 | `80a927a` | 2026-12-18 22:25:40 | `packages/app/src/runtime/i18n/en.ts` (`+8/-8`) | `fix(app): use JoCode branding in server pairing guidance` | JoCode | Base for C26–C29 | No (`+`) |
| C13 | `757794e` | 2026-12-18 22:29:09 | `packages/app/src/runtime/i18n/desktop-native.ts` (`+13/-13`) | `fix(desktop): replace stale OpenCode app branding` | JoCode | Base for C14, C16–C21, C30–C31 | No (`+`) |
| C14 | `51205bf` | 2026-12-18 22:29:15 | `packages/app/src/runtime/i18n/desktop-native.test.ts` (`+2/-1`) | `test(desktop): assert JoCode native app identity` | JoCode | Depends on C13 | No (`+`) |
| C15 | `79cba67` | 2026-12-18 22:29:56 | `packages/app/src/shell/commands/desktop-menu.ts` (`+4/-4`) | `fix(desktop): route help and feedback to JoCode` | JoCode | Base for C32 | No (`+`) |
| C16 | `a12da11` | 2026-12-18 22:30:10 | `packages/app/src/runtime/i18n/hr.ts` (`+8/-8`) | `fix(i18n): use JoCode identity in native desktop strings` | JoCode | Depends on C13; extended by C22 | No (`+`) |
| C17 | `e4201c4` | 2026-12-18 22:30:14 | `packages/app/src/runtime/i18n/hu.ts` (`+8/-8`) | `fix(i18n): use JoCode identity in native desktop strings` | JoCode | Depends on C13; extended by C23 | No (`+`) |
| C18 | `9a8b557` | 2026-12-18 22:30:18 | `packages/app/src/runtime/i18n/is.ts` (`+9/-9`) | `fix(i18n): use JoCode identity in native desktop strings` | JoCode | Depends on C13; extended by C24 | No (`+`) |
| C19 | `cbbdbe8` | 2026-12-18 22:30:21 | `packages/app/src/runtime/i18n/lt.ts` (`+8/-8`) | `fix(i18n): use JoCode identity in native desktop strings` | JoCode | Depends on C13; extended by C25 | No (`+`) |
| C20 | `0193fd9` | 2026-12-18 22:30:43 | `packages/app/src/runtime/i18n/desktop-native.ts` (`+2/-2`) | `fix(desktop): label JoCode documentation and support links` | JoCode | Follows C13 | No (`+`) |
| C21 | `a365abc` | 2026-12-18 22:30:49 | `packages/app/src/runtime/i18n/desktop-native.test.ts` (`+2/-0`) | `test(desktop): verify JoCode help menu labels` | JoCode | Depends on C20 | No (`+`) |
| C22 | `6a9177f` | 2026-12-18 22:31:04 | `packages/app/src/runtime/i18n/hr.ts` (`+2/-2`) | `fix(i18n): align desktop help labels with JoCode` | JoCode | Follows C16 | No (`+`) |
| C23 | `097c778` | 2026-12-18 22:31:08 | `packages/app/src/runtime/i18n/hu.ts` (`+2/-2`) | `fix(i18n): align desktop help labels with JoCode` | JoCode | Follows C17 | No (`+`) |
| C24 | `530dd3c` | 2026-12-18 22:31:12 | `packages/app/src/runtime/i18n/is.ts` (`+2/-2`) | `fix(i18n): align desktop help labels with JoCode` | JoCode | Follows C18 | No (`+`) |
| C25 | `945de45` | 2026-12-18 22:31:16 | `packages/app/src/runtime/i18n/lt.ts` (`+2/-2`) | `fix(i18n): align desktop help labels with JoCode` | JoCode | Follows C19 | No (`+`) |
| C26 | `cb8ea0f` | 2026-12-18 22:36:04 | `58` `packages/app/src/runtime/i18n/*.ts` (`+503/-503`) | `fix(i18n): remove stale OpenCode identity from localized app copy` | JoCode | Base for C27–C29 + `13` overlapping working-tree files | No (`+`) |
| C27 | `737c679` | 2026-12-18 22:41:49 | `60` `packages/app/src/runtime/i18n/*.ts` (`+321/-321`) | `fix(i18n): correct multiline JoCode pairing copy` | JoCode | Follows C16–C19, C26 (**overlap**) | No (`+`) |
| C28 | `9d81685` | 2026-12-18 22:50:16 | `62` `packages/app/src/runtime/i18n/*.ts` (`+62/-62`) | `fix(i18n): update localized incompatible-server identity` | JoCode | Follows C26–C27 (**overlap**) | No (`+`) |
| C29 | `b976ce4` | 2026-12-18 22:57:04 | `58` `packages/app/src/runtime/i18n/*.ts` (`+348/-348`) | `fix(i18n): align localized desktop permission copy with JoCode` | JoCode | Follows C26–C28 (**overlap**) | No (`+`) |
| C30 | `90448ea` | 2026-12-18 22:57:59 | `packages/app/src/runtime/i18n/desktop-native.ts` (`+1/-1`) | `fix(desktop): correct JoCode menu accessibility label` | JoCode | Follows C20 | No (`+`) |
| C31 | `bdc832c` | 2026-12-18 22:58:11 | `packages/app/src/runtime/i18n/desktop-native.test.ts` (`+1/-0`) | `test(desktop): assert JoCode menu accessibility label` | JoCode (**introduces test mismatch**) | Asserts `"JoCode menu"` on `hr`/`hu`/`is`/`lt`, causing pre-existing `4/22` failure in `desktop-native.test.ts` (those `4` locales remain localized) | No (`+`) |
| C32 | `656fd4c` | 2026-12-18 22:58:34 | `packages/app/src/shell/commands/desktop-menu.test.ts` (`+12/-0`) | `test(desktop): verify help links target JoCode` | JoCode | Depends on C15 | No (`+`) |

### Duplicate / Fixup / Conflicting Findings
- **Zero duplicates or upstream conflicts.**
- **Incremental fixup chains** (normal iterative commits, all safe to keep):
  - `C07` → `C08` → `C09` (`packages/tui/test/context/theme.test.tsx`).
  - `C13` → `C20` → `C30` (`desktop-native.ts`); `C14` → `C21` → `C31` (`desktop-native.test.ts`).
  - `C16`–`C19` → `C22`–`C25` (`hr`/`hu`/`is`/`lt`); `C26` → `C27` → `C28` → `C29` (localized app copy).
- **One commit-type lint note:** `C10` (`24cf91e`) uses `build(cli):` (`AGENTS.md` lists `feat`, `fix`, `docs`, `chore`, `refactor`, `test`).
- **One branch-name note:** `chore/remove-opencode-footprints` has a `/` and four words (`AGENTS.md` asks new branch names to be `<= 3` hyphenated words without slash/type prefixes).
- **One pre-existing test failure traced to commit `C31` (`bdc832c`):** asserts English `"JoCode menu"` against localized `hr`/`hu`/`is`/`lt` `desktop.menu.ariaLabel` strings (`4/22` red in `packages/app/src/runtime/i18n/desktop-native.test.ts`). Zero impact on the Windows CLI.

---

## 3. Working-Tree Inventory (`392` Modified Tracked + `28` Untracked)

### A. Modified Tracked Files (`392` total — mutually exclusive counts)

| Group | Count | Exact Files / Directory Breakdown |
| --- | ---: | --- |
| **JoCode branding and identity** | `57` | `.github/assets/` (`logo-ornate-dark.svg`, `logo-ornate-light.svg`), `18` `package.json` manifests (`ai`, `client`, `codemode`, `core`, `http-recorder`, `plugin`, `plugin-browser`, `plugins/figma`, `process-daemon/npm`, `protocol`, `schema`, `sdk`, `server`, `simulation`, `theme`, `ui`, `util` — plus `packages/cli/package.json` counted under CLI below; `19` total active manifests incl. `process-daemon/Cargo.toml`), `packages/core/` (`generate-api-skill.ts`, `artifact.ts`, `mcp/`, `oauth/`, `plugin/` ×11, `provider-verify.ts`, `push/`, `session/`, `tool/` ×3), `packages/server/` (`handlers/`, `process.ts`, `routes.ts`), `packages/tui/` (`component/` ×2, `mini/`), `packages/app/src/` (`servers/`, `tips/`, `voice/`), `packages/gui-plugins/src/` (`browser/`, `updater/` ×3), `packages/plugin-browser/src/` (`machine.ts`, `skill.ts`, `tools.ts`). *(Note: `17` `package.json` + `Cargo.toml` = `18` manifests in this group; `packages/cli/package.json` is counted in CLI below for `19` total active manifests.)* |
| **CLI and Windows distribution** | `10` | `docs/release/WINDOWS_INSTALLATION_GUIDE.md`, `docs/release/WINDOWS_RELEASE_CI.md`, `docs/release/WINDOWS_STANDALONE_DISTRIBUTION.md`, `packages/cli/package.json`, `packages/cli/script/build-node.ts`, `packages/cli/script/build.ts`, `packages/cli/script/pack.ts`, `packages/cli/script/postinstall.mjs`, `packages/cli/src/commands/handlers/pair.ts`, `packages/cli/src/version.ts` |
| **Updater and release integrity** | `4` | `packages/cli/script/windows-dist.ts`, `packages/cli/src/services/updater-action.ts`, `packages/cli/src/services/updater.ts`, `packages/cli/src/services/windows-update-policy.ts` |
| **Localization** | `267` | `packages/app/src/runtime/` (`13` files: `bn`, `dv`, `hi`, `ko`, `lo`, `ms`, `ne`, `pa`, `pl`, `ru`, `sr`, `th`, `ur`), `packages/gui-plugins/src/browser/` (`1`), `details/` (`63`), `pairing/` (`1`), `terminal/` (`63`), `updater/` (`63`), `wsl/` (`63`) |
| **Workflow governance** | `6` | `.github/ISSUE_TEMPLATE/bug-report.yml`, `.github/ISSUE_TEMPLATE/config.yml`, `.github/workflows/triage-close-issues.yml`, `triage-close-prs.yml`, `triage-compliance-close.yml`, `triage-pr-standards.yml` |
| **Documentation** | `25` | `21` localized `README.*.md` (`ar`, `bn`, `br`, `bs`, `da`, `de`, `es`, `fr`, `gr`, `it`, `ja`, `ko`, `no`, `pl`, `ru`, `th`, `tr`, `uk`, `vi`, `zh`, `zht`), `AGENTS.md`, `CONTRIBUTING.md`, `SECURITY.md`, `packages/plugins/figma/README.md` |
| **Tests** | `20` | `packages/app/e2e/regression/{settings,whats-new}.spec.ts`, `packages/cli/src/services/updater.test.ts`, `packages/cli/test/{updater-install,windows-update-uninstall}.test.ts`, `packages/core/test/` (`fixtures/recordings/session-runner/openai-chat-streams-text.json`, `mcp/{quirks,resilience}.test.ts`, `oauth-page.test.ts`, `plugin/skill.test.ts`, `provider-verify.test.ts`, `push-watcher.test.ts`, `session-system-prompt.test.ts`, `tool-webfetch.test.ts`, `tool-websearch.test.ts`), `packages/desktop/electron-builder.config.test.ts`, `packages/gui-plugins/src/browser/capture.test.ts`, `packages/server/test/process.test.ts`, `packages/tui/test/{config-v2.test.tsx,mini/theme.test.ts}` |
| **Deferred Desktop safety kill-switch** | `3` | `packages/desktop/electron-builder.config.ts`, `packages/desktop/script/build.ts`, `packages/desktop/script/utils.ts` *(disables upstream `@opencode/cli` npm downloads and `publish: null`; safe to commit independently of Windows CLI)* |
| **Reports and audit evidence** | `0` | *(all untracked — see below)* |
| **Total** | **`392`** | Exact match (`57 + 10 + 4 + 267 + 6 + 25 + 20 + 3 + 0 = 392`) |

### B. Untracked Files (`28` total before this report)

| Group | Count | Files |
| --- | ---: | --- |
| **Updater and release integrity** | `1` | `packages/cli/script/emit-update-manifest.ts` |
| **Tests** | `3` | `packages/cli/test/emit-update-manifest.test.ts`, `packages/desktop/script/utils.test.ts`, `packages/gui-plugins/src/updater/whats-new.test.ts` |
| **Reports and audit evidence** | `24` | `JOCODE_P0_1_CORRECTIVE_IMPLEMENTATION_REPORT.md`, `JOCODE_P0_GOVERNANCE_IMPLEMENTATION_REPORT.md`, `JOCODE_PHASE1_DISCOVERY_REPORT.md`, `JOCODE_PHASE1_FOOTPRINT_INVENTORY.md`, `JOCODE_PHASE2A_IMPLEMENTATION_REPORT.md`, `JOCODE_PHASE2B_IMPLEMENTATION_REPORT.md`, `JOCODE_PHASE2C_DISCOVERY_REPORT.md`, `JOCODE_PHASE2C_IMPLEMENTATION_REPORT.md`, `JOCODE_PHASE2D_CORRECTIVE_AUDIT_REPORT.md`, `JOCODE_PHASE2D_DISCOVERY_REPORT.md`, `JOCODE_PHASE2D_IMPLEMENTATION_REPORT.md`, `JOCODE_PHASE2D_INDEPENDENT_AUDIT_REPORT.md`, `JOCODE_PHASE2E1_REGRESSION_DISCOVERY_REPORT.md`, `JOCODE_PHASE2E2_BATCH1_1_IMPLEMENTATION_REPORT.md`, `JOCODE_PHASE2E2_BATCH1_1_INDEPENDENT_AUDIT_REPORT.md`, `JOCODE_PHASE2E2_BATCH1_IMPLEMENTATION_REPORT.md`, `JOCODE_PHASE2E2_BATCH1_INDEPENDENT_AUDIT_REPORT.md`, `JOCODE_PHASE2E2_BATCH2_IMPLEMENTATION_REPORT.md`, `JOCODE_PHASE2E2_FINAL_INDEPENDENT_AUDIT_REPORT.md`, `JOCODE_PHASE2E2_RELEASE_INTEGRITY_PLAN.md`, `JOCODE_PHASE2E_WINDOWS_FRESH_BUILD_VALIDATION_REPORT.md`, `JOCODE_REMAINING_DEFERRED_FINDINGS_REVIEW.md`, `JOCODE_TRIAGE_WORKFLOW_SAFETY_REPORT.md`, `JOCODE_FINAL_WINDOWS_CLI_RELEASE_READINESS_REPORT.md` |
| **Total** | **`28`** | *(becomes `29` with this report `JOCODE_FINAL_GIT_RECONCILIATION_PLAN.md`)* |

### C. File Overlap & Dependencies Between Committed (`C01`–`C32`) and Working-Tree Changes

**Exact file overlaps (`15` files):**
- `packages/cli/script/windows-dist.ts` (committed in `C01` `4f7a67a`; modified in Phase 2E.2 Batch 1 + SmartScreen docs).
- `packages/cli/script/build.ts` (committed in `C10` `24cf91e`; modified in Phase 2A/2D).
- `13` `packages/app/src/runtime/i18n/*.ts` files (`bn`, `dv`, `hi`, `ko`, `lo`, `ms`, `ne`, `pa`, `pl`, `ru`, `sr`, `th`, `ur` — committed across `C26`–`C29`; modified in Phase 2B).

**Critical coupling dependencies (must stay together when committing):**
1. `C03`–`C05` (TUI theme defaults/aliases) ← working-tree `dialog-config.tsx`, `mini/theme.ts`, `config-v2.test.tsx`, `mini/theme.test.ts`.
2. `packages/cli/src/services/windows-update-policy.ts` + `packages/cli/script/windows-dist.ts` ← untracked `packages/cli/script/emit-update-manifest.ts` + `packages/cli/test/emit-update-manifest.test.ts`.
3. `packages/desktop/script/{build,utils}.ts` + `electron-builder.config.ts` ← untracked `packages/desktop/script/utils.test.ts` + modified `electron-builder.config.test.ts`.
4. `packages/gui-plugins/src/updater/{renderer,whats-new,whats-new-machine}.tsx/.ts` ← untracked `packages/gui-plugins/src/updater/whats-new.test.ts`.
5. `packages/tui/src/component/error-component.tsx` ↔ `.github/ISSUE_TEMPLATE/bug-report.yml` (`jocode-version` param ID).
6. `packages/core/src/session/runner/prompt/system.txt` ↔ `packages/cli/script/build-node.ts` (`"You are an AI agent running in JoCode"` marker) ↔ `openai-chat-streams-text.json` recording fixture.

---

## 4. Reconciliation Strategy Comparison

| Option | Risks & Conflicts | Preservation Guarantees | Recommended Use |
| --- | --- | --- | --- |
| **1. Preserve `chore/remove-opencode-footprints` & integrate complete history** | Very low (`0` behind `origin/main` → fast-forward, **zero merge conflicts**). Only caveat: branch name contains `/` (doesn't follow `AGENTS.md` naming for *new* branches) and `C10` uses `build(cli):`. | Preserves all `32` exact commit SHAs already pushed to `origin/chore/remove-opencode-footprints`, plus clean grouped commits for the `392` + `4` working-tree files. Excludes `25` audit reports from `main`. | **BEST CHOICE** for single-maintainer `main`-only integration with zero conflict risk. |
| **2. Create separate integration branch from `origin/main`** (e.g., `windows-release-prep`) | Very low (`origin/main` == merge base; zero conflicts). Minor extra branch bookkeeping; if merging `656fd4c` with `--no-ff`, creates a merge commit instead of linear fast-forward. | Identical preservation to Option 1; keeps `chore/remove-opencode-footprints` completely frozen as an immutable backup ref until `main` is verified. | Good fallback **only** if branch-name checks reject `/` on PRs or owner wants a frozen backup branch name. |
| **3. Cherry-pick selected commits** | **High risk / unnecessary work.** Chained dependencies across `C03`–`C09`, `C13`–`C32`, `C26`–`C29`, plus `15` overlapping working-tree files make selective cherry-picks error-prone and likely to produce broken intermediate states or conflicts. | Rewrites SHAs and breaks parity with `origin/chore/remove-opencode-footprints`. | **Not recommended** — zero unwanted/upstream commits exist to exclude. |
| **4. Reconstruct changes in a clean checkout** | **Medium-high risk.** Easy to accidentally drop one of the `4` untracked source/test files or mis-apply hunks; loses all `32` atomic commit records. | Poor granularity unless manually re-split. | **Not recommended** when `origin/main` has `0` diverging commits. |

### Recommended Strategy: **Option 1 — Preserve `chore/remove-opencode-footprints` and Integrate Complete History via Grouped Commits + Fast-Forward to `main`**

*(With one optional safety tweak: tag/branch a frozen local ref before committing, e.g., `git branch backup-pre-commit 656fd4c`, so `656fd4c` stays pinned unconditionally.)*

**Why Option 1 wins:**
- `origin/main` has **`0` commits ahead** of `HEAD`, so integration is a pure fast-forward with **zero merge/rebase conflicts**.
- All `32` existing commits are valid JoCode branding work already pushed to `origin/chore/remove-opencode-footprints` — preserving them keeps SHA continuity and avoids rewriting history.
- Committing the `392` modified tracked files + `4` untracked code/test files in **6–7 logical conventional commits** honors `AGENTS.md` commit hygiene and allows independent rollback of any subsystem (e.g., Desktop kill-switch vs triage workflows vs updater hardening vs localization) without risking missing coupled tests.
- Keeping the **`25` untracked `JOCODE_*.md` audit reports out of Git** (archive externally instead) keeps `Claven07/JoCode`'s repository root clean.

---

## 5. Exact Future Git Operations (NOT EXECUTED)

> [!WARNING]
> **Do not execute any command below without explicit owner authorization.** Listed purely as the proposed future integration plan.

```powershell
# 0. Safety backup ref & external archive of the 25 untracked reports + patch snapshot
git branch backup-pre-reconcile 656fd4c8a31c00b91a3121aa2cbdc7ff7eb08c2e
# (Optionally save `git diff --binary > <backup>\working-tree.patch` and copy JOCODE_*.md outside repo)

# 1. Stage & commit working-tree changes in clean logical groups (excluding JOCODE_*.md reports)
#    Commit A — Governance & disabled triage workflows (6 files)
git add .github/ISSUE_TEMPLATE/bug-report.yml .github/ISSUE_TEMPLATE/config.yml `
        .github/workflows/triage-close-issues.yml .github/workflows/triage-close-prs.yml `
        .github/workflows/triage-compliance-close.yml .github/workflows/triage-pr-standards.yml
git commit -m "chore(ci): disable inherited triage workflows and update issue templates"

#    Commit B — Core, server, TUI, browser, manifest, doc identity & paired tests (99 files: 57 branding + 25 docs + 17 tests)
#    (Note: stage packages/gui-plugins/src/browser/ files excluding browser/i18n/, which goes in Commit C)
git add .github/assets/ AGENTS.md CONTRIBUTING.md SECURITY.md README.*.md `
        packages/ai/package.json packages/client/package.json packages/codemode/package.json `
        packages/core/package.json packages/http-recorder/package.json packages/plugin/package.json `
        packages/plugin-browser/package.json packages/plugins/figma/package.json `
        packages/plugins/figma/README.md packages/process-daemon/Cargo.toml `
        packages/process-daemon/npm/package.json packages/protocol/package.json `
        packages/schema/package.json packages/sdk/package.json packages/server/package.json `
        packages/simulation/package.json packages/theme/package.json packages/ui/package.json `
        packages/util/package.json packages/core/script/ packages/core/src/ packages/server/src/ `
        packages/tui/src/ packages/app/src/servers/ packages/app/src/tips/ packages/app/src/voice/ `
        packages/gui-plugins/src/browser/ packages/gui-plugins/src/updater/ `
        packages/plugin-browser/src/
git restore --staged packages/gui-plugins/src/browser/i18n/ packages/gui-plugins/src/updater/i18n/
git add packages/core/test/ packages/server/test/ packages/tui/test/ `
        packages/gui-plugins/src/browser/capture.test.ts packages/gui-plugins/src/updater/whats-new.test.ts `
        packages/app/e2e/regression/settings.spec.ts packages/app/e2e/regression/whats-new.spec.ts
git commit -m "feat(core): complete JoCode identity cleanup and disable upstream changelog"

#    Commit C — Localization (267 files)
git add packages/app/src/runtime/i18n/ packages/gui-plugins/src/browser/i18n/ `
        packages/gui-plugins/src/details/i18n/ packages/gui-plugins/src/pairing/i18n/ `
        packages/gui-plugins/src/terminal/i18n/ packages/gui-plugins/src/updater/i18n/ `
        packages/gui-plugins/src/wsl/i18n/
git commit -m "fix(i18n): update JoCode branding across localized plugin and app strings"

#    Commit D — Windows CLI distribution, updater hardening, manifest emitter & release docs (19 files)
git add docs/release/WINDOWS_INSTALLATION_GUIDE.md docs/release/WINDOWS_RELEASE_CI.md `
        docs/release/WINDOWS_STANDALONE_DISTRIBUTION.md `
        packages/cli/package.json packages/cli/script/build-node.ts packages/cli/script/build.ts `
        packages/cli/script/pack.ts packages/cli/script/postinstall.mjs packages/cli/script/windows-dist.ts `
        packages/cli/script/emit-update-manifest.ts packages/cli/src/commands/handlers/pair.ts `
        packages/cli/src/version.ts packages/cli/src/services/updater.ts `
        packages/cli/src/services/updater-action.ts packages/cli/src/services/windows-update-policy.ts `
        packages/cli/src/services/updater.test.ts packages/cli/test/updater-install.test.ts `
        packages/cli/test/windows-update-uninstall.test.ts packages/cli/test/emit-update-manifest.test.ts
git commit -m "feat(cli): harden Windows updater, manifest emission, and release docs"

#    Commit E — Deferred Desktop safety kill-switch (5 files)
git add packages/desktop/electron-builder.config.ts packages/desktop/electron-builder.config.test.ts `
        packages/desktop/script/build.ts packages/desktop/script/utils.ts packages/desktop/script/utils.test.ts
git commit -m "fix(desktop): disable upstream npm CLI downloads and publish feeds"

# 2. Verify working tree has only the 25 untracked JOCODE_*.md reports (optional: move them outside repo)
git status --short

# 3. Push branch (or fast-forward merge onto main after owner review)
git checkout main
git merge --ff-only chore/remove-opencode-footprints
git push origin main
```

*(Verify `git status --short` before each commit so zero tracked or code-untracked files remain unstaged; total across Commits A–E is `6 + 99 + 267 + 19 + 5 = 396`, matching `392` modified tracked + `4` untracked source/test files.)*

---

## 6. Preservation & Rollback Plan

- **Before any Git mutation:** create backup ref `backup-pre-reconcile` at `656fd4c8a31c00b91a3121aa2cbdc7ff7eb08c2e`, export `git diff --binary` to an external backup directory, and copy the `25` `JOCODE_*.md` reports plus `4` untracked source/test files externally.
- **Original `packages/cli/dist/`:** gitignored and untouched by Git commits/merges; preserve until the clean committed `main` release build replaces or supersedes it.
- **If an issue occurs mid-commit:** `git reset --mixed backup-pre-reconcile` restores working-tree files without losing edits.
- **If an issue occurs after merging to `main` (pre-push):** `git checkout main; git reset --hard 0d2c716e4c821bda7c3d4b8b80d6dfb38cb1f5fa`.
- **If an issue occurs after pushing `main`:** revert only the affected logical commit(s) with `git revert <commit>` (avoid force-pushing `main`).

---

## 7. Release-Readiness Implications

- **Required for Windows x64 CLI release:** Commits A–D (plus `C01`–`C32` base history). Commit E (Desktop kill-switch) is safe to include so Desktop never pulls upstream `@opencode/cli`.
- **Keep outside the release commit & artifact:** The `25` untracked `JOCODE_*.md` audit reports, stale local `packages/cli/dist/` (`1689bc1`), and `D:\jocode-val-2e2` isolated copy.
- **Blockers in committed/working-tree state:**
  - **Windows x64 CLI:** **Zero** functional, security, packaging, or ConPTY blockers.
  - **Non-CLI repository caveat:** Commit `C31` (`bdc832c`) causes `4/22` pre-existing failures in `packages/app/src/runtime/i18n/desktop-native.test.ts` (`hr`, `hu`, `is`, `lt` `desktop.menu.ariaLabel`), and `C10` (`24cf91e`) uses `build(cli):`. Neither blocks the Windows CLI binary.
- **Required clean-checkout validation after reconciliation (on committed `main`):**
  1. Run `bun run check` / `packages/cli` `bun typecheck` + `bun run typecheck:tsc` + `bun run lint:changed origin/main`.
  2. Run `windows-release.yml` (via `workflow_dispatch` on `main`, or a clean committed local build) so `release-metadata.json` records a verified committed `40`-char `commitSha` matching `origin/main`.
  3. Re-run `emit-update-manifest.test.ts`, `windows-release-ci.test.ts`, `windows-standalone-dist.test.ts`, `windows-update-uninstall.test.ts`, and `windows-installer-portable.test.ts` (ConPTY Ctrl-C `exit 130`) against that fresh committed `main` build.
  4. Verify `JoCode-windows-x64-portable.zip`, `SHA256SUMS`, `JoCode-windows-x64-portable.zip.sha256`, `release-metadata.json`, and (if emitting) external `update-manifest.json` reflect the exact committed `main` SHA.
  5. Delete `D:\jocode-val-2e2` once no longer needed.

---

## 8. Zero-Mutation Confirmation

- **Branch:** `chore/remove-opencode-footprints` (`HEAD`: `656fd4c8a31c00b91a3121aa2cbdc7ff7eb08c2e`)
- **Modified tracked files:** `392` (unchanged)
- **Staged files:** `0`
- **Untracked files:** `28` prior → **`29`** after creating `JOCODE_FINAL_GIT_RECONCILIATION_PLAN.md`
- **`FULL_DIFF_SHA256`:** `90aec0a58cfa0a391ed591f4bd73ab4c35c0d9f269782594cfb65ef016113f66` (`797530` bytes)
- **Git mutations / source edits / historical report edits:** **None.**

Stopped and awaiting explicit owner authorization before executing any Git operation.
