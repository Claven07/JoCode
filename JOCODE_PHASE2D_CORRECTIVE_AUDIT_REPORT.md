# JoCode — Phase 2D Corrective Pass Independent Audit Report

**Audit Date:** 2026-12-20  
**Repository:** `D:\Programming Languages\Project\JoCode\JoCode` (`Claven07/JoCode`)  
**Branch:** `chore/remove-opencode-footprints`  
**HEAD:** `656fd4c8a31c00b91a3121aa2cbdc7ff7eb08c2e` (`32` ahead / `0` behind `origin/main`)  
**Target File:** `packages/app/e2e/regression/whats-new.spec.ts`  
**Audit Mode:** Strictly read-only (zero edits to source, test, config, or existing report files; zero Git mutations)

---

## 1. Verdict

**APPROVE WITH NON-BLOCKING FINDINGS**

All 10 audit checks pass against the final working-tree state: only `packages/app/e2e/regression/whats-new.spec.ts` changed relative to the pre-correction Phase 2D baseline, the non-target diff SHA-256 matches exactly (`41606065ac7503a7e66aacbaaf528635061f26acab8cc29d041b1b3039581843`), the three focused Playwright tests demonstrably passed after the final file write, `typecheck:e2e` reports `0` diagnostics in `whats-new.spec.ts`, `lint:changed HEAD` and `git diff --check` exit `0`, the six out-of-scope tests remain untouched and unskipped, and zero Git mutations occurred.

Non-blocking findings concern helper naming/signature drift in the file-local `serveChangelog` helper (`_body` ignored while still named `serveChangelog`) and the six deferred tests that still expect enabled What's New behavior under `WHATS_NEW_FEED_ENABLED = false`.

---

## 2. Verification Matrix (Checks 1–10)

| # | Check | Result | Evidence |
|---|---|---|---|
| 1 | Only the authorized test file changed | **PASS** | `MODIFIED=378` (`377` pre-pass baseline + `packages/app/e2e/regression/whats-new.spec.ts`). `NON_TARGET_COUNT=377`. `git diff --stat -- packages/app/e2e/regression/whats-new.spec.ts` shows `1 file changed, 13 insertions(+), 14 deletions(-)`. Untracked list contains only the 11 pre-existing Phase 1–2D reports plus the 2 pre-existing Phase 2D test files (`packages/desktop/script/utils.test.ts`, `packages/gui-plugins/src/updater/whats-new.test.ts`) before this report. |
| 2 | The two authorized outdated expectations now reflect disabled upstream changelog | **PASS** | Diff replaces the old failed-changelog retry test (`L155-L174`) with `"upgrading does not request the upstream changelog or open What's New"` and switches `serveChangelog` (`L205-L217`) from `route.fulfill({ headers: cors, json: body })` to `route.abort()`. `WHATS_NEW_FEED_ENABLED = false` (`packages/gui-plugins/src/updater/whats-new-machine.ts:4`), `if (!WHATS_NEW_FEED_ENABLED) return` (`packages/gui-plugins/src/updater/renderer.tsx:135`), and `CHANGELOG_URL: string | undefined = undefined` (`packages/gui-plugins/src/updater/whats-new.tsx:9,61`). `packages/gui-plugins/src/updater/index.ts:27` confirms `seen: Store.global(Seen, {}, "highlights.v1")`, matching `expect(await stored(page, SEEN)).toEqual({ version: "1.9.1" })`. |
| 3 | No upstream changelog request is made | **PASS** | `packages/gui-plugins/src/updater/whats-new.tsx:9,61` and `renderer.tsx:135` prevent any fetch; `whats-new.spec.ts:158-172` intercepts `https://opencode.ai/changelog.json`, pushes any attempt to `requests`, aborts it, and asserts `expect(requests).toHaveLength(0)` both before and after reload. Focused Playwright test `[2/3]` passed (`task-1768.log`). |
| 4 | What's New dialog does not unexpectedly appear | **PASS** | `whats-new.spec.ts:165,168,171,173` waits `700ms` (past the 500ms presentation delay) before and after reload and asserts `await expect(page.getByRole("dialog")).toHaveCount(0)` in both states. Focused Playwright test `[2/3]` passed. |
| 5 | `serveChangelog` modification does not unintentionally affect other tests or introduce misleading behavior | **PASS (with non-blocking finding NB-1)** | `serveChangelog` is strictly local to `whats-new.spec.ts` (zero references in any other file under `packages/app/e2e/`). No runtime impact occurs today because `WHATS_NEW_FEED_ENABLED = false` prevents any request from hitting the route. See Section 3 for the naming/signature drift assessment. |
| 6 | Removing unused `cors` constant is safe | **PASS** | `Select-String` across `packages/app/e2e/regression/whats-new.spec.ts` for `\bcors\b` returned `0` matches. Both prior consumers (`L161/L163` and `L214` pre-edit) were replaced by `route.abort()`. Removing `const cors` resolved the sole new `typecheck:e2e` diagnostic (`TS6133`); `typecheck:e2e` now reports `WHATS_NEW_MATCHES=0`. |
| 7 | Three reported focused tests genuinely pass against the final file state | **PASS** | UTC timestamps prove the checks ran after the final edit: `whats-new.spec.ts` `LastWriteTimeUtc` = `2026-12-19T20:30:10.3425689Z`; `task-1750.log` (`typecheck:e2e`) = `2026-12-19T20:32:17.4126488Z` (`WHATS_NEW_MATCHES=0`, `TYPECHECK_EXIT=2` from pre-existing errors elsewhere); `task-1768.log` (focused Playwright) = `2026-12-19T20:34:09.9605205Z` (`3 passed (1.6m)`, `EXIT=0`). |
| 8 | Six remaining outdated tests are documented as deferred and were not modified or skipped | **PASS** | `git diff` touches only `cors` (original `L15`), `L155-L174`, and `L205-L217`. Regex check for `test\.(skip|only|fixme|fail)` returned `0` matches. See Section 4 for exact deferred test inventory. |
| 9 | Non-target diff hash still matches pre-correction baseline | **PASS** | Recomputed `git -c core.safecrlf=false diff -- . ':(exclude)packages/app/e2e/regression/whats-new.spec.ts'` SHA-256 = `41606065ac7503a7e66aacbaaf528635061f26acab8cc29d041b1b3039581843`, matching `JOCODE_PHASE2D_INDEPENDENT_AUDIT_REPORT.md:151` byte-for-byte. |
| 10 | No Git mutations occurred | **PASS** | `HEAD` remains `656fd4c8a31c00b91a3121aa2cbdc7ff7eb08c2e` (`32` ahead / `0` behind `origin/main`), `STAGED=0`, branch remains `chore/remove-opencode-footprints`, `git diff --check` exited `0`. |

---

## 3. Shared Helper Impact Assessment (`serveChangelog`)

References to `serveChangelog` across all of `packages/app/e2e/`:

- `packages/app/e2e/regression/whats-new.spec.ts:132` — `"What's New opened after the attachment mounts waits for the routes, then keeps focus over restored Settings"`
- `packages/app/e2e/regression/whats-new.spec.ts:197` — parameterized loop (`4` rows: `1` passing, `3` deferred failing)
- `packages/app/e2e/regression/whats-new.spec.ts:206` — helper definition
- `packages/app/e2e/regression/whats-new.spec.ts:232` — `startUpgraded` (called by `L66` and `L105`)

Zero callers exist outside `whats-new.spec.ts`.

### Assessment

- **Runtime safety today:** Safe. Because `WHATS_NEW_FEED_ENABLED` is `false` and `whatsNew` returns early before dispatching any fetch, no request ever hits the `page.route` handler in any test. The passing row (`L180`, `"a version seen before, stored as highlights.v1, shows nothing"`) and the two other passing tests (`L114`, `L155`) are unaffected.
- **NB-1 (Non-blocking maintainability/clarity finding):** Although the helper's JSDoc accurately states `"Blocks upstream changelog requests and records any unexpected attempt to fetch them."`, three residual cues still imply mock serving:
  1. The function name remains `serveChangelog` even though it now calls `route.abort()`.
  2. The `_body: typeof changelog | typeof cliOnly = changelog` parameter is preserved for signature compatibility, so `row.changelog = cliOnly` (`L192`) is silently ignored.
  3. `startUpgraded`'s JSDoc (`L227`) still states `"serves the changelog only once Home renders"`.
  - If the changelog feed were later re-enabled without renaming/updating `serveChangelog`, tests expecting mocked highlights would fail with aborted network requests instead of fulfilled JSON.
  - **Recommendation:** When the owner authorizes remediation of the six deferred tests, rename `serveChangelog` to `blockChangelog` (removing `_body`/`held` if no longer needed) and update `startUpgraded` and the loop comment accordingly — or update them for a verified JoCode-owned feed once one exists.

---

## 4. Exact Remaining Deferred Tests

None of the following six tests were modified or skipped; all six fail against the disabled feed (`WHATS_NEW_FEED_ENABLED = false`) as observed in the earlier full-file run (`steps/1724/output.txt`, `2 passed, 7 failed` before fixing `L167`):

| Current Line (Pre-edit) | Test Title | Observed Failure Reason |
|---|---|---|
| `L66` (`L68`) | `What's New shows the highlights since the version seen, pages to Get started, and is seen once shown` | Timed out waiting for `getByRole('dialog').getByRole('heading', { level: 1 })` to have text `"Split panes"`. |
| `L105` (`L107`) | `Don't show these in the future turns release notes off and closes What's New` | Timed out waiting for `getByRole('dialog').getByRole('heading', { level: 1 })` to have text `"Split panes"`. |
| `L128` (`L130`) | `What's New opened after the attachment mounts waits for the routes, then keeps focus over restored Settings` | `stored(page, SEEN)` remained `{ version: "1.9.1" }` instead of `{ version: "test" }`. |
| `L196` (`L198`), row `L178` | `What's New: the first run only remembers the version` | `stored(page, SEEN)` remained `null` instead of `{ version: "2.4.4" }`. |
| `L196` (`L198`), row `L185` | `What's New: release notes turned off before, in settings.v3, only remember the version` | `stored(page, SEEN)` remained `{ version: "1.9.1" }` instead of `{ version: "2.4.4" }`. |
| `L196` (`L198`), row `L190` | `What's New: a changelog without desktop highlights since the version seen only remembers the version` | `stored(page, SEEN)` remained `{ version: "1.9.1" }` instead of `{ version: "2.4.4" }` (row also expects `requests` length `1`). |

*(Note: `L178`, `L185`, and `L190` are the exact current line numbers matching the row definitions; the full-file run was executed prior to removing `const cors` and fixing `L167`, and those six tests were not edited afterward.)*

---

## 5. Additional Non-Blocking Observations

- **NB-2 (Minor coverage gap):** Test `[2/3]` (`L155-L174`) asserts `stored(page, SEEN)` equals `{ version: "1.9.1" }` before reload, and checks `requests` length `0` and `0` dialogs both before and after reload, but does not re-assert `SEEN` after reload. Low risk given the early return in `whatsNew`.
- **NB-3 (Pre-existing `typecheck:e2e` exit status):** `bun run typecheck:e2e` in `packages/app` exited `2` due to unrelated pre-existing diagnostics elsewhere in `packages/app`, with `WHATS_NEW_MATCHES=0` in `whats-new.spec.ts`.
- **NB-4 (Lint & whitespace):** `bun run lint:changed HEAD` reported `0 problem(s) in 0 of 283 changed files since 656fd4c8a3` (exit `0`), and `git diff --check` exited `0`. Note as in prior audits that `lint:changed` only covers its configured scope rather than every changed file.

---

## 6. Final Git State & Diff Fingerprints

| Field | Value |
|---|---|
| Repository root | `D:\Programming Languages\Project\JoCode\JoCode` |
| Branch | `chore/remove-opencode-footprints` |
| HEAD | `656fd4c8a31c00b91a3121aa2cbdc7ff7eb08c2e` |
| Ahead / Behind `origin/main` | `32` ahead / `0` behind |
| Modified tracked files | `378` (`377` non-target + `packages/app/e2e/regression/whats-new.spec.ts`) |
| Staged files | `0` |
| Untracked files (before this report) | `13` (`11` existing reports + `packages/desktop/script/utils.test.ts` + `packages/gui-plugins/src/updater/whats-new.test.ts`) |
| Untracked files (including this report) | `14` (adds `JOCODE_PHASE2D_CORRECTIVE_AUDIT_REPORT.md` only) |
| Non-target diff SHA-256 (`377` files) | `41606065ac7503a7e66aacbaaf528635061f26acab8cc29d041b1b3039581843` (exact match to pre-pass baseline) |
| Full working-tree diff SHA-256 (`378` files) | `157732581375c33fbb0a04bbba8063b233975481ae3f2b7a20933f4a4ce12336` |
| `git diff --check` | Exit `0` |

### Confirmation of Zero Mutations

Confirmed: during this audit, no tracked files, tests, configs, or existing reports were modified, no builds were executed, and no Git mutations (staging, commits, pushes, merges, rebases, resets, cleans, branch changes, tags, or releases) occurred. The only file created by this audit is `JOCODE_PHASE2D_CORRECTIVE_AUDIT_REPORT.md`.

Stopped and waiting for owner review.
