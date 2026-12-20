# JoCode — P0 Governance & Repository Identity Implementation Report

## 1. Executive Summary

Completed the isolated **P0 Governance & Repository Identity Cleanup** batch on branch `chore/remove-opencode-footprints` (`HEAD` `656fd4c8a31c00b91a3121aa2cbdc7ff7eb08c2e`) covering the four approved P0 governance items (`META-01`, `META-02`, `META-03`, `META-06`) and the read-only investigation of upstream promotional URLs in `packages/app/src/tips/model.ts`.

Across this batch, **27 tracked files** were modified (`+310 insertions / -321 deletions`):

- **`META-01` (23 files):** Updated all 21 localized root `README.*.md` files and replaced `.github/assets/logo-ornate-dark.svg` and `.github/assets/logo-ornate-light.svg` with the repository's existing valid JoCode SVGs (`.github/assets/jocode-logo-dark.svg` and `.github/assets/jocode-logo-light.svg`), while preserving each localized README's language, structure, grammar, and deferred upstream endpoints.
- **`META-02` (2 files):** Updated `CONTRIBUTING.md` and `SECURITY.md` to reflect JoCode's identity and `Claven07/JoCode` repository links while preserving `models.dev`, `OPENCODE_SERVER_PASSWORD`, security guidance, and (temporarily, per policy) `security@anoma.ly` as an unresolved fallback.
- **`META-03` (1 file):** Removed the accidental upstream `https://discord.gg/opencode` contact link from `.github/ISSUE_TEMPLATE/config.yml` without inventing a JoCode community URL.
- **`META-06` (1 file):** Updated stale `opencode service status`, `opencode service get password`, and background server references in root `AGENTS.md` to match the live `jocode` CLI commands verified in `package.json` and `packages/cli/src/commands/commands.ts`.
- **Promotional URL Investigation (0 files edited):** Audited `packages/app/src/tips/model.ts` (`anoma.ly/hex` and Chrome Web Store `mfnicocicmmlkpjnaffgihfjhdgjkdjg`) and documented ownership and recommendations without modifying `packages/app/src/tips/model.ts`.

All 51 existing uncommitted Phase 2A files (`+150 insertions / -117 deletions`) and all three existing Phase 1 / Phase 2A Markdown reports were preserved untouched. No files were staged, committed, pushed, merged, rebased, reset, or cleaned.

---

## 2. Preflight Git State

Recorded immediately before starting P0 Governance edits:

| Check | Observed Value |
| --- | --- |
| Repository root | `d:\Programming Languages\Project\JoCode\JoCode` |
| Remote `origin` | `https://github.com/Claven07/JoCode.git` |
| Current branch | `chore/remove-opencode-footprints` |
| `HEAD` commit | `656fd4c8a31c00b91a3121aa2cbdc7ff7eb08c2e` |
| Commits ahead of `origin/main` | `32` |
| Staged changes (`git diff --cached --stat`) | Empty (`0` files) |
| Existing Phase 2A tracked diff (`git diff --stat`) | `51 files changed, 150 insertions(+), 117 deletions(-)` |
| Existing untracked files | `JOCODE_PHASE1_DISCOVERY_REPORT.md`, `JOCODE_PHASE1_FOOTPRINT_INVENTORY.md`, `JOCODE_PHASE2A_IMPLEMENTATION_REPORT.md` |

Phase 1 and Phase 2A reports were reviewed prior to editing and remained untouched throughout this task.

---

## 3. Exact Files Modified

### Summary by Item (`27` files total)

| Item | Count | Files Modified |
| --- | --- | --- |
| `META-01` (SVGs) | 2 | `.github/assets/logo-ornate-dark.svg`, `.github/assets/logo-ornate-light.svg` |
| `META-01` (Localized READMEs) | 21 | `README.ar.md`, `README.bn.md`, `README.br.md`, `README.bs.md`, `README.da.md`, `README.de.md`, `README.es.md`, `README.fr.md`, `README.gr.md`, `README.it.md`, `README.ja.md`, `README.ko.md`, `README.no.md`, `README.pl.md`, `README.ru.md`, `README.th.md`, `README.tr.md`, `README.uk.md`, `README.vi.md`, `README.zh.md`, `README.zht.md` |
| `META-02` | 2 | `CONTRIBUTING.md`, `SECURITY.md` |
| `META-03` | 1 | `.github/ISSUE_TEMPLATE/config.yml` |
| `META-06` | 1 | `AGENTS.md` |
| **Total P0 Governance** | **27** | `+310 insertions / -321 deletions` (`git diff --stat` scope of P0 files) |

---

## 4. `META-01` Implementation Details — Localized READMEs and Logo Assets

### `.github/assets/logo-ornate-dark.svg` & `.github/assets/logo-ornate-light.svg`

- **Original footprint:** Both `234x42` SVGs rendered the upstream `OPENCODE` wordmark. A repository-wide `git grep -n "logo-ornate"` search confirmed only the 21 localized `README.*.md` files referenced `.github/assets/logo-ornate-{dark,light}.svg` (`services/site/src/component/header.tsx` imports `../asset/logo-ornate-{light,dark}.svg` from `services/site/src/asset/`, which is outside P0 scope).
- **Change applied:** Replaced `.github/assets/logo-ornate-dark.svg` and `.github/assets/logo-ornate-light.svg` verbatim from the existing valid JoCode source-of-truth assets `.github/assets/jocode-logo-dark.svg` and `.github/assets/jocode-logo-light.svg` (`174x42`, 804 bytes each). Both asset pairs stay valid and render the JoCode logo cleanly if referenced directly.

### All 21 Localized Root `README.*.md` Files

- **Changes applied consistently while preserving each file's existing language, grammar, layout, and badges:**
  - **Line 2 header link:** `<a href="https://opencode.ai">` -> `<a href="https://github.com/Claven07/JoCode">` (matching canonical [README.md](file:///d:/Programming%20Languages/Project/JoCode/JoCode/README.md#L1-L9)).
  - **Lines 4–6 `<picture>` logo & localized `alt` text:** Updated `srcset` and `src` paths from `.github/assets/logo-ornate-{dark,light}.svg` to `.github/assets/jocode-logo-{dark,light}.svg`, and updated `alt` text (`شعار JoCode` in `ar`, `Logo do JoCode` in `br`, `Logo JoCode` in `fr`/`it`, `JoCode logo` in the other 17 files).
  - **Line 10 tagline (`README.bs.md` only):** `OpenCode je open source AI agent za programiranje.` -> `JoCode je open source AI agent za programiranje.` (No other localized README named `OpenCode` in the tagline.)
  - **Line 14 GitHub Actions release badge:** Updated `https://github.com/anomalyco/opencode/actions/workflows/release.yml` and its shields badge URL (`img.shields.io/github/actions/workflow/status/anomalyco/opencode/release.yml?style=flat-square&branch=dev`) to `Claven07/JoCode` (`.github/workflows/release.yml` exists in `Claven07/JoCode`; preserved each file's localized `alt` attribute).
  - **Line 42 Terminal UI screenshot link:** Updated `[![OpenCode Terminal UI](services/site/public/v1/docs/assets/lander/screenshot.png)](https://opencode.ai)` -> `[![JoCode Terminal UI](services/site/public/v1/docs/assets/lander/screenshot.png)](https://github.com/Claven07/JoCode)` while keeping the verified local image path `services/site/public/v1/docs/assets/lander/screenshot.png`.
  - **Product branding inside existing prose sentences (preserving deferred URLs and compatibility paths):** Replaced product-name `OpenCode` -> `JoCode` in desktop availability prose (Line 67), installer path prose (Line 83, retaining `` `$HOME/.opencode/bin` ``), built-in agents intro (Line 87, plus Line 95 `@general` note in `README.zht.md`), configuration docs prose (Line 101 in `zh` / Line 102 in others, fixing French elision `d'OpenCode` -> `de JoCode`), and contributing intro (Line 105 in `zht` / Line 106 in others, linking to `./CONTRIBUTING.md`).
  - **"Building on JoCode" ecosystem notice (Lines 107–111):** Updated `OpenCode` -> `JoCode`, `"opencode"` / `“opencode”` -> `"jocode"` / `“jocode”`, `opencode-dashboard` -> `jocode-dashboard`, and `opencode-mobile` -> `jocode-mobile` so each localized README's affiliation disclaimer refers accurately to JoCode rather than claiming `"built by the OpenCode team and ... affiliated with us"`.
- **Retained as deferred (no JoCode endpoints exist yet; no URLs invented):**
  - Line 12 Discord badge (`https://opencode.ai/discord`, guild `1391832426048651334`).
  - Line 13 npm badge (`https://www.npmjs.com/package/@opencode/cli`).
  - Lines 50–59 installation commands (`https://opencode.ai/v2/install`, `@opencode/cli@latest`, `anomalyco/tap/opencode-v2`, `opencode`, `opencode-beta`, `github:anomalyco/opencode`).
  - Lines 67–78 desktop download URL (`https://opencode.ai/download`), installer filenames (`opencode-desktop-*`), and `brew install --cask opencode-desktop`.
  - Line 83 install directory `` `$HOME/.opencode/bin` ``.
  - Lines 97–102 docs URLs (`https://opencode.ai/docs`, `https://opencode.ai/docs/agents`).
  - Footer community line (`Discord` `https://discord.gg/opencode` / Feishu invite in `zh`/`zht` / `X.com` `https://x.com/opencode`).

---

## 5. `META-02` Implementation Details — `CONTRIBUTING.md` & `SECURITY.md`

### `CONTRIBUTING.md`

| Line(s) | Before | After | Notes |
| --- | --- | --- | --- |
| `1` | `# Contributing to OpenCode` | `# Contributing to JoCode` | Project title |
| `12` | Four `https://github.com/anomalyco/opencode/issues?...` label links | Updated all four to `https://github.com/Claven07/JoCode/issues?...` | Valid JoCode repo issue tracker |
| `21` | `New providers should rarely require OpenCode changes. Add the provider to [models.dev](https://github.com/anomalyco/models.dev) first.` | `New providers should rarely require JoCode changes. Add the provider to [models.dev](https://github.com/anomalyco/models.dev) first.` | Preserved external `anomalyco/models.dev` dependency |
| `25` | `OpenCode requires the Bun version...` | `JoCode requires the Bun version...` | Runtime requirement prose |
| `34` | `To test a development TUI against your installed OpenCode V2 background service and live sessions:` | `To test a development TUI against your installed JoCode V2 background service and live sessions:` | Matches `jocode service` workflow |
| `82` | `...why it belongs in OpenCode, and your proposed approach...` | `...why it belongs in JoCode, and your proposed approach...` | Feature PR guidance |
| `110` | `Bug reports and feature requests must use their issue templates. Blank issues are not allowed; ask support and how-to questions in the [Discord community](https://discord.gg/opencode).` | `Bug reports and feature requests must use their issue templates. Blank issues are not allowed.` | Removed upstream OpenCode Discord invite; did not invent a JoCode Discord URL |

### `SECURITY.md`

| Line(s) | Before | After | Notes |
| --- | --- | --- | --- |
| `13` | `OpenCode is an AI-powered coding assistant...` | `JoCode is an AI-powered coding assistant...` | Threat-model overview |
| `17` | `OpenCode does **not** sandbox the agent...` | `JoCode does **not** sandbox the agent...` | Agent sandbox disclaimer |
| `19` | `If you need true isolation, run OpenCode inside a Docker container or VM.` | `If you need true isolation, run JoCode inside a Docker container or VM.` | Isolation guidance |
| `23` | `...set OPENCODE_SERVER_PASSWORD to require HTTP Basic Auth...` | Unchanged | Preserved env var compatibility identifier |
| `41` | `...["Report a Vulnerability"](https://github.com/anomalyco/opencode/security/advisories/new) tab.` | `...["Report a Vulnerability"](https://github.com/Claven07/JoCode/security/advisories/new) tab.` | Points to JoCode repo's GitHub Security Advisory route |
| `47` | `...send an email to security@anoma.ly` | Unchanged | Retained intentionally per `META-02` rule because no verified JoCode security email exists |

**Unresolved Security Requirement:** `SECURITY.md` line 47 still falls back to `security@anoma.ly` because no verified JoCode security contact exists, and GitHub Private Vulnerability Reporting (`/security/advisories/new`) on `Claven07/JoCode` could not be verified online in this environment and must be confirmed enabled in repository settings by the owner.

---

## 6. `META-03` Implementation Details — `.github/ISSUE_TEMPLATE/config.yml`

- **Original footprint (lines 1–5):**
  ```yaml
  blank_issues_enabled: false
  contact_links:
    - name: 💬 Discord Community
      url: https://discord.gg/opencode
      about: For support, troubleshooting, how-to questions, and real-time discussion.
  ```
- **Change applied:** Removed the accidental upstream `contact_links` block pointing to `https://discord.gg/opencode` while preserving `blank_issues_enabled: false` and leaving `.github/ISSUE_TEMPLATE/bug-report.yml` and `.github/ISSUE_TEMPLATE/feature-request.yml` intact:
  ```yaml
  blank_issues_enabled: false
  # Community contact links omitted until an official JoCode community channel is configured.
  ```
- **Verification:** Confirmed valid YAML via `Bun.YAML.parse` (`blank_issues_enabled: false`), and confirmed GitHub's template chooser schema allows omitting `contact_links` cleanly without breaking `bug-report.yml` or `feature-request.yml`.

---

## 7. `META-06` Implementation Details — Root `AGENTS.md`

- **CLI verification before editing:**
  - `package.json` (`scripts.dev:live`, `scripts.dev:vite:live`, lines 12 & 14) already invokes `$(jocode service get password)` and `--server "$(jocode service status)"`.
  - `packages/cli/package.json` (`bin`, lines 7–11) defines `"jocode": "./bin/jocode.cjs"` alongside legacy `"opencode"` and `"opencode2"` aliases.
  - `packages/cli/src/commands/commands.ts` (lines 531–572) implements the `service` command with subcommands `start`, `restart`, `status`, `stop`, `get`, `set`, `unset`.
- **Changes applied (`AGENTS.md` lines 8 & 10):**
  - Line 8: ``currently elected `opencode` background server`` -> ``currently elected `jocode` background server``
  - Line 10: ``with `opencode service status`, injects its private local credential from `opencode service get password` `` -> ``with `jocode service status`, injects its private local credential from `jocode service get password` ``
- **Preserved untouched in `AGENTS.md`:** `OPENCODE_STORY=<story-id>` (L24), commit scope example `opencode` (L43), `.opencode/skills/pull-request` and `.opencode/skills` (L49, L202), `@opencode/plugin/effect/plugin` / `@opencode/core/project` / `@opencode/core/flag` (L98, L100, L192), `OPENCODE_FLAGS` (L193–194).

---

## 8. Promotional URL Investigation and Recommendation (`packages/app/src/tips/model.ts`)

`packages/app/src/tips/model.ts` (lines 59–87) defines two desktop onboarding tips (`browse` and `hex`), both modified earlier to pass `utm_source=jocode-desktop` while targeting upstream Anomaly Innovations URLs. **No edits were made to `packages/app/src/tips/model.ts`.**

### Ownership & Purpose Findings

1. **`browse` tip (`https://chromewebstore.google.com/detail/mfnicocicmmlkpjnaffgihfjhdgjkdjg?utm_source=jocode-desktop&utm_campaign=tip-browse`):**
   - **Copy (`packages/app/src/runtime/i18n/en.ts:749–751`):** `"Control your browser"` / `"Let JoCode work in your browser with your tabs, logins, and extensions."` / `"Install"`.
   - **Trigger (`packages/app/src/tips/model.ts:64–67`):** Shown when `!location()?.mcp.server.list()?.some((item) => item.name === "browse")`.
   - **Ownership verified in `services/site/src/component/site/extension-data.ts:34–66` and `services/site/test/browse.test.ts:6–12`:** Chrome Web Store ID `mfnicocicmmlkpjnaffgihfjhdgjkdjg` is **OpenCode Browse** (`https://github.com/anomalyco/browse`, installed with `https://opencode.ai/browse/install` / `@opencode/browse`). It is an **upstream Anomaly Innovations companion product**, not owned by JoCode and separate from JoCode's built-in `packages/plugin-browser` / `packages/gui-plugins/src/browser`. Even though `tips/model.ts` mentions JoCode in `utm_source` and localized `tips.browse.description`, clicking **Install** sends users to Anomaly's Chrome Web Store extension.

2. **`hex` tip (`https://anoma.ly/hex/?utm_source=jocode-desktop&utm_campaign=tip-hex`):**
   - **Copy (`packages/app/src/runtime/i18n/en.ts:752–755`):** `"Use your voice"` / `"Hex lets you hold a key and speak your prompts. It runs on your computer and works in any app."` / `"Install Hex"`.
   - **Trigger (`packages/app/src/tips/model.ts:79` + `packages/desktop/src/main/files/hex.ts:8–43`):** Shown when `!touch() && hexInstalled() === false`, where `detectHex` inspects local installation markers for Anomaly's standalone dictation app (`anomaly.hex.desktop`, `%APPDATA%/hex`, `/Applications/Hex.app`).
   - **Ownership verified in `services/site/src/lib/press-content.ts:51–54` and `services/site/src/lib/voice-answers.ts:24`:** **Hex** is an **upstream Anomaly Innovations standalone voice-dictation product** hosted on `https://anoma.ly/hex`. It is not a JoCode product, and JoCode also ships its own voice module under `packages/app/src/voice/`.

### Recommendation

Do **not** invent replacement Chrome Web Store or dictation landing URLs. In a subsequent owner-approved desktop/UI phase (`Phase 2C`), decide between:
1. **Removing both promotional tips** from `packages/app/src/tips/model.ts` (plus retiring the corresponding `detectHex` probe in `packages/desktop/src/main/files/hex.ts` if `tips.hex` is removed), or
2. **Retaining `Hex` strictly as a clearly third-party external tool recommendation** if desired, while removing `tips.browse` (unless JoCode intentionally relies on `anomalyco/browse` Chrome Web Store releases and clearly discloses upstream ownership).

---

## 9. Compatibility & Attribution Preservation Checks

Verified directly against modified files via `git grep` and diff inspection:

- **Preserved compatibility env vars & identifiers:**
  - `OPENCODE_SERVER_PASSWORD` in `SECURITY.md:23`
  - `OPENCODE_STORY`, `OPENCODE_FLAGS`, `.opencode/skills`, `.opencode/skills/pull-request`, `@opencode/plugin/effect/plugin`, `@opencode/core/project`, `@opencode/core/flag` in `AGENTS.md`
  - `@opencode/cli` workspace/npm identifier and `$HOME/.opencode/bin` legacy install path in localized `README.*.md` files
  - `opencode.json`, `opencode.jsonc`, `opencode://`, `skill://opencode/...`, `x-opencode-*`, `tools.opencode.*`, OpenCode Go / Console, and Basic Auth compatibility code remain untouched outside scope
- **Preserved upstream & dependency attribution:**
  - `CONTRIBUTING.md:21` retains `[models.dev](https://github.com/anomalyco/models.dev)`
  - Canonical `README.md:85` (`anomalyco/opencode`, `Copyright (c) 2025 opencode`) and `LICENSE` were untouched
- **Preserved Phase 2A baseline & reports:**
  - Diff excluding all 27 P0 files matches preflight verbatim: `51 files changed, 150 insertions(+), 117 deletions(-)`
  - Only untracked files in git prior to creating this report: `JOCODE_PHASE1_DISCOVERY_REPORT.md`, `JOCODE_PHASE1_FOOTPRINT_INVENTORY.md`, `JOCODE_PHASE2A_IMPLEMENTATION_REPORT.md`

---

## 10. Validation Commands & Actual Results

### Executed and Passed

1. **`git diff --check`** -> Exit code `0` (no whitespace or conflict-marker errors across all 78 modified files).
2. **`Bun.YAML.parse` validation on `.github/ISSUE_TEMPLATE/*.yml`** -> All 3 files parsed cleanly:
   - `.github/ISSUE_TEMPLATE/config.yml` (`keys=blank_issues_enabled`)
   - `.github/ISSUE_TEMPLATE/bug-report.yml` (`keys=name,description,body`)
   - `.github/ISSUE_TEMPLATE/feature-request.yml` (`keys=name,description,title,body`)
3. **SVG & SHA-256 verification on `.github/assets/logo-ornate-{dark,light}.svg`** -> Both have valid `<svg ... viewBox="...">...</svg>` structure and match `.github/assets/jocode-logo-{dark,light}.svg` byte-for-byte (`sha=4c4ee168ce74cdcf` dark, `sha=85837a70a5b2a91b` light).
4. **Relative Markdown link & image path validation across all 24 modified `.md` files (`21` `README.*.md` + `CONTRIBUTING.md` + `SECURITY.md` + `AGENTS.md`)** -> Checked `107` local/relative links and image attributes; **`0` broken local references**.
5. **Invented JoCode URL audit across all 27 P0 files** -> Only verified `Claven07/JoCode` URLs exist:
   - `https://github.com/Claven07/JoCode`
   - `https://github.com/Claven07/JoCode/actions/workflows/release.yml`
   - `https://img.shields.io/github/actions/workflow/status/Claven07/JoCode/release.yml?style=flat-square&branch=dev`
   - `https://github.com/Claven07/JoCode/issues?...` (4 label query URLs)
   - `https://github.com/Claven07/JoCode/security/advisories/new`
6. **Remaining `opencode`/`anomalyco`/`discord` scan on localized READMEs (`git grep` / Bun line audit)** -> Confirmed `0` remaining accidental product/repo branding references outside explicitly deferred lines (`12`, `13`, `50–59`, `67` download link, `71–78`, `83` `$HOME/.opencode/bin`, `97–102` docs links, `113–115` footer community links).
7. **`bun run lint`** -> Exited with code `0` (`oxlint`: `513` pre-existing warnings, `0` errors across `7593` files; `ast-grep` GUI plugin and dialog-size scans passed; `sdk-docs`: `282 declarations, 1034 members and 310 parameters documented in 21 files; 13 guide blocks match their source; 0 problem(s)`; `script/check-greys.ts` passed).
8. **`bun run lint:changed HEAD`** -> Exited with code `0` (`lint:changed: 0 problem(s) in 0 of 6 changed files since 656fd4c8a3`).

### Not Re-Run in This Batch (and Reason)

- **`bun run typecheck` and package unit test suites (`packages/core`, `packages/cli`, `packages/tui`, `packages/app`):** Not re-run because the P0 Governance batch modified only documentation, SVG assets, YAML issue config, and root `AGENTS.md`, leaving all 51 Phase 2A TypeScript/JavaScript/test files byte-identical to the already-verified Phase 2A baseline.
- **External HTTP reachability checks:** Not executed in this offline environment (`https://github.com/Claven07/JoCode/security/advisories/new` and shields badges should be confirmed live on GitHub by the owner).

---

## 11. Deferred Items & Reasons

1. **Localized `README.*.md` upstream endpoints:** Retained `opencode.ai/discord` badge, `@opencode/cli` npm badge, `opencode.ai/v2/install`, Homebrew/AUR/Mise/Nix formulas, `opencode.ai/download`, `opencode-desktop-*` artifacts, `$HOME/.opencode/bin`, `opencode.ai/docs*`, and community footer links (`discord.gg/opencode`, Feishu, `x.com/opencode`) because no published JoCode installer, website, registry package, desktop release, docs site, or community channels exist yet. (Also tracked under Phase 2C distribution/site cleanup.)
2. **`SECURITY.md:47` upstream fallback contact (`security@anoma.ly`) & GitHub Private Vulnerability Reporting verification:** Retained `security@anoma.ly` per explicit `META-02` rule because no verified JoCode security email exists; owner must supply a dedicated JoCode security contact and verify GitHub Security Advisories / Private Vulnerability Reporting is enabled on `Claven07/JoCode`.
3. **JoCode community channel link (`CONTRIBUTING.md:110`, `.github/ISSUE_TEMPLATE/config.yml`):** Removed upstream Discord references without inventing replacements; owner can add verified `contact_links` or discussion links later if/when configured.
4. **`services/site` assets (`logo-ornate-*` under `services/site/src/asset/`) and distribution site copy:** Outside P0 Governance scope; `services/site` marketing site assets belong to a future Phase 2C scope.
5. **Promotional tips in `packages/app/src/tips/model.ts` (`anoma.ly/hex`, Chrome Web Store `mfnicocicmmlkpjnaffgihfjhdgjkdjg`):** Audited only per instructions; resolution deferred to owner decision and future Phase 2C UI cleanup.

---

## 12. Remaining Risks

- **Broken / disabled Security Advisory link until enabled:** `SECURITY.md:41` now points to `https://github.com/Claven07/JoCode/security/advisories/new`; if Private Vulnerability Reporting is not enabled in `Claven07/JoCode` repository settings on GitHub, reporters will fall back to `security@anoma.ly` (L47) until a JoCode security email is added.
- **Deferred README install commands run upstream OpenCode binaries:** Users reading a localized `README.*.md` still see deferred `opencode.ai/v2/install`, Homebrew/AUR, and `opencode.ai/download` links alongside JoCode product headings until JoCode publishes native packages/installers or localized READMEs switch to source-build instructions like `README.md`.
- **Uncommitted working tree size:** Combining Phase 2A (`51` files) and P0 Governance (`27` files) leaves `78` modified tracked files and `4` untracked reports in the working tree awaiting owner review and staging/commit decisions.

---

## 13. Final Git Status & Diff Summary

- **Branch:** `chore/remove-opencode-footprints` (`HEAD` `656fd4c8a31c00b91a3121aa2cbdc7ff7eb08c2e`, `32` commits ahead of `origin/main`)
- **Staged files (`git diff --cached --stat`):** None (`0` staged)
- **Modified tracked files (`git diff --find-renames --stat`):** `78 files changed, 460 insertions(+), 438 deletions(-)` (`51` preserved Phase 2A files + `27` P0 Governance files)
- **Untracked files:**
  - `JOCODE_PHASE1_DISCOVERY_REPORT.md` (untouched)
  - `JOCODE_PHASE1_FOOTPRINT_INVENTORY.md` (untouched)
  - `JOCODE_PHASE2A_IMPLEMENTATION_REPORT.md` (untouched)
  - `JOCODE_P0_GOVERNANCE_IMPLEMENTATION_REPORT.md` (newly created in this batch)
- **Git governance compliance:** Confirmed no `git add`, `git commit`, `git push`, `git merge`, `git rebase`, `git reset`, `git clean`, branch switch, tag, package publish, or history alteration was performed.
