# JoCode Windows Standalone Executable Distribution

**Status:** Implemented for `windows-x64` (Phase 8.2)
**Primary artifact directory:** `packages/cli/dist/windows-x64/`
**Executable:** `packages/cli/dist/windows-x64/jocode.exe`

## Overview

JoCode supports building a self-contained Windows x64 CLI executable (`jocode.exe`) using Bun's single-file executable compilation (`Bun.build({ compile })`). The generated distribution runs from any Windows directory in PowerShell or CMD without requiring Bun, Node.js, or the JoCode source repository to be present.

JoCode uses `@jocode/*` package names, `jocode` configuration, data, state and cache directories (`jocode.db`, `.config/jocode`, `.local/share/jocode`, `.cache/jocode`), and `JOCODE_*` environment variables alongside the standard `XDG_*` overrides. Legacy-named directories, database files and environment variables are still read as compatibility fallbacks (see `packages/util/src/global.ts` and `packages/cli/src/database-path.ts`), so existing user data and credentials remain usable.

## Build Architecture

- **`packages/cli/script/build-windows.ts`** (`bun run build:windows` in `packages/cli`):
  - Defaults `JOCODE_VERSION` from `packages/cli/package.json` (`2.4.4`) when unset.
  - Defaults `JOCODE_CHANNEL` to `dev` for `0.0.0-*` versions and `latest` otherwise.
  - Defaults `JOCODE_TARGET` to `windows-x64` (or `windows-x64-baseline` when `--baseline` is passed).
  - Appends `--skip-install` for host-native `windows-x64` builds so workspace dependencies are compiled without mutating lockfiles.
- **`packages/cli/script/build.ts`**:
  - Compiles entrypoints `./src/index.ts`, `./src/photon-worker.ts`, and `./src/claude-folder-worker.ts` with `bytecode: true`, `minify: true`, `splitting: true`, and `sourcemap: "none"` for release channels (`sourcemap: "inline"` only on `dev`/`local`).
  - Sets Windows user-facing output binary name to `jocode` (`jocode.exe`), embeds `JOCODE_CLI_NAME: "jocode"`, and configures runtime `execArgv` (`--smol`, `--user-agent=jocode/<channel>/<version>/cli`, `--use-system-ca`, `--no-warnings`, `--`).
  - Externalizes `node-gyp` and `@anthropic-ai/claude-agent-sdk` (optional commercial dependency).
  - Outputs the legacy npm-layout package directory (`packages/cli/dist/cli-windows-x64/bin/jocode.exe` and `package.json`) and stages the standalone distribution folder (`packages/cli/dist/windows-x64/`).
- **`packages/cli/script/windows-dist.ts`**:
  - Defines `WINDOWS_ARTIFACT_FILES` (`jocode.exe`, `LICENSE`, `THIRD_PARTY_NOTICES.txt`, `README.txt`), `platformTarget`, `targetBinaryName`, `targetBinaryFile`, `resolveCatalogSpec`, `renderWindowsReadme`, `renderThirdPartyNotices`, `stageWindowsArtifact`, and `validateWindowsArtifactDir`.
- **Launcher & Smoke Scripts**:
  - `packages/cli/bin/jocode.cjs` resolves `jocode.exe` first on `win32` and still accepts a legacy-named executable as a fallback. When it finds no compiled binary, it runs the source entry point (`packages/cli/src/index.ts`) with Bun, which is the source-checkout fallback. `packages/cli/script/service-smoke.ts` smoke-tests the built `jocode.exe`.

### Target Support

| Target | Status | Notes |
| --- | --- | --- |
| `windows-x64` | Supported & Verified | Primary Windows distribution target (`PE:x64`). |
| `windows-x64-baseline` | Configurable | Selectable via `--baseline` or `--target=windows-x64-baseline`; not hardware-verified on pre-AVX2 CPUs in this repo. |
| `windows-arm64` | Not Supported | Retained in target table, but bundled `bun-pty` (`rust_pty.dll`) and local workspace native prebuilds lack `win32-arm64` artifacts. |

## Maintainer Prerequisites & Build Commands

### Prerequisites

- Windows x64 host with **Bun** installed (`v1.4.5` verified in this workspace).
- Workspace dependencies installed from the repository root (`bun install`).
- Internet access on cold cache if `packages/cli/.cache/ripgrep/16.0.0-x86_64-pc-windows-msvc/` or `packages/cli/.cache/models-snapshot` has not been populated yet (or pass `--skip-ripgrep` / `--skip-web-ui` when appropriate).
- Set `NODE_OPTIONS=--max-old-space-size=4096` before building so Vite bundling of the production Web UI (`packages/app`) does not run out of heap memory.
- A release also needs the `jocode-pty` helper for persistent terminals. Build it in `packages/process-daemon` with `cargo build --locked --release` (Rust from `rust-toolchain.toml`, Zig 0.16.0 and the pinned Ghostty source; see that package's README), then set `JOCODE_PTY_BIN` to the `jocode-pty.exe` it produced. `bun run build:windows` without it still works, but `package:windows` and `validate:windows` reject the result.

### Build Commands (PowerShell)

```powershell
$env:NODE_OPTIONS = "--max-old-space-size=4096"
$env:JOCODE_PTY_BIN = (Resolve-Path packages/process-daemon/target/release/jocode-pty.exe).Path
Set-Location packages/cli
bun run build:windows
```

Additional supported options:

- `bun run build:windows -- --baseline` — target `windows-x64-baseline`.
- `bun run build:windows -- --skip-web-ui` — skip Vite bundling and embed an empty Web UI archive (faster CLI-only iteration; omit for release builds).
- `bun run build:windows -- --skip-ripgrep` — build without embedding `rg.exe` (for offline builds supplying `rg` on `PATH`).
- `bun run build -- --single` — generic single-target host build via `packages/cli/script/build.ts` (also stages `packages/cli/dist/windows-x64/` on `win32`).

## Deterministic Artifact Layout

`packages/cli/dist/windows-x64/` contains strictly these four files (validated by `validateWindowsArtifactDir` and `verifyArtifact`):

```text
packages/cli/dist/windows-x64/
  jocode.exe               # Standalone Windows x64 PE executable (269,148,160 bytes in v2.4.4 build)
  LICENSE                  # MIT License, copied from the repository root
  THIRD_PARTY_NOTICES.txt  # Licenses of everything the build bundled (packages/script/src/notices.ts)
  README.txt               # End-user quick start, asset/override paths, and limitations
```

Excluded by `verifyArtifact` and `validateWindowsArtifactDir`: `node_modules`, `.git`, `.cache`, `.env*`, `.map`, `.pdb`, `.sqlite`, `.db`, `.wal`, `.shm`, and `.log`.

## Runtime Dependencies & Asset Resolution

### Embedded in `jocode.exe`

- **Bun v1.4.5 runtime (`bun-windows-x64`)**, including built-in `bun:sqlite`.
- **Production Web UI archive** (`packages/cli/.cache/bun-app-archive.bin`, `2,904` entries, `0` `.map` files), served by `jocode.exe serve` at `/` and `/_assets/*`.
- **Offline `models.dev` catalog snapshot** (`modelsSnapshotPlugin`), supporting `jocode.exe --standalone models` without network access.
- **`@opentui/core-win32-x64`** (`opentui.dll` and tree-sitter `.wasm` modules) for terminal UI rendering.
- **`bun-pty`** (`rust_pty.dll`) for ConPTY shells, and the **`jocode-pty`** helper (`jocode-pty.exe`, from `JOCODE_PTY_BIN` or a `@jocode/pty-win32-x64` package) for persistent terminals.
- **`ripgrep 16.0.0`** (`rg.exe`) for file and content search (`@jocode/FileSystem/Search` defaults to ripgrep on Windows).
- **`@silvia-odwyer/photon-node`** (`photon_rs_bg.wasm` + worker) for image processing.
- **`@parcel/watcher-win32-x64`** (`watcher.node`) and **`@number0/iroh-win32-x64-msvc`**.

### Extracted at Runtime

On first use of persistent shell/PTY or ripgrep search (when `rg` is not on `PATH`), embedded helper binaries are SHA-256 verified and extracted under `%XDG_CACHE_HOME%\jocode\bin\` (default `%USERPROFILE%\.cache\jocode\bin\`):

- `jocode-pty.exe` -> `.../jocode/bin/jocode-pty/<version>-<hash>/jocode-pty.exe`
- `rg.exe` -> `.../jocode/bin/ripgrep/16.0.0-<hash>/rg.exe`

### Optional External Tools

- **`git.exe` (Git for Windows)**: Optional for launching `jocode.exe`, running the TUI, editing files, creating sessions, or starting `jocode.exe serve`; required for Git repository detection, branch metadata, diffs, and worktrees.

## User Data, Configuration & Isolation Overrides

By default, standalone `jocode.exe` uses standard XDG folders under `%USERPROFILE%`:

- Config: `%USERPROFILE%\.config\jocode` (`XDG_CONFIG_HOME`)
- Data & SQLite DB (`jocode.db`): `%USERPROFILE%\.local\share\jocode` (`XDG_DATA_HOME`, `JOCODE_DB`)
- State: `%USERPROFILE%\.local\state\jocode` (`XDG_STATE_HOME`)
- Cache & extracted binaries: `%USERPROFILE%\.cache\jocode` (`XDG_CACHE_HOME`)

For isolated environments or CI smoke runs, override `HOME`, `USERPROFILE`, `XDG_DATA_HOME`, `XDG_CONFIG_HOME`, `XDG_STATE_HOME`, `XDG_CACHE_HOME`, and `JOCODE_DB`. Passing `--standalone` runs an isolated per-invocation server rather than connecting to an installed background service.

## Verification

Run verification from `packages/cli` (repository root blocks `bun test` by policy):

```powershell
Set-Location packages/cli
bun test test/windows-standalone-dist.test.ts
bun run script/service-smoke.ts
bun typecheck
```

Then run workspace-wide checks from the repository root:

```powershell
Set-Location ../..
bun run check
```

Notes on test coverage:
- `test/windows-standalone-dist.test.ts` covers target naming, staging/exclusion validation, notices generation, `jocode.cjs` packaged resolution, and (when `packages/cli/dist/windows-x64/jocode.exe` is present) an end-to-end smoke check in an external directory with spaces and non-ASCII characters (`tést`) without Bun or Node on `PATH`.
- Interactive TUI ConPTY rendering (`jocode.exe --standalone`) and standalone `serve` + restart SQLite session persistence have been smoke-verified against copied artifacts outside the repository.
- Live LLM completion calls that require real provider API credentials remain **NOT VERIFIED** in automated tests.

## Known Limitations

- **Unsigned executables**: Builds are currently unsigned (no Authenticode code-signing certificate) and may trigger Microsoft Defender SmartScreen warnings. Verify the downloaded archive's SHA-256 hash with built-in PowerShell (`Get-FileHash .\JoCode-windows-x64-portable.zip -Algorithm SHA256` against `SHA256SUMS`) before execution; checksum verification checks integrity against the published hash only and does not prove publisher identity or replace code signing.
- **TUI requires an interactive console / ConPTY**: Launching bare `jocode.exe` or `jocode.exe --standalone` expects a real interactive console (Windows Terminal, PowerShell console, or CMD). Non-interactive automation should invoke subcommands (`serve`, `run`, `models`).
- **Updater & uninstall safety policy**: Self-updates from inherited upstream endpoints and packages are blocked, unconfigured standalone builds report updates unavailable cleanly, and `jocode uninstall` emits safe Windows PowerShell/CMD instructions preserving user data; see [WINDOWS_UPDATE_AND_UNINSTALL.md](./WINDOWS_UPDATE_AND_UNINSTALL.md).
- **Console codepage in shell tool output**: `cmd.exe` defaults to the active OEM codepage (e.g., CP437/CP850), so non-ASCII characters echoed back by `cmd /c cd` can appear replacement-encoded on stdout even while JoCode passes exact UTF-8 working directories in `cwd` and API metadata.
