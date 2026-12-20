# JoCode — Phase 2D: Distribution & Release Safety Discovery Report

**Date:** 2026-12-19  
**Mode:** Strictly read-only discovery (only this new untracked report was created)  
**Repository:** `Claven07/JoCode` (`D:\Programming Languages\Project\JoCode\JoCode`)  
**Branch:** `chore/remove-opencode-footprints`  
**HEAD:** `656fd4c8a31c00b91a3121aa2cbdc7ff7eb08c2e` (`0` behind / `32` ahead of `origin/main`)  
**Immediate Priority:** Windows CLI (`windows-x64`)

---

## 1. Executive Summary

JoCode's **Windows CLI (`windows-x64`)** already has a substantially hardened, functional standalone build/package/install/uninstall/update-policy toolchain (`build-windows.ts`, `package-windows.ts`, `windows-dist.ts`, `validate-windows-release.ts`, `install.ps1`, `uninstall.ps1`, `windows-update-policy.ts`, `updater.ts`, `windows-uninstall.ts`, and `windows-release.yml`). Its CLI updater **fails closed** and actively blocks `opencode.ai`, `opncd.ai`, `formulae.brew.sh`, `anomalyco/opencode`, `@opencode/cli`, and `Anomaly.OpenCode`.

However, this discovery uncovered **three immediate release-safety blockers** affecting even standalone Windows CLI and/or any future Desktop build:

1. **Active Web + Desktop upstream changelog fetch (`P0`):** `packages/gui-plugins/src/updater/renderer.tsx:26` unconditionally calls `whatsNew(ctx)` on every platform (including Web UI served by the standalone Windows CLI), which automatically fetches **`https://opencode.ai/changelog.json`** (`packages/gui-plugins/src/updater/whats-new.tsx:8`) whenever the running version changes from `seen.value.version` and release notes are enabled.
2. **Electron Desktop retains full upstream OpenCode identity, auto-update feeds, and fallback CLI downloads (`P0`):** `packages/desktop/electron-builder.config.ts` ships `ai.opencode.desktop{,.beta,.dev}`, `productName: "OpenCode"`, `opencode://`, `publish.url: "https://opencode.ai/update/api/{dev,beta,latest}/desktop/opencode/"`, and `win.verifyUpdateCodeSignature: false`. Furthermore, `packages/desktop/script/build.ts:30` falls back to installing upstream `@opencode/cli-*@dev|beta` from npm, `packages/desktop/script/utils.ts:112` expects `bin/opencode.exe` instead of `jocode.exe`, and `packages/desktop/src/main/service/desktop-cli.ts:8` embeds the upstream root `install` script (`https://opencode.ai/update/api/latest/cli/npm`).
3. **Windows CLI release-publication & signing gaps (`P1`):** `windows-release.yml` is `workflow_dispatch`-only, uploads unsigned workflow artifacts (`retention-days: 30`) rather than publishing a GitHub Release, has no Authenticode signing, and produces `release-metadata.json` in a different schema from `parseJoCodeUpdateManifest` (so no `JOCODE_UPDATE_MANIFEST_URL` feed is generated or hosted). Additionally, `build.ts:295`, `build-node.ts:153`, and `pack.ts:84` still emit `repository.url: "git+https://github.com/anomalyco/opencode.git"` in generated package manifests.

No code, manifests, workflows, or prior reports were modified. No endpoints were invented.

---

## 2. Verified Repository Baseline

Compared against Phase 2C closure baseline:

| Field | Phase 2C Closure Baseline | Verified Phase 2D Discovery Baseline | Match |
| --- | --- | --- | --- |
| Repository root | `D:\Programming Languages\Project\JoCode\JoCode` | `D:\Programming Languages\Project\JoCode\JoCode` | Yes |
| Branch | `chore/remove-opencode-footprints` | `chore/remove-opencode-footprints` | Yes |
| HEAD SHA | `656fd4c8a31c00b91a3121aa2cbdc7ff7eb08c2e` | `656fd4c8a31c00b91a3121aa2cbdc7ff7eb08c2e` | Yes |
| Behind / Ahead of `origin/main` | `0` behind / `32` ahead | `0` behind / `32` ahead | Yes |
| Modified tracked files | `365` | `365` | Yes |
| Staged files | `0` | `0` | Yes |
| Untracked files | `8` prior reports | `8` prior reports (pre-report) → `9` with this report | Yes |
| Diff shortstat | `365 files changed, 1735 insertions(+), 1761 deletions(-)` | `365 files changed, 1735 insertions(+), 1761 deletions(-)` | Yes |
| Working-tree diff SHA-256 | — | `87d72fde7fc2cf8d83749114d09e8c748a6090da6f748b543301ed2951105d7d` | Recorded |

---

## 3. Windows CLI Architecture and Release Requirements

### 3.1 Existing Entry Points, Build, and Packaging

- **Package manifest (`packages/cli/package.json`):**
  - `version`: `"2.4.4"`, `name`: `"@opencode/cli"` (compatibility scope preserved).
  - `bin` (L8–10): exposes `jocode` (`./bin/jocode.cjs`), `opencode` (`./bin/opencode.cjs`), and `opencode2` (`./bin/opencode2.cjs`).
  - `bin/jocode.cjs` prefers `OPENCODE_BIN_PATH`, `.jocode`, legacy `.opencode`, `node_modules/@opencode/cli-<os>-<arch>{,-baseline}/bin/{jocode,opencode}.exe`, and falls back to running `src/index.ts` via Bun.
  - `scripts` (L20–26): `build:windows`, `package:windows`, `validate:windows`, plus `build`, `build:node`, `pack`, `pack:docker`.
- **Windows standalone build (`packages/cli/script/build-windows.ts` + `build.ts`):**
  - `build-windows.ts:8–36` resolves `OPENCODE_VERSION` (fallback `pkg.version`), `OPENCODE_CHANNEL` (`dev` for `0.0.0-*`, else `latest`), and `OPENCODE_TARGET` (default `windows-x64`; supports `windows-*`, `--baseline`). Injects `--skip-install` for non-baseline host builds.
  - `build.ts:229–278` compiles `src/index.ts`, `src/photon-worker.ts`, and `src/claude-folder-worker.ts` with `bytecode: true`, `minify: true`, embedded Web UI archive (`buildAppArchive`), `models.dev` snapshot, `@opentui/solid`, `ws` re-export plugin, and native bindings:
    - Ripgrep `rg.exe` (`packages/cli/script/ripgrep.ts:23`, downloaded from `BurntSushi/ripgrep` with SHA-256 verification).
    - PTY helper `opencode-pty.exe` (`packages/cli/script/opencode-pty.ts:29–35`, resolved from `@opencode/pty-win32-*` or `OPENCODE_PTY_BIN`).
    - `@parcel/watcher-win32-<arch>` (`build.ts:198–207`).
    - `@number0/iroh-win32-<arch>-msvc` (`build.ts:210–222`).
    - `bun-pty` (`rust_pty.dll`) and `@opentui/core` / `web-tree-sitter` / `@silvia-odwyer/photon-node` (documented in `windows-dist.ts:105–109`).
    - Externalized: `node-gyp`, `@anthropic-ai/claude-agent-sdk` (`build.ts:244`).
  - `targetBinaryName("win32")` returns `"jocode"` → `jocode.exe` (`windows-dist.ts:53–61`), whereas Linux/macOS still return `"opencode"`.
  - `stageWindowsArtifact` (`windows-dist.ts:237–260`) writes exactly `4` files (`jocode.exe`, `LICENSE`, `THIRD_PARTY_NOTICES.txt`, `README.txt`), validates PE architecture via `NativeArch.verify`, and rejects forbidden extensions/files.
  - **Gap:** `build.ts:295` generates `dist/cli-<slug>/package.json` with hardcoded `"url": "git+https://github.com/anomalyco/opencode.git"`. (`build-node.ts:153` and `pack.ts:84` do the same.)
- **Portable ZIP & Metadata (`packages/cli/script/package-windows.ts` + `windows-dist.ts`):**
  - Produces `4` release artifacts in `packages/cli/dist/release/`: `JoCode-windows-x64-portable.zip` (deterministic Deflate, fixed MS-DOS timestamp `2026-01-01`), `JoCode-windows-x64-portable.zip.sha256`, `SHA256SUMS` (ZIP + `jocode.exe`), and `release-metadata.json`.
  - Probes compiled `jocode.exe --version` (expects `^jocode\s+v([^\s]+)$`) and `--help` (expects `"JoCode command line interface"`) in an isolated HOME with `OPENCODE_DISABLE_AUTOUPDATE=1` and `OPENCODE_DISABLE_MODELS_FETCH=1` (`windows-dist.ts:653–694`).
  - **Scope gap:** `package-windows.ts:25` hardcodes `expectedArch: "x64"` and `windows-dist.ts:19` hardcodes `JoCode-windows-x64-portable.zip` (no `windows-arm64` or `windows-x64-baseline` packaging yet).
- **Installer, PATH, and Uninstall (`install.ps1`, `uninstall.ps1`, `windows-uninstall.ts`, `commands/handlers/uninstall.ts`):**
  - `install.ps1`: requires `jocode.exe`, `LICENSE`, `THIRD_PARTY_NOTICES.txt`, `README.txt`; validates x64 PE magic (`0x8664`); **mandatory SHA-256 verification** (`-ExpectedSha256`, `-ChecksumFile`, or auto-discovered `SHA256SUMS`); stages and backs up before replacing; defaults to `%LOCALAPPDATA%\Programs\JoCode`; writes metadata to `%LOCALAPPDATA%\JoCode\install.json`; optionally adds to User `PATH` (`-AddToPath`); preserves user config/sessions.
  - `uninstall.ps1`: reads `install.json`, removes only the 4 managed files, removes User `PATH` entry **only if `addedToPath == true` and `installDir` matches**, supports `-DryRun`, preserves user data/sessions/repos.
  - `packages/cli/src/services/windows-uninstall.ts:141–155,309–329`: detects `development`, `user-installer`, `standalone`, `upstream-external` (`Anomaly.OpenCode` / `~/.opencode/bin/opencode.exe`), and refuses to auto-delete upstream OpenCode binaries.
  - `packages/cli/src/commands/handlers/uninstall.ts:187–189`: POSIX shell-profile cleanup still matches `.opencode/bin` and `# opencode` (compatibility).
- **Version Detection & Self-Update (`version.ts`, `updater.ts`, `windows-update-policy.ts`, `commands/handlers/upgrade.ts`):**
  - `version.ts:9–12`: falls back to `"local"` / `"local"` / `"cli"` / `"jocode"`.
  - `updater.ts` + `windows-update-policy.ts`: **fails closed** when `JOCODE_UPDATE_MANIFEST_URL` is unset (no fallback to `opencode.ai`, `@opencode/cli`, or `Anomaly.OpenCode`). Blocks all upstream hosts/repos/packages (`isBlockedUpstreamUrl`, `isBlockedUpstreamPackage`). Blocks `npm`, `pnpm`, `bun`, `yarn`, `vp`, `brew`, and `winget` (`blockedMethodError`). Supports only explicit HTTPS `JOCODE_UPDATE_MANIFEST_URL` with strict schema check (`product: "jocode"`, `repository: "Claven07/JoCode"`, matching channel/target, 64-hex SHA-256 with `timingSafeEqual`, size, PE arch), atomic NTFS swap, and manual-swap staging when `jocode.exe` is locked by Windows.
  - **Schema mismatch gap:** `windows-release.yml` emits `release-metadata.json` (`product: "JoCode"`, ZIP `sha256`, `executableSha256`, `workflowRunId`, `commitSha`), whereas `parseJoCodeUpdateManifest` (`windows-update-policy.ts:50–56,267`) expects `{ product: "jocode", repository, channel, version, artifacts: { "windows-x64": { url, sha256, size } } }` pointing to a raw `.exe` URL (because `verifyWindowsArtifactBytes` validates PE header bytes directly).
- **Inherited Compatibility Paths (intentional, documented in `windows-dist.ts:108–127`):**
  - Embedded helper `opencode-pty.exe`, extraction dir `%USERPROFILE%\.cache\opencode\bin`, XDG dirs `.config\opencode`, `.local\share\opencode`, `.local\state\opencode`, `.cache\opencode`, `OPENCODE_DB`, `OPENCODE_DISABLE_FILEWATCHER`, `OPENCODE_DISABLE_AUTOUPDATE`, `OPENCODE_VERSION`, `OPENCODE_CHANNEL`, `OPENCODE_TARGET`.
- **Existing Release Docs (`docs/release/`):** `WINDOWS_INSTALLATION_GUIDE.md`, `WINDOWS_RELEASE_CI.md`, `WINDOWS_RELEASE_READINESS_AUDIT.md`, `WINDOWS_STANDALONE_DISTRIBUTION.md`, `WINDOWS_UPDATE_AND_UNINSTALL.md` all exist.

### 3.2 Minimum Viable Windows CLI Distribution Architecture

1. Build & validate `JoCode-windows-x64-portable.zip`, `.sha256`, `SHA256SUMS`, and `release-metadata.json` via existing `windows-release.yml` on `main` (manual `workflow_dispatch` first, with tags/releases added only after owner approval).
2. Publish those `4` files (plus `install.ps1` / `uninstall.ps1` if distributing them outside the repo) to **GitHub Releases on `Claven07/JoCode`** (unsigned builds labeled explicitly as unsigned, OR Authenticode-signed if a certificate/service is provisioned).
3. Keep `JOCODE_UPDATE_MANIFEST_URL` **unset** (fail-closed manual update) until a JoCode-owned HTTPS manifest matching `parseJoCodeUpdateManifest` is intentionally generated and hosted (with raw `jocode.exe` asset or updated ZIP-extraction updater support).
4. Fix the upstream `repository.url` emitted by `build.ts:295` (and `build-node.ts:153`, `pack.ts:84` when relevant).
5. Disable or gate the active Web UI `https://opencode.ai/changelog.json` fetch (`whats-new.tsx:8` / `renderer.tsx:26`) so standalone Windows CLI users opening the bundled Web UI never contact `opencode.ai`.

---

## 4. Desktop Identity and Packaging Inventory

Desktop (`packages/desktop/`) is **100% still branded and configured as upstream OpenCode**:

| Surface | File & Line | Evidence | Status / Impact |
| --- | --- | --- | --- |
| Package metadata | `packages/desktop/package.json:7–11` | `"homepage": "https://opencode.ai"`, `"author": { "name": "OpenCode", "email": "hello@opencode.ai" }` | Build-time metadata |
| App IDs & product names | `packages/desktop/electron-builder.config.ts:44–48,244–245,262–263,281–282` | `ai.opencode.desktop{,.beta,.dev}`, `"OpenCode Dev"`, `"OpenCode Beta"`, `"OpenCode"` | Active packaging config — installs/identifies as OpenCode |
| Artifact & protocol | `packages/desktop/electron-builder.config.ts:69,199–202,264,283` | `opencode-desktop-${os}-${arch}.${ext}`, `protocols: { name: "OpenCode", schemes: ["opencode"] }` | Active packaging config — hijacks `opencode://` protocol |
| Bundled CLI resource | `packages/desktop/electron-builder.config.ts:112,141,147` | `opencode-cli`, `opencode-cli.exe`, `opencode-cli.version` | Active build/runtime config |
| Windows signing bypass | `packages/desktop/electron-builder.config.ts:206` | `verifyUpdateCodeSignature: false` | **Security risk** — disables update signature verification |
| Auto-update feeds | `packages/desktop/electron-builder.config.ts:248,267,291` | `https://opencode.ai/update/api/{dev,beta,latest}/desktop/opencode/` | **P0 active if packaged** — writes `app-update.yml` pointing at upstream Anomaly servers |
| Linux packaging (inventory) | `packages/desktop/electron-builder.config.ts:16–18,215–231,253,272,295`; `resources/linux/opencode-desktop.desktop:1–10` | `opencode`, `opencode-beta`, `opencode-dev`, `ai.opencode.desktop`, `Exec=/opt/OpenCode/ai.opencode %U` | Upstream Linux metadata (uncommitted target) |
| macOS packaging (inventory) | `packages/desktop/electron-builder.config.ts:153–154,181–198,286–288` | `resources/icons/icon.icns`, `icon.icon`, `dmg`/`zip` | Upstream macOS metadata (uncommitted target) |
| Icons | `packages/desktop/icons/{dev,beta,prod}` + `script/copy-icons.ts:8–14` | Copied directly from upstream channel icon folders | Upstream brand icons (not JoCode logos) |
| Windows NSIS installer | `packages/desktop/resources/windows/installer.nsh:1–54,154–254` | Migrates out of shared `@opencodedesktop` dir; runs `icacls`; `--stage` unpacking | Upstream migration logic |
| AppStream metainfo | `packages/desktop/script/copy-metainfo.ts:7–45` | `ai.opencode.desktop`, `OpenCode`, `Anomaly Innovations Inc.`, `ly.anoma`, `anomalyco/opencode`, `opencode.ai` | Upstream Linux metadata |
| Desktop build CLI fallback | `packages/desktop/script/build.ts:23–30`; `packages/desktop/script/utils.ts:86–121` | If `../cli/dist` lacks target, downloads `@opencode/cli-*@dev\|beta` from npm; copies `bin/opencode.exe` (mismatch vs JoCode's `jocode.exe`!) | **P0 build hazard** — can silently bundle upstream OpenCode CLI or fail against `jocode.exe` |
| Embedded CLI installer | `packages/desktop/src/main/service/desktop-cli.ts:8,43–52,199–226` | `import installer from "../../../../../install?raw"` (macOS-only `/bin/bash -s -- --binary`); returns `~/.opencode/bin/opencode` | **P1** — embeds root `install` (which has `opencode.ai/update/api/latest/cli/npm` at L179 and `OpenCode Installer` copy) |
| Desktop notification icon | `packages/desktop/src/renderer/platform/notifications.ts:49` | `icon: "https://opencode.ai/favicon-96x96-v3.png"` | Active runtime fetch on non-Windows or untagged notifications |
| Updater `User-Agent` | `packages/gui-plugins/src/updater/platform.ts:30` | ``opencode/${channel === "prod" ? "latest" : channel}/${app.getVersion()}/desktop`` | Active in packaged desktop builds with `app-update.yml` |
| Updater persistence key | `packages/gui-plugins/src/updater/main.ts:30` | `from: { settings: "ready", file: "opencode.updater" }` | Compatibility migration key |

*(Note: `packages/desktop/src/main/whats-new.tsx` does not exist; the actual What's New implementation is at `packages/gui-plugins/src/updater/whats-new.tsx`, and the actual Desktop updater implementation is under `packages/gui-plugins/src/updater/{main,platform,renderer,web-driver,machine}.ts(x)`.)*

---

## 5. Updater and Runtime Endpoint Dependency Inventory

| Endpoint / Identifier | File & Line | Classification | Active / Reachable? | Notes & Risk |
| --- | --- | --- | --- | --- |
| `https://opencode.ai/changelog.json` | `packages/gui-plugins/src/updater/whats-new.tsx:8` | **Active production path** | **YES — Web UI & Desktop** | Called unconditionally via `renderer.tsx:26` (`whatsNew(ctx)`) whenever version differs from `seen.value.version` and release notes are enabled. Displays upstream OpenCode notes/media in JoCode! |
| `https://opencode.ai/update/api/{dev,beta,latest}/desktop/opencode/` | `packages/desktop/electron-builder.config.ts:248,267,291` | **Build-time config → Active when packaged** | Packaged desktop only (`main.ts:18` checks `app-update.yml`) | Electron-builder emits `app-update.yml` pointing directly at Anomaly servers; combined with `verifyUpdateCodeSignature: false` (L206), a packaged JoCode Desktop would download/replace itself with OpenCode! |
| `https://opencode.ai/update/api/latest/cli/npm` | `install:179` (embedded raw at `desktop-cli.ts:8`) | Conditional / Embedded | Direct `install` invocation without `--binary`; embedded into Desktop bundle | Downloads upstream OpenCode CLI if run standalone without `--binary`. `desktop-cli.ts:201` passes `--binary` so Desktop menu path skips L179, but still prints `OpenCode Installer` / installs `~/.opencode/bin/opencode`. |
| `https://opencode.ai/v2/install`, `https://raw.githubusercontent.com/anomalyco/opencode/v2/install` | `install:24–25`, `packages/gui-plugins/src/ssh/remote-cli.ts:91`, `packages/gui-plugins/src/wsl/remote-cli.ts:46` | Active external dependency (deferred) | SSH / WSL remote CLI install flows | Installs upstream OpenCode CLI in remote SSH / WSL environments (already deferred from Phase 2C). |
| `https://opencode.ai/favicon-96x96-v3.png` | `packages/desktop/src/renderer/platform/notifications.ts:49` | Active production path | Non-Windows / untagged Desktop notifications | External fetch to `opencode.ai` for notification icon. |
| `https://opencode.ai/oauth/opencode/client.json`, `https://opencode.ai`, `logo_uri` | `packages/core/src/mcp/oauth.ts:37,197–198` | Active production path | MCP OAuth DCR flows (incl. Windows CLI) | Identifies JoCode MCP OAuth client as upstream OpenCode; changing requires a hosted JoCode metadata URL or dynamic registration fallback. |
| `https://opencode.ai/` (`HTTP-Referer`, `X-Title: opencode`) | `packages/core/src/provider-verify.ts:32` | Active production path | OpenRouter verification requests | Attributes JoCode traffic to `opencode.ai`. |
| `OpenCode-User/1.0; +https://opencode.ai` | `packages/core/src/tool/plugin/webfetch.ts:58` | Active production path | `webfetch` tool requests (incl. Windows CLI) | Identifies JoCode HTTP fetches as `OpenCode-User/1.0`. |
| `https://opencode.ai/v2/cli.json` | `packages/cli/src/config/schema.ts:4` | Active schema URL / compatibility | CLI config `$schema` generation | Upstream schema URL (compatibility unless JoCode hosts a schema). |
| `https://opencode.ai/console` | `packages/core/src/console-access.ts:7` | External product integration | OpenCode Console auth | Preserve (legitimate external OpenCode Console integration). |
| `https://opencode.ai/go` | `packages/app/src/session/usage-exceeded-dialogs.tsx:19` | External product integration | OpenCode Go usage dialog | Preserve (legitimate external OpenCode Go integration). |
| `opencode.ai` / `opncd.ai` / `anomalyco/opencode` / `@opencode/cli` / `Anomaly.OpenCode` | `packages/cli/src/services/windows-update-policy.ts:42,92–96`, `updater.ts:134–157` | Safety blocklist / error messages | Active guardrails | **Good:** blocks upstream update targets; do NOT remove. |
| `git+https://github.com/anomalyco/opencode.git` | `packages/cli/script/build.ts:295`, `build-node.ts:153`, `pack.ts:84` | Build-time generation | Emitted into built CLI `package.json` artifacts | Accidental upstream repo URL in generated manifests. |
| `https://update.opencode.ai` / `anomalyco.cloudflareaccess.com` | `services/update/src/index.ts:37–44` | Dormant upstream Worker | Not deployed by JoCode (`deploy-update.yml` is gated to `anomalyco/opencode`) | Upstream Cloudflare D1/Pipelines update service; do not reuse. |
| `https://opencode.ai/docs/...` | `packages/core/src/plugin/skill/opencode.md`, `report.md:16`, `install:519` | Docs reference | Skills / CLI installer output | Uncommitted JoCode docs site; do not invent URLs. |

*(Web updater in `packages/gui-plugins/src/updater/web-driver.ts:8` uses only same-origin Service Worker + `BroadcastChannel("opencode.updater.reset")`; it does **not** contact `opencode.ai`.)*

---

## 6. Release Workflow and CI Dependency Analysis

All `25` workflows in `.github/workflows/` and all scripts in `.github/release/` were inventoried read-only:

| Group | Workflows | Trigger / Guard | Key Dependencies / Branch Compatibility |
| --- | --- | --- | --- |
| **JoCode active Windows CLI (`1`)** | `windows-release.yml` | `workflow_dispatch` only; `permissions: contents: read`; no `github.repository` guard | Works on `main`. Runs `build:windows`, `package:windows`, `validate:windows`, `4` Windows tests, `service-smoke.ts`, `typecheck:tsc`, `bun typecheck`. Uploads unsigned `jocode-windows-x64` artifact (`30d`). `channel` options `latest\|beta\|next\|dev` are metadata labels, not branches. **No GitHub Release publish, no signing, no manifest feed.** |
| **Upstream-gated release/deploy (`10`)** | `release.yml`, `backfill-blockmaps.yml`, `bot-nix-hashes.yml`, `deploy-files.yml`, `deploy-site.yml`, `deploy-update.yml`, `deploy.yml`, `nightly-beta.yml`, `triage-close-linked.yml`, `triage-slop.yml` | `github.repository == 'anomalyco/opencode'` | Inert on `Claven07/JoCode`. `release.yml` assumes `dev`/`beta` branches, AWS IAM `arn:aws:iam::604439173067:role/github/opencode-release`, Secrets Manager, Apple cert/notary, Azure Trusted Signing vars, Cloudflare R2 tokens, and `.github/release/*` scripts (`publish-npm.sh`, `publish-cli.sh`, `publish-desktop.sh`, `publish-homebrew.sh`, `publish-aur.sh`, `publish-docker.sh`, `render-winget.sh`, `publish-discord.sh`). |
| **Un-gated auto-close triage bots (`2`, HIGH RISK)** | `triage-compliance-close.yml`, `triage-pr-standards.yml` | **No repo guard**; reference `ref: 'dev'` | Incompatible with `main`-only policy; switching `dev` → `main` activates automated PR/issue closing on `Claven07/JoCode`. |
| **Un-gated CI checks (`6`)** | `check.yml`, `check-test.yml`, `check-nix.yml`, `check-cli-rs.yml`, `check-process-daemon.yml`, `check-bot-scope.yml` | **No repo guard**; target `dev` (and `beta`) | Inactive on `main` pushes today. Retargeting to `main` activates CI/runner spend (incl. Blacksmith runners, Nix, Rust). |
| **Tag-only un-gated releases (`2`)** | `release-cli-rs.yml` (`cli-rs-v*`), `release-process-daemon.yml` (`process-daemon-v*`) | **No repo guard**; tag-push triggered | Inert unless those tags are pushed. `release-cli-rs.yml` builds upstream `opencode-native` / `opencode`; `release-process-daemon.yml` packs `opencode-pty` / `@opencode/pty`. (`release-process-daemon.yml` only matches `\bdev\b` via `>/dev/null`.) |
| **Other (`4`)** | `check-docs.yml`, `triage-close-issues.yml`, `triage-close-prs.yml`, `triage-contributor.yml` | No `dev`/`beta` match | Inherited upstream workflows (not reviewed line-by-line for triggers in Phase 2D). |

**`.github/release/` directory:** Contains `33+` upstream shell/JS scripts and pinned target configs (`targets/{data,files,legacy,site,update}/`), macOS entitlements (`cli.plist`, `desktop-cli.plist`, `desktop.plist`), and signing helpers (`import-certificate.sh`, `sign-cli-macos.sh`, `sign-desktop-macos.sh`, `verify-signatures-windows.sh`). None are referenced by `windows-release.yml`; all belong to Anomaly's release boundary and should not be reused or altered without an explicit JoCode release-infrastructure design.

**Versioning & tagging:** Root/CLI/Desktop manifests currently sit at `"2.4.4"`. `windows-release.yml` accepts optional `inputs.version` (defaults to `packages/cli/package.json`) and checks `GITHUB_SHA` matches checked-out `HEAD`. No JoCode GitHub Release publishing or tag scheme is wired up yet.

---

## 7. Security and Signing Considerations

- **Unsigned Windows CLI binaries:** `windows-release.yml` performs no Authenticode signing (`README.txt:136` transparently discloses unsigned builds). Users will see Windows SmartScreen warnings until a JoCode code-signing identity (e.g., Azure Trusted Signing or EV/OV certificate) is provisioned. Integrity is currently protected by mandatory SHA-256 verification in `install.ps1` and `windows-dist.ts`.
- **Desktop `verifyUpdateCodeSignature: false` (`electron-builder.config.ts:206`):** Critical security weakness if Desktop auto-updates are ever enabled — combined with `publish.url` pointing at `opencode.ai`, it disables Windows Authenticode verification on downloaded installers.
- **Desktop `electronFuses` (`electron-builder.config.ts:120–131`):** Cookie encryption is enabled and `runAsNode` is disabled (good); `enableNodeCliInspectArguments` is true only on `beta` channel.
- **No upstream credentials/secrets usable on JoCode:** `release.yml` AWS OIDC role (`arn:aws:iam::604439173067:role/github/opencode-release`), Apple notary keys, Azure Trusted Signing vars, and Cloudflare Access team (`anomalyco.cloudflareaccess.com` in `services/update/src/index.ts:42`) are upstream-only.
- **Unverified security disclosure contact:** `SECURITY.md` continues to carry the P0.1 warning that `security@anoma.ly` is an inherited unverified upstream contact. No JoCode security contact or verified GitHub PVR status exists yet.
- **Windows CLI updater safety:** `windows-update-policy.ts` already enforces HTTPS-only (loopback opt-in for tests), blocks upstream hosts/packages, validates `product === "jocode"` and `repository === "Claven07/JoCode"`, checks SHA-256 with `timingSafeEqual`, checks byte size and COFF PE machine type, and uses atomic NTFS rename/rollback.

---

## 8. Distribution Readiness Matrix

| Distribution target | Current state | Required work | Blockers |
| --- | --- | --- | --- |
| **Windows CLI (`windows-x64`)** | Build/package/install/uninstall/CI artifact workflow implemented & hardened; updater fails closed | Disable `whats-new.tsx` upstream fetch; fix `build.ts:295` repo URL; decide GitHub Releases publishing + signing vs unsigned beta; optionally align `windows-arm64` / `x64-baseline` | No GitHub Release publishing step; unsigned (SmartScreen); `release-metadata.json` ≠ `JOCODE_UPDATE_MANIFEST_URL` schema; active `opencode.ai/changelog.json` fetch in Web UI |
| **Windows Desktop** | Upstream OpenCode identity, icons, `opencode://`, `publish.url`, `verifyUpdateCodeSignature: false`, CLI fallback downloads `@opencode/cli` | Full rebrand of `electron-builder.config.ts`, `package.json`, icons, `installer.nsh`, `notifications.ts`, `utils.ts` (`jocode.exe`), `desktop-cli.ts`; disable/repoint updater & remove `opencode.ai` fallbacks; provision Windows signing | No JoCode Desktop commitment, no JoCode icons in Desktop format (`.ico`/`.icns`), no JoCode update feed, no signing identity, `copyBuiltCliToResources` expects `opencode.exe` |
| **Linux CLI** | Upstream multi-target build defs (`build.ts:59–64`, `targetBinaryName` = `opencode`) | Inventory only | No owner commitment; binary name still `opencode`; no CI workflow |
| **macOS CLI** | Upstream multi-target build defs (`build.ts:65–67`, `targetBinaryName` = `opencode`) | Inventory only | No owner commitment; no Apple cert/notary; binary name still `opencode` |
| **npm packages** | `@opencode/cli` manifest + `pack.ts` + `postinstall.mjs` emit upstream `anomalyco/opencode` & `opencode` commands | Inventory only | No owner commitment; no JoCode npm scope/registry ownership |
| **Desktop auto-updates** | `electron-builder.config.ts` points to `https://opencode.ai/update/api/*/desktop/opencode/` with `verifyUpdateCodeSignature: false`; `services/update` is Anomaly's Worker | Remove/disable upstream `publish` URLs or gate behind explicit JoCode feed; enable signature verification | No verified JoCode-owned update feed, hosting, or signing cert |
| **Documentation / community** | READMEs point to `github.com/Claven07/JoCode` + local `docs/release/*.md`; skills/installer/README footers still link `opencode.ai/docs` | Inventory only | No owner commitment to docs site, custom domain, or community server |

---

## 9. P0 / P1 / P2 Findings

| ID | Priority | File & Line | Evidence | Active / Dormant | Impact | Remediation | Owner Approval Required? |
| --- | --- | --- | --- | --- | --- | --- | --- |
| D-01 | **P0** | `packages/gui-plugins/src/updater/whats-new.tsx:8`, `renderer.tsx:26` | `CHANGELOG_URL = "https://opencode.ai/changelog.json"`, called unconditionally in `setup()` before `if (!ctx.desktop)` | **Active (Web UI + Desktop)** | Standalone Windows CLI Web UI users upgrading versions contact `opencode.ai` and see upstream OpenCode release notes/media | Disable/gate `whatsNew` when no JoCode changelog URL is configured (no invented URL) | Yes |
| D-02 | **P0** | `packages/desktop/electron-builder.config.ts:248,267,291,206` | `publish.url: "https://opencode.ai/update/api/{dev,beta,latest}/desktop/opencode/"` + `verifyUpdateCodeSignature: false` | Build-time → Active if packaged | Packaged JoCode Desktop checks Anomaly feeds without signature verification and could overwrite itself with OpenCode | Remove/gate `publish` feeds until JoCode feed exists; require signature verification | Yes |
| D-03 | **P0** | `packages/desktop/electron-builder.config.ts:44–48,69,199–202,245,263,282` | `ai.opencode.desktop*`, `OpenCode`, `opencode://`, `opencode-desktop-*` | Build-time packaging | Packaged Desktop installs, registers `opencode://`, and identifies itself as OpenCode | Full Desktop identity rebrand when Desktop becomes committed (or explicitly mark Desktop unsupported/unshipped) | Yes |
| D-04 | **P0** | `packages/desktop/script/build.ts:30`, `packages/desktop/script/utils.ts:86–121` | `downloadCliToResources` fetches `@opencode/cli-*@dev\|beta`; `copyCliToResources` expects `bin/opencode.exe` | Active Desktop build path | Building Desktop without `../cli/dist` silently bundles upstream OpenCode CLI; with JoCode Windows CLI (`jocode.exe`) copy fails | Disable npm fallback & align executable lookup with `jocode.exe` before any Desktop build | Yes |
| D-05 | **P1** | `packages/cli/script/build.ts:295`, `build-node.ts:153`, `pack.ts:84` | Hardcoded `"url": "git+https://github.com/anomalyco/opencode.git"` in generated `package.json` | Build-time artifact emission | Built CLI package manifests misattribute repository URL to upstream | Update generated `repository.url` to `git+https://github.com/Claven07/JoCode.git` | Yes (small safe batch) |
| D-06 | **P1** | `.github/workflows/windows-release.yml` + `packages/cli/script/windows-dist.ts` vs `windows-update-policy.ts` | Uploads unsigned CI artifacts (`30d`); no GitHub Release publish; `release-metadata.json` schema ≠ `parseJoCodeUpdateManifest` | Active Windows CLI CI | No published release URL, SmartScreen warnings on unsigned `.exe`, self-update permanently `unconfigured` | Decide publishing model (unsigned GitHub Releases vs signed) and whether to keep self-update manual/fail-closed | Yes |
| D-07 | **P1** | `packages/desktop/src/main/service/desktop-cli.ts:8,43–52` + root `install:179` | Embeds root `install` raw (`OpenCode Installer`, `opencode.ai/update/api/latest/cli/npm`, `~/.opencode/bin/opencode`) | Embedded in Desktop bundle; macOS menu install | Carries upstream installer script & OpenCode branding inside Desktop | Decouple/replace when Desktop or POSIX CLI is committed | Yes |
| D-08 | **P1** | `packages/desktop/src/renderer/platform/notifications.ts:49` | `icon: "https://opencode.ai/favicon-96x96-v3.png"` | Active (non-Windows / untagged Desktop notifications) | Fetches upstream favicon asset over network | Remove or replace with local bundled asset when Desktop is worked on | Yes |
| D-09 | **P1** | `packages/core/src/mcp/oauth.ts:37,197–198`, `provider-verify.ts:32`, `tool/plugin/webfetch.ts:58` | `opencode.ai/oauth/opencode/client.json`, `HTTP-Referer: https://opencode.ai/`, `OpenCode-User/1.0; +https://opencode.ai` | Active (incl. Windows CLI) | Outbound MCP OAuth, OpenRouter, and WebFetch requests identify JoCode as OpenCode | Owner decision on neutral UA/referer vs JoCode-owned metadata URL (do not invent URL) | Yes |
| D-10 | **P1** | `packages/cli/package.json:8–10`, `packages/cli/script/pack.ts:21–24`, `Dockerfile:8–16` | Exposes `opencode`/`opencode2` bins; `pack.ts` sets `command: "opencode"`; `Dockerfile` copies/runs `opencode` | Build/packaging config | Non-Windows/npm/Docker paths still emit `opencode` binaries | Defer until Linux/macOS/npm/Docker targets are committed | Deferred |
| D-11 | **P2** | `packages/gui-plugins/src/updater/platform.ts:30`, `main.ts:30` | `User-Agent: opencode/.../desktop`; legacy `opencode.updater` migration key | Active if packaged (`main.ts` migration is compat) | UA leaks OpenCode branding (`opencode.updater` should stay for migration) | Update UA with Desktop rebrand; preserve `from` migration key | Deferred |
| D-12 | **P2** | `packages/desktop/script/copy-metainfo.ts:7–45`, `resources/linux/opencode-desktop.desktop`, `packages/desktop/icons/*` | `Anomaly Innovations Inc.`, `ly.anoma`, `anomalyco/opencode`, upstream icons | Packaging assets (Linux/macOS/icons) | Upstream brand identity in packaged apps | Defer to Desktop rebrand batch | Deferred |
| D-13 | **P2** | `packages/cli/script/package-windows.ts:25`, `windows-dist.ts:19` | Hardcoded `x64` / `JoCode-windows-x64-portable.zip` | Active Windows packaging | Limits CI packaging to `windows-x64` only | Defer `windows-arm64`/`baseline` until needed | Deferred |
| D-14 | **P2** | `triage-compliance-close.yml`, `triage-pr-standards.yml`, `check*.yml`, `release-cli-rs.yml`, `release-process-daemon.yml` | Un-gated upstream workflows referencing `dev`/`beta` or tags | Mostly dormant on `main` today | Risk of accidental PR auto-close or unexpected CI spend/tag publishing | Owner decision: delete, disable, or guard | Yes |
| D-15 | **P2** | `packages/cli/src/config/schema.ts:4`, `packages/core/src/plugin/skill/opencode.md`, `report.md:16` | `https://opencode.ai/v2/cli.json` & `https://opencode.ai/docs/...` | Active schema/skill refs | References upstream schema/docs while JoCode has no committed docs domain | Keep until JoCode decides on hosted schema/docs | Deferred |

---

## 10. Recommended Implementation Sequence (Awaiting Approval)

1. **Batch 2D-1 — Immediate Windows CLI & Web UI Release Safety (small, zero new infra):**
   - Disable/gate `packages/gui-plugins/src/updater/whats-new.tsx` (`renderer.tsx:26`) when no `JOCODE_CHANGELOG_URL` is configured (fixes **D-01** for Windows CLI Web UI + Desktop).
   - Update generated `repository.url` in `packages/cli/script/build.ts:295`, `build-node.ts:153`, and `pack.ts:84` to `Claven07/JoCode.git` (fixes **D-05**).
   - Neutralize outbound `webfetch` UA / OpenRouter headers only if owner confirms exact desired values (**D-09**; keep MCP OAuth `CLIENT_METADATA_URL` only if no replacement URL is ready).
2. **Batch 2D-2 — Windows CLI Publishing & Signing Decision (owner-gated):**
   - Decide whether to add a manual GitHub Release publish job on `Claven07/JoCode` for `windows-release.yml` (unsigned beta labeled clearly vs signed via owner-provisioned certificate) and whether `JOCODE_UPDATE_MANIFEST_URL` stays fail-closed or gets a real schema-aligned manifest generator (**D-06**).
3. **Batch 2D-3 — Desktop Safety Kill-Switch (recommended even if Desktop stays deferred):**
   - Remove/disable upstream `publish.url` feeds (`electron-builder.config.ts:248,267,291`), flip `verifyUpdateCodeSignature` back to safe default (`true`) or remove auto-update publishing, and block `downloadCliToResources` npm fallback (`packages/desktop/script/build.ts:30`) so nobody can accidentally build/ship a JoCode Desktop pointing at `opencode.ai` (**D-02**, **D-04**).
4. **Batch 2D-4 — Full Desktop Rebrand (only if/when owner commits to shipping Desktop):**
   - App IDs, productName, protocols, icons, NSIS `installer.nsh`, `copy-metainfo.ts`, `notifications.ts`, `desktop-cli.ts`, `utils.ts` (`jocode.exe`), `updater/platform.ts` UA (**D-03**, **D-07**, **D-08**, **D-11**, **D-12**).
5. **Batch 2D-5 — Workflow Hygiene (separate PR):**
   - Disable/delete/guard `triage-compliance-close.yml` and `triage-pr-standards.yml`, and decide CI activation on `main` for `check*.yml` (**D-14**).

---

## 11. Explicitly Deferred Items

- Linux CLI and macOS CLI distribution commitments and binary renames (`opencode` → `jocode`).
- npm package publishing (`@opencode/cli` → JoCode scope/registry).
- Docker image (`packages/cli/Dockerfile`, `pack:docker`).
- Desktop app public distribution, installers, icons (`.ico`/`.icns`), and Desktop auto-update server hosting.
- `windows-arm64` and `windows-x64-baseline` CI packaging.
- SSH (`packages/gui-plugins/src/ssh/`) and WSL (`packages/gui-plugins/src/wsl/`) runtime installer/binary migration.
- Updater Beta-to-Stable `migration.description` copy.
- Hosted documentation site, custom domains, community channels, and `opencode.ai/console` / `opencode.ai/go` external integrations.
- `.github/release/*` upstream Anomaly scripts, `services/update/*`, `nix/*`, `strobe.json`, and `sdks/vscode/*`.
- `SECURITY.md` dedicated JoCode contact address.

---

## 12. Questions Requiring Owner Decisions

1. **What's New changelog (`D-01`):** Approve disabling `https://opencode.ai/changelog.json` fetching completely until a JoCode-owned changelog feed exists?
2. **Windows CLI release channel (`D-06`):** Ship initial Windows CLI as **unsigned GitHub Releases** on `Claven07/JoCode` (with SHA-256 verification and SmartScreen disclosure), or wait for a code-signing certificate (e.g., Azure Trusted Signing / OV / EV)?
3. **Windows CLI self-update (`D-06`):** Keep `jocode upgrade` fail-closed/manual (`JOCODE_UPDATE_MANIFEST_URL` unset) for v1, or design a GitHub Releases-hosted manifest matching `parseJoCodeUpdateManifest` (note raw `.exe` vs portable `.zip` decision)?
4. **Desktop safety kill-switch (`D-02`, `D-04`):** Even while Desktop remains uncommitted, approve disabling `opencode.ai/update/api/...` `publish.url`, `verifyUpdateCodeSignature: false`, and `@opencode/cli` npm fallback in `packages/desktop`?
5. **CLI outbound identifiers (`D-09`):** What `User-Agent` / `HTTP-Referer` / `X-Title` should `webfetch.ts` and `provider-verify.ts` send (neutral values without `opencode.ai`, or keep until a JoCode domain exists)? And keep MCP OAuth `CLIENT_METADATA_URL` unchanged until a JoCode-hosted metadata JSON exists?
6. **Workflow hygiene (`D-14`):** Delete, disable, or add `github.repository == 'anomalyco/opencode'` guards to `triage-compliance-close.yml`, `triage-pr-standards.yml`, and un-gated `check*.yml` / tag workflows?
7. **Generated CLI manifests (`D-05`):** Approve updating `repository.url` in `build.ts:295`, `build-node.ts:153`, and `pack.ts:84` to `Claven07/JoCode.git`?

---

## 13. Validation Performed and Limitations

- **Performed (read-only):**
  - Baseline SHA-256 diff fingerprint, branch/HEAD/ahead-behind/staged/modified/untracked inspection.
  - Full reads of `packages/cli/package.json`, `build-windows.ts`, `package-windows.ts`, `windows-dist.ts`, `validate-windows-release.ts`, `build.ts`, `build-node.ts` (L120–175), `pack.ts`, `install.ps1`, `uninstall.ps1`, `updater.ts`, `windows-update-policy.ts`, `windows-uninstall.ts`, `commands/handlers/upgrade.ts`, `opencode-pty.ts`, `ripgrep.ts`, `postinstall.mjs`, `version.ts`, `Dockerfile`, `bin/jocode.cjs`, `bin/opencode.cjs`.
  - Full reads of `packages/desktop/package.json`, `electron-builder.config.ts`, `desktop-cli.ts`, `install-cli.ts`, `installer.nsh`, `opencode-desktop.desktop`, `copy-metainfo.ts`, `copy-icons.ts`, `script/build.ts`, `script/utils.ts`, `notifications.ts`.
  - Full reads of `packages/gui-plugins/src/updater/{main,platform,renderer,web-driver,whats-new,whats-new-machine}.ts(x)`.
  - Reads of `.github/workflows/windows-release.yml`, `release.yml` (signing/secrets/publish matches), `release-cli-rs.yml` (header), `services/update/src/index.ts` (L1–50), root `install` (L1–150 + URL grep), and targeted `git grep` across active packages for `opencode.ai` / `opncd.ai` / `anomalyco/opencode`.
- **Limitations:**
  - Did **not** execute any builds, tests, network calls, or live GitHub API checks (discovery-only, strictly read-only).
  - Did **not** verify online status of `Claven07/JoCode` GitHub Releases, repo secrets, or Actions settings.
  - Did **not** inspect binary contents of `packages/desktop/icons/*` visually (confirmed channel folder structure only).
  - Did **not** inspect all 4 "Other" workflows (`check-docs.yml`, `triage-close-issues.yml`, `triage-close-prs.yml`, `triage-contributor.yml`) line-by-line beyond confirming no `dev`/`beta` match.
  - Initial `git grep` on `packages/core/src/` produced truncated matches inside the generated/large `models-snapshot` or data files; core runtime URL findings above reflect direct non-truncated matches and targeted checks.

---

## 14. Final Git State and Confirmation

- Verified unchanged after creating only `JOCODE_PHASE2D_DISCOVERY_REPORT.md` (checked in the final step below):
  - Branch: `chore/remove-opencode-footprints`
  - HEAD: `656fd4c8a31c00b91a3121aa2cbdc7ff7eb08c2e` (`0` behind / `32` ahead of `origin/main`)
  - Modified tracked files: `365` (`365 files changed, 1735 insertions(+), 1761 deletions(-)`)
  - Staged files: `0`
  - Untracked files: `9` (`8` prior reports untouched + `JOCODE_PHASE2D_DISCOVERY_REPORT.md`)
  - Diff SHA-256: `87d72fde7fc2cf8d83749114d09e8c748a6090da6f748b543301ed2951105d7d`
- **Confirmed:** Zero Git mutations were performed (no staging, commits, pushes, merges, rebases, resets, cleans, branch changes, tags, packages, or releases).
