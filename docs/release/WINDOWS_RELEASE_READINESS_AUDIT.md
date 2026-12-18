# JoCode Phase 8.1 — Windows Release Readiness Audit

**Audit Date:** 2026-12-17
**Repository:** `<repo-root>` (`Claven07/JoCode`, Windows 11 host verification)
**Scope:** Independent, read-only audit of JoCode's readiness for standalone Windows installation, global CLI execution, first-run onboarding, persistence, updates, uninstall, Windows-specific reliability, and legal/release packaging without the source repository present.

---

## 1. Executive Summary

**Overall Verdict: NOT READY FOR INDEPENDENT WINDOWS DISTRIBUTION (`FAIL`)**

JoCode currently operates as an in-repo development fork (`JoCode` v2.4.4, `Claven07/JoCode`) whose runtime features (TUI, SQLite persistence, local HTTP server, Web UI shell, and offline free-model starter fallback) work locally when launched through a `bun link` NTFS junction into the checked-out repository—**but its packaging, branding, global distribution, update, uninstall, and CI release infrastructure are still broken or bound to upstream OpenCode (`anomalyco/opencode`, `opencode.ai`, `@opencode/cli`, `opencode.exe`) and the source tree.**

A clean Windows 11 developer without the source repository cannot independently install, run, update, or cleanly uninstall `jocode` today.

### Critical Blockers (Summary)

1. **Identity & Packaging Split-Brain (`P0`)**:
   - `packages/cli/bin/jocode.cjs` is registered under `"jocode"` in `packages/cli/package.json` for `bun link`, but `packages/cli/script/build.ts` compiles `opencode.exe` with `OPENCODE_CLI_NAME: "'opencode'"`, `packages/cli/script/pack.ts` publishes only `"opencode"` and `"opencode2"` binaries (no `"jocode"` bin entry), `.github/workflows/release.yml` is gated to `github.repository == 'anomalyco/opencode'`, and `Global.Path` stores all Windows user data/config/cache/DB under `...\opencode` (`opencode-local.db` / `opencode.db`).
2. **Broken `npm` / `bun` Global Package Model & Source-Repo Dependence (`P0`)**:
   - `packages/cli/package.json` cannot be packed or installed directly from npm because `"files": ["bin"]` omits compiled code/assets, it depends on six `"workspace:*"` packages plus `"catalog:"` protocol, and platform native packages are only in `devDependencies`.
   - `packages/cli/script/pack.ts` writes a POSIX shell script placeholder named `bin/opencode.exe` (not a Windows PE executable) expecting `node ./postinstall.mjs` to replace it; installs run with `--ignore-scripts` fail immediately on Windows.
   - Copying `packages/cli/bin/jocode.cjs` outside the repo fails with `Failed to locate a compiled JoCode binary or source entrypoint.` unless compiled `@opencode/cli-windows-*` artifacts exist.
3. **Update, Installer & Uninstall Pipelines Point to Upstream OpenCode (`P0`)**:
   - `packages/cli/src/services/updater.ts` queries `https://opencode.ai/update/api/...`, checks package name regex `/^@opencode(?:-ai)?\/cli(?:-node)?$/`, invokes `https://opencode.ai/v2/install` (which requires Git Bash on Windows), and targets WinGet package `Anomaly.OpenCode`.
   - `jocode uninstall` prints POSIX `rm '...'` deletion hints and POSIX shell config paths only (`sh`/`bash`/`zsh`/`fish`), ignoring PowerShell/CMD and `.exe` binaries.
4. **Windows Stability & Tooling Gaps (`P1`)**:
   - **Fixed Channel Port Collisions**: Local default port `28895` (`0x70DF`) and release port `28894` (`0x70DE`) are global per host rather than isolated per user/profile; if occupied, `jocode` subcommands exit with a raw `ServeError` stack trace instead of falling back or naming the owning process (`port-owner.ts` returns `undefined` on `win32`).
   - **Unstable Native File Watcher on Windows CI**: `.github/workflows/check-test.yml` disables file watching on Windows (`OPENCODE_EXPERIMENTAL_DISABLE_FILEWATCHER=true`) and skips the Windows release gate because Bun crashes in the file watcher on Windows runners (~1 in 5 runs), yet production Windows CLI defaults keep file watching enabled.
   - **Slow Cold Startup / Default Test Timeouts**: Cold `jocode --version` via Bun source preload measured **12.6s** (warm ~1.75s) and `--standalone session list` measured **32.8s**, causing 14 CLI unit tests using Bun's default 5s timeout to fail (`exitCode 143`). `standalone.test.ts` (`standalone server exits when its owner is killed`) also fails deterministically on Windows (`Expected: > 0, Received: NaN`).
   - **Source Maps & Dirty Working Tree (`P0/P1`)**: `packages/app/vite.config.ts` unconditionally emits `.js.map` source maps (`2,662` files / `71.49 MB` currently in `packages/app/dist`), which are only deleted when Sentry upload env vars exist; otherwise they pack into CLI releases. Additionally, JoCode's working tree currently has extensive uncommitted modifications and untracked files.

---

## 2. Existing Installation and Launch Architecture (Part A)

### 2.1 Root and CLI Manifests

- **Root manifest** (`package.json`):
  - `"name": "opencode"`, `"description": "JoCode — independent open-source AI coding agent"`, `"version": "2.4.4"`, `"packageManager": "bun@1.4.4"`.
  - `"repository.url": "https://github.com/Claven07/JoCode"`.
  - `"scripts.jocode": "bun --preload ./packages/cli/node_modules/@opentui/solid/scripts/preload.js packages/cli/src/index.ts"`.
  - Uses Bun workspaces (`catalog`, `21` `patchedDependencies` including `bun-pty@0.4.11`, `@ff-labs/fff-bun@0.10.5`, `@modelcontextprotocol/client@2.4.0`, and root `"postinstall": "bun run --cwd packages/core fix-node-pty"`).
  - Root `bunfig.toml` sets `exact = true`, `minimumReleaseAge = 259200`, and `root = "./do-not-run-tests-from-root"` (tests must run inside package directories).
- **CLI manifest** (`packages/cli/package.json`):
  - `"name": "@opencode/cli"`, `"version": "2.4.4"`.
  - `"bin": { "jocode": "./bin/jocode.cjs", "opencode": "./bin/opencode.cjs", "opencode2": "./bin/opencode2.cjs" }`.
  - `"files": ["bin"]`.
  - `"repository"` still points upstream (`https://github.com/anomalyco/opencode.git`).
  - Dependencies rely on six `"workspace:*"` packages (`@opencode/client`, `@opencode/plugin`, `@opencode/schema`, `@opencode/server`, `@opencode/tui`, `@opencode/util`) and `"catalog:"` specifiers, while platform native packages appear in `devDependencies`.

### 2.2 Bin Entry Points and Launchers

1. **`packages/cli/bin/jocode.cjs` (Active local `jocode` launcher)**:
   - Checks `process.env.OPENCODE_BIN_PATH`, cached sibling `.jocode` / `.opencode`, then `findBinary(scriptDir)` looking for `@opencode/cli-${platform}-${arch}` (+ `-baseline`) containing `opencode.exe` on Windows.
   - **No AVX2 detection**: Unlike `opencode.cjs`, `jocode.cjs` omits Windows AVX2 CPU feature detection, always trying `@opencode/cli-windows-x64` before `-baseline`.
   - **Source fallback**: When no compiled binary is found, `jocode.cjs` falls back to spawning `bun(.exe)` with `--preload=<cliRoot>/node_modules/@opentui/solid/scripts/preload.js <cliRoot>/src/index.ts`.
   - Empirically verified: copying `jocode.cjs` outside the repo with no compiled package fails with `Failed to locate a compiled JoCode binary or source entrypoint.` (exit `1`).
2. **`packages/cli/bin/opencode.cjs` & `opencode2.cjs`**:
   - `opencode2.cjs` immediately delegates to `./opencode.cjs`.
   - On Windows `x64`, `opencode.cjs` executes `powershell.exe` / `pwsh` P/Invoke (`IsProcessorFeaturePresent(40)`) with `windowsHide: true` and a `3000ms` timeout to select baseline vs AVX2 binaries.
   - Does **not** fall back to `src/index.ts`. Empirically running `node packages/cli/bin/opencode.cjs --version` without compiled artifacts failed immediately (`It seems that your package manager failed to install the right opencode CLI package...`).

### 2.3 Build, Pack, and Workspace Resolution

- **Bun Single-Executable Compiler (`packages/cli/script/build.ts`)**:
  - Supports 12 targets (Windows targets: `win32-arm64`, `win32-x64`, `win32-x64-baseline`).
  - Hardcodes `const binary = "opencode"` and define `OPENCODE_CLI_NAME: "'opencode'"`.
  - Bundles Solid preload transform, `bun-app-archive.bin` (embedded web UI), compiled `models.dev` snapshot (`modelsSnapshotPlugin`), plugin runtime entries, `rg.exe` (`ripgrep` 16.0.0), `@opencode/pty` (`opencode-pty.exe`), `@parcel/watcher-win32-*`, and `@number0/iroh-win32-*-msvc`.
  - Sets `sourcemap: Script.channel === "dev" || Script.channel === "local" ? "inline" : "none"`.
  - Writes `@opencode/cli-<target>` `package.json` with upstream `anomalyco/opencode.git` metadata.
- **Node SEA Alternate Build (`packages/cli/script/build-node.ts` + `vite.node.config.ts`)**:
  - Vite bundles `dist-node/opencode.mjs` and downloads Node `v26.4.0` from `nodejs.org/dist` (verified against `SHASUMS256.txt`) to produce `opencode2-node.exe`, which extracts native assets at runtime into `os.tmpdir()/opencode-node-<uid|"user">`.
- **NPM Packing (`packages/cli/script/pack.ts` + `postinstall.mjs`)**:
  - Strips workspace dependencies and builds wrapper package `@opencode/cli` referencing optional platform packages (`@opencode/cli-windows-x64`, etc.).
  - **Broken wrapper manifest for JoCode**: Emits `"bin": { "opencode": "./bin/opencode.exe", "opencode2": "./bin/opencode.exe" }`—omitting `"jocode"`.
  - **Shell script masquerading as `.exe`**: `pack.ts` writes an ASCII POSIX shell script (`echo "Error: ... postinstall script was not run." >&2`) at `bin/opencode.exe`. Under `--ignore-scripts` on Windows, Windows cannot execute this stub as a PE binary.
  - Note: `packages/cli/script/pack.ts` only creates archive tarballs/zips directly for Linux (`opencode-<target>`); Windows release `.zip` archives are assembled later in `.github/release/repack-windows.sh` after code signing.

### 2.4 Current `bun link` State, Shells, and External Execution

- **Observed Local State**: `bun` (`1.4.5`), `node` (`v25.1.0`), and `git` (`2.56.0.windows.4`) are installed. `%USERPROFILE%\.bun\bin` holds `jocode.exe`, `opencode.exe`, `opencode2.exe` and `.bunx` shims (`jocode.bunx` invokes `node` on `install\global\node_modules\@opencode\cli\bin\jocode.cjs`). `install\global\node_modules\@opencode\cli` is an NTFS `Junction` directly targeting `<repo-root>\packages\cli`. Global PATH assumes `%USERPROFILE%\.bun\bin` exists (`%APPDATA%\npm` also contains leftover `opencode.ps1`/`opencode2.ps1`).
- **PowerShell & CMD Compatibility**: External project launch via `jocode --version` and `jocode debug paths` succeeded from outside the repo in both PowerShell and `cmd.exe /c`, **strictly because the NTFS junction resolves back into the intact source repository**. Moving/deleting the repo breaks `bun link` immediately.

### 2.5 Distribution Format Feasibility Assessment

| Distribution Option | Current Feasibility | Exact Technical Blocker / Gap |
|---|---|---|
| **1. Standalone Windows Executable (`.exe`)** | **Feasible with remediation (`PARTIAL` architecture, currently `FAIL` for JoCode)** | `packages/cli/script/build.ts` already produces self-contained Bun binaries embedding JS, Web UI (`app-archive.bin`), models snapshot, `rg.exe`, `opencode-pty.exe`, `watcher.node`, and `iroh` (`packages/cli/dist` is currently unbuilt, and compiled CI builds were not re-run locally). **Blocked for JoCode** because `build.ts` outputs `opencode.exe` / `OPENCODE_CLI_NAME="'opencode'"`, upstream `.github/workflows/release.yml` requires `anomalyco/opencode`, and source-repo Web UI `dist` currently leaks `.js.map` source maps. |
| **2. Globally Installable npm-Compatible Package** | **Currently `FAIL` (`jocode` missing + broken Windows stub)** | Packing `packages/cli/package.json` directly fails outside the workspace (`workspace:*`, `catalog:`, `"files": ["bin"]`). Even using `packages/cli/script/pack.ts`, the packed tarball omits `"jocode"` from `bin`, hardcodes `@opencode/cli` & `opencode.exe`, and places a non-PE text stub at `bin/*.exe` that breaks under `--ignore-scripts`. Must instead ship a Node `.cjs` launcher wrapper or Windows-compatible bin resolution and JoCode-owned package scope. |
| **3. Portable Folder Distribution** | **Currently `FAIL` without `build.ts` output** | A compiled standalone `jocode.exe` dropped into a folder is nearly portable **except** it still extracts/writes cache (`%USERPROFILE%\.cache\opencode\bin` for `rg.exe`/`opencode-pty.exe`), config, state, and SQLite DB to user XDG directories (`~/.config/opencode`, `~/.local/share/opencode`) unless `XDG_*` or `OPENCODE_DB` / portable flags are set, and relies on external `git` / Git Bash for VCS and curl updates. |

---

## 3. Runtime Dependency Inventory (Part C)

| Dependency | Classification | Notes & Windows Implementation |
|---|---|---|
| **Bun runtime (`bun.exe` >= `1.4.4`)** | **Development-only / Automatically bundled** (compiled mode) vs **Required** (`bun link` mode) | Today's `jocode` via `bun link` requires `bun.exe` on `PATH` and `packages/cli/src/index.ts`. In compiled `build.ts` artifacts, Bun runtime is embedded inside the `.exe`. |
| **Node.js runtime (`node.exe`)** | **Required** (npm/`.cjs` wrapper mode) / **Optional** (standalone `.exe`) | `jocode.bunx`, `jocode.cjs`, `opencode.cjs`, and `postinstall.mjs` execute via `node`. Node v26.4.0 is bundled inside experimental `build-node.ts` (`opencode2-node.exe`) SEA binaries. Also required at runtime if users install `@opencode/ai` or plugins dynamically via npm/arborist or Node runtime plugins. |
| **SQLite (`bun:sqlite` / `node:sqlite`)** | **Automatically bundled** | Uses built-in `bun:sqlite` (or `node:sqlite` in Node builds) with WAL journaling; no external `sqlite3.dll` required. |
| **Ripgrep (`rg.exe` v16.0.0)** | **Automatically bundled** (compiled `.exe`) / **Downloaded or `PATH` fallback** (dev/source) | `packages/cli/.cache/ripgrep/16.0.0-x86_64-pc-windows-msvc` holds `rg.exe` (`4,074,496 B`). `build.ts` embeds `rg.exe` and extracts to `Global.Path.bin` at runtime; dev mode downloads from GitHub via `C:\Windows\System32\tar.exe` with ASCII relative-path workaround (`packages/core/src/ripgrep/release.ts`). |
| **`opencode-pty` (`opencode-pty.exe`, `@opencode/pty@0.6.0`)** | **Automatically bundled** (optional persistent PTY daemon) | Extracted to `Global.Path.bin` at runtime when bundled; compiled into native Windows executable. Falls back cleanly (`PersistentPty.available = false`) if absent. |
| **`bun-pty` (`0.4.11`) / `@lydell/node-pty` (`1.2.0-beta.12`)** | **Automatically bundled** (shell tool PTY) | Required for interactive PTY shell sessions on Windows ConPTY; patched via root `patchedDependencies`. |
| **Native File Watcher (`@parcel/watcher-win32-*`)** | **Automatically bundled** (optional / unstable risk) | Used for recursive workspace directory watching (`backend: "windows"`). Single-file watching uses `node:fs` `watch({ recursive: false })`. Note: disabled in CI unit tests on Windows due to Bun crashes. |
| **Fast File Finder (`@ff-labs/fff-bun` / `fff_c.dll`)** | **Optional (Disabled by default on Windows)** | `server-process.ts:146-149` sets `fff: process.platform !== "win32"` (disabled on Windows unless `OPENCODE_DISABLE_FFF=0`). |
| **Iroh P2P Tunnel (`@number0/iroh-win32-*-msvc`)** | **Automatically bundled** (optional remote/machine feature) | Used only for `jocode pair --remote` / `machine` remote tunnels. |
| **OpenTUI Native + Photon WASM (`@opentui/core`, `photon_rs_bg.wasm`)** | **Automatically bundled** | Drives TUI rendering, clipboard handling, and image WASM loading (`@opentui/core` is MIT; `photon_rs_bg.wasm` is referenced via `packages/core/src/image/photon-wasm.*`). |
| **PowerShell (`powershell.exe` / `pwsh.exe`)** | **Required** (for npm/`opencode.cjs` x64 AVX2 check) / **Optional** (agent shell execution) | `opencode.cjs` and `postinstall.mjs` invoke `powershell.exe`/`pwsh` `Add-Type` `IsProcessorFeaturePresent(40)`. Restricted environments (ConstrainedLanguageMode, AppLocker, WDAC) can block or stall `Add-Type` C# compilation. Agent `shell` tool auto-selects PowerShell/`cmd`/Git Bash. |
| **Windows `cmd.exe` & `tar.exe`** | **Required (OS built-in)** | `tar.exe` (`C:\Windows\System32\tar.exe`) extracts downloaded ripgrep archives in dev/unbundled mode; `cmd.exe` is used by `.bunx` wrappers and shell fallbacks. |
| **Git (`git.exe`) & Git Bash (`bash.exe`)** | **Optional** (VCS/snapshots/bash tool) / **Required for `curl` updater** | App launches and runs `session list` / `serve` without `git` (verified empirically in sandbox), losing VCS repo/worktree metadata (`gitExecutable` falls back to `"git"`). However, `Updater` `curl` self-update on Windows **requires** Git Bash (`bash.exe` discovered from `git --exec-path` or `OPENCODE_GIT_BASH_PATH`). |
| **Modern Terminal (Windows Terminal / ConPTY / VT)** | **Required for TUI** | Non-TTY or redirected `stdin` emits ANSI/Kitty/OSC capability probes (`\u001b[?2031h...`) and hangs indefinitely (verified empirically timing out at `15s` `ETIMEDOUT` in `probe.ts`). Classic `conhost.exe` without modern VT/Unicode font support degrades glyphs and mouse/bracketed-paste sequences. |
| **Web Browser (Edge / Chrome / default OS handler)** | **Optional** | Needed only to open the Web UI (`http://127.0.0.1:<port>/` or `jocode pair` URLs) or OAuth login URLs via `open` (`11.0.4`). There is **no** embedded WebView in the CLI (`packages/desktop` Electron builds are separate). |
| **Windows Defender / SmartScreen / Code Signing** | **OS Environment Consideration (Critical)** | Unsigned `.exe` / `.node` files trigger SmartScreen warnings and potential Defender quarantine/heuristic scans on extracted temp binaries (`Global.Path.bin` extraction and PowerShell `Add-Type` temp C# compilation). Only CI builds in `anomalyco/opencode` run Azure Trusted Signing (`release.yml`). |

---

## 4. First-Run Lifecycle Analysis (Part B)

Tracing a clean Windows 11 first run (validated against code + sandbox probes):

1. **Launch (`jocode`)**:
   - Currently resolves through `%USERPROFILE%\.bun\bin\jocode.exe` -> `.bunx` -> `node` -> `packages/cli/bin/jocode.cjs` -> spawns `bun.exe` with `@opentui/solid/scripts/preload.js` + `packages/cli/src/index.ts`.
   - `packages/cli/src/index.ts` appends `127.0.0.1,localhost,::1` to `NO_PROXY`, computes `Global.Path`, and parses Effect CLI options.
   - **Cold startup latency observed**: **`12,638 ms`** for `--version`, **`32,785 ms`** for `--standalone session list` (subsequent warm `--version`/path calls drop to **`1,752 ms`**; server HTTP readiness took `2.4s` warm / `12.7s` cold).
2. **Configuration & Data Directory Creation**:
   - `Global.Path` (`packages/util/src/global-roots.ts` & `global.ts`) hardcodes `app = "opencode"`, creating directories under `XDG_*` or defaults: `%USERPROFILE%\.local\share\opencode`, `%USERPROFILE%\.cache\opencode`, `%USERPROFILE%\.config\opencode`, `%USERPROFILE%\.local\state\opencode`, and `%TEMP%\opencode`.
   - **Issue**: Completely ignores Windows idiomatic `%APPDATA%`/`%LOCALAPPDATA%` conventions AND collides with any upstream OpenCode installation.
3. **SQLite Database Initialization**:
   - `packages/cli/src/database-path.ts` opens `opencode-local.db` (local channel) or `opencode.db` (release channels) inside `Global.Path.data`.
   - Enables `PRAGMA journal_mode = WAL`, `synchronous = NORMAL`, `busy_timeout = 5000`, `cache_size = -64000`, `foreign_keys = ON`. Skips POSIX `chmod 0o600` (`if (process.platform === "win32") return`), relying on Windows user-profile ACLs.
   - Runs Drizzle migrations creating **27 tables** (verified in sandbox) and imports any legacy `auth.json` entries.
4. **Credential Storage Initialization**:
   - Credentials are stored in the SQLite `credential` table (not Windows Credential Manager / DPAPI), guarded only by Windows user-profile filesystem ACLs.
5. **Default Theme and Preferences**:
   - TUI (`packages/tui/src/context/theme.tsx`) defaults to bundled theme `"opencode"` in `"dark"` mode; Web UI preloads `localStorage` key `"opencode-theme-id"` defaulting to `"oc-2"` and `"dark"` scheme. Preferences persist via KV/local storage.
6. **Provider Onboarding**:
   - **Models Catalog**: Loads a compiled offline `models.dev` snapshot cleanly (`11` `opencode/*` free models loaded when `OPENCODE_DISABLE_MODELS_FETCH=1` was set in sandbox).
   - **Starter Mode (`packages/core/src/plugin/provider/opencode.ts`)**: Automatically activates the `opencode` provider (`apiKey: "public"`) with free models unless `OPENCODE_DISABLE_FREE_MODELS=1/true` is set.
   - **TUI Onboarding**: `packages/tui/src/routes/home.tsx` checks if any provider/model is active and prompts `/connect` (`jocode auth login`) if missing.
   - **Web UI Onboarding (`packages/app/src/providers/connect/onboarding.tsx`)**: `ProviderOnboardingCard` uses `selectOnboardingState` to show an undismissible (`canDismiss: false`) connect prompt if zero usable models exist, or a dismissible quick-connect card (OpenAI/Anthropic/popular providers, 30-day dismissal) when only starter/free models are active.
7. **Project Selection & Working Directory**:
   - Default `jocode` command treats optional `[directory]` (or `--cwd`, else `process.cwd()`) as project root. Non-existent directory or file target falls back to showing CLI help cleanly (exits `1`, verified after extending timeout past `5s`).
8. **Server Startup & Connection**:
   - **Background service default**: Commands (`jocode`, `jocode session list`, etc.) automatically attempt to elect/start a shared background daemon (`serve --service`) on deterministic localhost port `28894` (`latest/dev/beta/next`) or `28895` (`local`).
   - **Critical First-Run Failure**: If another JoCode instance, profile, or unrelated process already listens on `127.0.0.1:28895` (verified empirically against an existing `serve --service` PID `29936`), every non-`--standalone` command aborts with an unhandled-looking Effect stack trace (`Managed service port 28895 on 127.0.0.1 is already in use by another process`) instead of auto-selecting an ephemeral port or identifying the conflicting PID.
   - **Web UI Access**: There is **no** `jocode web` command in CLI help (`jocode --help`); users must run `jocode serve` (which logs `server password <token>` and binds HTTP on `127.0.0.1`) or `jocode pair` to obtain an authenticated `/auth/connect/:code` browser URL. Unauthenticated `/api/*` requests return HTTP `401` while `/` serves the Web UI shell (`title=JoCode`, HTTP `200`) for interactive browser sign-in.
9. **First Session Creation**:
   - SQLite `session_v2`, `session_message`, `session_part`, `event`, and `project`/`project_directory` rows initialize cleanly on first command/request when port conflicts are absent (`--standalone` succeeded with exit `0`).
10. **Error Recovery When Prerequisites Missing**:
    - **Missing `git`**: Non-fatal for CLI/server (`session list --standalone` exited `0`); VCS integration degrades gracefully.
    - **Missing `node`/`bun` or repo**: Fatal in current `.cjs` distribution unless compiled binary exists.
    - **Non-TTY / piped stdin**: Default `jocode` TUI command hangs indefinitely emitting raw VT capability probes until externally killed (`ETIMEDOUT` at 15s).
    - **Behind Corporate Proxy**: Bun ignores Windows WinINET system proxy; users must configure `HTTPS_PROXY` / `jocode service set env HTTPS_PROXY <url>` manually (`pair.ts` error text still tells users `opencode service set env`).

---

## 5. Update Mechanism Analysis (Part D)

- **Version Source**: `packages/cli/src/version.ts` reads compile-time `OPENCODE_VERSION` / `OPENCODE_CHANNEL`, falling back to `"local"` in source checkouts (`jocode --version` printed `jocode vlocal`).
- **Update Feed & Asset Lookup (`packages/cli/src/services/updater.ts`)**:
  - Polls `https://opencode.ai/update/api/${channel}/${OPENCODE_ARTIFACT}/${distribution}?current=${OPENCODE_VERSION}` (hardcoded upstream OpenCode server).
  - Supported detection methods: `curl`, `npm`, `pnpm`, `bun`, `yarn`, `vp`, `brew`, `winget`.
  - Package detection regex checks `/^@opencode(?:-ai)?\/cli(?:-node)?$/` and `winget` queries hardcoded package ID `Anomaly.OpenCode`.
  - `curl` method downloads `https://opencode.ai/v2/install` (which fetches upstream `@opencode/cli` or OpenCode R2 assets).
  - **Gap on Windows `curl`**: Running `curl`-mode upgrade/install requires **Git Bash** (`OPENCODE_GIT_BASH_PATH` or `git --exec-path/../../../bin/bash.exe`). Pure PowerShell/CMD users without Git for Windows cannot self-update standalone `.exe` builds via `curl`.
- **Download Integrity Verification**:
  - Standalone `install` script delegates download/extraction without native PowerShell Authenticode or MSI/MSIX signature enforcement inside `updater.ts`. (`build-node.ts` and `ripgrep.ts` do verify SHA-256 checksums at build/download time.)
- **Windows File Replacement (`retained-image.ts`, `update-preflight.tsx`)**:
  - Windows locks executing `.exe` binaries in use. JoCode handles this thoughtfully via hardlinks (`opencode-(?:service|upgrade)-(\d+)-[0-9a-f]+\.exe`) in cache/temp before running installers, allowing in-place replacement of the target `.exe`, and cleans/releases links on failure (`updater-install.test.ts` passed all 4 Windows retained-link tests).
  - **Defect**: `RetainedImage` regex (`opencode-...exe`) and `uninstall` assumptions still hardcode `opencode`, and `bun link` checkouts are skipped as source runtimes (`windows leaves a source checkout's runtime alone` passed).
- **Rollback & Schema Compatibility**:
  - No automated binary rollback exists if an upgraded `.exe` fails post-install beyond retaining the failed installer error and removing the temp hardlink.
  - Database Drizzle migrations run forward-only on startup (`database.ts`); downgrading the CLI against a newer migrated DB schema has no downgrade migration path.
- **Uninstall (`packages/cli/src/commands/handlers/uninstall.ts`)**:
  - Preserves user `data`, `config`, and `state` (sessions/credentials) and deletes `Global.Path.cache`.
  - **Windows UX defect**: Only parses POSIX shell RC configs (`bash`, `zsh`, `fish`, `sh`) and tells standalone binary users to run `rm '<binaryPath>'` (`uninstall.ts:113`), which fails/confuses users in CMD/PowerShell where a running `jocode.exe` also cannot delete itself directly without deferred/detached cleanup.

**Suitability Verdict**: **Unsuitable (`FAIL`)** for distributed JoCode Windows releases until endpoints, package names, WinGet ID, PowerShell/native ZIP updater (removing Git Bash requirement), checksum/signature verification, and Windows uninstall cleanup target JoCode infrastructure.

---

## 6. Windows Compatibility Findings (Part E)

| Area | Status / Behavior Observed | Evidence |
|---|---|---|
| **Paths with Spaces** | **PASS (Standalone / Source CLI)** | `USERPROFILE` and `CWD` set to `...\User With Spaces\My Project` succeeded on `jocode debug paths` (`exit=0`) and `jocode --standalone session list` (`exit=0`). The host developer profile path (`C:\Users\<User Name>`) also contains a space. |
| **Non-ASCII Usernames & Paths** | **PARTIAL (`PASS` in tested UTF-8/Node/Bun flows; `rg` archive workaround in place)** | `HOME`, `XDG_*`, and `CWD` in `...\User_用户_प्रोजेक्ट_tést\pŕoj` initialized a git repo and ran `jocode debug paths` (`exit=0`) and `jocode --standalone session list` (`exit=0`, `dbExists=True`). `ripgrep/release.ts` specifically works around `C:\Windows\System32\tar.exe` ANSI codepage mangling via relative paths. Not tested with non-UTF-8 legacy codepage native tools or `@parcel/watcher` active. |
| **Long Paths (>260 chars)** | **FAIL (Process `cwd`) / PASS (`--cwd` flag)** | Even with Windows `HKLM\SYSTEM\CurrentControlSet\Control\FileSystem\LongPathsEnabled = 1`, spawning either `node` (`jocode.cjs`) OR `bun.exe` with `cwd` = `310` chars failed immediately with `uv_spawn ... ENOENT` (and `node` `process.chdir()` threw `ENAMETOOLONG`, whereas `bun` `process.chdir()` succeeded inside an already-running process). Passing `--cwd <310-char path>` from a short process `cwd` succeeded (`status=0`). |
| **Windows Environment Variables** | **PARTIAL** | Respects `XDG_*`, `OPENCODE_*`, `USERPROFILE`, `HOME`, `TEMP`/`TMP`. However, `Global.Path` completely ignores `%APPDATA%` / `%LOCALAPPDATA%` unless `XDG_*` is set, and `tmp` ignores `XDG_*` (uses `os.tmpdir()`). |
| **Process Spawning & Child Cleanup** | **PARTIAL** | `acp.ts` intentionally uses `process.exit(...)` bypassing Effect scope waiting on lease pipe closure. In `task-321`, `standalone server exits when its owner is killed` **FAILED** deterministically (`Received: NaN` PID parse error at `standalone.test.ts:24`). Six Windows process/shutdown tests (`shutdown-deadline.test.ts`, `acp/lifecycle.subprocess.test.ts`, `run/process.test.ts`, `service.test.ts` port-owner tests) are skipped on `win32`. |
| **Ctrl+C / `SIGINT` / Signal Handling** | **PARTIAL** | In `serve` (`task-454`), `srv.kill("SIGINT")` exited cleanly (`sig: "SIGINT"`) within 4s, and `shutdown-deadline.ts` wires `SIGINT`/`SIGTERM`/`SIGHUP`. However, `client/src/effect/service.ts` terminates background services via `process.kill(pid, "SIGTERM")` -> `"SIGKILL"`, which on Windows terminates immediately rather than running POSIX graceful teardown handlers. Interactive `CTRL_C_EVENT` under ConPTY/TUI was not tested interactively. |
| **Port Conflicts** | **PARTIAL (`FAIL` on default service / clear `EADDRINUSE` on `serve`)** | Explicit `jocode serve --port <busyPort>` failed cleanly with `exit=1` and `ServeError`. However, shared background service uses fixed per-channel localhost ports (`28894`/`28895`); when occupied (`PID 29936` on `28895`), all non-`--standalone` commands fail with a stack trace, and `port-owner.ts` returns `undefined` on `win32` instead of identifying the conflicting PID. |
| **Proxy & Localhost Behavior** | **PARTIAL** | Loopback bypass adds `127.0.0.1,localhost,::1` to `NO_PROXY`, and `WebSocket` honors `HTTP_PROXY`/`HTTPS_PROXY` + `NODE_EXTRA_CA_CERTS`. However, Bun ignores Windows WinINET/system proxy settings; corporate proxy users must manually export env vars or run `service set env`. |
| **Terminal Resize & Input Handling** | **PARTIAL / Unverified Interactively** | TUI wires `@opentui/core` resize layout, clipboard, and `SIGINT`; **6 TUI tests are skipped on `win32`** (`editor.test.ts`, `config-watch.test.tsx`, `client-mcp.test.tsx`, `scrollback.surface.test.ts`, `footer.view.test.tsx`, `app-lifecycle.test.tsx`). Launching default TUI with non-TTY/piped `stdin` **hangs indefinitely** emitting VT capability queries (`15s` timeout). |
| **File Locks & SQLite WAL Shutdown** | **PARTIAL** | `serve --stdio` clean stdin-EOF shutdown (`task-398`) checkpointed and removed `-wal` and `-shm` files cleanly (`walAfter=false shmAfter=false`). In contrast, `jocode --standalone session list` (`task-386`) exited `0` while leaving `opencode-local.db-wal` (`403,792 B`) and `opencode-local.db-shm` (`32,768 B`) uncheckpointed on disk. |
| **Orphaned Server Processes** | **PARTIAL** | `serve --stdio` exited cleanly (`pidAliveAfter=false`) when stdin closed **after** startup completed (`2.4s`). However, closing stdin *during* slow cold startup (`15.3s` in `task-454`) caused shutdown timeout requiring `SIGKILL`. Also, `service` daemon intentionally persists in background (observed `PID 29936` running), and `standalone.test.ts` failed on Windows. |

---

## 7. Release Packaging and Legal Review (Part F)

### 7.1 Licensing, Attribution, and Third-Party Compliance

- **Repository License & Attribution**:
  - Root `LICENSE`, `packages/process-daemon/LICENSE`, `packages/ui/LICENSE`, and nearly all workspace `packages/*/package.json` declare **MIT**; `README.md` retains upstream OpenCode attribution.
  - `packages/app/public/assets/OpenMono-OFL.txt` and `packages/app/src/settings/about/notices/notices.ts` store third-party font and upstream attribution notices.
- **Compliance & Attribution Gaps Found (`P1`)**:
  1. **Missing `"license"` metadata in workspace packages**: Five workspace packages (`@opencode/cli-rs`, `@opencode/httpapi-codegen`, `@opencode/lab`, `@opencode/latex`, `@opencode/merman`) omit the `"license"` field in `package.json`. Crucially, `@opencode/tui` depends on `@opencode/latex` and `@opencode/merman`, which are bundled into the CLI.
  2. **Commercial SDK Optional Dependency (`@anthropic-ai/claude-agent-sdk@0.3.301`)**: Listed in `packages/core/package.json` `optionalDependencies` (`SEE LICENSE IN README.md` -> Anthropic Commercial Terms of Service + usage telemetry/feedback notices). Loaded lazily (`packages/core/src/plugin/provider/claude-agent/claude/sdk.ts`) and throws if missing—must remain excluded from compiled standalone bundles and redistributable tarballs unless explicitly vetted.
  3. **Unattributed Non-MIT Runtime/Bundled Dependencies**: Scanning `node_modules/.bun` identified copyleft-lite/font/other licenses requiring notice review in standalone/Web UI distributions:
     - **MPL-2.0**: `@resvg/resvg-wasm@2.6.2`, `satori@0.63.2`, `lightningcss` / `-win32-x64-msvc`, `(MPL-2.0 OR Apache-2.0)` `dompurify@3.4.17` (used in `@opencode/session-ui`), `axe-core@4.13.0` (dev/test).
     - **OFL-1.1 / Font Licenses**: `@ibm/plex@6.4.1` (`OFL-1.1`), `@betteroffice/fonts@0.4.0` (`Apache-2.0 AND OFL-1.1`).
     - **FSL-1.1-MIT**: `@sentry/cli@2.58.6` / `-win32-x64` (build/dev dependency — must never ship).
     - **CC-BY-4.0 / CC-BY-SA-4.0 / Python-2.0 / MIT-or-Apache**: `caniuse-lite`, `commonmark-spec` (verify test-only), `argparse`, `@number0/iroh@1.2.0` (`MIT OR Apache-2.0`).
     - **Ripgrep (`rg.exe`)**: Bundled from `BurntSushi/ripgrep` 16.0.0 dual-licensed `UNLICENSE` / `MIT`; `LICENSE-MIT` and `UNLICENSE` sit in cache alongside shell completions/docs (`build.ts` extracts/embeds `rg.exe`—should include ripgrep copyright/MIT notice in distributed binary notices).

### 7.2 Release Workflow, Artifacts, Checksums, and Artifact Hygiene

- **GitHub Release Workflow (`.github/workflows/release.yml` + `.github/release/*.sh`)**:
  - **Blocked on JoCode Repo**: Workflow `if: github.repository == 'anomalyco/opencode'` prevents any release job from executing on `Claven07/JoCode`.
  - **Branding & Package Targets**: Releases `@opencode/cli`, `@opencode/cli-windows-{arm64,x64,x64-baseline}`, `@opencode/cli-node`, Windows Desktop (Electron), Homebrew, AUR, and WinGet (`Anomaly.OpenCode`), uploaded to Cloudflare R2 (`opencode.ai/files`) and GitHub Releases (`--latest=false`).
  - **Signing & Attestation (upstream design)**: Windows `.exe`/`.node` binaries are designed to use Azure Trusted Signing (`unpack-windows.sh`, signing, `verify-signatures-windows.sh`, `repack-windows.sh`), npm uses OIDC trusted publishing/provenance, and `write-checksums.sh` generates `SHA256SUMS`. None of these secrets/accounts are configured for JoCode yet.
- **Source Maps & Artifact Hygiene (`CRITICAL P0 LEAK`)**:
  - `packages/app/vite.config.ts:42` sets `build: { sourcemap: true }`, and Sentry (`filesToDeleteAfterUpload: "./dist/**/*.map"`) ONLY deletes `.map` files if `SENTRY_AUTH_TOKEN`, `SENTRY_ORG`, and `SENTRY_PROJECT` are all configured.
  - Because JoCode lacks Sentry release credentials (and local builds skip Sentry), **`packages/app/dist` currently contains `2,662` `.js.map` source map files totaling `71.49 MB` out of `160.43 MB` (`44.6%` of the Web UI `dist` payload)**. `packages/cli/script/build.ts` packs `packages/app/dist` via `buildAppArchive()` into `bun-app-archive.bin` inside every CLI executable.
  - By contrast, `build.ts:222` disables CLI JS inline sourcemaps for release channels (`sourcemap: Script.channel === "dev" || Script.channel === "local" ? "inline" : "none"`) and runs `verifySimulationGraph` / PNG leak checks.
- **Uncommitted Local State**: `git status --short` reveals **72 modified tracked files and 24 pre-existing untracked source/test files** across `packages/app`, `packages/core`, `packages/cli`, `packages/server`, `packages/tui`, `packages/protocol`, `packages/client`, and `packages/util`—local state has diverged significantly from git `HEAD`.

---

## 8. Readiness Matrix (Part G)

| Area | Status | Evidence & Required Work |
|---|---|---|
| **Clean Windows Installation** | **FAIL** | **Evidence:** No standalone `jocode.exe` or JoCode installer exists; `.github/workflows/release.yml` is gated to `anomalyco/opencode`; `packages/cli/script/pack.ts` omits `jocode` bin; `packages/app/dist` holds `71.49 MB` of `.map` files. **Required:** Rebrand build/pack/CI targets to JoCode, strip `.map` files from release bundles, produce signed Windows `.zip`/WinGet/npm artifacts. |
| **Global CLI Availability** | **PARTIAL** | **Evidence:** `jocode` works globally on this machine via `bun link` (`%USERPROFILE%\.bun\bin\jocode.exe` + `.bunx` -> NTFS junction into source repo), tested in PowerShell and CMD (`exit=0`). **Fails** if repo moves or on clean machines; packed npm stub is non-PE POSIX shell text. **Required:** Ship standalone PE `.exe` + Node-safe `.cjs` wrapper referencing JoCode npm platform packages. |
| **External Project Launch** | **PARTIAL** | **Evidence:** `jocode debug paths` and `jocode --standalone session list` succeeded from external dirs (`proj`, `User With Spaces`, `Non-ASCII`) and `project-launch.test.ts` passed 4/4 under `--timeout 30000`. Fails without repo, fails in `cwd > 260` chars (`uv_spawn ENOENT`), and default non-standalone commands fail if `127.0.0.1:28895` is occupied (`PID 29936`). **Required:** Repo-free binary resolution, graceful service port fallback, and clear `MAX_PATH` `cwd` guidance. |
| **First-Run Setup** | **PARTIAL** | **Evidence:** Fresh `--standalone` sandbox cleanly created XDG dirs, 27-table SQLite WAL DB (`opencode-local.db`), and loaded offline bundled snapshot (`11` `opencode/*` free models). **Gaps:** All dirs/DBs still use `opencode` paths instead of `jocode` (`%LOCALAPPDATA%/jocode`), shared port `28895` breaks multi-instance/occupied starts, and cold CLI start took `12.6s–32.8s` uncompiled. **Required:** Migrate/namespace `Global.Path` (`app = "jocode"`), fallback port binding, benchmark compiled binary startup. |
| **Provider Onboarding** | **PARTIAL** | **Evidence:** Starter mode activates `opencode` free models offline; Web UI `ProviderOnboardingCard` / `DialogConnectProvider` implements first-run onboarding; `/api/provider` enforces auth cleanly. **Not Verified Live:** Live interactive OAuth/API-key flow & live LLM call blocked by read-only no-network audit rules. Uncommitted local edits exist across provider onboarding code. **Required:** Commit/stabilize provider onboarding edits and verify live API/OAuth flows on Windows. |
| **Session Persistence** | **PARTIAL** | **Evidence:** SQLite WAL schema (27 tables) initializes cleanly in spaces/non-ASCII dirs; `serve --stdio` clean shutdown checkpoints and deletes `-wal`/`-shm`. However, `jocode --standalone session list` exited `0` leaving uncheckpointed `403,792 B` `-wal` and `32,768 B` `-shm` files on disk, and `service` termination uses abrupt Windows `SIGTERM` kills. **Required:** Ensure clean SQLite close/WAL checkpoint on `standalone` client exit. |
| **Web UI Startup** | **PARTIAL** | **Evidence:** `web-ui.test.ts` passed 3/3 (brotli + SPA routing); live `serve` responded on `/` with HTTP `200`, `text/html`, `<title data-sm>JoCode</title>`, while protecting `/api/info` (`401 UnauthorizedError`). **Gaps:** `jocode web` command does not exist (`serve` + `pair` only), `serve --stdio` timed out cold at `15.4s` before listener came up, and `pair.ts` / `server.ts` still instruct `opencode pair`. **Required:** Fix `opencode` command strings, check `serve` cold boot latency compiled, and expose ergonomic browser launch UX (`jocode web` or documented flow). |
| **TUI Operation** | **PARTIAL** | **Evidence:** TUI theme, clipboard, and resize handlers exist; non-interactive CLI subcommands work cleanly. **Gaps:** Launching default `jocode` with piped/non-TTY `stdin` hangs endlessly emitting raw ANSI probes (`15s` `ETIMEDOUT`); 6 TUI test suites are `skipIf(win32)`; `jocode.cjs` lacks Windows AVX2 detection. **Required:** Add non-TTY detection & clean error exit before raw terminal queries, unskip/verify Windows ConPTY TUI tests interactively. |
| **Updates** | **FAIL** | **Evidence:** While Windows retained-link file locking logic (`retained-image.ts`, 4 tests in `updater-install.test.ts`) passed, `updater.ts` queries upstream `opencode.ai`, targets `@opencode/cli` and `Anomaly.OpenCode`, and requires Git Bash for `curl` self-updates. **Required:** Point update feed/installer/WinGet to JoCode, replace Git Bash dependency with pure PowerShell/HTTPS + SHA-256 verification. |
| **Uninstall** | **FAIL** | **Evidence:** `uninstall.ts` only handles POSIX shells (`bash`/`zsh`/`fish`) and instructs `rm '...'`; packed npm package omits `jocode`; standalone Windows self-deletion is unhandled; `bun link` is unmanaged. **Required:** Implement Windows-aware uninstall (PowerShell profile cleanup, Windows binary removal guidance/helper, MSI/WinGet integration). |
| **Release Packaging** | **FAIL** | **Evidence:** `packages/cli/dist` unbuilt; `build.ts` emits `opencode.exe` + upstream repo metadata; `pack.ts` puts a shell script at `bin/opencode.exe`; `release.yml` requires `anomalyco/opencode`; `71.49 MB` of `.map` files sit in `packages/app/dist`; 70+ uncommitted modified files exist. **Required:** Rebrand build/pack/CI scripts, purge `.map` files without Sentry, run full `build.ts` + `service-smoke.ts` on Windows CI runner. |
| **Security & Licensing** | **FAIL** | **Evidence:** Root/workspace MIT attribution preserved, but 5 workspace packages (`cli-rs`, `httpapi-codegen`, `lab`, `latex`, `merman` — two bundled by `tui`) lack `"license"`; `packages/app/dist` exposes `2,662` `.js.map` source maps; `@resvg/resvg-wasm`/`satori`/`lightningcss`/`dompurify` (`MPL-2.0`), `@ibm/plex`/`@betteroffice/fonts` (`OFL-1.1`), `@sentry/cli` (`FSL-1.1-MIT`), `@anthropic-ai/claude-agent-sdk` (commercial ToS) lack complete attribution audit in `notices.ts`; Windows binaries unsigned (SmartScreen risk). **Required:** Add missing workspace licenses, audit & update `NOTICE`/`notices.ts`, strip `.map` files, verify commercial SDK exclusion, set up Windows Authenticode signing. |

---

## 9. P0 / P1 / P2 Prioritized Remediation Roadmap

### P0 — Release Blockers (Must Fix Before Any Independent Windows Release)

1. **Decouple & Rebrand CLI Build, Pack, and Wrapper Scripts (`packages/cli`)**:
   - Update `packages/cli/script/build.ts` (`binary = "jocode"`, `OPENCODE_CLI_NAME: "'jocode'"`, `repository` URLs) and `packages/cli/script/pack.ts` (`bin: { jocode: ... }` + real `.cjs` shim or PE placeholder—never POSIX shell script `.exe` stubs).
   - Add Windows AVX2 CPU feature detection to `packages/cli/bin/jocode.cjs` (matching `opencode.cjs`) and point package lookups to JoCode's npm package scope (`@jocode/cli` / `@jocode/cli-windows-*`).
2. **Eliminate Source-Map Leakage in Embedded Web UI (`packages/app/vite.config.ts`, `packages/cli/script/app-assets.ts`)**:
   - Change `sourcemap: true` to conditional (`false` or `hidden` deleted prior to `buildAppArchive()`) so `71.49 MB` of `.js.map` files never enter CLI executables when Sentry upload env vars are absent.
3. **Namespace User Storage & Ports (`packages/util/src/global-roots.ts`, `service-config.ts`)**:
   - Switch `app = "jocode"` (or idiomatic Windows `%LOCALAPPDATA%\JoCode` / `%APPDATA%\JoCode` with optional one-time migration check) and move service default ports out of upstream OpenCode defaults (`28894`/`28895`), plus fall back gracefully (or auto-select free port / report owning PID via `Get-NetTCPConnection`) on `EADDRINUSE`.
4. **Overhaul Updater, Installer & Uninstall for JoCode on Windows (`updater.ts`, `uninstall.ts`, `install`)**:
   - Point version feed, WinGet manifest, and npm package regex away from `opencode.ai` / `Anomaly.OpenCode` / `@opencode/cli` to JoCode's own release feed/repository.
   - Replace Windows Git Bash requirement for standalone updates with native HTTPS + SHA-256 verification (ZIP extraction via built-in PowerShell/`.NET`/`tar.exe`) keeping existing retained hardlink swap logic.
   - Update `uninstall.ts` with PowerShell/CMD instructions and Windows-compatible cleanup.
5. **Stabilize Repository State & Enable JoCode CI Release Pipeline (`.github/workflows/release.yml`, `check-test.yml`)**:
   - Review/commit all pending Phase 1–7 changes, remove the `anomalyco/opencode` workflow guard, and run `build.ts --single` + `service-smoke.ts` on Windows CI runners.
6. **Resolve Licensing & Commercial Dependency Hygiene**:
   - Add `"license": "MIT"` to `cli-rs`, `httpapi-codegen`, `lab`, `latex`, `merman`; ensure `@anthropic-ai/claude-agent-sdk` and `@sentry/cli` never bundle into distributed standalone binaries; document `MPL-2.0`, `OFL-1.1`, `UNLICENSE`/`MIT` (`ripgrep`), and `Apache-2.0` (`iroh`) notices in `LICENSE`/`NOTICE` & `notices.ts`.

### P1 — High-Priority Windows Reliability & UX Fixes

1. **Non-TTY Launch Guard**: Detect `!process.stdin.isTTY || !process.stdout.isTTY` in default TUI entrypoint before emitting VT capability queries (`\u001b[?2031h...`) so piped/scripted invocations exit promptly with usage guidance instead of hanging.
2. **Investigate & Fix `standalone.test.ts` Failure + Bun Windows File Watcher Crashes**: Fix `standalone server exits when its owner is killed` PID parsing failure on Windows (`Expected: > 0, Received: NaN`) and resolve or guard `@parcel/watcher` Windows crashes rather than relying on CI-only `OPENCODE_EXPERIMENTAL_DISABLE_FILEWATCHER=true`.
3. **Checkpoint SQLite WAL Cleanly on Client Exit**: Ensure `jocode --standalone <cmd>` flushes/closes DB cleanly (`wal_checkpoint(TRUNCATE)`) rather than leaving `~400 KB` `-wal`/`-shm` files on disk after exit.
4. **Fix Hardcoded `opencode` User-Facing Hints & Docs**: Update `pair.ts` (`opencode pair --remote`, `opencode service set env`) and `packages/server/src/handlers/server.ts:42` (`opencode pair`).
5. **Configure Windows Authenticode Signing & Clean Long-Path Error Messages**: Prevent Windows SmartScreen blocks on released `.exe`/`.node` artifacts; intercept >259-char `cwd` limits with a clear actionable message instead of `uv_spawn ENOENT`.
6. **Graceful Windows Background Service Shutdown**: Replace POSIX `SIGTERM` direct-kill assumptions in `packages/client/src/effect/service.ts` with HTTP/IPC shutdown endpoints before process termination so Windows services run cleanup finalizers cleanly.

### P2 — Polish & Distributability Improvements

1. **Compiled Binary Startup Benchmarking**: Verify compiled `jocode.exe` startup time eliminates the `12.6s` cold / `1.75s–11s` warm source-mode penalty observed under `bun link` + Solid preload (and unblocks Windows unit tests running under 5s default timeouts).
2. **Portable Mode Switch (`--portable` / adjacent `.jocode` data root)**: Allow portable USB/folder installs to keep config/DB self-contained rather than writing into `%USERPROFILE%`.
3. **Ergonomic Browser Launch (`jocode web` or auto-open option)**: Surface Web UI launch directly in CLI help alongside `serve` and `pair`.
4. **Unskip & Run Windows TUI / Shutdown Test Suites**: Port or replace POSIX-only skips in `tui/test/*` and `cli/test/{shutdown-deadline,service,service-lifecycle,acp/lifecycle.subprocess}.test.ts` using ConPTY/Windows job-object primitives.

---

## 10. Exact Commands and Test Evidence

All runtime checks ran strictly in disposable `%TEMP%\jocode-sb*` directories with isolated `HOME`, `USERPROFILE`, `OPENCODE_TEST_HOME`, `XDG_*`, `TEMP`, `TMP`, and `OPENCODE_DISABLE_AUTOUPDATE=1`, `OPENCODE_DISABLE_MODELS_FETCH=1`, `OPENCODE_DISABLE_LSP_DOWNLOAD=1`, `OPENCODE_DISABLE_DEFAULT_PLUGINS=1`, leaving real user configuration and pre-existing background service (`PID 29936` on `127.0.0.1:28895`) untouched.

1. **Environment & `bun link` State**:
   - Tools: `bun 1.4.5`, `node v25.1.0`, `git version 2.56.0.windows.4`, `HKLM LongPathsEnabled = 1`.
   - `%USERPROFILE%\.bun\bin` holds `jocode.exe`, `opencode.exe`, `opencode2.exe`, `jocode.bunx`; `install\global\node_modules\@opencode\cli` is an NTFS `Junction` into `<repo-root>\packages\cli`.
2. **Targeted Unit Test Run 1 (`packages/cli`, default 5s timeout)**:
   - Command: `Set-Location '...\packages\cli'; bun test test/project-launch.test.ts test/default-directory.test.ts test/standalone.test.ts test/serve-port.test.ts test/web-ui.test.ts test/upgrade.test.ts test/updater-install.test.ts test/service.test.ts test/shutdown-deadline.test.ts`
   - Result: **81 pass, 9 skip, 15 fail, 11 errors** across 105 tests / 9 files in `218.38s` (`service.test.ts` passed all 29 non-skipped tests with 3 skipped; `updater-install.test.ts` passed all 39 non-skipped tests with 4 skipped; `web-ui.test.ts` passed 3/3; `serve-port.test.ts` passed 7/7; `shutdown-deadline.test.ts` skipped 2/2; `project-launch.test.ts` passed 3/4 with 1 timeout; 14 total failures were 5000ms timeouts; 1 was `standalone.test.ts:24` `NaN` failure).
3. **Targeted Unit Test Re-Run (`packages/cli`, `--timeout 30000`)**:
   - Command: `Set-Location '...\packages\cli'; bun test --timeout 30000 test/default-directory.test.ts test/project-launch.test.ts test/standalone.test.ts test/upgrade.test.ts`
   - Result: **16 pass, 2 fail, 1 error** across 18 tests / 4 files in `175.78s` (`default-directory.test.ts` 2/2 pass at `5070ms` & `3017ms`; `project-launch.test.ts` 4/4 pass at `2.3ms`–`8679ms`; `upgrade.test.ts` 10/11 pass at `10.9s`–`13.5s` each, 1 fail from two spawns exceeding `30s`; `standalone.test.ts` still failed at `1610.51ms`: `Expected: > 0, Received: NaN`).
4. **Disposable Sandbox Launch, Paths, Spaces, Non-ASCII, Missing-Git & Long-Path Probes**:
   - `jocode --version` (external dir, PowerShell): `exit=0`, `jocode vlocal` (`12,638ms` cold); `cmd /c jocode --version`: `exit=0`; `jocode debug paths`: `exit=0` (`1,752ms`), all XDG paths under `.../opencode/opencode-local.db`.
   - `node packages/cli/bin/opencode.cjs --version`: `exit=1` (fails without `@opencode/cli-windows-x64`).
   - Copied `jocode.cjs` without repo (`orphan-bin`): `exit=1` (`Failed to locate a compiled JoCode binary or source entrypoint.`).
   - Clean `jocode session list` (without `--standalone`): `exit=1` (`Managed service port 28895 on 127.0.0.1 is already in use by another process`, colliding with existing `PID 29936`).
   - `jocode --standalone session list` (clean sandbox): `exit=0` (`32,785ms`), created SQLite WAL DB (`27` tables, `journal_mode=wal`), left `403,792 B` `-wal` and `32,768 B` `-shm` on exit.
   - `jocode --standalone models` (offline): `exit=0`, `11` `opencode/*` free models loaded.
   - Spaces (`User With Spaces\My Project`), Non-ASCII (`User_用户_प्रोजेक्ट_tést\pŕoj` + `git init`), and `PATH`-without-`git`: `--standalone session list` exited `0` in all three (`dbExists=True` in non-ASCII).
   - Long path (`309`–`310` chars with `LongPathsEnabled=1`): `node chdir` failed `ENAMETOOLONG`; `uv_spawn` for both `bun.exe` and `node` failed `ENOENT`; `bun` `--cwd <310-char>` from normal process `cwd` succeeded (`status=0`).
5. **Disposable Server, Web UI, Port Conflict, Non-TTY & Shutdown Probes**:
   - `serve` on occupied port `56194`: `exit=1`, `ServeError`.
   - `serve --stdio` clean lifecycle: ready in `2,414ms` (warm cache), served HTML `<title data-sm>JoCode</title>` (`200`), closed cleanly (`code=0, sig=null`) on `stdin.end()`, and removed `-wal`/`-shm` (`walAfter=false, shmAfter=false, pidAliveAfter=false`).
   - Plain `serve --hostname 127.0.0.1 --port 57414`: ready in `12,703ms`, logged generated password, returned `401 UnauthorizedError` on `/api/info` and `/api/provider`, served `/` Web UI (`200`, `text/html`, `title=JoCode`), and exited on `srv.kill("SIGINT")` (`code=null, sig="SIGINT"`).
   - Non-TTY `jocode --standalone <proj>` with closed `stdin`: timed out at `15,000ms` (`ETIMEDOUT`) after emitting VT capability probes (`\u001b[?2031h...`).
6. **Artifact & License Inspection**:
   - `packages/app/dist`: `5,566` files / `160.43 MB`, including `2,662` `.js.map` files / `71.49 MB`. `packages/cli/dist`: absent.

---

## 11. Explicit Limitations and Unverified Areas

1. **Compiled `.exe` (`bun run build --single`) & `pack.ts` Execution**: Per read-only audit constraints, `packages/cli/script/build.ts` and `packages/cli/script/pack.ts` were analyzed by full source inspection rather than executed (avoiding side effects to `packages/cli/dist` and `.cache`). Runtime startup speed, native extraction from `$bunfs` (`B:\~BUN\...`), and `service-smoke.ts` against compiled `opencode.exe` are **`NOT VERIFIED`** on this host.
2. **Interactive TUI ConPTY Rendering & Keyboard/Resize**: Visual rendering, mouse selection, interactive `Ctrl+C` prompt clearing, and window resize inside Windows Terminal / `conhost.exe` / VS Code integrated terminal were not tested in an attached interactive ConPTY session (`NOT VERIFIED`).
3. **Live Provider Onboarding & Networked Updates**: Strict no-network constraints prohibited running `jocode auth login`, sending live LLM requests, checking `models.dev` fetches, or calling `upgrade` / `install` endpoints.
4. **Full Monorepo Windows Test & Typecheck Suite**: Only targeted `packages/cli` suites (`9` files directly related to launch, service, port, upgrade, and web UI) were executed; `packages/core`, `packages/tui`, `packages/server`, and Playwright E2E/desktop packages were not run in full.
5. **Windows Defender, SmartScreen & Clean-VM Install**: Clean Windows 11 VM testing without preinstalled dev runtimes (`bun`, `node`, `git`) and SmartScreen behavior on unsigned binaries were not exercised on this developer workstation.
6. **Electron Desktop Packaging (`packages/desktop`)**: Audited only for release pipeline linkage (`electron-builder.config.ts` / `release.yml`), not built or run as an installer.
