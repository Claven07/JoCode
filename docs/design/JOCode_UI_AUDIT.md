# JoCode — Comprehensive UI/UX Audit

**Audit Scope:** Read-only code architecture, design token, and rendered visual inspection of JoCode (`packages/app`, `packages/ui`, `packages/session-ui`, `packages/desktop`, `packages/lab`)  
**Viewports Inspected:** Desktop (`1440×900`), Laptop (`1280×800`), Narrow (`768×1024`)  
**Verification Sources:** Live web dev server (`http://localhost:3000`, `bun run dev:web`) + Lab story harness (`http://127.0.0.1:6006`, `@opencode/lab`) + Playwright inspection (`61` screen/viewport captures with computed DOM metrics + `4` supplemental route/dock captures = `65` rendered screenshots)

---

## 1. Visual Verification Scope & Environment Limitations

To ensure every finding rests on real rendered UI rather than assumptions, two runtime surfaces were inspected via headless Chromium (Playwright):

1. **Live Web Application (`http://localhost:3000`)**
   - Rendered directly at `/`, `/settings` (`Preferences`, `Appearance`, `About`), `/automations`, and `/new-session`.
   - **Observed Backend Limitation:** No local OpenCode/JoCode backend daemon was active on `127.0.0.1:4096` (and no provider API keys / OAuth sessions were configured). Because `packages/app/src/entry.tsx` seeds `127.0.0.1:4096` as the default server entry, `/` and `/new-session` did not block on the pairing screen (`ConnectServerScreen`); instead, they loaded the full Home shell and displayed `"Can't reach this server"` with a `"Try again"` button (`live-root__desktop.png`), while `/automations` displayed an empty `"No automations yet"` state with its creation CTA hidden (`live-automations__desktop.png`).
   - `/settings` (`preferences`, `appearance`, `about`) rendered live client-side UI without backend connectivity (`live-settings__desktop.png`, `live-settings-appearance-dark__desktop.png`, `live-settings-about-dark__desktop.png`).
   - Populated live Automations master-detail records, live streaming model responses backed by real API credentials, and OAuth credential handshakes were not executed against a live server; their visual structure was verified via Lab fixtures (`packages/app/src/**/*.lab.tsx`) where available, and statically via source inspection for `automations/view.tsx`, `shell/errors/error.tsx`, and `packages/desktop/src/renderer/onboarding/index.tsx` (explicitly marked below wherever unrendered live).

2. **Component & Screen Lab Harness (`http://127.0.0.1:6006`)**
   - Rendered full standalone SolidJS screen surfaces and dialogs (`globals=theme:dark` and `globals=theme:light`) using the application's real stylesheets, `--v2-*` / legacy CSS custom properties, bundled `Inter` and `OpenMono` fonts, and `@opencode/session-ui` / `@opencode/ui` primitives.

---

## 2. Current UI Inventory (Verified Routes, Shells & Screens)

### 2.1 Application Routes (`packages/app/src/shell/routes/routes.tsx`)

| Route | Component / View | Primary Purpose | Unreachable / Guard Behavior |
| :--- | :--- | :--- | :--- |
| `/` | `HomeRoute` -> `HomeOverview` or `ProjectLanding` / `EmptyProjects` (`packages/app/src/home/route.tsx`) | Workspace home, project filter, session history, search | Shows `"Can't reach this server"` inline when server `127.0.0.1:4096` is down (`live-root`); falls back to `ConnectServerScreen` if `servers.list.length === 0` or signed out |
| `/new-session` | `NewSessionScreen` / `NewSessionView` (`packages/app/src/new-session/screen.tsx`, `view.tsx`) | Branded welcome canvas, standalone composer, project/worktree selector | Displays server-unavailable state when disconnected |
| `/server/:serverKey/session/:id` | `TargetSessionRouteContent` -> `SessionScreenView` (`packages/app/src/session/route.tsx`, `screen.tsx`) | Active AI coding conversation, tool/diff timeline, composer, docks, collapsible review/terminal panel | Transitions cleanly through `preparing`, `incompatible`, `unavailable`, `signed-out`, `not-found`, and `SessionErrorFallback` states |
| `/settings` | `SettingsScreen` (`packages/app/src/settings/shell.tsx`) | Client + server/project configuration (`Preferences`, `Appearance`, `Notifications`, `Shortcuts`, `Providers`, `Models`, `Extensions`, `Projects`, `Worktrees`, `Server`, `Experimental`, `About`) | Client tabs & `About` work offline; server tabs show per-server unavailable notice |
| `/automations` | `AutomationsScreen` (`packages/app/src/automations/route.tsx`, `view.tsx`) | Scheduled/recurring agent automations master-detail inspector | Hides CTA and displays generic `"No automations yet"` when `draftTarget()` is unavailable |
| `/components` | Built-in Lab browser (`DEV` / beta channel only) | Internal UI fixture explorer | Excluded in standard production release |
| `*` fallback / boundary | `ConnectServerScreen` (`packages/app/src/servers/connect/screen.tsx`), `ErrorPage` (`packages/app/src/shell/errors/error.tsx`) | Remote pairing link / QR / password sign-in; fatal crash boundary | Audited via Lab (`ConnectServerScreen`) and source (`ErrorPage`) |

### 2.2 Shell & Modal Infrastructure

- **Outer Frame:** `MainShell` & `SettingsWindowShell` (`packages/app/src/shell/shell.tsx`) inset primary content panels by `8px` (`--shell-inline-inset`, `--shell-top-inset`, `--shell-bottom-inset`) inside `rounded-[10px]` containers over `--v2-background-bg-deep`, paired with a resizable vertical sidebar (`136px–640px`) or multi-mode `Titlebar` (`packages/app/src/shell/titlebar/titlebar.tsx`).
- **Key Dialogs:** Model selector (`providers/models/select-dialog.tsx`), Model visibility manager (`providers/models/manage`), Provider/Integration picker & API-key connector (`providers/connect/dialog.tsx`), New session project/worktree location dialog (`new-session/location/dialog`), Confirm/delete modals (`@opencode/ui/dialog`).
- **Desktop Seed Onboarding:** `packages/desktop/src/renderer/onboarding/index.tsx` exposes a clean headless seed step (`defaultDirectory`) rather than a bloated multi-screen wizard.

---

## 3. Design Strengths & Weaknesses Summary

### 3.1 Existing Strengths (Worth Preserving)

1. **Focused Active-Session Timeline Foundations (`session-active-dark__desktop.png`)**  
   In dark mode, the core coding transcript pairs crisp right-aligned user prompt pills (`rounded` dark bubble) with scannable structured agent turns (`Used 1 Grep`, `Read ...`, compact green/red inline code diff cards, clean shell output container, bulleted verification summary).
2. **Keyboard-First Permission & Question Docks (`session-permission-dark__desktop.png`, `session-question-dark__desktop.png`)**  
   Interactive agent interrupts surface directly over the composer region with progress indicators (`1 of 2 questions`), numeric keycap hints (`1`, `2`, `3`), visible focus outlines, and unambiguous primary/destructive button contrast (`Deny`, `Allow always`, `Allow once`).
3. **Structured Composer Mentions & Activity/Todo Capsules (`composer-mixed-dark__desktop.png`, `session-todo-pill-open__desktop.png`)**  
   Inline semantic chips distinguish file contexts (`@src/app.tsx`) from agents/skills (`@review`, `@effect`), and the floating activity lane (`1 subagent · 1 shell` beside `Build the todo pill` progress popover) surfaces background execution state without polluting scrollback.
4. **Thoughtful Editorial Max-Widths & Open-Source Attribution (`settings/settings.css`, `settings/about/about.tsx`)**  
   Settings and Automations share a unified `1056px` outer column geometry (`256px` left nav + `728px` content column), avoiding chaotic full-bleed forms, and `About` cleanly preserves MIT license and upstream OpenCode contributor acknowledgements.

### 3.2 Structural Weaknesses & Visual Debt

1. **Fragmented Dual Token System & Broken Default Dark Mode**
   - `packages/ui/src/styles/tokens/theme.css` (`--v2-*` system) coexists with legacy tokens in `packages/ui/src/styles/theme.css` (`--background-base`, `--surface-*`, `--text-strong`, `--surface-brand-base`).
   - Crucially, the `@media (prefers-color-scheme: dark)` block in `packages/ui/src/styles/tokens/theme.css:147-263` is **commented out**, while `theme.css:361` still carries legacy `@media (prefers-color-scheme: dark)`. Consequently, on a fresh visit to `http://localhost:3000` (`live-root__desktop.png`), JoCode defaults to a stark white `#fafafa`/`#ffffff` light shell instead of an intentional dark workspace.
   - Components routinely mix both token sets (`home.standalone.lab.tsx`, `session/lab-model.tsx`, `error.tsx`, `markdown.css`, `session-review-v2.css`) and rely on high-specificity overrides (`:root body` in `index.css:571`, `basic-tool.css:360`, `markdown.css:646`), negative margin compensation hacks (`margin-block: -3.5px` in `settings.css:881`, `margin-inline: 28px -4px` in `automations.css:60`), and inline Tailwind `!` overrides (`![font-weight:440]` + inline `style={{ height: "28px" }}` in `composer.tsx:230-232`).

2. **Typography Scale Collapse, Broken Letter-Spacing Tokens & Micro-Weight Drift**
   - `packages/ui/src/styles/theme.css:20-21` defines `--letter-spacing-tight: -0.1599999964237213` and `--letter-spacing-tightest: -0.3199999928474426` **without CSS units (`px`/`em`)**, making them invalid CSS values when referenced directly by `utilities.css:83,92`. Components compensate manually with scattered `tracking-[-0.04px]`, `tracking-[-0.13px]`, and `tracking-[0.05px]`.
   - `utilities.css:21-47` defines `.text-12-regular`, `.text-12-medium`, and `.text-12-mono` using `--font-size-small` (`13px`), so `"12"` utility classes silently render `13px`.
   - Computed Playwright telemetry (`metrics.json`) proves heading hierarchy is nearly flat:
     - Active Session `<h1>` is **`14px / 530`**, only `1px` larger than diff file `<h3>` (**`13px / 440`**).
     - Settings skips `<h1>` entirely, rendering section tabs as `<h2>` at **`15px / 640`** while Models group `<h3>` headers drop to **`13px / 440`**.
     - Automations renders its top-level `<h1>` at **`13px / 530`** — identical to body copy (`13px / 440`).
     - Two steps inside the same Connect Provider flow disagree on modal title weight: `Integrations` `<h2>` is **`13px / 440`**, whereas `Connect OpenRouter` `<h2>` is **`13px / 530`**.
   - Arbitrary variable weights (`440`, `500`, `530`, `540`, `560`, `600`, `640`, `670`) are hardcoded in utility classes, bypassing `--font-weight-regular`/`--font-weight-medium` overrides needed by CJK fonts (`theme.css:635-640`).

3. **Inconsistent Button Language, Accent Clashes & Residual Upstream Branding**
   - Primary actions look completely unrelated across screens: crisp pure white pills (`Continue` in `connect-provider-apikey`, `Allow once` in `session-permission`, `↑` in `composer`), dark vertical gradient fills (`Connect` in `connect-server`), outlined neutral boxes (`New session` in `home-empty`, `Try again` in `live-root`), and bright royal blue `#3b5cf6` toggles/links (`settings-preferences`, `settings-providers`), alongside leftover warm peach `#fab283` mention/brand highlights (`composer-mixed-dark`).
   - Residual OpenCode copy leaks in visible UI: `OpenCode Go`, `OpenCode Zen`, `OpenCode Console`, `OpenCode Free` (`settings-providers`, `settings-models`, `model-selector`), CLI snippet `opencode pair` (`connect-server-dark`), and Lab copy (`OpenCode Lab`, `OpenCode/Session/...`).

4. **Over-Nested Empty Canvases & Distracting Novelty Coupling**
   - Every root view wraps its canvas in an outer `8px` gutter frame (`#080808` backdrop around `#141414` `rounded-[10px]` panel), creating double-bordered dead bezels on web desktop without adding workspace separation.
   - `Home`, `New Session`, `Empty Session`, and `Automations` present **65%–90% blank canvas** (`home-populated-dark`, `new-session-dark`, `session-empty-dark`, `live-automations`).
   - `packages/app/src/new-session/wordmark.tsx` couples a ~1,200-line SVG mascot critter ("lodger"), `PinBoard`, and `BrickBreaker` mini-game directly onto the primary session creation screen (`new-session/view.tsx:103` anchored via brittle `absolute inset-x-0 top-[25.375%]` inside `overflow-hidden`), while the `JoCode` pixel wordmark renders in near-invisible `#202020` on `#141414` with a fuzzy bottom fade mask.

5. **Multiplexed Navigation Flags & Cramped Tab Overflow**
   - `shell.tsx` and `titlebar.tsx` multiplex four competing navigation architectures (`horizontal` top tabs, `vertical` side tabs, `inbox`, plus `navigationPrototype` / `newNavigation` / `projectNavigation` / `sidebarOrganize` / `tabGroups`).
   - Top horizontal tabs degrade into unreadable mid-word fragments (`Restore w`, `Sidebar focu`, `Landing page s` in `shell-top-tabs-dark__desktop.png`) and broken icon/stub mixtures (`O | O | D Sea | W Landin` at `768×1024`).

---

## 4. Rendered Screenshot Index & Computed Metrics Reference

All `65` screenshots captured during the audit (stored outside the repository in the session scratch directory to keep the workspace clean per audit constraints) and observed DOM telemetry across the `61` measured views in `metrics.json`:

| Screen / View | Desktop `1440×900` | Laptop `1280×800` | Narrow `768×1024` | Key Measured DOM & Visual Evidence |
| :--- | :--- | :--- | :--- | :--- |
| **Live Web Root (`/`)** | `live-root__desktop.png` | `live-root__laptop.png` | `live-root__narrow.png` | Renders `scheme=light` (`rgb(250,250,250)`), `13px/440 Inter`; `10` buttons `<32px` (`Home 36×28`, `New session 28×28`); unguided `"Can't reach this server"` |
| **Live Settings & About** | `live-settings__desktop.png`, `live-settings-appearance-dark__desktop.png`, `live-settings-about-dark__desktop.png` | — | — | Appearance mixes `"Customise"` (x4) with `"Customize"` (x1); Settings `<h2>` `15px/640`; About preserves full MIT & OpenCode attribution |
| **Live Automations** | `live-automations__desktop.png` | — | — | `<h1>Automations</h1>` at `13px/530`; centered `"No automations yet"` with no explanation or CTA button |
| **Shell Side & Top Tabs** | `shell-side-tabs-dark__desktop.png`, `shell-top-tabs-dark__desktop.png` | `shell-side-tabs-dark__laptop.png` | `shell-side-tabs-dark__narrow.png`, `shell-top-tabs-dark__narrow.png` | Top tabs clip mid-word at `1440px` and hide active/status tab labels (`44px–64px` rule) while showing 3-char stubs on neighbors at `768px`; `Close tab` buttons `20×20` |
| **Sidebar Session Lists** | `sidebar-detailed-dark__desktop.png`, `sidebar-project-grouping-dark__desktop.png`, `sidebar-empty-dark__desktop.png` | — | — | Detailed rows repeat `This compu...` server label line across 6+ items; action icons `20×20`; empty state clean but stark |
| **Home Overview** | `home-populated-dark__desktop.png`, `home-populated-light__desktop.png`, `home-empty-dark__desktop.png`, `home-loading-dark__desktop.png`, `home-offline-dark__desktop.png` | `home-populated-dark__laptop.png` | `home-populated-dark__narrow.png`, `home-empty-dark__narrow.png` | `0` heading tags (`h=0`); 65%+ dead void; inline project labels lack columns/timestamps; `768px` strands `Settings`/`Help` at bottom edge; loading skeletons barely visible |
| **New Session / Welcome** | `new-session-dark__desktop.png`, `new-session-light__desktop.png`, `new-session-no-project-dark__desktop.png`, `new-session-location-dialog-dark__desktop.png` | `new-session-dark__laptop.png` | `new-session-dark__narrow.png`, `new-session-location-dialog-dark__narrow.png` | Barely legible `#202020` `JoCode` wordmark on `#141414`; `top-[25.375%]` anchor leaves large voids; `+` / `Build` / `Send` controls fixed at `28px` height |
| **Active Coding Session & Split** | `session-active-dark__desktop.png`, `session-active-light__desktop.png`, `session-review-terminal-dark__desktop.png`, `session-streaming-dark__desktop.png`, `session-empty-dark__desktop.png`, `session-retry-dark__desktop.png` | `session-active-dark__laptop.png`, `session-review-terminal-dark__laptop.png` | `session-active-dark__narrow.png`, `session-review-terminal-dark__narrow.png` | `<h1>` `14px/530` vs diff `<h3>` `13px/440`; `review-terminal` shows empty black 50% right pane; `768px` forces 50/50 split (`384px` chat column!) because mobile tabs start at `<=767px` |
| **Composer & Agent Docks** | `composer-mixed-dark__desktop.png`, `composer-slash-dark__desktop.png`, `session-permission-dark__desktop.png`, `session-question-dark__desktop.png`, `session-todo-pill-open__desktop.png` | — | `session-permission-dark__narrow.png` | Solid `#ffffff` image attachment placeholders (`composer-mixed`); slash menu lacks descriptions/shortcuts; `Remove attachment` `16×16` hit target; permission/question docks well structured |
| **Settings (Lab)** | `settings-preferences-dark__desktop.png`, `settings-providers-dark__desktop.png`, `settings-models-dark__desktop.png` | `settings-preferences-dark__laptop.png` | `settings-preferences-dark__narrow.png`, `settings-providers-dark__narrow.png` | `<h2>` `15px/640`, `<h3>` drops from `13px/530` (`Preferences`) to `13px/440` (`Models`); electric `#3b5cf6` toggles; left nav collapses to top-right pill at `<768px` |
| **Model & Provider Modals** | `model-selector-dark__desktop.png`, `model-selector-empty-dark__desktop.png`, `connect-provider-picker-dark__desktop.png`, `connect-provider-apikey-dark__desktop.png` | — | `model-selector-dark__narrow.png`, `connect-provider-picker-dark__narrow.png` | Variant hover flyout overlaps right side of modal list at `768×1024`; empty selector lacks CTA button; modal `<h2>` weights drift (`440` vs `530`) |
| **Server Connect & Unavailable** | `connect-server-dark__desktop.png`, `server-unavailable-dark__desktop.png`, `server-signed-out-dark__desktop.png` | `connect-server-dark__laptop.png` | `connect-server-dark__narrow.png` | Shows residual `opencode pair` CLI hint; faint watermark; gradient-filled disabled `Connect` button contrasts awkwardly with modal `Continue` buttons |

---

## 5. Screen-by-Screen Findings

### 5.1 Main Application Shell, Titlebar & Sidebar (`shell.tsx`, `titlebar.tsx`, `sidebar.tsx`, `list.tsx`)
- **Top-Bar Icon Cluster (`live-root__desktop.png`):** Four unlabelled grey icons (`Home`, `Search`, `Automations`, `New session`) float in a featureless `36px`/`28px` row above the rounded frame with low visual contrast and zero active workspace indicator or product wordmark.
- **Horizontal Top Tabs Failure (`shell-top-tabs-dark__desktop.png`, `__narrow.png`):** Grouping underlines (`Release` blue, `Docs` green) sit awkwardly below truncated tab labels separated by `|` dividers. At `768px`, `@container (44px < width <= 64px)` hides titles on active and status tabs (`data-titlebar-tab-title` becomes `visibility: hidden`) while neighbors keep `3–6` clipped characters, creating an illegible puzzle.
- **Sidebar Information Noise (`sidebar-detailed-dark__desktop.png`):** Detailed mode stacks up to three lines per item (`Title + 5m`, `Project + branch`, `This computer`), repeating `"This compu..."` on nearly every row while truncating titles prematurely (`Investigate synchronization ac...`, `Review the keyboard navigati...`). Hover/focus action buttons (`20×20`) also fall well under ergonomic click/touch sizing.
- **Duplicated Empty-Space Bezel:** Wrapping the entire app panel inside an `8px` `#080808` perimeter around a `#141414` `rounded-[10px]` shell wastes screen real estate in full-viewport web usage without serving a desktop-window framing purpose.

### 5.2 Home Screen (`/`, `home/route.tsx`, `projects/view.tsx`, `sessions/view.tsx`)
- **Dual-Personality Routing:** Depending on `projectNavigation()`, `/` renders completely divergent interfaces (`HomeOverview` two-column list vs `ProjectLanding`/`EmptyProjects`).
- **65%+ Dead Canvas & Unaligned Header (`home-populated-dark__desktop.png`):** The left column (`Projects`, `Settings`, `Help`) starts below an empty top-left gap aligning visually with nothing, while the right column sits below a low-contrast `Search sessions` pill with no keyboard shortcut indicator (`/`, `Cmd+K`).
- **Flat Scanability on Session Rows:** Every session row inline-concatenates icon, title, and muted project name (`Review the session location picker opencode`), omitting timestamps, branch/diff deltas, running indicators, and hover quick-actions (`Resume`, `Archive`).
- **Weak Empty, Loading & Offline States (`home-empty-dark__desktop.png`, `home-loading-dark__desktop.png`, `live-root__desktop.png`):** When empty, `"Search sessions"` remains prominently displayed above zero items alongside a floating button mid-screen; loading skeletons use barely perceptible `#1c1c1c` contrast on `#141414`; and disconnected localhost sessions strand first-time users on `"Can't reach this server"` with no command instructions or server switcher.

### 5.3 New Session / Welcome Screen (`/new-session`, `new-session/view.tsx`, `wordmark.tsx`)
- **Unbalanced Floating Anchor (`new-session-dark__desktop.png`):** Content anchors via `absolute inset-x-0 top-[25.375%]` inside `overflow-hidden`, creating ~70% vertical/horizontal dark emptiness, zero recent-work/prompt accelerators, and vertical overflow risk when long prompts or multi-file context cards expand on laptop `1280×800` heights.
- **Low-Contrast Wordmark + Toy Coupling:** The `JoCode` pixel wordmark sits in `#202020` over `#141414` with a bottom mask gradient that makes its lower edge appear faded/smudged, and embeds an interactive SVG mascot/PinBoard/`BrickBreaker` game directly inside a developer's primary entry screen.
- **Cryptic Footer Controls:** Below the composer (`+ New project` or `[O] opencode v` + `[branch] main •`), a tiny unexplained blue dot sits next to the branch name (`main`), while the absolute path aligns far right with excessive empty horizontal separation on desktop and tight margins when no project is selected (`new-session-no-project-dark__desktop.png`).

### 5.4 Active Coding Session, Timeline & Review Split (`session/screen.tsx`, `session-identity-header.tsx`, `message-timeline.tsx`)
- **Weak Header Authority (`session-active-dark__desktop.png`):** Header height is minimal with `14px/530` `<h1>` sitting just `1px` above `13px/440` file-diff card titles. Context metadata (`opencode · modular-session-ui`) sits quietly underneath without copy/path actions, branch status, or context-usage readout.
- **Unpopulated Split-Pane Wasteland (`session-review-terminal-dark__desktop.png`):** Activating the side/review split panel claims 50% of viewport width even when no diffs or terminal panes are open (`720px` of pure `#141414` blackness separated by a hairline border).
- **Flat Card Differentiation & Orphaned Copy Button (`session-active-dark__desktop.png`, `session-streaming-dark__desktop.png`, `session-retry-dark__desktop.png`):** Diff cards, shell cards, and composer all share identical `~1px` faint borders over near-identical dark fills (`#141414`–`#1a1a1a`). A tiny unlabelled copy icon floats solitary below completed assistant turns; `"Thought"` in streaming state lacks dynamic cadence or stop affordance in the preview; and retry/compaction boundaries (`session-retry-dark`) have minimal visual framing.
- **Extreme Column Margins on Wide Displays:** At `1440×900` with the side panel closed, the centered column (`~792px`) leaves ~320px dark gutters on each side; on empty sessions (`session-empty-dark__desktop.png`), ~90% of the viewport sits empty between header and composer.

### 5.5 Composer & Interactive Docks (`composer.tsx`, `editor.tsx`, `composer-docks`, `todo-pill`)
- **Solid White Attachment Boxes (`composer-mixed-dark__desktop.png`):** Image attachments render as bright `#ffffff` rectangular blocks (`~68×44px`) that visually blow out against dark surfaces, paired with tiny `16×16` dismiss hitboxes.
- **Bare Slash Suggestion Popover (`composer-slash-dark__desktop.png`):** Command suggestions render only command names (`/test`, `/review`) without descriptions, argument hints, source tags (built-in vs skill vs MCP), or selection key hints (`Tab` / `Enter`).
- **Control Bar Micro-Styling Overrides (`composer.tsx:230-232`):** The model trigger forces `![font-weight:440]` and inline `height: "28px"` inside the composer row (`+`, `Build v`, `Anthropic / Claude Sonnet 4 v`, `Balanced v`), while the send button toggles cleanly to crisp white when enabled (`session-active-dark`) but remains visually heavy next to muted ghost selectors.
- **Strengths to Retain:** Inline `@path` / `@agent` pills, Permission dock, Question progress dock, and floating Todo/Subagent pills (`session-todo-pill-open__desktop.png`) already demonstrate cohesive spatial grounding when docks appear.

### 5.6 Settings & Configuration (`settings/shell.tsx`, `general.tsx`, `appearance.tsx`, `providers`, `models`, `about.tsx`)
- **Overly Bright Generic Accent (`settings-preferences-dark__desktop.png`):** Switched-on toggles and layout badge checkmarks rely on electric royal blue (`#3b5cf6`) that clashes with the restrained monochrome workspace aesthetic elsewhere in JoCode. The layout picker check badge overlaps the corner of the `Top tabs` preview card awkwardly.
- **Typography & Copy Slips (`live-settings-appearance-dark__desktop.png`, `settings-models-dark__desktop.png`):**
  - `Appearance` mixes British **`"Customise"`** on all four settings rows with US **`"Customize"`** in the header subtitle (`"Customize theme and fonts"`), plus an unframed `"Learn more"` blue link.
  - `Preferences` subtitle reads `"Customize preferences and theme and default behavior"` (repetitive conjunctions + theme is in Appearance, not Preferences).
  - `Models` rows span `728px` horizontally with only a title on the left and a toggle on the right (`settings-models-dark__desktop.png`), wasting space where context window, reasoning/vision capabilities, and pricing belong; provider headers (`<h3>OpenCode Go</h3>`) drop to `13px/440` grey text and retain upstream branding.
- **Visual Row Height Variance (`settings-providers-dark__desktop.png`):** Connected providers omit descriptions (~`48px` rows) while Popular providers include descriptions (~`68px` rows) inside identical card containers, creating uneven rhythm and displaying upstream `OpenCode Go` / `OpenCode Zen` / `OpenCode Console` branding.
- **Long Unchunked Scroll Height (`settings-preferences-dark__desktop.png`):** Preferences stacks `General` and `Timeline` into a `1657px`+ monolithic scroll list (and hides the left sidebar completely into a small top-right dropdown below `768px`).

### 5.7 Model Selector & Provider Connect Modals (`select-dialog.tsx`, `connect/dialog.tsx`)
- **Desktop Flyout Overlap (`model-selector-dark__desktop.png`):** Hovering a model opens a secondary variant popover (`Default / Fast / Thinking / Favorite CTRL F / 200K context`) that floats directly over the `Default >` indicator on the right edge, while critical specs (`200K context · Text, Image, Tools`) remain hidden unless hovered!
- **Dead-End Empty State (`model-selector-empty-dark__desktop.png`):** Searching or having no enabled models shows centered `"No model results"` with zero quick-action button to `"Connect a provider"` or `"Manage models"` — forcing users to notice subtle `24×24` `+` and slider icons in the top-right header.
- **Dialog Header Inconsistency (`connect-provider-picker-dark__desktop.png` vs `connect-provider-apikey-dark__desktop.png`):** Picker uses `13px/440` heading (`Integrations`) with `Connect an integration` subtitle; API Key step shifts to `13px/530` breadcrumb (`Connect > OpenRouter`) and mismatched focus/CTA treatments. `Services` lists mock/plugin items (`Acme Broken`, `Acme CLI`) in Lab alongside core LLM providers without clear separation between AI model providers and MCP/tool integrations.

### 5.8 Server Connect, Automations & Error States (`connect/screen.tsx`, `automations/view.tsx`, `error.tsx`)
- **Connect Server (`connect-server-dark__desktop.png`):** Displays a barely visible `#202020` `JoCode` mark, mixes an upstream `opencode pair` CLI instruction directly into the screen, uses an uneven dark gradient disabled `Connect` button (`Scan QR code` below it looks clickable while primary `Connect` looks murky), and omits any test-connection/local-server status feedback.
- **Automations (`live-automations__desktop.png` + `automations/view.tsx`):** `<h1>Automations</h1>` renders at `13px/530` with no subhead; empty state when disconnected renders only `"No automations yet"` with no onboarding explanation of cron/scheduled coding workflows and no disabled-state tooltip explaining why creation requires an active server. `automations.css:60` uses asymmetric `margin-inline: 28px -4px` to align with Settings.
- **Fatal `ErrorPage` (Audited Statically in `packages/app/src/shell/errors/error.tsx`):** Provides helpful stack details, copy-to-clipboard, and reload controls, but relies on legacy `--surface-*`/`--text-*` fallback tokens (`tokens` split risk if `--v2-*` theme partially fails during fatal error recovery).

---

## 6. Responsive & Accessibility Audit (`1440×900`, `1280×800`, `768×1024`)

### 6.1 Concrete Responsive Breakpoint Defects

1. **`768×1024` Narrow Split-Pane Crush (`session-review-terminal-dark__narrow.png`):**  
   Because JoCode switches from side-by-side panels to single-pane mobile tabs strictly at `max-width: 767px`, a `768px` viewport stays in desktop split mode — dividing `768px` in half to squeeze the entire chat timeline and composer into a **`384px` column** beside a **`384px` empty black review pane**.
2. **`768×1024` Model Flyout Collision (`model-selector-dark__narrow.png`):**  
   Similarly, `ModelSelectorDrawer` only replaces the desktop modal below `767px`. At `768×1024`, the dialog stays full-width (`~680px`) and its hover variant flyout (`right: 0`) opens directly on top of the model rows instead of floating outside or folding inline.
3. **`768×1024` Broken Top-Tab Hiding (`shell-top-tabs-dark__narrow.png`):**  
   `@container (44px < width <= 64px)` hides titles (`visibility: hidden`) only on hovered/active/status tabs while neighboring tabs retain clipped `3–6` character fragments (`Sea`, `Landin`, `Check`), making tab order and active state visually incoherent.
4. **`768×1024` Home Bottom-Bar Stranding (`home-populated-dark__narrow.png`):**  
   The `<=1023px` tablet collapse moves `Projects` into the search pill (smart), yet pairs it with bottom-pinned `Settings` and `Help` across `~650px` of empty black canvas.
5. **`1280×800` Laptop Vertical Squeeze (`new-session-dark__laptop.png`, `settings-preferences-dark__laptop.png`):**  
   `new-session` anchors at `top-[25.375%]` inside an `overflow-hidden` box (`view.tsx:103`), leaving minimal margin above the fold if context cards/attachments grow; Settings flows straight past the `800px` fold into long scrolling (`1657px` content).

### 6.2 Accessibility & Craft Findings

- **Undersized Interactive Hit Targets:** Computed metrics (`metrics.json`) show systemic sub-32px interactive targets across desktop and narrow viewports: `Remove attachment` (`16×16`), `Close tab` (`20×20`), `More options` (`20×20`), `Filter sessions` (`20×20`), `Connect/Manage models` (`24×24`), `New session` (`28×28`), and `Home / Automations` (`36×28`). While compact chrome buttons can visually look `24–28px`, hitboxes at `768×1024` and touch devices need >=`32×32` (desktop) / `40×40` (touch/narrow) interactive targets.
- **Focus & Semantic Landmarks:**
  - Settings routes lack a `<h1>` element (jumping straight to `<h2>` `15px`).
  - Home Overview renders **zero `<h1..h3>` headings (`headings: []`)** across all viewports (`metrics.json`), hurting screen-reader landmark navigation.
  - Several disabled CTAs (`Connect` on `connect-server-dark`) and muted icons (`JoCode` wordmark `#202020`, skeleton rows, muted project labels) drop below comfortable visual contrast for low-brightness displays.
- **CJK Font-Weight Robustness:** Hardcoding Tailwind `font-[440]` / `font-[530]` ignores the variable `--font-weight-regular`/`--font-weight-medium` fallback hooks written in `packages/ui/src/styles/theme.css:635-640`.

---

## 7. Prioritized Problem Backlog

| Priority | Problem Area | Root Cause & Location | Impact |
| :--- | :--- | :--- | :--- |
| **P0 — Critical** | **Dual token system + commented dark `@media` default** | `tokens/theme.css:147-263` vs legacy `theme.css`; fresh web sessions boot light (`live-root`) with conflicting `--v2-*` / legacy variables | Breaks first impression; prevents single source of truth for palette, contrast, and surfaces |
| **P0 — Critical** | **Fragmented, empty entry screens (`Home` + `New Session` + `Offline`)** | Dual `projectNavigation` modes + `top-[25.375%]` static canvas + BrickBreaker/mascot bloat + unguided `"Can't reach this server"` | 65–80% blank space on launch; zero brand authority; poor developer onboarding |
| **P0 — Critical** | **Broken `768px–900px` responsive threshold** | Mobile layout & drawer rules trigger at `<=767px`, breaking `768×1024` session split (`384px` squeeze), model flyout overlap, and top tabs | Severe layout collision on `768×1024` tablets and narrow split desktop windows |
| **P1 — High** | **Collapsed typography scale & unitless letter-spacing tokens** | Invalid unitless `--letter-spacing-tight*`; `.text-12-*` = `13px`; `13px–15px` flat headings (`<h1>` missing on Home/Settings); hardcoded `440/530/640` weights | Weak hierarchy, uneven heading weights across dialogs, CJK font risk |
| **P1 — High** | **Residual upstream OpenCode UI copy & inconsistent accents** | Visible `OpenCode Go/Zen/Console`, `opencode pair`, `"Customise"` vs `"Customize"`, `#3b5cf6` toggles vs `#fab283` accents vs gradient buttons | Undermines cohesive independent JoCode product identity |
| **P1 — High** | **Active Session empty side-pane & flat hierarchy** | `SessionScreenView` reserves 50% width for empty review/terminal panel; `14px` header; flat borders; no empty-session workspace starters | Wastes 50% of screen when unpopulated; tool outputs & diffs blend together |
| **P2 — Medium** | **Modal & Composer rough edges** | Solid `#ffffff` image attachment thumbnails; bare `/command` menu; model metadata hidden on hover; empty selector has no CTA; `16×16`–`24×24` hit targets | Hurts daily coding velocity, scannability, and keyboard/touch ergonomics |
| **P2 — Medium** | **Multiplexed titlebar/sidebar navigation & noisy rows** | 4+ layout flags (`top/side/inbox/prototype`), clipped top tabs, repeated `"This computer"` metadata line in sidebar rows | High cognitive overhead and broken horizontal tab truncation |
| **P3 — Low** | **Visual polish inconsistencies in Settings & Automations** | Uneven provider row heights, monolithic `1657px` Preferences list, protruding corner checkmark on layout card, `margin-block: -3.5px` / `margin-inline: -4px` CSS hacks | Reduces perception of software precision and complicates maintenance |
