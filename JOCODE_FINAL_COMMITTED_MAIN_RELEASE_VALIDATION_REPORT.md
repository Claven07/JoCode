# JoCode — Final Committed `main` Release Validation Report

**Validation Date:** 2026-12-20 (`2026-12-19T22:10Z–22:22Z` UTC)  
**Repository:** `D:\Programming Languages\Project\JoCode\JoCode` (`Claven07/JoCode`)  
**Target Commit:** `e1442d78053dd00832e85e92337f36e2c1854e76` (`main`)  
**Isolated Validation Directory:** `D:\jocode-final-main-validation`  
**Mode:** Validation-only (zero source edits, zero Git mutations, zero remote operations, zero publishing)

---

## 1. Executive Verdict

**`PASS`** *(with documented expected release-scope limitations: unsigned binary / no Authenticode certificate, local build context rather than hosted GitHub `windows-2025` CI execution, and no live hosted update feed yet — no product, packaging, metadata, manifest, ConPTY, or security failures).*

The exact committed `main` tree (`e1442d78053dd00832e85e92337f36e2c1854e76`) built cleanly from scratch via `git archive` with zero pre-existing `node_modules`, `.cache`, or `dist/` artifacts, produced a verified Windows x64 `jocode.exe` and deterministic portable ZIP carrying the exact 40-character commit SHA, passed manifest emission/parser/negative verification, passed **`53/53` tests (`640 expect()` calls)** across all `7` release/updater/installer/manifest test files (including real ConPTY Ctrl-C), and passed compiled `service-smoke.ts` with zero lingering `jocode` processes.

---

## 2. Exact Commit Identity

- **Original repository branch:** `main`
- **Original repository `HEAD` (before & after):** `e1442d78053dd00832e85e92337f36e2c1854e76`
- **Target commit validated:** `e1442d78053dd00832e85e92337f36e2c1854e76`
- **Isolated `HEAD` / branch:** `e1442d78053dd00832e85e92337f36e2c1854e76` (`main`)
- **Archive integrity (`git archive --format=tar`):** `236,185,600` bytes, SHA-256 `60199abf462d9e79fcab3340b145a78ca7e0542b37ea08d2bd0cb6a76fe5e1ff` (deleted after extraction into `D:\jocode-final-main-validation`)
- **Remote state (unchanged):** `origin/main` remains `0d2c716e4c821bda7c3d4b8b80d6dfb38cb1f5fa`; `origin/chore/remove-opencode-footprints` remains `656fd4c8a31c00b91a3121aa2cbdc7ff7eb08c2e`
- **Local refs snapshot (identical before & after):**
  - `0d2c716e4c821bda7c3d4b8b80d6dfb38cb1f5fa refs/remotes/origin/HEAD`
  - `0d2c716e4c821bda7c3d4b8b80d6dfb38cb1f5fa refs/remotes/origin/main`
  - `656fd4c8a31c00b91a3121aa2cbdc7ff7eb08c2e refs/heads/backup-pre-reconcile`
  - `656fd4c8a31c00b91a3121aa2cbdc7ff7eb08c2e refs/remotes/origin/chore/remove-opencode-footprints`
  - `e1442d78053dd00832e85e92337f36e2c1854e76 refs/heads/chore/remove-opencode-footprints`
  - `e1442d78053dd00832e85e92337f36e2c1854e76 refs/heads/main`

---

## 3. Isolated Environment Details

| Item | Value |
| --- | --- |
| Directory | `D:\jocode-final-main-validation` (outside original repo; no Git worktree created) |
| Construction | Read-only `git archive` extracted via `tar.exe` + read-only `robocopy` of `.git` (excluding `worktrees`, `*.lock`; `ROBOCOPY_GIT_EXIT=1`) |
| Pre-install cleanliness | `HAS_NODE_MODULES=False`, `HAS_CLI_DIST=False`, `HAS_CLI_CACHE=False`, `HAS_UNTRACKED_REPORTS=0`, `ISOLATED_DIFF_IGNORE_CR=0`, `ISOLATED_UNTRACKED=0` |
| OS / Shell / Runtime | `Microsoft Windows NT 10.0.26300.0`, PowerShell `5.1.26100.9818`, Bun `1.4.5` |
| Disk Free (`D:` post-validation) | `39.83 GB` |
| Dependency install | `bun install --frozen-lockfile --backend=copyfile` (`BUN_INSTALL_EXIT=0`, `1,550` packages, `58,762 ms`) |
| Build env flags | `NODE_OPTIONS=--max-old-space-size=4096`, `OPENCODE_DISABLE_AUTOUPDATE=1`, `OPENCODE_DISABLE_MODELS_FETCH=1` |

---

## 4. Fresh Windows x64 Build, Packaging & Identity Results

| Step | Command | Exit | Duration | Outcome |
| --- | --- | ---: | ---: | --- |
| Build | `bun run build:windows` | `0` | `399,126 ms` | Fresh Vite Web UI (`54.55s`), Brotli app archive, ripgrep `16.0.0`, compiled `cli-windows-x64 (jocode.exe)`, staged `dist\windows-x64` |
| Package | `bun run package:windows` | `0` | `21,288 ms` | Deterministic Deflate ZIP (`269,272,547` → `134,607,296` bytes, ratio `0.4999`, `50.01%` savings), `SHA256SUMS`, `.sha256`, `release-metadata.json` |
| Validate | `bun run validate:windows` | `0` | `6,332 ms` | `verified: true` against exact SHA `e1442d78053dd00832e85e92337f36e2c1854e76` |

### Executable & Distribution Checks
- **Executable filename:** `jocode.exe` (distinct from stale repo `fc3c4cd6...` / `269,191,168` B)
- **PE Header:** `MZ=0x5A4D`, `PE=0x00004550`, `MACHINE=0x8664` (`x64`)
- **Authenticode status:** `NotSigned` (expected under unsigned initial release policy)
- **CLI probes** (isolated temp `HOME`/`USERPROFILE`/`LOCALAPPDATA`/`APPDATA`/`XDG_*`/`OPENCODE_DB`):
  - `jocode.exe --version` → `EXIT=0`, `jocode v2.4.4`
  - `jocode.exe --help` → `EXIT=0`, contains `JoCode command line interface` (`HELP_HAS_JOCODE=True`)
  - `jocode.exe upgrade` → `EXIT=1`, `JoCode self-update is unavailable`, `never falls back to opencode.ai` (`True`), points to `https://github.com/Claven07/JoCode` (`True`)
- **Distribution `README.txt` checks:** `README_UPSTREAM_HITS=0` (for `opencode\.ai|anomalyco|@opencode/cli|Anomaly\.OpenCode`), `README_HAS_SMARTSCREEN=True`, `README_HAS_GET_FILEHASH=True`, `README_HAS_NOT_IDENTITY=True`
- **ZIP archive entries (`tar.exe -tf`):** exact 4 files — `LICENSE`, `README.txt`, `THIRD_PARTY_NOTICES.txt`, `jocode.exe`

---

## 5. Fresh Artifacts — Sizes & SHA-256 Hashes

All files located under `D:\jocode-final-main-validation\packages\cli\dist\`:

| Relative Path | Size (bytes) | LastWriteTimeUtc | SHA-256 |
| --- | ---: | --- | --- |
| `windows-x64\jocode.exe` | `269,240,320` | `2026-12-19T22:18:57.3650521Z` | `f285e712b7c1d33b62f20afb8e0fa1f0797862c08c11550fd38a288c51e55591` |
| `windows-x64\LICENSE` | `1,086` | `2026-12-19T21:57:57.0000000Z` | `b5c625d157735f04e1b2b7ceccee849130b554bdb23cd58db55a38a257efbbdd` |
| `windows-x64\README.txt` | `3,329` | `2026-12-19T22:19:00.2559148Z` | `ba86d5a7719e8838a54948585b67281b857c416cc7d39a0e444c8a6ab80d0a64` |
| `windows-x64\THIRD_PARTY_NOTICES.txt` | `27,812` | `2026-12-19T22:19:00.2551105Z` | `1a5d6008f205aa85180c6f076f775b35a96a9222297b26d1fcc2bf30dcfb6e7b` |
| `release\JoCode-windows-x64-portable.zip` | `134,607,296` | `2026-12-19T22:19:14.6036394Z` | `dc9a1810bb02e348c4f95ff0c195fde821c6ba33b8d060618b047282d061c0fa` |
| `release\JoCode-windows-x64-portable.zip.sha256` | `98` | `2026-12-19T22:19:14.7152278Z` | `7e60eb57f04850cd2332b1468facdf245c8096fb21f1b5bb86cd0bf9dce0eb61` |
| `release\release-metadata.json` | `508` | `2026-12-19T22:19:14.7171369Z` | `cd6566145815b74519a163984b6f580ef7ecf78ca412025f4f687374a4ea6e3c` |
| `release\SHA256SUMS` | `175` | `2026-12-19T22:19:14.7142216Z` | `868132f3fd18e54675264a75fbefef761abe6ec3f2eb74aed811b1d4d4b2f998` |

`SHA256SUMS` and `JoCode-windows-x64-portable.zip.sha256` both match the actual ZIP (`dc9a1810...`) and executable (`f285e712...`) hashes verbatim.

---

## 6. Release Metadata Verification (Exact 12-Key Contract)

```json
{
  "product": "JoCode",
  "version": "2.4.4",
  "target": "windows-x64",
  "architecture": "x64",
  "buildContext": "local",
  "artifactFilename": "JoCode-windows-x64-portable.zip",
  "artifactSize": 134607296,
  "sha256": "dc9a1810bb02e348c4f95ff0c195fde821c6ba33b8d060618b047282d061c0fa",
  "executableFilename": "jocode.exe",
  "executableSha256": "f285e712b7c1d33b62f20afb8e0fa1f0797862c08c11550fd38a288c51e55591",
  "workflowRunId": "local",
  "commitSha": "e1442d78053dd00832e85e92337f36e2c1854e76"
}
```

- `META_KEY_COUNT=12`
- Sorted keys: `architecture,artifactFilename,artifactSize,buildContext,commitSha,executableFilename,executableSha256,product,sha256,target,version,workflowRunId`
- `commitSha` matches target commit `e1442d78053dd00832e85e92337f36e2c1854e76` exactly.

---

## 7. Updater Manifest Verification

Emitted strictly outside `dist/release/` to `D:\jocode-final-main-validation\update-manifest-final-validation.json` (`EMIT_EXIT=0`) using clearly labelled **validation-only fixture URLs** (`https://example.invalid/validation-fixture/v2.4.4/...` — **not** published release URLs):

- `schemaVersion: 1`, `product: "jocode"`, `repository: "https://github.com/Claven07/JoCode"`, `channel: "latest"`, `version: "2.4.4"`, `commitSha: "e1442d78053dd00832e85e92337f36e2c1854e76"`
- `windows-x64`: `kind: "pe-executable"`, `filename: "jocode.exe"`, `size: 269240320`, `sha256: "f285e712b7c1d33b62f20afb8e0fa1f0797862c08c11550fd38a288c51e55591"`, `arch: "x64"`, `signing: { status: "unsigned" }`
- `archive`: `filename: "JoCode-windows-x64-portable.zip"`, `size: 134607296`, `sha256: "dc9a1810bb02e348c4f95ff0c195fde821c6ba33b8d060618b047282d061c0fa"`

Production-parser and negative-case verification (`scratch/verify-final-manifest.ts`, `MANIFEST_VERIFY_EXIT=0`):
- `parseJoCodeUpdateManifest()` accepted the emitted manifest (`parserAccepted: true`) and verified exact disk SHA-256 and byte sizes for both `jocode.exe` and the portable ZIP.
- **All negative cases rejected (`allNegativeChecksPassed: true`):**
  - `commitSha` = `"unknown"`, `"e1442d7"` (abbreviated), uppercase `"E1442D78..."`, and non-hex (`"0"*39 + "z"`) in **both** `parseJoCodeUpdateManifest()` and `buildJoCodeUpdateManifest()`.
  - Uppercase executable `sha256`, wrong product casing (`"JoCode"`), wrong `schemaVersion` (`2`), and unexpected top-level key (`unexpected: true`).
  - Protected output paths (`dist/release/update-manifest.json`, `dist/release/release-metadata.json`).
- Confirmed original repo contains no `update-manifest.json` (`ORIG_HAS_MANIFEST=False`).

---

## 8. Release, Updater, Installer & Distribution Test Results

All tests ran sequentially inside `D:\jocode-final-main-validation\packages\cli` against the fresh `e1442d7...` build:

| Command | Result | Details |
| --- | --- | --- |
| `bun test --timeout 60000 test/windows-installer-portable.test.ts` | **PASS (`3 pass, 0 fail`, `71 expect()`, `18.77s`, `EXIT=0`)** | `createDeterministicZip` (`145.35ms`), `install.ps1`/`uninstall.ps1` (`8803.32ms`), fresh ZIP + installed `jocode.exe` outside repo without Bun in spaces/non-ASCII dirs + ConPTY Ctrl-C (`9404.74ms`). |
| `bun test --timeout 60000 test/windows-standalone-dist.test.ts test/windows-update-uninstall.test.ts test/updater-install.test.ts src/services/updater.test.ts test/emit-update-manifest.test.ts test/windows-release-ci.test.ts` | **PASS (`50 pass, 0 fail`, `569 expect()`, `65.74s`, `EXIT=0`)** | `emit-update-manifest`: `4/4`; `updater-install`: `7/7`; `windows-release-ci`: `7/7` (incl. built-dir integrity/provenance `9955.60ms`); `windows-standalone-dist`: `5/5` (incl. built-dir exec `9771.09ms`); `windows-update-uninstall`: `14/14` (incl. compiled fail-closed upgrade/uninstall `888.66ms`); `updater`: `13/13`. |
| **Combined total** | **`53 pass, 0 fail` (`640 expect()`)** | Zero failures, zero skipped release checks. |

---

## 9. ConPTY & Runtime Smoke-Test Results

- **ConPTY Ctrl-C (`windows-installer-portable.test.ts`):** Installed the fresh ZIP (`dc9a1810...` / `jocode.exe` `f285e712...`) via `install.ps1` into a temp directory containing spaces and non-ASCII characters with no Bun on `PATH`, launched `--standalone` inside real ConPTY (`bun-pty`), sent `\x03` twice, and asserted clean exit code **`130`** (`PASS`, `9404.74ms`).
- **Compiled service smoke (`bun run script/service-smoke.ts`):** **`SERVICE_SMOKE_EXIT=0`**, **`ELAPSED_MS=3291`** (exercises `dist/windows-x64/jocode.exe` election, auth, embedded Web UI, client MCP WebSocket, plugin discovery, and clean shutdown).
- **Fail-closed upgrade check:** Verified both via direct binary probe (`UPG_EXIT=1`, no upstream fallback) and via `updater-install.test.ts` + `windows-update-uninstall.test.ts`.
- **Lingering `jocode` processes:** `NONE` before tests, `NONE` after tests.

---

## 10. Original Repository Integrity Comparison

| Check | Before Validation | After Validation | Status |
| --- | --- | --- | --- |
| Branch | `main` | `main` | Exact |
| `HEAD` | `e1442d78053dd00832e85e92337f36e2c1854e76` | `e1442d78053dd00832e85e92337f36e2c1854e76` | Exact |
| Modified tracked (`MOD`) | `0` | `0` | Exact |
| Staged (`STAGED`) | `0` | `0` | Exact |
| Untracked (`UNTRACKED`) | `26` | `26` (`27` with this report) | Exact |
| `git show-ref` snapshot | 6 refs exact | 6 refs exact | Exact |
| `git diff --check` | — | `EXIT=0` | Clean |
| `packages/cli/dist/release/update-manifest.json` | Absent | Absent (`ORIG_HAS_MANIFEST=False`) | Exact |

All `10` files in `D:\Programming Languages\Project\JoCode\JoCode\packages\cli\dist\` remain byte-for-byte identical across byte size, UTC timestamp, and SHA-256:

| Relative Path | Size (bytes) | LastWriteTimeUtc | SHA-256 | Match |
| --- | ---: | --- | --- | --- |
| `cli-windows-x64\bin\jocode.exe` | `269191168` | `2026-12-18T16:00:16.9914912Z` | `fc3c4cd63156e00621f009b6ab0a593c9f6ce973b2782e32dafd93685c79f2ef` | Exact |
| `cli-windows-x64\package.json` | `237` | `2026-12-18T16:00:17.1439559Z` | `159e6af19382d0effa9ee44df7b03bd9143d8226d97b3db53edfe8d8b4f39946` | Exact |
| `release\JoCode-windows-x64-portable.zip` | `134576439` | `2026-12-18T16:00:24.4212247Z` | `f02ccaa2024b39efbd00c0ad10a64b98fe410c87b61cc879fb860ff0a773ff0b` | Exact |
| `release\JoCode-windows-x64-portable.zip.sha256` | `98` | `2026-12-18T16:00:24.4918259Z` | `308e74db63738697401ae473301777db90de3e47ca4a5f7e7e091f69f3944431` | Exact |
| `release\release-metadata.json` | `508` | `2026-12-18T16:00:24.4918259Z` | `98c3676955a35474160172c299c1ce6862deabf9540da11447d9c2da12e38f16` | Exact |
| `release\SHA256SUMS` | `175` | `2026-12-18T16:00:24.4909187Z` | `9b05c268684f22711193eb2a196b0ed3931fc72ec2176f0e933df7e450f89901` | Exact |
| `windows-x64\jocode.exe` | `269191168` | `2026-12-18T16:00:16.9914912Z` | `fc3c4cd63156e00621f009b6ab0a593c9f6ce973b2782e32dafd93685c79f2ef` | Exact |
| `windows-x64\LICENSE` | `1065` | `2026-12-04T12:35:51.6061093Z` | `625f0f619133f89bbbb2abe37369613dfa1885eba1e50d02170deb62bb42cb6b` | Exact |
| `windows-x64\README.txt` | `2684` | `2026-12-18T16:00:17.7213505Z` | `93e30dd266792809054cd8e8ee0449eeacd76e26d698fcdd052d77410b82058c` | Exact |
| `windows-x64\THIRD_PARTY_NOTICES.txt` | `27671` | `2026-12-18T16:00:17.7207581Z` | `485faed12468a44b7ba22bf5bf767152028eeed0a05c31209ef9c4c89c135bfd` | Exact |

---

## 11. Known Limitations (Verified Facts vs. Deferred Scope)

1. **Unsigned binary (`NotSigned`):** Initial unsigned release policy applies; SmartScreen warning and SHA-256 integrity-only notice are shipped in `README.txt` and release docs.
2. **Local build context (`buildContext: "local"`):** Actual execution of `.github/workflows/windows-release.yml` on GitHub-hosted `windows-2025` runners requires pushing `main` and dispatching the workflow (not performed here).
3. **No live update feed:** `JOCODE_UPDATE_MANIFEST_URL` remains unconfigured; `update-manifest-final-validation.json` used validation-only `https://example.invalid/...` URLs.
4. **Non-blocking `LICENSE` line-ending note:** `git archive` extracted `LICENSE` with `1,086` bytes (`CRLF`, SHA-256 `b5c625d1...`) vs `1,065` bytes (`LF`) in the original repo's stale `dist/windows-x64/LICENSE`. Normal archive checkout behavior; content valid.
5. **Pre-existing non-CLI items remain deferred** (outside Windows x64 CLI validation scope): `desktop-native.test.ts` (`4/22` from `C31` `bdc832c`), `6` deferred What's New E2E tests, `SECURITY.md` unverified contact, Desktop packaging/rebrand, WSL/SSH remote runtimes, provider attribution headers, MCP OAuth metadata, npm/Linux/macOS distribution, and Batch 4 hosted feed/Authenticode.
6. **External validation folders:** `D:\jocode-final-main-validation` (and earlier `D:\jocode-val-2e2` and `D:\jocode-reconcile-backup-20261220`) remain outside the repository for optional inspection.

**No push, publish, tag, release, or further implementation performed.** Stopped for owner review.
