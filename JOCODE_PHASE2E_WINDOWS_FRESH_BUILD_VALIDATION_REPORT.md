# JoCode — Fresh Windows Distribution Validation Report

**Validation Date:** 2026-12-20 (`2026-12-19T21:29Z–21:35Z` UTC)  
**Repository:** `D:\Programming Languages\Project\JoCode\JoCode` (`Claven07/JoCode`)  
**Branch:** `chore/remove-opencode-footprints`  
**HEAD:** `656fd4c8a31c00b91a3121aa2cbdc7ff7eb08c2e` (`32` ahead / `0` behind `origin/main`)  
**Isolated Validation Copy:** `D:\jocode-val-2e2` (outside repository; `.git` and existing `dist/` excluded)  
**Overall Verdict:** **PASS — Fresh Windows x64 build, packaging, integrity validation, ConPTY Ctrl-C (`exit 130`), and service smoke all passed with zero product regressions.** Three unit-test failures occurred solely because `.git` was intentionally excluded from the isolated copy (`readGitCommitSha` returned `"unknown"`).

---

## 1. Build Environment

| Component | Value |
| --- | --- |
| OS | `Microsoft Windows NT 10.0.26300.0` (`AMD64`) |
| Shell | Windows PowerShell `5.1.26100.9818` |
| Runtime / Test Runner | Bun `1.4.5` |
| Disk Free Space (post-build/test) | `D:` `43.77 GB`, `C:` `5.67 GB` |
| Build Isolation | Full source copy at `D:\jocode-val-2e2` (`.git`, `node_modules`, `dist`, `out`, `test-results`, `target`, `.next`, `bun-app-archive.bin` excluded; cached `packages\cli\.cache\ripgrep` preserved) |
| Install Command | `bun install --frozen-lockfile --backend=copyfile` (`BUN_INSTALL_EXIT=0`, `1550` packages) |
| Build / Package / Validate | `bun run build:windows` (`EXIT=0`), `bun run package:windows` (`EXIT=0`), `bun run validate:windows` (`EXIT=0`) in `D:\jocode-val-2e2\packages\cli` with `NODE_OPTIONS=--max-old-space-size=4096`, `OPENCODE_DISABLE_AUTOUPDATE=1`, `OPENCODE_DISABLE_MODELS_FETCH=1` |

`D:\jocode-val-2e2` was confirmed to contain no `.git` directory (`HAS_GIT=False`) and created its own fresh `packages\cli\dist\` (`HAS_CLI_DIST_IN_COPY=True`).

---

## 2. Exact Source Revision & Working-Tree Scope

- **Branch:** `chore/remove-opencode-footprints`
- **Base Commit (`HEAD`):** `656fd4c8a31c00b91a3121aa2cbdc7ff7eb08c2e`
- **Relation to `origin/main`:** `0` behind / `32` ahead
- **Working-Tree Changes Validated:** `385` modified tracked files (`FULL_DIFF_BYTES=787149`, `FULL_DIFF_SHA256=2fb52ab050f1deef8c2b5d3e63f4edb5aa96b5335fc66d4a646b5849dfc3b471`), `0` staged files, and `24` pre-existing untracked files (20 phase reports plus `packages/cli/script/emit-update-manifest.ts`, `packages/cli/test/emit-update-manifest.test.ts`, `packages/desktop/script/utils.test.ts`, and `packages/gui-plugins/src/updater/whats-new.test.ts`)
- **Governance:** Zero repository source, test, config, workflow, dependency, or prior-report edits; zero Git mutations; nothing published or uploaded.

---

## 3. Isolated Output Location & Fresh Artifacts

All generated artifacts were written exclusively inside:
- `D:\jocode-val-2e2\packages\cli\dist\windows-x64\`
- `D:\jocode-val-2e2\packages\cli\dist\release\`

| Relative Path | Size (bytes) | LastWriteTimeUtc | SHA-256 |
| --- | ---: | --- | --- |
| `windows-x64\jocode.exe` | `269239296` | `2026-12-19T21:29:47.7558342Z` | `0c4261dba55b48f9a51b6bdb385d194a35016c19c20a853c88cfc8227d00e39d` |
| `windows-x64\LICENSE` | `1065` | `2026-12-04T12:35:51.6061093Z` | `625f0f619133f89bbbb2abe37369613dfa1885eba1e50d02170deb62bb42cb6b` |
| `windows-x64\README.txt` | `2944` | `2026-12-19T21:29:49.1708314Z` | `341a2dc67621ca849951663bc1f7a0ac655552f6355a8f3b0806b6ec2d17cdec` |
| `windows-x64\THIRD_PARTY_NOTICES.txt` | `27671` | `2026-12-19T21:29:49.1698919Z` | `485faed12468a44b7ba22bf5bf767152028eeed0a05c31209ef9c4c89c135bfd` |
| `release\JoCode-windows-x64-portable.zip` | `134606509` | `2026-12-19T21:30:02.6666969Z` | `19ee9621fd1f5bcec57b9db20e2bbbc90ddb7206bcb3cd14ed6fad310009c0ad` |
| `release\JoCode-windows-x64-portable.zip.sha256` | `98` | `2026-12-19T21:30:02.8346724Z` | `b6cba8244649528f7f61049f16ade0f4aa9fd752379dabd22f2bf15abaa63288` |
| `release\release-metadata.json` | `475` | `2026-12-19T21:30:02.8356197Z` | `921c62bc76ba78442f98291eff94fd92a49dc2362796c5609a2c1c4f7e1d1a8d` |
| `release\SHA256SUMS` | `175` | `2026-12-19T21:30:02.8337097Z` | `695650a9b8c4a77126faae319b5e363c6d1dddd4e3796dd009670d5852280de9` |

---

## 4. Executable, PE Header, Identity & Branding Verification

- **Executable filename:** `jocode.exe` (`269,239,296` bytes — distinct from stale repo `fc3c4cd6...` / `269,191,168` bytes)
- **PE Header:** `MZ=0x5A4D`, `PE=0x00004550`, `MACHINE=0x8664` (Windows `x64`)
- **Authenticode Status:** `NotSigned` (expected under the approved initial unsigned GitHub Releases policy)
- **Isolated Binary Probe** (temporary `HOME`/`USERPROFILE`/`LOCALAPPDATA`/`APPDATA`/`XDG_*`/`OPENCODE_DB`):
  - `jocode.exe --version` → `EXIT=0`, `jocode v2.4.4`
  - `jocode.exe --help` → `EXIT=0`, contains `jocode` (`HELP_HAS_JOCODE=True`)
  - `jocode.exe upgrade` → `EXIT=1`, displays `JoCode self-update is unavailable`, explicitly states `No verified JoCode update feed is configured for this standalone build. JoCode never falls back to opencode.ai, @opencode/cli, or Anomaly.OpenCode. Check https://github.com/Claven07/JoCode for manual releases.`, and provides SHA-256 manual replacement guidance
- **Upstream Branding Check on `dist\windows-x64\README.txt`:** `Select-String` for `opencode\.ai|anomalyco|@opencode/cli|Anomaly\.OpenCode` returned `0` matches (`README_UPSTREAM_MATCHES=0`)
- **Unsupported Architectures Fail Closed:** Verified by `windows-update-uninstall.test.ts` (`validates explicit update channels and Windows architectures` passed) and prior Phase 2E.2 `SUPPORTED_WINDOWS_TARGETS = ["windows-x64"]` / `packageWindowsPortable()` guard.

---

## 5. Portable Archive & Release Metadata Validation

- **ZIP Entries (`tar.exe -tf`):** Exact 4 files — `LICENSE`, `README.txt`, `THIRD_PARTY_NOTICES.txt`, `jocode.exe`.
- **`SHA256SUMS`:**
  - `19ee9621fd1f5bcec57b9db20e2bbbc90ddb7206bcb3cd14ed6fad310009c0ad  JoCode-windows-x64-portable.zip` (exact match)
  - `0c4261dba55b48f9a51b6bdb385d194a35016c19c20a853c88cfc8227d00e39d  jocode.exe` (exact match)
- **`JoCode-windows-x64-portable.zip.sha256`:**
  - `19ee9621fd1f5bcec57b9db20e2bbbc90ddb7206bcb3cd14ed6fad310009c0ad  JoCode-windows-x64-portable.zip` (exact match)
- **`release-metadata.json` (`12` exact keys):**
  ```json
  {
    "product": "JoCode",
    "version": "2.4.4",
    "target": "windows-x64",
    "architecture": "x64",
    "buildContext": "local",
    "artifactFilename": "JoCode-windows-x64-portable.zip",
    "artifactSize": 134606509,
    "sha256": "19ee9621fd1f5bcec57b9db20e2bbbc90ddb7206bcb3cd14ed6fad310009c0ad",
    "executableFilename": "jocode.exe",
    "executableSha256": "0c4261dba55b48f9a51b6bdb385d194a35016c19c20a853c88cfc8227d00e39d",
    "workflowRunId": "local",
    "commitSha": "unknown"
  }
  ```
  Keys sorted: `architecture,artifactFilename,artifactSize,buildContext,commitSha,executableFilename,executableSha256,product,sha256,target,version,workflowRunId`.  
  `commitSha: "unknown"` is expected because `.git` was intentionally excluded from `D:\jocode-val-2e2`.
- **Fail-Closed Update Manifest Emission Check:**
  ```powershell
  bun script/emit-update-manifest.ts --channel=latest --executable-url=https://github.com/Claven07/JoCode/releases/download/v2.4.4/jocode.exe --output=D:\jocode-val-2e2\out-manifest.json
  ```
  Exited `1` with `Cannot emit update manifest from release-metadata.json with commitSha "unknown".` (`emit-update-manifest.ts:169`); `OUT_MANIFEST_EXISTS=False`.

---

## 6. ConPTY Ctrl-C Regression Results

Executed sequentially with zero CPU contention inside `D:\jocode-val-2e2\packages\cli`:
- **Test file:** `test/windows-installer-portable.test.ts` (`3 pass, 0 fail, 71 expect() calls, 29.05s, EXIT_CODE=0, ELAPSED_MS=29132`)
- **Pre-run `jocode` processes:** `NONE`
- **Post-run `jocode` processes:** `NONE`
- **Executable verified:** `windows-installer-portable.test.ts:21-24` resolves `builtExe` and `builtZip` from `path.resolve(import.meta.dirname, "..")/dist/...`, pointing strictly to the fresh `D:\jocode-val-2e2\packages\cli\dist\release\JoCode-windows-x64-portable.zip` (`19ee9621...`) and `jocode.exe` (`0c4261db...`), extracted and installed via `install.ps1` into a temp directory containing spaces and non-ASCII characters with no Bun on `PATH`.
- **ConPTY behavior:** Rendered TUI inside real ConPTY (`bun-pty`), received `\x03` twice, and exited cleanly with expected exit code **`130`** (`13664.81ms`, pass on first run; no repeat required because output was consistent and clean).

---

## 7. Complete Test & Smoke Validation Results

All commands ran sequentially inside `D:\jocode-val-2e2\packages\cli`:

| Command / Test File | Result | Details |
| --- | --- | --- |
| `test/windows-installer-portable.test.ts` | **PASS (`3/3`, `71 expect()`, `29.05s`)** | `createDeterministicZip` (`233.52ms`), `install.ps1`/`uninstall.ps1` (`14511.18ms`), fresh ZIP/installed `jocode.exe` + ConPTY Ctrl-C exit `130` (`13664.81ms`). |
| `test/windows-standalone-dist.test.ts` | **PASS (`5/5`)** | Includes built `windows-x64` validation, branding, and repo-independent execution (`8613.46ms`). |
| `test/windows-update-uninstall.test.ts` | **PASS (`14/14`)** | Includes spaces/non-ASCII CLI uninstall (`23476.02ms`) and compiled `jocode.exe` fail-closed upgrade/uninstall (`1027.45ms`). |
| `test/updater-install.test.ts` | **PASS (`7/7`)** | Unconfigured fail-closed, blocked upstream managers/URLs, invalid versions, dev guidance, HTTPS manifest/self-update staging, Node CLI name. |
| `src/services/updater.test.ts` | **PASS (`13/13`)** | Policy parsing, upgrade-only SemVer precedence, downgrade rejection, strict version limits. |
| `test/emit-update-manifest.test.ts` | **3 pass, 1 fail (expected `.git` exclusion)** | Sole failure at `L232`: `readGitCommitSha(cliDir)` returned `"unknown"` because `.git` was excluded; `packageWindowsPortable` passed that into `GITHUB_ACTIONS: "true"`, triggering fail-closed guard at `windows-dist.ts:641` (`GitHub Actions environment is missing 40-char GITHUB_SHA (got "unknown")`). |
| `test/windows-release-ci.test.ts` | **5 pass, 2 fail (expected `.git` exclusion)** | **Passed:** `built local Windows release directory passes full integrity, provenance, & binary verification` (`6623.12ms`), `windows-release.yml` workflow test (`59.46ms`), metadata/env/schema validation tests. **Failed solely on missing `.git`:** `resolveReleaseProvenance` (`L150`: expected `/^[0-9a-f]{40}$/`, got `"unknown"`) and `packageWindowsPortable` (`L338` → `windows-dist.ts:641`: got `"unknown"`). |
| `bun run script/service-smoke.ts` | **PASS (`EXIT=0`, `4051ms`)** | Uses `dist/windows-x64/jocode.exe` first (`service-smoke.ts:20-23`). Post-smoke `jocode` processes: `NONE`. |

**Totals across 7 test files:** `50 pass, 3 fail` (`53` tests, `595 expect()` calls). All `3` failures are strictly expected isolation artifacts from excluding `.git` in `D:\jocode-val-2e2` — zero genuine product, packaging, ConPTY, or security failures.

---

## 8. Remaining Blockers & Pre-Release Requirements

No product or packaging regressions block local Windows x64 validation. Before publishing an external Windows release, the following pre-existing owner/release items remain:

1. **Commit/branch provenance (`40`-char `commitSha`):** Local validation ran without `.git` and against uncommitted working-tree changes (`385` modified tracked files). Production artifacts and `emit-update-manifest.ts` require a clean committed `40`-char `commitSha` (e.g., via `windows-release.yml` on `main` once the cleanup changes are reviewed, committed, and pushed).
2. **Unsigned release / SmartScreen disclosure:** `jocode.exe` is `NotSigned`. Initial unsigned GitHub Releases must document SHA-256 verification and Windows SmartScreen warnings explicitly (no signing certificate configured).
3. **No hosted update feed:** `JOCODE_UPDATE_MANIFEST_URL` remains unconfigured; `jocode upgrade` remains fail-closed. Hosted HTTPS feed, host allowlist, raw `jocode.exe` asset upload, and detached manifest/binary signing remain Batch 4 owner decisions.
4. **Validation copy retention:** `D:\jocode-val-2e2` remains outside the repository for optional owner inspection and may be deleted once no longer needed.
5. **Pre-existing non-Windows/deferred items unchanged:** `32`-commit divergence from `origin/main`, `SECURITY.md` unverified contact, `6` deferred What's New E2E tests, `desktop-native.test.ts` (`hr`/`hu`/`is`/`lt`), `openrouter.ts`/`attribution.ts` headers, un-gated `triage-*.yml`, Desktop `opencode.exe`/`windows-x64-baseline` mismatch, MCP OAuth `CLIENT_METADATA_URL`, WSL/SSH runtimes, native-speaker review, and Phase 2E.2 P3 notes (`R-01`–`R-04`).

---

## 9. Confirmation Original `packages/cli/dist/` Is Unchanged

All `10` files in `D:\Programming Languages\Project\JoCode\JoCode\packages\cli\dist\` match the pre-validation snapshot identically across size, UTC timestamp, and SHA-256:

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

The original `release-metadata.json` remains dated `2026-12-18T16:00:24.4918259Z` (`commitSha: "1689bc1daebe91e237cdc6249916b86bd3ee492f"`).

---

## 10. Final Git State & Diff Hashes

- **Branch:** `chore/remove-opencode-footprints`
- **HEAD:** `656fd4c8a31c00b91a3121aa2cbdc7ff7eb08c2e` (`0` behind / `32` ahead of `origin/main`)
- **Modified tracked files:** `385`
- **Staged files:** `0`
- **Untracked files:** `24` prior to this report → **`25`** after adding `JOCODE_PHASE2E_WINDOWS_FRESH_BUILD_VALIDATION_REPORT.md`
- **`git diff --check`:** `EXIT=0`
- **`FULL_DIFF_SHA256`:** `2fb52ab050f1deef8c2b5d3e63f4edb5aa96b5335fc66d4a646b5849dfc3b471` (`787149` bytes — exact match to Phase 2E.2 final audit baseline)
- **`NON_TARGET_SHA256` (baseline reference from Phase 2E.2 final audit):** `157732581375c33fbb0a04bbba8063b233975481ae3f2b7a20933f4a4ce12336` (not separately recomputed in this pass; mathematically preserved because `FULL_DIFF_SHA256` across all `385` tracked files matches byte-for-byte)
- **Git mutations performed:** None.
