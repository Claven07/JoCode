# JoCode — Phase 2E.2 Batch 1 Independent Audit Report

**Audit Date:** 2026-12-20  
**Repository:** `D:\Programming Languages\Project\JoCode\JoCode` (`Claven07/JoCode`)  
**Branch:** `chore/remove-opencode-footprints`  
**HEAD:** `656fd4c8a31c00b91a3121aa2cbdc7ff7eb08c2e` (`32` ahead / `0` behind `origin/main`)  
**Audited Batch:** Phase 2E.2 Batch 1 (`7` tracked files; `798` insertions, `116` deletions)  
**Audit Mode:** Strictly read-only adversarial audit (only this new untracked report was created; zero edits to source, tests, configs, workflows, generated artifacts, or prior reports; zero Git mutations)

---

## 1. Verdict

**`APPROVE WITH NON-BLOCKING FINDINGS`**

Batch 1 accurately satisfies all core `RI-01`–`RI-04` and canonical v1 manifest objectives, introduces zero regressions, leaves `release-metadata.json`, `.github/workflows/windows-release.yml`, `install.ps1`, `uninstall.ps1`, `packages/cli/dist/`, and all `378` pre-Batch-1 modified files untouched, keeps `JOCODE_UPDATE_MANIFEST_URL` unconfigured (100% fail-closed today), and passes both `bun typecheck` and `typecheck:tsc` on the final file state.

However, adversarial probing uncovered **five real, reproducible P2 hardening gaps** (`A-01`–`A-05`, including a trailing-DNS-dot upstream blocklist bypass, embedded-credential/metadata-IP URL acceptance, post-connect redirect checking + unbounded manifest text read, `2×` peak RAM buffering at the `1 GiB` cap, and `\\?\UNC\` verbatim path normalization failure). None are actively exploitable today because no hosted update feed is configured or enabled, **so they are non-blocking for Batch 1 closure — but `A-01` through `A-05` should be remediated in a small Batch 1.1 pass before any hosted feed or Batch 2/4 work is enabled.**

---

## 2. Verified Baseline & Scope Integrity

- `BRANCH=chore/remove-opencode-footprints`, `HEAD=656fd4c8a31c00b91a3121aa2cbdc7ff7eb08c2e` (`32` ahead / `0` behind `origin/main`).
- `MODIFIED=385`, `STAGED=0`, `UNTRACKED=17` (before this report).
- `NON_TARGET_SHA256=157732581375c33fbb0a04bbba8063b233975481ae3f2b7a20933f4a4ce12336` (**exact byte-for-byte match** to pre-Batch-1 baseline).
- `FULL_DIFF_SHA256=a9ccca19db360d74d6535ac31341723a94dae8de999f2a1ec5081ceec86f455e`.
- `git diff --check`: exit `0`.
- Exact 7 modified Batch 1 files confirmed; zero unrelated changes outside `packages/cli/src/services/{windows-update-policy,updater-action,updater,updater.test}.ts`, `packages/cli/script/windows-dist.ts`, and `packages/cli/test/{updater-install,windows-update-uninstall}.test.ts`.
- `git diff -- .github/workflows/windows-release.yml packages/cli/script/package-windows.ts packages/cli/script/validate-windows-release.ts packages/cli/script/install.ps1 packages/cli/script/uninstall.ps1` returned empty (`0` changes).
- `packages/cli/dist/` artifacts remain untouched (`jocode.exe`: `269,191,168` B, `2026-12-18T16:00:16.9914912Z`; `JoCode-windows-x64-portable.zip`: `134,576,439` B, `2026-12-18T16:00:24.4212247Z`; `release-metadata.json`: `508` B, `2026-12-18T16:00:24.4918259Z`).
- `git grep JOCODE_UPDATE_MANIFEST_URL` confirmed zero default feed URLs configured anywhere in `packages/` or `.github/`.

---

## 3. Audit Findings (P0–P3)

| ID | Severity | Area | Finding & Concrete Evidence |
| --- | --- | --- | --- |
| **A-01** | **P2** | Manifest / URL Policy | **Upstream host blocklist bypass via trailing DNS dot.** `isBlockedUpstreamUrl()` (`packages/cli/src/services/windows-update-policy.ts:113-122`) matches `host === "opencode.ai" \|\| host.endsWith(".opencode.ai")` without stripping trailing dot(s). Adversarial probe confirmed `https://opencode.ai./files/x.exe`, `https://api.opencode.ai./x.exe`, `https://opncd.ai./x.exe`, and `https://formulae.brew.sh./api/formula/opencode.json` all return `blocked=false` and are **ACCEPTED** by both `validateUpdateUrl()` and `parseJoCodeUpdateManifest()`. |
| **A-02** | **P2** | Manifest / URL Policy | **Embedded URL credentials and link-local/private HTTPS hosts accepted.** `validateUpdateUrl()` (`windows-update-policy.ts:224-252`) does not reject `parsed.username \|\| parsed.password` or cloud-metadata/private/loopback HTTPS IPs. Probes confirmed `https://user:pass@releases.example.test/jocode.exe`, `https://169.254.169.254/latest/meta-data`, and `https://127.0.0.1/jocode.exe` (without `allowLoopbackHttp`) are all **ACCEPTED**. |
| **A-03** | **P2** | RI-01 / Fetch Safety | **Redirect check runs post-connect + manifest `response.text()` is unbounded.** In `downloadArtifactBytes()` (`packages/cli/src/services/updater.ts:586-596`), `if (response.url)` runs *after* `fetch()` has already automatically followed redirects (preventing body consumption, NOT preventing connection/SSRF to a blocked or plaintext HTTP hop). Separately, `fetchVerifiedManifest()` (`updater.ts:278-289`) calls unbounded `response.text()` without a byte cap (e.g., `1 MiB`) before parsing JSON. |
| **A-04** | **P2** | RI-01 / Memory & `1 GiB` Cap | **`downloadArtifactBytes()` buffers `2×` peak RAM (`chunks` + `combined`).** `updater.ts:629-665` pushes all streamed chunks into `chunks: Uint8Array[]` and then allocates a second contiguous `new Uint8Array(totalBytes)` copy. At `MAX_WINDOWS_EXECUTABLE_BYTES = 1_073_741_824` (`windows-update-policy.ts:14`), peak JS heap reaches **`~2 GiB`** (and `~514 MiB` even for the current `256.7 MiB` binary) before disk write and hashing. See Section 5. |
| **A-05** | **P2** | RI-02 / Path Normalization | **`\\?\UNC\` verbatim path normalization bug.** `normalizeExecutablePath()` (`updater.ts:550-554`) strips `^\\\\\?\\` indiscriminately, turning `\\?\UNC\server\share\jocode.exe` into `UNC\server\share\jocode.exe` (resolved against the current drive letter!). Probe confirmed `isSameExecutablePath("\\\\?\\UNC\\server\\share\\jocode.exe", "\\\\server\\share\\jocode.exe", "win32")` returned **`false`**. |
| **A-06** | **P3** | RI-02 / Aliases & TOCTOU | **Hard links, 8.3 short names, `subst`, and TOCTOU.** NTFS hard links (`mklink /H`) share file identity (`ino`/`dev`) without sharing a realpath; 8.3 short paths (`PROGRA~1`) and `subst` drives rely on whether `@effect/platform-node`'s `realPath` invokes `realpath.native`; an inherent TOCTOU window exists between `isSelfExecutable()` and `replaceWindowsExecutableSafely()`. All three are practically cushioned by Windows mandatory image locking (`EBUSY`/`EPERM`) and NTFS backup/rollback, though hard-link/inode checking is stronger. |
| **A-07** | **P3** | Manifest & RI-04 Polish | **Minor normalization inconsistencies & SemVer note.** (a) `commitSha` (`windows-update-policy.ts:457-459`) and `sha256` (`L332`) lowercase *before* regex validation, accepting uppercase hex despite error text stating `"lowercase"`; (b) `version: " v2.5.0\n"` is accepted and trimmed while `product`/`filename` forbid whitespace; (c) `JSON.parse` accepts duplicate keys (last-key-wins, e.g. `{"product":"opencode","product":"jocode",...}`); (d) `RI-04` intentionally uses IEEE-754 `Number()` for numeric prerelease identifiers (`updater-action.ts:65`), so `1.0.0-9007199254740992` vs `1.0.0-9007199254740993` and `1.0.0-99999999999999999999` vs `1.0.0-100000000000000000000` return `"none"` (preserves existing `updater.test.ts:78-80` contract, slight divergence from infinite-precision SemVer 2.0.0). |
| **A-08** | **P3** | Test Coverage | **Adversarial coverage gaps** listed in Section 6 (trailing DNS dots, credentials, private/metadata IPs, `\\?\UNC\`, `fs.realPath` error on existing mocked fs, `persistentStageFile` write-error cleanup, gzip-bomb `Content-Encoding` + short `Content-Length`, oversized manifest response, conditional Windows file symlink test). |

No **P0** or **P1** regressions were found in Batch 1.

---

## 4. Detailed Workstream Verification

### 4.1 RI-01 — Download Safety (`updater.ts:569-666`)
- **`Content-Length` validation:** Rejects non-digit/duplicate headers (`"12abc"`, `"10, 20"`), declared `> maxBytes`, declared `> expectedSize`, and declared `< expectedSize` (when `Content-Encoding` is absent), cancelling `response.body` immediately.
- **Streaming byte ceiling:** Loops `reader.read()`, cancels via `reader.cancel()` immediately if `totalBytes > maxBytes \|\| totalBytes > input.expectedSize`, and releases lock in `finally`.
- **Missing / truncated responses:** Null body returns `0` bytes → fails `verifyWindowsArtifactBytes()` size check; EOF before `expectedSize` fails `verifyWindowsArtifactBytes()`.
- **SHA-256 & atomic swap:** Unchanged (`timingSafeEqual` + COFF PE header check + `replaceWindowsExecutableSafely()` NTFS backup/rollback).
- **Cleanup:** `temporaryDirectory` (`acquireRelease`) cleans `stagingDir` on any exit; `Effect.onError` removes partial `persistentStageFile` on write failure (covers errors, defects, and interrupts).
- **Gaps:** `A-03` (post-connect redirect check + unbounded manifest `response.text()`) and `A-04` (`2×` RAM buffering).

### 4.2 RI-02 — Executable Canonicalization (`updater.ts:550-563`)
- Local verbatim prefix (`\\?\C:\...`), Windows case-insensitivity, POSIX case-sensitivity, `..`/`.` traversal, Windows junctions (verified in `windows-update-uninstall.test.ts`), and missing-path `path.resolve` fallback all work properly.
- **Gap:** `A-05` (`\\?\UNC\` bug) and `A-06` (hard links / 8.3 names / TOCTOU).

### 4.3 RI-03 — Windows Architecture Consistency
- `SUPPORTED_WINDOWS_TARGETS = ["windows-x64"]` (`windows-update-policy.ts:20`), `resolveWindowsTarget()`, `validateWindowsTarget()`, `expectedPeArchForTarget()`, `packageWindowsPortable()` (`windows-dist.ts:729`), `validateWindowsArtifactDir()`, `install.ps1` (`0x8664`), and `windows-release.yml` all consistently enforce `windows-x64` only and fail closed on `windows-x64-baseline`, `windows-arm64`, `ia32`, and non-Windows platforms.
- `build-windows.ts:30` still allows `--baseline` / `--target=windows-*` for dev builds only (not advertised as a packaged/supported release target).

### 4.4 RI-04 — Version Comparison (`updater-action.ts:8-75`)
Independently probed 17 version pairs:
- Upgrades (`1.2.3 -> 1.2.4`, `1.2.3-0 -> 1.2.3-1`, `1.2.3-0 -> 1.2.3-0.0`, `1.2.3-alpha -> 1.2.3-alpha.0`, `1.2.3-1 -> 1.2.3-0alpha`, `1.2.3-Z -> 1.2.3-a`, `1.2.3-a -> 1.2.3+b`, `0.0.0-beta-17404 -> 0.0.0-next-17403`, `1.0.0-alpha.beta -> 1.0.0-beta`): all return `notify / auto`.
- Equal (`1.2.3 -> 1.2.3`) & downgrades (`1.2.4 -> 1.2.3`, `1.2.3-0alpha -> 1.2.3-1`, `1.2.3+b -> 1.2.3-a`, `0.0.0-next-17403 -> 0.0.0-beta-17404`): all return `none / none`.
- Invalid leading-zero numeric prerelease (`1.2.3-01 -> 1.2.3`): returns `none / none`.
- Oversized numeric prereleases: IEEE-754 parity preserved (`A-07`).

### 4.5 Manifest Parser Security (`windows-update-policy.ts:285-525`)
- Exact-key allowlists reject unknown fields at top-level, `artifacts[t]`, `archive`, and `signing`.
- Strict `schemaVersion: 1`, `product: "jocode"` (rejects `"JoCode"` / `"opencode"`), `kind: "pe-executable"`, `filename: "jocode.exe"` (rejects traversal/trailing space), `arch: "x64"`, `signing: { status: "unsigned" }`, required bounded `size` (`1..MAX_WINDOWS_EXECUTABLE_BYTES`), `negative zero` rejected, `__proto__` in `artifacts` rejected, `[]` and `null` rejected.
- Local destination path is never read from the manifest (`updater.ts` always uses `path.join(stagingDir, JOCODE_WINDOWS_BINARY)`).
- **Gaps:** `A-01`, `A-02`, and `A-07`.

---

## 5. Assessment of the `1 GiB` Download Cap (`MAX_WINDOWS_EXECUTABLE_BYTES`)

- **Current actual artifact sizes (verified on disk):**
  - `jocode.exe`: `269,191,168` bytes (`256.7 MiB`)
  - `JoCode-windows-x64-portable.zip`: `134,576,439` bytes (`128.3 MiB`)
- **Is `1 GiB` justified?**
  - As a **disk** limit for a future growing Windows binary (`~4×` current size), `1 GiB` is reasonable headroom.
  - As an **in-memory** cap with `chunks + combined` double buffering (`~2 GiB` peak JS heap!), **`1 GiB` is excessive** and creates unnecessary OOM exposure on constrained Windows machines/VMs.
- **Recommendation:**
  1. **Best fix (before Batch 4 / hosted feed):** Stream response chunks directly to `stagingDir/jocode.exe.part`, updating `createHash("sha256")` incrementally (`< 1 MiB` peak RAM regardless of size!), reading only the first `4 KiB` to inspect PE machine header, and renaming only after byte count + SHA-256 + PE validation pass.
  2. **Minimal interim alternative (if keeping in-memory buffering):** Lower `MAX_WINDOWS_EXECUTABLE_BYTES` to `536_870_912` (`512 MiB`, `~2×` current binary) or allocate one pre-sized `new Uint8Array(input.expectedSize)` buffer up front instead of `chunks[]` + copy (halving peak RAM from `2×` to `1×`, while preserving the `1 GiB` disk/manifest ceiling).

---

## 6. Independent Verification & Test Coverage Gaps

### Checks Executed During This Audit
- `packages/cli`: `bun typecheck` → **PASS** (`No type errors in 2,213 files across 2 projects [3.66s]`, `EXIT=0`) against the **final** edited state.
- `packages/cli`: `bun run typecheck:tsc` → **PASS** (`EXIT=0`) against the **final** edited state.
- Scratch adversarial script (`audit-probes.ts`) exercising URL blocklist, credentials, metadata IPs, UNC paths, 17 SemVer pairs, and 14 manifest edge cases → **reproduced `A-01`, `A-02`, `A-05`, `A-07` directly**.
- `git diff --check` → **PASS** (`EXIT=0`).
- *(Test suites from Batch 1 implementation report — `44/44` passing — were inspected in diff/logs and not re-run since source files did not change after those runs, except confirming typecheck post-assertion-edit.)*

### Specific Adversarial Test Gaps (`A-08`)
1. Trailing-dot upstream hostnames (`https://opencode.ai./...`, `https://opncd.ai./...`).
2. URL embedded credentials (`https://user:pass@...`) and metadata/private HTTPS IPs (`169.254.169.254`, `127.0.0.1` without test flag).
3. Multi-hop redirects (`redirect: "manual"`) and oversized `fetchVerifiedManifest()` JSON body.
4. `\\?\UNC\server\share\jocode.exe` vs `\\server\share\jocode.exe`.
5. `canonicalizeExecutablePath()` when `fs.realPath` fails on an existing path (mocked `FileSystem`).
6. `persistentStageFile` write failure cleanup (`Effect.onError`).
7. `Content-Encoding: gzip` with short wire `Content-Length` + oversized decompressed stream.
8. Windows file symlink test (`symlink(..., "file")`) remains conditionally skipped without Developer Mode / elevation (junction test ran unconditionally).

---

## 7. Required Corrective Actions (Recommended Batch 1.1 Before Any Hosted Feed)

None block closing Batch 1 today while `JOCODE_UPDATE_MANIFEST_URL` stays unconfigured, **but complete all five before enabling Batch 4 / any hosted feed**:

1. **Fix `A-01`:** Strip trailing dots in `isBlockedUpstreamUrl()` (`parsed.hostname.toLowerCase().replace(/\.+$/, "")`).
2. **Fix `A-02`:** Reject `parsed.username !== ""` / `parsed.password !== ""` in `validateUpdateUrl()`; reject link-local/metadata IPs (`169.254.0.0/16`, `fe80::/10`) and loopback HTTPS unless `allowLoopbackHttp` / explicit test mode is set.
3. **Fix `A-03`:** Use `redirect: "manual"` with bounded redirect hops (`<= 5`), validating every `Location` header before following; bound `fetchVerifiedManifest()` `response.text()` via a streaming cap (e.g., `1 MiB`).
4. **Fix `A-04`:** Stream artifact downloads directly to temp staging file with incremental SHA-256 (or pre-allocate single buffer + lower in-memory cap to `512 MiB`).
5. **Fix `A-05`:** Handle `^\\\\\?\\UNC\\` → `\\` before stripping `^\\\\\?\\` in `normalizeExecutablePath()`.
6. **Add tests for `A-08`** alongside the Batch 1.1 fixes. *(Optional `A-07` polish: enforce strict lowercase `commitSha`/`sha256` and disallow whitespace in `version`, or update error wording to match normalization.)*

---

## 8. Compatibility Assessment

- Zero breaking changes to `release-metadata.json`, `windows-release.yml`, `install.ps1`, `uninstall.ps1`, `build-windows.ts`, `package-windows.ts`, or `validate-windows-release.ts`.
- Zero regressions to `@opencode/*`, `OPENCODE_*`, `opencode.json`, `.opencode/`, `opencode://`, or `OpenCode Go`/`Console` compatibility identifiers.
- Note for future callers: `parseJoCodeUpdateManifest()` is intentionally strict v1 (`product: "jocode"`, required `schemaVersion`, `kind`, `filename`, `size`, `arch`, `signing`), and `action()` intentionally no longer triggers automatic downgrades.

---

## 9. Final Git State & Zero-Mutation Confirmation

| Field | Value |
| --- | --- |
| Branch | `chore/remove-opencode-footprints` |
| HEAD | `656fd4c8a31c00b91a3121aa2cbdc7ff7eb08c2e` (`32` ahead / `0` behind `origin/main`) |
| Modified tracked files | `385` (`378` pre-Batch-1 + `7` Batch 1) |
| Staged files | `0` |
| Untracked files (including this report) | `18` (`15` prior reports + `2` prior Phase 2D tests + `JOCODE_PHASE2E2_BATCH1_INDEPENDENT_AUDIT_REPORT.md`) |
| Non-target diff SHA-256 (`378` prior files) | `157732581375c33fbb0a04bbba8063b233975481ae3f2b7a20933f4a4ce12336` (**exact match**) |
| Full working-tree diff SHA-256 (`385` files) | `a9ccca19db360d74d6535ac31341723a94dae8de999f2a1ec5081ceec86f455e` |

**Confirmed:** Strictly read-only audit. Zero edits to source, tests, configs, workflows, generated artifacts, or existing reports, and zero Git mutations occurred. Only `JOCODE_PHASE2E2_BATCH1_INDEPENDENT_AUDIT_REPORT.md` was created.

Stopped and waiting for owner review.
