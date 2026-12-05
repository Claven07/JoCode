# JoCode — UI/UX Redesign Blueprint

**Goal:** Transform JoCode from an inherited multi-mode fork into an unmistakable, calm, developer-first AI coding environment with precision typography, disciplined visual hierarchy, dark-first craftsmanship, and reliable responsive ergonomics across `1440×900`, `1280×800`, and `768×1024`+ viewports.  
**Design Constraints:** Preserve all underlying runtime behavior, SolidJS architecture, theme switching functionality (`System` / `Dark` / `Light` + bundled themes), internal `@opencode/*` identifiers, and upstream MIT/contributor attribution.

---

## 1. Visual Direction & JoCode Identity

### 1.1 Aesthetic Thesis: *Precision Obsidian Instrument*
JoCode should feel like an instrument built for engineers reading diffs and steering autonomous tools — closer to **Zed, Linear, and Raycast** than a glossy SaaS dashboard or chatbot wrapper.

- **Quiet Chrome, Loud Code:** Application borders, toolbars, and sidebars recede into deep neutral ink (`#09090B` / `#101013`), letting syntax-highlighted diffs, terminal output, inline `@path` symbols, and agent verification checkpoints command immediate attention.
- **No Generic AI Clichés:** Strictly prohibit aurora/purple radial backgrounds, glowing gradient cards, decorative telemetry sparklines, multi-row badge soup, or heavy drop shadows around every flat section.
- **Purposeful JoCode Identity:**
  - Promote the geometric JoCode pixel **Mark** into a crisp `18×18` / `24×24` structural signature (header bar, Server Connect hero, About, empty-state anchors) instead of a faint `#202020` blurred giant background watermark.
  - Decouple playful distractions: move the ~1,200-line SVG mascot/PinBoard/BrickBreaker game (`packages/app/src/new-session/wordmark.tsx`) off the core entry flow into an optional About/Command easter egg (`/arcade`), keeping workspace startup fast and uncluttered.
  - Audit user-facing leftover copy (`OpenCode Go`, `OpenCode Zen`, `OpenCode Console`, `opencode pair`, `"OpenCode Lab"`): update UI/CLI strings that refer to the JoCode client itself (and distinguish actual external upstream hosted gateway brands where applicable) while keeping internal `@opencode/*` code identifiers and full MIT/contributor notices intact in `settings/about/about.tsx`.

---

## 2. Unified Color System, Surfaces & Theme Architecture

### 2.1 Consolidate Dual Tokens into One Source of Truth
1. **Alias Legacy Tokens onto `--v2-*`:** Update `packages/ui/src/styles/theme.css` so legacy variables (`--background-base`, `--surface-base`, `--surface-raised-base`, `--text-strong`, `--text-weak`, `--surface-brand-base`, etc.) resolve directly to `--v2-*` semantic tokens (or theme JSON overrides from `@opencode/ui/theme/context.tsx`). Remove competing raw hex values and `:root body` specificity escalation hacks (`index.css:571`, `basic-tool.css:360`, `markdown.css:646`).
2. **Fix Default Dark-First Behavior Without Breaking Light/Custom Themes:**
   - Restore `@media (prefers-color-scheme: dark)` in `packages/ui/src/styles/tokens/theme.css` **and** set initial client fallback preference when unset to `"dark"` (with full `System`, `Dark`, and `Light` parity preserved in `Settings > Appearance` and `oc-2.json` / 46+ bundled themes).

### 2.2 Precision Neutral & Accent Token Palette

Instead of bright electric SaaS blue (`#3b5cf6`) toggles clashing with warm peach (`#fab283`) mention pills and white pill CTAs, adopt **Monochrome Chalk Ink CTAs + Muted Cobalt-Slate Focus + Crisp Code Semantics**:

| Token Role | Dark Default (`data-color-scheme="dark"`) | Light Mode (`data-color-scheme="light"`) | Usage Rule |
| :--- | :--- | :--- | :--- |
| `--v2-background-bg-deep` | `#09090B` | `#F4F4F5` | Root app backdrop, inactive chrome recess |
| `--v2-background-bg-base` | `#101013` | `#FFFFFF` | Primary workspace canvas (session, home, settings) |
| `--v2-background-bg-layer-01` | `#151519` | `#FAFAFA` | Composer fill, sidebar active hover, code/shell cards |
| `--v2-background-bg-layer-02` | `#1B1B21` | `#F1F2F4` | Active sidebar item, command popover, hover chip |
| `--v2-background-bg-layer-03` | `#23232B` | `#E6E8EC` | Modal surface border highlights, active pill press |
| `--v2-border-border-muted` | `rgba(255, 255, 255, 0.06)` | `rgba(0, 0, 0, 0.07)` | Structural hairline dividers (split panes, tool headers) |
| `--v2-border-border-strong` | `rgba(255, 255, 255, 0.12)` | `rgba(0, 0, 0, 0.14)` | Focused containers, composer edge, dialog boundary |
| `--v2-text-text-base` | `#F4F4F6` | `#141417` | Primary headings, active response prose, selected items |
| `--v2-text-text-muted` | `#A0A4B0` | `#52555E` | Secondary metadata, descriptions, inactive sidebar items |
| `--v2-text-text-faint` | `#6A6F7D` | `#848996` | Timestamps, keyboard hints (`Cmd+K`), inline line numbers |
| `--v2-accent-ink-bg` / `fg` | `#F4F4F6` / `#09090B` | `#141417` / `#FFFFFF` | Primary Submit, Continue, Allow Once, Primary CTA buttons |
| `--v2-accent-focus` | `#7AA2F7` | `#2F5AF3` | Keyboard `:focus-visible` ring (`2px`), active indicator bar |
| `--v2-accent-control` | `#E2E4EB` (switch track `#3F4452`->`#F4F4F6` knob `#09090B`) | `#18181B` | High-craft monochrome switches & checked radio indicators (replaces loud `#3b5cf6` toggles) |
| `--v2-mention-file` | `#7DD3FC` (`rgba(56,189,248,0.12)`) | `#0369A1` | `@file/path` context chips (replacing orphan orange `#fab283`) |
| `--v2-mention-agent` | `#C4B5FD` (`rgba(167,139,250,0.12)`) | `#6D28D9` | `@agent` / `@skill` chips |
| `--v2-semantic-success` | `#3FB950` (`rgba(63,185,80,0.14)`) | `#1A7F37` | Diff additions, passed checks, connected server status |
| `--v2-semantic-danger` | `#F85149` (`rgba(248,81,73,0.14)`) | `#CF222E` | Diff deletions, failed shell runs, deny/destructive actions |
| `--v2-semantic-warn` | `#D29922` (`rgba(210,153,34,0.14)`) | `#9A6700` | Pending permissions, dirty branch dot, attention status |

---

## 3. Typography & Spacing Scale

### 3.1 Repair Broken Typography Primitives
- **Fix Invalid Unitless Tracking (`packages/ui/src/styles/theme.css:20-21`):** Replace unitless floats with explicit `em` tokens:
  - `--letter-spacing-tight: -0.01em`
  - `--letter-spacing-tightest: -0.025em`
- **Eliminate Misleading `.text-12-*` Classes (`utilities.css:21-47`):** Reserve `.text-12-*` strictly for `12px / 16px` micro UI/metadata and define `.text-13-*` explicitly for `13px / 18px` dense interface copy.
- **Standardize Four Weights:** Replace `440 / 500 / 530 / 540 / 560 / 600 / 640 / 670` scatter with four CSS variable tokens mapped for both `Inter` and CJK system fallback integrity:
  - `--font-weight-regular: 400`
  - `--font-weight-medium: 500`
  - `--font-weight-semibold: 600`
  - `--font-weight-bold: 700`

### 3.2 Explicit Semantic Type Scale

| Role | Size / Line Height | Weight | Tracking | Where Applied |
| :--- | :--- | :--- | :--- | :--- |
| **Display / Hero** | `24px / 30px` | `600` | `-0.025em` | Home Launchpad headline, Server Connect title (`<h1>`) |
| **Page Title** | `20px / 28px` | `600` | `-0.02em` | Settings section title (`<h1>`), Automations title (`<h1>`) |
| **Header / Dialog Title** | `15px / 22px` | `600` | `-0.01em` | Active Session top bar `<h1>`, unified Modal/Dialog `<h2>` headers |
| **Section Title** | `13px / 18px` | `600` | `-0.005em` | Settings groups, Provider groups, Date headers (`Today`, `Yesterday`) |
| **Conversation Prose** | `14px / 22px` | `400` | `0` | Assistant markdown responses, user prompt bubbles, docs (`max-w-[70ch]`) |
| **Dense UI / Controls** | `13px / 18px` | `400` / `500` | `0` | Sidebar items, Composer buttons, Settings descriptions, Model rows |
| **Micro Meta / Keycaps** | `12px / 16px` | `500` | `0.01em` | `tabular-nums` relative timestamps (`5m`), diff counts (`+12 -4`), `kbd` caps |
| **Code / Diff / Terminal** | `13px / 20px` | `400` | `0` | `OpenMono` monospace blocks, inline paths, shell stdout, CLI pairing snippet |

### 3.3 Spatial Grid & Anti-Hack Rules
- Enforce an **8px baseline / 4px micro grid** (`4, 8, 12, 16, 20, 24, 32, 48px`).
- Remove `margin-block: -3.5px` (`settings.css:881`), `margin-inline: 28px -4px` (`automations.css:60`), `top-[25.375%]` (`new-session/view.tsx:103`), and inline `height: "28px"` / `![font-weight:440]` (`composer.tsx:230-232`).
- Remove desktop `8px` outer window gutter (`--shell-*-inset`) when rendering inside browser web viewports so panels sit flush edge-to-edge divided by clean `1px` hairlines (`--shell-inset: 0px` web default, keeping desktop native inset only where macOS/Windows traffic-light titlebars require padding).

---

## 4. Component Principles & Unified Controls

### 4.1 Four-Variant Button Matrix

Every CTA, toolbar toggle, and modal footer aligns to **one** component contract:

1. **Primary Ink (`variant="primary"`):** Solid `#F4F4F6` background / `#09090B` text (`#141417` / `#FFFFFF` light). Used exclusively for highest-priority commit actions: `Send`, `Continue`, `Connect` (when enabled), `Allow once`, `Save`. Disabled state drops cleanly to muted `rgba(255,255,255,0.08)` with `rgba(255,255,255,0.34)` text — never muddy dark vertical gradients.
2. **Secondary Surface (`variant="secondary"`):** `--v2-background-bg-layer-02` fill + `1px solid --v2-border-border-strong`. Used for `Allow always`, `Scan QR code`, `New session`, `New automation`.
3. **Ghost / Quiet (`variant="ghost"`):** Transparent at rest, `--v2-background-bg-layer-02` on hover. Used for toolbar icons, sidebar utilities, `Cancel` / `Dismiss`.
4. **Danger (`variant="danger"`):** Subtle crimson surface (`rgba(248,81,73,0.12)` + `#F85149` text) or solid `#DC2626` inside destructive confirmation dialogs.

**Sizing & Hit Targets:**
- Visual button heights standardize on **`28px` (dense inline composer/card header), `32px` (toolbar & settings row), `36px` (dialog & form CTA)**.
- Any compact visual icon (`16px`–`24px`, such as `Close tab`, `Remove attachment`, `Filter`, `More`) expands its clickable hitbox via negative/padding wrapper or `min-w-[32px] min-h-[32px]` (`40×40` on `<=900px` / coarse pointer) so mouse & tablet touch interaction feels effortless.

### 4.2 Controls, Attachments & Motion Discipline
- **Switches & Layout Cards:** Replace bright royal blue `#3b5cf6` toggles with crisp monochrome contrast (`--v2-accent-control`), and move the `Interface layout` active indicator cleanly inside the top-right corner badge slot of each preview tile (`inset-2`) rather than overlapping outside the card corner.
- **Image Attachment Tiles (`composer`):** Render attached images inside a `48×48` or `68×44` rounded `6px` frame with a dark micro-checkerboard background and `1px solid --v2-border-border-strong` so white or transparent screenshots (`composer-mixed-dark`) never blow out into glaring `#ffffff` rectangles.
- **Motion Craft:** Zero bouncy springs on UI chrome. Popovers, slash menus, and side drawers transition over **`150ms–180ms` using `cubic-bezier(0.22, 1, 0.36, 1)`** anchored from trigger origin, tactile press settles at `transform: scale(0.985)` (`90ms`), and `prefers-reduced-motion` (`Reduce motion`) disables transforms while preserving instant opacity fades.

---

## 5. Navigation & Responsive Layout Architecture

### 5.1 Collapse Four Competing Nav Modes into Two
Retire the fractured `navigationPrototype` / `newNavigation` / `projectNavigation` / overlapping `tabGroups` top-strip permutations (`titlebar.tsx` + `shell.tsx`) in favor of two disciplined navigation patterns:

1. **Workspace Sidebar Mode (Default Desktop & Laptop `>=960px`):**
   - Single `260px` collapsible left rail (`180px–340px` user-resizable) separated by a `1px` `--v2-border-border-muted` border.
   - **Header Row (`48px`):** JoCode Mark + Workspace/Project selector (`v`) + quick `[+]` New Session button (`Cmd+N`).
   - **Search Trigger (`Cmd+K`):** Clean keyboard pill (`Search sessions & commands...  ⌘K`) opening a unified command palette rather than inline duplicated search inputs.
   - **Pinned & Live Queue:** Active/Running/Needs-Approval sessions surface at the top with semantic dot indicators (no repeated `This computer` subtitle on every row — host machine moves once into the workspace selector pill!).
   - **Recent Sessions:** Scannable **single-line** (default) rows: `[Status/Project dot] Title ... 5m` (12px tabular timestamp right-aligned), keeping detailed branch preview strictly as hover/optional secondary line without server-name duplication.
   - **Pinned Footer (`44px`):** Direct links for `Automations`, `Settings`, and a compact live server health dot (`localhost:4096 · Connected` or `Offline · Click to pair`).
2. **Focused Breadcrumb Mode (Zen / Top Navigation Option):**
   - Replaces horizontal multi-tab text truncation (`Restore w | O | D Sea | W Landin`) with a clean **`44px` single breadcrumb header**: `[Sidebar toggle]  JoCode / [Project] / [Active Session Dropdown v]   [New Session +]` — guaranteeing zero clipped 3-letter stubs at any viewport width while retaining quick session switching via `⌘K` or dropdown.

### 5.2 Unified Responsive Breakpoints (Fixing the `768px` Trap)

| Breakpoint | Behavior | What It Solves |
| :--- | :--- | :--- |
| **`>=1024px` (Desktop & Laptop)** | Persistent collapsible `260px` left sidebar; Session split review pane opens at `44%–50%` width **only when active artifacts/diffs/terminal tabs exist** (`>=420px` min panel width) | Prevents dead 50% empty panels; maximizes conversation & code reading width |
| **`768px – 1023px` (Narrow / Tablet)** | Sidebar switches cleanly to overlay drawer (`⌘B` / top-left trigger); **Session switches to Segmented View Toggle (`Chat` \| `Changes` \| `Terminal`) at `<=900px`**; Model selector folds variant options inline via chevron accordion | **Eliminates** `384px` crushed session split (`session-review-terminal-dark__narrow`), **eliminates** overlapping model flyout (`model-selector-dark__narrow`), and removes stranded bottom Settings/Help footer (`home-populated-dark__narrow`) |
| **`<=767px` (Mobile)** | Full-width composer & sticky compact `48px` header; mobile bottom-sheet pickers for models, worktrees, and projects; `40×40` coarse pointer hit areas | Clean single-handed ergonomics with zero edge clipping |

---

## 6. Screen-by-Screen Redesign Plan

### 6.1 Home Screen (`/` — *JoCode Launchpad*) — **Priority 1 Screen**
- **Current Problem:** Splits launch flows awkwardly between an empty 2-column directory page (`home-populated-dark`), a separate toy-laden `/new-session` void, and an unguided offline screen (`live-root`).
- **Redesign:** Transform `/` into a single focused **JoCode Launchpad** (`max-w-[820px]` centered cleanly inside the workspace):
  1. **Compact Identity & Context Header:** Small crisp `JoCode` geometric mark + active Project/Git Worktree selector (`opencode · main` + branch status tooltip) + Server health pill (`Connected` / `Offline: Start local daemon`).
  2. **Immediate Inline Composer Hero:** Embedded `Composer` right on Home (eliminating the extra hop to `/new-session` just to start typing) + 3 concise contextual starter actions below it (e.g., `Inspect uncommitted changes`, `Run & fix failing tests`, `Review recent PR`) generated from repo context or recent templates — **no sprawling card grid**.
  3. **Compact Recent Sessions List (`Today` / `This Week`):** Clean tabular list directly beneath with single-line rows (`Title`, `Project / Branch chip`, `Relative timestamp`, `Diff summary +14 -3` when present) and inline `Search / ⌘K` filter.
  4. **Clear Offline / First-Run Banner (Replacing Dead Inline Text):** When `127.0.0.1:4096` is unreachable (`live-root`), display a compact actionable connection bar inside Launchpad with exact copyable command (`jocode serve`), `Retry` (`secondary`), and `Connect Remote Server` (`primary`) — never stranding users on `"Can't reach this server"` alone.

### 6.2 New Session Route (`/new-session`)
- **Redesign:** Align `/new-session` directly with Launchpad composer proportions (for tabs opened via `⌘N`), using flex centering (`min-h-full justify-center` with safe vertical padding instead of `absolute top-[25.375%]` clipping risk on `1280×800` laptops), crisp `24×24` JoCode emblem + concise session subtitle (`Start a task in <project>`), clean `Project · Branch / Isolated Worktree` selector bar below composer, and zero BrickBreaker/critter DOM overhead.

### 6.3 Active Coding Session Workspace (`/server/:serverKey/session/:id`)
- **Header Upgrade (`48px`):** Promote session title `<h1>` to `15px / 600` (`#F4F4F6`), tighten breadcrumb subtitle (`opencode · modular-session-ui` with click-to-switch worktree & copy-path action), add compact status/context badge (`42K / 200K tokens`), and keep a consistent single `Toggle Panel` + `More (...)` action cluster (excluding Lab-only `Reset` from production framing).
- **Smart Collapsible Review/Terminal Panel:** Never render a 50% empty dark void (`session-review-terminal-dark`). Keep the side panel collapsed by default unless diffs, edited files, or an active terminal exist — or render an explicit compact empty card (`"No modified files yet — open Terminal"`). Below `900px`, promote a segmented pill switcher (`Conversation` | `Diffs (N)` | `Terminal`) directly in the session header.
- **Timeline Visual Rhythm & Diff Craft:**
  - Differentiate surfaces cleanly: remove heavy outer boxes around user bubbles (subtle `#1A1A20` fill), elevate tool/code/shell blocks (`#141418` with `1px rgba(255,255,255,0.06)` header bar showing icon, tool path, `+N -M` tabular badge, and quick `Open in Review` icon), and tuck assistant turn actions (`Copy`, `Retry`, `Branch from here`) into a subtle horizontal micro-toolbar on hover/last-turn rather than a lonely floating icon.
  - Empty Session State: Show the session's bound Project, Branch, Model, and 3 compact context shortcuts instead of a 90% black void (`session-empty-dark`).
  - Streaming State: Add a crisp pulsing `Generating... · Esc to stop` indicator in the composer / footer alongside a high-contrast `Stop` (`square`) button replacing `Send`.

### 6.4 Composer, Slash Menu & Docks
- **Composer Polish:** Normalize footer chip order (`[+ Attach] [Agent v] [Provider / Model v] [Reasoning/Variant v] ... [Token/Cost hint] [Send ↑]`), replace `28px` inline CSS overrides with token sizes, apply subtle dark checkerboard + border to image thumbnails, and add **descriptions + category tags (`Command` / `Skill` / `Workflow`) + keycap (`Tab`)** to the `/command` popover (`composer-slash-dark`).
- **Keep Strong Docks Consistent:** Preserve `PermissionRequest` and `QuestionRequest` structure while adding concise keyboard shortcut badges (`Esc Deny`, `⌘↵ Allow once`) on Permission actions matching Question's `1 / 2 / 3` polish.

### 6.5 Settings & Configuration (`/settings`)
- **Fix Heading & Copy Hygiene immediately:**
  - Promote tab heading from `<h2>` (`15px`) to semantic `<h1>` (`20px / 600`), keep section `<h2>` (`13px / 600`), and standardize model provider group headers (`13px / 500`, left-aligned collapsible row with enabled count pill e.g. `2 / 5 active`).
  - Fix copy inconsistencies cleanly: unify US spelling **`"Customize"`** across all rows in `Appearance`, trim `"Customize preferences and theme and default behavior"` -> `"Manage general workspace preferences and agent defaults"`, and rebrand user-facing `"OpenCode Go/Zen/Console/Free"` strings per JoCode catalog naming (preserving attribution strictly in `About`).
- **Compact Sub-Grouping & Visual Balance:**
  - Split massive `Preferences` (`1657px`) into scannable collapsible cards (`Workspace`, `Agent & Composer`, `Timeline & Diffs`) so above-the-fold `1440×900` & `1280×800` laptops show complete logical sections without endless scrolling.
  - Standardize `Providers` row geometry so Connected & Popular rows share consistent `56px` two-line alignment, monochrome status pills (`Connected · Work account`), and unified secondary `+ Connect` triggers.
  - Enrich `Models` rows with concise right-side spec chips (`200K · Vision · Tools`) before the monochrome switch, turning dead `600px` empty bars into scannable technical specs.

### 6.6 Model Selector & Provider Connect Modals
- **Eliminate Desktop/Narrow Flyout Collisions:** Replace hover-only floating side menus (`model-selector-dark__narrow`) with **inline expandable variant chips or a clean bottom-pinned detail footer inside the single dialog frame**: selecting or keyboard-focusing a model displays `[Default | Fast | Thinking]` pills + `Favorite ★` (`Ctrl+F`) + `OpenCode/Provider · 200K · Tools` cleanly without overlapping modal rows at `768px` or desktop.
- **Actionable Empty State (`model-selector-empty-dark`):** Inside `"No models found"`, add clear `[Connect a provider]` primary CTA + `[Manage visible models]` secondary CTA.
- **Unify Dialog Typography (`connect-provider-*`):** Apply identical `15px / 600` header framing across Picker and API Key steps, separating **AI Model Providers** from **Tools & Integrations**.

### 6.7 Automations, Connect Server & Error Boundary
- **Connect Server (`connect/screen.tsx`):** Surface crisp `24×24` JoCode emblem + `24px / 600` title, replace `opencode pair` CLI copy with JoCode CLI snippet (`jocode pair`), replace the gradient disabled `Connect` button with the unified Primary Ink disabled spec, and surface inline server connection test status (`Testing localhost:4096...`).
- **Automations (`automations/route.tsx`, `view.tsx`):** Promote header `<h1>` to `20px / 600`, enrich empty state with a brief 2-line explanation (`"Schedule recurring agent tasks across repositories — daily PR summaries, nightly test runs, or dependency checks"`) + visible `[New automation]` button with helpful disabled tooltip if offline rather than vanishing silently (`live-automations`).
- **Fatal Error Boundary (`shell/errors/error.tsx`):** Rebind CSS variables strictly to `--v2-*` tokens with static fallback hex values (`#09090B` / `#F4F4F6`) so theme-loading failures still render a cohesive obsidian recovery screen.

---

## 7. Recommended Implementation Order

| Phase | Scope | Why This Sequence |
| :--- | :--- | :--- |
| **Phase 2 — Foundation & Copy Cleanup** | Token consolidation (`theme.css` / `tokens/theme.css`), default dark-first `@media` restore, typography scale (`text-12`/`text-13` + unitless tracking fix + 4 weights), button matrix, branding/copy cleanup (`Customize`, `JoCode` provider/CLI strings while keeping MIT/About attribution) | Fixes `live-root` light flash and typography/accent drift across every screen simultaneously with zero layout rewrite risk |
| **Phase 3 — Shell & Navigation Simplification** | Consolidate 4 nav modes into Collapsible `260px` Sidebar + Focused Breadcrumb Topbar; remove web `8px` outer bezel; enforce `<=900px` drawer/single-pane threshold | Stops horizontal tab truncation (`shell-top-tabs`) and prepares clean full-viewport framing for all routes |
| **Phase 4 — First Screen Redesign: Home Launchpad (`/`) + `/new-session`** | Build unified Launchpad (`JoCode` mark, inline Composer, Repo/Branch selector, Project quick-switch, scannable single-line recent sessions, actionable Offline banner); streamline `/new-session` & remove toy game coupling | Immediately elevates JoCode's first impression, removes 70% dead voids on launch, and proves out the new typographic/composer hierarchy |
| **Phase 5 — Active Coding Session Workspace** | Smart collapsible review/terminal panel (no empty 50% void), `<=900px` header segmented switcher, `15px` session header, elevated tool/diff cards, attachment checkerboards, richer `/command` menu | Improves core engineering daily UX and fixes severe `768×1024` split-pane crushes |
| **Phase 6 — Modals, Settings, Automations & Responsive QA** | Inline variant pills inside Model Selector (`no flyout overlap`), unified Connect Provider headers, `Settings` heading/card hierarchy + model spec pills, `Automations` onboarding, Playwright visual regression sweep (`1440×900`, `1280×800`, `768×1024`) | Closes every secondary configuration, edge-state, and accessibility (`>=32px` targets) gap cleanly |
