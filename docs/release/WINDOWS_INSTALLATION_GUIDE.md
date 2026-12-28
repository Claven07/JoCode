# JoCode Windows x64 Installation Guide

This guide covers installing, running, updating, and uninstalling standalone **JoCode** on Windows 11 / Windows 10 (`x64`) without administrator privileges, Bun, Node.js, or the source repository.

---

## Distribution Options

| Distribution | Artifact | Best For |
| --- | --- | --- |
| **Portable ZIP Archive** | `packages/cli/dist/release/JoCode-windows-x64-portable.zip` (`134,576,439` bytes) | Extracting to any folder or USB drive and running directly without modifying PATH |
| **User-Level PowerShell Installer** | `packages/cli/script/install.ps1` | Installing into `%LOCALAPPDATA%\Programs\JoCode`, verifying SHA-256 checksums, tracking metadata, and optionally registering User `PATH` |

Both distributions ship strictly these four files with zero source code, caches, `.map` files, or secrets:

```text
jocode.exe               # Standalone Windows x64 CLI, TUI, and embedded Web UI server
LICENSE                  # MIT License
THIRD_PARTY_NOTICES.txt  # License and attribution notices for the inherited code and bundled components
README.txt               # Quick start and environment overrides
```

Maintainer packaging command (from `packages/cli` after `bun run build:windows`):

```powershell
bun run package:windows
```

Outputs `packages/cli/dist/release/JoCode-windows-x64-portable.zip`, `SHA256SUMS`, and `JoCode-windows-x64-portable.zip.sha256`.

---

## 1. Portable ZIP Installation

1. Verify the archive checksum against `SHA256SUMS` before extracting:

   ```powershell
   Get-FileHash .\JoCode-windows-x64-portable.zip -Algorithm SHA256
   Get-Content .\SHA256SUMS
   ```

2. Extract the archive into any user-writable directory (spaces and non-ASCII characters are supported):

   ```powershell
   tar.exe -xf .\JoCode-windows-x64-portable.zip -C "$env:LOCALAPPDATA\Programs\JoCode"
   ```

   *(Or use `Expand-Archive -Path .\JoCode-windows-x64-portable.zip -DestinationPath "$env:LOCALAPPDATA\Programs\JoCode"`.)*

3. Run `jocode.exe` from any project directory:

   ```powershell
   cd C:\path\to\your\project
   & "$env:LOCALAPPDATA\Programs\JoCode\jocode.exe" --version
   & "$env:LOCALAPPDATA\Programs\JoCode\jocode.exe" --standalone
   ```

---

## 2. PowerShell User-Level Installation (No Admin Required)

`packages/cli/script/install.ps1` installs from an already extracted distribution directory (for example, extracted from the portable ZIP or `packages/cli/dist/windows-x64`) into `%LOCALAPPDATA%\Programs\JoCode` by default.

1. Extract the portable archive (or use `packages/cli/dist/windows-x64`).
2. Run `install.ps1`:

   ```powershell
   powershell -ExecutionPolicy Bypass -File .\packages\cli\script\install.ps1 `
     -SourceDir .\extracted-jocode `
     -ChecksumFile .\SHA256SUMS `
     -AddToPath
   ```

What `install.ps1` enforces automatically:
- Validates that `jocode.exe`, `LICENSE`, `THIRD_PARTY_NOTICES.txt`, and `README.txt` exist and are non-empty.
- Checks `jocode.exe` is a valid Windows x64 PE executable and verifies its SHA-256 digest before touching the destination.
- Stages files in a temporary directory first and backs up existing files so a failed copy rolls back cleanly without corrupting an existing installation.
- Leaves existing user config, credentials, and SQLite sessions untouched.
- Writes an installation manifest (without secrets or OS usernames) to `%LOCALAPPDATA%\JoCode\install.json`.
- Repeated runs into the same directory safely update the binary without duplicating `PATH` entries.

Custom installation path example (supports spaces and non-ASCII characters):

```powershell
powershell -ExecutionPolicy Bypass -File .\packages\cli\script\install.ps1 `
  -SourceDir .\extracted-jocode `
  -InstallDir "C:\Users\Developer\My Tools\JoCode" `
  -ChecksumFile .\SHA256SUMS `
  -AddToPath
```

---

## 3. PATH Configuration

- `install.ps1` modifies **only User `PATH`** (`HKCU`), never System/Machine `PATH`, and **only when `-AddToPath` is explicitly passed**.
- Pre-existing User `PATH` entries are always preserved.
- After adding `-AddToPath`, open a new PowerShell or CMD terminal so Windows loads the updated environment and lets you invoke `jocode` from any project folder.
- If you prefer portable use without changing `PATH`, omit `-AddToPath` and run `jocode.exe` directly by path or add the folder manually later in **Edit the system environment variables -> User variables -> Path**.

---

## 4. First Launch

Open PowerShell, CMD, or Windows Terminal inside any project directory and run:

```powershell
jocode --version
jocode --standalone
```

Or target a specific project path:

```powershell
jocode --standalone "C:\path\to\My Project"
```

Start the local HTTP server and browser Web UI:

```powershell
jocode serve --port 4096
```

- **Terminal requirement:** Launching bare `jocode` or `jocode --standalone` starts the interactive TUI and requires an interactive Windows console / ConPTY (Windows Terminal, PowerShell, or CMD). Headless or piped invocations should use subcommands (`serve`, `run`, `models`, `--version`).
- **Git optionality:** `git.exe` (Git for Windows) is optional for launching and session persistence, and required for Git branch detection, diffs, and worktrees.

---

## 5. Provider Configuration

JoCode bundles an offline `models.dev` catalog snapshot (`jocode --standalone models` lists starter free models immediately without network access). To configure your own AI model providers:

- **CLI login / API key setup:**
  ```powershell
  jocode auth login
  ```
- **Inside the TUI:** Type `/connect` at the prompt to choose a provider and save credentials.
- **Inside the Web UI:** Open **Settings / Provider Onboarding** when launching `jocode serve`.

Credentials and sessions are stored in a local SQLite database, by default `%USERPROFILE%\.local\share\jocode\jocode.db` (see [Data Preservation](#8-data-preservation)).

---

## 6. Updating JoCode Manually

Automatic downloads and self-updates are disabled because no verified JoCode update feed is configured (see [WINDOWS_UPDATE_AND_UNINSTALL.md](./WINDOWS_UPDATE_AND_UNINSTALL.md)). To update an installed Windows build manually:

1. Download the new portable archive and `SHA256SUMS`, verify SHA-256, and extract to a temporary folder.
2. Stop any running JoCode instances and background service:
   ```powershell
   jocode service stop
   ```
   Close any open JoCode TUI or `serve` windows so `jocode.exe` is unlocked.
3. Either re-run the user installer:
   ```powershell
   powershell -ExecutionPolicy Bypass -File .\packages\cli\script\install.ps1 `
     -SourceDir .\new-extracted-jocode `
     -ChecksumFile .\SHA256SUMS
   ```
   Or manually replace the portable files (`Move-Item -Force` in PowerShell / `move /y` in CMD).

---

## 7. Uninstalling JoCode

### Uninstalling User-Level Installer Installs

1. Preview removal without deleting anything:
   ```powershell
   jocode uninstall --dry-run
   powershell -ExecutionPolicy Bypass -File .\packages\cli\script\uninstall.ps1 -DryRun
   ```
2. Optional: clear JoCode runtime cache (`%USERPROFILE%\.cache\jocode`) and stop background services first:
   ```powershell
   jocode uninstall --force
   ```
3. Close JoCode windows, then run `uninstall.ps1` to remove only the installed JoCode files (`jocode.exe`, `LICENSE`, `THIRD_PARTY_NOTICES.txt`, `README.txt`), clean up `%LOCALAPPDATA%\JoCode\install.json`, and remove the User `PATH` entry **only if the JoCode installer originally added it**:
   ```powershell
   powershell -ExecutionPolicy Bypass -File .\packages\cli\script\uninstall.ps1
   ```
   To uninstall a custom path manually:
   ```powershell
   powershell -ExecutionPolicy Bypass -File .\packages\cli\script\uninstall.ps1 -InstallDir "C:\Users\Developer\My Tools\JoCode"
   ```

Unrelated files placed inside the installation folder, unrelated User `PATH` entries, and source repositories are never removed.

---

## 8. Data Preservation

By default, **both reinstalling and uninstalling preserve all user data**:

- **Configuration:** `%USERPROFILE%\.config\jocode` (`XDG_CONFIG_HOME`)
- **Database, Sessions & Credentials:** `%USERPROFILE%\.local\share\jocode` (`XDG_DATA_HOME`, `JOCODE_DB`)
- **State & Prompt History:** `%USERPROFILE%\.local\state\jocode` (`XDG_STATE_HOME`)

> [!NOTE]
> Only remove those directories manually if you want to erase all JoCode settings, API credentials, and session history. JoCode also reads legacy-named directories next to them: `%USERPROFILE%\.config\opencode`, `%USERPROFILE%\.local\share\opencode` and `%USERPROFILE%\.local\state\opencode` (or the same names under your `XDG_*` folders). On first start without `jocode.db`, JoCode copies the legacy `opencode.db` into its own database and never changes the original. Saved logins and API keys are not copied, so sign in again, including after using an earlier JoCode build that kept its sessions in that database. To start empty instead, create an empty `jocode.db.import.json` in JoCode's data directory before the first start. From the legacy configuration files only preferences and restrictions apply, and their remote access and password settings are not used. Leave those directories alone if another application uses them.

---

## 9. Known Limitations (Unsigned Binary / SmartScreen)

- **Windows SmartScreen warning:** `jocode.exe` executables are currently **unsigned** (no Authenticode certificate) and may trigger Microsoft Defender SmartScreen warnings (*"Windows protected your PC"*) when downloaded and executed on Windows 10/11. Always verify the downloaded archive's SHA-256 hash using built-in PowerShell before running it (`Get-FileHash .\JoCode-windows-x64-portable.zip -Algorithm SHA256` compared against `SHA256SUMS` or `JoCode-windows-x64-portable.zip.sha256`). Checksum verification only checks file integrity against the published hash; it does **not** prove publisher identity, replace Authenticode code signing, or suppress SmartScreen warnings.
- **Windows x64 scope only:** Portable archives and `install.ps1` target `windows-x64` in this phase (`windows-arm64` native dependencies remain unsupported; MSI/MSIX/WinGet/Chocolatey packages are out of scope).
