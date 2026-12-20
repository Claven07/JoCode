# JoCode — Phase 2E.2: Release Integrity Implementation Plan

**Plan Date:** 2026-12-20  
**Repository:** `D:\Programming Languages\Project\JoCode\JoCode` (`Claven07/JoCode`)  
**Branch:** `chore/remove-opencode-footprints`  
**HEAD:** `656fd4c8a31c00b91a3121aa2cbdc7ff7eb08c2e` (`32` ahead / `0` behind `origin/main`)  
**Mode:** Planning and read-only inspection only (zero edits to source, tests, workflows, config, generated artifacts, or prior reports; zero Git mutations)  
**Status:** **Awaiting explicit owner approval — do NOT begin implementation automatically.**

---

## 1. Executive Summary

This plan specifies a minimal, fail-closed, zero-breakage remediation for JoCode's Windows CLI release integrity gaps discovered in Phase 2D and Phase 2E.1:

1. **Exact contract separation (Workstream 1):** `release-metadata.json` and the updater feed manifest serve fundamentally different roles and **must not be conflated**. Keep `release-metadata.json` unchanged as the strict 12-key CI/build provenance receipt for `JoCode-windows-x64-portable.zip`. Define a separate, versioned **`update-manifest.json`** contract consumed by `parseJoCodeUpdateManifest` for future hosted raw-PE executable updates — without inventing a hosted feed URL or enabling automatic updates.
2. **Isolated, reproducible validation (Workstream 2):** Because local `packages/cli/dist/` contains an unsigned build from stale commit `1689bc1daebe91e237cdc6249916b86bd3ee492f` (`2026-12-18T16:00:24Z`, `33` commits behind `HEAD`), validation against `HEAD` must execute inside an isolated temp output directory (or clean `windows-release.yml` `workflow_dispatch` on a committed `main` ref) so existing artifacts are not overwritten until explicitly authorized.
3. **Hardened fail-closed release safety (Workstream 3):** Preserve all existing upstream blocklists, constant-time SHA-256 verification, COFF PE architecture checks, and locked-exe manual-swap staging. Add bounded streaming download verification, required `size` validation, real-path symlink resolution in `isSelfExecutable()`, explicit anti-downgrade policy options for future hosted feeds, and clear SmartScreen/unsigned disclosures.

---

## 2. Root-Cause Analysis

### 2.1 Exact Schema & Asset Mismatch (`release-metadata.json` vs `parseJoCodeUpdateManifest`)

| Dimension | `release-metadata.json` (`windows-dist.ts:421-452,560-585`) | `parseJoCodeUpdateManifest` (`windows-update-policy.ts:45-73,250-334`) | Mismatch Impact |
| --- | --- | --- | --- |
| Purpose | Build/CI provenance receipt for a portable ZIP | Runtime update feed consumed by `jocode upgrade` | Distinct lifecycles conflated in earlier audits |
| `product` | Exact literal `"JoCode"` (`windows-dist.ts:564`) | Lowercased check against `"jocode"` (`windows-update-policy.ts:267`) | Compatible in parser (case-insensitive), incompatible in exact-key receipt validator |
| `repository` | **Absent** | **Required string**, must match `Claven07/JoCode` (`L51,274`) | Hard rejection |
| `channel` | **Absent** | **Required string** in `latest\|beta\|next\|dev` (`L52,281`) | Hard rejection |
| `version` | SemVer without leading `v` (`L435,459`) | SemVer (`parseReleaseVersion`, optional `v` prefix stripped at `L289`) | Compatible |
| Target / artifacts layout | Flat `target: "windows-x64"`, `architecture: "x64"` | Nested `artifacts: Record<string, { url, sha256, size? }>` (`L54,297`) | Hard rejection |
| Payload URL | **Absent** (local/CI artifact, no hosted URL) | **Required HTTPS URL** (`L46,320`, loopback HTTP only via test flag) | Hard rejection |
| Payload type & `sha256` | `sha256` = **portable ZIP** digest (`JoCode-windows-x64-portable.zip`, `134576439` bytes); `executableSha256` = raw `jocode.exe` digest (no `executableSize`) | `sha256` = **raw Windows PE `.exe`** digest (`verifyWindowsArtifactBytes` → `inspectWindowsPeArch` at `L378-385` rejects ZIPs/HTML) | **Fatal binary-format mismatch** even if fields matched |
| Extra keys | Strict exact-key allowlist of 12 keys (`EXPECTED_METADATA_KEYS`, `L438-451,558-563`) | `Schema.Struct` silently strips unknown keys | Adding feed fields to `release-metadata.json` breaks `validateWindowsReleaseMetadata`, `windows-release-ci.test.ts:276-302`, and `windows-release.yml:156-200` |
| Provenance keys | `buildContext`, `workflowRunId`, `commitSha`, `artifactFilename`, `artifactSize`, `executableFilename`, `executableSha256` | Absent | Provenance would be lost if replaced |
| Published assets (`windows-release.yml:266-273`) | Uploads exactly 4 files: ZIP, `.zip.sha256`, `SHA256SUMS`, `release-metadata.json` | Requires a separately downloadable raw `jocode.exe` URL | No raw `.exe` asset is uploaded today |

### 2.2 Secondary Integrity & Maintainability Findings Observed in Source

| ID | File & Line | Finding |
| --- | --- | --- |
| RI-01 | `packages/cli/src/services/updater.ts:396` | `upgrade()` calls `new Uint8Array(await response.arrayBuffer())` before checking `expected.size` or SHA-256, and `ArtifactEntry.size` (`windows-update-policy.ts:47`) is optional. A misconfigured/compromised feed omitting `size` or sending an oversized body can exhaust RAM prior to rejection. |
| RI-02 | `packages/cli/src/services/updater.ts:339-341,551-553` | `yieldOrFallbackRealPath(target)` only executes `path.resolve(target)` instead of `fs.realPath`, while `executable` (`L177`) uses `fs.realPath`. Symlinked/junctioned Windows executables can cause `isSelfExecutable()` to return a false negative. |
| RI-03 | `packages/cli/script/package-windows.ts:25`, `windows-dist.ts:750`, `install.ps1:51` | Packaging/validation/install hardcode `x64` (`0x8664`) and `JoCode-windows-x64-portable.zip`, while `SUPPORTED_WINDOWS_TARGETS` (`windows-update-policy.ts:15`) and `build-windows.ts:29` also allow `windows-x64-baseline` and `windows-arm64`. Intentional for Phase 1 Windows x64 priority, but must stay fail-closed for unbuilt targets. |
| RI-04 | `packages/cli/src/services/updater-action.ts:8-14` | `action()` returns `"notify"` / `"auto"` for *any* `current !== latest` (including `latest < current` downgrades; verified as deliberate rollback support in `updater.test.ts`). Future hosted feeds need explicit downgrade policy protection (or signed monotonic release metadata). |
| RI-05 | `packages/cli/dist/` (gitignored) | All local dist artifacts share mtime `2026-12-18T16:00:16–24Z` and `commitSha: "1689bc1daebe91e237cdc6249916b86bd3ee492f"`: `jocode.exe` (`269,191,168` B, SHA `fc3c4cd6...79f2ef`), `JoCode-windows-x64-portable.zip` (`134,576,439` B, SHA `f02ccaa2...73ff0b`). Matches `SHA256SUMS` and `.sha256` internally, but fails `HEAD` provenance checks in `windows-release-ci.test.ts:552-571`. |
| RI-06 | `packages/cli/test/windows-installer-portable.test.ts:385-395` | ConPTY Ctrl-C (`\x03` × 2, `4000ms` race) returned exit `0` vs expected `130` on solo re-run against the stale `1689bc1` binary; must be re-tested against a fresh `HEAD` build before assuming either test flake or CLI regression. |
| RI-07 | `packages/cli/src/services/windows-update-policy.ts:35-38,257-334` | `parseJoCodeUpdateManifest` validates `repository` and `url`, but does not verify that `artifactUrl` originates from `Claven07/JoCode` (or an owner-approved mirror allowlist) beyond HTTPS + non-upstream blocklist. Acceptable while unconfigured, worth explicit policy for future hosted feeds. |

---

## 3. Current Architecture and Data Flow

```text
BUILD TIME (x64-only today, unsigned)
───────────────────────────────────────────────────────────────────────────────
build-windows.ts ──► build.ts ──► dist/windows-x64/{jocode.exe, LICENSE,
                                    THIRD_PARTY_NOTICES.txt, README.txt}
                                        │
package-windows.ts ──► packageWindowsPortable() (windows-dist.ts:690)
                         ├── NativeArch.verify(jocode.exe, "x64")
                         ├── verifyArtifact(distDir)
                         ├── verifyWindowsBinaryIdentity(--version / --help)
                         ├── resolveReleaseProvenance(cliRoot, env)
                         ├── createDeterministicZip() ──► JoCode-windows-x64-portable.zip
                         ├── writes SHA256SUMS + JoCode-windows-x64-portable.zip.sha256
                         └── writes release-metadata.json (12 exact keys, ZIP + exe sha256)
                                        │
validate-windows-release.ts ──► validateWindowsReleaseArtifacts() (windows-dist.ts:742)
                                  ├── checks exact 4 files in dist/windows-x64 & dist/release
                                  ├── checks SHA256SUMS, .zip.sha256, release-metadata.json
                                  ├── extracts ZIP via System32\tar.exe, re-hashes all 4 files
                                  └── re-runs verifyWindowsBinaryIdentity() on extracted exe

USER INSTALL / UNINSTALL TIME (offline, local ZIP)
───────────────────────────────────────────────────────────────────────────────
install.ps1  ──► checks RequiredFiles + Test-WindowsX64Pe (0x8664)
             ──► Resolve-ExpectedSha256 (SHA256SUMS / .sha256 / -ExpectedSha256)
             ──► stages in %TEMP%\jocode-install-*, re-hashes, backs up, copies
             ──► optionally appends User PATH + writes %LOCALAPPDATA%\JoCode\install.json
uninstall.ps1 ─► reads install.json, removes only KnownManagedFiles + owned PATH entry
             ──► preserves config, credentials, SQLite DBs, sessions, repos

RUNTIME UPDATE TIME (fail-closed today — NO feed configured)
───────────────────────────────────────────────────────────────────────────────
updater.ts ──► detectInstallationKind() (development / user-installer / standalone)
           ──► validateUpdateChannel(rawChannel)     [rejects "local" & unknown]
           ──► resolveWindowsTarget()                [rejects non-win32 / non-x64/arm64]
           ──► resolveConfiguredManifestUrl()        [JOCODE_UPDATE_MANIFEST_URL -> undefined!]
                   │
                   ├─► undefined ──► unconfiguredError() (manual ZIP instructions; NO network)
                   └─► (future HTTPS URL) ──► fetch(10s timeout)
                                          ──► parseJoCodeUpdateManifest() [BROKEN vs release-metadata.json]
                                          ──► fetch artifact(120s timeout)
                                          ──► verifyWindowsArtifactBytes() [size, timingSafeEqual SHA-256, PE arch]
                                          ──► selfRunning? persistentStage + manual swap : atomic NTFS backup/rename
```

*(Note: `windows-release.yml` runs on `workflow_dispatch` only with `permissions: contents: read`, verifies `GITHUB_ACTIONS=true` / numeric `GITHUB_RUN_ID` / `GITHUB_SHA === HEAD`, wipes stale outputs, runs build/package/validate/tests/smoke/typecheck, and uploads the 4 files as a 30-day unsigned Actions artifact — it does NOT publish GitHub Releases or create `update-manifest.json`.)*

---

## 4. Proposed Canonical Manifest Contract

### 4.1 Design Decision: Two Distinct, Cohesive Artifacts

1. **Keep `release-metadata.json` unchanged (12 exact keys):** continues serving as the immutable **CI/build provenance receipt** for `JoCode-windows-x64-portable.zip` (zero breakage to `windows-release.yml`, `validateWindowsReleaseMetadata`, or `windows-release-ci.test.ts`).
2. **Define `update-manifest.json` (`schemaVersion: 1`) as the canonical updater feed contract:** emitted **only** by an explicit future release-publish step (e.g., `emitUpdateManifest()` helper invoked when an HTTPS base URL is explicitly supplied — never fabricated locally or pointing at an unverified host).

### 4.2 Canonical `update-manifest.json` v1 Schema

```json
{
  "schemaVersion": 1,
  "product": "jocode",
  "repository": "https://github.com/Claven07/JoCode",
  "channel": "latest",
  "version": "2.4.4",
  "commitSha": "<40-char lowercase git sha>",
  "artifacts": {
    "windows-x64": {
      "kind": "pe-executable",
      "filename": "jocode.exe",
      "url": "https://<verified-release-host>/.../jocode.exe",
      "sha256": "<64-char lowercase hex SHA-256 of raw jocode.exe>",
      "size": 269191168,
      "arch": "x64",
      "archive": {
        "filename": "JoCode-windows-x64-portable.zip",
        "url": "https://<verified-release-host>/.../JoCode-windows-x64-portable.zip",
        "sha256": "<64-char lowercase hex SHA-256 of ZIP>",
        "size": 134576439
      },
      "signing": {
        "status": "unsigned"
      }
    }
  }
}
```

### 4.3 Field-Level Normative Rules

| Field | Type & Validation | Rationale |
| --- | --- | --- |
| `schemaVersion` | Literal `1` (strict; reject unknown future major versions cleanly) | Enables forward-compatible evolution without silently misreading v2 fields |
| `product` | Exact `"jocode"` (compare trimmed lowercase === `JOCODE_PRODUCT`) | Rejects upstream OpenCode or third-party manifests |
| `repository` | Must normalize to `https://github.com/Claven07/JoCode` | Prevents cross-repo redirection |
| `channel` | Enum `"latest" \| "beta" \| "next" \| "dev"`; must equal runtime channel | Prevents cross-channel drift |
| `version` | Strict SemVer (`parseReleaseVersion`), no leading `v` in emitted canonical JSON | Consistent version comparison |
| `commitSha` | Optional in v1 transitional parser, required (`^[0-9a-f]{40}$`) when emitted from `github-actions` provenance | Ties feed entry directly to audited source commit |
| `artifacts` | `Record<WindowsTarget, ArtifactEntry>`; key must match active host target (`resolveWindowsTarget()`) | Rejects wrong OS/CPU target cleanly |
| `artifacts[t].kind` | Literal `"pe-executable"` | Explicitly prevents ZIP/archive URLs from ever being fed to PE verifier |
| `artifacts[t].filename` | Exact `"jocode.exe"` | Matches `JOCODE_WINDOWS_BINARY` |
| `artifacts[t].url` | HTTPS-only (loopback HTTP allowed only under explicit test option), non-upstream (`!isBlockedUpstreamUrl`), optional future host allowlist | Rejects plaintext HTTP and `opencode.ai` / `anomalyco/opencode` |
| `artifacts[t].sha256` | `^[0-9a-f]{64}$` (must equal `release-metadata.json.executableSha256`) | Mandatory constant-time digest verification |
| `artifacts[t].size` | **Required** positive safe integer, `<= 1_073_741_824` (1 GiB ceiling) | Fixes RI-01 unbounded `arrayBuffer()` hazard |
| `artifacts[t].arch` | Exact `"x64" \| "arm64"`, must match `expectedPeArchForTarget(target)` | Double-checks declared arch against COFF header (`0x8664` / `0xaa64`) |
| `artifacts[t].archive` | Optional `{ filename, url, sha256, size }` mirroring `release-metadata.json` ZIP info | Supports manual portable ZIP download tooling and human audit cross-checks |
| `artifacts[t].signing` | `{ status: "unsigned" }` today; reserved `{ status: "authenticode", thumbprint, subject }` later | Explicitly encodes unsigned truth — never implies Authenticode signing exists |

### 4.4 Backwards-Compatibility Note for Existing Tests

- No deployed JoCode hosted feed exists today, so there are **zero** live external consumers to migrate.
- Existing unit tests in `packages/cli/test/windows-update-uninstall.test.ts` construct synthetic manifest JSON; Batch 1 updates those synthetic fixtures atomically alongside `parseJoCodeUpdateManifest` (or keeps `schemaVersion`/`kind`/`filename`/`arch`/`signing` strictly required on v1 with clean errors). Recommendation: **strict v1 schema** with no legacy dead fallback branches, keeping the parser minimal and unambiguous.

### 4.5 Rejected Alternatives

- **Alternative A (Rewrite `release-metadata.json` into feed format):** Rejected — breaks `EXPECTED_METADATA_KEYS`, `validateWindowsReleaseMetadata`, `windows-release-ci.test.ts`, and `windows-release.yml`, and loses CI provenance fields.
- **Alternative B (Change updater to download and extract portable ZIP):** Rejected for now — adds zip-slip/tar.exe runtime extraction attack surface inside `jocode upgrade` when `windows-update-policy.ts` already enforces clean single-file PE validation and atomic NTFS replacement. (Raw `.exe` upload alongside ZIP is strictly simpler once a feed exists.)
- **Alternative C (Invent a default GitHub Release URL inside `updater.ts`):** Rejected — violates governance and prematurely enables updates before signing, asset publishing, and owner release approval exist.

---

## 5. Proposed Implementation Batches

*(Planning only — none of these batches are executed in Phase 2E.2.)*

### Batch 1 — Canonical Manifest Helper & Policy Hardening (`packages/cli` only, zero feed enabled)
- Add pure `buildJoCodeUpdateManifest()` helper in `packages/cli/src/services/windows-update-policy.ts` (or dedicated script helper reusing `JOCODE_PRODUCT`, `JOCODE_REPOSITORY_URL`, `VALID_UPDATE_CHANNELS`, `WindowsReleaseMetadata`). It takes a verified `release-metadata.json` + explicit `executableSize` + explicit HTTPS asset URLs (`jocode.exe` and optional ZIP) + channel; refuses non-HTTPS, upstream, missing-size, or wrong-target inputs.
- Tighten `parseJoCodeUpdateManifest()` to validate canonical v1 fields (`schemaVersion: 1`, `kind: "pe-executable"`, `filename: "jocode.exe"`, required bounded `size`, `arch` match, `signing.status`).
- Harden `updater.ts`:
  - Fix RI-01: enforce `Content-Length` pre-check (when present) and streaming read ceiling (`expected.size`, hard cap `1 GiB`) instead of unbounded `response.arrayBuffer()`.
  - Fix RI-02: pass `fs.realPath` into `isSelfExecutable()` so Windows symlinks/junctions are detected reliably.
- Leave `JOCODE_UPDATE_MANIFEST_URL` unconfigured by default — `jocode upgrade` remains fail-closed/manual.
- Update `packages/cli/test/windows-update-uninstall.test.ts` with positive and negative v1 manifest + streaming cap + cross-check tests against `buildWindowsReleaseMetadata()` output (`executableSha256` equality!).

### Batch 2 — Isolated Packaging & Validation Helper Support (`packages/cli` only, opt-in flag)
- Keep `dist/release/` exact 4-file contract untouched by default so `windows-release.yml` and `windows-release-ci.test.ts` remain green with zero unintended diff.
- Add optional CLI flag (e.g., `--output-manifest=<path>` on a dedicated script or `package-windows.ts` only when `--release-base-url=<https://...>` is explicitly passed) — never written into `dist/release/` unless `WINDOWS_RELEASE_FILES` is also intentionally updated in Batch 4.
- Add negative test covering target/arch mismatch (`windows-arm64` / `windows-x64-baseline` rejected cleanly by `packageWindowsPortable` until those targets are built).

### Batch 3 — Reproducible Validation Against Current `HEAD` (Authorized Build Execution)
- Do **not** touch stale `packages/cli/dist/` during local planning.
- When authorized by owner, execute the isolated procedure in Section 6.2 (`--dist-dir` / `--release-dir` under a temporary directory, or `windows-release.yml` `workflow_dispatch` on committed `main`).
- Re-run all 4 Windows CLI test suites (`windows-standalone-dist.test.ts`, `windows-update-uninstall.test.ts`, `windows-installer-portable.test.ts`, `windows-release-ci.test.ts`) + `service-smoke.ts` against the fresh `HEAD` binary.
- Specifically diagnose RI-06 (ConPTY Ctrl-C exit `130` vs `0`) on the **fresh** `HEAD` `jocode.exe` before modifying any test or signal handler.

### Batch 4 — Future Hosted Feed & Release Automation (Blocked on Owner Decisions & GitHub Release Approval)
- Separate PR/phase **after** owner commits to GitHub Releases publishing + `main` reconciliation:
  - Upload raw `jocode.exe` (plus `.sha256`) alongside the portable ZIP in `windows-release.yml` (or a separate release-publish workflow triggered on signed tags).
  - Emit and attach `update-manifest.json` using `buildJoCodeUpdateManifest()` verified against `release-metadata.json`.
  - Optionally add Authenticode signing (Azure Trusted Signing or EV/OV cert) and update `signing.status` + `verifyUpdateCodeSignature` equivalent in `windows-update-policy.ts`.
  - Document downgrade-prevention policy (`updater-action.ts`) before enabling `policy: "auto"`.
  - **Only after** a hosted, verified feed is live and owner-approved should any default feed URL or auto-update behavior be discussed.

---

## 6. Test Strategy, Reproducible Validation Procedure & Acceptance Criteria

### 6.1 Unit & Integration Tests (Batch 1–2)
- `parseJoCodeUpdateManifest`: accepts valid canonical v1 JSON; rejects missing/wrong `schemaVersion`, `product`, `repository`, `channel`, `version`, `kind`, `filename`, `arch`, `size` (missing / `0` / negative / float / `> 1 GiB`), invalid `sha256`, plaintext HTTP URL, upstream `opencode.ai` / `anomalyco/opencode` URL, unknown target key, invalid JSON.
- `buildJoCodeUpdateManifest` ↔ `buildWindowsReleaseMetadata` round-trip test: confirms `manifest.artifacts["windows-x64"].sha256 === metadata.executableSha256`, `archive.sha256 === metadata.sha256`, `archive.size === metadata.artifactSize`, and `parseJoCodeUpdateManifest(JSON.stringify(manifest), ...)` succeeds.
- Streaming download cap test: mocked `fetch` returning oversized body or lying `Content-Length` aborts before buffering unbounded memory and leaves existing binary untouched.
- Symlinked `isSelfExecutable()` test: verifies junction/symlink pointing to target exe triggers safe persistent staging + manual swap refusal.
- Existing `windows-update-uninstall.test.ts` and `updater-install.test.ts` continue passing with zero weakening of assertions.

### 6.2 Reproducible Validation Procedure Against Current `HEAD` (Without Overwriting `packages/cli/dist/`)

*(To be executed only after owner authorizes running a build — NOT executed in Phase 2E.2.)*

1. **Record source identity:** confirm `git rev-parse HEAD`, clean/intended working-tree diff hash, and `packages/cli/package.json` version.
2. **Choose isolated output root:**
   ```powershell
   $valRoot = Join-Path $env:TEMP ("jocode-val-" + (git rev-parse --short HEAD))
   $valDist = Join-Path $valRoot "dist\windows-x64"
   $valRel  = Join-Path $valRoot "dist\release"
   ```
   *(Never write to `packages/cli/dist/` if preserving existing local artifacts; pass `--dist-dir` / `--release-dir` to `package-windows.ts` and `validate-windows-release.ts`.)*
   - *Important prerequisite check:* `build-windows.ts` invokes `build.ts`, which writes to `packages/cli/dist/windows-x64/` by default unless executed in a separate clean Git worktree! Therefore, to avoid overwriting `packages/cli/dist/` at all, the **cleanest zero-overwrite procedure** is either:
     - **(Preferred for committed `HEAD`):** Run `windows-release.yml` via `workflow_dispatch` on a fresh `windows-2025` runner (zero local mutation, exact CI provenance).
     - **(Local zero-overwrite):** Create a separate detached worktree of the target commit outside this repo (once changes are committed) and run `bun run build:windows`, `bun run package:windows`, `bun run validate:windows`, `bun run script/service-smoke.ts`, and all 4 Windows test files there.
3. **Verify outputs independently:**
   - Confirm exactly 4 files in `dist/windows-x64` (`jocode.exe`, `LICENSE`, `THIRD_PARTY_NOTICES.txt`, `README.txt`) and 4 files in `dist/release` (`JoCode-windows-x64-portable.zip`, `.sha256`, `SHA256SUMS`, `release-metadata.json`).
   - Confirm `Get-FileHash -Algorithm SHA256` on ZIP and `jocode.exe` match `SHA256SUMS`, `.zip.sha256`, and `release-metadata.json`.
   - Confirm `release-metadata.json.commitSha` equals `git rev-parse HEAD`.
   - Confirm PE header machine field equals `0x8664` (`x64`) and `jocode.exe --version` / `--help` succeed from an isolated `HOME`/`USERPROFILE` without Bun on `PATH`.
   - Confirm `install.ps1` → `--version` → `uninstall --dry-run` → ConPTY Ctrl-C (`exitCode === 130`) → `uninstall.ps1` preserve user config/DB and PATH.
   - Verify SHA-256 of extracted ZIP entries equals staged `dist/windows-x64` entries.
   - Check SmartScreen / Authenticode status (`Get-AuthenticodeSignature`) and record `NotSigned` honestly in release notes.

### 6.3 Acceptance Criteria
- All Batch 1 & 2 unit/round-trip/negative tests pass (`0` failures, `0` skipped assertions).
- `jocode upgrade` still returns fail-closed unavailable guidance with `0` outbound network calls when `JOCODE_UPDATE_MANIFEST_URL` is unset.
- `release-metadata.json` schema and `windows-release.yml` remain green and unchanged.
- `packages/cli` `bun typecheck` and `bun run typecheck:tsc` exit `0`.
- When Batch 3 runs on an authorized fresh build, `windows-release-ci.test.ts` passes with `commitSha === HEAD`, and ConPTY Ctrl-C result is verified on the fresh binary (either passing `130` or filed with fresh repro evidence).

---

## 7. Security and Release Risks

| Risk Scenario | Current Handling | Hardened Target / Mitigation |
| --- | --- | --- |
| **Unconfigured updater / missing feed** | Fail-closed: `unconfiguredError()`, zero network call, manual ZIP instructions | Unchanged (mandatory invariant) |
| **Invalid / malformed / tampered manifest** | `PolicyError` on invalid JSON, schema, product, repo, channel, version, extra/missing target | Add strict `schemaVersion: 1`, `kind`, `filename`, `arch`, required `size`, `signing` |
| **SHA-256 mismatch or missing digest** | Regex `^[0-9a-f]{64}$` + `crypto.timingSafeEqual`; rejects before writing any file | Unchanged; cross-check against `release-metadata.json.executableSha256` at publish time |
| **Missing or oversized artifact** | HTTP non-2xx rejected; `arrayBuffer()` unbounded if `size` omitted | Require positive integer `size <= 1 GiB`; enforce `Content-Length` + streaming byte cap |
| **ZIP/HTML masquerading as `.exe`** | `inspectWindowsPeArch` checks `MZ` + `PE\0\0` + COFF machine; rejects non-PE | Plus explicit `kind: "pe-executable"` field in manifest |
| **Unsupported CPU arch / OS** | `resolveWindowsTarget` + `expectedPeArchForTarget` + `NativeArch.verify` + `install.ps1` `0x8664` | Explicit rejection for `arm64`/`baseline` in x64-only packager until built |
| **Upstream OpenCode hijack / fallback** | `isBlockedUpstreamUrl` + `isBlockedUpstreamPackage` + `blockedMethodError` | Unchanged; reject `opencode.ai`, `opncd.ai`, `formulae.brew.sh`, `anomalyco/*`, `@opencode/cli` |
| **Downgrade / rollback attack on future feed** | `updater-action.ts` allows `latest < current` | Require explicit future owner decision: enforce `semver.gt(latest, current)` for `auto`/`notify` unless `--allow-downgrade` is passed |
| **MITM / compromised CDN on future feed** | HTTPS-only (no Authenticode or manifest signature yet) | Future hosted feed requirements below |
| **Unsigned Windows binary & SmartScreen** | Binaries are unsigned (`NotSigned`); README.txt notes unsigned builds | **Required disclosure on every initial release:** Windows Defender SmartScreen ("Windows protected your PC") and Mark-of-the-Web warnings will appear; users must verify SHA-256 from release checksums before clicking *More info → Run anyway*; note that Authenticode signing is planned as a future improvement |

### Future Hosted-Feed Mandatory Security Requirements (Before Enabling Any Default URL)
1. Verified HTTPS origin owned by JoCode (e.g., GitHub Releases over HTTPS with immutable tagged URLs, optionally host-allowlisted in `windows-update-policy.ts`).
2. **Authenticode code signing** of `jocode.exe` (and/or detached cryptographic signature — e.g., Ed25519 / Sigstore Cosign — over `update-manifest.json` verified with a pinned public key before parsing URLs or hashes).
3. Published `SHA256SUMS`, `.zip.sha256`, `jocode.exe.sha256`, `release-metadata.json`, and `update-manifest.json` cross-checked against identical CI build provenance (`buildContext: "github-actions"`, 40-char `commitSha`).
4. Explicit downgrade protection policy + rate/size limits + redirect-hop validation (re-checking `validateUpdateUrl` on redirects so HTTPS cannot redirect to HTTP or `opencode.ai`).
5. Key rotation / revocation runbook and documented incident response contact (replacing the unverified upstream `security@anoma.ly` notice in `SECURITY.md`).

---

## 8. Rollback Strategy

- **Batch 1–2 (code-only, no feed enabled):** Single isolated change set inside `packages/cli/src/services/{windows-update-policy,updater}.ts` and `packages/cli/test/windows-update-uninstall.test.ts`. Roll back cleanly by reverting that commit/PR; zero on-disk user state, config, DB, or workflow formats change.
- **No-breakage property:** Because `release-metadata.json` is untouched and `JOCODE_UPDATE_MANIFEST_URL` stays unset, rolling back Batch 1–2 leaves existing manual ZIP releases, `install.ps1`, `uninstall.ps1`, and `windows-release.yml` completely unaffected.
- **Runtime executable swap failure:** Existing `replaceWindowsExecutableSafely` preserves the previous `jocode.exe` via same-directory NTFS backup/rollback (`windows-update-policy.ts:472-520`), and `install.ps1:254-275` restores backed-up files on any copy failure.
- **Future hosted feed rollback:** Remove or unpublish the latest `update-manifest.json` entry (or point at a prior verified release only if downgrade policy permits), and instruct users to install the verified prior ZIP manually.

---

## 9. Dependencies and Owner Decisions Required

### Dependencies
- Batch 1 depends **only** on owner approval of the canonical v1 `update-manifest.json` schema (no hosted service or GitHub Release needed).
- Batch 3 (fresh `HEAD` validation) depends on deciding whether to commit/PR current working-tree changes and reconcile `chore/remove-opencode-footprints` (`32` commits ahead of `origin/main`) with `main`.
- Batch 4 (publishing assets & hosting `update-manifest.json`) depends on GitHub Release publishing approval, raw `.exe` upload decision, signing roadmap, and downgrade policy.
- Unrelated Phase 2E.1 deferred items remain **preserved and untouched** (6 What's New E2E tests, `serveChangelog` naming, `desktop-native.test.ts`, `openrouter.ts`/`attribution.ts` headers, `triage-*.yml` bots, Desktop `opencode.exe`/`baseline` mismatch, `SECURITY.md` contact, MCP OAuth `CLIENT_METADATA_URL`, WSL/SSH runtimes, native-speaker review).

### Explicit Owner Decisions Needed Before Implementation
1. **Approve canonical two-artifact design:** Keep `release-metadata.json` unchanged (12-key ZIP provenance receipt) and adopt `update-manifest.json` (`schemaVersion: 1`, raw `jocode.exe` + optional `archive` + `signing.status`)?
2. **Approve Batch 1 hardening scope:** Strict required `size` (`<= 1 GiB`) + streaming download cap + redirect URL re-validation + `fs.realPath` in `isSelfExecutable()`?
3. **Downgrade policy for future hosted feeds:** Reject `latest < current` by default unless explicitly opted in, or preserve current any-mismatch rollback behavior?
4. **Allowed future feed hosts:** Restrict `update-manifest.json` artifact URLs strictly to `github.com` / `objects.githubusercontent.com` (`Claven07/JoCode`), or allow any non-blocked HTTPS host?
5. **Initial Windows CLI release format & signing:** Confirm continuing unsigned x64 portable ZIP releases with SmartScreen disclosure and SHA-256 verification (and deferring `windows-arm64`, `windows-x64-baseline`, and Authenticode signing)?
6. **Batch 3 validation path:** Authorize a fresh `windows-release.yml` run on `main` after branch reconciliation, or authorize a separate clean worktree local build?

---

## 10. Explicit Implementation Authorization Boundaries

### Authorized in Phase 2E.2 (Complete)
- Read-only inspection of updater, policy, Windows packaging/validation scripts, installer/uninstaller, tests, workflow, and existing `packages/cli/dist/` inventory.
- Creating this single untracked planning document: `JOCODE_PHASE2E2_RELEASE_INTEGRITY_PLAN.md`.

### NOT Authorized Until Separate Explicit Owner Approval
- Editing any file under `packages/`, `.github/`, root docs, or prior reports.
- Running `build:windows`, `package:windows`, `validate:windows`, or modifying `packages/cli/dist/`.
- Running Git mutations (staging, committing, pushing, merging, rebasing, resetting, cleaning, branching, tagging, publishing releases).
- Inventing or configuring any default `JOCODE_UPDATE_MANIFEST_URL` or enabling automatic updates.
- Modifying any deferred Phase 1–2E.1 finding outside the approved Batch 1–2 scope.

Stopped after writing this plan and awaiting explicit owner review and approval.
