# JoCode Windows Update and Uninstall Policy

**Applies to:** JoCode Windows CLI (`windows-x64` standalone executable and local `bun link` / source development checkouts)
**Repository:** `https://github.com/Claven07/JoCode`

## Current Update Policy

JoCode follows a **fail-closed** update policy on Windows so it can never silently fetch or install releases from the inherited upstream project's endpoints, packages or Homebrew formulae:

1. **Upstream endpoints and packages blocked:** `isBlockedUpstreamUrl` and `isBlockedUpstreamPackage` in `packages/cli/src/services/windows-update-policy.ts` explicitly reject the upstream project's web domains and their subdomains, its GitHub organization and repository, its npm CLI packages, its WinGet package and bare upstream package names, and `https://formulae.brew.sh/*`.
2. **Unconfigured release feed defaults to safely unavailable:** Because no public JoCode update server or signed WinGet/npm feed exists yet, standalone `jocode.exe` ships with **no default remote update URL**.
   - Startup auto-update checks (`updater.run`) skip network requests (`reason: "unconfigured"`).
   - TUI `/update` checks return an **unavailable** status explaining that automatic updates are disabled and that JoCode never falls back to an upstream update source.
   - CLI `jocode upgrade` exits with a non-zero status and actionable manual replacement instructions (never reporting a false success).
3. **Explicit channel validation:** Only `"latest"`, `"beta"`, `"next"`, and `"dev"` are valid release channels. `"local"` is rejected as a development build, and unknown or malformed channel strings are rejected rather than sanitized.
4. **Windows architecture enforcement:** Release targets must match the host Windows architecture (`windows-x64`, `windows-x64-baseline`, or `windows-arm64`), and downloaded binaries must pass PE COFF machine-header verification (`x64` vs `arm64`) before touching any installed file.
5. **JoCode identity & integrity checks:** When an explicit HTTPS manifest URL (`JOCODE_UPDATE_MANIFEST_URL`) is configured (e.g., private mirror or CI test server):
   - Manifest JSON must declare `product: "jocode"`, repository `Claven07/JoCode`, matching `channel`, valid semver `version`, and a Windows artifact matching the host target with a 64-character `sha256` digest.
   - Downloaded bytes are checked against `sha256`, optional byte `size`, and PE format before replacement. Failed checks delete temporary staging files and leave the existing executable intact.
6. **Development checkouts left untouched:** `bun run jocode`, `bun run dev`, and `bun link` development installations classify as `development` and are never self-overwritten or converted to an upstream package install.

## Supported Installation Methods

| Installation Method | Detected Kind | Self-Update Behavior | Uninstall Behavior |
| --- | --- | --- | --- |
| **Standalone portable folder / `jocode.exe`** (`packages/cli/dist/windows-x64/`) | `standalone` | Disabled cleanly when unconfigured (`unavailable`); if `JOCODE_UPDATE_MANIFEST_URL` is configured, downloads & verifies binary to cache staging and requires exiting `jocode.exe` before manual swap | Stops background services, clears cache only, preserves user data, prints quoted PowerShell & CMD commands to delete `jocode.exe` / portable folder |
| **Source checkout / `bun link`** | `development` | Disabled (`git pull && bun install`) | Stops background services, clears cache only, preserves repository, unrelated Bun global packages, and user data; prints `bun unlink` instructions |
| **Upstream external paths** (the upstream WinGet package directory or the upstream installer's `bin` path; see `packages/cli/src/services/windows-uninstall.ts`) | `upstream-external` | Blocked | Refuses destructive automatic removal; cache cleanup only with warning |

## What `jocode upgrade` Does and Does Not Support

- **Does support:**
  - Strict semver target validation (`--method`, `<target>` version validation rejecting invalid strings cleanly).
  - Offline/unconfigured safety (zero upstream network requests, clear error & manual upgrade steps).
  - Verified manifest + SHA-256 + Windows PE architecture validation + temp-dir cleanup + atomic same-volume backup/rollback when replacing an unlocked external target via an explicit `JOCODE_UPDATE_MANIFEST_URL`.
- **Does NOT support:**
  - Installing or upgrading upstream packages (npm, WinGet or Homebrew), fetching upstream install scripts, or upgrading via `npm`/`pnpm`/`bun`/`yarn`/`vp`/`brew`/`winget`.
  - Unsupervised live in-process self-replacement of a currently running `jocode.exe` (see Windows Replacement Behavior below).
  - Package manager installs or MSI/EXE installers (out of scope).

## Windows Executable Replacement Behavior

On Windows NTFS:
1. A currently running `.exe` process holds an image section lock: Windows forbids deleting or truncating the running file, and refuses to delete its last hard link until every process using that image exits.
2. When targeting an **unlocked external binary**, `replaceWindowsExecutableSafely` stages and verifies bytes in a temp directory first, copies to a sibling temporary file in the destination folder (failing safely before touching the binary on `EACCES` / permission errors), renames `jocode.exe` -> `.bak` (with bounded retry for transient `EBUSY`/`EPERM` Defender locks), renames the staged file -> `jocode.exe`, rolls `.bak` back automatically if the final rename fails, and deletes temporary files.
3. When **`jocode.exe` targets itself while running**, in-process self-overwrite cannot reload the running Bun standalone overlay (`process.execPath`), cannot spawn itself under POSIX `execve`, and leaves locked backups or fails if background services are still running. JoCode therefore preserves the live `jocode.exe` untouched, stages verified bytes safely when configured, and directs the user to exit JoCode and complete the swap via PowerShell or CMD.

## Manual Standalone Executable Replacement

Assuming your standalone executable lives at `C:\Tools\JoCode\jocode.exe` (always quote paths with spaces or non-ASCII characters):

### PowerShell
```powershell
# 1. Verify the downloaded binary checksum against the published SHA-256
Get-FileHash 'C:\Downloads\jocode.exe' -Algorithm SHA256

# 2. Stop any running JoCode background services and close TUI/CLI windows
& 'C:\Tools\JoCode\jocode.exe' service stop

# 3. Back up the working binary and move the verified replacement into place
Move-Item -LiteralPath 'C:\Tools\JoCode\jocode.exe' -Destination 'C:\Tools\JoCode\jocode.exe.bak' -Force
Move-Item -LiteralPath 'C:\Downloads\jocode.exe' -Destination 'C:\Tools\JoCode\jocode.exe' -Force

# 4. Verify the new version, then remove the backup
& 'C:\Tools\JoCode\jocode.exe' --version
Remove-Item -LiteralPath 'C:\Tools\JoCode\jocode.exe.bak' -Force
```

### CMD
```cmd
certutil -hashfile "C:\Downloads\jocode.exe" SHA256
"C:\Tools\JoCode\jocode.exe" service stop
move /y "C:\Tools\JoCode\jocode.exe" "C:\Tools\JoCode\jocode.exe.bak"
move /y "C:\Downloads\jocode.exe" "C:\Tools\JoCode\jocode.exe"
"C:\Tools\JoCode\jocode.exe" --version
```

## Windows Uninstall Behavior & Commands

Run `jocode uninstall --dry-run` first to preview what will be cleaned and print exact quoted commands for your current installation path:

```powershell
jocode uninstall --dry-run
jocode uninstall --force
```

What `jocode uninstall` does:
1. Detects `standalone` vs `development` (source checkout / `bun link`) vs external paths cleanly.
2. Stops registered JoCode background services and persistent PTY daemons (`service*.json`).
3. Deletes **only** the runtime cache (`%USERPROFILE%\.cache\jocode`, or `%XDG_CACHE_HOME%\jocode`), retrying briefly if a shutting-down Windows service holds transient locks.
4. **Never prints POSIX `rm '...'`** on Windows and **never deletes** your source repository, unrelated Bun global packages, or user data.

### Standalone Executable Removal (PowerShell / CMD)

```powershell
# PowerShell (paths with spaces/non-ASCII single-quoted cleanly)
Remove-Item -LiteralPath 'C:\Tools\JoCode\jocode.exe' -Force
# Or remove the standalone folder if dedicated:
Remove-Item -LiteralPath 'C:\Tools\JoCode' -Recurse -Force
```

```cmd
:: CMD
del /f /q "C:\Tools\JoCode\jocode.exe"
:: Or remove the standalone folder if dedicated:
rmdir /s /q "C:\Tools\JoCode"
```

If you added that folder to User `PATH`, remove it from **Environment Variables** after deleting the executable.

### Development / `bun link` Unlinking

```powershell
# PowerShell (keeps your source repository and all other Bun global packages untouched)
Push-Location 'D:\path\to\JoCode\packages\cli'; bun unlink; Pop-Location
```

```cmd
:: CMD
pushd "D:\path\to\JoCode\packages\cli" && bun unlink && popd
```

## Data Preservation Behavior

By default, **both manual upgrades and `jocode uninstall` preserve all user data**:

- **Config:** `%USERPROFILE%\.config\jocode` (`XDG_CONFIG_HOME`)
- **Data, Credentials & SQLite Sessions (`jocode.db`):** `%USERPROFILE%\.local\share\jocode` (`XDG_DATA_HOME`, `JOCODE_DB`)
- **State & Prompt History:** `%USERPROFILE%\.local\state\jocode` (`XDG_STATE_HOME`)

> [!NOTE]
> When `jocode.db` does not exist in JoCode's own data directory but the legacy data directory holds `opencode.db`, JoCode keeps using that legacy database, and it reads the legacy configuration directory as a fallback (see `packages/cli/src/database-path.ts` and `packages/util/src/global.ts`). The legacy directories are `%USERPROFILE%\.config\opencode`, `%USERPROFILE%\.local\share\opencode` and `%USERPROFILE%\.local\state\opencode` (or the same names under your `XDG_*` folders). The commands below remove only JoCode's own directories; check the legacy directories before you erase data, and leave them alone if another application uses them.

Only if you explicitly intend to erase all settings, credentials, and session databases:

```powershell
# Optional complete user-data removal (PowerShell)
Remove-Item -LiteralPath "$env:USERPROFILE\.config\jocode" -Recurse -Force
Remove-Item -LiteralPath "$env:USERPROFILE\.local\share\jocode" -Recurse -Force
Remove-Item -LiteralPath "$env:USERPROFILE\.local\state\jocode" -Recurse -Force
```

```cmd
:: Optional complete user-data removal (CMD)
rmdir /s /q "%USERPROFILE%\.config\jocode"
rmdir /s /q "%USERPROFILE%\.local\share\jocode"
rmdir /s /q "%USERPROFILE%\.local\state\jocode"
```

## Remaining Limitations

- **No public JoCode release server yet:** Out-of-the-box `jocode upgrade` and `/update` intentionally report updates unavailable until a JoCode release manifest endpoint and signing pipeline are hosted.
- **No package-manager / installer channel yet:** WinGet, npm (`@jocode/cli`), Chocolatey, and MSI/EXE installers are not published or enabled.
- **Forward-only database migrations:** SQLite schemas (Drizzle migrations) move forward automatically on startup; rolling back to an older `jocode.exe` after upgrading an active database is not supported without keeping a backup of `jocode.db`.
- **Unsigned binaries & Defender locks:** Unsigned executables may trigger SmartScreen prompts or transient Defender scan locks (`EBUSY`/`EPERM`) during manual file replacement.
