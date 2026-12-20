# JoCode Phase 1 — OpenCode Footprint Inventory

**Repository:** `Claven07/JoCode`  
**Branch:** `chore/remove-opencode-footprints` (`0` uncommitted changes prior to Phase 1 report generation; `32` commits ahead of `origin/main`, merge-base `0d2c716e4c821bda7c3d4b8b80d6dfb38cb1f5fa`)  
**Scope:** Strictly read-only, repository-wide audit of tracked, untracked, and relevant ignored files.

---

## Classification Taxonomy

Every consolidated finding is assigned **exactly one** classification aligned with JoCode's documented compatibility policy in [opencode.md](file:///d:/Programming%20Languages/Project/JoCode/JoCode/packages/core/src/plugin/skill/opencode.md#L13-L25) and [README.md](file:///d:/Programming%20Languages/Project/JoCode/JoCode/README.md#L19):

| Classification | Definition | Phase 2 Policy |
| :--- | :--- | :--- |
| `ACCIDENTAL_BRANDING` | User-facing copy, UI labels, window/app titles, CLI messages, docs, installer instructions, or outward HTTP/OAuth metadata referring to JoCode itself as OpenCode (or pointing users to upstream OpenCode repos/contacts for JoCode support). | Rebrand in Phase 2 (staged cleanly where coupled to CI/packaging/external feeds). |
| `LEGITIMATE_COMPATIBILITY` | Runtime identifiers intentionally preserved for backward compatibility with upstream configs (`opencode.json`), XDG storage/DB paths, env vars (`OPENCODE_*`), CLI aliases, deep links (`opencode://`), upstream provider API contracts, or external hosted upstream services (`OpenCode Go`, `OpenCode Console`). | Preserve until a dedicated migration/deprecation plan is approved (flag UX ambiguity separately). |
| `REQUIRED_ATTRIBUTION` | Upstream MIT license notices, copyright statements, third-party font/crate notices, contributor credits, and explicit derivative disclosures. | Preserve verbatim; never remove upstream copyright or required third-party notices. |
| `NON_USER_FACING_INTERNAL` | Workspace package scopes (`@opencode/*`), internal Effect/RPC/OpenAPI/CSS identifiers, developer scripts, internal dev docs/tests, and dormant inherited upstream subprojects (`services/site`, `packages/cli-rs`, `packages/data`, `services/{files,legacy,update}`). | Do not mass-rewrite blindly; preserve internals or archive/quarantine dormant subprojects separately. |

---

## Inventory Summary Matrix

> Aggregate search baseline (excluding `bun.lock` [`375` lines], `CHANGELOG.md` [`1,108` lines], `flake.lock` [`0`], `sdks/vscode/bun.lock` [`1`], and binary assets): **93,867** matching lines across **7,781** tracked files (`12,399` pure `@opencode/*` import/workspace dependency lines + `81,468` non-import lines; of which `69,133` total lines live in dormant upstream subprojects and `24,734` lines [`14,314` non-import + `10,420` import/workspace] live in JoCode's active codebase, i18n, metadata, and docs).

| Subsystem | `ACCIDENTAL_BRANDING` | `LEGITIMATE_COMPATIBILITY` | `REQUIRED_ATTRIBUTION` | `NON_USER_FACING_INTERNAL` | Total |
| :--- | ---: | ---: | ---: | ---: | ---: |
| Subsystem A — User-Facing CLI (`install`, `packages/cli`, `packages/script`) | 6 | 6 | 1 | 1 | **14** |
| Subsystem B — Terminal User Interface (`packages/tui`) | 4 | 3 | 0 | 3 | **10** |
| Subsystem C — Internationalization (`packages/app/src/runtime/i18n`, `packages/ui/src/i18n`, `packages/gui-plugins/src/*/i18n`, `packages/locale`) | 11 | 3 | 1 | 0 | **15** |
| Subsystem D — Desktop App, Web UI, Built-in GUI Plugins & Lab | 13 | 4 | 1 | 1 | **19** |
| Subsystem E & F — Core Runtime, Server, OAuth, Prompts & Configuration | 7 | 3 | 0 | 1 | **11** |
| Subsystem G — Repository Metadata, Documentation, Templates, Scripts & CI/CD | 7 | 1 | 1 | 2 | **11** |
| Subsystem H — Inherited Upstream Subprojects | 0 | 0 | 0 | 4 | **4** |
| Subsystem I — Visual Assets, Filenames, Tests & Ignored/Untracked Artifacts | 3 | 0 | 0 | 1 | **4** |
| **Total Consolidated Findings** | **51** | **20** | **4** | **13** | **88** |

> All **88** consolidated inventory findings map cleanly 1:1 to one of the four classifications above (0 unclassified or overlapping rows). Where multi-hundred-file patterns repeat (e.g., 63 locale files per `gui-plugins` key or 21 localized `README.*.md` files), occurrences are consolidated per pattern with explicit file counts and verified line citations.

---

## Subsystem A — User-Facing CLI (`install`, `packages/cli`, `packages/script`)

### `CLI-01` — Pair timeout & proxy help print `opencode` commands
- **File Path:** [pair.ts](file:///d:/Programming%20Languages/Project/JoCode/JoCode/packages/cli/src/commands/handlers/pair.ts#L145-L147)
- **Line Number(s):** `145`, `147`
- **Exact Occurrence:**
  - L145: `"Timed out waiting for the remote tunnel; run \`opencode pair --remote\` again to retry."`
  - L147: `"Behind an HTTP proxy, give the background service its address with \`opencode service set env HTTPS_PROXY <url>\` (and \`NO_PROXY\` for hosts to reach directly)."`
- **Context & Purpose:** Terminal error guidance emitted directly to users during `jocode pair --remote`.
- **Classification:** `ACCIDENTAL_BRANDING`
- **Recommended Action:** Replace `opencode` command examples with `jocode` (or resolved `OPENCODE_CLI_NAME ?? "jocode"`).
- **Risk of Changing It:** **Low**

### `CLI-02` — ACP `terminal-auth` invokes `opencode` binary
- **File Path:** [service.ts](file:///d:/Programming%20Languages/Project/JoCode/JoCode/packages/cli/src/acp/service.ts#L140)
- **Line Number(s):** `140` (contrast `154`: `agentInfo: { name: "JoCode", version: OPENCODE_VERSION }`)
- **Exact Occurrence:** `"terminal-auth": { command: "opencode", args: ["auth", "login"], label: "JoCode Login" }`
- **Context & Purpose:** Agent Client Protocol (ACP) auth definition launched by IDE clients. The label already says `"JoCode Login"`, while the command executes `"opencode"`.
- **Classification:** `ACCIDENTAL_BRANDING`
- **Recommended Action:** Change `command` to `"jocode"` once `jocode` packaging guarantees `jocode` on `PATH` (or check availability before cutover).
- **Risk of Changing It:** **Medium** (breaks IDE ACP login if only `opencode` is installed in the user's `PATH`).

### `CLI-03` — ACP auth method identifier `AuthMethodID`
- **File Path:** [service.ts](file:///d:/Programming%20Languages/Project/JoCode/JoCode/packages/cli/src/acp/service.ts#L50)
- **Line Number(s):** `50`
- **Exact Occurrence:** `const AuthMethodID = "opencode-login"`
- **Context & Purpose:** Protocol identifier serialized over ACP JSON-RPC between IDE integrations and JoCode.
- **Classification:** `LEGITIMATE_COMPATIBILITY`
- **Recommended Action:** Preserve unless all ACP clients migrate cleanly.
- **Risk of Changing It:** **Medium-High** (IDE ACP integrations matching `"opencode-login"` could fail auth).

### `CLI-04` — Non-Windows development CLI name defaults to `"opencode"`
- **File Path:** [version.ts](file:///d:/Programming%20Languages/Project/JoCode/JoCode/packages/cli/src/version.ts#L12-L13)
- **Line Number(s):** `12-13`
- **Exact Occurrence:** Non-Windows dev fallback returns `"opencode"` instead of `"jocode"` (`process.platform === "win32" ? "jocode" : "opencode"` when `OPENCODE_CLI_NAME` is unset).
- **Context & Purpose:** Used for CLI banner/help/version output during local source runs on macOS/Linux (`commands.ts:82` already defaults to `"jocode"` on all platforms).
- **Classification:** `ACCIDENTAL_BRANDING`
- **Recommended Action:** Align POSIX dev fallback in `version.ts` with `"jocode"`.
- **Risk of Changing It:** **Low**

### `CLI-05` — Remote machine protocol error mentions `opencode-worker`
- **File Path:** [common.ts](file:///d:/Programming%20Languages/Project/JoCode/JoCode/packages/cli/src/commands/handlers/machine/common.ts#L107-L109)
- **Line Number(s):** `107`, `109`
- **Exact Occurrence:**
  - L107: `"worker sent a first message this server can't read; update opencode-worker on that machine"`
  - L109: `reason.worker < reason.server ? "update opencode-worker on that machine" : "update JoCode on this server"`
- **Context & Purpose:** Prints mismatch diagnostics when `jocode machine` connects to a remote worker still distributed under binary name `opencode-worker`.
- **Classification:** `LEGITIMATE_COMPATIBILITY`
- **Recommended Action:** Retain `"opencode-worker"` while the actual remote worker binary name remains `opencode-worker`; rename in lockstep if the worker binary is renamed later.
- **Risk of Changing It:** **Medium** (mismatching binary names misleads operators debugging protocol errors).

### `CLI-06` — `pair --remote` CLI option references upstream `OpenTunnel` relay brand
- **File Path:** [commands.ts](file:///d:/Programming%20Languages/Project/JoCode/JoCode/packages/cli/src/commands/commands.ts#L630)
- **Line Number(s):** `630`
- **Exact Occurrence:** `"Pair through the OpenTunnel remote address, enabling remote access if needed (exposes the server to the internet)"`
- **Context & Purpose:** CLI `--remote` flag help description referring to the upstream relay service.
- **Classification:** `LEGITIMATE_COMPATIBILITY`
- **Recommended Action:** Keep while pairing uses the OpenTunnel relay protocol/service, or reword if JoCode hosts a standalone relay.
- **Risk of Changing It:** **Low**

### `CLI-07` — `mcp auth` cites `opencode.json` alongside `jocode mcp add`
- **File Path:** [auth.ts](file:///d:/Programming%20Languages/Project/JoCode/JoCode/packages/cli/src/commands/handlers/mcp/auth.ts#L36)
- **Line Number(s):** `36`
- **Exact Occurrence:** `` `Remote MCP servers support OAuth by default. Add one with \`jocode mcp add\` or in opencode.json:\n${exampleConfig}` ``
- **Context & Purpose:** Tells users which configuration file JoCode actually reads for MCP configuration.
- **Classification:** `LEGITIMATE_COMPATIBILITY`
- **Recommended Action:** Retain `opencode.json` until JoCode introduces `jocode.json(c)` discovery.
- **Risk of Changing It:** **High** if changed before JoCode reads `jocode.json`.

### `CLI-08` — npm binary launcher shims (`jocode.cjs`, `opencode.cjs`, `opencode2.cjs`)
- **File Path:** [jocode.cjs](file:///d:/Programming%20Languages/Project/JoCode/JoCode/packages/cli/bin/jocode.cjs#L36-L42), [opencode.cjs](file:///d:/Programming%20Languages/Project/JoCode/JoCode/packages/cli/bin/opencode.cjs#L33-L42), [opencode2.cjs](file:///d:/Programming%20Languages/Project/JoCode/JoCode/packages/cli/bin/opencode2.cjs#L3)
- **Line Number(s):** `jocode.cjs:36,39-40,42`; `opencode.cjs:33,36-42`; `opencode2.cjs:3`
- **Exact Occurrence:** `@opencode/cli-${platform}-${arch}`, `OPENCODE_BIN_PATH`, fallback binary lookup `["jocode", "opencode"]` / `opencode.exe`, `.opencode` legacy cache dir, `opencode` / `opencode2` compatibility shims.
- **Context & Purpose:** Resolves prebuilt platform binaries in `node_modules` or falls back to source `bun src/index.ts`.
- **Classification:** `LEGITIMATE_COMPATIBILITY`
- **Recommended Action:** Preserve `opencode`/`opencode2` shims and `.opencode` fallback; align `jocode.cjs` with compiled JoCode artifact names (`jocode.exe` / `@jocode/*` only if package scope changes).
- **Risk of Changing It:** **High** (incorrect lookup breaks CLI startup).

### `CLI-09` — npm `postinstall.mjs` emits OpenCode error messages
- **File Path:** [postinstall.mjs](file:///d:/Programming%20Languages/Project/JoCode/JoCode/packages/cli/script/postinstall.mjs#L14-L185)
- **Line Number(s):** `14`, `15`, `30`, `137`, `184`
- **Exact Occurrence:**
  - L14: `throw new Error("OpenCode package does not declare a binary")`
  - L30: ``throw new Error(`OpenCode does not provide a binary for ${platform}-${arch}`)``
  - L184: `` `Failed to install OpenCode. Try manually installing ${names.map((name) => JSON.stringify(name)).join(" or ")}.` ``
  - L137: `opencode-install-` temp dir prefix
- **Context & Purpose:** User-visible terminal error messages when npm `postinstall` fails to place or verify the CLI binary.
- **Classification:** `ACCIDENTAL_BRANDING`
- **Recommended Action:** Update L14, L30, L184 strings to `"JoCode"`.
- **Risk of Changing It:** **Low**

### `CLI-10` — Build, Pack, Node bundle & Dockerfile emit OpenCode binaries, Swagger copy, and upstream repo URLs
- **File Path:** [build.ts](file:///d:/Programming%20Languages/Project/JoCode/JoCode/packages/cli/script/build.ts#L139-L295), [pack.ts](file:///d:/Programming%20Languages/Project/JoCode/JoCode/packages/cli/script/pack.ts#L21-L102), [build-node.ts](file:///d:/Programming%20Languages/Project/JoCode/JoCode/packages/cli/script/build-node.ts#L83-L233), [Dockerfile](file:///d:/Programming%20Languages/Project/JoCode/JoCode/packages/cli/Dockerfile#L8-L16)
- **Line Number(s):** `build.ts:30,139,292,295`; `pack.ts:21-24,30-33,80,84,94,102`; `build-node.ts:83,110-117,122,127,150,153,233`; `Dockerfile:8,11,15-16`
- **Exact Occurrence:**
  - `build.ts:139`: `"Scalar/Swagger UI assets are not bundled in OpenCode"`
  - `build.ts:292,295` / `pack.ts:84` / `build-node.ts:153`: `@opencode/${name}`, `repository: "git+https://github.com/anomalyco/opencode.git"`
  - `pack.ts:21-24`: exports `opencode` / `opencode2` (omits `jocode` bin)
  - `build-node.ts:83`: asserts `"You are an AI agent running in OpenCode"` in bundle
  - `build-node.ts:122`: produces `opencode2-node[.exe]`
  - `Dockerfile:8,11,15-16`: `ENTRYPOINT ["opencode"]`
- **Context & Purpose:** CLI cross-compilation, npm tarball generation, Node wrapper build, and container packaging (distinct from `windows-dist.ts`, which already packages `jocode`).
- **Classification:** `ACCIDENTAL_BRANDING`
- **Recommended Action:** Replace Swagger fallback copy and generated `repository.url` (`Claven07/JoCode.git`); add `jocode` as primary command in `pack.ts` / `Dockerfile` (keeping `opencode` alias if needed); update `build-node.ts:83` marker simultaneously with `CORE-03` system prompt rebrand.
- **Risk of Changing It:** **Medium-High** (`build-node.ts:83` tightly coupled to `system.txt`; packaging script names must stay synced with `electron-builder` and CI workflows).

### `CLI-11` — Root POSIX shell installer script (`install`) is fully OpenCode-branded
- **File Path:** [install](file:///d:/Programming%20Languages/Project/JoCode/JoCode/install#L1-L521)
- **Line Number(s):** `3-4`, `13`, `24-26`, `69`, `177`, `179`, `198-199`, `235`, `333`, `381-394`, `414-417`, `458`, `511`, `517`, `519` (`25` matches)
- **Exact Occurrence:** `APP=opencode`, `OpenCode Installer`, `https://opencode.ai/v2/install`, `$HOME/.opencode/bin`, `@opencode-ai/cli-$target`, `opencode2` wrapper, `"OpenCode includes free models, to start:"`, `opencode # Run command`, `https://opencode.ai/docs`
- **Context & Purpose:** Standalone curl-bash installer executed directly by end users. Still installs upstream OpenCode from `opencode.ai` / npm and prints OpenCode onboarding copy.
- **Classification:** `ACCIDENTAL_BRANDING`
- **Recommended Action:** Rebuild for JoCode releases (`jocode`, JoCode release endpoints, `$HOME/.jocode/bin` or documented compatibility path) ONLY once JoCode hosts release archives; add deprecation/upstream notice in the meantime.
- **Risk of Changing It:** **High** if target download URLs are changed before release tarballs are published.

### `CLI-12` — `OPENCODE_*` environment variables, build defines, and upstream updater safety guardrails
- **File Path:** [commands.ts](file:///d:/Programming%20Languages/Project/JoCode/JoCode/packages/cli/src/commands/commands.ts#L39), [default.ts](file:///d:/Programming%20Languages/Project/JoCode/JoCode/packages/cli/src/commands/handlers/default.ts#L104-L106), [uninstall.ts](file:///d:/Programming%20Languages/Project/JoCode/JoCode/packages/cli/src/commands/handlers/uninstall.ts#L33), [common.ts](file:///d:/Programming%20Languages/Project/JoCode/JoCode/packages/cli/src/commands/handlers/machine/common.ts#L115), [updater.ts](file:///d:/Programming%20Languages/Project/JoCode/JoCode/packages/cli/src/services/updater.ts#L134-L459), [windows-dist.ts](file:///d:/Programming%20Languages/Project/JoCode/JoCode/packages/cli/script/windows-dist.ts#L54-L126), [build.ts](file:///d:/Programming%20Languages/Project/JoCode/JoCode/packages/cli/script/build.ts#L268-L273)
- **Line Number(s):** `updater.ts:134,141,147,157,197,226,459`; `windows-dist.ts:54,108,112,116-126,671-672`; `build.ts:268-273`; `default.ts:104-106`
- **Exact Occurrence:** `OPENCODE_CLI_NAME`, `OPENCODE_FLAGS`, `OPENCODE_DISABLE_AUTOUPDATE`, `OPENCODE_CLIENT`, `OPENCODE_TUI_CHANNEL`, `opencode-pty.exe`, `%USERPROFILE%\.config\opencode`, plus explicit updater guardrails blocking `"Anomaly.OpenCode"`, `"anomalyco/opencode"`, `"@opencode/cli"`, and `"opencode.ai"`.
- **Context & Purpose:** Intentional backward-compatibility flags/paths and JoCode's deliberate safety blocks preventing self-update from overwriting JoCode with upstream OpenCode.
- **Classification:** `LEGITIMATE_COMPATIBILITY`
- **Recommended Action:** **Preserve.** Optionally add `JOCODE_*` env aliases ahead of `OPENCODE_*` (like `JOCODE_TARGET ?? OPENCODE_TARGET` in `build.ts:43`).
- **Risk of Changing It:** **High** (removing updater blocks risks cross-brand binary overwrite; removing env vars breaks configs/scripts).

### `CLI-13` — Windows distribution third-party MIT attribution notices
- **File Path:** [windows-dist.ts](file:///d:/Programming%20Languages/Project/JoCode/JoCode/packages/cli/script/windows-dist.ts#L165-L227)
- **Line Number(s):** `165`, `168`, `227`, `839`
- **Exact Occurrence:** `"JoCode builds on upstream OpenCode..."`, `"--- JoCode / OpenCode (MIT) ---"`, `"- @opencode/pty: MIT License."`
- **Context & Purpose:** Generates and validates bundled `THIRD-PARTY-NOTICES.txt` in standalone Windows distributions.
- **Classification:** `REQUIRED_ATTRIBUTION`
- **Recommended Action:** **Preserve verbatim.**
- **Risk of Changing It:** **High** (removes MIT attribution & breaks distribution notice validation at L839).

### `CLI-14` — Internal `@opencode/*` imports and CLI Effect DI tags
- **File Path:** Across `packages/cli/` (`290` pure `@opencode/*` import lines in `127` files + internal symbols like `@opencode/cli/Updater` in `updater.ts:87`)
- **Line Number(s):** Distributed across `packages/cli/*`
- **Exact Occurrence:** `@opencode/*` imports, `@opencode/cli/Updater`, `OPENCODE_ARTIFACT`
- **Context & Purpose:** Monorepo module resolution and internal service identifiers.
- **Classification:** `NON_USER_FACING_INTERNAL`
- **Recommended Action:** **Do not modify.**
- **Risk of Changing It:** **High** (unnecessary workspace breakage).

---

## Subsystem B — Terminal User Interface (`packages/tui`)

### `TUI-01` — Config dialog default theme is `"opencode"`
- **File Path:** [dialog-config.tsx](file:///d:/Programming%20Languages/Project/JoCode/JoCode/packages/tui/src/component/dialog-config.tsx#L33)
- **Line Number(s):** `33`
- **Exact Occurrence:** `default: "opencode",`
- **Context & Purpose:** Default selected theme option displayed in TUI configuration dialog despite JoCode theme additions (`theme/index.ts`, `dialog-theme-list.tsx`).
- **Classification:** `ACCIDENTAL_BRANDING`
- **Recommended Action:** Switch default to JoCode theme name while retaining `"opencode"` alias support for saved `cli.json` files.
- **Risk of Changing It:** **Medium** (must ensure `"opencode"` in user `cli.json` still resolves cleanly).

### `TUI-02` — Mini-mode TUI fallback theme name uses `"opencode"`
- **File Path:** [theme.ts](file:///d:/Programming%20Languages/Project/JoCode/JoCode/packages/tui/src/mini/theme.ts#L289)
- **Line Number(s):** `289` (and helper `getOpenCodeTheme()` on `301,326-327`)
- **Exact Occurrence:** `const name = config?.name ?? "opencode"`
- **Context & Purpose:** Selects default theme when headless/mini mode starts without explicit config.
- **Classification:** `ACCIDENTAL_BRANDING`
- **Recommended Action:** Default `name` to `"jocode"` once aliased in theme lookup; keep internal `getOpenCodeTheme()` name or alias harmlessly.
- **Risk of Changing It:** **Low-Medium**

### `TUI-03` — TUI tool display card renders `"OpenCode"` and `"Web Search via OpenCode"`
- **File Path:** [tool-display.ts](file:///d:/Programming%20Languages/Project/JoCode/JoCode/packages/tui/src/util/tool-display.ts#L42-L48)
- **Line Number(s):** `42`, `48`
- **Exact Occurrence:** Returns `"OpenCode"` and `"Web Search via OpenCode"` when `provider === "opencode"`.
- **Context & Purpose:** Visible title/subtitle rendered in TUI tool execution cards when web search runs.
- **Classification:** `ACCIDENTAL_BRANDING`
- **Recommended Action:** Update display label to `"JoCode"` / `"Web Search via JoCode"` (or clarify `"OpenCode Hosted Search"` only if tied to an upstream OpenCode API endpoint).
- **Risk of Changing It:** **Low**

### `TUI-04` — TUI crash report URL pre-fills `opencode-version` query parameter
- **File Path:** [error-component.tsx](file:///d:/Programming%20Languages/Project/JoCode/JoCode/packages/tui/src/component/error-component.tsx#L227)
- **Line Number(s):** `227`
- **Exact Occurrence:** `url.searchParams.set("opencode-version", version)`
- **Context & Purpose:** Populates `.github/ISSUE_TEMPLATE/bug-report.yml:22` when user clicks/opens crash report URL from TUI error boundary.
- **Classification:** `ACCIDENTAL_BRANDING`
- **Recommended Action:** Rename to `"jocode-version"` simultaneously with `bug-report.yml` (`META-03`) and verify target repo URL.
- **Risk of Changing It:** **Low** (requires synchronized change with `.github/ISSUE_TEMPLATE/bug-report.yml`).

### `TUI-05` — OSC 7501 program-status identifier `APP = "opencode"`
- **File Path:** [program-status.ts](file:///d:/Programming%20Languages/Project/JoCode/JoCode/packages/tui/src/context/program-status.ts#L10)
- **Line Number(s):** `10`
- **Exact Occurrence:** `const APP = "opencode"`
- **Context & Purpose:** Emitted inside terminal OSC 7501 program-status escape payloads so terminal hosts show working/blocked indicators.
- **Classification:** `NON_USER_FACING_INTERNAL`
- **Recommended Action:** Retain unless terminal host integrations add support for `"jocode"`.
- **Risk of Changing It:** **Medium** (could disable terminal-tab status badges if hosts key on `"opencode"`).

### `TUI-06` — DevTools debug dump filename uses `opencode-debug-<uuid>.json`
- **File Path:** [devtools-bar.tsx](file:///d:/Programming%20Languages/Project/JoCode/JoCode/packages/tui/src/component/devtools-bar.tsx#L180)
- **Line Number(s):** `180`
- **Exact Occurrence:** ``const file = path.join(tmpdir(), `opencode-debug-${crypto.randomUUID()}.json`)``
- **Context & Purpose:** Internal diagnostic dump file written to OS temp directory via DevTools bar.
- **Classification:** `NON_USER_FACING_INTERNAL`
- **Recommended Action:** Optional cosmetic rename (`jocode-debug-...json`).
- **Risk of Changing It:** **Low**

### `TUI-07` — IDE SSE bridge MCP handshake `clientInfo.name: "opencode"`
- **File Path:** [editor.ts](file:///d:/Programming%20Languages/Project/JoCode/JoCode/packages/tui/src/context/editor.ts#L228)
- **Line Number(s):** `228` (plus `117` `OPENCODE_EDITOR_SSE_PORT`)
- **Exact Occurrence:** `clientInfo: { name: "opencode", version: "0.0.0" }`
- **Context & Purpose:** MCP client identity sent to running IDE companion plugins.
- **Classification:** `LEGITIMATE_COMPATIBILITY`
- **Recommended Action:** Keep `"opencode"` unless companion IDE extensions (`sdks/vscode`, JetBrains plugins) are updated in parallel.
- **Risk of Changing It:** **Medium**

### `TUI-08` — TUI `opencode.json` error/model guidance & `opencode://session/` deep links
- **File Path:** [error.ts](file:///d:/Programming%20Languages/Project/JoCode/JoCode/packages/tui/src/util/error.ts#L30), [dialog-model.tsx](file:///d:/Programming%20Languages/Project/JoCode/JoCode/packages/tui/src/component/dialog-model.tsx#L254), [session-link.ts](file:///d:/Programming%20Languages/Project/JoCode/JoCode/packages/tui/src/ui/session-link.ts#L1)
- **Line Number(s):** `error.ts:30`; `dialog-model.tsx:254`; `session-link.ts` (multi-line)
- **Exact Occurrence:** `"Or check your config (opencode.json) provider/model names"`, `"...configure custom models in opencode.json."`, `opencode://session/<id>` links
- **Context & Purpose:** Guides users to the active config file (`opencode.json`) and formats OS-level session deep links.
- **Classification:** `LEGITIMATE_COMPATIBILITY`
- **Recommended Action:** Preserve until JoCode adds native `jocode.json` and `jocode://` scheme registration.
- **Risk of Changing It:** **High** if changed prematurely.

### `TUI-09` — External `OpenCode Go` / `OpenCode Console` / `OpenCode` provider upsells & usage meters
- **File Path:** [dialog-go-upsell.tsx](file:///d:/Programming%20Languages/Project/JoCode/JoCode/packages/tui/src/component/dialog-go-upsell.tsx#L23-L365), [usage.tsx](file:///d:/Programming%20Languages/Project/JoCode/JoCode/packages/tui/src/component/usage.tsx#L29-L285), [dialog-model.tsx](file:///d:/Programming%20Languages/Project/JoCode/JoCode/packages/tui/src/component/dialog-model.tsx#L78-L104)
- **Line Number(s):** `dialog-go-upsell.tsx:23,159,170,209,221,232,262,273,315,324,365`; `usage.tsx:29,43,52,125,209,269,285`; `dialog-model.tsx:78,102,104`
- **Exact Occurrence:** `GO_URL = "https://opencode.ai/go"`, `"OpenCode Go ($10/mo)"`, `"OpenCode Console"`, `integrationID: "opencode"`, `providerID === "opencode-go"`, `providerID === "opencode"`
- **Context & Purpose:** Supports connecting to upstream OpenCode's external hosted services (`OpenCode Go` & `OpenCode Console`, explicitly acknowledged in [README.md](file:///d:/Programming%20Languages/Project/JoCode/JoCode/README.md#L19)). Note UX ambiguity: fallback `"OpenCode"` provider headers and Go upsells can confuse users into thinking OpenCode is the name of the client app.
- **Classification:** `LEGITIMATE_COMPATIBILITY`
- **Recommended Action:** Preserve backend provider/integration IDs (`"opencode"`, `"opencode-go"`); clarify user-facing copy where `"OpenCode"` appears unqualified or gate upstream upsells behind an option if undesired for JoCode.
- **Risk of Changing It:** **High** for integration/provider IDs; **Low** for clarifying qualifiers.

### `TUI-10` — Internal `@opencode/*` imports and TUI tests
- **File Path:** Across `packages/tui/` (`308` pure `@opencode/*` import lines across `212` files + `packages/tui/test/*`)
- **Line Number(s):** Distributed across `packages/tui/*`
- **Exact Occurrence:** `@opencode/*` imports, `getOpenCodeTheme` helper symbol, test fixtures (while `logo.ts`, `theme/index.ts`, `dialog-theme-list.tsx` already contain JoCode updates).
- **Context & Purpose:** Internal monorepo wiring and unit tests.
- **Classification:** `NON_USER_FACING_INTERNAL`
- **Recommended Action:** Preserve internals; update assertions in `packages/tui/test/*` only alongside Phase 2 string edits.
- **Risk of Changing It:** **Low**

---

## Subsystem C — Internationalization (`packages/app/src/runtime/i18n`, `packages/ui/src/i18n`, `packages/gui-plugins/src/*/i18n`, `packages/locale`)

> **Sub-total in `03_i18n` (`verify_totals.txt` + `cross_check_extras.txt`):** `3,066` non-import lines across `509` files (`1,473` in `packages/gui-plugins/src/*/i18n`, `189` in `packages/ui/src/i18n`, `1,339` in `packages/app/src/runtime/i18n` locale files, plus `language.tsx` & `packages/locale`).

### `I18N-01` — ASCII `opencode` leaks in `server.connect.scan.*` across 6 app locales
- **File Path:** `packages/app/src/runtime/i18n/{lo,ms,pl,ru,th,ko}.ts` (e.g. [ko.ts](file:///d:/Programming%20Languages/Project/JoCode/JoCode/packages/app/src/runtime/i18n/ko.ts#L741-L742))
- **Line Number(s):** `ko.ts:741-742` + equivalent key lines in `lo`, `ms`, `pl`, `ru`, `th`
- **Exact Occurrence:**
  - `server.connect.scan.description` contains `opencode` instead of `jocode pair` in **5 locales** (`lo`, `ms`, `pl`, `ru`, `th`)
  - `server.connect.scan.invalid` contains `opencode` in **4 locales** (`ko`, `ms`, `pl`, `ru`; e.g., `ko.ts:742`: `"이것은 JoCode 페어링 코드가 아닙니다. opencode 페어링에서 표시된 코드를 스캔하세요."`)
- **Context & Purpose:** QR pairing dialog strings where English (`en.ts`) and most locales already say `jocode pair`.
- **Classification:** `ACCIDENTAL_BRANDING`
- **Recommended Action:** Update both keys in `lo`, `ms`, `pl`, `ru`, `th`, `ko` to reference `` `jocode pair` ``.
- **Risk of Changing It:** **Low**

### `I18N-02` — Non-Latin script transliterations of "OpenCode" in `server.connect.scan.*` across 6 South Asian locales
- **File Path:** `packages/app/src/runtime/i18n/{bn,dv,hi,ne,pa,ur}.ts` (e.g. [pa.ts](file:///d:/Programming%20Languages/Project/JoCode/JoCode/packages/app/src/runtime/i18n/pa.ts#L740-L742), [ur.ts](file:///d:/Programming%20Languages/Project/JoCode/JoCode/packages/app/src/runtime/i18n/ur.ts#L740-L742))
- **Line Number(s):** `pa.ts:740-742`, `ur.ts:740-742`, + matching `server.connect.scan.description` & `.invalid` lines in `bn`, `dv`, `hi`, `ne`
- **Exact Occurrence:** `ওপেনকোড` (`bn`), `އޮޕަންކޯޑް` (`dv`), `ओपनकोड` (`hi`, `ne`), `اوپن کوڈ` (`pa`, `ur`) appearing inside `server.connect.scan.description` & `.invalid` (even directly alongside `"JoCode"`!).
- **Context & Purpose:** Missed by ASCII find/replace sweeps; instructs non-Latin users to scan a code shown by `"OpenCode pair"` inside a `"JoCode"` dialog.
- **Classification:** `ACCIDENTAL_BRANDING`
- **Recommended Action:** Replace all 12 transliterations across `bn`, `dv`, `hi`, `ne`, `pa`, `ur` with `jocode pair`.
- **Risk of Changing It:** **Low**

### `I18N-03` — Stale `"OpenCode"` in `updater` toast title across 4 European locales
- **File Path:** `packages/gui-plugins/src/updater/i18n/{de,it,nl,no}.ts` (e.g. [de.ts](file:///d:/Programming%20Languages/Project/JoCode/JoCode/packages/gui-plugins/src/updater/i18n/de.ts#L9), [it.ts](file:///d:/Programming%20Languages/Project/JoCode/JoCode/packages/gui-plugins/src/updater/i18n/it.ts#L9))
- **Line Number(s):** `9` in `de.ts`, `it.ts`, `nl.ts`, `no.ts`
- **Exact Occurrence:** `"OpenCode ist auf dem neuesten Stand"` (`de`), `"OpenCode è aggiornato"` (`it`), `"OpenCode is bijgewerkt"` (`nl`), `"OpenCode er oppdatert"` (`no`), while `updater/i18n/en.ts` already uses `"You're up to date"`.
- **Context & Purpose:** Desktop updater "latest version" toast notification title.
- **Classification:** `ACCIDENTAL_BRANDING`
- **Recommended Action:** Align all 4 locales with `en.ts` (`"You're up to date"` equivalent) or brand explicitly as `JoCode`.
- **Risk of Changing It:** **Low**

### `I18N-04` — Built-in `updater` GUI plugin strings across English & 62 locales
- **File Path:** [en.ts](file:///d:/Programming%20Languages/Project/JoCode/JoCode/packages/gui-plugins/src/updater/i18n/en.ts#L8-L25) (`63` files total, `195` matching lines)
- **Line Number(s):** `en.ts:8,13,16,21,25` + matching keys across `62` localized files
- **Exact Occurrence:** `"Download OpenCode"`, `"You're running the latest version of OpenCode."`, `"OpenCode Beta is moving to OpenCode Stable..."`, `"when you quit OpenCode"`, `"outside OpenCode"`
- **Context & Purpose:** Desktop Settings & Auto-Updater UI (`web.ready.message` in these exact files was already rebranded to `JoCode`, creating mixed branding).
- **Classification:** `ACCIDENTAL_BRANDING`
- **Recommended Action:** Rebrand all 5 keys in `en.ts` and all 62 localized files in `packages/gui-plugins/src/updater/i18n/`.
- **Risk of Changing It:** **Low**

### `I18N-05` — Built-in `browser` GUI plugin English dictionary refers to JoCode window/server as OpenCode
- **File Path:** [en.ts](file:///d:/Programming%20Languages/Project/JoCode/JoCode/packages/gui-plugins/src/browser/i18n/en.ts#L46-L59) (`1` matching file, `17` hits; non-en locales fall back to `en.ts`)
- **Line Number(s):** `46`, `59`, + 15 additional lines in `en.ts:81-456`
- **Exact Occurrence:** `"This browser is now open in another OpenCode window."`, `"This page comes from the computer that runs the OpenCode server..."`, plus 15 permission/settings/site info strings.
- **Context & Purpose:** Embedded desktop Chromium browser UI; affects all locales at runtime because the `62` other `browser/i18n` files fall back to `en.ts` for those 17 keys.
- **Classification:** `ACCIDENTAL_BRANDING`
- **Recommended Action:** Replace `"OpenCode"` with `"JoCode"` across all 17 keys in `browser/i18n/en.ts`.
- **Risk of Changing It:** **Low**

### `I18N-06` — Built-in `details` GUI plugin prompts inject `"OpenCode"` beneath `"JoCode"` labels across 63 locales
- **File Path:** [en.ts](file:///d:/Programming%20Languages/Project/JoCode/JoCode/packages/gui-plugins/src/details/i18n/en.ts#L31-L39) (`63` files, `189` hits — `3` per file)
- **Line Number(s):** `en.ts:33,36,39` + matching lines in `62` locales
- **Exact Occurrence:** Headings already say `"Add a server with JoCode"` / `"New skill with JoCode"`, then prompts say `"my global OpenCode config"` and `"a new OpenCode skill"`.
- **Context & Purpose:** Session details quick-action buttons sending prefilled user prompts to the agent.
- **Classification:** `ACCIDENTAL_BRANDING`
- **Recommended Action:** Change `"OpenCode config"` -> `"JoCode config"` and `"OpenCode skill"` -> `"JoCode skill"` across all 63 locale files.
- **Risk of Changing It:** **Low**

### `I18N-07` — Built-in `pairing` GUI plugin strings say `"OpenCode server"` / `"OpenCode app"`
- **File Path:** [en.ts](file:///d:/Programming%20Languages/Project/JoCode/JoCode/packages/gui-plugins/src/pairing/i18n/en.ts#L4-L20) (`1` file, `4` hits)
- **Line Number(s):** `4`, `10`, `13`, `20`
- **Exact Occurrence:** `"this machine's OpenCode server"`, `"with the OpenCode app on another device"`, `"while OpenCode is running"`
- **Context & Purpose:** Desktop remote-pairing settings & keep-screen-awake UI.
- **Classification:** `ACCIDENTAL_BRANDING`
- **Recommended Action:** Rebrand all 4 keys in `pairing/i18n/en.ts` to `"JoCode"`.
- **Risk of Changing It:** **Low**

### `I18N-08` — Built-in `ssh` GUI plugin `error.service` says `"OpenCode server"` across all 63 locales
- **File Path:** [en.ts](file:///d:/Programming%20Languages/Project/JoCode/JoCode/packages/gui-plugins/src/ssh/i18n/en.ts#L28) (`63` files, `63` hits)
- **Line Number(s):** `en.ts:28` + matching key across `62` locales
- **Exact Occurrence:** `"SSH connected, but the OpenCode server did not become ready."`
- **Context & Purpose:** Remote SSH startup error displayed to users.
- **Classification:** `ACCIDENTAL_BRANDING`
- **Recommended Action:** Rebrand `"OpenCode server"` -> `"JoCode server"` across all 63 `ssh/i18n` files.
- **Risk of Changing It:** **Low**

### `I18N-09` — Built-in `terminal` GUI plugin outdated-server messages say `"OpenCode"` across all 63 locales
- **File Path:** [en.ts](file:///d:/Programming%20Languages/Project/JoCode/JoCode/packages/gui-plugins/src/terminal/i18n/en.ts#L15-L20) (`63` files, `189` hits — `3` per file)
- **Line Number(s):** `en.ts:15,17,20` + matching keys across `62` locales
- **Exact Occurrence:** `"Update OpenCode on this server"`, `"OpenCode's terminal service restarts"`, `"update OpenCode on it"`
- **Context & Purpose:** Integrated terminal pane error alerts.
- **Classification:** `ACCIDENTAL_BRANDING`
- **Recommended Action:** Replace `"OpenCode"` -> `"JoCode"` across all 63 `terminal/i18n` files.
- **Risk of Changing It:** **Low**

### `I18N-10` — Built-in `wsl` GUI plugin UI onboarding/status copy across all 63 locales
- **File Path:** [en.ts](file:///d:/Programming%20Languages/Project/JoCode/JoCode/packages/gui-plugins/src/wsl/i18n/en.ts#L10-L46) (`63` files, `10` UI keys per file — part of `753` total `wsl/i18n` hits)
- **Line Number(s):** `en.ts:10-12,17,24,26,28,40,45-46` + `62` locales
- **Exact Occurrence:** `"Updating OpenCode…"`, `"Update OpenCode"`, `"Install OpenCode"`, `"OpenCode not installed"`, `"...before OpenCode can add a WSL server"`, `"OpenCode could not verify WSL..."`, `"reopen OpenCode"`, `"OpenCode installation failed"`, `"OpenCode is not installed in {{distro}}"`, `"OpenCode update finished..."`
- **Context & Purpose:** Windows WSL server setup wizard and dialogs in JoCode Desktop.
- **Classification:** `ACCIDENTAL_BRANDING`
- **Recommended Action:** Replace these 10 UI strings across all 63 `wsl/i18n` files with `"JoCode"`.
- **Risk of Changing It:** **Low**

### `I18N-11` — Built-in `wsl` GUI plugin `opencode` executable check errors (`en.ts:43-44` × 63 locales)
- **File Path:** [en.ts](file:///d:/Programming%20Languages/Project/JoCode/JoCode/packages/gui-plugins/src/wsl/i18n/en.ts#L43-L44) (`63` files, ~`126` hits within the `753` `wsl/i18n` lines)
- **Line Number(s):** `43-44` in `en.ts` + `62` locales
- **Exact Occurrence:** `"error.opencodeMissing": "opencode is not installed in this distro"`, `"error.opencodeCannotRun": "opencode is installed but could not run"`
- **Context & Purpose:** Directly describes the `opencode` binary lookup & execution check performed inside WSL by `packages/gui-plugins/src/wsl/remote-cli.ts`.
- **Classification:** `LEGITIMATE_COMPATIBILITY`
- **Recommended Action:** Keep aligned with the actual binary executed by `wsl/remote-cli.ts`; update only when `APP-12` switches WSL installer to `jocode`.
- **Risk of Changing It:** **Medium** if errors claim `jocode` failed while `wsl/remote-cli.ts` actually executes `opencode`.

### `I18N-12` — `"Your OpenCode credentials will be stored on this server"` (`provider.connect.remote.description`)
- **File Path:** [en.ts](file:///d:/Programming%20Languages/Project/JoCode/JoCode/packages/app/src/runtime/i18n/en.ts#L341) + localized dictionaries (e.g. `am.ts`, `zh.ts`, `zht.ts`)
- **Line Number(s):** `en.ts:341`
- **Exact Occurrence:** `"Your OpenCode credentials will be stored on this server. Models will be available through this server."`
- **Context & Purpose:** Shown in remote-server credential sync modal; phrased ambiguously so it reads like JoCode account/client credentials rather than external OpenCode Console credentials.
- **Classification:** `ACCIDENTAL_BRANDING`
- **Recommended Action:** Clarify to `"Your OpenCode Console credentials..."` if strictly for Console integration (`remote.tsx`), or `"Your provider credentials..."` / `"Your JoCode credentials..."`.
- **Risk of Changing It:** **Low**

### `I18N-13` — External `OpenCode Go` / `OpenCode Console` / `OpenCode Free` i18n strings across App (`63` locales) and UI (`63` locales)
- **File Path:** [en.ts](file:///d:/Programming%20Languages/Project/JoCode/JoCode/packages/app/src/runtime/i18n/en.ts#L123-L323) + `62` locales; [ui/en.ts](file:///d:/Programming%20Languages/Project/JoCode/JoCode/packages/ui/src/i18n/en.ts#L103-L110) (`63` files, `189` hits)
- **Line Number(s):** `app/en.ts:123,132,224-226,254,273-323,1381,1799-1869` (+ orphaned `serviceKeyDescription` in non-en locales); `ui/en.ts:103,104,110`
- **Exact Occurrence:** `"Sign in to OpenCode"`, `"Free models provided by OpenCode"`, `"OpenCode"`, `"OpenCode Free"`, `"Connect OpenCode"`, `"Sign in with OpenCode"`, `"OpenCode Go"`, `"OpenCode Console"`
- **Context & Purpose:** External upstream hosted SaaS provider integration. Note **high UX ambiguity** where `"Connect OpenCode"` / `"Sign in with OpenCode"` / `"OpenCode"` pill text appears without `"Console"` or `"Cloud"` qualifier, plus schema drift (`serviceKeyDescription` removed from `en.ts` still lingering in non-en files; `console.start.*` & `go.meter.label` `en`-only).
- **Classification:** `LEGITIMATE_COMPATIBILITY`
- **Recommended Action:** Preserve `"OpenCode Go"` / `"OpenCode Console"` as external provider names (if retained), add clarifying qualifiers (`"OpenCode Cloud"` / `"OpenCode Console"`) where `"OpenCode"` stands alone, and prune orphaned `serviceKeyDescription` keys across locales.
- **Risk of Changing It:** **Medium** (changes affect provider onboarding copy; don't break Console integration tokens).

### `I18N-14` — Settings > About derivative disclosure & MIT copyright in `en.ts`
- **File Path:** [en.ts](file:///d:/Programming%20Languages/Project/JoCode/JoCode/packages/app/src/runtime/i18n/en.ts#L1305-L1309)
- **Line Number(s):** `1305`, `1309`
- **Exact Occurrence:**
  - L1305: `"JoCode is an independent derivative project and is not affiliated with OpenCode or Anomaly Innovations, Inc."`
  - L1309: `"Built as an independent derivative of OpenCode ({{repo}}), released under the MIT License (Copyright © 2025 opencode / Anomaly Innovations, Inc.)."`
- **Context & Purpose:** Required legal disclosure and upstream MIT copyright in Settings > About.
- **Classification:** `REQUIRED_ATTRIBUTION`
- **Recommended Action:** **Preserve verbatim.**
- **Risk of Changing It:** **High** (legal attribution compliance).

### `I18N-15` — Compatibility filenames, env vars, locale cookie & storage keys across App/Debug/Locale
- **File Path:** [en.ts](file:///d:/Programming%20Languages/Project/JoCode/JoCode/packages/app/src/runtime/i18n/en.ts#L332-L1401), [language.tsx](file:///d:/Programming%20Languages/Project/JoCode/JoCode/packages/app/src/runtime/i18n/language.tsx#L90-L220), [packages/locale/src/index.ts](file:///d:/Programming%20Languages/Project/JoCode/JoCode/packages/locale/src/index.ts#L24-L25), `packages/gui-plugins/src/debug/i18n/*.ts` (`63` files, `63` hits)
- **Line Number(s):** `app/en.ts:332,702,1288,1375,1400-1401`; `language.tsx:90,220`; `locale/src/index.ts:24-25`; `debug/i18n` (`memory.tipEnv`)
- **Exact Occurrence:** `opencode.json`, `$OPENCODE_WORKTREE_BASE`, `$OPENCODE_WORKTREE_PATH`, `OPENCODE_DESKTOP_MEMORY_LOG`, `oc_locale` cookie, `opencode.global.dat:language` (`localStorage`), `x-opencode-locale` header.
- **Context & Purpose:** Documents active compatibility filenames/env vars and preserves user language preferences and HTTP locale headers.
- **Classification:** `LEGITIMATE_COMPATIBILITY`
- **Recommended Action:** **Preserve** until config/env/storage migration is designed.
- **Risk of Changing It:** **High** (resets user language preferences or tells users wrong env var / config names).

---

## Subsystem D — Desktop App, Web UI, Built-in GUI Plugins & Lab

### `APP-01` — Electron Desktop identity, window titles & OS bundle IDs
- **File Path:** [identity.ts](file:///d:/Programming%20Languages/Project/JoCode/JoCode/packages/desktop/src/main/identity.ts#L6-L28), [appearance.ts](file:///d:/Programming%20Languages/Project/JoCode/JoCode/packages/desktop/src/main/windows/appearance.ts#L29), [early.ts](file:///d:/Programming%20Languages/Project/JoCode/JoCode/packages/desktop/src/main/windows/early.ts#L98), [index.html](file:///d:/Programming%20Languages/Project/JoCode/JoCode/packages/desktop/src/renderer/index.html#L7)
- **Line Number(s):** `identity.ts:6-9,13-16,23,27-28`; `appearance.ts:29`; `early.ts:98`; `renderer/index.html:7`
- **Exact Occurrence:** `"OpenCode Dev"`, `"OpenCode Beta"`, `"OpenCode"`, `ai.opencode.desktop*`, `<title data-sm>OpenCode</title>`, `title: "OpenCode"`
- **Context & Purpose:** Controls OS taskbar/dock title, window bar, About panel, and bundle IDs in Electron (diverging from `packages/app/index.html`, which already says `"JoCode"`).
- **Classification:** `ACCIDENTAL_BRANDING`
- **Recommended Action:** Rebrand window titles & `identity.ts` product names to `"JoCode"` / `"JoCode Beta"` / `"JoCode Dev"`, and plan coordinated `appId` transition with Desktop installers/updaters.
- **Risk of Changing It:** **Medium-High** (`appId` change alters OS install paths, registry keys, and notification AUMID on Windows).

### `APP-02` — Electron Builder packaging, update feeds, Linux metainfo/desktop entry, NSIS & macOS icon manifest
- **File Path:** [packages/desktop/package.json](file:///d:/Programming%20Languages/Project/JoCode/JoCode/packages/desktop/package.json#L7-L10), [electron-builder.config.ts](file:///d:/Programming%20Languages/Project/JoCode/JoCode/packages/desktop/electron-builder.config.ts#L14-L295), [copy-metainfo.ts](file:///d:/Programming%20Languages/Project/JoCode/JoCode/packages/desktop/script/copy-metainfo.ts#L7-L43), [opencode-desktop.desktop](file:///d:/Programming%20Languages/Project/JoCode/JoCode/packages/desktop/resources/linux/opencode-desktop.desktop#L2-L7), [installer.nsh](file:///d:/Programming%20Languages/Project/JoCode/JoCode/packages/desktop/resources/windows/installer.nsh#L2), [icon.json](file:///d:/Programming%20Languages/Project/JoCode/JoCode/packages/desktop/icons/prod/icon.icon/icon.json#L4-L7), [packages/desktop/README.md](file:///d:/Programming%20Languages/Project/JoCode/JoCode/packages/desktop/README.md#L1-L85)
- **Line Number(s):** `package.json:7,9-10`; `electron-builder.config.ts:14-18,45-47,69,112,141,147,200,220,245-295`; `copy-metainfo.ts:7,9,24,29,37-39,43`; `opencode-desktop.desktop:2-7`; `installer.nsh:2`; `icon.json:4,7`; `desktop/README.md:1-85`
- **Exact Occurrence:** `opencode-desktop-${os}-${arch}.${ext}`, `https://opencode.ai/update/api/*/desktop/opencode/`, `<name>Anomaly Innovations Inc.</name>`, `hello@opencode.ai`, `Name=OpenCode`, `opencode-cli[.exe]`, `@opencodedesktop`
- **Context & Purpose:** Controls installer artifacts, auto-update endpoints, Linux desktop menus/AppStream stores, and Electron CLI resource staging.
- **Classification:** `ACCIDENTAL_BRANDING`
- **Recommended Action:** Rebrand Desktop packaging/metainfo and remove `opencode.ai/update/api/...` updater URLs so Desktop cannot auto-update into upstream OpenCode; sync staged `opencode-cli[.exe]` lookup with `packages/cli` build scripts.
- **Risk of Changing It:** **High** (Electron packaging breaks immediately if `extraResources` filenames disagree with CLI build outputs).

### `APP-03` — Desktop `opencode://` URI protocol handler registration & legacy desktop alias
- **File Path:** [electron-builder.config.ts](file:///d:/Programming%20Languages/Project/JoCode/JoCode/packages/desktop/electron-builder.config.ts#L14-L18)
- **Line Number(s):** `14-18`, `201`, `264`, `283` (and deep-link parser handling `opencode://`)
- **Exact Occurrence:** `schemes: ["opencode"]`, `legacyDesktopEntry` (`opencode-desktop.desktop`)
- **Context & Purpose:** Registers OS URI deep links (`opencode://session/<id>`) and preserves Linux panel pin compatibility.
- **Classification:** `LEGITIMATE_COMPATIBILITY`
- **Recommended Action:** Add `jocode` scheme (`jocode://`) as primary while optionally retaining `opencode` for backward compatibility.
- **Risk of Changing It:** **Medium** (dropping `opencode://` breaks existing `opencode://session/...` links).

### `APP-04` — Desktop debug archive filename and remote `opencode.ai` notification icon URL
- **File Path:** [logging.ts](file:///d:/Programming%20Languages/Project/JoCode/JoCode/packages/desktop/src/main/native/logging.ts#L269), [notifications.ts](file:///d:/Programming%20Languages/Project/JoCode/JoCode/packages/desktop/src/renderer/platform/notifications.ts#L49)
- **Line Number(s):** `logging.ts:269`; `notifications.ts:49`
- **Exact Occurrence:**
  - `logging.ts:269`: ``path.join(app.getPath("downloads"), `opencode-debug-${stamp()}.zip`)``
  - `notifications.ts:49`: `icon: "https://opencode.ai/favicon-96x96-v3.png"`
- **Context & Purpose:** User Downloads folder zip archive (`logging.ts`) and desktop OS notification thumbnail fetched over HTTPS from `opencode.ai` (`notifications.ts`).
- **Classification:** `ACCIDENTAL_BRANDING`
- **Recommended Action:** Replace notification icon URL with local bundled JoCode icon asset; rename debug archive to `jocode-debug-*.zip`.
- **Risk of Changing It:** **Low**

### `APP-05` — Desktop legacy log discovery directories (`opencode/log`) & DI token
- **File Path:** [logging.ts](file:///d:/Programming%20Languages/Project/JoCode/JoCode/packages/desktop/src/main/native/logging.ts#L51-L353)
- **Line Number(s):** `51`, `65`, `353`
- **Exact Occurrence:** `path.join(xdgData, "opencode", "log")`, `path.join(app.getPath("userData"), "opencode", "log")`, `OPENCODE_TEST_ONBOARDING`
- **Context & Purpose:** Collects local CLI/Desktop diagnostic logs from actual `Global.Path` storage directories.
- **Classification:** `LEGITIMATE_COMPATIBILITY`
- **Recommended Action:** Keep reading existing `opencode/log` directories until storage migration (`CFG-01`).
- **Risk of Changing It:** **High** if changed before log directories move (debug log export misses all logs).

### `APP-06` — Web/Desktop Connect Screen hardcodes `<code dir="ltr">opencode pair</code>`
- **File Path:** [screen.tsx](file:///d:/Programming%20Languages/Project/JoCode/JoCode/packages/app/src/servers/connect/screen.tsx#L157)
- **Line Number(s):** `157`
- **Exact Occurrence:** `<code dir="ltr">opencode pair</code>`
- **Context & Purpose:** Directly shown to users under `"Connect a server"` -> Link flow, contradicting localized `server.connect.*` strings (`en.ts`) that already instruct users to run `jocode pair`.
- **Classification:** `ACCIDENTAL_BRANDING`
- **Recommended Action:** Update line 157 to `<code dir="ltr">jocode pair</code>`.
- **Risk of Changing It:** **Low**

### `APP-07` — Desktop Voice Assistant prompts identify agent as `"OpenCode's voice assistant"`
- **File Path:** [spec.ts](file:///d:/Programming%20Languages/Project/JoCode/JoCode/packages/app/src/voice/spec.ts#L5-L16)
- **Line Number(s):** `5`, `16`
- **Exact Occurrence:**
  - L5: ``You are OpenCode's voice assistant, GPT-Live.``
  - L16: ``You are the delegator behind OpenCode's Desktop voice assistant.``
- **Context & Purpose:** System instructions spoken aloud / followed by GPT-Live realtime voice sessions.
- **Classification:** `ACCIDENTAL_BRANDING`
- **Recommended Action:** Update `"OpenCode's"` -> `"JoCode's"` at lines 5 and 16 (keep file header comment on line 1 as historical attribution).
- **Risk of Changing It:** **Low**

### `APP-08` — Composer model pill prefix renders ``OpenCode / ${provider.name}``
- **File Path:** [model-label.ts](file:///d:/Programming%20Languages/Project/JoCode/JoCode/packages/app/src/composer/model-label.ts#L39)
- **Line Number(s):** `39`
- **Exact Occurrence:** ``return direct ? `OpenCode / ${provider.name}` : provider.name``
- **Context & Purpose:** Formats direct hosted models supplied via upstream `CONSOLE_INTEGRATION = "opencode"`.
- **Classification:** `LEGITIMATE_COMPATIBILITY`
- **Recommended Action:** Keep if presenting models routed via external OpenCode Console/Zen (optionally clarify `"OpenCode Cloud / ..."`), or update only if re-scoping provider display.
- **Risk of Changing It:** **Low**

### `APP-09` — App Tips promote Hex via `anoma.ly/hex/?utm_source=opencode-desktop`
- **File Path:** [model.ts](file:///d:/Programming%20Languages/Project/JoCode/JoCode/packages/app/src/tips/model.ts#L71-L84)
- **Line Number(s):** `71`, `84`
- **Exact Occurrence:**
  - L71: `"https://chromewebstore.google.com/detail/mfnicocicmmlkpjnaffgihfjhdgjkdjg?utm_source=opencode-desktop&utm_campaign=tip-browse"`
  - L84: `"https://anoma.ly/hex/?utm_source=opencode-desktop&utm_campaign=tip-hex"`
- **Context & Purpose:** Dismissible UI feature tips promoting upstream Chrome extension and Anomaly/Hex referral URL with OpenCode campaign tags.
- **Classification:** `ACCIDENTAL_BRANDING`
- **Recommended Action:** Update `utm_source` or retire upstream promotional tip entries (`hex` / upstream extension) for JoCode.
- **Risk of Changing It:** **Low**

### `APP-10` — Settings > About upstream repository links, contributor fetch & copyright notices
- **File Path:** [about.tsx](file:///d:/Programming%20Languages/Project/JoCode/JoCode/packages/app/src/settings/about/about.tsx#L102-L172), [contributors.ts](file:///d:/Programming%20Languages/Project/JoCode/JoCode/packages/app/src/settings/about/contributors.ts#L16), [notices.ts](file:///d:/Programming%20Languages/Project/JoCode/JoCode/packages/app/src/settings/about/notices/notices.ts#L24)
- **Line Number(s):** `about.tsx:102,172` (contrast L152 `https://github.com/Claven07/JoCode`); `contributors.ts:16`; `notices.ts:24`
- **Exact Occurrence:** Upstream `anomalyco/opencode` repository/contributors link, contributor counter API, `"Copyright (c) 2026, Anomaly."` (OpenMono OFL).
- **Context & Purpose:** Required upstream project, contributor, font (`OpenMono-OFL.txt`), and crate attribution in Settings > About.
- **Classification:** `REQUIRED_ATTRIBUTION`
- **Recommended Action:** **Preserve verbatim.**
- **Risk of Changing It:** **High** (license & contributor attribution violation; breaks OpenMono notice verification).

### `APP-11` — Browser GUI plugin capture errors refer to `"the OpenCode window"`
- **File Path:** [capture.ts](file:///d:/Programming%20Languages/Project/JoCode/JoCode/packages/gui-plugins/src/browser/capture.ts#L150-L157)
- **Line Number(s):** `150-151`, `157`
- **Exact Occurrence:** `"The OpenCode window is minimized or in the background..."`, `"OpenCode is hidden..."`, `"restore the OpenCode window"`
- **Context & Purpose:** Runtime diagnostics returned when taking browser tab screenshots while Electron window is hidden/minimized.
- **Classification:** `ACCIDENTAL_BRANDING`
- **Recommended Action:** Replace `"OpenCode"` with `"JoCode"`.
- **Risk of Changing It:** **Low**

### `APP-12` — Coupled HTTP 407 Proxy Authentication realm `"OpenCode Browser Proxy"`
- **File Path:** [network.ts](file:///d:/Programming%20Languages/Project/JoCode/JoCode/packages/gui-plugins/src/browser/network.ts#L350), [proxy.ts](file:///d:/Programming%20Languages/Project/JoCode/JoCode/packages/plugin-browser/src/proxy.ts#L214-L314)
- **Line Number(s):** `network.ts:350`; `proxy.ts:214,314`
- **Exact Occurrence:** `Basic realm="OpenCode Browser Proxy"`
- **Context & Purpose:** Internal proxy auth challenge verified symmetrically between server `plugin-browser` proxy and Desktop Chromium client.
- **Classification:** `ACCIDENTAL_BRANDING`
- **Recommended Action:** Rename both sides atomically (`"JoCode Browser Proxy"`) only when client and server ship together, otherwise mismatched versions break embedded browser networking.
- **Risk of Changing It:** **Medium-High** if modified on only one side.

### `APP-13` — Desktop "What's New" modal fetches `opencode.ai/changelog.json` & sends `opencode/.../desktop` User-Agent
- **File Path:** [whats-new.tsx](file:///d:/Programming%20Languages/Project/JoCode/JoCode/packages/gui-plugins/src/updater/whats-new.tsx#L8), [platform.ts](file:///d:/Programming%20Languages/Project/JoCode/JoCode/packages/gui-plugins/src/updater/platform.ts#L30)
- **Line Number(s):** `whats-new.tsx:8`; `platform.ts:30`
- **Exact Occurrence:** `const CHANGELOG_URL = "https://opencode.ai/changelog.json"`, ``userAgent = `opencode/${...}/${app.getVersion()}/desktop` ``
- **Context & Purpose:** Displays upstream OpenCode changelogs inside JoCode Desktop and identifies the desktop updater HTTP client.
- **Classification:** `ACCIDENTAL_BRANDING`
- **Recommended Action:** Point `CHANGELOG_URL` to JoCode release notes (or gracefully disable upstream changelog fetch until hosted); update `userAgent` when JoCode update API launches.
- **Risk of Changing It:** **Medium**

### `APP-14` — WSL & SSH remote server provisioning downloads and installs `anomalyco/opencode` / `@opencode/cli`
- **File Path:** [wsl/remote-cli.ts](file:///d:/Programming%20Languages/Project/JoCode/JoCode/packages/gui-plugins/src/wsl/remote-cli.ts#L16-L47), [ssh/remote-cli.ts](file:///d:/Programming%20Languages/Project/JoCode/JoCode/packages/gui-plugins/src/ssh/remote-cli.ts#L27-L133)
- **Line Number(s):** `wsl/remote-cli.ts:16,46-47`; `ssh/remote-cli.ts:27-28,32,72,79,91-92,97,102-104,129,133`
- **Exact Occurrence:** `curl -fsSL https://raw.githubusercontent.com/anomalyco/opencode/v2/install | bash ...`, `https://registry.npmjs.org/@opencode/cli-${target}/...`, `https://registry.npmjs.org/@opencode%2fcli/beta`, `$HOME/.opencode/bin/opencode`
- **Context & Purpose:** Remote host onboarding executed when adding a WSL distro or SSH host in Desktop. **Currently installs upstream OpenCode binaries onto user machines!**
- **Classification:** `ACCIDENTAL_BRANDING`
- **Recommended Action:** Overhaul together with CLI/GitHub release distribution (`CLI-10`, `CLI-11`) so WSL/SSH provisioning installs genuine JoCode builds.
- **Risk of Changing It:** **High** (changing download URLs without published JoCode tarballs breaks remote SSH/WSL setup).

### `APP-15` — Agent-facing Browser plugin skill & tool prompts say `"OpenCode desktop app"`
- **File Path:** [machine.ts](file:///d:/Programming%20Languages/Project/JoCode/JoCode/packages/plugin-browser/src/machine.ts#L654), [skill.ts](file:///d:/Programming%20Languages/Project/JoCode/JoCode/packages/plugin-browser/src/skill.ts#L19-L44), [tools.ts](file:///d:/Programming%20Languages/Project/JoCode/JoCode/packages/plugin-browser/src/tools.ts#L205)
- **Line Number(s):** `machine.ts:654`; `skill.ts:19,28,44`; `tools.ts:205`
- **Exact Occurrence:** `"open in the OpenCode desktop app"`, `"machine that runs OpenCode"`, `"restore the OpenCode window"`, `"browser of their OpenCode desktop app"`
- **Context & Purpose:** Returned directly to LLMs and surfaced in agent responses / tool-error explanations.
- **Classification:** `ACCIDENTAL_BRANDING`
- **Recommended Action:** Update all 5 strings to `"JoCode"`.
- **Risk of Changing It:** **Low**

### `APP-16` — Bundled Figma plugin README & manifest describe `"official Figma skills for OpenCode"`
- **File Path:** [packages/plugins/figma/package.json](file:///d:/Programming%20Languages/Project/JoCode/JoCode/packages/plugins/figma/package.json#L5-L10), [packages/plugins/figma/README.md](file:///d:/Programming%20Languages/Project/JoCode/JoCode/packages/plugins/figma/README.md#L3-L63)
- **Line Number(s):** `package.json:5,10`; `README.md:3,10,17,21,34,44,63`
- **Exact Occurrence:** `"Figma MCP integration and official Figma skills for OpenCode"`, `opencode plugin add 'git+https://github.com/anomalyco/opencode.git#path:packages/plugins/figma'`
- **Context & Purpose:** Bundled first-party workspace plugin package (`@opencode/plugin-figma`); README line 44 also notes third-party Figma notice attribution.
- **Classification:** `ACCIDENTAL_BRANDING`
- **Recommended Action:** Update `description`, `repository.url`, and `jocode plugin add` README instructions (`Claven07/JoCode`); retain Figma third-party attribution reference on L44.
- **Risk of Changing It:** **Low**

### `APP-17` — UI Component Lab title, mock app name & 43 `"OpenCode/..."` story prefixes
- **File Path:** [lab.tsx](file:///d:/Programming%20Languages/Project/JoCode/JoCode/packages/lab/src/lab.tsx#L53), [plugin.tsx](file:///d:/Programming%20Languages/Project/JoCode/JoCode/packages/lab/src/plugin.tsx#L112), `16` `packages/app/src/**/*.lab.tsx` files, `27` `packages/session-ui/src/**/*.lab.tsx` files
- **Line Number(s):** `lab.tsx:53`; `plugin.tsx:112`; L4–L399 across `43` `.lab.tsx` files
- **Exact Occurrence:** `document.title = "OpenCode Lab"`, `app: App = { name: "opencode", ... }`, `title: "OpenCode/..."`
- **Context & Purpose:** Internal interactive component workbench used in development and Playwright component tests.
- **Classification:** `ACCIDENTAL_BRANDING`
- **Recommended Action:** Change to `"JoCode Lab"` / `"JoCode/..."` and verify `packages/app/component-tests` route selectors simultaneously.
- **Risk of Changing It:** **Low**

### `APP-18` — Client theme `localStorage` keys & external OpenCode Console/provider symbols
- **File Path:** [oc-theme-preload.js](file:///d:/Programming%20Languages/Project/JoCode/JoCode/packages/app/public/oc-theme-preload.js#L2-L19), [connect/dialog.tsx](file:///d:/Programming%20Languages/Project/JoCode/JoCode/packages/app/src/providers/connect/dialog.tsx), [sprite.svg](file:///d:/Programming%20Languages/Project/JoCode/JoCode/packages/ui/src/components/provider-icons/sprite.svg#L374-L378)
- **Line Number(s):** `oc-theme-preload.js:2,3,5,17,19,22`; `connect/dialog.tsx` (`CONSOLE_INTEGRATION = "opencode"`); `sprite.svg:374,378`
- **Exact Occurrence:** `opencode-theme-id`, `opencode-color-scheme`, `opencode-theme-css-*`, `oc-2`, `CONSOLE_INTEGRATION = "opencode"`, `<symbol id="opencode">`
- **Context & Purpose:** Preserves user theme selections across upgrades and displays upstream OpenCode provider icon/flows.
- **Classification:** `LEGITIMATE_COMPATIBILITY`
- **Recommended Action:** Preserve (`packages/app/index.html` and `site.webmanifest` already use `"JoCode"`).
- **Risk of Changing It:** **High** (resets user dark/light/custom themes or removes provider icon).

### `APP-19` — Internal UI workspace imports, CSS tokens, HMR event & module filenames
- **File Path:** `packages/{app,desktop,gui-plugins,latex,merman,nav-menus,patchmark,plugin-browser,plugins,session-ui,theme,ui}` (`2,661` pure `@opencode/*` import lines across `1,073` files; [builtins.ts](file:///d:/Programming%20Languages/Project/JoCode/JoCode/packages/app/src/runtime/plugin/builtins.ts#L7) `"opencode:gui-plugins-updated"`; `opencode-logo.tsx`)
- **Line Number(s):** Monorepo UI packages (`builtins.ts:7`)
- **Exact Occurrence:** `@opencode/*` imports, `"opencode:gui-plugins-updated"`, CSS/internal component symbols.
- **Context & Purpose:** Internal SolidJS/Electron workspace plumbing.
- **Classification:** `NON_USER_FACING_INTERNAL`
- **Recommended Action:** **Do not modify.**
- **Risk of Changing It:** **High** churn / **Zero** user benefit.

---

## Subsystem E & F — Core Runtime, Server, OAuth, Prompts & Configuration

### `SRV-01` — Server HTTP 401/503 responses emit `opencode pair` and `opencode service restart`
- **File Path:** [server.ts](file:///d:/Programming%20Languages/Project/JoCode/JoCode/packages/server/src/handlers/server.ts#L42), [process.ts](file:///d:/Programming%20Languages/Project/JoCode/JoCode/packages/server/src/process.ts#L266)
- **Line Number(s):** `server.ts:42`; `process.ts:266`
- **Exact Occurrence:**
  - `server.ts:42`: `"This pairing link expired or was already used. Run \`opencode pair\` to get a new one."`
  - `process.ts:266`: `action: "Run \`opencode service restart\` after checking the service logs."`
- **Context & Purpose:** User-facing HTTP error HTML (`server.ts`) and JSON troubleshooting hint (`process.ts`).
- **Classification:** `ACCIDENTAL_BRANDING`
- **Recommended Action:** Change both to `jocode pair` and `jocode service restart`.
- **Risk of Changing It:** **Low**

### `CORE-01` — Browser OAuth callback pages (`success`, `error`, `cancelled`, SVG wordmark)
- **File Path:** [page.ts](file:///d:/Programming%20Languages/Project/JoCode/JoCode/packages/core/src/oauth/page.ts#L28-L268)
- **Line Number(s):** `28`, `43-46`, `58`, `117`, `133-134`, `268`
- **Exact Occurrence:** `"OpenCode is now connected..."`, `"Close this window and try again from OpenCode."`, `<title>${title} · OpenCode</title>`, inline `<svg aria-label="OpenCode">` wordmark
- **Context & Purpose:** Rendered directly in the user's web browser upon finishing MCP/provider OAuth flows.
- **Classification:** `ACCIDENTAL_BRANDING`
- **Recommended Action:** Replace all copy, `<title>`, and the inline SVG wordmark (`aria-label="JoCode"`) with JoCode branding and mark; update corresponding HTML tests in `packages/core/test`.
- **Risk of Changing It:** **Low**

### `CORE-02` — Built-in `opencode` & `report` skills, API skill docs & `/init` prompt
- **File Path:** [skill.ts](file:///d:/Programming%20Languages/Project/JoCode/JoCode/packages/core/src/plugin/skill.ts#L24-L78), [report.md](file:///d:/Programming%20Languages/Project/JoCode/JoCode/packages/core/src/plugin/skill/report.md#L7-L60), [opencode-api.md](file:///d:/Programming%20Languages/Project/JoCode/JoCode/packages/core/src/plugin/skill/opencode-api.md#L1-L16), [initialize.txt](file:///d:/Programming%20Languages/Project/JoCode/JoCode/packages/core/src/plugin/command/initialize.txt#L3-L15)
- **Line Number(s):** `skill.ts:24,26,41,78`; `report.md:7-152`; `opencode-api.md:1,3,7`; `initialize.txt:3,15`
- **Exact Occurrence:** `name: Skill.Name.make("OpenCode")`, `"Report an opencode issue"`, `gh issue list --repo anomalyco/opencode`, `gh release view --repo anomalyco/opencode`, `opencode --version`, `opencode serve`, `"helps future OpenCode sessions"`
- **Context & Purpose:** Agent-loaded diagnostic/reporting skills (`skill.ts`, `report.md` actively tell agents to inspect/file JoCode bugs on **`anomalyco/opencode`**!) and `/init` AGENTS.md generator prompt. (Contrast [opencode.md](file:///d:/Programming%20Languages/Project/JoCode/JoCode/packages/core/src/plugin/skill/opencode.md#L1-L80), which was already carefully updated for `# JoCode`.)
- **Classification:** `ACCIDENTAL_BRANDING`
- **Recommended Action:** Retarget `report.md` to `Claven07/JoCode` and `jocode` CLI commands; update `skill.ts:24,26,41,78`, `opencode-api.md`, and `initialize.txt:3,15` to JoCode (while preserving `opencode.json` refs).
- **Risk of Changing It:** **Low-Medium** (keep `skill://opencode/...` URI compat in `CORE-03` below).

### `CORE-03` — Core built-in skill policy (`opencode.md`) & internal `skill://opencode` / `opencode://` URI schemes
- **File Path:** [opencode.md](file:///d:/Programming%20Languages/Project/JoCode/JoCode/packages/core/src/plugin/skill/opencode.md#L1-L178), [skill.ts](file:///d:/Programming%20Languages/Project/JoCode/JoCode/packages/core/src/plugin/skill.ts#L33-L52), [opencode-api.md](file:///d:/Programming%20Languages/Project/JoCode/JoCode/packages/core/src/plugin/skill/opencode-api.md#L6-L15)
- **Line Number(s):** `opencode.md:1-178`; `skill.ts:33,40,43-44`; `opencode-api.md:6,12,15`
- **Exact Occurrence:** `skill://opencode/SKILL.md`, `fetch("opencode:///api/...")`, plus JoCode's documented upstream technical-reference & compatibility policy (`opencode.md:3-65`) referencing `https://opencode.ai/docs/` cleanly as inherited V2 reference.
- **Context & Purpose:** Intentional compatibility documentation and internal server-fetch protocol URLs used by built-in tools/skills.
- **Classification:** `LEGITIMATE_COMPATIBILITY`
- **Recommended Action:** **Preserve** `opencode.md` policy and `skill://opencode` / `opencode:///` URI schemes.
- **Risk of Changing It:** **Medium-High** (breaks internal agent `opencode://` fetch & skill path references).

### `CORE-04` — LLM harness system prompts (`system.txt`, `gpt*.txt`, `trinity.txt`)
- **File Path:** [system.txt](file:///d:/Programming%20Languages/Project/JoCode/JoCode/packages/core/src/session/runner/prompt/system.txt#L1), `packages/core/src/plugin/system-prompt/{gpt,gpt-6.2,gpt-astra,trinity}.txt`
- **Line Number(s):** Line `1` in all 5 files (`system.txt:1`, `gpt.txt:1`, `gpt-6.2.txt:1`, `gpt-astra.txt:1`, `trinity.txt:1`)
- **Exact Occurrence:** `"You are an AI agent running in OpenCode, a coding agent harness."` / `"You are opencode, an interactive CLI tool..."`
- **Context & Purpose:** Core prompt injected on model calls, causing the agent to tell users it is OpenCode.
- **Classification:** `ACCIDENTAL_BRANDING`
- **Recommended Action:** Rebrand line 1 of all 5 prompt templates to `"JoCode"` (**must update `packages/cli/script/build-node.ts:83` marker simultaneously!**).
- **Risk of Changing It:** **Medium** (`build-node.ts:83` check and prompt snapshot tests depend on exact wording).

### `CORE-05` — Built-in tool descriptions, permission prompt & MCP timeout errors
- **File Path:** [artifact.ts](file:///d:/Programming%20Languages/Project/JoCode/JoCode/packages/core/src/artifact.ts#L239), [websearch.ts](file:///d:/Programming%20Languages/Project/JoCode/JoCode/packages/core/src/tool/plugin/websearch.ts#L89), [opencode.ts](file:///d:/Programming%20Languages/Project/JoCode/JoCode/packages/core/src/tool/plugin/opencode.ts#L123), [mcp/index.ts](file:///d:/Programming%20Languages/Project/JoCode/JoCode/packages/core/src/mcp/index.ts#L1363-L1387)
- **Line Number(s):** `artifact.ts:239`; `websearch.ts:89`; `opencode.ts:123`; `mcp/index.ts:1363,1387`
- **Exact Occurrence:** `"Artifacts are served as HTML by this OpenCode server."`, `"Allow OpenCode to search the web for up-to-date information?"`, `"Tools for managing OpenCode itself..."`, `"...and OpenCode did not repeat it."`
- **Context & Purpose:** User-visible permission requests, artifact error disclaimers, and MCP timeout error messages.
- **Classification:** `ACCIDENTAL_BRANDING`
- **Recommended Action:** Update visible prose `"OpenCode"` -> `"JoCode"` in these 5 strings while retaining tool IDs (`opencode`, `opencode_session_move`, `opencode.session`).
- **Risk of Changing It:** **Low**

### `CORE-06` — Core push/OS notification fallback title `"OpenCode"`
- **File Path:** [host.ts](file:///d:/Programming%20Languages/Project/JoCode/JoCode/packages/core/src/plugin/host.ts#L372), [watcher.ts](file:///d:/Programming%20Languages/Project/JoCode/JoCode/packages/core/src/push/watcher.ts#L151-L230)
- **Line Number(s):** `host.ts:372`; `watcher.ts:151,189,230`
- **Exact Occurrence:** `title: session.title || "OpenCode"` (`host.ts:372`: `title: input.title ?? (session.title || "OpenCode")`)
- **Context & Purpose:** Fallback desktop/push notification title emitted when an untitled session triggers an alert.
- **Classification:** `ACCIDENTAL_BRANDING`
- **Recommended Action:** Replace `"OpenCode"` with `"JoCode"` in all 4 locations.
- **Risk of Changing It:** **Low**

### `CORE-07` — Outbound `webfetch` User-Agent & MCP OAuth dynamic client identity
- **File Path:** [webfetch.ts](file:///d:/Programming%20Languages/Project/JoCode/JoCode/packages/core/src/tool/plugin/webfetch.ts#L58-L167), [oauth.ts](file:///d:/Programming%20Languages/Project/JoCode/JoCode/packages/core/src/mcp/oauth.ts#L37-L601)
- **Line Number(s):** `webfetch.ts:58,167`; `oauth.ts:37,196-198,601`
- **Exact Occurrence:** `OpenCode-User/1.0; +https://opencode.ai`, `CLIENT_METADATA_URL = "https://opencode.ai/oauth/opencode/client.json"`, `client_name: "opencode"`, `logo_uri: "https://opencode.ai/web-app-manifest-512x512.png"`, `clientInfo: { name: "opencode" }`
- **Context & Purpose:** Outbound User-Agent sent by `webfetch`, plus OAuth client metadata shown on third-party MCP authorization pages.
- **Classification:** `ACCIDENTAL_BRANDING`
- **Recommended Action:** Update `webfetch` User-Agent and MCP DCR `client_name` / `clientInfo.name` to `JoCode`; **do NOT change `CLIENT_METADATA_URL` until JoCode hosts its own live CIMD `client.json` or disables CIMD**, because OAuth servers fetch that URL dynamically.
- **Risk of Changing It:** **High** for `CLIENT_METADATA_URL`; **Low-Medium** for `webfetch` UA / DCR name.

### `CORE-08` — External AI provider attribution headers, `originator` & OAuth `referrer`
- **File Path:** [attribution.ts](file:///d:/Programming%20Languages/Project/JoCode/JoCode/packages/core/src/plugin/provider/attribution.ts#L6-L40), [openai.ts](file:///d:/Programming%20Languages/Project/JoCode/JoCode/packages/core/src/plugin/provider/openai.ts#L285-L433), [openrouter.ts](file:///d:/Programming%20Languages/Project/JoCode/JoCode/packages/core/src/plugin/provider/openrouter.ts#L18), [google-ai-plan.ts](file:///d:/Programming%20Languages/Project/JoCode/JoCode/packages/core/src/plugin/provider/google-ai-plan.ts#L169), [xai.ts](file:///d:/Programming%20Languages/Project/JoCode/JoCode/packages/core/src/plugin/provider/xai.ts#L54), [chatgpt.ts](file:///d:/Programming%20Languages/Project/JoCode/JoCode/packages/core/src/plugin/provider/chatgpt.ts#L22)
- **Line Number(s):** `attribution.ts:6,27,32,40`; `openai.ts:285,333,433`; `openrouter.ts:18`; `google-ai-plan.ts:169`; `xai.ts:54`; `chatgpt.ts:22`
- **Exact Occurrence:** `HTTP-Referer: https://opencode.ai/`, `X-Title: opencode`, `X-BILLING-INVOKE-ORIGIN: OpenCode`, `originator: "opencode"`, `referrer: "opencode"`, `opencode/<ver>`, `agentName = "OpenCode"`
- **Context & Purpose:** Vendor-expected headers and OAuth client tokens sent to OpenAI, OpenRouter, NVIDIA, Kilo, ZenMux, Google, xAI, and ChatGPT backends.
- **Classification:** `LEGITIMATE_COMPATIBILITY`
- **Recommended Action:** **Do not change blindly** without verifying vendor gateway whitelists/contracts per provider.
- **Risk of Changing It:** **High** (may cause upstream provider 401/403 API rejections).

### `CFG-01` — Global OS storage directories (`~/.config/opencode`, `opencode.db`), config schemas & `OPENCODE_*` env vars
- **File Path:** [global.ts](file:///d:/Programming%20Languages/Project/JoCode/JoCode/packages/util/src/global.ts#L12), `packages/schema/src/config/*`, `packages/core/src/config/*`, `packages/server/*`, `packages/process-daemon/*`
- **Line Number(s):** `global.ts:12` (`const app = "opencode"`) + distributed across `util`, `schema`, `core`, `server`, `process-daemon`
- **Exact Occurrence:** `~/.config/opencode`, `~/.local/share/opencode/opencode.db` (`opencode-local.db`), `~/.local/state/opencode/service.json`, `opencode.json(c)`, `.opencode/`, `OPENCODE_*` env vars & feature flags (`OPENCODE_FLAGS`, `OPENCODE_DB`, `OPENCODE_CONFIG_DIR`)
- **Context & Purpose:** Core persistent data/config/DB compatibility boundary documented in [opencode.md](file:///d:/Programming%20Languages/Project/JoCode/JoCode/packages/core/src/plugin/skill/opencode.md#L20-L24).
- **Classification:** `LEGITIMATE_COMPATIBILITY`
- **Recommended Action:** Preserve across Phase 2; only modify as part of an explicit data-migration release with `JOCODE_*` dual-lookup.
- **Risk of Changing It:** **Critical** (orphans user sessions, DBs, auth tokens, and settings).

### `INT-01` — Internal `@opencode/*` packages, Effect services, API routes, SDK/Client & wire headers
- **File Path:** Across `packages/{ai,client,codemode,core,http-recorder,httpapi-codegen,lab,plugin,process-daemon,protocol,schema,sdk,server,simulation,util}` (`7,149` pure `@opencode/*` import/workspace lines across `1,089` files + `826` files with internal non-import identifiers)
- **Line Number(s):** Monorepo-wide
- **Exact Occurrence:** `@opencode/*` package imports, `OpenCodeClient` / `OpenCode.make`, `Context.Service(".../@opencode/...")`, `x-opencode-*` internal HTTP headers, `opencode_session_*` schemas
- **Context & Purpose:** Internal package namespace, Effect runtime tags, generated client/SDK APIs (`bun run generate`).
- **Classification:** `NON_USER_FACING_INTERNAL`
- **Recommended Action:** **Do not modify.**
- **Risk of Changing It:** **Critical**

---

## Subsystem G — Repository Metadata, Documentation, Templates, Scripts & CI/CD

### `META-01` — All 21 localized root READMEs remain 100% OpenCode-branded
- **File Path:** `README.{ar,bn,br,bs,da,de,es,fr,gr,it,ja,ko,no,pl,ru,th,tr,uk,vi,zh,zht}.md` (`21` files, `26–28` lines matching each = `572` lines total)
- **Line Number(s):** Full files (`verify_totals.txt:13`)
- **Exact Occurrence:** Links `.github/assets/logo-ornate-{dark,light}.svg` (`alt="OpenCode logo"`), `opencode.ai/install`, `@opencode/cli` / `opencode-ai`, `anomalyco/opencode`, `discord.gg/opencode`
- **Context & Purpose:** Localized GitHub READMEs skipped when English `README.md` was rebranded.
- **Classification:** `ACCIDENTAL_BRANDING`
- **Recommended Action:** Update all 21 READMEs to match JoCode `README.md` (`jocode-logo-*.svg`, `Claven07/JoCode`) or temporarily archive unmaintained translations.
- **Risk of Changing It:** **Low**

### `META-02` — Root `CONTRIBUTING.md` and `SECURITY.md` still target OpenCode & `security@anoma.ly`
- **File Path:** [CONTRIBUTING.md](file:///d:/Programming%20Languages/Project/JoCode/JoCode/CONTRIBUTING.md#L1-L110), [SECURITY.md](file:///d:/Programming%20Languages/Project/JoCode/JoCode/SECURITY.md#L13-L47)
- **Line Number(s):** `CONTRIBUTING.md:1,12,21,25,34,82,110`; `SECURITY.md:13,17,19,23,41,47`
- **Exact Occurrence:** `# Contributing to OpenCode`, `"OpenCode is an AI-powered coding assistant..."`, security advisory URL `https://github.com/anomalyco/opencode/security/advisories/new`, `security@anoma.ly`
- **Context & Purpose:** Public GitHub contributor guide and vulnerability disclosure policy. Currently misroutes JoCode security disclosures to Anomaly (`anomalyco/opencode`).
- **Classification:** `ACCIDENTAL_BRANDING`
- **Recommended Action:** Rebrand both governance files to JoCode (`Claven07/JoCode` advisories & maintainer contact).
- **Risk of Changing It:** **Low**

### `META-03` — GitHub issue templates collect `"OpenCode version"` and link `discord.gg/opencode`
- **File Path:** [bug-report.yml](file:///d:/Programming%20Languages/Project/JoCode/JoCode/.github/ISSUE_TEMPLATE/bug-report.yml#L22-L25), [config.yml](file:///d:/Programming%20Languages/Project/JoCode/JoCode/.github/ISSUE_TEMPLATE/config.yml#L4)
- **Line Number(s):** `bug-report.yml:22,24-25`; `config.yml:4`
- **Exact Occurrence:** `id: opencode-version`, `label: OpenCode version`, `What version of OpenCode are you using?`, `url: https://discord.gg/opencode`
- **Context & Purpose:** GitHub issue forms shown to JoCode users opening bug reports (`bug-report.yml:22` pairs with `error-component.tsx:227`).
- **Classification:** `ACCIDENTAL_BRANDING`
- **Recommended Action:** Rebrand `bug-report.yml` (`jocode-version`) alongside `TUI-04`, and update/remove `config.yml:4` Discord link.
- **Risk of Changing It:** **Low**

### `META-04` — VS Code extension (`sdks/vscode`) is completely unrebranded
- **File Path:** [package.json](file:///d:/Programming%20Languages/Project/JoCode/JoCode/sdks/vscode/package.json#L2-L75), [README.md](file:///d:/Programming%20Languages/Project/JoCode/JoCode/sdks/vscode/README.md#L1-L18), [extension.ts](file:///d:/Programming%20Languages/Project/JoCode/JoCode/sdks/vscode/src/extension.ts#L6-L61), [publish](file:///d:/Programming%20Languages/Project/JoCode/JoCode/sdks/vscode/script/publish#L15-L21)
- **Line Number(s):** `package.json:2-4,9,28-75`; `README.md:1-18`; `extension.ts:6,9,13-14,24,56,61`; `publish:15,18,21`
- **Exact Occurrence:** `"name": "opencode"`, `"displayName": "opencode"`, `https://github.com/sst/opencode`, `terminal.sendText("opencode")`, `dist/opencode.vsix`, issues link `anomalyco/opencode`
- **Context & Purpose:** Bundled VS Code companion SDK.
- **Classification:** `ACCIDENTAL_BRANDING`
- **Recommended Action:** Rebrand extension metadata, README, terminal launch command (`jocode`), and VSIX filename if shipping for JoCode (or mark legacy/dormant if unused).
- **Risk of Changing It:** **Medium** (renaming `opencode.*` VS Code command IDs breaks saved user keybindings).

### `META-05` — Nix packaging (`nix/*.nix`) & Strobe benchmark config (`strobe.json`) target OpenCode apps
- **File Path:** `flake.nix`, [desktop.nix](file:///d:/Programming%20Languages/Project/JoCode/JoCode/nix/desktop.nix#L13-L166), [opencode.nix](file:///d:/Programming%20Languages/Project/JoCode/JoCode/nix/opencode.nix#L18-L130), [node_modules.nix](file:///d:/Programming%20Languages/Project/JoCode/JoCode/nix/node_modules.nix#L22-L35), [strobe.json](file:///d:/Programming%20Languages/Project/JoCode/JoCode/strobe.json#L5-L30)
- **Line Number(s):** `nix/desktop.nix` (`38` lines), `nix/opencode.nix` (`22` lines), `nix/node_modules.nix` (`2` lines), `strobe.json` (`15` lines)
- **Exact Occurrence:** `pname = "opencode"`, `pname = "opencode-desktop"`, `desktopName = "OpenCode"`, `OpenCode.exe`, `ai.opencode.desktop`
- **Context & Purpose:** Nix derivation packaging and desktop performance benchmark harness.
- **Classification:** `ACCIDENTAL_BRANDING`
- **Recommended Action:** Update Nix derivations and `strobe.json` executable targets once Desktop & CLI packaging names (`APP-02`, `CLI-10`) stabilize.
- **Risk of Changing It:** **Medium** (must match built binary and desktop `.exe`/`.app` outputs).

### `META-06` — `AGENTS.md` contains stale `opencode service` instructions diverging from `package.json`
- **File Path:** [AGENTS.md](file:///d:/Programming%20Languages/Project/JoCode/JoCode/AGENTS.md#L8-L24)
- **Line Number(s):** `8`, `10`, `24` (`11` total hits in `AGENTS.md`, remaining lines reference `@opencode/*` / `OPENCODE_*` / `.opencode/skills`)
- **Exact Occurrence:** `"currently elected opencode background server"`, `"opencode service status"`, `"opencode service get password"` (whereas [package.json](file:///d:/Programming%20Languages/Project/JoCode/JoCode/package.json#L12-L14) already runs `jocode service status` / `jocode service get password`!).
- **Context & Purpose:** Repo developer instructions loaded automatically by AI coding agents.
- **Classification:** `ACCIDENTAL_BRANDING`
- **Recommended Action:** Update `AGENTS.md:8,10` (`jocode service ...`) to match `package.json:12,14`.
- **Risk of Changing It:** **Low**

### `META-07` — Workspace `package.json` `repository` / `homepage` / `bugs` URLs point to `anomalyco/opencode`
- **File Path:** `19` workspace `package.json` manifests (e.g., [cli/package.json](file:///d:/Programming%20Languages/Project/JoCode/JoCode/packages/cli/package.json#L91), [core/package.json](file:///d:/Programming%20Languages/Project/JoCode/JoCode/packages/core/package.json#L9), [http-recorder/package.json](file:///d:/Programming%20Languages/Project/JoCode/JoCode/packages/http-recorder/package.json#L10-L14), [ui/package.json](file:///d:/Programming%20Languages/Project/JoCode/JoCode/packages/ui/package.json#L8), [sdk/package.json](file:///d:/Programming%20Languages/Project/JoCode/JoCode/packages/sdk/package.json#L9))
- **Line Number(s):** Listed in `verified_matrix.txt:1332-1380` (`19` workspace packages including `sdks/vscode/package.json:9`)
- **Exact Occurrence:** `"repository": { "url": "git+https://github.com/anomalyco/opencode.git" }`, plus `http-recorder` `homepage` & `bugs` URLs
- **Context & Purpose:** Package metadata across workspace `package.json` manifests (root `package.json` already updated `repository.url` to `Claven07/JoCode`).
- **Classification:** `ACCIDENTAL_BRANDING`
- **Recommended Action:** Update `repository` / `homepage` / `bugs` fields to `Claven07/JoCode` without altering workspace `"name": "@opencode/*"`.
- **Risk of Changing It:** **Low**

### `META-08` — Root `README.md` intentional external-service & env-var compatibility references
- **File Path:** [README.md](file:///d:/Programming%20Languages/Project/JoCode/JoCode/README.md#L19-L59)
- **Line Number(s):** `19`, `59` (attribution at `83` tracked separately under `META-11`)
- **Exact Occurrence:** `"OpenCode Zen / OpenCode Go"` external providers; `$OPENCODE_CONFIG` compatibility environment variable
- **Context & Purpose:** Deliberate product boundaries documented in JoCode's rebranded `README.md`.
- **Classification:** `LEGITIMATE_COMPATIBILITY`
- **Recommended Action:** **Preserve.**
- **Risk of Changing It:** **Low**

### `META-09` — `.opencode/` repo tooling, glossaries, translator agent & ignored `opencode-dev` skill
- **File Path:** `.opencode/{opencode.jsonc,tui.json,themes/mytheme.json,plugins/smoke-theme.json,agent/translator.md,glossary/*.md,command/*,skills/*}` (including gitignored [opencode-dev/SKILL.md](file:///d:/Programming%20Languages/Project/JoCode/JoCode/.opencode/skills/opencode-dev/SKILL.md#L1-L224) with `48` hits)
- **Line Number(s):** `46` files inside `.opencode/` (`223` hits in `translator.md`, `48` in `opencode-dev/SKILL.md`, `1-5` across glossaries/commands/configs)
- **Exact Occurrence:** `"$schema": "https://opencode.ai/..."`, upstream site/docs translation instructions in `translator.md`, local debugging examples `opencode debug heap-dump` in gitignored `opencode-dev/SKILL.md`.
- **Context & Purpose:** Contributor/agent workflow helpers inside the compatibility `.opencode/` config root.
- **Classification:** `NON_USER_FACING_INTERNAL`
- **Recommended Action:** Keep `.opencode/` config filenames intact; optionally update `opencode-dev/SKILL.md` commands from `opencode` -> `jocode` when refreshing contributor docs.
- **Risk of Changing It:** **Low**

### `META-10` — Root `package.json:3`, dormant `.github/release/*` / deploy CI workflows, `patches/*`, `docs/*` & `specs/v2/*`
- **File Path:** [package.json](file:///d:/Programming%20Languages/Project/JoCode/JoCode/package.json#L3-L34), `.github/workflows/*.yml`, `.github/release/*`, `script/*`, `patches/*`, `docs/design/*`, `docs/release/*`, `specs/v2/*`
- **Line Number(s):** `package.json:3` (`"name": "opencode"`), `34` (`aws sso login --sso-session=opencode`); `.github/release/*` (`39` matched files); `.github/workflows/*` (`18` matched files); `patches/*` (`4` files); `docs/*` & `specs/v2/*`
- **Exact Occurrence:** Upstream AWS Role `arn:aws:iam::604439173067:role/github/opencode-release`, AUR/Homebrew/WinGet/npm/Docker release scripts targeting `anomalyco/opencode`, Electron/photon patches, point-in-time release audits (`docs/release/WINDOWS_RELEASE_READINESS_AUDIT.md`, note slightly predates recent `updater.ts` fixes).
- **Context & Purpose:** Root monorepo identifier, upstream CI/CD release scaffolding (dormant on `Claven07/JoCode`; note `windows-release.yml` already tests `jocode`), and internal engineering documentation.
- **Classification:** `NON_USER_FACING_INTERNAL`
- **Recommended Action:** Keep root `"name"` / internal CI/patches stable; disable or adapt upstream `release.yml` / `deploy*.yml` / `.github/release/*` only if wiring automated JoCode publishing later.
- **Risk of Changing It:** **Medium-High** (modifying root `package.json` or `patches/*` unnecessarily can disrupt tooling).

### `META-11` — Root `LICENSE`, `README.md:83`, `CHANGELOG.md` & `OpenMono-OFL.txt`
- **File Path:** [LICENSE](file:///d:/Programming%20Languages/Project/JoCode/JoCode/LICENSE#L3), [README.md](file:///d:/Programming%20Languages/Project/JoCode/JoCode/README.md#L83), [CHANGELOG.md](file:///d:/Programming%20Languages/Project/JoCode/JoCode/CHANGELOG.md#L1-L30), `packages/app/public/assets/OpenMono-OFL.txt`, `packages/app/src/settings/about/notices/*`
- **Line Number(s):** `LICENSE:3`; `README.md:83`; `CHANGELOG.md` (`1,108` matched lines)
- **Exact Occurrence:** `Copyright (c) 2025 opencode`, `"JoCode is an independent derivative project built on OpenCode (MIT License, Copyright © 2025 opencode / Anomaly Innovations, Inc.)"`, historical changelog release notes referencing `anomalyco/opencode/pull/...`.
- **Context & Purpose:** Legal copyright notice, MIT derivative attribution, third-party font/library notices, and historical changelog archive.
- **Classification:** `REQUIRED_ATTRIBUTION`
- **Recommended Action:** **Preserve verbatim.** Append JoCode changelog sections cleanly above historical upstream notes when shipping JoCode releases.
- **Risk of Changing It:** **Critical** (copyright/MIT license violation).

---

## Subsystem H — Inherited Upstream Subprojects

> These four workspace areas contribute **69,133** (`73.6%`) of all `93,867` grep hits repository-wide and are **not part of JoCode's active CLI, TUI, Desktop, or Web UI runtime**.

### `UPSTREAM-01` — Upstream marketing website & 18-language docs (`services/site`)
- **File Path:** `services/site/**/*` (`2,334` files: `57,177` non-import + `1,904` pure import hits = `59,081` lines)
- **Line Number(s):** Whole subproject (`opencode.ai` landing, pricing, Zen/Console/Go docs, `120` badge SVG hits)
- **Exact Occurrence:** Full upstream `opencode.ai` documentation and marketing portal in 18 languages.
- **Context & Purpose:** Inherited upstream website and multilingual docs workspace (`@opencode/site`), not bundled in JoCode's CLI/TUI/Desktop app.
- **Classification:** `NON_USER_FACING_INTERNAL`
- **Recommended Action:** Do **not** mass-replace strings across 2,334 upstream doc files; either archive/exclude `services/site` or build a fresh JoCode documentation site separately.
- **Risk of Changing It:** **Medium-High** (massive churn + doc translation stamp conflicts).

### `UPSTREAM-02` — Dormant Rust CLI/runtime rewrite (`packages/cli-rs`)
- **File Path:** `packages/cli-rs/**/*` (`1,260` files: `8,639` non-import + `26` import hits = `8,665` lines)
- **Line Number(s):** Whole Rust workspace (`Cargo.toml`, `crates/*`, `tests/parity/*`)
- **Exact Occurrence:** Rust crates (`opencode-*`, `opencode-native`), CLI strings, OpenCode-compatibility parity fixtures.
- **Context & Purpose:** Upstream experimental Rust CLI rewrite; inactive in JoCode's Bun/TypeScript CLI builds and Windows releases.
- **Classification:** `NON_USER_FACING_INTERNAL`
- **Recommended Action:** Leave untouched unless JoCode later elects the Rust CLI as a shipping artifact.
- **Risk of Changing It:** **High** (1,260 files; breaks Cargo crates & parity snapshots if edited naively).

### `UPSTREAM-03` — Upstream analytics portal (`packages/data`)
- **File Path:** `packages/data/{app,core,server}/**/*` (`86` files: `1,189` non-import + `47` import hits = `1,236` lines)
- **Line Number(s):** Whole subproject (`packages/data/app/src/i18n.ts` + `17` `i18n/*.ts`: `"OpenCode Data"`)
- **Exact Occurrence:** `"OpenCode Data"` web analytics UI & backend workers.
- **Context & Purpose:** Upstream data/telemetry analytics web portal, unused in JoCode's active CLI/Desktop product.
- **Classification:** `NON_USER_FACING_INTERNAL`
- **Recommended Action:** Leave dormant/excluded from active JoCode UI branding unless deployed separately.
- **Risk of Changing It:** **Low**

### `UPSTREAM-04` — Upstream Cloudflare Workers (`services/{data,files,legacy,update}`) & `salesforce/`
- **File Path:** `services/{data,files,legacy,update}/**/*` (`23` files: `149` non-import + `2` import hits = `151` lines), `salesforce/` (`0` hits)
- **Line Number(s):** `services/{data,files,legacy,update}` (`151` matched lines)
- **Exact Occurrence:** Upstream `opencode.ai` Wrangler configs, R2 buckets, update/share workers.
- **Context & Purpose:** Upstream Anomaly Cloudflare Worker deployment configs, unused in local/standalone JoCode execution.
- **Classification:** `NON_USER_FACING_INTERNAL`
- **Recommended Action:** Leave dormant; never deploy to upstream endpoints.
- **Risk of Changing It:** **Low**

---

## Subsystem I — Visual Assets, Filenames, Tests & Ignored/Untracked Artifacts

### `ASSET-01` — Legacy ornate SVG banners referenced by 21 localized READMEs
- **File Path:** `.github/assets/logo-ornate-dark.svg`, `.github/assets/logo-ornate-light.svg`
- **Line Number(s):** Graphic files referenced across `README.*.md` (`META-01`; contrast `jocode-logo-{dark,light}.svg` used by root `README.md`)
- **Exact Occurrence:** Ornate SVG wordmarks depicting OpenCode.
- **Context & Purpose:** Rendered on GitHub whenever users view localized README files.
- **Classification:** `ACCIDENTAL_BRANDING`
- **Recommended Action:** Switch the 21 localized READMEs to `jocode-logo-*.svg`, then remove/archive `logo-ornate-*.svg`.
- **Risk of Changing It:** **Low**

### `ASSET-02` — Desktop binary app icons (`packages/desktop/icons/{prod,beta,dev}`)
- **File Path:** `packages/desktop/icons/{prod,beta,dev}/` (~`160+` binary PNG, ICO, ICNS, Android/iOS icon assets)
- **Line Number(s):** Binary files (`icons/prod/icon.icon/icon.json:4,7` already flagged in `APP-02`)
- **Exact Occurrence:** Un-greppable rasterized Desktop icons (likely containing upstream OpenCode icon imagery — requires visual inspection).
- **Context & Purpose:** Dock, taskbar, window, App Store, and installer icons shipped with Electron Desktop.
- **Classification:** `ACCIDENTAL_BRANDING`
- **Recommended Action:** Visually inspect and regenerate Desktop icon sets from JoCode's geometric mark before Desktop release.
- **Risk of Changing It:** **Low-Medium**

### `ASSET-03` — Web favicons & social-share images (`packages/app/public`, `packages/ui/src/assets/favicon`)
- **File Path:** `packages/app/public/{favicon*,apple-touch-icon*,web-app-manifest*,social-share*.png}`, `packages/ui/src/assets/favicon/*`
- **Line Number(s):** Binary PNG/ICO assets & SVG favicons (`site.webmanifest` verified updated to `"JoCode"`)
- **Exact Occurrence:** Binary `social-share.png`, `social-share-zen.png`, `.ico`, `.png`, and `.svg` favicon variants skipped by text grep (require visual inspection to confirm whether pixels still show the OpenCode glyph/wordmark).
- **Context & Purpose:** Browser tab favicons and OpenGraph link previews (`packages/app/index.html`).
- **Classification:** `ACCIDENTAL_BRANDING`
- **Recommended Action:** Visually inspect SVG/PNG/ICO files and regenerate any still depicting `"OpenCode"` or upstream wordmarks.
- **Risk of Changing It:** **Low**

### `ASSET-04` — Tracked filenames containing `opencode` (`463` files), tests & local ignored `dist`/`.cache`
- **File Path:** Monorepo-wide (`463` tracked filenames, e.g., `opencode-logo.tsx`, `opencode-pty.ts`, `tool/plugin/opencode.ts`, `services/site/public/brand/badges/opencode-*.svg`, `packages/cli-rs/crates/opencode-*`), unit/E2E tests (`packages/*/test/*`, `packages/app/e2e/*`), ignored local build caches (`packages/app/dist`, `packages/cli/dist`, `packages/cli/.cache`, `.turbo`)
- **Line Number(s):** Pathnames & test/build artifacts
- **Exact Occurrence:** Filenames carrying `opencode`, test assertions verifying existing compatibility/UI strings, stale pre-Phase-2 ignored `dist/` bundles.
- **Context & Purpose:** Internal module names, automated tests, and cached local builds (desktop/packaging entry filenames `opencode-desktop.desktop`, `nix/opencode.nix` are tracked cleanly under `APP-02` and `META-05`).
- **Classification:** `NON_USER_FACING_INTERNAL`
- **Recommended Action:** Preserve internal module filenames to avoid churn; update test assertions only in tandem with approved Phase 2 string edits; clean/rebuild local `dist/` caches after Phase 2.
- **Risk of Changing It:** **Medium-High** if renaming module filenames; **Low** for test updates alongside source fixes.
