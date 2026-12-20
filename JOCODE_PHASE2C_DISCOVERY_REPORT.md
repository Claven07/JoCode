# JoCode Phase 2C — Runtime & Repository Identity Discovery Report

**Repository:** `Claven07/JoCode` (`D:\Programming Languages\Project\JoCode\JoCode`)  
**Branch:** `chore/remove-opencode-footprints`  
**HEAD:** `656fd4c8a31c00b91a3121aa2cbdc7ff7eb08c2e` (`32` commits ahead of `origin/main`)  
**Mode:** Strictly **read-only discovery** — no existing files modified, staged, or committed.  
**Only new file created:** `JOCODE_PHASE2C_DISCOVERY_REPORT.md`.

---

## 1. Executive Summary

JoCode has completed Phase 2A (`51` files), P0 Governance (`27` files, refined by P0.1 across `22` files), and Phase 2B (`204` files, independently audited `APPROVE`). The remaining upstream OpenCode footprints discovered in this read-only Phase 2C audit fall into **four structurally coupled areas** where blind string replacement would break runtime functionality, lie to users about which binary is installed, or invent nonexistent endpoints:

1. **WSL runtime (`packages/gui-plugins/src/wsl/`):** Actively downloads and executes upstream OpenCode from `https://raw.githubusercontent.com/anomalyco/opencode/v2/install` into `$HOME/.opencode/bin/opencode` (`remote-cli.ts:16,46–47`). Dynamic import across all `63` WSL locale files shows **`748` string hits** across `12` keys (including non-ASCII literal translations in `am`, `el`, `tk` and omitted names in `dv`, `ja`, `zht`). Only `3` UI keys (`onboarding.wslNotInstalled.description`, `onboarding.wslUnavailable.description`, `onboarding.windowsRestartRequired`) are completely decoupled from the executable path/installer; the other `9` keys describe the `opencode` binary/install that WSL actually runs today.
2. **SSH runtime (`packages/gui-plugins/src/ssh/`):** Actively fetches upstream `@opencode/cli-${target}` tarballs and `@opencode/cli` `beta` metadata from `https://registry.npmjs.org/` (`remote-cli.ts:79,129`), validates upstream's `0.0.0-beta-<n>` version pattern (`remote-cli.ts:124`), falls back to upstream's `anomalyco/opencode/v2/install` script (`remote-cli.ts:91`), and installs into `$HOME/.opencode/desktop-ssh/${version}/opencode` (`bootstrap.ts:60,108`). Its `service*.json` registration discovery (`bootstrap.ts:11`) and `service status|start|restart` protocol (`bootstrap.ts:8,27`) **are already compatible with JoCode CLI**, except there is no published JoCode npm/tarball remote feed yet.
3. **Updater Beta-to-Stable migration (`packages/gui-plugins/src/updater/`):** The deferred `migration.description` (and `migration.title`) across all `63` updater locales is **dead/unreachable inherited upstream copy** in the current Desktop runtime. `updater/platform.ts:50–53` hardcodes `channel = "latest"`, `allowPrerelease = false`, `allowDowngrade = true`, provides no `externalInstall` callback, and `checkForUpdate` (`L273`) always returns `{ mode: "restart", version }`. Repo-wide grep confirms **zero production callers** emit `mode: "external"` or enter `"download-required"`. Meanwhile, `updater/whats-new.tsx:8` (`https://opencode.ai/changelog.json`), `updater/platform.ts:30` (`opencode/.../desktop` User-Agent), and `packages/desktop/electron-builder.config.ts:248,267,291` (`https://opencode.ai/update/api/{dev,beta,latest}/desktop/opencode/`) remain active upstream feeds reserved as high-priority **Phase 2D** safety work.
4. **Repository identity, manifests, endpoints & branch governance:** Local and `origin` tracking refs contain **only `main` and `chore/remove-opencode-footprints`** — there is **no `dev` branch, no `beta` branch, and no Git tags**. Yet `18` of `25` `.github/workflows/*.yml` files, `.github/release/plan-release.sh`, `.github/nix-hashes/publish.sh`, `AGENTS.md:4`, and `CONTRIBUTING.md:84` assume `dev` (and/or `beta`). Meanwhile, **`18` workspace `package.json` manifests** (plus `sdks/vscode/package.json` pointing to `sst/opencode` and `packages/process-daemon/Cargo.toml`) still carry upstream repository URLs, while `packages/cli/src/services/updater.ts:129–161` explicitly enforces that JoCode CLI **never** falls back to `opencode.ai`, `@opencode/cli`, or `Anomaly.OpenCode`.

**Key recommendation:** Do **not** cut over WSL, SSH, `install`, or Desktop packaging endpoints until JoCode publishes Linux/macOS/Windows release artifacts and defines its update/distribution infrastructure (**Phase 2D**). **Phase 2C implementation** should stay strictly limited to verified, zero-breakage repository metadata, documentation/branch-policy alignment (once owner chooses `main` vs `dev`), optional removal/neutralization of dead `updater` migration copy or promotional tips, and decoupled UI-only copy — explicitly excluding upstream package/endpoint cutovers.

---

## 2. Repository Baseline

Verified directly before reading or searching target modules:

| Metric | Expected | Observed |
| --- | --- | --- |
| Repository root | `D:\Programming Languages\Project\JoCode\JoCode` | `D:\Programming Languages\Project\JoCode\JoCode` |
| Branch | `chore/remove-opencode-footprints` | `chore/remove-opencode-footprints` |
| `HEAD` SHA | `656fd4c8a31c00b91a3121aa2cbdc7ff7eb08c2e` | `656fd4c8a31c00b91a3121aa2cbdc7ff7eb08c2e` |
| Commits ahead of `origin/main` | `32` | `32` |
| Modified tracked files | `282` | `282` (`78` prior + `204` Phase 2B) |
| Staged files | `0` | `0` |
| Untracked reports | `6` | `6` (`JOCODE_P0_1_CORRECTIVE_IMPLEMENTATION_REPORT.md`, `JOCODE_P0_GOVERNANCE_IMPLEMENTATION_REPORT.md`, `JOCODE_PHASE1_DISCOVERY_REPORT.md`, `JOCODE_PHASE1_FOOTPRINT_INVENTORY.md`, `JOCODE_PHASE2A_IMPLEMENTATION_REPORT.md`, `JOCODE_PHASE2B_IMPLEMENTATION_REPORT.md`) |
| Pre-Phase-2C combined `git diff` SHA-256 prefix (16 hex) | *(recorded baseline)* | `b311f342026780a9` |
| Local / `origin` branch & tag refs (`git show-ref --heads --tags`, `git branch -a`) | *(checked)* | `main` (`0d2c716e4c821bda7c3d4b8b80d6dfb38cb1f5fa`), `chore/remove-opencode-footprints` (`656fd4c8a31c00b91a3121aa2cbdc7ff7eb08c2e`), `origin/HEAD -> origin/main`, `origin/main`, `origin/chore/remove-opencode-footprints`. **No `dev`, no `beta`, no tags.** |
| Package versions (`package.json`, `packages/{cli,desktop,app}/package.json`) | *(checked)* | All `2.4.4` (`package.json` `name: "opencode"`, `private: true`; `packages/cli` `name: "@opencode/cli"`; `packages/desktop` `name: "@opencode/desktop"`, `private: true`; `packages/app` `name: "@opencode/app"`). |

---

## 3. WSL Findings (`packages/gui-plugins/src/wsl/`)

Inspected: `remote-cli.ts`, `runtime.ts`, `sidecar.ts`, `local.ts`, `servers.ts`, `main.ts`, `contract.ts`, `probes.ts`, `i18n/en.ts`, dynamic imports of all `63` `i18n/*.ts` files, and `6` `*.test.ts` files (`add-machine`, `dialog-machine`, `machine`, `probe-machine`, `runtime`, `servers`).

### Key findings

1. **Actual runtime dependencies (cannot be renamed independently):**
   - `packages/gui-plugins/src/wsl/remote-cli.ts:16`: `discoverScript()` checks **only** `"$HOME/.opencode/bin/opencode"`. It does not check `command -v jocode` or `$HOME/.jocode/bin/jocode`.
   - `packages/gui-plugins/src/wsl/remote-cli.ts:46–47`: `installScript()` executes `curl -fsSL https://raw.githubusercontent.com/anomalyco/opencode/v2/install | bash -s -- ...` and validates `"$HOME/.opencode/bin/opencode" --version`. Even when `input.binary` is supplied locally (dev mode), it still downloads and runs the upstream `anomalyco/opencode/v2/install` script to install the binary into `$HOME/.opencode/bin/opencode`.
   - `packages/gui-plugins/src/wsl/local.ts:11,31,35`: dev-only `buildLocalWslCli` creates temp dir `opencode-wsl-cli-`, invokes `packages/cli/script/build.ts` with `OPENCODE_VERSION` / `OPENCODE_TARGET`, and copies `cli-${target}/bin/opencode`.
   - `packages/gui-plugins/src/wsl/main.ts:32–35` & `packages/desktop/script/dev.ts:84–85`: reads `OPENCODE_DESKTOP_WSL_CLI_BUILD` / `OPENCODE_DESKTOP_WSL_CLI_OUTPUT` (env vars; outputs to `packages/desktop/resources/opencode-cli-wsl`).
   - `packages/gui-plugins/src/wsl/sidecar.ts:42–46,131`: exports `OPENCODE_EXPERIMENTAL_DISABLE_FILEWATCHER=true`, `OPENCODE_CLIENT=desktop`, `OPENCODE_SERVER_PASSWORD=...`, and checks `/api/info` with HTTP Basic username `opencode`.
   - `packages/gui-plugins/src/wsl/servers.ts:129,170`: enforces exact version match `check.version === options.cli.version` (from `ctx.cli.version` in `packages/desktop/src/main/plugin/index.ts:53`, currently `2.4.4` or `OPENCODE_VERSION` / `"local"`). Note: `parseVersion()` (`remote-cli.ts:26–39`) extracts the token after the last `" v"` — **already compatible** with JoCode CLI's `jocode v<version>` format (verified in `.github/workflows/windows-release.yml:132`).
   - **Coupling note (`wsl/remote-cli.ts:1–2`):** Comment explicitly states `wsl/remote-cli.ts` duplicates part of `ssh/remote-cli.ts` because plugins share only contracts; changes must stay synchronized.

2. **Localization audit (`63` files, `748` runtime string hits — reconciled from Phase 1's `753` line-grep count):**
   - **Decoupled UI-only branding keys (3 keys, safe to brand independently in Phase 2C):**
     - `onboarding.wslNotInstalled.description` (`61/63` ASCII hits; `dv.ts` and `zht.ts` omitted the product name)
     - `onboarding.wslUnavailable.description` (`62/63` ASCII hits; `ja.ts` omitted the product name)
     - `onboarding.windowsRestartRequired` (`63/63` hits — `"reopen OpenCode"` refers to the Desktop app, not the WSL binary)
   - **Keys coupled to the installed WSL executable / installer (9 keys — defer until WSL installs JoCode in Phase 2D):**
     - `onboarding.updatingOpencode` (`63`), `onboarding.updateOpencode` (`63`), `onboarding.installOpencode` (`63`), `onboarding.distroStatus.opencodeMissing` (`63`), `error.installOpencode` (`63`), `error.opencodeNotInstalled` (`63`), `error.updateVersion` (`63`), `error.opencodeMissing` (`60` ASCII hits), `error.opencodeCannotRun` (`61` ASCII hits).
   - **Non-ASCII literal translation defects discovered in WSL i18n (previously unflagged):**
     - `am.ts`: `error.opencodeMissing` (`"ክፍት ኮድ በዚህ ዲስትሪ ውስጥ አልተጫነም"`) and `error.opencodeCannotRun` (`"ክፍት ኮድ ተጭኗል ግን ማሄድ አልቻለም"`) — literally translated `"open code"`.
     - `el.ts`: `error.opencodeMissing` (`"ο ανοιχτός κώδικας δεν είναι εγκατεστημένος σε αυτήν τη διανομή"`) and `error.opencodeCannotRun` (`"ο ανοιχτός κώδικας είναι εγκατεστημένος αλλά δεν ήταν δυνατή η εκτέλεση"`) — literally translated `"open source"`.
     - `tk.ts`: `error.opencodeMissing` (`"açyk kod bu distroda gurlanok"`) — literally translated `"open code"`.

3. **Answers to the 6 mandatory WSL questions:**
   1. **Actual runtime dependencies:** `remote-cli.ts:16,46–47`, `local.ts:31,35`, `main.ts:33`, `sidecar.ts:42–46,131`, and internal contract identifiers (`WslOpencodeCheck`, `installOpencode`, `opencodeChecks` in `contract.ts` / `servers.ts`).
   2. **User-facing branding only:** `onboarding.wslNotInstalled.description`, `onboarding.wslUnavailable.description`, `onboarding.windowsRestartRequired`.
   3. **Must remain for compatibility:** `OPENCODE_*` env vars in `sidecar.ts:42–44` and `main.ts:33`, Basic auth username `"opencode"` (`sidecar.ts:131`), IPC/type names (`WslOpencodeCheck`, `installOpencode`), and `$HOME/.opencode/bin/opencode` fallback discovery until migration completes.
   4. **What breaks if the executable path changes alone:** Existing WSL distros with `$HOME/.opencode/bin/opencode` fail `resolveCli()` with `error.opencodeNotInstalled` / `error.opencodeMissing`; new installs fail line 47 verification unless the installer places the binary at the matching path; `local.ts:35` fails `copyFile` unless `packages/cli/script/build.ts` outputs `bin/jocode`.
   5. **Required migration strategy for existing WSL installations:** Dual-discovery fallback (`$HOME/.jocode/bin/jocode` → `command -v jocode` → legacy `$HOME/.opencode/bin/opencode` if compatible), paired with a published JoCode Linux installer endpoint (no `anomalyco/opencode`), updated `installScript()` verification, updated `local.ts:35` artifact lookup, and clear upgrade prompt when a distro only has upstream `opencode` (note: keep `~/.config/opencode` and `opencode.db` storage untouched!).
   6. **Affected tests:** `packages/gui-plugins/src/wsl/{runtime,machine,dialog-machine,probe-machine}.test.ts` (note: `dialog-machine.test.ts:35` and `machine.test.ts:20` hardcode `resolvedPath: "/usr/bin/opencode"` and `label: "onboarding.updateOpencode"`; `runtime.test.ts` only tests `wslArgs` and live WSL variable expansion — there are currently **no unit tests** asserting `discoverScript()` or `installScript()` output!).

---

## 4. SSH Findings (`packages/gui-plugins/src/ssh/`)

Inspected: `remote-cli.ts`, `bootstrap.ts`, `main.ts`, `contract.ts`, `i18n/en.ts`, all `63` `i18n/*.ts` files, and `7` `*.test.ts` files (`add-machine`, `askpass`, `bootstrap`, `command`, `dialog-machine`, `main-machine`, `window-machine`).

### Key findings

1. **Upstream package & installer dependencies:**
   - `packages/gui-plugins/src/ssh/remote-cli.ts:79`: `archiveUrl()` constructs `https://registry.npmjs.org/@opencode/cli-${target}/-/cli-${target}-${version}.tgz`.
   - `packages/gui-plugins/src/ssh/remote-cli.ts:91`: installer fallback runs `curl -fsSL https://raw.githubusercontent.com/anomalyco/opencode/v2/install | bash -s -- ...`.
   - `packages/gui-plugins/src/ssh/remote-cli.ts:124–136`: `latestBeta()` fetches `https://registry.npmjs.org/@opencode%2fcli/beta` and enforces `/^0\.0\.0-beta-\d+(?:\.\d+)?$/`.
   - `packages/gui-plugins/src/ssh/remote-cli.ts:27–35`: `discoverScript()` probes `command -v opencode`, `$HOME/.opencode/bin/opencode`, and `$HOME/.opencode/desktop-ssh/0.0.0-beta-*/opencode`.
   - `packages/gui-plugins/src/ssh/bootstrap.ts:60,108`: installs into `$HOME/.opencode/desktop-ssh/${version}/opencode` and extracts `$stage/package/bin/opencode` (`remote-cli.ts:102–104`).
   - `packages/gui-plugins/src/ssh/main.ts:34`: fallback `binary: cli.binary ?? cli.command[0] ?? "opencode"`.
   - `packages/gui-plugins/src/ssh/bootstrap.ts:11–16`: reads `"${XDG_STATE_HOME:-$HOME/.local/state}"/opencode/service*.json` — **intentional compatibility path** matching JoCode's `packages/cli/src/services/service-config.ts:51,129` (`service.json`).
   - `packages/gui-plugins/src/ssh/bootstrap.ts:8,27`: executes `"$cli" service status|start|restart` — **compatible** with JoCode's `jocode service` command.
   - `packages/gui-plugins/src/ssh/askpass.test.ts` / `bootstrap.test.ts` / `command.test.ts`: use `OPENCODE_SSH_ASKPASS_PORT`, `OPENCODE_SSH_ASKPASS_TOKEN`, `OPENCODE_SSH_STATUS`, `OPENCODE_SSH_REGISTRATION_{BEGIN,END}`, and `OPENCODE_REMOTE_TARGET` (`remote-cli.ts:72`) — internal protocol markers (`NON_USER_FACING_INTERNAL`).

2. **Localization audit (`63` files, `63` string hits):**
   - Only **one** key matches OpenCode across all `63` SSH locale files: `error.service` (`en.ts:28`: `"SSH connected, but the OpenCode server did not become ready."`).

3. **Answers to the 6 mandatory SSH questions:**
   1. **Is `@opencode/cli` a required compatibility dependency?** **Yes, currently.** Without a published JoCode Linux/macOS CLI tarball/registry feed, removing `@opencode/cli` breaks automatic remote host provisioning in `ssh/bootstrap.ts:105–147`.
   2. **Does a JoCode-specific remote runtime exist?** **Not as a published remote feed.** JoCode builds standalone Windows x64 (`windows-release.yml` -> `jocode.exe`), and `packages/cli/script/pack.ts:21–24` still packages `opencode`/`opencode2` under `@opencode/cli-*` with `repository: "anomalyco/opencode"`. No hosted JoCode Linux/macOS archive or npm registry feed exists in this repo.
   3. **Are local and remote versions protocol-compatible?** **Protocol:** Yes for `service status|start|restart`, `service*.json` (`{ url, password, version, pid }`), and `parseVersion()`. **Versions:** `bootstrap.ts:92,153` requires **exact** `registration.version === input.version` in non-dev mode (currently `2.4.4`). Upstream `@opencode/cli` may not share JoCode's version or features/branding — **unverified assumption** whether `2.4.4` exists or behaves identically on npmjs.org (offline audit; do not assume).
   4. **What breaks if `@opencode/cli` is replaced without a JoCode feed?** Automatic SSH setup fails with `SshFailure("unpublished" | "install")` (`bootstrap.ts:127–131`); dev SSH fails `latestBeta()` (`remote-cli.ts:129–133`); existing hosts with `$HOME/.opencode/desktop-ssh/<ver>/opencode` stop being reused if `discoverScript()` drops legacy lookup.
   5. **Which strings can safely be branded independently?** `error.service` (`63` locales) could either wait for SSH cutover (strictest accuracy while auto-install still fetches `@opencode/cli`) or shift to neutral `"remote server"` wording if the owner prefers zero OpenCode brand leak without falsely claiming JoCode was installed.
   6. **Required migration & backward-compatibility strategy:** Publish JoCode Linux/macOS CLI tarballs (and/or npm scope) with `bin/jocode` -> host metadata replacing `latestBeta()` -> update `archiveUrl()` / `installScript()` / `stageBinary()` -> add dual discovery (`jocode` first, legacy `$HOME/.opencode/desktop-ssh/...` / `opencode` fallback if desired) -> keep reading `${XDG_STATE_HOME:-$HOME/.local/state}/opencode/service*.json` and `OPENCODE_SSH_*` frame markers -> update `ssh/bootstrap.test.ts:20` -> rebrand `error.service`.

---

## 5. Updater Migration Findings (`packages/gui-plugins/src/updater/`)

Inspected: `main.ts`, `platform.ts`, `machine.ts`, `actions.tsx`, `action.ts`, `renderer.tsx`, `whats-new.tsx`, `i18n/en.ts`, dynamic imports of all `63` `i18n/*.ts` files, repo-wide grep for `mode: "external"`, `externalInstall`, `download-required`, `DialogStableDownload`, `migration.description`, `migration.title`, plus `packages/desktop/electron-builder.config.ts` and `packages/desktop/src/main/constants.ts`.

### Confirmed findings

- **Only `migration.description` (`63/63` files) still contains `OpenCode` inside `packages/gui-plugins/src/updater/i18n/`** (after Phase 2B).
- **`migration.title` (`"Move from Beta to Stable"`) & `migration.description` (`en.ts:15–16`: `"For now, OpenCode Beta is moving to OpenCode Stable. Download version {{version}}, then install OpenCode from the disk image to continue receiving updates."`) are unreachable dead copy in the current Desktop build:**
  - `updater/platform.ts:50–53` sets `updateClient.channel = "latest"`, `allowPrerelease = false`, `allowDowngrade = true`.
  - `updater/platform.ts:273` **always** returns `{ mode: "restart", version: result.updateInfo.version } as const`.
  - `updater/platform.ts` does **not** define `externalInstall`.
  - Repo-wide grep proves **zero production code** constructs `{ mode: "external", ... }` or enters `status: "download-required"`; only generic state-machine plumbing (`updater/machine.ts`, `updater/action.ts:28`, `updater/actions.tsx:22,46,79–109`, `updater/renderer.tsx:80`, `packages/app/src/shell/errors/machine.ts:147`, `packages/plugin/src/gui/updater.ts:11,22`) and unit mocks (`updater/machine.test.ts:72,186–517`) touch it.
- **Additional updater upstream footprints found:**
  - `packages/gui-plugins/src/updater/whats-new.tsx:8`: `const CHANGELOG_URL = "https://opencode.ai/changelog.json"` (**active external upstream fetch**, also mocked in `packages/app/e2e/regression/whats-new.spec.ts:161,210`).
  - `packages/gui-plugins/src/updater/platform.ts:30`: `userAgent = \`opencode/${channel === "prod" ? "latest" : channel}/${app.getVersion()}/desktop\``.
  - `packages/gui-plugins/src/updater/main.ts:30`: `from: { settings: "ready", file: "opencode.updater" }` (**`LEGITIMATE_COMPATIBILITY`** persisted-state migration).
  - `packages/gui-plugins/src/updater/main.ts:156`: `if (build.channel !== "beta")` selects in-window check vs native dialog.
  - `packages/desktop/electron-builder.config.ts:248,267,291`: publishes/configures `https://opencode.ai/update/api/{dev,beta,latest}/desktop/opencode/` (**CRITICAL Phase 2D safety risk** — packaged Desktop builds with `app-update.yml` would query upstream OpenCode's updater feed!).

### Answers to the 5 mandatory updater questions

1. **Does JoCode actually support Beta and Stable channels?** **Code supports channel labels (`local|dev|beta|prod` in `desktop/src/main/identity.ts:3` and `latest|beta|next|dev` in `windows-release.yml:16–20`), but JoCode has no live `beta` branch, no live `beta` release workflow (`.github/workflows/release.yml:53` is gated to `anomalyco/opencode`), and no hosted JoCode Desktop update feed.**
2. **Is the current migration executable or inherited upstream text?** **Inherited upstream dead-path text** in Desktop `platform.ts` (generic `external` mode remains implemented in `machine.ts` and tested in `machine.test.ts`).
3. **Does a JoCode migration path exist?** **No.**
4. **What happens to existing installations if `migration.description` is changed?** **Zero runtime impact today** because `DialogStableDownload` cannot trigger from `platform.ts`. Changing `migration.description` without removing or disabling `DialogStableDownload` only affects synthetic/future `mode: "external"` callers.
5. **Preserve, replace, or remove?** **Recommendation:** Keep the generic `download-required` / `external` state-machine contract in `@opencode/plugin/gui/updater` for API stability, and either **neutralize/rebrand `migration.description` (and `migration.title`) to JoCode** once owner confirms JoCode has no Beta→Stable disk-image migration, **or remove the dialog copy together with unused `DialogStableDownload` in Phase 2D** when replacing the Desktop updater feed (`electron-builder.config.ts:248,267,291`).

---

## 6. Repository Identity and External Endpoint Findings

Legend (per prompt Section 7):
- **A** = Accidental JoCode branding footprint
- **B** = Required upstream compatibility or attribution
- **C** = External dependency requiring migration (cannot swap blindly before hosting)
- **D** = Unverified endpoint requiring owner confirmation
- **E** = Legitimate external product or integration
- **F** = Desktop/distribution-specific item reserved for Phase 2D

| Endpoint / Pattern | Representative Locations | Class | Notes |
| --- | --- | :---: | --- |
| `https://github.com/Claven07/JoCode*` | `package.json:136`, `README.md:2,80`, `CONTRIBUTING.md:12`, `SECURITY.md:41`, `windows-update-policy.ts:8–9`, `stats.ts:120,131`, `desktop-menu.ts:275–287`, `about.tsx:152`, `error-component.tsx:225`, `app/i18n/*/settings.about.website` (63 locales) | **D** *(target canonical repo; `/security/advisories/new` PVR status unverified online)* | Owner must confirm GitHub Private Vulnerability Reporting is enabled on `Claven07/JoCode`. |
| `https://github.com/anomalyco/opencode` (18 workspace `package.json` `repository` URLs + `http-recorder` `homepage`/`bugs` + `process-daemon/Cargo.toml:8`) | `packages/{ai,cli,client,codemode,core,http-recorder,plugin-browser,plugin,plugins/figma,process-daemon/npm,protocol,schema,sdk,server,simulation,theme,ui,util}/package.json`, `packages/process-daemon/Cargo.toml:8` | **A** | Safe to retarget to `Claven07/JoCode` without renaming `@opencode/*` package names (keep `packages/process-daemon/README.md:3` historical move link as **B**). |
| `https://github.com/sst/opencode` & `anomalyco/opencode/issues` in `sdks/vscode` | `sdks/vscode/package.json:9`, `sdks/vscode/README.md:18` | **A** | Legacy VS Code extension metadata; also has `"name": "opencode"`, `"description": "opencode for VS Code"`. |
| `https://github.com/anomalyco/opencode` upstream attribution | `README.md:85`, `packages/app/src/settings/about/about.tsx:102,172`, `LICENSE:3` | **B** | Required MIT/derivative attribution — preserve verbatim. |
| `https://github.com/anomalyco/opencode/issues/*`, `pull/*`, `actions/*` in comments, lab stories, storybooks | `packages/core/AGENTS.md:7`, `packages/core/src/mcp/client.ts:439`, `packages/desktop/electron-builder.config.ts:56`, `packages/session-ui/src/**/*.lab.tsx`, `packages/tui/src/feature-plugins/system/storybook/link-clicks.tsx:18–25` | **B** | Historical bug links / test fixture URLs; leave intact or clean labs separately. |
| `https://github.com/anomalyco/models.dev` & `raw.githubusercontent.com/anomalyco/tree-sitter-vue` | `CONTRIBUTING.md:21`, `packages/gui-plugins/src/browser/panel.fixture.tsx:189`, `packages/tui/src/parsers-config.ts:174–175` | **E** | Legitimate third-party/upstream external data dependencies. |
| `https://raw.githubusercontent.com/anomalyco/opencode/v2/install` | `packages/gui-plugins/src/wsl/remote-cli.ts:46`, `packages/gui-plugins/src/ssh/remote-cli.ts:91` | **C / F** | Active runtime installer dependency — migrates only when JoCode hosts Linux/macOS CLI releases. |
| `https://registry.npmjs.org/@opencode/cli-*` & `@opencode%2fcli/beta` | `packages/gui-plugins/src/ssh/remote-cli.ts:79,129`, `install:199` (`@opencode-ai`), `.github/release/plan-release.sh:38,56`, `.github/release/render-aur.sh:16–17` | **C / F** | Active remote-SSH and upstream installer/release registry feeds. |
| `https://opencode.ai/v2/install`, `/update/api/*`, `/download`, `/files/*` | `install:24–25,179`, `README.*.md:49,66` (21 files), `packages/desktop/electron-builder.config.ts:248,267,291`, `packages/desktop/README.md:41`, `.github/release/*.sh` | **C / F** | Installer & Desktop distribution/update feeds (no JoCode equivalents published yet). |
| `https://opencode.ai/changelog.json` | `packages/gui-plugins/src/updater/whats-new.tsx:8` (+ `e2e/regression/whats-new.spec.ts:161,210`) | **F** | Active Desktop "What's New" fetch from upstream OpenCode. |
| `https://opencode.ai/favicon-96x96-v3.png` | `packages/desktop/src/renderer/platform/notifications.ts:49` | **F** | External Desktop notification thumbnail icon. |
| `https://opencode.ai/favicon.svg` (`OPENCODE_PROJECT_IDS`) | `packages/ui/src/data-display/project-avatar/project-avatar.tsx:72–83` | **B / E** | Renders upstream icon only for hashes of `anomalyco/opencode` repos. |
| `https://opencode.ai/discord`, `discord.gg/opencode`, `x.com/opencode`, Feishu link | `README.*.md:12,112–113` (21 files) | **D / A** | Deferred community links (no official JoCode Discord/X/Feishu verified); remove/replace only on owner decision. |
| `https://opencode.ai/docs*` | `README.*.md:97,101` (21 files), `install:519`, `packages/core/src/plugin/skill/opencode.md`, `opencode-api.md:1`, `report.md:16`, `packages/schema/script/config-v1.json:836,1040` | **B / D** | `opencode.md` / `report.md` cite inherited V2 technical docs intentionally (`B`); `README.*.md` & `install` await JoCode docs site (`D`/`F`). |
| `security@anoma.ly` | `SECURITY.md:48` *(with explicit inline warning)* | **D** | Owner must provide verified JoCode security email before public release. |
| `https://chromewebstore.google.com/detail/mfnicocicmmlkpjnaffgihfjhdgjkdjg` (`Browse`) & `https://anoma.ly/hex/` (`Hex`) | `packages/app/src/tips/model.ts:71,84` (+ `packages/desktop/src/main/files/hex.ts`) | **E / A** | Upstream Anomaly companion products (`OpenCode Browse` and `Hex`); owner must decide whether to remove both tips or retain with explicit third-party attribution. |
| `https://opencode.ai/{console,go,inference,auth,workspace}` & `models.opencode.ai` | `packages/ai/src/providers/opencode.ts`, `packages/core/src/console-access.ts:7`, `packages/app/src/providers/connect/dialog.tsx:283`, `packages/app/src/session/{composer/free-limit-panel,composer/go-limit-tray,usage-exceeded-dialogs}.tsx`, `packages/app/src/settings/providers/console-extensions.ts:6`, `packages/tui/src/component/dialog-go-upsell.tsx:23`, `packages/tui/src/util/usage-limits.ts:116`, `packages/simulation/src/backend/index.ts:30` | **E** | External hosted OpenCode Zen / Go / Console API integrations. |
| `https://opencode.ai/{config,v2/cli,theme,desktop-theme}.json` | `packages/cli/src/config/schema.ts:4`, `packages/schema/script/config-schema.ts:23`, `packages/ui/src/theme/desktop-theme.schema.json:3`, `47` `packages/ui/src/theme/themes/*.json`, `35` `packages/tui/src/theme/assets/**/*.json` | **B** | Schema `$id`/`$schema` URIs — preserve until JoCode hosts its own JSON schemas. |
| `https://opencode.ai/oauth/opencode/client.json` & `web-app-manifest-512x512.png` | `packages/core/src/mcp/oauth.ts:37,198` | **C** | Active MCP OAuth CIMD metadata URL — **do not change** until JoCode hosts a live `client.json` (or disables CIMD). |
| `HTTP-Referer: https://opencode.ai/`, `X-Title: opencode` | `packages/core/src/plugin/provider/attribution.ts:6`, `openrouter.ts:18`, `provider-verify.ts:32` | **B** | Vendor attribution headers expected by external provider gateways. |
| `packages/plugins/figma/README.md:10,63` & `package.json:5,10` | Bundled Figma plugin docs & manifest | **A** | Mentions `opencode plugin add/remove` and `anomalyco/opencode.git` (keep `opencode.json` `$schema` or third-party Figma attribution). |
| `packages/desktop/script/copy-metainfo.ts:37,39,43`, `packages/desktop/package.json` (`homepage`), `packages/desktop/src/main/native/logging.ts:269` | Linux AppStream bugtracker/VCS/screenshot URLs, homepage, debug zip filename | **F** | Desktop distribution & packaging identity (Phase 2D). |
| `packages/cli/script/{pack,build,build-node}.ts` (`repository` URLs & bin names), `packages/cli/Dockerfile`, `packages/cli/src/acp/service.ts:140`, `install` | Packaging manifests, Docker entrypoint, ACP `terminal-auth` binary, root shell installer | **F** *(ACP `service.ts:140` = **C**)* | Tied to CLI packaging/distribution cutover (`jocode` on `PATH` for POSIX/Linux/macOS/npm). |
| `packages/desktop/icons/**` (`162` files) & `packages/app/public/` binary assets | Binary PNG/ICO/ICNS assets | **F** | Visual branding assets requiring inspection/regeneration in Phase 2D. |

*(Excluded dormant upstream subprojects unchanged from Phase 1: `services/site`, `packages/cli-rs`, `packages/data`, `services/{data,files,legacy,update}`.)*

---

## 7. Release and Governance Findings

1. **Branch mismatch (`main` vs `dev` vs `beta`):**
   - **Actual refs (verified locally + `origin` tracking refs):** `main` (`0d2c716`) and `chore/remove-opencode-footprints` (`656fd4c`). **No `dev`, no `beta`, no tags.**
   - **Inherited `dev`/`beta` assumptions:**
     - `18` of `25` `.github/workflows/*.yml` files reference `dev` (including `bot-nix-hashes.yml:18`, `check.yml:5,7`, `check-cli-rs.yml:12`, `check-nix.yml:5,7`, `check-process-daemon.yml:10`, `nightly-beta.yml:3`, `triage-pr-standards.yml:151`, `release.yml:14`).
     - `release.yml:19,42` and `check.yml:7` trigger on `beta`.
     - `.github/release/plan-release.sh:5–7,16–18` expects `refs/heads/dev` and `refs/heads/beta`.
     - `.github/nix-hashes/publish.sh:17,20,33,46` fetches `refs/heads/dev`.
     - `AGENTS.md:4` says `"The default branch is dev. Base branches and worktrees on origin/dev..."` and `CONTRIBUTING.md:84` says `"Base branches on dev..."` — both contradict the actual `origin/HEAD -> origin/main` branch!
2. **Upstream release-gate locks (safe from accidental publishing, but stale):**
   - `.github/workflows/release.yml:53`: `if: github.repository == 'anomalyco/opencode'` (prevents accidental JoCode runs).
   - `.github/release/plan-release.sh:30`: restricts stable releases to `thdxr | Hona | rekram1-node`.
   - `.github/release/plan-release.sh:38,56`: queries `registry.npmjs.org/-/package/@opencode%2fcli/dist-tags`.
   - `.github/workflows/release.yml:9`: references upstream AWS role `arn:aws:iam::604439173067:role/github/opencode-release`.
   - `34` files under `.github/release/` (incl. `backfill-blockmaps.sh`, `lib.sh`, `publish-cli.sh`, `publish-desktop.sh`, `publish-github-release.sh`, `render-aur.sh`, `render-homebrew.sh`, `render-winget.sh`, `sign-desktop-macos.sh`, `targets/**/*.json`) encode `opencode.ai/*`, `Anomaly.OpenCode.Desktop`, and `anomalyco/opencode`.
3. **Actual JoCode release workflow:**
   - `.github/workflows/windows-release.yml` is `workflow_dispatch`-only, reads version from `packages/cli/package.json` (`2.4.4`), compiles `dist/windows-x64/jocode.exe`, verifies `jocode v<version>`, and uploads `jocode-windows-x64` artifact (no automated tag/publish step yet).
   - `packages/cli/src/services/updater.ts:129–161` explicitly blocks WinGet (`Anomaly.OpenCode`), Homebrew (`anomalyco/opencode`), and npm/package-manager (`@opencode/cli`) self-upgrades, referencing `JOCODE_REPOSITORY_URL` (`https://github.com/Claven07/JoCode`).
4. **Manifests:**
   - Root `package.json:136` already points to `https://github.com/Claven07/JoCode` (keep `"name": "opencode"` unless workspace tooling requires changing it).
   - **`18` workspace `package.json` manifests** + **`sdks/vscode/package.json`** (`sst/opencode`) + **`packages/process-daemon/Cargo.toml:8`** still point to upstream repo URLs; `packages/desktop/package.json` still has `homepage: "https://opencode.ai"`.
   - `packages/plugin-browser/package.json`, `packages/plugins/figma/package.json`, and `packages/process-daemon/npm/package.json` still say `"OpenCode"` in `description` (`process-daemon/npm` also exposes `bin.opencode-pty`).
5. **Security disclosure (`SECURITY.md`):**
   - Inline warning from P0.1 accurately prevents confidential disclosure to `security@anoma.ly`, **but** JoCode still lacks a verified security contact email and online confirmation that GitHub Private Vulnerability Reporting is enabled on `Claven07/JoCode`.

---

## 8. Compatibility-Preservation Analysis

The following must remain **untouched** through Phase 2C (and unless superseded by an explicit migration RFC):

- **`@opencode/*`** workspace package names/imports (all monorepo packages)
- **`OPENCODE_*`** env vars/build defines (`OPENCODE_VERSION`, `OPENCODE_CHANNEL`, `OPENCODE_CLI_NAME`, `OPENCODE_FLAGS`, `OPENCODE_SERVER_PASSWORD`, `OPENCODE_CLIENT`, `OPENCODE_EXPERIMENTAL_DISABLE_FILEWATCHER`, `OPENCODE_DESKTOP_WSL_CLI_BUILD`, `OPENCODE_DESKTOP_WSL_CLI_OUTPUT`, `OPENCODE_DESKTOP_MEMORY_LOG`, `OPENCODE_REMOTE_TARGET`, `OPENCODE_SSH_*`)
- **`opencode.json` / `opencode.jsonc`** config filenames & schema `$id`/`$schema` URIs
- **`.opencode/`** config root & `${XDG_STATE_HOME:-$HOME/.local/state}/opencode/service*.json` registration discovery (`ssh/bootstrap.ts:11`, `service-config.ts:51,129`)
- **`opencode://`**, **`opencode:///`**, **`skill://opencode/...`**, **`x-opencode-*`**, **`x-opencode-locale`**, **`oc_locale`**, **`tools.opencode.*`**
- **HTTP Basic Auth username `"opencode"`** (`wsl/sidecar.ts:131`, `server`)
- **Legacy storage migration keys** (`updater/main.ts:30` `file: "opencode.updater"`, `wsl/main.ts:28`, `ssh/main.ts:17`)
- **External `OpenCode Go` / `OpenCode Console` / `OpenCode Zen` integrations**, `provider.connect.*`, `client_id="opencode-desktop"`, `HTTP-Referer`/`X-Title` vendor headers
- **Required upstream MIT/OFL attribution & derivative notices** (`LICENSE:3`, `README.md:85`, `app/i18n/en.ts:1304–1309`, `about.tsx:102,172`, `windows-dist.ts`, `OpenMono-OFL.txt`)
- **Upstream updater blocking guardrails** (`packages/cli/src/services/updater.ts:129–161`)

---

## 9. Findings Inventory (Confirmed vs Assumptions)

| ID | Path & Line(s) | Current Behavior / Finding | Type / Class | Safe Now? | Dependencies & Tests | Back-Compat Risk | Remediation | Priority | Phase |
| --- | --- | --- | :---: | :---: | --- | :---: | --- | :---: | :---: |
| `P2C-WSL-01` | `packages/gui-plugins/src/wsl/remote-cli.ts:16,46–47` | Discovers only `$HOME/.opencode/bin/opencode`; runs `anomalyco/opencode/v2/install` even for local dev binaries | Runtime / **C, F** | No | `wsl/runtime.ts`, `wsl/local.ts`, `packages/cli` Linux build, `wsl/runtime.test.ts` (needs new unit tests) | **High** | Switch to published JoCode installer + dual discovery (`jocode` -> legacy `opencode`) once Linux CLI releases ship | **P0** | **2D** |
| `P2C-WSL-02` | `packages/gui-plugins/src/wsl/local.ts:11,31,35` | Builds Linux dev CLI via `OPENCODE_TARGET`, copies `cli-${target}/bin/opencode`, uses `opencode-wsl-cli-` | Runtime / **F** | No | `packages/cli/script/build.ts`, `packages/desktop/script/dev.ts:85` | **Medium** | Align binary output name with `packages/cli/script/build.ts` | **P2** | **2D** |
| `P2C-WSL-03` | `packages/gui-plugins/src/wsl/i18n/*.ts` (`3` keys: `wslNotInstalled.description` [61], `wslUnavailable.description` [62], `windowsRestartRequired` [63]) | Desktop-side WSL onboarding copy says `OpenCode` (omitted in `dv`/`zht`/`ja`) | Branding / **A** | **Yes** | `63` `wsl/i18n/*.ts` (`186` entries); no runtime coupling | **Low** | Replace `OpenCode` → `JoCode` in these `3` UI-only keys (skip `dv`/`zht`/`ja` or align thoughtfully) | **P1** | **2C** |
| `P2C-WSL-04` | `packages/gui-plugins/src/wsl/i18n/*.ts` (`9` keys, `562` hits incl. `am`/`el`/`tk` literal translations) | Updating/installing/missing/cannotRun/updateVersion strings name `OpenCode`/`opencode` | Runtime-coupled Branding / **C** | No | Coupled to `P2C-WSL-01`; `wsl/machine.test.ts:243` | **Medium** | Rebrand when `P2C-WSL-01` installs JoCode (fix `am`/`el`/`tk` literal translations simultaneously) | **P1** | **2D** |
| `P2C-WSL-05` | `packages/gui-plugins/src/wsl/sidecar.ts:42–46,131`; `contract.ts:56`; `main.ts:33` | `OPENCODE_*` env vars, Basic auth `"opencode"`, `WslOpencodeCheck`, `installOpencode` | Compatibility / **B** | Preserve | `wsl/servers.ts`, `wsl/machine.test.ts`, `wsl/dialog-machine.test.ts` | **High** | Preserve as compatibility/internal identifiers | **P3** | Keep |
| `P2C-SSH-01` | `packages/gui-plugins/src/ssh/remote-cli.ts:79,91,124–136`; `bootstrap.ts:20,60,105–147`; `main.ts:34` | Fetches `@opencode/cli` npm tarballs/`beta` (`0.0.0-beta-<n>`), runs `anomalyco/opencode/v2/install`, installs to `$HOME/.opencode/desktop-ssh/<ver>/opencode` | Runtime / **C, F** | No | Published JoCode Linux/macOS CLI archives/feed, `ssh/bootstrap.test.ts:20`, `ssh/remote-cli.ts` sync with `wsl/remote-cli.ts` | **High** | Migrate together with JoCode CLI Linux/macOS releases; retain legacy discovery fallback | **P0** | **2D** |
| `P2C-SSH-02` | `packages/gui-plugins/src/ssh/i18n/*.ts` (`error.service`, `63` files) | `"SSH connected, but the OpenCode server did not become ready."` | Hybrid Branding / **C** | Conditional | Coupled semantically to `P2C-SSH-01` | **Low** | Either defer to 2D alongside `P2C-SSH-01`, or adopt neutral `"remote server"` wording in 2C | **P2** | **2C/2D** |
| `P2C-SSH-03` | `packages/gui-plugins/src/ssh/bootstrap.ts:11–16` + `OPENCODE_SSH_*` / `OPENCODE_REMOTE_TARGET` | Reads `.../opencode/service*.json`; frames output with `OPENCODE_SSH_*` markers | Compatibility / **B** | Preserve | `service-config.ts:51,129`, `ssh/askpass.test.ts`, `ssh/bootstrap.test.ts`, `ssh/command.test.ts` | **High** | Preserve verbatim | **P3** | Keep |
| `P2C-UPD-01` | `packages/gui-plugins/src/updater/i18n/*.ts` (`migration.description`, `63` files) + `actions.tsx:79–109` | Unreachable upstream Beta→Stable disk-image migration dialog copy (`platform.ts:273` never returns `mode: "external"`) | Dead Branding / **A** | **Yes** *(owner decision)* | `updater/actions.tsx`, `updater/machine.ts`, `updater/machine.test.ts` (keep generic `external` API contract) | **Low** | Either neutralize/rebrand `migration.description` (`63` locales) in 2C, or delete `DialogStableDownload` + `migration.*` copy in 2D | **P2** | **2C/2D** |
| `P2C-UPD-02` | `packages/desktop/electron-builder.config.ts:248,267,291` | Update feeds still point to `https://opencode.ai/update/api/{dev,beta,latest}/desktop/opencode/` | Runtime Safety / **F** | No *(2D)* | Desktop packaging & release infra; `electron-builder.config.test.ts:17–19,58` | **Critical** *(cross-brand overwrite risk)* | Disconnect upstream `opencode.ai` feeds before shipping any packaged Desktop binary | **P0** | **2D** |
| `P2C-UPD-03` | `packages/gui-plugins/src/updater/whats-new.tsx:8`; `platform.ts:30` | Fetches `https://opencode.ai/changelog.json`; sends `opencode/.../desktop` User-Agent | Runtime / **F** | No *(2D)* | `e2e/regression/whats-new.spec.ts:161,210`, `whats-new-machine.test.ts` | **Medium** | Disable/redirect `CHANGELOG_URL` and update User-Agent when JoCode Desktop ships | **P1** | **2D** |
| `P2C-UPD-04` | `packages/gui-plugins/src/updater/main.ts:30` | Reads legacy `file: "opencode.updater"` | Compatibility / **B** | Preserve | Existing Desktop prefs | **Medium** | Preserve | **P3** | Keep |
| `P2C-END-01` | `18` `packages/**/package.json` + `sdks/vscode/package.json:9` + `packages/process-daemon/Cargo.toml:8` | Upstream `anomalyco/opencode` / `sst/opencode` `repository` / `homepage` / `bugs` URLs (+ `plugin-browser`, `figma`, `process-daemon/npm` descriptions) | Docs/Meta / **A** | **Yes** | Manifests only (do **not** change `"name": "@opencode/*"`) | **Low** | Retarget repo/homepage/bugs metadata to `Claven07/JoCode` (confirm `sdks/vscode` active vs dormant) | **P1** | **2C** |
| `P2C-END-02` | `packages/plugins/figma/README.md:10,63` | Shows `opencode plugin add/remove 'git+https://github.com/anomalyco/opencode.git#path:packages/plugins/figma'` | Docs / **A** | **Yes** | Docs only (preserve Figma notice on L44 & `$schema`) | **Low** | Update to `jocode plugin add/remove` and `Claven07/JoCode.git` | **P2** | **2C** |
| `P2C-END-03` | `packages/app/src/tips/model.ts:71,84` (+ `packages/desktop/src/main/files/hex.ts`) | Promotes upstream Anomaly `Browse` Chrome extension & `Hex` dictation app with `utm_source=jocode-desktop` | Branding / **E, A** | **Yes** *(owner decision)* | `packages/app/src/tips/*.test.ts`, `desktop/src/main/files/hex.ts` | **Low** | Remove both tips (recommended) or retain with explicit third-party attribution | **P1** | **2C** |
| `P2C-END-04` | `packages/core/src/mcp/oauth.ts:37,198` | Active MCP CIMD `CLIENT_METADATA_URL` (`opencode.ai/oauth/opencode/client.json`) & `logo_uri` | Runtime / **C** | No | Requires live hosted JoCode `client.json` or disabling CIMD | **High** | Defer until JoCode hosts metadata or explicitly switches to DCR-only | **P2** | **2D/P3** |
| `P2C-END-05` | `packages/cli/src/acp/service.ts:140` | ACP `terminal-auth` invokes `command: "opencode"` (label already `"JoCode Login"`) | Runtime / **C** | No *(2D)* | Requires `jocode` guaranteed on `PATH` for POSIX/macOS/Linux | **Medium** | Switch to `"jocode"` after cross-platform CLI packaging ships (`pack.ts` / `install`) | **P1** | **2D** |
| `P2C-END-06` | `README.*.md` (`21` files: L12–13, 49–58, 66–78, 82, 97, 101, 112–113) | Deferred `opencode.ai/*`, `@opencode/cli`, Discord/X/Feishu, `$HOME/.opencode/bin` links | Docs / **C, D, F** | Owner decision | No JoCode website, docs site, installer, or community URL exists yet | **Low** *(docs)* / **High** *(if broken)* | Keep deferred or point installation section to source-build instructions matching `README.md` | **P2** | **2C/2D** |
| `P2C-GOV-01` | `AGENTS.md:4`, `CONTRIBUTING.md:84`, `18` `.github/workflows/*.yml`, `.github/release/plan-release.sh`, `.github/nix-hashes/publish.sh` | References non-existent `dev` / `beta` branches (only `main` and feature branch exist) | Governance / **A** | **Yes** *(docs)* / Decision *(CI)* | Owner decision on branching model (`main` vs creating `dev`/`beta`); `windows-release.yml` tests | **Low** *(docs)* / **Medium** *(CI)* | Update `AGENTS.md:4` and `CONTRIBUTING.md:84` to actual default branch; disable/archive inherited upstream workflows separately | **P1** | **2C** |
| `P2C-GOV-02` | `SECURITY.md:41,48` | Inline warning protects researchers, but no JoCode security email exists and GitHub PVR is unverified online | Governance / **D** | Owner input | Repo settings on `Claven07/JoCode` | **High** *(release blocker)* | Owner enables PVR and publishes verified security email | **P0** | **2C (Owner)** |
| `P2C-GOV-03` | `.github/workflows/release.yml:9,53`; `.github/release/*` (`34` files) | Upstream AWS role, `anomalyco/opencode` gate, upstream maintainer allowlist (`thdxr`/`Hona`/`rekram1-node`), WinGet/AUR/Homebrew scripts | Release Infra / **F** | No *(2D)* | Complete JoCode release pipeline | **Low** *(inert via L53 gate)* | Leave gated or replace during Phase 2D release-engineering overhaul | **P2** | **2D** |
| `P2C-DIST-01` | `install`; `packages/desktop/src/main/service/desktop-cli.ts:8,51`; `packages/cli/script/{pack,build,build-node}.ts`; `packages/cli/Dockerfile` | Root `install` installs upstream OpenCode (and is bundled into macOS Desktop `desktop-cli.ts`); `pack.ts` emits `opencode`/`opencode2` (omits `jocode`); `Dockerfile` runs `opencode` | Distribution / **F** | No *(2D)* | Cross-platform release builds, `electron-builder.config.ts`, `windows-dist.ts` | **High** | Overhaul together when JoCode ships POSIX/npm/Docker/Desktop releases | **P0** | **2D** |
| `P2C-DIST-02` | `packages/desktop/src/main/identity.ts`, `renderer/index.html:7`, `script/copy-metainfo.ts`, `native/logging.ts:269`, `renderer/platform/notifications.ts:49`, `packages/desktop/icons/**` (`162` files), `nix/*.nix`, `strobe.json` | Desktop app names (`OpenCode*`), `appId` (`ai.opencode.desktop*`), notification icon URL, debug zip filename, metainfo URLs, `162` icon binaries | Distribution / **F** | No *(2D)* | Electron packaging, OS AUMID/registry, icon regeneration | **High** | Full Phase 2D Desktop rebrand & asset regeneration | **P0** | **2D** |

### Confirmed facts vs assumptions / unknowns
- **Confirmed:** All line references, `748` WSL i18n hits, `63` SSH i18n hits, `63` updater `migration.description` hits, `platform.ts:50–53,273` unreachable `external` mode, `18` `anomalyco/opencode` + `1` `sst/opencode` manifests, `25` workflows (`18` referencing `dev`), `main`-only default ref locally and in `origin` tracking refs, `PRE_2C_DIFF_SHA=b311f342026780a9`, and `desktop-cli.ts:8,51` importing root `install?raw`.
- **Assumptions / unverified (offline environment):** Whether `Claven07/JoCode` has GitHub Private Vulnerability Reporting enabled; whether `@opencode/cli@2.4.4` is published on `registry.npmjs.org`; whether external `opencode.ai/*` endpoints currently respond as configured; and whether the owner intends to adopt `main` permanently or create `dev`/`beta` branches, publish npm/Linux/macOS releases, or ship Electron Desktop.

---

## 10. Recommended Implementation Batches

1. **Batch 2C-1 — Safe Repo Metadata & Docs Alignment (Low Risk, Zero Runtime Impact):**
   - Update `repository` / `homepage` / `bugs` / `description` in the `18` active `packages/**/package.json` manifests (plus `packages/process-daemon/Cargo.toml:8` and `packages/plugins/figma/README.md:10,63`, keeping `@opencode/*` names intact and `opencode.json` schema URIs untouched).
   - Update `sdks/vscode/{package.json,README.md}` *only if* owner confirms it is maintained (else leave/mark dormant).
   - Align `AGENTS.md:4` and `CONTRIBUTING.md:84` once owner confirms default branch (`main` vs `dev`).
2. **Batch 2C-2 — Safe Decoupled UI Copy & Promotional Tips (Low Risk, Owner Decisions Required):**
   - Rebrand the `3` decoupled WSL UI keys across `packages/gui-plugins/src/wsl/i18n/` (`onboarding.wslNotInstalled.description`, `onboarding.wslUnavailable.description`, `onboarding.windowsRestartRequired`; ~`186` entries).
   - Optional (per owner decision): neutralize `ssh/i18n/*/error.service` (`63` locales) to `"remote server"` *or* defer to Phase 2D.
   - Optional (per owner decision): remove or re-label `tips.browse` & `tips.hex` in `packages/app/src/tips/model.ts` (and retire `detectHex` in `packages/desktop/src/main/files/hex.ts` if removed).
   - Optional (per owner decision): neutralize/rebrand unreachable `updater/i18n/*/migration.description` (`63` locales) or defer deletion to Phase 2D.
   - Optional minor carry-over from Phase 2B P2: `packages/app/src/runtime/i18n/my.ts` (`server.connect.scan.invalid`: `JoCode pairing` → `jocode pair`) and `packages/app/src/runtime/i18n/desktop-native.test.ts:27–31` test cleanup (if separately authorized).
3. **Batch 2C-3 — Governance & CI Hygiene (Owner Input Required):**
   - Owner supplies verified JoCode security contact email and verifies GitHub Private Vulnerability Reporting on `Claven07/JoCode` (`SECURITY.md:41,48`).
   - Decide fate of inherited `.github/workflows/*` (especially `release.yml`, `nightly-beta.yml`, `deploy*.yml`, `triage-*.yml`) and `dev`/`beta` branch policy.
4. **Phase 2D — Distribution, Packaging, Desktop & Remote CLI Cutover (Prerequisite: JoCode Hosting):**
   - Disconnecting `electron-builder.config.ts` upstream update feeds + `whats-new.tsx:8` + `platform.ts:30` + `notifications.ts:49` + `logging.ts:269` + `identity.ts` + `copy-metainfo.ts` + `162` Desktop icons + `install` / `desktop-cli.ts` + `pack.ts` / `build-node.ts` / `Dockerfile` + `acp/service.ts:140` + `wsl/remote-cli.ts` + `ssh/remote-cli.ts` + coupled WSL/SSH i18n keys.

---

## 11. Explicit Exclusions and Unresolved Owner Decisions

Decisions required from the repository owner **before authorizing Phase 2C implementation**:

1. **Default branch policy:** Is `main` the permanent default branch (update `AGENTS.md:4`, `CONTRIBUTING.md:84`, and CI workflows), or will `dev` and `beta` branches be created?
2. **Security contact (`SECURITY.md:41,48`):** What verified security email/channel should replace the unverified `security@anoma.ly` warning, and is GitHub Private Vulnerability Reporting enabled on `Claven07/JoCode`?
3. **Promotional tips (`packages/app/src/tips/model.ts:71,84`):** Remove `Browse` and `Hex` tips completely (and retire `detectHex`), or retain with explicit third-party Anomaly ownership copy?
4. **Dead `updater` Beta→Stable migration copy (`migration.description`, `63` locales):** Neutralize/rebrand now in Phase 2C, or delete `DialogStableDownload` + `migration.*` in Phase 2D?
5. **SSH `error.service` (`63` locales):** Keep `"OpenCode server"` until SSH actually installs JoCode in Phase 2D, or switch to neutral `"remote server"` wording in Phase 2C?
6. **Localized `README.*.md` (`21` files):** Keep deferred `opencode.ai/*` links temporarily, or rewrite install sections to match `README.md` source-build instructions?
7. **Distribution roadmap (gates Phase 2D):** Will JoCode publish official Linux/macOS CLI binaries, npm packages, Electron Desktop installers, a changelog feed, a docs site, and a community Discord/forum — and under what domain/scope?
8. **Optional subprojects:** Should `sdks/vscode`, `nix/*.nix`, and `strobe.json` be rebranded or marked dormant?

Explicitly excluded from Phase 2C implementation: `@opencode/*` names/imports, `OPENCODE_*` env vars, `opencode.json(c)`, `.opencode/`, `opencode://`, `skill://opencode/...`, `x-opencode-*`, `tools.opencode.*`, `OpenCode Go`/`Console`/`Zen` API integrations, upstream MIT/OFL attribution, `services/site`, `packages/cli-rs`, `packages/data`, `services/{data,files,legacy,update}`, and `packages/core/src/mcp/oauth.ts` (`CLIENT_METADATA_URL`).

---

## 12. Risks and Testing Requirements

- **Cross-brand binary overwrite (Critical — Phase 2D):** Packaging Desktop before disconnecting `electron-builder.config.ts:248,267,291` causes JoCode Desktop builds to check and download upstream OpenCode updates.
- **Silent remote-setup breakage (High — Phase 2D):** Editing `wsl/remote-cli.ts`, `ssh/remote-cli.ts`, `wsl/local.ts`, or `install` without live published JoCode Linux/macOS artifacts breaks WSL/SSH onboarding and macOS Desktop CLI installation (`desktop-cli.ts:8`).
- **OAuth CIMD breakage (High):** Changing `packages/core/src/mcp/oauth.ts:37` without hosting a live `client.json` breaks third-party MCP OAuth logins.
- **Localization regression risk (Low — Phase 2C):** Any edits to the `3` decoupled WSL UI keys or `migration.description` / `error.service` must run dynamic import key-parity, placeholder-parity (`{{distro}}`, `{{version}}`), and `bun run lint:changed HEAD` checks.
- **Required verification when Phase 2C batches execute:**
  - `Batch 2C-1`: JSON/TOML parse checks, `git grep` check for remaining unintended `anomalyco/opencode` URLs, `bun run check` / `bun run lint` if any code/config touched.
  - `Batch 2C-2`: Dynamic import parity + placeholder parity across modified `wsl`/`ssh`/`updater` i18n files; `packages/gui-plugins` `bun test` (`src/wsl`, `src/ssh`, `src/updater`) + `bun typecheck`; `packages/app` `bun test` (`src/tips`) + `bun typecheck` + `bun run lint:changed HEAD`.
  - `Phase 2D`: Add missing unit tests for `wsl/remote-cli.ts` (`discoverScript`, `installScript`) and expand `ssh/bootstrap.test.ts` for dual discovery and JoCode archive URLs; run `electron-builder.config.test.ts`, `whats-new-machine.test.ts`, and `packages/cli` packaging tests.

---

## 13. Proposed Phase 2C Implementation Scope

Recommended **narrow, zero-breakage Phase 2C implementation scope** (once owner confirms Section 11 items 1–6):

- **In scope (Phase 2C):**
  1. `18` active `packages/**/package.json` manifests + `packages/process-daemon/Cargo.toml:8` (`repository`/`homepage`/`bugs`/`description` only; keep `@opencode/*` names) + `packages/plugins/figma/README.md:10,63`.
  2. `AGENTS.md:4` and `CONTRIBUTING.md:84` branch alignment (matching owner's decision on `main` vs `dev`).
  3. `packages/gui-plugins/src/wsl/i18n/*.ts`: `3` decoupled UI keys only (`onboarding.wslNotInstalled.description`, `onboarding.wslUnavailable.description`, `onboarding.windowsRestartRequired`).
  4. Owner-decided toggles: `packages/app/src/tips/model.ts` (`Browse`/`Hex`), `updater/i18n/*/migration.description`, `ssh/i18n/*/error.service`, `SECURITY.md` contact, and optional P2 follow-up `my.ts:server.connect.scan.invalid`.
- **Out of scope (deferred to Phase 2D):** WSL/SSH remote-CLI installers & coupled executable copy, Desktop identity/feeds/icons/changelog/User-Agent, root `install`, `packages/cli/script/{pack,build,build-node}.ts` packaging names, `Dockerfile`, `acp/service.ts:140`, `.github/release/*`, `nix/*`, and `strobe.json`.

---

## 14. Items Reserved for Phase 2D (Desktop & Distribution Infrastructure)

- `packages/desktop/src/main/identity.ts`, `renderer/index.html:7`, `script/copy-metainfo.ts`, `resources/linux/opencode-desktop.desktop`, `resources/windows/installer.nsh`, `icons/**` (`162` files), `README.md`, `package.json` (`homepage`)
- `packages/desktop/electron-builder.config.ts:248,267,291` (`opencode.ai/update/api/*` feeds + `appId`/`productName`/`schemes`)
- `packages/desktop/src/main/native/logging.ts:269` (`opencode-debug-*.zip`) & `renderer/platform/notifications.ts:49` (`opencode.ai/favicon-96x96-v3.png`)
- `packages/desktop/src/main/service/desktop-cli.ts:8,51` & root `install`
- `packages/gui-plugins/src/updater/whats-new.tsx:8` (`changelog.json`) & `platform.ts:30` (`User-Agent`)
- `packages/gui-plugins/src/wsl/{remote-cli,local}.ts` + `9` executable-coupled `wsl/i18n` keys (`562` hits)
- `packages/gui-plugins/src/ssh/{remote-cli,bootstrap,main}.ts` (+ `error.service` if deferred)
- `packages/cli/script/{pack,build,build-node}.ts` (`bin`/filename/repo outputs), `packages/cli/Dockerfile`, `packages/cli/src/acp/service.ts:140`
- `.github/release/*` (`34` files) & `.github/workflows/release.yml` (plus `app` `public/` favicons / `social-share*.png` visual assets, `packages/gui-plugins/src/browser/network.ts` ↔ `plugin-browser/src/proxy.ts` HTTP 407 realm, `packages/lab` + `43` `.lab.tsx` stories if desired)

---

## 15. Final Recommendation

Approve this Phase 2C discovery report, resolve the **8 owner decisions in Section 11** (most urgently: default branch `main` vs `dev`, verified `SECURITY.md` contact, `Browse`/`Hex` tips disposition, and whether JoCode plans to publish POSIX/Desktop releases), and authorize a narrow **Batch 2C-1 + 2C-2** implementation pass strictly excluding runtime installer/feed/packaging cutovers until **Phase 2D** infrastructure exists.
