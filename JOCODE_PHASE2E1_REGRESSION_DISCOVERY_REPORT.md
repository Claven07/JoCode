# JoCode — Phase 2E.1 Read-Only Cross-Surface Regression Discovery Report

**Audit Date:** 2026-12-20  
**Repository:** `D:\Programming Languages\Project\JoCode\JoCode` (`Claven07/JoCode`)  
**Branch:** `chore/remove-opencode-footprints`  
**HEAD:** `656fd4c8a31c00b91a3121aa2cbdc7ff7eb08c2e` (`32` ahead / `0` behind `origin/main`)  
**Mode:** Strictly read-only discovery (only this new untracked report was created; zero source, test, config, workflow, generated-artifact, or existing-report edits; zero Git mutations)

---

## 1. Executive Summary

Across all seven completed cleanup stages (Phases 1, 2A, P0, P0.1, 2B, 2C, and 2D + corrective pass), **zero branding-induced functional regressions** were identified in the audited runtime, CLI, TUI, server, GUI-plugin, localization, or Windows CLI safety paths.

- **Verified passes:** `381` focused non-mutating test executions passed (`175/176` core tests on default 5s timeout with the lone timeout passing solo in `7639ms` at `--timeout 20000`, `46/46` TUI, `3/3` server, `94/94` GUI-plugins, `23/23` desktop, `19/19` CLI updater, `21/21` CLI Windows/pairing unit tests). All modified `i18n` dictionaries (`details`, `terminal`, `updater`, `wsl`, `browser`, `pairing`, `app/src/runtime/i18n`) import cleanly with `0` placeholder mismatches.
- **Confirmed pre-existing / non-regression failures:** `4/22` failures in `packages/app/src/runtime/i18n/desktop-native.test.ts` (`hr`, `hu`, `is`, `lt` on `desktop.menu.ariaLabel`, zero diff in those files or the test) and `1` timing-sensitive 40-sample FastCheck timeout in `packages/core/test/mcp/quirks.test.ts` (passes at `--timeout 20000`).
- **Release & governance blockers (pre-existing / deferred, NOT regressions):** `2` **P1** findings prevent shipping a public automated release or activating `dev` → `main` workflows cleanly without owner action: (a) Windows CLI `release-metadata.json` vs `parseJoCodeUpdateManifest` schema mismatch + stale `1689bc1` local artifact, and (b) `2` un-gated `ref: 'dev'` auto-close triage bots (`triage-compliance-close.yml`, `triage-pr-standards.yml`) that would auto-close PRs/issues if pointed at `main`. **P1** also covers the Desktop CLI packaging mismatch (`windows-x64-baseline` / `bin/opencode.exe` vs `windows-x64` / `jocode.exe`) if Desktop is ever targeted.
- **Compatibility preservation:** Every required upstream identifier family (`@opencode/*`, `OPENCODE_*`, `opencode.json` / `opencode.jsonc`, `.opencode/`, `opencode://`, `skill://opencode/...`, `x-opencode-*`, `tools.opencode.*`, `OpenCode Go`, `OpenCode Console`) remains intact with zero accidental removals in any non-metadata source diff.

---

## 2. Verified Repository Baseline

Recorded prior to any inspection:

| Field | Value |
| --- | --- |
| Repository root | `D:\Programming Languages\Project\JoCode\JoCode` |
| Branch | `chore/remove-opencode-footprints` |
| HEAD | `656fd4c8a31c00b91a3121aa2cbdc7ff7eb08c2e` |
| Relationship to `origin/main` | `32` ahead / `0` behind (`main`-only policy; divergence is NOT authorization to merge) |
| Modified tracked files | `378` (`378 files changed, 1816 insertions(+), 1828 deletions(-)`) |
| Staged files | `0` |
| Untracked files (initial) | `14` (`12` prior report `.md` files + `packages/desktop/script/utils.test.ts` + `packages/gui-plugins/src/updater/whats-new.test.ts`) |
| `git status --short` line count | `392` |
| Working-tree diff SHA-256 (initial) | `157732581375c33fbb0a04bbba8063b233975481ae3f2b7a20933f4a4ce12336` |
| `git diff --check` | Exit `0` |

### Modified File Distribution (`378` files)

- `packages/gui-plugins/src`: `259` (`i18n/` across `details`, `terminal`, `updater`, `wsl`, `browser`, `pairing`, plus `browser/capture*` and `updater/*`)
- `README.*.md`: `21` localized root READMEs
- `packages/core/src` / `packages/core/test` / `packages/core/script`: `31`
- `packages/**/package.json` + `packages/process-daemon/Cargo.toml`: `19` active manifests
- `packages/app/src` / `packages/app/e2e`: `18`
- `packages/cli/src` / `packages/cli/script`: `6`
- `packages/tui/src` / `packages/tui/test`: `5`
- `.github`: `4` (`ISSUE_TEMPLATE/bug-report.yml`, `ISSUE_TEMPLATE/config.yml`, `logo-ornate-dark.svg`, `logo-ornate-light.svg`)
- `packages/server/src` / `packages/server/test`: `4`
- `packages/desktop/script` / `electron-builder.config*`: `4`
- `packages/plugin-browser/src`: `3`
- `packages/plugins/figma`: `2`
- Root governance docs: `3` (`AGENTS.md`, `CONTRIBUTING.md`, `SECURITY.md`)

*(Counts sum to `378` including single-file package manifest groups.)*

---

## 3. Findings Grouped by Workstream (E1–E6)

Severity scale: **P0** (active regression/security break), **P1** (release/build/automation blocker before shipping or activating), **P2** (active mismatch, behavioral gap, or red test suite), **P3** (maintainability, hygiene, or unverified external dependency), **Info** (verified preservation / baseline observation).

### E1 — CLI and TUI

| ID | Severity | Summary | Affected Paths & Evidence |
| --- | --- | --- | --- |
| E1-01 | **Info** | CLI identity fallback and compile-time override preserved cleanly | `packages/cli/src/version.ts:12` and `packages/cli/src/commands/commands.ts:82` default `cliName` to `"jocode"` when `OPENCODE_CLI_NAME` is unset; `packages/cli/test/updater-install.test.ts:258-260` verifies compile-time `OPENCODE_CLI_NAME="opencode2-node"` override passes. `packages/cli/script/postinstall.mjs:15` preserves `packageJson.opencodeSourceBinary ?? command`. |
| E1-02 | **Info** | TUI crash-report URL matches GitHub issue template ID | `packages/tui/src/component/error-component.tsx:225-227` targets `Claven07/JoCode/issues/new?template=bug-report.yml` with `jocode-version`, matching `.github/ISSUE_TEMPLATE/bug-report.yml:22` (`id: jocode-version`). No remaining `opencode-version` URL-param callers exist (only `.opencode-version` local skill cache filename in `packages/core/src/skill/discovery.ts:122,172`). |
| E1-03 | **Info** | TUI theme default and legacy `"opencode"`/`"opencode2"` aliases work | `packages/tui/src/component/dialog-config.tsx:33` (`default: "jocode"`), `packages/tui/src/context/theme.tsx:124,147,156,180,314,317,326,330,332-333`, `packages/tui/src/component/dialog-theme-list.tsx:13`, `packages/tui/src/mini/theme.ts:3,199,203,289,301,326-327`. `packages/tui`: `46 pass, 0 fail` across `config-v2.test.tsx` and `mini/theme.test.ts`. |
| E1-04 | **Info** | Pairing & CLI error guidance updated without altering protocols | `packages/cli/src/commands/handlers/pair.ts:145,147` displays `jocode pair --remote` and `jocode service set env HTTPS_PROXY`. `packages/cli/test/pair-remote-consent.test.ts` passed (`5/5` tests including help output and non-interactive refusal). |
| E1-05 | **Info** | Build validation markers match updated system prompts | `packages/cli/script/build-node.ts:83` validates `"You are an AI agent running in JoCode"`, matching `packages/core/src/session/runner/prompt/system.txt:1` and `packages/core/src/plugin/system-prompt/{gpt,gpt-6.2,gpt-astra}.txt:1`. `packages/cli/script/build.ts:139` updates Scalar/Swagger placeholder text to JoCode. |
| E1-06 | **Info** | Residual internal CLI/TUI client identifiers preserved | `packages/tui/src/context/editor.ts:228` (`clientInfo: { name: "opencode", version: "0.0.0" }`) and `packages/tui/src/context/program-status.ts:10` (`const APP = "opencode"`) remain untouched internal identifiers. |

### E2 — GUI and Localization

| ID | Severity | Summary | Affected Paths & Evidence |
| --- | --- | --- | --- |
| E2-01 | **Info** | All 7 audited `i18n` directories import cleanly with `0` placeholder mismatches | Read-only audit script (`scratch/check-i18n-parity.ts`): `details` (63 files, 65 keys), `terminal` (63, 28), `updater` (63, 42), `wsl` (63, 51), `browser` (63, 439), `pairing` (1, 30), `app/src/runtime/i18n` (63 locale files, 1805 keys; 5 non-locale files caused expected module-runner import notices). `placeholderMismatches=0` across all 7 directories. |
| E2-02 | **Info** | Zero accidental `OpenCode` branding leaks in remediated `i18n` dictionaries | Non-compatibility `OpenCode` hits are `0` in `details`, `terminal`, `browser`, and `pairing`; `updater` contains only deferred `migration.description` (`1` en + `62` locales); `wsl` contains only the `7` executable-coupled keys (`7` en + `429` locales); `app/src/runtime/i18n/en.ts` hits (`14` lines) are strictly OpenCode provider/Console/Free product names (`L123,224-225,254,273-274,276,278-279,283,323,341`) and required derivative/MIT attribution (`L1305,1309`). |
| E2-03 | **P2** | Pre-existing `desktop-native.test.ts` failures (`4/22`) | `packages/app/src/runtime/i18n/desktop-native.test.ts:27` asserts `bundle.messages["desktop.menu.ariaLabel"] === "JoCode menu"`, while `hr.ts:46` (`"Izbornik JoCode"`), `hu.ts:46` (`"JoCode menü"`), `is.ts:46` (`"JoCode-valmynd"`), and `lt.ts:46` (`"JoCode meniu"`) hold localized labels. `git diff` confirms **0** changes in `desktop-native.test.ts`, `hr.ts`, `hu.ts`, `is.ts`, or `lt.ts`. |
| E2-04 | **P2** | Six deferred What's New E2E tests remain red against disabled feed | `packages/app/e2e/regression/whats-new.spec.ts` `L66`, `L105`, `L128`, and `L196` (rows `L178`, `L185`, `L190`). Intentionally untouched and unskipped per Phase 2D corrective-pass scope. Verified `3` focused tests pass against the final file state (`task-1768.log`). |
| E2-05 | **P3** | `serveChangelog` helper naming/signature drift + post-reload `SEEN` note | `packages/app/e2e/regression/whats-new.spec.ts:206` still named `serveChangelog` with ignored `_body`, and `startUpgraded` JSDoc (`L227`) still mentions serving the changelog. File-local only; zero runtime impact while `WHATS_NEW_FEED_ENABLED = false`. |
| E2-06 | **P3** | Harmless no-op `checkAppExists("hex")` probe retained in tips | `packages/app/src/tips/model.ts:40-41` calls `void platform.checkAppExists("hex").catch(() => undefined)` and discards the result because `tips: Tip[] = []` (`L57`). Preserves `detectHex` behavior per Phase 2C owner decision 3; minor dead runtime call. |
| E2-07 | **Info** | Updater & What's New disabled-feed kill-switch intact | `WHATS_NEW_FEED_ENABLED = false` (`packages/gui-plugins/src/updater/whats-new-machine.ts:4`), early return (`renderer.tsx:135`), `CHANGELOG_URL = undefined` (`whats-new.tsx:9,61`). `packages/gui-plugins`: `94 pass, 0 fail` across `src/browser/capture.test.ts` and `src/updater`. |
| E2-08 | **P3** | Native-speaker review still recommended for Phase 2B/2C edits | Particularly Catalan/French elisions, Hungarian articles, Turkish/Azerbaijani suffixes, Lao/Thai spacing, and `de`/`it`/`nl`/`no` neutral `toast.latest.title` strings. |

### E3 — Server and Runtime

| ID | Severity | Summary | Affected Paths & Evidence |
| --- | --- | --- | --- |
| E3-01 | **Info** | Server startup, pairing links, cookies, and API readiness verified | `packages/server/src/handlers/server.ts:42` (`jocode pair`), `packages/server/src/process.ts:266` (`jocode service restart`), `packages/server/src/routes.ts:174` (`The JoCode API is not ready yet.`). `packages/server/test/process.test.ts`: `3 pass, 0 fail, 141 expect()`. |
| E3-02 | **Info** | OAuth callback HTML, core push titles, webfetch UA, and verify headers verified | `packages/core/src/oauth/page.ts` (JoCode card + wordmark), `packages/core/src/push/watcher.ts:151,189,230`, `packages/core/src/plugin/host.ts:372`, `packages/core/src/provider-verify.ts:32` (`https://github.com/Claven07/JoCode`, `X-Title: "JoCode"`), `packages/core/src/tool/plugin/webfetch.ts:57-58` (`JoCode-User/1.0; +https://github.com/Claven07/JoCode`). All corresponding core tests passed. |
| E3-03 | **P2** | Active out-of-scope provider attribution headers still identify OpenCode | `packages/core/src/plugin/provider/openrouter.ts:18` sends `HTTP-Referer: "https://opencode.ai/"` and `X-Title: "opencode"`. `packages/core/src/plugin/provider/attribution.ts:6,27-51` sends the same referer/title plus partner headers `X-BILLING-INVOKE-ORIGIN: "OpenCode"` (Nvidia), `X-Cerebras-3rd-Party-Integration: "opencode"` (Cerebras), and `X-Source: "opencode"` (LLMGateway). Partner gateways may rely on those values for routing/billing; do not alter without verification. |
| E3-04 | **P3** | MCP OAuth Client ID Metadata URL & clientInfo still point to upstream | `packages/core/src/mcp/oauth.ts:37` (`CLIENT_METADATA_URL = "https://opencode.ai/oauth/opencode/client.json"`), `L196-198` (`client_name: "opencode"`, `client_uri`, `logo_uri`), `L601` (`clientInfo: { name: "opencode" }`). Deliberately preserved until JoCode hosts its own verified OAuth metadata document. |
| E3-05 | **P3** | `packages/core/test/mcp/quirks.test.ts` FastCheck timeout at default `5000ms` | `MCP config boundary > settles every odd server without touching the others` spawns 40 sampled MCP servers sequentially (`seed: 66931`) and timed out at `5001.68ms` solo (default timeout). Passed cleanly in `7639.26ms` (`41 expect()`, exit `0`) with `--timeout 20000` — timing ceiling, NOT a branding regression from `packages/core/src/mcp/index.ts:1363,1387` message wording. |
| E3-06 | **Info** | Browser plugin and built-in skills preserve tool/protocol contracts | `packages/plugin-browser/src/{machine,skill,tools}.ts` and `packages/core/src/plugin/skill.ts` preserve `tools.browser.*`, `tools.opencode.*`, `skill://opencode/SKILL.md`, and `opencode:///api/...`. `packages/core/test/plugin/skill.test.ts`: `4 pass, 0 fail`. |
| E3-07 | **Info** | Recording fixture updated strictly for prompt text | `packages/core/test/fixtures/recordings/session-runner/openai-chat-streams-text.json:16` updates the recorded system prompt `"running in OpenCode"` → `"running in JoCode"`; `session-system-prompt.test.ts` passed. |

### E4 — Windows CLI Distribution

| ID | Severity | Summary | Affected Paths & Evidence |
| --- | --- | --- | --- |
| E4-01 | **P1** | Release metadata schema mismatch vs `parseJoCodeUpdateManifest` | `packages/cli/dist/release/release-metadata.json` (and `packages/cli/script/windows-dist.ts:421-457`) emits `product: "JoCode"` + ZIP `sha256` + 12 provenance fields, while `packages/cli/src/services/windows-update-policy.ts:7,51-55,267,297-332` expects `product: "jocode"` + `artifacts["windows-x64"]` raw PE `.exe` URL/hash/size. Today `jocode upgrade` safely fails closed because no `JOCODE_UPDATE_MANIFEST_URL` is configured, so this blocks enabling automated updates — not manual ZIP releases. |
| E4-02 | **P1** | Local `packages/cli/dist/` release artifact is stale (`33` commits behind `HEAD`) | `packages/cli/dist/release/release-metadata.json` records `commitSha: "1689bc1daebe91e237cdc6249916b86bd3ee492f"` (`buildContext: "local"`, unsigned). Not rebuilt during this audit per governance. Must run a clean `windows-release.yml` / authorized `build:windows` + `package:windows` + `validate:windows` on `main` before any release, and re-verify `windows-release-ci.test.ts` and `windows-installer-portable.test.ts` ConPTY Ctrl-C (`exit 130` vs `0`). |
| E4-03 | **Info** | Portable install, PATH, uninstall, SHA-256, PE arch, and fail-closed upgrade controls verified | `packages/cli/script/install.ps1:39-105,107-136,198-205` (x64 PE validation, SHA-256 checksum enforcement, user PATH management), `packages/cli/script/uninstall.ps1:12-106` (managed-file manifest, user PATH cleanup), `packages/cli/src/services/updater.ts:134-159,223-246,327-433` (blocks `opencode.ai`, `@opencode/cli`, `Anomaly.OpenCode`, Homebrew/WinGet; fail-closed without feed; stages manual swap on locked live exe). `updater-install.test.ts`, `updater.test.ts`, `windows-standalone-dist.test.ts`, `windows-update-uninstall.test.ts` all passed (`35 pass, 0 fail` across those 4 files + `5/5` pairing consent). |
| E4-04 | **P2** | Unsigned Windows binary / SmartScreen disclosure + x64-only packaging | No Authenticode signing configured yet (owner-approved initial unsigned GitHub Release policy requires disclosing SmartScreen warnings and SHA-256 verification). `windows-dist.ts:19` / `windows-release.yml:102` package `windows-x64` only (no `arm64` or baseline build). |
| E4-05 | **Info** | `windows-release.yml` is compatible with `main`-only policy | `.github/workflows/windows-release.yml:4,22,32,184-201` triggers via `workflow_dispatch` only with `permissions: contents: read`, uploads unsigned `jocode-windows-x64` artifact (`30d`), and does not publish a GitHub Release or depend on `dev`/`beta` branches. |

### E5 — Compatibility and Attribution

| Identifier Pattern | Lines Across `packages/` | Status |
| --- | --- | --- |
| `@opencode/` | `11984` | **Preserved** (zero accidental removals in non-manifest source diffs) |
| `OPENCODE_` | `1406` | **Preserved** (only `OPENCODE_CLI_NAME` fallback string changed; override preserved) |
| `opencode.json` | `423` | **Preserved** |
| `.opencode/` | `83` | **Preserved** |
| `opencode://` | `102` | **Preserved** |
| `skill://opencode` | `9` | **Preserved** |
| `x-opencode-` | `138` | **Preserved** |
| `tools.opencode.` | `23` | **Preserved** |
| `OpenCode Go` | `496` | **Preserved** |
| `OpenCode Console` | `511` | **Preserved** |

Diff scan of all `233` removed lines matching compatibility/URL patterns confirmed **every removal** was either:
1. Repository metadata (`anomalyco/opencode` → `Claven07/JoCode` in `18` active `package.json` files, `Cargo.toml`, `figma/README.md`, `build.ts`, `build-node.ts`, `pack.ts`, `report.md`, `CONTRIBUTING.md`, `SECURITY.md`, `21` localized `README.*.md`).
2. Intentionally disabled upstream endpoints (`opencode.ai/changelog.json`, `opencode.ai/update/api/*`, `anoma.ly/hex`, `opencode.ai/v2/install` in localized READMEs).
3. Accidental product identity (`OpenCode-User/1.0`, `provider-verify.ts` OpenRouter probe, `version.ts` non-win32 default, `skill.ts` comment).

Zero required upstream attribution, MIT copyright notices, or compatibility protocols were removed.

### E6 — Deferred Findings Reconciliation

All unresolved items from Phases 1, 2A, P0, P0.1, 2B, 2C, and 2D are reconciled below without modification:

| Item | Originating Phase | Severity | Current Status |
| --- | --- | --- | --- |
| Un-gated auto-close triage bots (`triage-compliance-close.yml`, `triage-pr-standards.yml`) referencing `ref: 'dev'` with no `github.repository` guard | 2C / 2D | **P1** | **Deferred / High Risk** — do NOT point `ref: 'dev'` at `main` without adding repo guard or disabling. |
| Desktop CLI packaging mismatch (`@opencode/cli-windows-x64-baseline`, `bin/opencode.exe` vs `windows-x64`, `jocode.exe`) | 2D | **P1** (if shipping Desktop) | **Deferred** — `downloadCliToResources` safely throws (`utils.ts:86-91`). |
| Windows CLI `release-metadata.json` vs `parseJoCodeUpdateManifest` schema mismatch + no hosted `JOCODE_UPDATE_MANIFEST_URL` | 2D | **P1** (for auto-upgrade) | **Deferred** — fail-closed manual upgrade active today. |
| Stale `packages/cli/dist/` (`1689bc1`) & `windows-release-ci.test.ts` + ConPTY Ctrl-C `windows-installer-portable.test.ts` revalidation | 2D | **P1** (pre-release) | **Deferred** — requires authorized fresh build on `main`. |
| Six outdated What's New E2E tests (`whats-new.spec.ts:66,105,128,196` ×3) + `serveChangelog` naming drift (`L206`, `L227`) | 2D Corrective | **P2 / P3** | **Deferred** — untouched & unskipped. |
| Active provider attribution headers (`openrouter.ts:18`, `attribution.ts:6,27-51`) | 2D Audit | **P2** | **Deferred** — needs partner header compatibility confirmation + owner decision. |
| Pre-existing `desktop-native.test.ts` failures (`hr`, `hu`, `is`, `lt` on `desktop.menu.ariaLabel`) | 2B | **P2** | **Deferred** — pre-existing test vs translated locale mismatch. |
| Desktop full rebrand, update feed, Authenticode / macOS signing (`electron-builder.config.ts`) + unused imports `mkdtemp`, `rm`, `tmpdir` (`utils.ts:1-2`) | 2D | **P2 / P3** | **Deferred** — Desktop uncommitted (`publish: null`). |
| `SECURITY.md` unverified `security@anoma.ly` contact & unverified docs/community URLs (`report.md:16`, `.github/ISSUE_TEMPLATE/config.yml`, README deferred links) | P0 / P0.1 / 2C | **P2 / P3** | **Deferred** — inline warnings/omissions preserve safety; no invented URLs. |
| MCP OAuth `CLIENT_METADATA_URL`, `client_name`, `client_uri`, `logo_uri`, `clientInfo` (`packages/core/src/mcp/oauth.ts:37,196-198,601`) | 2D | **P3** | **Deferred** — awaiting JoCode-hosted OAuth metadata document. |
| WSL/SSH runtime identity (`wsl/remote-cli.ts:16,46-47` + 7 coupled keys; `ssh/remote-cli.ts:28,79,91-92,97` + `error.service`) & updater `migration.description` (63 locales) | 2B / 2C | **P3** | **Deferred** — awaiting JoCode remote runtime/channel infrastructure. |
| Upstream-gated `dev`/`beta` workflows (`10` release/deploy workflows + remaining `dev`/`beta` CI refs) | 2C / 2D | **P3** | **Deferred** — inert on `Claven07/JoCode`. |
| Native-speaker localization review across Phase 2B/2C locales | 2B / 2C | **P3** | **Deferred** — awaiting human linguistic review. |
| Dormant ecosystems (`sdks/vscode`, Nix, `strobe.json`, `services/site/*`, `tips/model.ts:41` no-op probe) | 2C / 2D | **P3 / Info** | **Deferred** — inactive / uncommitted. |
| `32`-commit divergence from `origin/main` | 1–2D | **Info** | **Not reconciled** — awaits explicit owner merge/PR strategy. |

---

## 4. Test Results and Limitations

### Safe Non-Mutating Tests Executed in Phase 2E.1

| Package & Command | Result | Notes |
| --- | --- | --- |
| `packages/core`: `bun test` (9 modified-area files) | `175 pass, 1 fail` (`12.89s`) | Only failure: `MCP config boundary > settles every odd server` timed out at default `5000ms` (re-run below). |
| `packages/core`: `bun test --timeout 20000 test/mcp/quirks.test.ts -t "settles every odd server"` | **`1 pass, 0 fail`** (`7639ms`) | Confirms 40-sample FastCheck timing ceiling, not a regression. |
| `packages/tui`: `bun test test/config-v2.test.tsx test/mini/theme.test.ts` | **`46 pass, 0 fail`** (`4.06s`) | `3597 expect()` calls. |
| `packages/server`: `bun test test/process.test.ts` | **`3 pass, 0 fail`** (`2.48s`) | `141 expect()` calls. |
| `packages/gui-plugins`: `bun test src/browser/capture.test.ts src/updater` | **`94 pass, 0 fail`** (`0.57s`) | `312 expect()` calls. |
| `packages/desktop`: `bun test electron-builder.config.test.ts script/utils.test.ts` | **`23 pass, 0 fail`** (`4.96s`) | `246 expect()` calls. |
| `packages/cli`: `bun test src/services/updater.test.ts test/updater-install.test.ts` | **`19 pass, 0 fail`** (`1.84s`) | `107 expect()` calls (includes compile-time `OPENCODE_CLI_NAME`). |
| `packages/cli`: `bun test test/windows-standalone-dist.test.ts test/windows-update-uninstall.test.ts test/pair-remote-consent.test.ts` | **`21 pass, 0 fail`** (`34.56s`) | `166 expect()` calls. |
| `packages/app`: `bun test src/runtime/i18n/desktop-native.test.ts` | `18 pass, 4 fail` (`0.36s`) | Pre-existing `hr`, `hu`, `is`, `lt` `desktop.menu.ariaLabel` mismatch (zero diff). |
| Scratch read-only script: `check-i18n-parity.ts` | **PASS** | `0` import errors in locale dicts, `0` placeholder mismatches across all 7 dirs. |

### Untested / Excluded Areas (Limitations)

- `packages/cli/test/windows-release-ci.test.ts` and `windows-installer-portable.test.ts`: intentionally **not run** because they validate/execute the stale `1689bc1` `packages/cli/dist/` artifact (no rebuild permitted).
- `packages/app` Playwright E2E specs (outside the `3` focused `whats-new.spec.ts` tests verified in Phase 2D corrective pass) and full `packages/app` `typecheck:e2e` (already recorded as exit `2` from unrelated pre-existing errors).
- Full package test suites across untouched subsystems (`packages/ai`, `packages/simulation`, etc.) and live external OAuth/provider API calls (`kilo`, `zenmux`, `nvidia`, `cerebras`, `llmgateway`, `openrouter`) were not exercised.

---

## 5. Compatibility Risks

1. **Partner gateway header rejection (Medium if changed prematurely):** Altering `X-BILLING-INVOKE-ORIGIN`, `X-Cerebras-3rd-Party-Integration`, or `X-Source` in `attribution.ts` without vendor verification could break quota routing, partner attribution, or request acceptance.
2. **Remote CLI coupling in WSL/SSH (Medium if rebranded prematurely):** Changing `$HOME/.opencode/bin/opencode` or `@opencode/cli-*` downloads before a JoCode-published Linux/macOS remote runtime exists would break WSL and SSH connections.
3. **Auto-close workflow activation hazard (High if naively migrated to `main`):** Updating `ref: 'dev'` → `ref: 'main'` in `triage-compliance-close.yml` or `triage-pr-standards.yml` without repository guards would immediately enable automated closing of JoCode issues/PRs.
4. **Update feed schema drift (Low today / High if feed enabled):** Enabling `JOCODE_UPDATE_MANIFEST_URL` pointing directly at `release-metadata.json` will fail closed; a dedicated update manifest schema (pointing at the raw signed/hashed PE `.exe` or updating the updater to extract/verify ZIP) must be agreed first.

---

## 6. Recommended Remediation Phases

1. **Phase 2E.2 — Small Test & Hygiene Cleanup (low risk, isolated):**
   - Update the 6 deferred What's New E2E tests and rename `serveChangelog` → `blockChangelog` (removing `_body`/`held` + updating `startUpgraded` JSDoc).
   - Fix pre-existing `desktop-native.test.ts` expectations for `hr`/`hu`/`is`/`lt` `desktop.menu.ariaLabel` (aligning with localized UI strings).
   - Remove unused `mkdtemp`, `rm`, `tmpdir` imports in `packages/desktop/script/utils.ts:1-2`.
   - Consider raising the default timeout on the 40-sample FastCheck test in `packages/core/test/mcp/quirks.test.ts`.
2. **Phase 2F — Release Governance & Workflow Safety:**
   - Guard or disable `triage-compliance-close.yml` and `triage-pr-standards.yml` (and document disposition of the other `dev`/`beta` workflows).
   - Resolve Windows CLI update manifest contract (either emit a separate raw-`.exe` updater manifest or decide to stay manual ZIP-only until signing exists).
   - Execute an authorized fresh `windows-release.yml` / `build:windows` on `main` and re-verify `windows-release-ci.test.ts` + ConPTY Ctrl-C (`windows-installer-portable.test.ts`).
3. **Phase 2G — Owner-Dependent External Identity & Provider Decisions:**
   - OpenRouter & partner gateway attribution headers (`openrouter.ts`, `attribution.ts`).
   - Official security contact, community channel, docs URL, and hosted MCP OAuth `CLIENT_METADATA_URL`.
   - Native-speaker review pass on localized strings.
4. **Future / Uncommitted — Desktop, WSL/SSH, and Other Platforms:**
   - Desktop full rebrand, `windows-x64` / `jocode.exe` packaging fix (`utils.ts:43,104`), Authenticode signing, and Desktop update feed.
   - WSL/SSH remote runtime replacement once Linux/macOS CLI binaries or packages are committed.

---

## 7. Explicit Owner Decisions Required

Before authorizing Phase 2E.2 or any subsequent implementation, please decide:

1. **Six deferred What's New E2E tests + `serveChangelog`:** Rewrite them to assert disabled-feed behavior (and rename helper to `blockChangelog`), or delete/gate them behind a future feed test flag?
2. **`desktop-native.test.ts` (`hr`, `hu`, `is`, `lt`):** Update the test to expect the localized labels (`"Izbornik JoCode"`, `"JoCode menü"`, `"JoCode-valmynd"`, `"JoCode meniu"`), or change those four locales back to `"JoCode menu"`?
3. **Provider headers (`openrouter.ts:18` & `attribution.ts`):** Align `openrouter.ts` to JoCode immediately, keep `attribution.ts` partner headers as-is pending gateway confirmation, or leave both untouched?
4. **Auto-close triage workflows:** Disable/remove `triage-compliance-close.yml` and `triage-pr-standards.yml` on `main`, or add a `github.repository == 'anomalyco/opencode'` guard to match the other upstream workflows?
5. **Windows CLI update manifest vs manual ZIP releases:** Keep `jocode upgrade` manual/ZIP-only for the initial unsigned release, or define a dedicated raw-`.exe` manifest schema emitted alongside `release-metadata.json`?
6. **Fresh Windows CLI build on `main` / branch reconciliation:** When to authorize committing/PRing the 378 modified files and reconciling the `32`-commit divergence from `origin/main` so `windows-release.yml` can produce a fresh artifact with matching provenance?
7. **External identity endpoints:** Provide (or confirm deferral of) a verified JoCode security email, community URL, documentation URL, and OAuth `CLIENT_METADATA_URL`.
8. **Native-speaker review & `tips/model.ts:41` probe:** Confirm whether to remove the discarded `checkAppExists("hex")` call and schedule native-language review for the Phase 2B/2C edits.

---

## 8. Final Verification & Zero-Mutation Confirmation

*(Populated after creating this report and re-checking Git state.)*
- No source, test, configuration, workflow, generated artifact (`packages/cli/dist/`), or prior report file was edited, created, or deleted.
- Zero Git mutations (no staging, unstaging, commits, pushes, merges, rebases, resets, cleans, branch changes, tags, releases, or publishing) were performed.
- Only `JOCODE_PHASE2E1_REGRESSION_DISCOVERY_REPORT.md` was added as an untracked file (total untracked: `15`).
- Stopped and waiting for owner review. Do not start Phase 2E.2 or implementation automatically.
