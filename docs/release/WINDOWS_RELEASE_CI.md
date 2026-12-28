# JoCode Windows x64 Release CI & Artifact Validation

This document describes JoCode's reproducible Windows `x64` release build, packaging, and artifact verification pipeline implemented in [windows-release.yml](../../.github/workflows/windows-release.yml).

## Scope and Safety Guarantees

The Phase 8.5 CI workflow builds and validates distributable Windows `x64` artifacts without publishing anything automatically:

- Runs only on explicit manual dispatch (`workflow_dispatch`).
- Uses `permissions: contents: read` and `persist-credentials: false`.
- Does **not** create Git tags or GitHub Releases.
- Does **not** push commits, deploy update feeds, or upload to external package managers.
- Does **not** use the inherited upstream repository's release conditions or update endpoints (`packages/cli/test/windows-release-ci.test.ts` checks the workflow for them).
- Preserves MIT `LICENSE` and `THIRD_PARTY_NOTICES.txt` attributions.

---

## Workflow Triggers & Inputs

**Workflow file:** [windows-release.yml](../../.github/workflows/windows-release.yml)

| Trigger | Input | Type / Default | Purpose |
| :--- | :--- | :--- | :--- |
| `workflow_dispatch` | `version` | string (`""`) | Optional SemVer override (for example `2.4.4`). Blank falls back to `packages/cli/package.json`. |
| `workflow_dispatch` | `channel` | choice (`latest`, `beta`, `next`, `dev`; default `latest`) | Release channel metadata embedded into build metadata and `README.txt`. |

Repository tag triggers (`push: tags:`) are intentionally omitted because `Claven07/JoCode` currently defines no automated tag-push release convention (its existing release workflow also uses `workflow_dispatch`).

---

## CI Build, Packaging & Validation Pipeline

Job `windows-x64` runs on `windows-2025` with PowerShell (`pwsh`) default shell, `timeout-minutes: 60`, `NODE_OPTIONS=--max-old-space-size=4096`, `OPENCODE_DISABLE_AUTOUPDATE=1`, and `OPENCODE_DISABLE_MODELS_FETCH=1`. The workflow sets the legacy-named variables, which the code still accepts as fallbacks for `JOCODE_DISABLE_AUTOUPDATE` and `JOCODE_DISABLE_MODELS_FETCH`.

1. **Checkout & Pinned Tooling**
   - `actions/checkout@34e114876b0b11c390a56381ad16ebd13914f8d5` (`persist-credentials: false`).
   - `./.github/actions/setup-bun` installs the exact Bun version pinned by `packageManager` in root `package.json` and runs `bun install --frozen-lockfile`.
2. **Release Environment Resolution**
   - Reads `inputs.version` and `inputs.channel` via environment variables (`INPUT_VERSION`, `INPUT_CHANNEL`) to avoid inline expression injection.
   - Validates strict SemVer and channel allowlist (`latest`, `beta`, `next`, `dev`), confirms `GITHUB_ACTIONS=true`, numeric `GITHUB_RUN_ID`, and `GITHUB_SHA === git rev-parse HEAD`, removes any pre-existing `packages/cli/dist`, `packages/cli/.cache/bun-app-archive.bin`, `packages/cli/.cache/ripgrep`, and `packages/app/dist`, records `RELEASE_BUILD_STARTED_UTC`, and writes `GITHUB_ENV` with UTF-8 no-BOM.
3. **Persistent Terminal Helper** (`packages/process-daemon`)
   - Sets up Zig 0.16.0, pins MSVC 14.51, prefetches the pinned Ghostty source and builds `jocode-pty.exe` with Rust 1.90.0, as `release-process-daemon.yml` does. The executable build embeds it through `JOCODE_PTY_BIN`.
4. **Fresh Standalone Executable Build** (`packages/cli`)
   - Runs `bun run build:windows` ([build-windows.ts](../../packages/cli/script/build-windows.ts) -> [build.ts](../../packages/cli/script/build.ts)), asserts `jocode.exe` `LastWriteTimeUtc >= RELEASE_BUILD_STARTED_UTC`, and executes the freshly compiled `jocode.exe --version` in an isolated temp profile to verify the embedded version before packaging.
   - Stages strictly 4 files into `packages/cli/dist/windows-x64/`: `jocode.exe`, `LICENSE`, `THIRD_PARTY_NOTICES.txt`, and `README.txt`.
5. **Portable Packaging & Metadata Generation** (`packages/cli`)
   - Runs `bun run package:windows` ([package-windows.ts](../../packages/cli/script/package-windows.ts) -> [windows-dist.ts](../../packages/cli/script/windows-dist.ts)).
   - Emits deterministic Deflate ZIP, SHA-256 manifests, and `release-metadata.json` with explicit `buildContext` (`"github-actions"` in CI; forced `"local"` locally even if ambient `GITHUB_RUN_ID` is set).
6. **Artifact Integrity Verification** (`packages/cli`)
   - Runs `bun run validate:windows` ([validate-windows-release.ts](../../packages/cli/script/validate-windows-release.ts)) plus independent PowerShell `Get-FileHash` / inventory checks:
     - Verifies JoCode identity (`product: "JoCode"`, `README.txt` heading, `--help` output `"JoCode command line interface"`, `--version` output `jocode v<version>`).
     - Verifies Windows `x64` PE header (`0x8664` via `NativeArch.verify`).
     - Verifies exact 4-file layout in both `dist/windows-x64/` and extracted ZIP contents via Windows `tar.exe`.
     - Rejects `.env` files, credentials, `.git`, `node_modules`, `.map`, `.pdb`, debug symbols, and temporary files.
     - Confirms MIT `LICENSE` and `THIRD_PARTY_NOTICES.txt` presence and required notices, including that the executable embeds the `jocode-pty` helper.
     - Verifies SHA-256 equality across `JoCode-windows-x64-portable.zip`, `jocode.exe`, `SHA256SUMS`, `JoCode-windows-x64-portable.zip.sha256`, and `release-metadata.json`.
     - Executes the ZIP-extracted `jocode.exe --version` and `--help` inside a minimal isolated directory with no Bun in `PATH`.
7. **Automated Tests & Typechecks** (`packages/cli`)
   - Runs `bun test --timeout 60000` on:
     - [windows-standalone-dist.test.ts](../../packages/cli/test/windows-standalone-dist.test.ts)
     - [windows-update-uninstall.test.ts](../../packages/cli/test/windows-update-uninstall.test.ts)
     - [windows-installer-portable.test.ts](../../packages/cli/test/windows-installer-portable.test.ts)
     - [windows-release-ci.test.ts](../../packages/cli/test/windows-release-ci.test.ts)
   - Runs [service-smoke.ts](../../packages/cli/script/service-smoke.ts).
   - Runs `bun run typecheck:tsc` and `bun typecheck`.
8. **Conditional Artifact Upload**
   - On `failure()`: collects sanitized file-size/version diagnostics (never dumping secrets or full environment variables) into `jocode-windows-x64-diagnostics-<run_id>`.
   - On `success()`: uploads strictly the 4 validated release files under artifact name `jocode-windows-x64` (`if-no-files-found: error`, `retention-days: 30`).

---

## Required Helper

A Windows build without `jocode-pty` is refused, not published without persistent terminals: `validate:windows` fails, and so do `bun run pack` (npm packages) and Desktop packaging for Windows. `release.yml`, inherited from upstream and guarded so that it does not run in this repository, cross-builds the Windows CLI on Linux without the helper. Before adapting it for JoCode, build the helper on Windows and pass it to that build.

---

## Build Duration and Timeout

The job keeps `timeout-minutes: 60`. These durations were measured on a maintainer's Windows machine; hosted `windows-2025` durations are unknown until the workflow runs there.

| Step | Local duration |
| :--- | :--- |
| Cold release build of `jocode-pty` (Rust 1.90.0, Zig 0.16.0) | 121 s |
| `build:windows`, `package:windows` and `validate:windows`, with dependencies installed | 101 to 120 s |
| `windows-standalone-dist`, `windows-installer-portable` and `windows-release-ci` tests | 32 s |

Not measured: checkout, `bun install`, the Zig and MSVC setup, the Ghostty prefetch, `windows-update-uninstall`, the service smoke test and the type checks. Record the duration of the first hosted run and revisit the timeout if it comes close.

---

## Uploaded Artifact Layout

The `jocode-windows-x64` GitHub Actions artifact originates from `packages/cli/dist/release/` and contains exactly four files:

| File | Description |
| :--- | :--- |
| `JoCode-windows-x64-portable.zip` | Deterministic ZIP containing strictly `jocode.exe`, `LICENSE`, `THIRD_PARTY_NOTICES.txt`, and `README.txt`. |
| `JoCode-windows-x64-portable.zip.sha256` | Single-entry SHA-256 checksum for the portable archive. |
| `SHA256SUMS` | Combined SHA-256 manifest for both `JoCode-windows-x64-portable.zip` and `jocode.exe`. |
| `release-metadata.json` | Validated non-sensitive release metadata (`product`, `version`, `target`, `architecture`, `buildContext`, `artifactFilename`, `artifactSize`, `sha256`, `executableFilename`, `executableSha256`, `workflowRunId`, `commitSha`). |

No PII, credentials, `.env` files, source maps, debug symbols, `node_modules`, or repository files are included.

---

## Local Build & Validation Commands

Maintainers can reproduce the exact packaging and validation pipeline locally from `packages/cli`, after building the helper (step 3):

```powershell
$env:JOCODE_PTY_BIN = (Resolve-Path packages/process-daemon/target/release/jocode-pty.exe).Path
Set-Location packages/cli
bun run build:windows
bun run package:windows
bun run validate:windows
bun test --timeout 60000 `
  test/windows-standalone-dist.test.ts `
  test/windows-update-uninstall.test.ts `
  test/windows-installer-portable.test.ts `
  test/windows-release-ci.test.ts
bun run script/service-smoke.ts
bun run typecheck:tsc
```

---

## Retrieving Build Artifacts

### Option 1: GitHub Web UI

1. Open **Actions -> windows-release** in `Claven07/JoCode`.
2. Select a completed green workflow run.
3. Download the **`jocode-windows-x64`** artifact archive.
4. Unzip the downloaded workflow bundle and verify `JoCode-windows-x64-portable.zip`:

```powershell
(Get-FileHash -Algorithm SHA256 .\JoCode-windows-x64-portable.zip).Hash.ToLowerInvariant()
Get-Content .\JoCode-windows-x64-portable.zip.sha256
tar.exe -tf .\JoCode-windows-x64-portable.zip
```

### Option 2: GitHub CLI (`gh`)

```powershell
gh run list --workflow windows-release.yml --limit 5
gh run download <RUN_ID> --name jocode-windows-x64 --dir .\jocode-artifact
```

---

## Future Approved Publishing Workflow

When JoCode is ready to publish public releases in a separately approved phase:

1. **Code Signing First (Before Packaging):** Sign `jocode.exe` inside `dist/windows-x64/` using an Authenticode certificate before running `bun run package:windows` so `SHA256SUMS`, `JoCode-windows-x64-portable.zip`, and `release-metadata.json` record the signed binary hashes.
2. **Draft Release Gate:** A separate `workflow_dispatch` publish workflow (or manual approval environment) downloads the verified `jocode-windows-x64` artifact, creates a draft GitHub Release for an explicitly approved `v<version>` tag, and attaches the 4 validated release files (`JoCode-windows-x64-portable.zip`, `.sha256`, `SHA256SUMS`, `release-metadata.json`).
3. **Updater Alignment Later:** Only after immutable signed GitHub Releases exist should an explicit JoCode update manifest (`Claven07/JoCode`) be wired into [windows-update-policy.ts](../../packages/cli/src/services/windows-update-policy.ts).

---

## Current Limitations

- **Unsigned Executables:** Builds are currently unsigned (no Authenticode certificate) and may trigger Microsoft Defender SmartScreen warnings until Authenticode signing is integrated. Users should verify `JoCode-windows-x64-portable.zip` with built-in PowerShell (`Get-FileHash .\JoCode-windows-x64-portable.zip -Algorithm SHA256`) against `SHA256SUMS` before execution; checksum verification checks file integrity against the published hash only and does not prove publisher identity or replace code signing.
- **Windows `x64` Only:** Only `windows-x64` is built, packaged, and validated. Linux, macOS and Windows `arm64` artifacts are not built or verified, so do not claim support for them.
- **Manual Trigger Only:** No automatic release creation, tagging, package-manager publishing (WinGet/Chocolatey/MSI/MSIX), or live self-update feed exists yet.
- **Hosted CI Not Yet Executed:** Workflow syntax, script reuse, and packaging/validation logic have been tested locally; actual execution on GitHub-hosted `windows-2025` runners cannot be verified until changes are pushed and dispatched on GitHub.
