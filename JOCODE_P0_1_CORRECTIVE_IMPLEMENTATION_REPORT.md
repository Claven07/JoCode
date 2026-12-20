# JoCode — P0.1 Corrective Pass Implementation Report

## 1. Executive Summary

Completed the isolated **P0.1 Corrective Pass** on branch `chore/remove-opencode-footprints` (`HEAD` `656fd4c8a31c00b91a3121aa2cbdc7ff7eb08c2e`) to resolve the two blocking findings from the independent P0 Governance verification audit:

1. **`META-02` (`SECURITY.md`):** Added an explicit inline warning identifying `security@anoma.ly` as an unverified upstream OpenCode contact (not a verified JoCode security channel), warned researchers not to send confidential JoCode vulnerability details to that address unless independently confirmed, qualified the preserved GitHub Security Advisory link with `(if enabled on the repository)`, and removed the directive to email `security@anoma.ly` after 6 business days.
2. **`META-01` (21 localized `README.*.md` files):** Removed only Line 14's misleading release status badge targeting `Claven07/JoCode/release.yml?style=flat-square&branch=dev` (since `origin` has no `dev` branch and `.github/workflows/release.yml` triggers on `beta` and gates its `plan` job to `anomalyco/opencode`).

All **56** other modified tracked files (`51` Phase 2A files + `5` untouched P0 Governance files) and all **4** existing untracked reports remained byte-identical to pre-pass state (`NON_TARGETS_DIFF_SHA=f5c421b0ce9f4eb0`). Zero files were staged, committed, pushed, merged, rebased, reset, or cleaned.

---

## 2. Initial Git State (Preflight)

Verified before any P0.1 edits:

| Check | Observed Value |
| --- | --- |
| Repository root | `D:\Programming Languages\Project\JoCode\JoCode` |
| Branch | `chore/remove-opencode-footprints` |
| `HEAD` | `656fd4c8a31c00b91a3121aa2cbdc7ff7eb08c2e` |
| Commits ahead of `origin/main` | `32` |
| Staged files (`git diff --cached --stat`) | Empty (`0` files) |
| Tracked modified files | `78` (`460 insertions(+), 438 deletions(-)`) |
| Non-target modified files (`56`) | `56 files changed, 182 insertions(+), 160 deletions(-)` (`NON_TARGETS_DIFF_SHA=f5c421b0ce9f4eb0`) |
| Existing untracked reports | `JOCODE_PHASE1_DISCOVERY_REPORT.md`, `JOCODE_PHASE1_FOOTPRINT_INVENTORY.md`, `JOCODE_PHASE2A_IMPLEMENTATION_REPORT.md`, `JOCODE_P0_GOVERNANCE_IMPLEMENTATION_REPORT.md` |

Both `JOCODE_P0_GOVERNANCE_IMPLEMENTATION_REPORT.md` and `JOCODE_PHASE2A_IMPLEMENTATION_REPORT.md` were read in full prior to editing and left untouched.

---

## 3. Exact Files Changed (`22` tracked files)

| Scope | Count | Files |
| --- | --- | --- |
| `META-02` | 1 | `SECURITY.md` |
| `META-01` | 21 | `README.ar.md`, `README.bn.md`, `README.br.md`, `README.bs.md`, `README.da.md`, `README.de.md`, `README.es.md`, `README.fr.md`, `README.gr.md`, `README.it.md`, `README.ja.md`, `README.ko.md`, `README.no.md`, `README.pl.md`, `README.ru.md`, `README.th.md`, `README.tr.md`, `README.uk.md`, `README.vi.md`, `README.zh.md`, `README.zht.md` |
| **Total P0.1** | **22** | Pre-pass → post-pass delta: `-17 insertions / +1 deletion` across the combined `HEAD` diff (`+460/-438` → `+443/-439`) |

Confirmed untouched: `README.md`, `CONTRIBUTING.md`, `AGENTS.md`, `.github/ISSUE_TEMPLATE/config.yml`, `.github/assets/logo-ornate-{dark,light}.svg`, `.github/workflows/*`, all 51 Phase 2A files, and all 4 prior reports.

---

## 4. `SECURITY.md` Wording Before / After and Rationale

### Before (post-P0, pre-P0.1 — lines 41–47)

```markdown
To report a security issue, please use the GitHub Security Advisory ["Report a Vulnerability"](https://github.com/Claven07/JoCode/security/advisories/new) tab.

The team will send a response indicating the next steps in handling your report. After the initial reply to your report, the security team will keep you informed of the progress towards a fix and full announcement, and may ask for additional information or guidance.

## Escalation

If you do not receive an acknowledgement of your report within 6 business days, you may send an email to security@anoma.ly
```

### After (P0.1 — lines 41–50)

```markdown
To report a security issue, please use the GitHub Security Advisory ["Report a Vulnerability"](https://github.com/Claven07/JoCode/security/advisories/new) tab (if enabled on the repository).

The team will send a response indicating the next steps in handling your report. After the initial reply to your report, the security team will keep you informed of the progress towards a fix and full announcement, and may ask for additional information or guidance.

## Escalation

> [!WARNING]
> **Unverified upstream contact:** `security@anoma.ly` is inherited from the upstream OpenCode project and is **not** a verified JoCode security channel. Do not send confidential JoCode vulnerability details to that address unless its authorization is independently confirmed.

No dedicated JoCode security escalation email has been published yet. The inherited 6-business-day escalation policy has not been verified for JoCode.
```

### Rationale

- Does **not** invent a JoCode security email address.
- Does **not** claim GitHub Private Vulnerability Reporting is enabled on `Claven07/JoCode`; preserves the existing GitHub Security Advisory URL with explicit `(if enabled on the repository)` qualification.
- Explicitly labels `security@anoma.ly` inline as an unverified upstream OpenCode contact (not a verified JoCode security channel) and instructs researchers **not** to send confidential JoCode vulnerability details there unless independently confirmed.
- Removes the active escalation instruction directing researchers to email `security@anoma.ly`, while transparently recording that no dedicated JoCode security escalation email has been published and the inherited 6-business-day escalation policy is unverified.
- Preserves `OPENCODE_SERVER_PASSWORD` (line 23), threat-model sections, and repository Markdown alert style (`> [!WARNING]`, matching `> [!NOTE]` in `CONTRIBUTING.md:16–17`).

---

## 5. README Release Badge Removal Verification (All 21 Languages)

Removed only Line 14 (`release.yml` badge pointing to `Claven07/JoCode/actions/workflows/release.yml` and `img.shields.io/github/actions/workflow/status/Claven07/JoCode/release.yml?style=flat-square&branch=dev`) from all 21 localized READMEs. Pre-pass vs post-pass line-by-line comparison confirmed **exact single-line deletion at Line 14 with zero other modifications and identical LF line endings**:

| File | Removed Line | Alt Text Removed | Exact Only L14 Removed |
| --- | --- | --- | --- |
| `README.ar.md` | L14 | `Build status` | Verified |
| `README.bn.md` | L14 | `Build status` | Verified |
| `README.br.md` | L14 | `Build status` | Verified |
| `README.bs.md` | L14 | `Build status` | Verified |
| `README.da.md` | L14 | `Build status` | Verified |
| `README.de.md` | L14 | `Build status` | Verified |
| `README.es.md` | L14 | `Build status` | Verified |
| `README.fr.md` | L14 | `Build status` | Verified |
| `README.gr.md` | L14 | `Build status` | Verified |
| `README.it.md` | L14 | `Build status` | Verified |
| `README.ja.md` | L14 | `Build status` | Verified |
| `README.ko.md` | L14 | `Build status` | Verified |
| `README.no.md` | L14 | `Build status` | Verified |
| `README.pl.md` | L14 | `Build status` | Verified |
| `README.ru.md` | L14 | `Build status` | Verified |
| `README.th.md` | L14 | `สถานะการสร้าง` | Verified |
| `README.tr.md` | L14 | `Build status` | Verified |
| `README.uk.md` | L14 | `Build status` | Verified |
| `README.vi.md` | L14 | `Build status` | Verified |
| `README.zh.md` | L14 | `Build status` | Verified |
| `README.zht.md` | L14 | `Build status` | Verified |

Remaining badge rows (`opencode.ai/discord` badge and `@opencode/cli` npm badge), `<p>`/`<a>`/`<picture>` wrapper structure, localized prose, logos, screenshots, and deferred upstream installer/docs/package/community links were preserved unchanged. No workflow file was modified, and no replacement badge URL or branch was invented.

---

## 6. Validation Commands & Actual Results

Executed after edits (read-only checks):

| Validation | Result | Details |
| --- | --- | --- |
| `git diff --check` | **Passed** | Exit code `0` across all 78 modified files (Git LF→CRLF warnings only). |
| Release badge absence scan (21 READMEs) | **Passed** | `BADGE_REMAINING=0` for `release.yml`, `img.shields.io/github/actions`, and `branch=dev`. |
| HTML tag balance scan (21 READMEs) | **Passed** | `MALFORMED_TAGS=0` across `<p>`, `<a>`, and `<picture>`. |
| Pre-pass → post-pass line & EOL comparison (21 READMEs) | **Passed** | `READMES_EXACT_ONLY_L14_REMOVED=21/21` (identical lines after dropping pre-pass L14; LF preserved). |
| Pre-pass → post-pass URL delta (22 target files) | **Passed** | Exactly 2 URL counts changed: `https://github.com/Claven07/JoCode/actions/workflows/release.yml` (`21 -> 0`) and `https://img.shields.io/github/actions/workflow/status/Claven07/JoCode/release.yml?style=flat-square&branch=dev` (`21 -> 0`). Zero URLs added or altered. |
| Branding scan (`SECURITY.md` + 21 READMEs) | **Passed** | `SECURITY.md`: only L23 (`OPENCODE_SERVER_PASSWORD`) and L48 (`upstream OpenCode project` warning referring to `security@anoma.ly`). `README.*.md`: `README_UNEXPECTED_BRANDING_HITS=0` (only pre-existing deferred lines shifted up by 1 line after L14 removal). |
| Non-target preservation check (`56` files) | **Passed** | `NON_TARGETS_COUNT=56`, `NON_TARGETS_DIFF_SHA=f5c421b0ce9f4eb0` (`NON_TARGETS_UNCHANGED=true` — exact match to pre-pass hash). |
| Final Git state check | **Passed** | `MODIFIED_COUNT=78`, `STAGED_LEN=0`, `HEAD=656fd4c8a31c00b91a3121aa2cbdc7ff7eb08c2e`, `AHEAD=32`. |

Not run in this pass:
- `bun run lint` / `bun run typecheck` / package tests (no code, TypeScript, YAML, or SVG files were modified in P0.1).
- Online HTTP verification of `https://github.com/Claven07/JoCode/security/advisories/new` (not claimed operational).

---

## 7. Final Git Status & Diff Statistics

- **Branch:** `chore/remove-opencode-footprints`
- **`HEAD`:** `656fd4c8a31c00b91a3121aa2cbdc7ff7eb08c2e` (`32` commits ahead of `origin/main`)
- **Staged files (`git diff --cached --stat`):** `0` (empty)
- **Combined modified tracked files (`git diff --stat`):** `78 files changed, 443 insertions(+), 439 deletions(-)`
  - Non-target files (`51` Phase 2A + `5` other P0 files): `56 files changed, 182 insertions(+), 160 deletions(-)` (unchanged from pre-pass)
  - P0.1 target files (`SECURITY.md` + `21` localized `README.*.md` vs `HEAD`): `22 files changed, 261 insertions(+), 279 deletions(-)`
- **Untracked files (`5` total):**
  - `JOCODE_PHASE1_DISCOVERY_REPORT.md` (untouched)
  - `JOCODE_PHASE1_FOOTPRINT_INVENTORY.md` (untouched)
  - `JOCODE_PHASE2A_IMPLEMENTATION_REPORT.md` (untouched)
  - `JOCODE_P0_GOVERNANCE_IMPLEMENTATION_REPORT.md` (untouched)
  - `JOCODE_P0_1_CORRECTIVE_IMPLEMENTATION_REPORT.md` (created in this pass)
- **Git governance confirmation:** No staging, unstaging, commits, pushes, merges, rebases, resets, cleans, branch changes, tags, publishes, or history modifications occurred.

---

## 8. Unresolved Security & Repository-Governance Risks

1. **No verified JoCode security escalation email (`SECURITY.md:48–50`):** Researchers are now safely warned not to send confidential JoCode vulnerabilities to `security@anoma.ly`, but the repository owner still needs to publish a dedicated JoCode security contact before formal public release.
2. **GitHub Private Vulnerability Reporting unverified (`SECURITY.md:41`):** Confirm in `Claven07/JoCode` GitHub settings that Private Vulnerability Reporting / Security Advisories are enabled; this offline environment cannot verify that setting live.
3. **Branch & release workflow alignment (outside P0.1 scope):** `origin` has no `dev` branch (`origin/HEAD -> origin/main`), `.github/workflows/release.yml:19,53` still triggers on `beta` and gates `plan` to `anomalyco/opencode`, and `CONTRIBUTING.md:84` / `AGENTS.md:4` reference `dev`.
4. **Deferred endpoints & promotional tips (Phase 2C scope):** Localized READMEs still retain deferred `opencode.ai/*`, `@opencode/cli`, Discord/Feishu/X, and `$HOME/.opencode/bin` references; `packages/app/src/tips/model.ts` still links upstream Anomaly `Browse` and `Hex` destinations.
5. **Uncommitted working tree:** `78` modified tracked files and `5` untracked reports remain uncommitted awaiting independent audit and owner direction.
