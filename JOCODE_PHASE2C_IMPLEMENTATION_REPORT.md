# JoCode — Phase 2C: Runtime & Repository Identity Remediation Report

**Date:** 2026-12-19  
**Repository:** `Claven07/JoCode` (`D:\Programming Languages\Project\JoCode\JoCode`)  
**Branch:** `chore/remove-opencode-footprints`  
**HEAD:** `656fd4c8a31c00b91a3121aa2cbdc7ff7eb08c2e` (`32` commits ahead of `origin/main`)  
**Canonical Repository URL:** `https://github.com/Claven07/JoCode`  
**Git Mutations Performed:** None (zero staging, commits, pushes, pulls, merges, rebases, resets, cleans, branch switches, tags, or releases)

---

## 1. Baseline Repository State

Before any Phase 2C edits were performed (Batch 0), the working tree matched the approved post-Phase-2B / post-discovery baseline:

| Check | Pre-Phase-2C Baseline |
| --- | --- |
| Repository root | `D:\Programming Languages\Project\JoCode\JoCode` |
| Branch | `chore/remove-opencode-footprints` |
| HEAD SHA | `656fd4c8a31c00b91a3121aa2cbdc7ff7eb08c2e` |
| Commits ahead of `origin/main` | `32` |
| Modified tracked files | `282` |
| Staged files | `0` |
| Pre-Phase-2C diff SHA | `b311f342026780a9` |
| Untracked files | `7` prior reports (`JOCODE_PHASE1_FOOTPRINT_INVENTORY.md`, `JOCODE_PHASE1_DISCOVERY_REPORT.md`, `JOCODE_PHASE2A_IMPLEMENTATION_REPORT.md`, `JOCODE_P0_GOVERNANCE_IMPLEMENTATION_REPORT.md`, `JOCODE_P0_1_CORRECTIVE_IMPLEMENTATION_REPORT.md`, `JOCODE_PHASE2B_IMPLEMENTATION_REPORT.md`, `JOCODE_PHASE2C_DISCOVERY_REPORT.md`) |

Pre-edit snapshots of the overlapping files (`AGENTS.md`, `CONTRIBUTING.md`, `SECURITY.md`, `packages/app/src/tips/model.ts`, all `21` `README.*.md`), the `282` pre-modified file list, and all `63` `packages/gui-plugins/src/wsl/i18n/*.ts` dictionaries were saved in the conversation scratch directory for verification. None of the `7` prior reports were modified.

---

## 2. Owner-Approved Scope

Implementation strictly followed the eight owner decisions:

1. `main` is the only active development and release branch for now; `dev` and `beta` are deferred.
2. The inherited `security@anoma.ly` address remains explicitly unverified — preserve the P0.1 `SECURITY.md` warning verbatim; do not invent a replacement or claim GitHub Private Vulnerability Reporting is enabled.
3. Remove/neutralize inherited `Browse`/`Hex` promotional tips (`packages/app/src/tips/model.ts`) while preserving `detectHex` functionality.
4. Defer unused Beta-to-Stable updater `migration.description` copy.
5. Defer SSH `error.service` translations until a JoCode remote runtime/feed exists.
6. Rewrite installation sections in all `21` localized `README.*.md` files to match canonical `README.md` source-build instructions.
7. Windows CLI is the immediate priority; Linux/macOS CLI and npm packages are future possibilities; Desktop installers, changelog feed, documentation site, community channels, and domains remain uncommitted.
8. Inspect `sdks/vscode` before deciding whether to rebrand or mark dormant; defer Nix and `strobe.json`.

---

## 3. Batch-by-Batch Implementation Summary

| Batch | Scope | Files Modified | Diff Summary (vs HEAD) | Status |
| --- | --- | ---: | --- | --- |
| Batch 0 | Baseline verification & snapshots | `0` | — | Completed |
| Batch 2C-1 | `18` active `packages/**/package.json`, `packages/process-daemon/Cargo.toml`, `packages/plugins/figma/README.md` (+ read-only `sdks/vscode` inspection) | `20` | `20 files changed, 23 insertions(+), 23 deletions(-)` | Completed |
| Batch 2C-2A | `3` decoupled UI keys across `packages/gui-plugins/src/wsl/i18n/*.ts` (`186` entries) | `63` | `63 files changed, 186 insertions(+), 186 deletions(-)` | Completed |
| Batch 2C-2B | Neutralize `Browse`/`Hex` promotional tips in `packages/app/src/tips/model.ts` | `1` (overlap) | `1 file changed, 4 insertions(+), 34 deletions(-)` | Completed |
| Batch 2C-2C | Rewrite installation sections (`L45..L83`) in all `21` localized `README.*.md` files | `21` (overlap) | `21 files changed, 778 insertions(+), 799 deletions(-)` | Completed |
| Batch 2C-3 | Update branch policy in `AGENTS.md:4` and `CONTRIBUTING.md:84`; verify `SECURITY.md` unchanged; audit and defer all `18` `dev`/`beta` workflows | `2` (overlap) | `2 files changed, 11 insertions(+), 11 deletions(-)` | Completed |
| **Total Phase 2C** | **Authorized tracked files edited** | **`107`** (`83` new + `24` overlap) | Combined repo: `365 files changed, 1735 insertions(+), 1761 deletions(-)` | Completed |

*(Overlap note: `25` pre-modified files sat in candidate areas; `24` were edited in Phase 2C — `21` localized `README.*.md`, `AGENTS.md`, `CONTRIBUTING.md`, `packages/app/src/tips/model.ts` — and `SECURITY.md` was preserved byte-for-byte.)*

---

## 4. Complete Modified-File Inventory

### Batch 2C-1 — Repository Metadata (`20` newly modified files)

1. `packages/ai/package.json`
2. `packages/cli/package.json`
3. `packages/client/package.json`
4. `packages/codemode/package.json`
5. `packages/core/package.json`
6. `packages/http-recorder/package.json`
7. `packages/plugin-browser/package.json`
8. `packages/plugin/package.json`
9. `packages/plugins/figma/package.json`
10. `packages/process-daemon/npm/package.json`
11. `packages/protocol/package.json`
12. `packages/schema/package.json`
13. `packages/sdk/package.json`
14. `packages/server/package.json`
15. `packages/simulation/package.json`
16. `packages/theme/package.json`
17. `packages/ui/package.json`
18. `packages/util/package.json`
19. `packages/process-daemon/Cargo.toml`
20. `packages/plugins/figma/README.md`

### Batch 2C-2A — WSL Decoupled Localization (`63` newly modified files)

All `63` files under `packages/gui-plugins/src/wsl/i18n/`:
`am.ts`, `ar.ts`, `az.ts`, `bg.ts`, `bn.ts`, `br.ts`, `bs.ts`, `ca.ts`, `cs.ts`, `da.ts`, `de.ts`, `dv.ts`, `dz.ts`, `el.ts`, `en.ts`, `es.ts`, `et.ts`, `fa.ts`, `fi.ts`, `fo.ts`, `fr.ts`, `he.ts`, `hi.ts`, `hr.ts`, `hu.ts`, `hy.ts`, `id.ts`, `is.ts`, `it.ts`, `ja.ts`, `ka.ts`, `km.ts`, `ko.ts`, `lo.ts`, `lt.ts`, `lv.ts`, `mk.ts`, `mn.ts`, `ms.ts`, `my.ts`, `ne.ts`, `nl.ts`, `no.ts`, `pa.ts`, `pl.ts`, `ro.ts`, `ru.ts`, `si.ts`, `sk.ts`, `sl.ts`, `sq.ts`, `sr.ts`, `sv.ts`, `tg.ts`, `th.ts`, `tk.ts`, `tr.ts`, `uk.ts`, `ur.ts`, `uz.ts`, `vi.ts`, `zh.ts`, `zht.ts`.

### Batch 2C-2B — Promotional Tips (`1` overlapping file)

- `packages/app/src/tips/model.ts`

### Batch 2C-2C — Localized README Install Sections (`21` overlapping files)

`README.ar.md`, `README.bn.md`, `README.br.md`, `README.bs.md`, `README.da.md`, `README.de.md`, `README.es.md`, `README.fr.md`, `README.gr.md`, `README.it.md`, `README.ja.md`, `README.ko.md`, `README.no.md`, `README.pl.md`, `README.ru.md`, `README.th.md`, `README.tr.md`, `README.uk.md`, `README.vi.md`, `README.zh.md`, `README.zht.md`.

### Batch 2C-3 — Branch Policy Documentation (`2` overlapping files)

- `AGENTS.md` (Phase 2C edited line `4` only)
- `CONTRIBUTING.md` (Phase 2C edited line `84` only)

---

## 5. Repository Metadata Changes

- **18 `packages/**/package.json` manifests:** Updated `repository.url` from `git+https://github.com/anomalyco/opencode.git` to `git+https://github.com/Claven07/JoCode.git`. Package names (`@opencode/*`) and `description` fields were left intact to preserve compatibility.
- **`packages/http-recorder/package.json`:** Additionally updated `homepage` from `https://github.com/anomalyco/opencode/tree/dev/packages/http-recorder` to `https://github.com/Claven07/JoCode/tree/main/packages/http-recorder` and `bugs` from `https://github.com/anomalyco/opencode/issues` to `https://github.com/Claven07/JoCode/issues`.
- **`packages/process-daemon/Cargo.toml:8`:** Updated `repository` from `"https://github.com/anomalyco/opencode"` to `"https://github.com/Claven07/JoCode"`. Crate name `opencode-pty` and `description` were preserved.
- **`packages/plugins/figma/README.md:10,63`:** Updated `opencode plugin add/remove 'git+https://github.com/anomalyco/opencode.git#path:packages/plugins/figma'` to `jocode plugin add/remove 'git+https://github.com/Claven07/JoCode.git#path:packages/plugins/figma'`. Preserved line 44 upstream attribution, `$schema`, and unrelated prose.

---

## 6. VS Code SDK Inspection Evidence and Recommendation

Read-only inspection of `sdks/vscode` (`0` edits made):

- **Git activity:** Only `1` commit (`267bb6a initial redesign setup commit`).
- **Workspace integration:** Excluded from root `package.json` `workspaces` (covers only `packages/*` and `packages/plugins/*`).
- **CI/scripts integration:** Zero references in `.github/workflows/*.yml` or root scripts.
- **Repository references:** Only self-reference (`sdks/vscode/README.md:22–23`) and dormant site data comment (`services/site/src/component/site/product-data.ts:103`).
- **Upstream identity in `sdks/vscode/package.json`:** `name: "opencode"`, `displayName: "opencode"`, `publisher: "sst-dev"`, `repository.url: "https://github.com/sst/opencode"`, commands `opencode.openTerminal` / `opencode.openNewTerminal` / `opencode.addFilepathToTerminal`, and keybindings invoking `opencode`.
- **Release tooling:** `sdks/vscode/script/publish` and `script/release` require `vscode-v*` tags (none exist) and emit `dist/opencode.vsix`.
- **Runtime behavior:** `sdks/vscode/src/extension.ts` launches `TERMINAL_NAME = "opencode"`, passes `OPENCODE_CALLER: "vscode"`, and runs `terminal.sendText("opencode")`.

**Recommendation:** `sdks/vscode` is a dormant inherited upstream extension. It was left untouched in Phase 2C. Owner decision requested on whether to mark it dormant in documentation or archive/rebrand it in a future phase.

---

## 7. WSL Localization Changes

Only the `3` owner-approved, executable-decoupled UI keys in `packages/gui-plugins/src/wsl/i18n/*.ts` were modified (`186` entries total across `63` files):

| Key | Updated Locales | Unchanged Locales (already omit `OpenCode`) |
| --- | ---: | --- |
| `onboarding.wslNotInstalled.description` | `61` | `dv.ts`, `zht.ts` |
| `onboarding.wslUnavailable.description` | `62` | `ja.ts` |
| `onboarding.windowsRestartRequired` | `63` | none |
| **Total** | **`186`** | **`3` entries preserved** |

Notable grammatical adjustments aligned with prior Phase 2B conventions:
- `fr.ts` (`onboarding.wslNotInstalled.description`): `qu'OpenCode` → `que JoCode` (de-elided before consonant `J`).
- `hu.ts`: `a OpenCode` / `A OpenCode` → `a JoCode` / `A JoCode` (Hungarian `a` precedes consonant `J`).
- `tr.ts`: `OpenCode'un` / `OpenCode'u` → `JoCode'un` / `JoCode'u` (matching existing Phase 2B Turkish suffix convention).
- `az.ts`: `OpenCode-u` → `JoCode-u`.
- `dv.ts` (`onboarding.wslNotInstalled.description`), `zht.ts` (`onboarding.wslNotInstalled.description`), and `ja.ts` (`onboarding.wslUnavailable.description`) did not contain `OpenCode` and were left untouched.

All `9` executable-coupled WSL keys, all WSL runtime files (`remote-cli.ts`, `local.ts`, `sidecar.ts`, `main.ts`, `contract.ts`), `$HOME/.opencode/bin/opencode`, and the upstream installer URL were left untouched.

---

## 8. Browse/Hex Tip Changes and `detectHex` Preservation

In `packages/app/src/tips/model.ts`:
- Emptied `const tips: Tip[] = []` (removing the inherited `browse` Chrome Web Store promotional tip and `hex` `anoma.ly/hex/` promotional tip), with an inline comment explaining why they are disabled.
- Removed now-unused `createMediaQuery` import, `touch` binding, and `hexInstalled`/`setHexInstalled` signal so `bun typecheck` and `lint:changed` remain clean.
- **Preserved** the `platform.checkAppExists("hex")` startup probe (`void platform.checkAppExists("hex").catch(() => undefined)` at line 41) so detection behavior in callers is not dropped.
- Residual scan confirmed `0` remaining `anoma.ly` or `chromewebstore` URLs in `packages/app/src/tips/model.ts`.

**`detectHex` preservation verified:**
- `git diff --name-only -- packages/desktop/src/main/files/` returned empty (`0` changes).
- `packages/desktop/src/main/files/hex.ts`, `packages/desktop/src/main/files/apps.ts` (consumer of `detectHex`), and `packages/desktop/src/main/files/hex.test.ts` remain untouched.
- `packages/app/src/tips/queue.test.ts` (generic `selectTip` unit tests) remains untouched and passes (`4/4`).
- `packages/desktop/src/main/files/hex.test.ts` passes (`2/2`).

---

## 9. Localized README Verification Results

All `21` localized `README.*.md` files (`ar`, `bn`, `br`, `bs`, `da`, `de`, `es`, `fr`, `gr`, `it`, `ja`, `ko`, `no`, `pl`, `ru`, `th`, `tr`, `uk`, `vi`, `zh`, `zht`) had their installation sections (`L45..L83`, strictly between the localized `### Installation` heading and the localized `### Agents` heading) rewritten in each file's existing language to mirror canonical `README.md`:

- Web Application: `bun install`, `bun --cwd packages/app dev`, `bun --cwd packages/app build`.
- Windows x64 standalone CLI build & portable ZIP: `$env:NODE_OPTIONS = "--max-old-space-size=4096"`, `bun --cwd packages/cli run build:windows`, `bun --cwd packages/cli run package:windows`.
- Windows user installation (`%LOCALAPPDATA%\Programs\JoCode`, no admin rights or Bun required): `powershell -ExecutionPolicy Bypass -File .\packages\cli\script\install.ps1 -SourceDir .\packages\cli\dist\windows-x64 -AddToPath`.
- Checks: `bun run check`.
- Relative documentation links: `./docs/release/WINDOWS_INSTALLATION_GUIDE.md` and `./docs/release/WINDOWS_STANDALONE_DISTRIBUTION.md` (both confirmed present on disk).

Automated verification across all `21` files (`README_VERIFIED=21/21 FAIL=0`):
- Lines `1..44` and localized `### Agents` through EOF are **byte-identical** to the pre-Phase-2C snapshot (preserving P0/P0.1 badges, overview, footer, and upstream attribution).
- LF line endings preserved (`0` CRLF introduced).
- Zero remaining occurrences in the rewritten installation sections of: `opencode.ai/v2/install`, `@opencode/cli@latest`, `anomalyco/tap/opencode-v2`, `brew install opencode`, `pacman -S opencode`, `paru -S opencode-beta`, `mise use -g opencode`, `nix run github:anomalyco/opencode`, `opencode.ai/download`, `opencode-desktop-`, `brew install --cask opencode-desktop`, or `$HOME/.opencode/bin`.
- No invented JoCode installer URLs, download URLs, npm packages, or community links were added.

---

## 10. Branch Policy Documentation Changes

- **`AGENTS.md:4`** (only line changed in Phase 2C):
  - Before: ``- The default branch is `dev`. Base branches and worktrees on `origin/dev`, target PRs at `dev`, and diff against `origin/dev` unless told otherwise.``
  - After: ``- The default branch is `main` (`main` is the only active development and release branch for now; `dev` and `beta` are deferred). Base branches and worktrees on `origin/main`, target PRs at `main`, and diff against `origin/main` unless told otherwise.``
  - Preserved non-branch `dev` references (`dev` TUI storage channel at line 10; `local and dev builds` at line 193).
- **`CONTRIBUTING.md:84`** (only line changed in Phase 2C):
  - Before: ``Base branches on `dev` and complete the provided pull request template.``
  - After: ``Base branches on `main` (`main` is the only active branch for now; `dev` and `beta` are deferred) and complete the provided pull request template.``
  - Preserved `models.dev` link (line 21) and script commands (`bun dev`, `bun run dev:live`, etc.).
- **`SECURITY.md`:** Verified **byte-identical** (`SECURITY_BYTE_IDENTICAL=true`) to pre-Phase-2C snapshot; P0.1 warning for unverified `security@anoma.ly` and conditional GitHub Security Advisory wording preserved verbatim.

---

## 11. Workflow Changes and Explicitly Deferred Workflow Findings

**Zero workflow files were modified in Phase 2C.** Inspection of all `18` workflows referencing `dev`/`beta` (plus tag-only `release-process-daemon.yml`) showed that rewriting `dev` → `main` is unsafe without separate owner authorization:

| Category | Workflows | Trigger / Guard | Why Deferred |
| --- | --- | --- | --- |
| Upstream-gated release, deploy & triage (`10`) | `backfill-blockmaps.yml`, `bot-nix-hashes.yml`, `deploy-files.yml`, `deploy-site.yml`, `deploy-update.yml`, `deploy.yml`, `nightly-beta.yml`, `release.yml`, `triage-close-linked.yml`, `triage-slop.yml` | Guarded by `github.repository == 'anomalyco/opencode'` | Inert on `Claven07/JoCode`; owned by upstream release/deploy infrastructure. |
| **Un-gated auto-close triage bots (`2`, HIGH RISK)** | `triage-compliance-close.yml` (cron `*/30 * * * *`, `ref: 'dev'`, L44/121–122), `triage-pr-standards.yml` (`pull_request_target`, `ref: 'dev'`, L47/117/151/169/215/237/329) | **No `github.repository` guard** | Switching `dev` → `main` would **immediately activate automated PR/issue closing bots** on `Claven07/JoCode`. Requires explicit owner decision (disable, delete, or guard). |
| Un-gated CI checks (`6`) | `check.yml`, `check-test.yml`, `check-nix.yml`, `check-cli-rs.yml`, `check-process-daemon.yml`, `check-bot-scope.yml` | `push`/`pull_request` on `dev` (and `beta` in `check.yml`, `check-test.yml`) | Switching `dev` → `main` activates CI execution and runner spend (including Blacksmith runners, Nix, Rust CLI) on pushes/PRs to `main`. Requires separate owner approval. |
| Active JoCode manual workflow (`1`) | `windows-release.yml` | `workflow_dispatch` only; `channel` options `latest\|beta\|next\|dev` are release metadata labels, not git branches | Already safe and active; untouched. |
| Tag-only workflow (`1`) | `release-process-daemon.yml` | `tags: process-daemon-v*` (no `dev`/`beta` refs) | Untouched. |

---

## 12. Compatibility Identifiers and Upstream Integrations Preserved

Verified untouched by Phase 2C:
- `@opencode/*` package names and workspace imports across all `18` edited `package.json` files and source code.
- `OPENCODE_*` environment variables and build defines.
- `opencode.json` / `opencode.jsonc` and `.opencode/` config paths.
- `opencode://`, `opencode:///`, `skill://opencode/...`, `x-opencode-*`, `tools.opencode.*`, `x-opencode-locale`.
- `opencode-pty` Cargo crate name (`packages/process-daemon/Cargo.toml`).
- Basic Auth username `opencode` and WSL executable paths/installer (`$HOME/.opencode/bin/opencode`, `$HOME/.opencode`, upstream installer URL).
- OpenCode Go, OpenCode Console, and OpenCode Zen external integrations.
- Upstream MIT License, OFL font license, and attribution notices.
- All `9` executable-coupled WSL locale keys, SSH runtime and `error.service` translations (`0` files modified under `packages/gui-plugins/src/ssh/`), and updater `migration.description` (`0` migration lines changed under `packages/gui-plugins/src/updater/`).
- `detectHex` (`packages/desktop/src/main/files/{apps.ts,hex.ts,hex.test.ts}`).

---

## 13. Validation Commands and Actual Results

| Check / Command | Result | Details |
| --- | --- | --- |
| `JSON.parse` on `18` `packages/**/package.json` | **PASS** | `JSON_VALID=18/18`; `packages/http-recorder/package.json` `homepage` & `bugs` verified |
| `Bun.TOML.parse` on `packages/process-daemon/Cargo.toml` | **PASS** | `TOML_VALID=1/1`, `name=opencode-pty` preserved |
| Relative doc link check | **PASS** | `docs/release/WINDOWS_INSTALLATION_GUIDE.md` & `docs/release/WINDOWS_STANDALONE_DISTRIBUTION.md` both exist |
| WSL dynamic import parity (`63` files vs `pre_wsl_dicts.json`) | **PASS** | `FILES=63 TOTAL_CHANGED=186 KEY_PARITY_ERR=0 PLACEHOLDER_ERR=0 OTHER_WSL_KEYS_CHANGED=0 REMAINING_OPENCODE_IN_3_KEYS=0` |
| `21` localized README verification | **PASS** | `README_VERIFIED=21/21 FAIL=0`; non-install lines byte-identical; LF preserved; zero banned install strings |
| `SECURITY.md` byte-identity check | **PASS** | `SECURITY_BYTE_IDENTICAL=true` |
| `AGENTS.md` / `CONTRIBUTING.md` line diff check | **PASS** | `AGENTS.md: lines=[4]`, `CONTRIBUTING.md: lines=[84]` |
| Scope & exclusion check vs `pre_mod_files.json` | **PASS** | `PRE_MOD=282 CUR_MOD=365 NEWLY_MOD=83 OVERLAP_EDITED=24 P2C_TOTAL_EDITED=107`, `UNEXPECTED_NEWLY_MOD=[]`, `EXCLUDED_IN_NEWLY_MOD=0`, `CUR_MOD_EXCLUDED_CHECK=0` |
| `git diff --check 2>$null` | **PASS** | `DIFF_CHECK_EXIT=0` |
| `bun run lint:changed HEAD` (repo root) | **PASS** | `0 problem(s) in 0 of 273 changed files since 656fd4c8a3` |
| `bun typecheck` in `packages/gui-plugins` | **PASS** | `No type errors in 1,722 files across 1 project [5.83s]` |
| `bun typecheck` in `packages/app` | **PASS** | `No type errors in 2,619 files across 1 project [3.32s]` |
| `bun test src/wsl` in `packages/gui-plugins` | **PASS** | `29 pass, 1 skip, 0 fail` (`147 expect()`, 6 files; skipped: `"inline scripts keep their own variable expansion inside WSL"`) |
| `bun test --conditions=browser --isolate --preload ../ui/test/solid-jsx.ts --preload ./happydom.ts ./src/tips` in `packages/app` | **PASS** | `4 pass, 0 fail` (`14 expect()`, 1 file) |
| `bun test src/main/files/hex.test.ts` in `packages/desktop` | **PASS** | `2 pass, 0 fail` (`6 expect()`, 1 file) |

*(Note: Full repository test suites, `bun run check`, `packages/cli` builds, and `packages/app` E2E tests were **not** re-run during Phase 2C because changes were strictly scoped to metadata manifests, `3` WSL locale keys, `tips/model.ts`, `21` README install sections, and `2` governance doc lines.)*

---

## 14. Known Failures and Their Classification

- **Introduced in Phase 2C:** None (`0` failures across all executed validations, lint, typechecks, and focused tests).
- **Previously known pre-existing failures (not re-run in Phase 2C, unchanged files):** Earlier audits documented pre-existing failures in `packages/app/src/runtime/i18n/desktop-native.test.ts` (`hr`, `hu`, `is`, `lt`), as well as previously documented CLI/TUI baselines. None of those files were touched in Phase 2C.
- **Environment-specific / skipped:** `packages/gui-plugins/src/wsl/runtime.test.ts` skipped `1` test (`"inline scripts keep their own variable expansion inside WSL"`), standard on Windows without executing inside WSL.

---

## 15. Deferred Items and Reasons

1. **WSL runtime coupling:** `wsl/remote-cli.ts`, `wsl/local.ts`, `wsl/sidecar.ts`, `wsl/main.ts`, `wsl/contract.ts`, `$HOME/.opencode/bin/opencode`, `$HOME/.opencode`, upstream installer URL, and the `9` executable-coupled WSL locale keys — deferred until a JoCode WSL binary/installer distribution exists.
2. **SSH runtime & localization:** `packages/gui-plugins/src/ssh/` (remote runtime, `@opencode/cli` bootstrap, and `error.service` translations) — deferred until a JoCode remote runtime/feed exists.
3. **Updater migration copy:** `migration.description` and unused `DialogStableDownload` — deferred per owner decision #4.
4. **Desktop identity, packaging & update endpoints:** `packages/desktop/*`, `electron-builder.config.ts`, `opencode.ai/update/api/`, icons — reserved for Phase 2D.
5. **CLI/Docker/root distribution:** Root `install`, `packages/cli/script/pack.ts`, `build-node.ts`, `Dockerfile`, ACP `service.ts:140`, npm publishing — deferred per owner decision #7.
6. **Nix, `strobe.json`, `.github/release/*`:** Deferred per owner decision #8.
7. **`sdks/vscode`:** Dormant upstream extension; awaiting owner decision (mark dormant vs archive/rebrand).
8. **All `18` `dev`/`beta` GitHub workflows:** Deferred pending explicit owner approval (especially the `2` un-gated triage auto-close bots and `6` un-gated CI workflows).
9. **Localized README non-install links:** Badges (`L12–13`), docs links (`L97/101`), and community footer (`L112–113`) outside `L45..L83` remain untouched pending real JoCode docs site/community endpoints.
10. **Security disclosure contact:** Inherited `security@anoma.ly` remains explicitly flagged as unverified in `SECURITY.md` until an owner-provided JoCode contact is published.
11. **Native-language review:** The `186` updated WSL strings (notably Turkish/Azerbaijani suffixes and non-Latin scripts) and `21` rewritten README installation sections were authored programmatically/semantically and merit native-speaker review where critical.

---

## 16. Final Git-State Verification

| Field | Value |
| --- | --- |
| Branch | `chore/remove-opencode-footprints` |
| HEAD | `656fd4c8a31c00b91a3121aa2cbdc7ff7eb08c2e` |
| Commits ahead of `origin/main` | `32` |
| Modified tracked files | `365` (`282` prior + `83` newly modified; `107` total touched in Phase 2C including `24` overlapping files) |
| Combined diff shortstat | `365 files changed, 1735 insertions(+), 1761 deletions(-)` |
| Staged files | `0` |
| Untracked files | `8` (`7` prior reports + `JOCODE_PHASE2C_IMPLEMENTATION_REPORT.md`) |

No Git mutations were performed.

---

## 17. Remaining Risks and Recommended Next Steps

- **Un-gated triage bots (High governance risk):** `triage-compliance-close.yml` and `triage-pr-standards.yml` lack `github.repository == 'anomalyco/opencode'` guards. Recommend owner decision to delete, disable, or guard both workflows before enabling automated PR/issue triage on `Claven07/JoCode`.
- **CI workflow branch mismatch (Medium):** `check.yml`, `check-test.yml`, `check-nix.yml`, `check-cli-rs.yml`, `check-process-daemon.yml`, and `check-bot-scope.yml` still target `dev` (and `beta`) instead of `main`. Recommend a separately approved CI activation PR once runner budget/availability (e.g., Blacksmith runners) is confirmed.
- **Unverified security contact (High release-governance risk):** Publish a verified JoCode security contact or confirm GitHub Private Vulnerability Reporting before public releases.
- **Independent Phase 2C audit:** Run a read-only audit of the `107` Phase 2C files before approving commit/merge or starting Phase 2D (desktop identity/packaging/distribution).
- **Pre-existing non-overlapping test failures:** Track `desktop-native.test.ts` (`hr`, `hu`, `is`, `lt`) and earlier CLI/TUI failures separately from branding cleanup.
