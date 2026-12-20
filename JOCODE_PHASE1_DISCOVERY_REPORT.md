# JoCode Phase 1 — Repository-Wide OpenCode Discovery Report

**Repository:** `Claven07/JoCode`  
**Audit Branch:** `chore/remove-opencode-footprints`  
**Phase Status:** Phase 1 Discovery Complete (**Strictly Read-Only** — zero source files modified; only `JOCODE_PHASE1_FOOTPRINT_INVENTORY.md` and `JOCODE_PHASE1_DISCOVERY_REPORT.md` created).  

---

## 1. Executive Summary

JoCode (`v2.4.4`, `Claven07/JoCode`) has already completed substantial foundational rebranding on branch `chore/remove-opencode-footprints` across `32` commits ahead of `origin/main` — updating core CLI command surfaces (`jocode`, `Root` command tree), `packages/cli/src/services/updater.ts` safety guardrails against upstream updates, `packages/cli/script/windows-dist.ts`, TUI wordmark/themes (`packages/tui/src/logo.ts`), web HTML shell (`packages/app/index.html`, `site.webmanifest`, `desktop-native.ts`, `desktop-menu.ts`), root `README.md`, and [opencode.md](file:///d:/Programming%20Languages/Project/JoCode/JoCode/packages/core/src/plugin/skill/opencode.md).

However, our repository-wide audit uncovered **88** consolidated findings across **93,867** total matching lines in **7,781** tracked files (`14,314` non-import matches in active JoCode code/i18n/meta/docs + `10,420` pure `@opencode/*` import/workspace matches + `69,133` matches isolated to dormant inherited upstream subprojects), alongside ignored/binary files. Of those **88** findings:

- **`51` `ACCIDENTAL_BRANDING` findings** represent active branding leaks directly visible to users, developers, or connected tools — most critically:
  1. **Desktop Electron Shell & Built-in GUI Plugins (`APP-01`..`APP-17`, `I18N-03`..`I18N-10`):** `packages/desktop` and `packages/gui-plugins` (`updater`, `wsl`, `ssh`, `browser`, `terminal`, `details`, `pairing`) remain almost completely OpenCode-branded in window titles, product names (`"OpenCode"`, `"OpenCode Beta"`), auto-update URLs (`https://opencode.ai/update/api/...`), changelogs, installers (`curl ... anomalyco/opencode`), and localized UI strings across `63` languages.
  2. **Browser OAuth Pages, System Prompts, Push Alerts & Bug Skill (`CORE-01`..`CORE-07`, `SRV-01`):** Local OAuth callback pages (`packages/core/src/oauth/page.ts`) show `"OpenCode is now connected"` + the inline `"OpenCode"` SVG logo; core LLM system prompts (`system.txt`, `gpt*.txt`, `trinity.txt`) tell the model `"You are an AI agent running in OpenCode"`; `report.md` instructs agents to file bugs against **`anomalyco/opencode`**; `packages/server` HTTP 401/503 responses print `opencode pair` and `opencode service restart`; `packages/core` notifications fall back to `"OpenCode"`.
  3. **CLI & TUI Secondary Surfaces (`CLI-01`..`CLI-11`, `TUI-01`..`TUI-04`):** `pair.ts:145,147` (`opencode pair --remote`, `opencode service set`), `acp/service.ts:140` (`command: "opencode"`), `version.ts:12-13` (POSIX `"opencode"` fallback), `pack.ts` (omits `jocode` bin), `postinstall.mjs` (`"Failed to install OpenCode"`), root `install` (`OpenCode Installer`), `tui/src/component/dialog-config.tsx:33` (`default: "opencode"`), and `tui/src/util/tool-display.ts:42,48` (`"Web Search via OpenCode"`).
  4. **Internationalization Leaks & Script Transliterations (`I18N-01`, `I18N-02`, `I18N-03`):** ASCII `opencode` remnants in `server.connect.scan.*` across `6` locales (`lo, ms, pl, ru, th, ko`), non-Latin transliterations of `"OpenCode"` in `6` South Asian locales (`bn, dv, hi, ne, pa, ur`), and `4` stale `updater` toast titles (`de, it, nl, no`).
  5. **Repository Governance & All 21 Localized READMEs (`META-01`..`META-06`):** `SECURITY.md` sends security vulnerability disclosures to `anomalyco/opencode` and `security@anoma.ly`; `CONTRIBUTING.md`, `.github/ISSUE_TEMPLATE/*`, `sdks/vscode`, `AGENTS.md:8,10`, and all `21` `README.*.md` files remain OpenCode-branded.

- **`20` `LEGITIMATE_COMPATIBILITY` findings**, **`4` `REQUIRED_ATTRIBUTION` findings**, and **`13` `NON_USER_FACING_INTERNAL` findings** (including dormant inherited upstream subprojects `services/site`, `packages/cli-rs`, `packages/data`, `services/{files,legacy,update}`) **must NOT be blindly overwritten**, preventing silent data loss (`~/.config/opencode`, `opencode.db`), broken plugin/SDK imports (`@opencode/*`), provider API rejections, or MIT/OFL attribution removal.

---

## 2. Repository and Branch State

Verified via read-only Git checks before and after inventory generation:

| Check | Verified Result |
| :--- | :--- |
| Current Branch | `chore/remove-opencode-footprints` |
| Tracking Upstream | `origin/chore/remove-opencode-footprints` (`https://github.com/Claven07/JoCode.git`) |
| Merge-Base (`origin/main`) | `0d2c716e4c821bda7c3d4b8b80d6dfb38cb1f5fa` (`32` commits ahead of `origin/main`) |
| Working Tree (Start) | Clean (`git status --short` empty, `git stash list` empty, `0` modified tracked files) |
| Existing Prior Cleanup Scope | `76` files previously updated across `32` commits (root `README.md`, `package.json` `dev:live` / `dev:vite:live`, `packages/cli` `Root` / `updater.ts` / `windows-dist.ts`, `packages/tui` `logo.ts` / `theme/index.ts` / `dialog-theme-list.tsx`, `packages/app` `index.html` / `site.webmanifest` / `desktop-native.ts` / `desktop-menu.ts` / `en.ts`, `packages/core/src/plugin/skill/opencode.md`, `.github/workflows/windows-release.yml`, etc.) |
| Source Files Modified in Phase 1 | **0 tracked files modified** (strictly read-only; only the two Markdown deliverables exist as untracked files at repo root) |

---

## 3. Search Methodology

1. **Case-Insensitive Tracked Regex Sweep:** Executed `git grep -i -n -E "opencode|open[-_ ]code|anomaly|anoma\.ly|sst\.dev|discord\.gg/opencode|discord\.com/invite/opencode"` across the entire tracked tree, explicitly separating lockfiles (`bun.lock` `375`, `CHANGELOG.md` `1,108`, `flake.lock` `0`, `sdks/vscode/bun.lock` `1`) and binary extensions (`*.png, *.ico, *.icns, *.woff2, *.wasm, *.bin, *.mp3, *.jpg, *.webp`).
2. **Import vs Non-Import Partitioning:** Programmatically split matches into pure internal workspace imports/dependencies (`@opencode/*`, `12,399` hits) vs non-import occurrences (`81,468` hits) via reproducible verification scripts in `scratch/`.
3. **Domain Subsystem Bucketing:** Reconciled all `93,867` tracked hits across `10` non-overlapping buckets (`01_cli`, `02_tui`, `03_i18n`, `04_app_desktop_ui`, `05_core_runtime_api`, `06_cli_rs`, `07a_services_other`, `07b_packages_data`, `08_services_site`, `09_repo_meta_ci_docs`) and validated pathnames (`463` tracked paths matching `opencode|open[-_]code|anomaly`).
4. **Cross-Language & Ignored/Binary Inspection:**
   - Parsed all `63` locale dictionaries across `packages/app/src/runtime/i18n`, `packages/ui/src/i18n`, and every `packages/gui-plugins/src/*/i18n` folder, explicitly checking wrapped multi-line strings and non-Latin transliterations (`ওপেনকোড`, `އޮޕަންކޯޑް`, `ओपनकोड`, `اوپن کوڈ`) missed by ASCII regexes.
   - Inspected `git status --ignored=matching --short` and `.opencode/`, uncovering gitignored developer docs (`.opencode/skills/opencode-dev/SKILL.md`: `48` hits) and local ignored `dist`/`.cache` outputs.
   - Catalogued non-grep-able image/binary assets in `packages/desktop/icons`, `packages/app/public`, `packages/ui/src/assets/favicon`, and `.github/assets`.
5. **Automated Schema Cross-Check:** Verified all `88` inventory entries for unique IDs, complete 7-field coverage, exact classification enums, and strict mathematical consistency across tables.

### Quantitative Breakdown by Repository Bucket

| Bucket | Total Files | Non-Import Files (`Non-Import Hits`) | Pure Import/Dep Files (`Import Hits`) | Total Matched Lines |
| :--- | ---: | ---: | ---: | ---: |
| `01_cli` (`install`, `packages/cli`, `packages/script`) | 189 | 150 (`925`) | 127 (`290`) | 1,215 |
| `02_tui` (`packages/tui`) | 302 | 187 (`781`) | 212 (`308`) | 1,089 |
| `03_i18n` (`app/i18n`, `ui/i18n`, `gui-plugins/*/i18n`, `locale`) | 509 | 509 (`3,066`) | 1 (`4`) | 3,070 |
| `04_app_desktop_ui` (`app`, `desktop`, `gui-plugins` code, `ui`, `session-ui`, `lab`, etc.) | 1,461 | 663 (`2,843`) | 1,073 (`2,661`) | 5,504 |
| `05_core_runtime_api` (`core`, `server`, `util`, `schema`, `protocol`, `sdk`, `client`, `ai`, `plugin`, etc.) | 1,444 | 826 (`4,896`) | 1,089 (`7,149`) | 12,045 |
| `09_repo_meta_ci_docs` (root configs, READMEs, `.github`, `docs`, `nix`, `sdks/vscode`, `patches`) | 173 | 172 (`1,803`) | 4 (`8`) | 1,811 |
| **Active JoCode Workspace Subtotal** | **4,078** | **2,507 (`14,314`)** | **2,506 (`10,420`)** | **24,734** |
| `06_cli_rs` *(Dormant Upstream Rust CLI)* | 1,260 | 1,254 (`8,639`) | 19 (`26`) | 8,665 |
| `07a_services_other` *(Dormant Upstream Workers)* | 23 | 23 (`149`) | 1 (`2`) | 151 |
| `07b_packages_data` *(Dormant Upstream Analytics App)* | 86 | 70 (`1,189`) | 30 (`47`) | 1,236 |
| `08_services_site` *(Dormant Upstream `opencode.ai` Site & Docs)* | 2,334 | 2,332 (`57,177`) | 260 (`1,904`) | 59,081 |
| **Dormant Upstream Subprojects Subtotal** | **3,703** | **3,679 (`67,154`)** | **310 (`1,979`)** | **69,133** |
| **Repository Tracked Total (excl. lockfiles / `CHANGELOG` / binaries)** | **7,781** | **6,186 (`81,468`)** | **2,816 (`12,399`)** | **93,867** |

---

## 4. Findings Grouped by Subsystem

See [JOCODE_PHASE1_FOOTPRINT_INVENTORY.md](file:///d:/Programming%20Languages/Project/JoCode/JoCode/JOCODE_PHASE1_FOOTPRINT_INVENTORY.md) for all **88** itemized entries (`51` `ACCIDENTAL_BRANDING`, `20` `LEGITIMATE_COMPATIBILITY`, `4` `REQUIRED_ATTRIBUTION`, `13` `NON_USER_FACING_INTERNAL`). Key highlights per subsystem:

1. **User-Facing CLI (`14` findings — `6` `ACCIDENTAL_BRANDING`):**
   - Primary CLI (`commands.ts:82`, `updater.ts`, `windows-dist.ts`, `uninstall.ts`) is largely JoCode-branded, **but** runtime errors still print `opencode pair --remote` & `opencode service set` (`CLI-01` `pair.ts:145,147`), ACP auth invokes `"opencode"` (`CLI-02` `acp/service.ts:140`), non-Windows source fallback returns `"opencode"` (`CLI-04` `version.ts:12-13`), `postinstall.mjs` fails with `"Failed to install OpenCode"` (`CLI-09`), `pack.ts` / `build-node.ts` / `Dockerfile` lack `jocode` bin outputs and embed `"Scalar/Swagger UI assets are not bundled in OpenCode"` (`CLI-10`), and root `install` installs upstream OpenCode from `opencode.ai` (`CLI-11`).
2. **TUI (`10` findings — `4` `ACCIDENTAL_BRANDING`):**
   - Theme defaults in `dialog-config.tsx:33` (`TUI-01`) and `mini/theme.ts:289` (`TUI-02`) stay `"opencode"`; `tool-display.ts:42,48` renders `"OpenCode"` / `"Web Search via OpenCode"` in tool cards (`TUI-03`); `error-component.tsx:227` populates `opencode-version` on issue links (`TUI-04`).
   - `dialog-go-upsell.tsx` & `usage.tsx` (`TUI-09`) expose external `OpenCode Go` / `OpenCode Console` flows (`LEGITIMATE_COMPATIBILITY`, with high visual ambiguity).
3. **Internationalization (`15` findings — `11` `ACCIDENTAL_BRANDING`):**
   - Most `app/runtime/i18n/en.ts` branding is clean, except `provider.connect.remote.description` (`I18N-12` `"Your OpenCode credentials..."`) and external provider copy (`I18N-13`, with `serviceKeyDescription` key drift).
   - **Missed locale cleanup:** ASCII `opencode` leaks in `server.connect.scan.*` across `lo`, `ms`, `pl`, `ru`, `th`, `ko` (`I18N-01`) and non-Latin transliterations across `bn`, `dv`, `hi`, `ne`, `pa`, `ur` (`I18N-02`, mixing `"JoCode"` and `"OpenCode"` in the same sentence).
   - **Built-in GUI plugins (`1,473` hits untouched):** `updater` (`5` EN keys + `62` locales + `4` stale `de/it/nl/no` titles), `browser` (`17` EN-fallback keys), `details` (`3` keys × `63` locales), `pairing` (`4` EN keys), `ssh` (`1` key × `63` locales), `terminal` (`3` keys × `63` locales), and `wsl` (`10` UI keys × `63` locales) (`I18N-03`..`I18N-10`).
4. **Desktop App, Web UI, GUI Plugins & Lab (`19` findings — `13` `ACCIDENTAL_BRANDING`):**
   - `packages/desktop` remains un-rebranded across bundle identity (`identity.ts`, `renderer/index.html`, `appearance.ts`, `early.ts`), packaging/update feeds (`electron-builder.config.ts`, `copy-metainfo.ts`, `opencode-desktop.desktop`, `installer.nsh`, `icon.json`, `desktop/README.md`), Downloads debug zips (`logging.ts:269`), and external `opencode.ai` notification favicon (`notifications.ts:49`) (`APP-01`, `APP-02`, `APP-04`).
   - Functional cross-project bugs: WSL/SSH remote setup scripts fetch `anomalyco/opencode` & `@opencode/cli` (`APP-14`); What's New fetches `opencode.ai/changelog.json` (`APP-13`); Connect Link screen hardcodes `<code>opencode pair</code>` (`APP-06`); Voice Assistant prompts identify as OpenCode (`APP-07`); `plugin-browser` skill/tool descriptions refer agents to `"the OpenCode desktop app"` (`APP-15`); browser proxy uses `"OpenCode Browser Proxy"` HTTP 407 realm (`APP-12`); `packages/plugins/figma` (`APP-16`) and `packages/lab` + `43` `.lab.tsx` stories (`APP-17`) still carry OpenCode titles.
5. **Core Runtime, Server, OAuth, Prompts & Config (`11` findings — `7` `ACCIDENTAL_BRANDING`):**
   - HTTP 401/503 responses in `packages/server` (`SRV-01`), browser OAuth callback pages (`CORE-01`), built-in `report.md` bug-filing skill targeting `anomalyco/opencode` (`CORE-02`), 5 LLM system prompts (`CORE-04`), artifact/websearch/MCP messages (`CORE-05`), push notification fallback `"OpenCode"` (`CORE-06`), and `webfetch` / MCP OAuth DCR client names (`CORE-07`).
6. **Repo Metadata, Docs & CI/CD (`11` findings — `7` `ACCIDENTAL_BRANDING`):**
   - `SECURITY.md` routing to `anomalyco/opencode` & `security@anoma.ly` (`META-02`), `CONTRIBUTING.md` (`META-02`), all `21` localized `README.*.md` files (`META-01`), `.github/ISSUE_TEMPLATE/*` (`META-03`), `sdks/vscode` (`META-04`), `nix/*.nix` & `strobe.json` (`META-05`), stale `AGENTS.md:8,10` commands (`META-06`), and `19` workspace `package.json` `repository` URLs (`META-07`).
7. **Inherited Upstream Subprojects (`4` findings) & Assets/Tests (`4` findings):**
   - `services/site` (`59,081`), `packages/cli-rs` (`8,665`), `packages/data` (`1,236`), and `services/{data,files,legacy,update}` (`151`) are non-shipped upstream areas (`UPSTREAM-01`..`UPSTREAM-04`); legacy `.github/assets/logo-ornate-*.svg` and rasterized `.ico`/`.icns`/`.png` icons (`ASSET-01`..`ASSET-03`) require replacement/visual review.

---

## 5. Legitimate OpenCode References

### A. Backward Compatibility (`LEGITIMATE_COMPATIBILITY` — `20` findings)
Consistent with [skill/opencode.md](file:///d:/Programming%20Languages/Project/JoCode/JoCode/packages/core/src/plugin/skill/opencode.md#L13-L25):
- **Storage, DB, Config & Env Surfaces (`CFG-01`, `CLI-12`, `I18N-15`, `APP-05`):** `~/.config/opencode`, `~/.local/share/opencode` (`opencode.db` / `opencode-local.db`), `~/.local/state/opencode/service.json`, `~/.cache/opencode`, `opencode.json(c)`, `.opencode/`, and `OPENCODE_*` env vars (`OPENCODE_FLAGS`, `OPENCODE_DB`, `OPENCODE_CONFIG_DIR`, `OPENCODE_CLI_NAME`, etc.). User-facing docs/errors citing `opencode.json` (`CLI-07`, `TUI-08`, `I18N-15`) remain accurate until `jocode.json` is introduced.
- **CLI & Protocol Compatibility (`CLI-03`, `CLI-05`, `CLI-06`, `CLI-08`, `TUI-07`, `APP-03`, `CORE-03`):** `opencode` / `opencode2` npm shims, ACP `"opencode-login"` ID, `opencode-worker` binary diagnostics, `OpenTunnel` relay name, IDE SSE MCP `clientInfo`, `opencode://session/` deep-link scheme, `skill://opencode/` & `opencode:///` internal URLs, and `APP-18` `localStorage` keys (`opencode-theme-id`, `opencode-color-scheme`) / `oc_locale` cookie.
- **External Hosted Upstream Services & Provider Contracts (`TUI-09`, `I18N-13`, `APP-08`, `CORE-08`, `META-08`):** `OpenCode Zen`, `OpenCode Go`, and `OpenCode Console` (`CONSOLE_INTEGRATION = "opencode"`, `providerID = "opencode-go"`), plus outbound vendor headers (`HTTP-Referer`, `X-Title`, `X-BILLING-INVOKE-ORIGIN`, OpenAI `originator`, xAI `referrer`) expected by partner API gateways.
  - *Important UX Distinction:* While keeping external `OpenCode Go` / `OpenCode Console` integrations is intentional (`README.md:19`, `JOCode_REDESIGN_BLUEPRINT.md:18`), unqualified UI labels like `"Connect OpenCode"` / `"OpenCode"` (`I18N-13`, `APP-08`) still look like the client app's own name and warrant product clarification (e.g., `"OpenCode Cloud"` or disabling Console upsells).

### B. Required Attribution (`REQUIRED_ATTRIBUTION` — `4` findings)
- Root `LICENSE:3` (`Copyright (c) 2025 opencode`), `README.md:83`, `CHANGELOG.md`, `packages/app/public/assets/OpenMono-OFL.txt`
- `packages/app/src/runtime/i18n/en.ts:1305,1309` derivative trademark disclaimer & MIT attribution
- `packages/app/src/settings/about/{about.tsx:102,172,contributors.ts:16,notices/notices.ts:24}` upstream repo/contributors links & OpenMono/Font/Crate license notices
- `packages/cli/script/windows-dist.ts:165,168,227,839` (`--- JoCode / OpenCode (MIT) ---` notice bundle & verification)

### C. Non-User-Facing Internals & Dormant Upstream Subprojects (`NON_USER_FACING_INTERNAL` — `13` findings)
- `@opencode/*` monorepo package scopes and `12,399` pure workspace import/dependency lines (`CLI-14`, `TUI-10`, `APP-19`, `INT-01`), internal Effect DI tags, CSS tokens (`oc-*`), HMR events (`opencode:gui-plugins-updated`), `program-status.ts` OSC 7501 (`APP = "opencode"`), `devtools-bar.tsx` temp filename, `.opencode/` repo tooling (`META-09`), dormant CI/release automation + `patches/*` + `specs/v2/*` (`META-10`), test assertions (`ASSET-04`), and the four dormant inherited workspaces (`services/site`, `packages/cli-rs`, `packages/data`, `services/{data,files,legacy,update}`).

---

## 6. Potentially Missed Areas and Limitations

1. **Binary Raster & Compiled Icon Graphics:** Automated `git grep` skips `.png`, `.ico`, `.icns`, `.woff2`, `.wasm`, `.mp3`, `.jpg`, and `.webp`. Visual inspection is still required for `packages/desktop/icons/{prod,beta,dev}/` (`ASSET-02`) and `packages/app/public/` + `packages/ui/src/assets/favicon/` (`ASSET-03`, notably `social-share.png`, `social-share-zen.png`, and PNG/ICO favicons).
2. **Non-Latin Script Transliterations Outside Tested Keys:** Our audit explicitly caught `6` South Asian transliterations (`ওপেনকোড`, `އޮޕަންކޯޑް`, `ओपनकोड`, `اوپن کوڈ`) in `server.connect.scan.*`, and scanned `gui-plugins` against ASCII patterns. Other localized keys across `62` non-English dictionaries or localized `services/site` docs could hold unflagged non-ASCII phonetic spellings outside `server.connect.scan.*`.
3. **Ignored & Unpackaged Build Artifacts:** Ignored local directories (`packages/app/dist`, `packages/cli/dist`, `packages/cli/.cache`, `.turbo`) still hold pre-existing build outputs; additionally, `.opencode/skills/opencode-dev/SKILL.md` (`48` hits) was invisible to `git grep` because it is gitignored and required explicit filesystem enumeration.
4. **Runtime & OS Footprint Outside the Git Tree:** Installed binaries, desktop shortcuts, registry entries (`AppUserModelId`), Start Menu folders, Windows `%LOCALAPPDATA%` / `%APPDATA%`, macOS Keychain items, `PATH` shims, and `~/.local/share/opencode` artifacts created by prior runs live outside the repository.
5. **Deep Inspection Scope of Lockfiles, Changelogs & `node_modules`:** `bun.lock` (`375`), `CHANGELOG.md` (`1,108`), `sdks/vscode/bun.lock` (`1`), and third-party dependencies in `node_modules/` (such as upstream `@brendonovich/vite-plugin-opencode`, `ghostty-web`, `@opencode/pty`) were excluded from line-by-line diffing per scope rules; `bun.lock` reflects `@opencode/*` workspace names cleanly unless package names change.

---

## 7. Recommended Phase 2 Remediation Sequence

Execute changes in four incremental, independently testable PR batches after owner sign-off (never touch `REQUIRED_ATTRIBUTION`, `CFG-01`, or `INT-01` without an explicit migration RFC):

1. **Tier P0 — High-Impact Safety, Trust & Core User Surfaces (Quick, Low-Risk Wins):**
   - **Governance & Repo Front Door (`META-01`, `META-02`, `META-03`, `META-06`):** Rebrand `SECURITY.md` (`Claven07/JoCode` advisories instead of `security@anoma.ly`), `CONTRIBUTING.md`, `.github/ISSUE_TEMPLATE/bug-report.yml` (paired with `packages/tui/src/component/error-component.tsx:227`), `.github/ISSUE_TEMPLATE/config.yml`, `AGENTS.md:8,10`, and sync/prune the `21` localized `README.*.md` files + `.github/assets/logo-ornate-*.svg` (`ASSET-01`).
   - **Server, OAuth, Notifications & Prompts (`SRV-01`, `CORE-01`, `CORE-02`, `CORE-04`, `CORE-05`, `CORE-06`):** Fix HTTP 401/503 messages (`server.ts`, `process.ts`), `packages/core/src/oauth/page.ts` HTML/SVG wordmark, `report.md` (`Claven07/JoCode`) & `skill.ts` / `opencode-api.md` / `initialize.txt`, system prompts (`system.txt`, `gpt*.txt`, `trinity.txt` **paired atomically with `build-node.ts:83`**), `artifact.ts` / `websearch.ts` / `opencode.ts` / `mcp/index.ts`, and `host.ts` / `watcher.ts` notification titles.
   - **CLI / TUI / Web Quick Fixes (`CLI-01`, `CLI-04`, `CLI-09`, `TUI-01`, `TUI-02`, `TUI-03`, `APP-06`, `APP-07`, `APP-09`, `APP-11`, `APP-15`):** Fix `pair.ts`, `version.ts:12-13`, `postinstall.mjs`, `dialog-config.tsx:33` & `mini/theme.ts:289` (keeping `"opencode"` theme lookup alias), `tool-display.ts`, `connect/screen.tsx:157`, `voice/spec.ts`, `tips/model.ts`, `browser/capture.ts`, and `plugin-browser` prompts.

2. **Tier P1 — Localization Sweep & GUI Plugins (`I18N-01`..`I18N-12`, `APP-12`, `APP-16`, `APP-17`):**
   - Fix all `12` Latin + South Asian `server.connect.scan.*` leaks (`I18N-01`, `I18N-02`), `4` stale `updater` titles (`I18N-03`), `browser` (`17` EN keys), `pairing` (`4` EN keys), `updater` (`5` keys × `63`), `details` (`3` keys × `63`), `ssh` (`1` key × `63`), `terminal` (`3` keys × `63`), and `wsl` UI (`10` keys × `63`). Keep `wsl` `opencode` executable errors (`I18N-11`) until Tier P2 updates `wsl/remote-cli.ts`.
   - Clarify or decide external `OpenCode Go` / `OpenCode Console` UX wording (`I18N-12`, `I18N-13`, `TUI-09`, `APP-08`) and prune orphaned `serviceKeyDescription` keys.
   - Atomically update HTTP proxy realm (`APP-12`), Figma plugin README/manifest (`APP-16`), and Lab stories + Playwright selectors (`APP-17`).

3. **Tier P2 — Desktop Identity, Packaging, Distribution & Remote Provisioning (`APP-01`..`APP-04`, `APP-13`, `APP-14`, `CLI-02`, `CLI-10`, `CLI-11`, `ASSET-02`, `ASSET-03`):**
   - Rebrand `packages/desktop` (`identity.ts`, `renderer/index.html`, `appearance.ts`, `early.ts`, `electron-builder.config.ts`, `copy-metainfo.ts`, `.desktop`, `installer.nsh`, `icon.json`, `logging.ts:269`, `notifications.ts:49`), regenerate `packages/desktop/icons/` and web `social-share*.png`/favicons (`ASSET-02`, `ASSET-03`), and **disconnect upstream `https://opencode.ai/update/api/...` & `changelog.json`** feeds.
   - Overhaul `pack.ts` (`jocode` bin), `build.ts` (`139`, `295`), `build-node.ts`, `Dockerfile`, `install`, `acp/service.ts:140`, and `wsl/remote-cli.ts` + `ssh/remote-cli.ts` **once JoCode hosts its own release archives/npm/update endpoints**.

4. **Tier P3 — Optional Ecosystem Metadata, Extensions & Dormant Subprojects (`CORE-07`, `META-04`, `META-05`, `META-07`, `UPSTREAM-01`..`04`):**
   - Host JoCode `client.json` / disable CIMD (`CORE-07` `mcp/oauth.ts`), update `webfetch.ts` UA, rebrand or deprecate `sdks/vscode` (`META-04`), update `nix/` & `strobe.json` (`META-05`) and `19` workspace `package.json` `repository` URLs (`META-07`), and decide archive/removal policy for dormant `services/site`, `packages/cli-rs`, `packages/data`, and `services/{data,files,legacy,update}`.

---

## 8. Risk Assessment

| Change Target | Risk Level | Concrete Failure Mode if Mishandled | Required Mitigation |
| :--- | :---: | :--- | :--- |
| `packages/util/src/global.ts:12` (`CFG-01`) | **Critical** | Changing `app = "opencode"` strands existing users' SQLite `opencode.db`, config files (`~/.config/opencode`), auth tokens, and `service.json`. | Keep `"opencode"` storage paths in Phase 2 until a tested one-time migration + read fallback ships. |
| `LICENSE`, `notices.ts`, `windows-dist.ts` (`META-11`, `APP-10`, `CLI-13`) | **Critical** | Deleting/rewriting upstream copyright headers violates MIT / SIL OFL licenses (`notices.ts:20` build checks OpenMono copyright verbatim). | Never alter upstream copyrights or third-party notices. |
| `@opencode/*` packages & Protocol/SDK (`INT-01`) | **Critical** | Renaming internal packages causes massive workspace breakage and breaks external plugins/SDK consumers. | Leave `@opencode/*` workspace & internal SDK namespaces intact. |
| `packages/gui-plugins/src/{wsl,ssh}/remote-cli.ts` (`APP-14`) & `install` (`CLI-11`) | **High** | Changing download URLs before JoCode release binaries are published breaks remote SSH/WSL server onboarding and curl installation. | Sequence strictly after JoCode binary hosting (`CLI-10`, CI releases). |
| `electron-builder.config.ts` & `desktop/identity.ts` (`APP-01`, `APP-02`) | **High** | Mismatched `opencode-cli[.exe]` staged artifact names fail packaging; changing `appId` alters OS install/registry paths and breaks auto-updates if `opencode.ai` URLs remain. | Update desktop packager, CLI staging scripts, and update URLs together; keep `opencode://` fallback protocol if desired. |
| `packages/core/src/plugin/provider/*` (`CORE-08`) | **High** | Altering `originator: "opencode"`, `referrer`, `HTTP-Referer`, or `X-BILLING-INVOKE-ORIGIN` can trigger HTTP 401/403 errors from upstream provider gateways. | Leave provider attribution headers untouched unless verified with each vendor. |
| `packages/core/src/mcp/oauth.ts:37` (`CORE-07`) | **High** | Changing `CLIENT_METADATA_URL` to a URL without a live `client.json` breaks MCP CIMD OAuth authorization flows. | Host live JoCode `client.json` (or fall back to DCR) before changing `CLIENT_METADATA_URL`. |
| `packages/core/.../system.txt` <-> `build-node.ts:83` (`CORE-04`, `CLI-10`) | **Medium** | Rebranding `"You are an AI agent running in OpenCode"` breaks Node bundle verification at `build-node.ts:83`. | Edit `system.txt` and `build-node.ts:83` in the same commit. |
| `error-component.tsx:227` <-> `bug-report.yml:22` (`TUI-04`, `META-03`) | **Medium** | Renaming only one side breaks issue template query pre-filling on crashes. | Edit both files together. |
| `browser/network.ts:350` <-> `plugin-browser/proxy.ts` (`APP-12`) | **Medium** | Mismatched HTTP 407 auth realm breaks embedded Chromium proxy networking between Desktop and server. | Ship `"JoCode Browser Proxy"` on both client and server in one release. |
| `dialog-config.tsx:33` & `mini/theme.ts:289` (`TUI-01`, `TUI-02`) | **Medium** | Switching theme defaults without aliasing `"opencode"` breaks saved user `cli.json` theme selections. | Register `"opencode"` -> default JoCode theme alias in `theme/index.ts`. |
