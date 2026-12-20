# JoCode — Phase 2E.2 Batch 1.1 Corrective Implementation Report

**Date:** 2026-12-20  
**Repository:** `D:\Programming Languages\Project\JoCode\JoCode` (`Claven07/JoCode`)  
**Branch:** `chore/remove-opencode-footprints`  
**HEAD:** `656fd4c8a31c00b91a3121aa2cbdc7ff7eb08c2e` (`32` ahead / `0` behind `origin/main`)  
**Reference Audit:** `JOCODE_PHASE2E2_BATCH1_INDEPENDENT_AUDIT_REPORT.md`  
**Status:** Complete and verified — **stopped awaiting owner authorization for the independent audit.**

---

## 1. Audit Findings & Resolutions

| ID | Resolution | Key Implementation |
| --- | --- | --- |
| **A-01** (Trailing DNS dot blocklist bypass) | **Fixed** | Added `normalizeHostname()` (lowercase, strips brackets and trailing dot(s) `.+`) and `decodePathname()` in `packages/cli/src/services/windows-update-policy.ts`. `isBlockedUpstreamUrl()` now blocks `opencode.ai.`, `opencode.ai..`, `API.OPENCODE.AI.`, `opncd.ai.`, `formulae.brew.sh.` (and subdomains), and percent-encoded `anomalyco%2fopencode` paths. |
| **A-02** (URL credentials & unsafe hosts) | **Fixed** | `validateUpdateUrl()` rejects `parsed.username !== ""` / `parsed.password !== ""` unconditionally (even with `allowLoopbackHttp: true`). Added strict IPv4/IPv6 parsing (`parseIpv4Octets`, `parseIpv6Bytes`, `isIpv4MappedIpv6`, `isLoopbackHost`, `isUnsafeHost`) blocking unspecified (`0.0.0.0/8`, `::`), loopback (`127.0.0.0/8`, `localhost`, `*.localhost`, `::1`, `::ffff:127.0.0.0/8`) unless `allowLoopbackHttp: true`, RFC1918 (`10/8`, `172.16/12`, `192.168/16`), CGNAT (`100.64/10`), link-local/cloud metadata (`169.254/16`, `metadata.google.internal`, `fe80::/10`, ULA `fc00::/7` incl. `fd00:ec2::254`), `192.0.0.0/24`, `198.18.0.0/15`, multicast/reserved (`>= 224.0.0.0`, `ff00::/8`), IPv4-mapped IPv6, NAT64 (`64:ff9b::/96`), and 6to4 (`2002::/16`) embedding unsafe IPv4 addresses. `allowLoopbackHttp: true` permits HTTP/HTTPS only to true loopback hosts (still rejecting credentials, metadata, unspecified, and private networks). |
| **A-03** (Redirect validation & manifest size cap) | **Fixed** | Added `MAX_REDIRECTS = 5`, `MAX_MANIFEST_BYTES = 1_048_576` (`1 MiB`), `fetchWithValidatedRedirects()`, and `readBoundedManifestText()` in `packages/cli/src/services/updater.ts`. Both `fetchVerifiedManifest()` and `upgrade()` now use `redirect: "manual"`, re-validate every `Location` target through `validateUpdateUrl()` **before** issuing the next request, detect loops and hop overflow, cancel bodies on rejection/non-2xx, and enforce strict UTF-8 decoding + `Content-Length` + streaming byte caps on manifest reads. Also re-validates `response.url` as defense-in-depth if a custom `fetch` ignores `redirect: "manual"`. |
| **A-04** (Bounded-memory executable downloads) | **Fixed** | Replaced in-memory `downloadArtifactBytes()` (`chunks[]` + `new Uint8Array(totalBytes)` double buffering) with `downloadArtifactToFile()` streaming directly to `stagingDir/jocode.exe` via `node:fs/promises` `open()` + incremental `createHash("sha256")`. Only the first `PE_HEADER_SAMPLE_BYTES = 0x1008` (`4,104` bytes — covers maximum `peOffset = 0x1000` + 6 bytes) are retained in memory for `inspectWindowsPeArch()`. Enforces `Content-Length` and streaming caps (including `Content-Encoding: gzip` bypass protection), cancels reader on violation, uses `timingSafeEqual` SHA-256, checks `totalBytes === expectedSize`, and unlinks partial `destPath` in `finally` on any failure. Self-running Windows staging uses `fs.copyFile(stagedFile, persistentStageFile)` (zero full-binary RAM buffer). Zero new dependencies added. |
| **A-05** (Windows `\\?\UNC\` path normalization) | **Fixed** | Updated `normalizeExecutablePath()` in `updater.ts` to handle `/^\\\\\?\\UNC\\/i` → `\\` (length-8 prefix slice) separately from `/^\\\\\?\\[a-zA-Z]:\\/` → drive path (length-4 prefix slice), using `path.win32.resolve()` + `.toLowerCase()` on `win32`. Preserves distinct shares (`shareA` vs `shareB`) and POSIX case sensitivity. |
| **A-06** (Hard links / short names / TOCTOU) | **Improved & Documented** | `isSelfExecutable()` now falls back to `isSameFileIdentity()` (`stat(path, { bigint: true })` comparing non-zero `dev` + `ino`) when canonicalized paths differ, catching NTFS hard links (`mklink /H`). Residual TOCTOU window between `isSelfExecutable()` and `replaceWindowsExecutableSafely()` is documented in code comment and Section 3 below (cannot be eliminated completely in user space without OS handle locking; cushioned by Windows mandatory image locking + atomic backup/rollback). |
| **A-07** (Manifest strictness & SemVer notes) | **Tightened** | `requireSha256()` rejects uppercase hex and whitespace (exact 64-char lowercase hex); `commitSha` rejects uppercase hex (exact 40-char lowercase hex); `manifest.version` rejects leading/trailing whitespace and leading `"v"` prefix (while keeping `parseReleaseVersion()` unchanged for `action()` compatibility). Duplicate JSON keys remain an inherent `JSON.parse` limitation (last-key-wins). Existing IEEE-754 numeric prerelease parity in `updater-action.ts` was left unchanged per `updater.test.ts:78-80`. |
| **A-08** (Adversarial regression tests) | **Added** | Added tests in `packages/cli/test/windows-update-uninstall.test.ts` covering trailing DNS dots, encoded upstream paths, credentials (with/without `allowLoopbackHttp`), 25 unsafe IP/host forms, `allowLoopbackHttp` boundaries, manual redirects / bad redirect targets never contacted / loops / max hops / missing `Location`, manifest size caps / invalid UTF-8, streaming artifact download / gzip bypass / truncation / hash mismatch / wrong PE arch / partial-file cleanup, `\\?\UNC\` equivalence & distinct shares, mocked `fs.realPath` failure fallback, and real Windows NTFS hard-link + junction end-to-end self-update refusal. |

---

## 2. Exact Files Changed in Batch 1.1

Only **`3`** files were modified in Batch 1.1 (all already part of the `7`-file Batch 1 set; zero additional files touched):

- `packages/cli/src/services/windows-update-policy.ts`
- `packages/cli/src/services/updater.ts`
- `packages/cli/test/windows-update-uninstall.test.ts`

Combined Batch 1 + 1.1 `git diff --stat` (`7` tracked files vs `HEAD`): `1555 insertions(+), 177 deletions(-)`.

*(Unchanged from Batch 1: `packages/cli/script/windows-dist.ts`, `packages/cli/src/services/updater-action.ts`, `packages/cli/src/services/updater.test.ts`, `packages/cli/test/updater-install.test.ts`.)*

---

## 3. Security Design & Remaining Limitations

- **Constant-memory download pipeline:** Peak heap usage for artifact verification is now bounded by chunk size + `4,104`-byte PE header buffer + SHA-256 context, independent of executable size (even up to `MAX_WINDOWS_EXECUTABLE_BYTES = 1 GiB`).
- **Pre-connection redirect validation:** No redirect hop is contacted until `validateUpdateUrl()` passes for its resolved destination URL.
- **Residual limitations (documented honestly):**
  1. **DNS rebinding / hostname-to-IP resolution:** `validateUpdateUrl()` validates URL syntax, host blocklists, credentials, and IP literals (including IPv4-mapped IPv6, NAT64, 6to4), NOT runtime DNS resolution results (`getaddrinfo`). An eventual hosted feed should restrict URLs to an approved HTTPS host allowlist (e.g., `github.com` / `objects.githubusercontent.com`) and verify detached cryptographic signatures.
  2. **TOCTOU window:** `isSelfExecutable()` runs before `replaceWindowsExecutableSafely()`. Windows mandatory image locking (`EBUSY`/`EPERM`) and NTFS backup/rollback prevent corrupting a running binary in practice.
  3. **Teredo (`2001:0000::/32`) & documentation IP ranges (`192.0.2/24`, `198.51.100/24`, `203.0.113/24`):** Not blocked unless needed; private/loopback/link-local/metadata/CGNAT/unspecified/multicast/reserved/ULA/NAT64/6to4 are blocked.
  4. **Duplicate JSON keys:** Standard `JSON.parse()` uses last-key-wins semantics.
  5. **Windows 8.3 short names / `subst` drives:** Depend on `@effect/platform-node`'s `realPath` underlying OS call (`realpath.native` vs libuv); `isSameFileIdentity()` catches hard-linked / aliased same-volume files regardless.
  6. **Windows file symlink test (`symlink(..., "file")`):** Conditionally skipped when OS Developer Mode / elevation is unavailable; directory junction and NTFS hard-link tests ran and passed unconditionally.
  7. **No feed / no signatures / stale `dist/`:** `JOCODE_UPDATE_MANIFEST_URL` stays unset, `signing.status` allows only `"unsigned"`, and `release-metadata.json` remains unchanged.

---

## 4. Test, Typecheck, and Lint Results

| Command | Result | Details |
| --- | --- | --- |
| `packages/cli`: `bun test src/services/updater.test.ts test/updater-install.test.ts test/windows-standalone-dist.test.ts` (Batch 1.1 run) | **PASS** | `updater.test.ts`: `13/13`; `updater-install.test.ts`: `7/7`; `windows-standalone-dist.test.ts`: `5/5`. |
| `packages/cli`: `bun test test/windows-release-ci.test.ts -t "buildWindowsReleaseMetadata\|resolveReleaseProvenance\|resolveWindowsBuildEnv\|validateWindowsReleaseMetadata\|packageWindowsPortable\|windows-release.yml"` | **PASS (`6 pass, 1 filtered out, 0 fail`, `98 expect()`, `5.22s`, `EXIT=0`)** | Excluded only stale local `packages/cli/dist/` provenance test (`1689bc1...`). |
| `packages/cli`: `bun test test/windows-update-uninstall.test.ts` (solo, after updating `"64-character lowercase SHA-256"` test substring) | **PASS (`14 pass, 0 fail`, `225 expect()`, `21.56s`, `EXIT=0`)** | All A-01–A-08 tests pass, including gzip bypass cap, redirect pre-validation, UNC equivalence, junction, and NTFS hard link end-to-end refusal. *(Earlier parallel run hit a 30s timeout on `CLI uninstall --dry-run` under CPU contention with `typecheck:tsc`; solo run passed in `15.76s`.)* |
| `packages/cli`: `bun typecheck` | **PASS (`EXIT=0`)** | `No type errors in 2,213 files across 2 projects [8.41s]`. |
| `packages/cli`: `bun run typecheck:tsc` | **PASS (`EXIT=0`)** | `tsc -b` exited `0`. |
| `bun run lint:changed HEAD` | **PASS (`EXIT=0`)** | `0 problem(s) in 0 of 283 changed files since 656fd4c8a3` *(covers configured scope only)*. |
| `git -c core.safecrlf=false diff --check` | **PASS (`EXIT=0`)** | Clean whitespace. |

---

## 5. Final Git State & Prohibited Surfaces Confirmation

| Field | Value |
| --- | --- |
| Branch | `chore/remove-opencode-footprints` |
| HEAD | `656fd4c8a31c00b91a3121aa2cbdc7ff7eb08c2e` (`32` ahead / `0` behind `origin/main`) |
| Modified tracked files | `385` (`378` pre-Batch-1 + `7` Batch 1 / 1.1) |
| Staged files | `0` |
| Untracked files (including this report) | `19` (`16` prior reports + `2` prior Phase 2D tests + `JOCODE_PHASE2E2_BATCH1_1_IMPLEMENTATION_REPORT.md`) |
| Non-target diff SHA-256 (`378` prior files) | `157732581375c33fbb0a04bbba8063b233975481ae3f2b7a20933f4a4ce12336` (**exact match**) |
| Full working-tree diff SHA-256 (`385` files) | `e51005515802a05ea2dc9d5cf56316d019d6a101f634b4662be852edba198c1a` |

### Confirmation of Untouched Prohibited Surfaces & Zero Git Operations
- Zero changes to `.github/workflows/windows-release.yml`, `packages/cli/script/package-windows.ts`, `packages/cli/script/validate-windows-release.ts`, `packages/cli/script/install.ps1`, `packages/cli/script/uninstall.ps1`, `release-metadata.json` schema, Desktop packaging, prior phase reports, or unrelated deferred findings.
- `packages/cli/dist/release/release-metadata.json` mtime unchanged at `2026-12-18T16:00:24.4918259Z`.
- Zero new dependencies, zero hosted feed configured, zero manifest generation, zero automatic update activation.
- Zero Git mutations (no staging, unstaging, commits, amendments, pushes, merges, rebases, resets, cleans, branch changes, tags, releases, or history modifications).

Stopped after implementation and reporting. Waiting for owner authorization for the independent audit.
