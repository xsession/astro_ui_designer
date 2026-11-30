# 2.25 Functionality, Layout & UX Audit — Findings and Fix Plan

Audit date: 2026-11-30 · Build: 2.24.0 runtime + 2.25 Universal Modern Theme (uncommitted)

## How this was audited

| Pass | Method | Coverage |
|---|---|---|
| Command sweep | Ran the palette commands through `AstroUIDesigner.executeCommand` in the live app, with `alert/confirm/prompt` stubbed and errors captured. Each mutating command ran on a fresh copy of the sample project, and the before/after model was diffed | 109 commands: 67 actions + 42 panel openers. 5 actions were skipped because they need a native file/folder picker or start a download (Open, Export ZIP, Import/Open/Rescan workspace) |
| Panel sweep | Rendered every relocatable dock panel once with a leaf node selected and once with the page root selected | 42 panels × 2 |
| Mode sweep | Design, Prototype, Split, Code, Preview, Simulate, Lab | 7 modes |
| Injection probe | Loaded a project whose project, page, node, text and component names were `<img onerror>` payloads, then rendered every panel, mode, menu and the command palette | **0 hits**: escaping holds |
| Layout | Measured toolbar and tab-strip overflow and checked what is reachable at 1440, 1280 and 1024 px, in both themes | 3 widths |
| Keyboard / a11y | Menu focus, arrow keys, Escape, dialog roles | menubar, modals |
| Code review | Local server API, mutation/undo pipeline, tooltip CSS interaction, workspace client calls, tests | `launch-designer.mjs`, `app.js`, `functional-workbenches.js`, `styles.css`, `tests/` |

What passed: every action except Group works, 41 of 42 panels render, undo restores exactly, Escape closes dialogs, breakpoints refresh on project load, there are no HTML-injection paths, and all 39 suites plus the visual smoke test pass.

---

## Status (2.25.0)

| Item | Status |
|---|---|
| P0-1 … P0-4 | ✅ Fixed (Phase 1). Covered by `ui-hardening` and `server-security` tests |
| P1-1 … P1-6 | ✅ Fixed (Phase 2) |
| P2-5 (versions), P2-6 (unload guard), P2-8 (bottom dock persistence), P2-11 (align on flow) | ✅ Fixed early as part of Phases 1–2 |
| P2-1 … P2-4, P2-7, P2-9 (Phase 3: menubar, Sync hub, mode keys, document title, auto-fit) | ✅ Fixed |
| New finding during Phase 3: the artboard shrank as a flex item, so it wasn't laid out at the true breakpoint width | ✅ Fixed (`.artboard{flex:none}` + zoom compensation) |
| P2-10 panel overload | ◐ Grouped, searchable overflow list. Group separators inside the strips themselves not done |
| P3-1 palette counts, P3-2 New button, P3-3 Round-trip theming | ✅ Fixed |
| P3-4 undo memory | ◐ Byte cap and merged steps shipped in 2.26 |
| P3-5 node badge vs ruler | ⏳ Open |
| Phase 4: 4.1 start screen, 4.2 floating toolbar, 4.3 inspector header and scrubbing, 4.4 Layers, 4.6 Undo toasts, 4.7 History, 4.8 themes, 4.9 palette prefixes, 4.10 density | ✅ Shipped in 2.26.0 |
| 4.3 remaining: visual pickers for flex/grid, unit dropdowns, token pickers | ⏳ Open |
| 4.7 remaining: structural diffs instead of full snapshots (now byte-capped and merged instead) | ⏳ Open |
| CDP browser suites | ⚠️ Pre-existing: `tests/cdp-harness.mjs` doesn't map `functional-workbenches`, `dock-layout`, `layout-interaction`, `ui-dialogs` etc. as blob modules, and calls API methods (`reset`, `insert`) that no longer exist. Rebuild it to load the app from the real server URL instead |

---

## Findings

Severity: **P0** = data loss, security hole or crash · **P1** = feature unreachable or broken workflow · **P2** = confusing or inconsistent · **P3** = polish.

### P0 — must fix first

| # | Finding | Evidence / root cause |
|---|---|---|
| P0-1 | **Opening Layout Tools always crashes**, and once it is the active bottom tab, every `renderAll()` crashes, project loads included. The broken active tab is saved in `astro-ui-designer-dock-layout-v1`, so it comes back after a reload as soon as the bottom dock is expanded. | `functional-workbenches.js:144` calls `ensureManualLayoutProject(state.project).manualLayout.settings`, but `ensureManualLayoutProject()` (`manual-layout.js:10-16`) already **returns `project.manualLayout`**. The result is `undefined.settings`. |
| P0-2 | **Group deletes the selected nodes** when they are flow siblings (badge + heading → 34 nodes become 32). An error alert is shown, but the nodes stay deleted until Undo. | `groupSelection()` (`app.js:119`) removes the nodes from `parent.children` **before** calling `writeGeometry()`. `writeGeometry()` then calls `findParent(root(), node.id)`, gets `null`, and `flowDragParentStyle(null)` throws. |
| P0-3 | **Mutations are not transactional.** If any `mutate()` callback throws, the project is left half-changed and the error is only shown as an alert. P0-2 is one case of this. | `mutate()` = `checkpoint(); fn(); …` has no try/rollback. |
| P0-4 | **Cross-site requests to the local API.** Any web page opened while the designer runs can call it. A `text/plain` POST needs no preflight, so a page can open `$HOME` as the workspace (`/api/workspace/open`), write any file under it (`/api/workspace/write`, e.g. a shell rc file), run `npm run dev` (`/api/preview/start`) or commit with git. DNS rebinding works too, because the `Host` header isn't checked. | `launch-designer.mjs` `handleApi`: no `Origin`/`Host`/`Content-Type` check and no session token, and `body()` runs `JSON.parse` on any content type. `safeRoot()` accepts any existing directory. |

### P1 — broken or unreachable

| # | Finding | Evidence |
|---|---|---|
| P1-1 | **Toolbar commands go off-screen below about 1150 px.** At 1024 px, Tools ▸ (Workspace, Live Loop, Live Preview, Dock Layout, Panels, Focus, Guide), ⌘ and **Export** are unreachable. | `.toolbar{overflow:visible}` (2.20 layer) overrides `overflow-x:auto`, so the hidden items can't even be scrolled to. |
| P1-2 | **Tab strips hide most tabs without any sign.** Visible at 1280 px: left 3/5, right **4/10**, bottom 16/27. At 1024 px: bottom 12/27. | `scrollbar-width:none` + `::-webkit-scrollbar{display:none}` on `.dock-tabs/.bottom-tabs`, and no overflow affordance. |
| P1-3 | **The expanded bottom dock squeezes its own content.** The toggle button takes the 1fr grid row: rows are `27px 124px 58px`, so Problems gets 58 px and a 124 px gap sits above it. | `[data-designer-tooltip]{position:relative}` (tooltips layer) comes later in the file than `.bottom-toggle{position:absolute}` with the same specificity, so the button falls back into the grid flow. |
| P1-4 | **Native blocking dialogs**: 26 `alert`, 6 `confirm`, 28 `prompt`. Page create/edit, page delete and error reporting all use them. They block the UI and can't be themed or reached by keyboard. Inside VS Code webviews, `prompt()` is **disabled**, so Create/Edit Page silently does nothing there. | `grep` counts. Sweep: `page.new` / `page.edit` rely on `prompt()`. |
| P1-5 | **Unneeded API calls** while no workspace is open: `git/status` and `roundtrip/watch/stop` return 400 on load, which fills the console with errors. | Network log after reload. |
| P1-6 | **Leaving Live mode doesn't stop the preview server.** Only the Live Preview toggle stops it, so switching modes leaves an `npm run dev` process running. | `setMode()` never calls `stopPreview()`. |

### P2 — illogical placement and inconsistency

| # | Finding | Evidence |
|---|---|---|
| P2-1 | **Page commands appear in three menus** (File, "Form", Project), and the **"Form" menu** (a Qt Designer leftover) holds page commands plus "Open Palette/Components". | `MENU_COMMANDS` (`app.js:339`) |
| P2-2 | **Source and sync features are spread over 9 entry points**: toolbar *Import*, toolbar *Round-trip*, Tools ▸ *Workspace / Live Loop / Live Preview*, File ▸ Import, Project ▸ Import/Open/Rescan, Build ▸ Round-trip Studio, the Round-trip bottom tab, plus the Sources tab. There is no single "connected to source" status. | HTML + `MENU_COMMANDS` |
| P2-3 | **Mode hotkeys don't follow the toolbar order**, and **Prototype has no command or hotkey.** Toolbar: Design, Prototype, Split, Code, Preview, Simulate, Lab. Keys: F2 Design, F3 Split, F4 Code, F5 Preview, **F6 Lab, F7 Simulate**. | `commandDefinitions()` |
| P2-4 | **Edit menu vs toolbar Edit dropdown:** Flip, Lock and Forward/Backward are only in the palette. The View menu is missing Prototype, Zoom, Focus and Panel Navigator. | `MENU_COMMANDS` |
| P2-5 | **Three different version strings:** header "2.20 Reference Projects", launcher log "2.20 Draw.io…", About/API "2.24.0". The About box is an `alert()`. | `index.html`, `launch-designer.mjs:70`, `app.js:348` |
| P2-6 | **The document title is static** ("Astro UI Designer Pro"). It shows no project, page or unsaved state, and there is **no `beforeunload` guard**: closing the tab with unsaved changes loses them (recovery snapshot only). | `document.title`; `grep beforeunload` = 0 |
| P2-7 | **The canvas isn't fitted on load or resize.** At 1024 px, the Desktop 1280 artboard is cropped at 100 %, and the user has to find "Fit". | screenshot at 1024 |
| P2-8 | **Bottom dock expanded/minimized isn't saved** (always starts minimized), while the active bottom tab *is* saved (this is how P0-1 comes back). | `state.bottomExpanded` not in localStorage |
| P2-9 | **Menus aren't keyboard menus**: opening a menu doesn't focus it, arrow keys do nothing, hovering doesn't switch between open menus, and there's no `role="menu"`. Dialogs have no `role="dialog"`/`aria-modal`, no focus trap, and don't return focus afterwards. | keyboard probe |
| P2-10 | **Panel overload.** The right dock has 10 tabs (Properties, Layout, Actions, Bindings, Code, States, Data, Effects, Composition, Story) and the bottom dock 27 flat tabs, with no grouping in the strip. | DOM count |
| P2-11 | **Align/Distribute on flow children** writes `left/top` into styles that are still in flow, so the values have no visible effect and become stale geometry. | diff: `alignLeft` adds `left:0px, top:5px` to flex children |

### P3 — polish

| # | Finding |
|---|---|
| P3-1 | The palette category heading glues its count to the label ("LAYOUT9"). It needs a count badge. |
| P3-2 | `#new-btn{display:none}` hides **New** from the toolbar, so New is only in File. Show it again or drop it on purpose. |
| P3-3 | Round-trip Studio (`roundtrip-ui.js` inline CSS) uses fixed slate colors, so it stays dark in the light theme. |
| P3-4 | Undo history keeps 80 **full project JSON strings** (about 25 MB for the MProg project) and doesn't merge repeated nudges into one step. |
| P3-5 | The page/node badge on the artboard ("HomePage") overlaps the ruler strip at the top-left. |

### Test gaps that let P0-1 and P0-2 through

- `tab-functionality.test.mjs` "audits 42 tabs" with **regex only**. No panel is actually rendered.
- No test groups flow siblings. The existing group tests use freeform layers only.
- No test covers the server API's origin policy.

---

## Fix plan (exact, in order)

Each step lists the files it touches, the change, and how to check it. Run `npm test` and `npm run test:visual` after every phase, and keep `vscode-extension/designer/` in sync (`ui-density.test.mjs` enforces this).

### Phase 1 — Stability and security (P0)

**1.1 Layout Tools crash (P0-1)**
- `standalone/js/functional-workbenches.js:144`: change `ensureManualLayoutProject(state.project).manualLayout.settings` to `ensureManualLayoutProject(state.project).settings`.
- `standalone/js/app.js` `renderDockZone`/`renderNativePanelTo`: wrap each panel render in `try/catch`. On error, show an inline error card with **Retry** and **Reset panel**, log the error, and never rethrow, so one broken panel can't stop `renderAll()`.
- Check: new browser test `tests/panel-render-sweep.test.mjs` (CDP harness) that activates all 42 panels with root and leaf selection and expects no console errors.

**1.2 Group data loss (P0-2, P2-11)**
- `app.js` `groupSelection()`: work out `preservesFlow(parent)` and every rect **before** detaching anything.
  - *Flow parent:* insert a `group` node in flow (no absolute geometry) at `min(index)` and move the nodes into it in their original order, the same way `wrapSelected` does.
  - *Freeform parent:* keep the current absolute behavior, but pass the parent explicitly: `writeGeometry(node, rect, {…, parent})` (add an optional `parent` option to `writeGeometry` instead of calling `findParent` on a detached node).
- `alignSelection`/`distributeSelection`/`tidySelection`: when the parent keeps flow, map to flex/grid alignment of the parent (`justify-self`/`align-self`, or `gap` for tidy) instead of writing `left/top`, or refuse with a toast "Align needs absolute or freeform children".
- Check: extend `advanced-manual-edit.test.mjs` with a "group flow siblings" case (node count unchanged, order kept, group in flow) and an align-on-flow case (no `left/top` written).

**1.3 Transactional `mutate()` (P0-3)**
- `app.js` `mutate()`: snapshot → `try{fn()}catch(e){state.project=JSON.parse(snapshot); state.history.pop(); renderAll(); notify.error(e.message); return false}`.
- Check: unit test that injects a throwing mutation and asserts the project is unchanged.

**1.4 Harden the local server (P0-4)**
- `launch-designer.mjs` `handleApi`:
  1. Reject any request whose `Host` isn't `127.0.0.1:<port>` or `localhost:<port>` (stops DNS rebinding).
  2. For POST, require `Content-Type: application/json` (forces a CORS preflight, which is never approved) **and** `Origin` equal to the server origin, or no Origin for the VS Code bridge.
  3. Generate a random per-launch token, put it into the served `index.html` as `<meta name="aud-token">`, and require it in an `X-AUD-Token` header (`workspace-client.js` `api()` sends it).
  4. Add `Content-Security-Policy` and `X-Content-Type-Options: nosniff` to static responses.
- Check: new `tests/server-security.test.mjs` that starts the server and asserts a text/plain POST, a foreign Origin, a wrong Host and a missing token are all rejected with 403, and that a valid client call still works.

### Phase 2 — Reachability (P1)

**2.1 Responsive command bar (P1-1, P3-2)**
- `index.html`: tag each toolbar item with `data-priority="1..4"` (1 = never hide: Undo/Redo, modes, Export, ⌘).
- `app.js`: add a `ResizeObserver` on `.toolbar`. When `scrollWidth > clientWidth`, move items with the lowest priority into a new **"⋯ More"** `toolbar-menu`, and move them back when there is room.
- `styles.css`: remove the `.toolbar{overflow:visible}` conflict and keep `overflow:hidden` on the strip (the dropdown panels sit in a portal or are positioned against `.app`).
- Check: CDP test at 1024, 1280 and 1440 px that every toolbar command is either visible or listed in More.

**2.2 Tab-strip overflow (P1-2, P2-10)**
- `app.js` dock strip render: when a strip overflows, add a trailing **chevron button** that opens a searchable list of the hidden tabs (reuse the Panel Navigator list). Add edge-fade masks (`mask-image`) and turn vertical wheel scrolling into horizontal scrolling on the strip.
- Group the tabs: add optional `group` metadata in `dock-layout.js` and render thin separators with group labels in the chevron list.
  - Right dock: *Inspect* (Properties, Layout, Effects, States) · *Logic* (Actions, Bindings, Data) · *Source* (Code, Composition, Story).
  - Bottom dock: *Diagnose* (Problems, Audit, Tests, Story Results, Console) · *Design* (Object Tree, Layout Tools, CSS Tools, Animation, Design Tokens, Libraries, Templates) · *Data* (State, Queries, Content, Locales, Connections) · *Flow* (Prototype, Simulation, Comments, Inspect) · *Source* (Git, Round-trip, Interchange, Integrations, Usages, Hotkeys).
- Check: a test that the overflow button appears exactly when needed and that every tab can be reached from it.

**2.3 Bottom dock layout (P1-3, P2-8)**
- `styles.css`: change `[data-designer-tooltip]{position:relative}` to `:where([data-designer-tooltip]){position:relative}` (zero specificity), so component rules such as `.bottom-toggle` win.
- Save `bottomExpanded` in localStorage. When the saved active bottom tab fails to render (1.1 safety net), fall back to `bottom:problems`.
- Check: the CDP test asserts `#bottom-content` height ≥ the dock height minus the strip height.

**2.4 Replace native dialogs (P1-4)**
- New `standalone/js/ui-dialogs.js` exporting `notify.{info,success,warn,error}(msg)` (toast stack in the status-bar area, auto-dismiss, `aria-live`) and `ask.{confirm,prompt,form}(opts) → Promise`. Build them on the existing `.modal` markup with `role="dialog"`, `aria-modal`, a focus trap and focus return (also fixes part of P2-9).
- Replace all 60 call sites. Informational `alert`s become `notify`, and `confirm`/`prompt` become `await ask.*`. Page create/edit becomes a single form (name, route, title).
- Add a test that forbids reintroducing them: `grep` for `\b(alert|confirm|prompt)\(` in `standalone/js` must return 0.

**2.5 Workspace-gated calls (P1-5) and the preview lifecycle (P1-6)**
- `workspace-client.js`: skip `git/*` and `roundtrip/watch/*` while `state.project.workspace?.rootPath` is empty, and render the Git panel's empty state instead.
- `setMode()`: when leaving `live`, call `stopPreview()` after a confirmation toast ("Preview server stopped"). Also stop it on `beforeunload`.

### Phase 3 — Information architecture and UX (P2)

**3.1 Menu bar rebuilt as a real menubar (P2-1, P2-4, P2-9)**
- Menus: **File** (New, Open, Open Recent, Save, Save As, Import…, Export ▸) · **Edit** (Undo/Redo, clipboard, Duplicate, Delete, Select All) · **Object** (replaces "Form": Group/Ungroup, Lock, Flip, Order ▸, Wrap ▸) · **Arrange** (Align ▸, Distribute ▸, Tidy, Infer layout) · **Page** (Create, Edit, Duplicate, Delete, Breakpoints) · **View** (all 7 modes, Zoom ▸, Fit, Focus, Theme, Panels…, Docks ▸) · **Sync** (see 3.2) · **Help** (Shortcuts, Docs, Functionality audit, About as a dialog).
- Each command appears in exactly **one** menu. Add a unit test asserting `MENU_COMMANDS` has no duplicates and that every command in the palette appears in at least one menu.
- Keyboard: `role="menubar"/"menu"/"menuitem"`. Opening a menu focuses its first item. ↑↓ move, ←→ switch menus, Home/End, typing jumps to an item, Esc returns focus to the menu title, and hovering switches menus while one is open. Show shortcuts right-aligned (already done) and submenus with `▸`.

**3.2 One "Sync" hub (P2-2)**
- Replace the toolbar *Import* and *Round-trip* buttons and Tools ▸ Workspace/Live Loop/Live Preview with one **split button** `[● Not connected ▾]` that shows the workspace name and dirty/conflict state (`clean`, `design-dirty`, `source-dirty`, `both-dirty`).
- Its dropdown and the Sync menu hold: Connect folder…, Import existing project…, Rescan, Live Loop mode ▸, Sync now ▸ (source→design, design→source), Round-trip Studio, Live Preview start/stop, Git ▸.
- The Round-trip, Git and Sources panels stay as detail views.

**3.3 Modes and shortcuts (P2-3)**
- Add `view.prototype`. Re-map in toolbar order: F2 Design · F3 Prototype · F4 Split · F5 Code · F6 Preview · F7 Simulate · F8 Lab. Use `preventDefault` on F5 so the browser doesn't reload.
- Keep the old bindings as **aliases** for one release and list them in `docs/HOTKEYS.md` and the Hotkey editor.
- Mode-button tooltips show the shortcut.

**3.4 Document state (P2-5, P2-6)**
- One version source: `VERSION`, served to the page by `/api/workspace/info` and read at build time for VS Code. Header, launcher log, About dialog and `AstroUIDesigner.version` all read it. Remove the "2.20 Reference Projects" text: update `ui-density.test.mjs` to assert that the version comes from `VERSION` instead.
- `document.title = "${dirty?'● ':''}${project} — ${page} · Universal UI Designer"`.
- Add a `beforeunload` guard while `state.dirty` (standalone only; VS Code has its own lifecycle).

**3.5 Canvas fit (P2-7)**
- On project load, on a breakpoint change, and on canvas resize (`ResizeObserver`, debounced): if the artboard is wider than the viewport and the user hasn't zoomed manually this session, run `fitCanvas()`.
- Turn the zoom label into a dropdown (Fit, 50, 75, 100, 150, 200 %).

### Phase 4 — Feature and UX improvements

| # | Improvement | Why |
|---|---|---|
| 4.1 | **Start screen** when there is no recovery and no project: New blank, the bundled templates (Sample, MProg), Open JSON, Import project folder, Recent projects (kept in localStorage), plus a theme preview. | Replaces the jump straight into a sample page, and offers the "Resume last session" flow more clearly than the status-bar button. |
| 4.2 | **Contextual floating toolbar** next to the selection on the canvas (align, group, lock, wrap, delete, plus "Edit in Properties"). It replaces the cramped header `selection-toolbar`. | Fewer trips to the menus; matches the Figma/Penpot pattern the app already follows. |
| 4.3 | **Inspector redesign:** sticky header with the node type icon, name (inline rename) and breadcrumb (page › section › … › node, each clickable). Sections become: Layout (auto-layout/flex/grid controls with visual pickers), Size & position, Typography, Fill & stroke, Effects, Interactions. Fields get numeric scrubbing (drag on the label), unit dropdowns and token pickers. | The current label/input grid is dense and text-only. |
| 4.4 | **Layers panel upgrade:** visibility and lock toggles per row, drag-to-reorder, rename on double-click, and a filter field. The Object Tree moves from the bottom dock to the left dock next to Palette. | Layers are a primary surface in every modern editor; at the bottom they are hidden. |
| 4.5 | **Palette:** drag-preview ghost, recently used row, favourites, keyboard insert (Enter inserts into the selection), and the category count badge (P3-1). | Faster building. |
| 4.6 | **Toasts + activity log:** every toast also goes to the Console panel. Show undo-able toasts after destructive actions ("Deleted 2 nodes · Undo"). | Pairs with 2.4. |
| 4.7 | **History panel** (in the Diagnose group) listing labelled undo steps, with click-to-revert. Merge repeated nudges/drags into one step, and keep **structural diffs** instead of full JSON strings, capped by bytes (P3-4). | Memory use and clearer history. |
| 4.8 | **Themes:** run Round-trip Studio on the shared color tokens (P3-3); add a high-contrast theme and a "Follow system" option (three-way selector in View ▸ Theme); offer an accent color choice. | Completes the 2.25 theme work. |
| 4.9 | **Command palette:** list all hotkeys, run panels and modes, `>` prefix for commands, `@` for nodes on the page, `/` for pages. | One keyboard entry point. |
| 4.10 | **Responsive density preference** (Compact / Comfortable) that switches the shell row heights and control sizes. | The audience includes both old Qt Designer users and modern Figma-style users. |

### Phase 5 — Tests and docs

- New suites: `panel-render-sweep`, `server-security`, `toolbar-overflow`, `menu-keyboard`, `dialogs-no-native`, plus "group flow siblings" and "align on flow" cases. Add them to `tests/run-all.mjs` (the browser suites stay behind the existing Chromium check).
- Replace the regex-only `tab-functionality` audit with a real render check (keep the regex check as a quick pre-check).
- Update `docs/HOTKEYS.md`, `docs/RELOCATABLE_DOCKS.md`, `README.md` (2.25 highlights), `CHANGELOG.md`, `VALIDATION.md` and `SHA256SUMS.txt`.

## Suggested delivery

| Release | Scope | Size |
|---|---|---|
| 2.25.0 | Phase 1 + Phase 2 + modern theme (already built) | about 1–2 days |
| 2.26.0 | Phase 3 (IA, menus, Sync hub, shortcuts, document state, fit) | about 2 days |
| 2.27.0 | Phase 4 features, in the order 4.6 → 4.7 → 4.4 → 4.3 → 4.2 → 4.1 → rest | about 4–5 days |
| ongoing | Phase 5 alongside each release | — |
