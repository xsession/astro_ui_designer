# Changelog

## Unreleased · Next.js + Tailwind export, code components, design lint, Git PRs

- **Build and release workflows**:
  - `package-lock.json` is committed and the workflows install with `npm ci`, so every run uses the same packages. `npm run version:set` keeps the lockfile's version in step.
  - All actions are updated to releases that run on Node.js 24 and are named by commit. Dependabot proposes updates once a month.
  - A release must be on `main`, is created together with its files, and includes `SHA256SUMS.txt`. Desktop files are now named `astro-ui-designer-<version>-<system>-<architecture>` without spaces.
  - The Windows and macOS jobs also run the project-file, SVG and local-host security tests. Runs on `main` are no longer cancelled by a newer push.
- **Security hardening**:
  - Raw SVG from project files and imports is reduced to an allowlist of drawing elements and attributes before it is shown or exported. Markup such as `<img onerror=…>` in a shared project file used to run script in the designer, which could then call the local file API.
  - The designer page, which carries the API token, is served only to a browser that opened this start's launch link (`…/?token=…`, printed in the terminal). The plain address shows a locked page. Another program on the computer can no longer fetch the token.
  - The host sends a Content-Security-Policy and refuses to listen on a non-loopback address unless `ASTRO_UI_DESIGNER_ALLOW_REMOTE=1` is set.
  - Workspace paths are resolved through symbolic links before the containment check, files are written atomically, and Git paths can no longer be read as options.
  - Git, GitHub CLI and folder dialogs no longer block the host while they run.
- **Saving and opening**:
  - **Save Project** writes back to the project's file (first save asks where), with **Save Project As…** (`Ctrl+Shift+S`). Browsers without file access still download. A project counts as saved only after the write finished.
  - Files that are not designer projects, damaged files and files from a newer version are refused with a message that says why.
  - A notice appears when the project is too large for crash recovery, instead of recovery silently stopping.
  - Raw SVG no longer disappears in Simulate mode.
- **Help and naming**:
  - Help has Documentation (`F1`), Tutorials and Report an Issue. About has a single Close button and links.
  - The product is called Universal UI Designer everywhere: desktop package, VS Code extension, generated files. The desktop app keeps using its existing profile folder.
  - Clearer menu labels, and shortcuts a browser keeps for itself (`Ctrl+N`) are no longer advertised in a browser tab (`Alt+Shift+N` creates a project there).
  - A new image uses a built-in placeholder instead of loading one from a third-party server.
- **Project hygiene**: one version source (`VERSION`, `npm run version:set`), exact dependency versions, complete package metadata, `npm run sync:designer` with a test that the VS Code copy matches, a feature index in the docs, misplaced and duplicate pages moved or removed, old launcher duplicates and stray binaries removed.
- **Zero-to-hero video tutorials**: two recorded walkthroughs, "Build a UI from zero" and "Rework an existing GUI", each with captions, chapters, screenshots and a written page. `npm run docs:tutorials` re-records them from the real app (scripted input in off-screen Electron, ffmpeg). Example apps are in `examples/tutorial/`.
- **Plain HTML/CSS projects round-trip**:
  - `.html` pages are parsed with a real HTML parser and stylesheets with a brace-checked CSS scan, so reviewed patches work for vanilla JS/TS projects. They used to fail with "portable-markup did not provide a validated syntax tree".
  - Style edits on an element whose page has no matching rule are planned against the stylesheet that has the rule.
- **Fixes found while recording**:
  - Layout fields (padding, gap, width and others) could not be clicked: the unit picker covered the whole field.
  - Applying a library colour theme now recolours the design: palette roles map onto the `--color-*` tokens.
  - Extract component selects the new instance, so Duplicate and other actions apply to it.
  - Import Rendered UI started from the import review of a newly picked folder kept the previous workspace, so write-back and Git used the wrong folder.
  - A one-script app with an empty `<div id="app">` is recognised as built at runtime.
  - New CSS declarations in reviewed patches no longer get a literal `\n` or a doubled `;`. A plain-colour `background` shorthand takes `background-color` edits in place, in both reviewed and automatic write-back.
  - The review diff scrolls to the first change.
- **React import of real apps (tested on a production React and Tailwind monorepo)**:
  - Component usages are linked to the imported components (default, named, aliased and `React.lazy` imports). `<Header />` is no longer imported as an HTML `header`.
  - Component roots fit where they are used (no 100vh page styling).
  - Route screens (`route === "…"`) are named and only the first is shown. Suspense fallbacks are hidden, and `{x || "text"}` shows its literal.
- **Import Rendered UI in monorepos**: offers each folder with a `dev` script (`apps/web` first) and starts the dev server there.
- **Tailwind write-back in real code**: `@apply` lists, class lists built in template literals or `clsx`/`cn` (the shown branch is patched). New declarations go after `@apply` so they win. Texts prefer markup over plain code over data files.
- **Write-back works beyond CSS modules**: Vue/Svelte/Astro `<style>` blocks, Angular component styles, Lit `css` templates, styled-components and emotion, SCSS BEM nesting, Vite module names, and Tailwind/UnoCSS utilities.
  - Each property goes to the rule that already sets it. State, child and `@media` rules are never targeted.
  - Same-named classes in several components are matched to the element's component, or offered as a choice.
  - Breakpoint edits are written to `@media (max-width: …)` blocks or `max-[…]:` utilities.
  - Designer tokens the app lacks are written as values. Designer-only keys are dropped.
  - Layers that share a rewritten class follow on the canvas. Conflicting edits to one rule are reported.
  - Texts: YAML, `.properties`, `.po`, `.arb` and Android strings; multi-line and entity-escaped markup; the fixed parts of interpolated translations. Test files and JSON keys are ignored.
  - Captures keep up to 40 classes per element (was 8).
- **Automatic write-back for captured apps** (Sync → Start Writing Design Changes Automatically, the Live button, or the box in the review): about a second after each edit, the CSS rule or text literal behind it is written and the app's dev server reloads.
  - Design-token replacements and texts that appear more than once are held for review; a chosen occurrence is remembered.
  - Files changed on disk are re-read and re-planned, never overwritten. Undo writes the previous value back.
- **Write Design Changes to Source** (Sync menu) for captured apps: style edits are patched into the CSS rule behind each layer's class, and text edits into the matching string literal (i18n files first).
  - Supports CSS modules in rspack/css-loader and Next.js/Vite naming, and unique global classes.
  - Keeps nesting, indentation and CRLF line endings.
  - Per-file diff review, warnings when a design token would be replaced, and a picker when a text appears more than once.
  - Files changed since the review are skipped. Written edits become the new baseline, and the status bar counts unwritten edits.
- **Capture screen as page** (Live toolbar, File menu): after Import Rendered UI the app keeps running. Navigate it, for example Chili3D → New Document, and capture each screen as a new page at the project's desktop width.
- **Fixed: Raw SVG layers were invisible on the canvas.** The canvas read `props.svg`, but the component stores `props.markup`. Raw SVG now renders, with scripts and event handlers removed.
- **Captured projects never write to the source.** Design → source and Live Loop are blocked for them, and the sync status shows "Captured UI". Each layer keeps its original classes, text and style for a future reviewed write-back.
- **Import Rendered UI** (File menu, and offered by the import review for runtime-built UIs): starts the app's dev server (or connects to a URL), waits for the interface to settle, and captures the rendered DOM as editable layers.
  - Captures structure, text, computed styles that differ from browser defaults, resolved SVG icons, inlined images and form controls. Canvases become placeholders.
  - Makes apps built entirely in code importable: custom elements, DOM API, Lit, Angular. Chili3D imports as 322 layers.
  - The importer now reads bundle entries from rspack, webpack, vite, rollup and rsbuild configs, and flags UIs created at runtime instead of importing an empty HTML shell.
  - The managed preview recognises webpack/rspack `Loopback:` URLs, and restarts with polling watchers when the system runs out of inotify watchers.
- **Import finds the GUI entry point.**
  - It searches the whole project for manifests (`package.json`, `pubspec.yaml`, `Cargo.toml`, `pyproject.toml`, `CMakeLists.txt`, Gradle, `.csproj` …) and startup code (`runApp`, `createRoot().render`, `mainloop`, `QQmlApplicationEngine.load`, `eframe::run_native` …).
  - It follows references to the file that holds the UI, and ranks test and example code lower.
  - The best entry point decides the adapter and entry file, instead of file-extension counts. The import dialog lists the candidates with reasons.
  - Frameworks without a plugin get a **Train a plugin** shortcut.
  - The importer now also collects Dart, Kotlin, Swift, Java, C#, XAML, `.ui`, Go, Slint and their manifests.
- **`start_electron.sh` / `start_electron.bat`**: one-click desktop start.
  - Checks Node.js 22+, installs Electron on first run (`--install` forces it), and repairs an interrupted Electron download.
  - On Linux, detects a blocked Chromium sandbox and prints the fix: an AppArmor profile, or a setuid helper where the drive supports it.
- **Fixed: design tokens on the canvas.** The editor never defined the project's design tokens as CSS variables. Every `var(--token)` style fell back, so the sample page's primary button rendered blank (white on transparent) and token colours and radii were lost. Tokens now apply on the canvas, breakpoint previews, the Component Lab and the simulation.
- **Train a Framework** (Sync menu): teach the designer an unsupported UI toolkit from example code.
  - It handles nested-call code (Flutter, Compose, SwiftUI), imperative code (Swing, Tkinter) and markup (XAML, GTK/Qt `.ui`, Android XML).
  - Map each widget to a designer type and edit export templates, which are taken from your own examples.
  - Save a data-only plugin that imports and exports that framework. It is restored on every start, can be downloaded as `.uiplugin.json` for colleagues, or stored in the project.
- **Dev mode** (`F9`): a read-only canvas for developer handoff.
  - Click to inspect and hover for redline distances.
  - The Inspect panel shows layout and box model, typography, colours with token names, tokens used, and CSS / Tailwind / HTML code.
  - **Mark ready for dev** stores a snapshot. Later edits are flagged as **Changed** and can be reviewed as a before/after diff, then accepted with **Mark ready again**.
- **Shareable prototype** (Export menu, `Ctrl+Alt+P`): one offline HTML file with every page, interactions, shared state, cross-page events and inlined images.
  - The viewer has a page picker with deep links, device widths that follow your breakpoints, hotspots, and Restart.
  - The MCP/agent `export` tool accepts `prototype`.
- **The Export button opens a menu**: Astro, Next.js + Tailwind, Next.js (CSS), the prototype, and code component mapping.
- **All breakpoints side by side** (View menu, `Ctrl+Alt+B`): live previews of every breakpoint next to the canvas. Click a preview to edit that breakpoint and select the clicked element.
- **Project-wide find and replace** (`Ctrl+F` / `Ctrl+H`):
  - Searches text, props, style values at every breakpoint and layer names.
  - Supports match case, whole word and regex with `$1` groups.
  - **Replace all**, or replace only the checked results, as one undo step.
- **Layout polish**: a wider default left dock, and palette labels that fit in two columns (`Container`, `Rectangle`, `Vector Path` were cut off). The breakpoint picker no longer truncates.

- **Next.js export** (File → Export): an App Router project with Tailwind CSS v4 utilities, or plain CSS.
  - Breakpoints become `max-[960px]:` and `max-[640px]:` variants. Tokens live in `globals.css`.
  - The shared runtime keeps actions, state and cross-page events working.
  - The MCP/agent `export` tool accepts `next` and `next-css`.
- **Code component mapping**: map element types or designer components to real React components (import path, named or default export, prop mapping). The Next.js export imports and renders them.
- **Design-system lint** in the Problems panel:
  - DS001: a hard-coded value that equals a token. One-click **Fix**, or **Use tokens** for all.
  - DS002: a raw colour with no token.
  - DS003: spacing or radius off the token scale. **Snap to token** fix.
- **Git branches, push and PRs** in the Git panel:
  - A branch bar with switch and ahead/behind counts.
  - New branch, Push (confirms before pushing the default branch), and Create PR through `gh pr create`.
  - New token-protected `/api/git/branches|branch|switch|push|pr` routes.

## 2.29.0 · Local LLM agents and restored canvas tools

**Local LLM integration** (`integrations/local-llm/`, guide in its README)
- New compact MCP server with 16 tools (catalog, outline, inspect, page, add, update, remove, move, wire, variable, batch, events, check, simulate, export, undo) in about 5.6 KB of schemas. Text results are capped; arguments accept common aliases; errors suggest the closest valid type, id or page.
  - **`batch`** applies many ops atomically, and later ops can refer to earlier ones with `$refs`.
  - **`undo`** restores from a ring of 20 backups.
  - **`simulate`** runs a whole click/input sequence in one call.
- **Agent runner** (`npm run agent`): a zero-dependency bridge between any OpenAI-compatible local server and the MCP server (default `qwen3.8-27b` at LM Studio's `http://127.0.0.1:1234/v1`).
  - It accepts tool calls as native `tool_calls`, `<tool_call>` text or JSON code blocks, and repairs malformed arguments.
  - It keeps `<think>` reasoning out of the history, trims history to a character budget, and guards against repeated calls and endless loops.
- A **skill** (`SKILL.md` + recipes + event reference), a short system prompt, and client configs for LM Studio `mcp.json`, Qwen-Agent, Open WebUI (`mcpo`) and generic MCP clients.
- **Agent link** in the designer (Sync → Toggle Agent Link): two-way live sync with `designer-project.json` in the open workspace, with conflict protection. The agent's edits appear on the canvas, and yours flow back to the agent.
- "Import existing project" accepts a folder that only contains `designer-project.json`. A new `/api/workspace/stat` endpoint was added (token-protected).
- In both the simulator and the export runtime, input/change actions now receive the field value as `{{event.value}}`.
- The validator no longer reports navigate-by-page targets as missing (`ACT03`).

**Restored canvas tools** (dropped by `759ff76`)
- Context menus for an element and for the empty canvas; copy/paste format; quick insert (double-click empty canvas); extract as component; grid and snap toggles; Ctrl+wheel zoom anchored at the cursor; middle-button / Space panning; cursor coordinates in the status bar; Workspaces panel (saved dock layouts).

Tests: `local-llm.test.mjs` (real agent ↔ mock LLM ↔ real MCP server) and `workspaces.test.mjs`; E2E scenario `canvasTools`. 62 suites in total.

## 2.28.0 · Import/export restored, lossless live edit, cross-page events

**Import / export / live edit** (details: `docs/import_export_audit_2_28.md`)
- Restored the full Astro exporter, `platform-io`, `validator` and `zip`, which commit `060c7b9` had replaced with stubs. The export is back to a complete 21-file Astro project with layout, global CSS, runtime, tokens, i18n and source map.
- **Lossless round trip**: refreshing from unchanged source no longer rewrites designer types, names, styles or props, because parser defaults no longer win. The parser also maps `type`, `required`, `disabled`, `rows`, `value`, constraints, `target` and `for`.
- **Import existing project** brings in every page under `src/pages/`, unwraps layout components, and reuses an embedded `designer-project.json` (lossless) with later source edits merged on top.
- The generated class is no longer duplicated on each cycle; there is no false "Design changed" status after import; and a live-sync conflict raises a notification with **Review**.
- `npm test` now also runs 17 suites that existed but were never wired in (60 suites in total).

**Multi-page interaction through events** (details: `docs/multi_page_events.md`)
- New `page-events.js` model shared by the simulator, the exported runtime, the editor and the validator.
- **Page enter / Page leave** triggers; **custom events** with payload and delivery to this page, the next page, or both; listeners read `{{event.*}}` and `{{query.*}}`.
- **Navigate to a page** by id: resolved to the current route at export, so route renames are safe.
- The exported runtime keeps shared state across pages (`sessionStorage`), queues events for the next page, and runs page hooks. It was checked in a real browser with a two-page export.
- Actions panel redesigned (trigger groups, page picker, emit payload/delivery, readable summaries); new **Events** panel (event map, navigations, hooks, problems); event problems also appear in **Problems**.
- Tests: `page-events.test.mjs` and the E2E scenario `pageEvents`.

## 2.27.1 · End-to-end test layer

- New `tests/e2e/scenarios.js`: 16 in-page scenarios (boot, API security, menus and keyboard, all panels, command sweep, flow group/align, Layers, History/Undo, dialogs, auto layout, unit/token fields, palette, start screen, responsive shell, theme contrast).
- New `tests/browser-e2e.test.mjs` harness: starts the real launcher, drives headless Chrome over CDP at 1440 px and 1024 px, skips cleanly without a browser (`REQUIRE_BROWSER=1` makes that a failure), `npm run test:e2e`.
- The launcher serves `/__e2e/scenarios.js` only when `ASTRO_UI_DESIGNER_E2E=1` (asserted by `server-security.test.mjs`).
- The legacy blob-module CDP suites are documented as legacy in `docs/testing_e2e.md`.

## 2.27.0 · Visual inspector controls and leaner history

- **Auto layout** section at the top of the Layout tab for any container: Block / Flex / Grid choice; direction (→ Row / ↓ Column), reverse and wrap toggles; a 3×3 **alignment grid** that sets justify/align correctly for the current direction; spacing (packed / between / around / evenly); a stretch toggle; gap; and column/row counters for grid. Each control is a named undo step.
- **Unit dropdowns** inside size fields (px, %, rem, em, vh, vw, fr, auto) that keep the number, and **design-token pickers** (◆) on color and size fields: search the project's tokens, insert `var(--token)`, or detach a token back to its value. Both sit inside the field's right edge, so the value keeps its full width.
- **Delta-encoded undo history:** only the newest snapshot in each stack is stored in full; older steps keep just the changed span (30 edits cost about one snapshot, and undo/redo restore states exactly).
- Dock tab strips show **group separators** when each group's tabs sit together; the default bottom-dock order now follows the groups (Diagnose · Design · Data · Flow · Source).
- The selection badge moves inside the element when the canvas ruler would cover it (fixes audit item P3-5).

## 2.26.0 · Workflow features (audit Phase 4)

- **Layers panel** (replaces Object Tree; now in the left dock next to Palette by default): filter with ancestor context, collapse/expand, double-click or F2 to rename, per-row hide and lock toggles, drag to reorder or drop inside a container (with a guard against moving a layer into itself), Shift/Ctrl multi-select, and arrow-key navigation.
- **History panel**, plus a new labelled history engine (`history.js`): every step is named, rapid edits to the same selection merge into one step (e.g. "Layout width ×3"), snapshots are capped by count and bytes, and you can click any step to jump back or redo forward. Destructive edits (delete, cut, group, wrap…) show an **Undo** toast.
- **Inspector header:** an inline-editable layer name, a type badge and a clickable breadcrumb path (page › … › node), pinned at the top of Properties.
- **Label scrubbing:** drag any numeric field label horizontally to change its value (Shift ×10, Alt ×0.1). Units are kept, and a drag counts as a single undo step.
- **Floating selection toolbar** above the selection on the canvas: Group/Ungroup, Wrap, Duplicate, Order, Flip, Align/Tidy (multi-select), Lock and Delete. It follows scrolling and is hidden while dragging.
- **Start screen:** resume the last session, Blank / Sample / MProg templates, open a file, import a project, the five most recent projects (kept locally), a theme choice and a "Show at startup" option. It can be reopened from Help → Start Screen.
- **Appearance:** Theme: Follow System (follows OS and VS Code light/dark/contrast changes), a **High contrast** theme, and **Compact density**.
- **Command palette:** `@` jumps to a layer on the page, `/` to a page and `>` to commands, with fuzzy ranking (e.g. "tgl thm" finds Toggle Dark / Light Theme).
- Default dock placements can now include an index (`defaultDockLayout(registry,{placements})`).
- Tests: new `history.test.mjs`, and `ui-hardening` was extended for Phase 4 (42 suites).

## 2.25.0 · Universal modern UI, stability and reachability

**Look and theming**
- Rebranded the shell as **Universal UI Designer** with a modern design layer: 36/46/26 px shell rhythm, rounded controls, a segmented mode switch, quieter tabs, a dotted canvas and soft artboard shadow.
- Every chrome color now comes from shared theme tokens (a 14-step neutral ramp plus accent colors). Added **dark and light themes** with a title-bar toggle and a `View → Toggle Dark / Light Theme` command. The theme follows the system or VS Code theme until you choose one, and your choice is remembered.

**Fixes (from `docs/ui_ux_audit_2_25.md`)**
- P0-1: Layout Tools no longer crashes (`ensureManualLayoutProject()` result was dereferenced twice). Every dock panel now renders behind an error boundary with Retry / fallback, so one broken panel can no longer stop the whole UI from rendering.
- P0-2: **Group no longer deletes flow siblings.** Grouping flex/grid children creates a wrapper in normal flow that keeps the parent's arrangement and the original order. Freeform grouping writes geometry before detaching the nodes.
- P0-3: `mutate()` is transactional. A failed edit restores the project, history and selection, then reports the error.
- P0-4: The local API now rejects foreign `Host` headers (DNS rebinding), foreign `Origin`, cross-site `Sec-Fetch-Site`, non-JSON bodies and requests without the per-launch `X-AUD-Token` that is added to the served `index.html`. Static files are served with `nosniff`, `X-Frame-Options` and a `no-referrer` policy.
- P1-1: Responsive command bar. Lower-priority toolbar items move into a **⋯ More** menu as the window narrows, so Export, Tools and the command palette stay reachable at any width.
- P1-2: Docks show a **+N** chip when tabs overflow. It opens a searchable panel list grouped as Inspect / Logic / Source / Build / Project / Diagnose / Design / Data / Flow / Source & sync. Edge fades, wheel-to-horizontal scrolling and auto-scrolling to the active tab were added.
- P1-3: The bottom dock toggle no longer takes up the panel's height. Tooltip positioning now uses zero-specificity `:where()`. Whether the bottom dock is expanded is remembered between sessions.
- P1-4: All 60 native `alert` / `confirm` / `prompt` calls were replaced by non-blocking toasts and themed, keyboard-accessible dialogs (`role="dialog"`, focus trap, Esc/Enter, focus return). Two-step prompts are now single forms. Page create/edit now works inside VS Code webviews.
- P1-5 / P1-6: No git or round-trip watch calls are made without a workspace. Leaving Live mode stops the preview server.
- Align on flex/grid children uses `align-self` / `justify-self`, or explains which parent setting controls that axis. Distribute and Tidy on flow children adjust the parent's `gap` instead of writing positions that have no effect.
- Uncaught errors appear as toasts. A `beforeunload` guard protects unsaved work. About is now a dialog. A single `2.25.0` version is shown in the runtime, launcher and status bar.

**Information architecture (audit Phase 3)**
- New menu bar where each command appears in exactly one menu: **File · Edit · Object · Arrange · Page · View · Sync · Check · Help**, with section headings, shortcuts, check marks for the active mode and toggles, and every palette command reachable from a menu. It works as a full keyboard menubar: F10 to focus, arrow keys between and within menus, Home/End, typing a letter to jump, Escape to close, and hovering switches between open menus.
- **Sync hub:** one toolbar menu replaces the separate Import, Round-trip and Tools → Workspace / Live Loop / Live Preview buttons. Its chip shows the connected folder and state (Not connected / In sync / Source changed / Design changed / Both changed, plus Live). New commands: Sync Source → Design and Sync Design → Source.
- Mode keys follow the toolbar order: F2 Design, **F3 Prototype (new)**, F4 Split, F5 Code, F6 Preview, F7 Simulate, F8 Lab (see `docs/hotkeys.md`). Shortcut labels are shown as symbols (`Ctrl+]`, `⌥↑`).
- The window title shows the page, project and unsaved state (`● Home — my-site · Universal UI Designer`).
- **The canvas now uses the real breakpoint width:** the artboard was a shrinkable flex item, so a 1280 px breakpoint could actually be laid out at about 800 px. Zoom compensates its own scroll area. The canvas auto-fits on load, resize and breakpoint change (never above 100 %) until you zoom by hand, and the zoom percentage opens a menu (Auto / Fit / 50–200 %). `AstroUIDesigner.viewState()` and `setZoom()` were added for automation.
- Polish: palette category counts are shown as badges, **New** is back in the toolbar, and Round-trip Studio follows the theme.

**Tests**
- New `ui-hardening.test.mjs` (flow group/align helpers, error boundary, rollback, no-native-dialog guard, toolbar priorities, bottom-dock CSS) and `server-security.test.mjs` (starts the real launcher and checks that six attack shapes get 403 and valid calls get 200). `npm test`: 41 suites.

## 2.24.0 · Penpot prototype workflow and live round-trip loop

- Added a first-class Prototype mode with Penpot-informed hotspot wires, flow badges, destination labels, multi-page connection graphing, and named starting-point flows.
- Extended prototype interactions with animation and overlay metadata used by the canvas and deterministic simulation.
- Added a Live import ↔ export loop with manual/source-to-design/design-to-source/bidirectional-auto modes, debounce, conflict pausing, workspace-safe writes, and explicit sync controls.
- Added flow preview controls so a named prototype journey can launch directly into Simulation, closing the author → wire → run → inspect loop.
- Added a local Code/Split refresh path for browser and snapshot workspaces, with nested-route-safe page matching, wrapper unwrapping, source-map fingerprint updates, and regression coverage.
- Extended CSS Tools with tested Flex row, Grid cards, card-surface, lift-interaction, and soft-filter presets that write ordinary CSS declarations into the active breakpoint or pseudo-state.
- Added an optional ADHD-friendly Guided workflow: persistent mode/page/selection orientation, one executable Next step, source/problem-aware routing, local persistence and a matching research/design document without adding another dock or wizard.
- Added interruption-safe re-entry: recovery snapshots now restore document/selection/breakpoint/mode/zoom from the Guided Next action, and the command palette keeps eight recent commands with arrow-key navigation.
- Added compact last-action feedback in the status context and consistent `:focus-visible` rings for keyboard navigation.
- Added clean-room workflow documentation and regression coverage for prototype graphs, flow summaries, live-loop decisions, and conflict-safe export plans.

## 2.23.0 · Canvas flow and selector parity

- Canvas preview now resolves project/workspace CSS selectors (classes, ids, attributes and descendant rules) at the active breakpoint, so newly inserted nodes participate in the same rules as authored source.
- Flex/grid pointer moves keep children in normal flow and commit a deterministic sibling reorder; freeform/explicitly positioned layers retain absolute geometry editing.
- Added flow-drop/reorder and canvas CSS cascade regression coverage, including mirrored VS Code assets.

## 2.22.0-export-import-runnability — 2026-09-23

- Added a Panel Navigator and persistent Focus mode so crowded dock strips remain discoverable without changing the manually relocatable dock model.
- Added dependency-free exporter preflight validation surfaced in Round-trip Studio before files are downloaded.
- Added one-click generated-backend ZIP downloads and a non-mutating “Verify import” action in Round-trip Studio.
- Hardened Tkinter output with a reusable `build_ui()` entry point, `__main__` guard, safe unique Python identifiers, geometry normalization and import-safe module behavior.
- Hardened LVGL output with unique C identifiers and added pwtk filename normalization so generated projects always expose their expected entry files.
- Added `tests/export-import-runnability.test.mjs`: all 11 export targets are generated, statically validated, compiled/launched where practical (Tkinter, NiceGUI, pwtk, LVGL C) and imported back into the neutral IR.
- Aggregate coverage now runs 35 suites, with standalone and VS Code source parity retained.

## 2.21.0-library-workflow-continuation — 2026-09-23

- Deep-searched current clean-room editor patterns from Penpot, Figma and VS Code documentation; research is recorded in `docs/ui_ux_deepsearch_2_21.md`.
- Added All / Favorites / Recent scopes, derived category filters, Name / Category / Recently-used sorting and Grid / List views to the offline Assets and Libraries workbenches.
- Reworked catalog asset cards so add and favorite actions are separate, valid controls and remain keyboard reachable.
- Mirrored the library workflow to the VS Code designer and added regression coverage for the new catalog browser behavior.

## 2.20.1-accumulated-ui-fixes — 2026-09-23

- Restored Code and Split mode source surfaces for standalone/browser sessions without a native workspace, including generated Astro source, editable in-memory buffers and Reload/Sync Selection/Save Source actions.
- Restored the offline design library catalog: 18 palettes, 24 style recipes and 52 inline SVG assets with search, favorites, recents, import/export and apply actions.
- Added paired native color pickers to inspector, CSS Tools and Design Tokens while preserving raw CSS text and compound color expressions.
- Audited the static toolbar and mode controls; wired the previously inert Live Preview “Open browser” action and mirrored the fix into the VS Code designer.
- Added regression coverage for library counts/application/import-export, Code/Split source surfaces and static button wiring; aggregate validation now covers 34 suites.

## 2.20.0-drawio-reference-project — 2026-09-09

- Rechecked newest upstream `main` at `b4e8f4649c6cb34a7dd348b27abce0c39f641e0f`; its delta from 2.18 runtime is documentation/settings-only.
- Added the supplied `design.drawio` verbatim under the MProg example as the visual/architecture source of truth.
- Added deterministic Draw.io → Astro UI Designer generation for the `GUI_design` frame (`mxCell 2`, 640 × 730).
- Added an editable MProg Firmware Collector designer project with semantic controls and Simulation actions/state.
- Added **Project → Load MProg Draw.io Example** and command-palette access to the bundled project.
- Added a functional Astro MProg implementation with File/Recents/Settings/Help menus, EB/EL search, results, workflow stepping, theme switching, session save/exit simulation, help and manual selector.
- Added a dependency-free HTML preview for environments without Astro dependencies.
- Retained `C4-C1-Architectural_design` in the bundled Draw.io as architecture reference and documented its role separately from GUI implementation.
- Added explicit source-cell mapping and documented which demo runtime data is implementation fixture rather than supplied design content.
- Added `generate:mprog` and `test:mprog`; aggregate coverage increases to 31 suites.

## 2.19.0-dense-clean-ui — 2026-09-09

- Reviewed the 2.18 editor shell for visual overload while preserving the dense Qt/engineering IDE model.
- Moved low-frequency clipboard/object commands into a compact **Edit** toolbar dropdown.
- Moved wrap/order/alignment/distribution commands into a compact **Arrange** dropdown.
- Grouped Workspace, Live Preview and Dock Layout under a **Tools** dropdown while keeping Import directly visible.
- Reworked editor modes into a segmented control and reduced chrome heights/default dock widths.
- Replaced strong filled active dock/document tabs with quieter accent-line selection.
- Added subtle functional grouping separators to right and bottom dock tab strips.
- Flattened workbench cards and reduced panel/canvas contrast noise.
- Added persistent per-panel inspector disclosure state (`astro-ui-designer-section-disclosure-v1`).
- Collapsed secondary inspector sections by default while leaving the primary task section open.
- Added `ui-density.test.mjs` and maintained byte-parity for standalone and VS Code embedded UI sources.

## 2.18.0-advanced-simulation-mcp — 2026-09-09

- Verified newest upstream `main` at `02b9fcd8b4807ab1de1f4f3fd991b16db5e2bbaa` (2.17.2 direct manipulation).
- Added multi-selection with toggle-click and marquee selection, with top-level selection normalization to prevent parent/descendant double transforms.
- Added multi-object move, resize and rotate with group bounds, responsive-breakpoint geometry, flow detachment only when required, snap bypass and modifier controls.
- Added group/ungroup, six-way alignment, horizontal/vertical distribution, tidy spacing, layer ordering, horizontal/vertical flip and lock/unlock commands.
- Added rulers, draggable guides, smart snap lines and Alt distance measurement overlays.
- Added F7 Page/Project Simulation mode and a relocatable Simulation workbench with flow/start-page/viewport controls, state inspector, hotspots, overlays, history and event log.
- Added deterministic simulation for designer actions, prototype interactions, direct state bindings, visibility conditions, independent delay timers and plain internal-link navigation.
- Fixed delayed interactions so each timer dispatches only its own interaction instead of every delay action on the same node.
- Fixed simulation event wiring to avoid unnecessary focus/hover rerender loops and reschedule delay timers correctly when re-entering simulation.
- Expanded Hermes MCP from three basic tools to semantic page/node inspection, geometry mutation, arrangement, simulation sessions/events/state/reset, validation and contained Astro export.
- Added finite-number validation and atomic project-model writes to MCP mutation paths.
- Added advanced-manual-edit, simulation, simulation-UI and expanded MCP regression coverage; synchronized standalone and VS Code mirrors.

## 2.17.2-direct-manipulation — 2026-09-08

- Pulled/reviewed upstream `cef93ad7f5744e45c98876b0932ec4969691f78c` (2.17.1 manual-interaction restoration).
- Extended direct manipulation from Freeform-only children to every unlocked non-root canvas component.
- Added artboard-level eight-handle resize overlay, MOVE handle, rotate handle, geometry label and smart snap lines.
- Added flow-to-positioned conversion on actual move, breakpoint-local geometry writes, zoom-correct coordinates and parent-border correction.
- Added Shift axis lock/aspect lock, Alt center resize/fine nudge, Ctrl/Cmd snap bypass and keyboard move/resize.
- Kept component-instance preview clones non-interactive so wrapper selection is stable.
- Added direct-manipulation regression coverage and documentation.

## 2.17.0-project-import-qml — 2026-09-08

- Added a visible **Import Project** toolbar button and **Import Existing Project…** commands in File, Project, Round-trip workbench and command palette.
- Added editable default hotkey `Ctrl+Shift+I` for existing-project import.
- Added native folder browsing to the standalone host and VS Code extension, plus browser directory-picker/snapshot fallback.
- Added adapter auto-detection review with adapter override, entry-file override, capability summary and live-vs-snapshot status.
- Added Qt Quick/QML as a built-in round-trip backend with QML object hierarchy/id/property inspection, neutral-IR import, common Qt Quick Controls/Layout mapping, reviewed literal source edits and Qt 6 project generation.
- Added QML workspace graph traversal for local QML component files and scanner support for `.qml`, `.qmltypes`, `.qrc`, `qmldir`, `qtquickcontrols2.conf` and `CMakeLists.txt`.
- Preserved imported QML type/id metadata through designer conversion and QML export.
- Added QML property round-trip for text, checked state, placeholder/source, geometry, color, radius, spacing, opacity and font size while leaving JavaScript handlers/C++ logic source-owned.
- Fixed workspace scan normalization when the standalone scanner returns filename strings.
- Hardened managed preview startup so missing runtime commands fail cleanly instead of producing an unhandled child-process error.
- Added `roundtrip-qml.test.mjs` and `project-import-ui.test.mjs`; aggregate suite now covers 25 suites.

## 2.16.1-pwtk-hardening — 2026-09-08

- Reviewed newest upstream `main` at `7863da396813093b592dba3c15cedc9dc65cdabf` (`Add pwtk blocks and GUI layout round-trip adapter (2.16.0)`).
- Hardened pwtk backend detection, import, generation and reviewed `layout.json` patching.
- Fixed BundleBlock classification and display-name/class-name mapping so pwtk blocks retain their source metadata and events.
- Fixed class-body parsing, `pwtk.App` discovery, multi-module block discovery and group names containing commas.
- Preserved original pwtk Python/HTML sources and the full `layout.json`; unchanged projects now retain exact `layout.json` text rather than being gratuitously reformatted.
- Added no-op and collision protection for timer, pin, move and rename patch operations.
- Preserved pin/timer metadata when moving or renaming pwtk blocks.
- Fixed workspace scanning to include Python, HTML, C/C++, headers and Sass/Less sources so pwtk, LVGL and vanilla adapters are actually reachable through the normal workspace flow.
- Added Python import graph traversal for pwtk/Tkinter/NiceGUI projects.
- Expanded pwtk and workspace-source regression coverage and synchronized the VS Code designer mirror.

## 2.16.0-functional-workbenches — 2026-09-08

- Reviewed current upstream `main` at `b4b0ded9a1ae9e014766a1180d2f238adb81e22a` (`Fix the menu functionality`).
- Replaced built-in generic/shallow dock content with functional inspectors/workbenches across all 41 registered tool panels.
- Added complete Project panel page lifecycle: create, edit, duplicate and safe delete.
- Added close/delete controls to page document tabs and repaired page-scoped flow/test references on deletion.
- Added `project-pages.js` with unique route/name handling, subtree-safe duplication and last-page protection.
- Added an editable hotkey system with capture, overrides, clear/reset, conflict detection, local/project persistence and command palette/menu integration.
- Exposed every relocatable panel as a command so users can assign shortcuts to any tab/workbench.
- Added real workbenches for CSS, layout, state, animation, tokens, libraries, content/locales, tests/story results, queries/templates/usages, audit/Git/prototype/comments/inspect and more.
- Fixed checkbox field rendering and hardened loading of malformed/legacy projects with no page array.
- Added dedicated hotkey, page-entity and built-in tab-functionality regression suites.
- Filled the previously empty Component Lab shell with component/story selection, responsive preview, generated controls, local checks/results and visual baselines.
- Added alternate hotkey bindings plus hotkey-profile import/export.
- Extended page deletion repair to prototype destinations, action targets, test targets and review comments tied to removed page nodes.
- Maintained standalone/VS Code source parity.

## 2.15.0-global-tooltips — 2026-09-08

- Added a global purpose-aware tooltip system across the full editor shell.
- Added explicit help for top menus, toolbar icons, alignment/layout controls, workspace/preview commands and round-trip/dock controls.
- Added semantic tooltips for all 40 relocatable dock tabs and floating-dock L/R/B/home controls.
- Added component-aware palette tooltips generated from the 42-component registry.
- Added automatic tooltip annotation for dynamically rendered menu/workbench controls using a MutationObserver.
- Added hover and keyboard-focus presentation, viewport-aware positioning, Escape dismissal and accessible `aria-description` metadata.
- Added tooltip coverage for selects, inputs, textareas, dock splitters, document tabs and relocatable section headings.
- Added standalone/VS Code parity and dedicated tooltip regression suites.

## 2.14.0-drawio-interchange — 2026-09-08

- Added first-class Draw.io / diagrams.net importer and exporter in the relocatable Interchange workbench.
- Added multi-page `mxfile` and raw `mxGraphModel` import.
- Added compressed Draw.io page decoding and Draw.io SVG embedded-document import.
- Added editable geometry, label, fill/stroke/font, rounded/ellipse/image, opacity, rotation and group mapping.
- Added connector identity/style/routing metadata preservation for loss-minimized re-export.
- Added standard uncompressed `.drawio` export with stable cell IDs and optional prototype-interaction arrows.
- Added public `exportDrawioText()` / `importDrawioText()` APIs and standalone/VS Code parity.
- Added Draw.io round-trip and UI integration regression suites.

## 2.13.0-relocatable-docks — 2026-09-08

- Added a Qt-style relocatable dock manager for all 40 tool tabs.
- Tabs can move/reorder between left, right, and bottom docks.
- Tabs can float into movable/resizable tool windows and dock back with L/R/B controls.
- Added right-click placement menu, double-click-to-float, drag-out-to-float, and a toolbar Docks helper/reset.
- Added persisted dock layout, floating geometry, dock sizes, and internal section order.
- Added reorderable document tabs and draggable property/workbench sections.
- Added pure dock-layout model tests plus integration coverage and VS Code parity.

## 2.12.0-roundtrip-full — 2026-09-07

- Completed the full Layout Synth-inspired round-trip roadmap.
- Added official/fallback syntax adapters for Astro, TypeScript/JSX, Vue, Svelte, Python and LVGL C.
- Added Round-trip Studio with property-level selection, source diff, confidence/stale badges, history and conversion.
- Added graph-aware recursive workspace watching and source-to-design mapped-node refresh.
- Added source checkpoints, audit events and reviewed rollback.
- Added neutral-IR import/export across Astro, React, Vue, Svelte, HTML, Tkinter, NiceGUI and LVGL.
- Added unified backend adapter SDK and Plugin SDK `backendAdapters` providers.
- Added standalone and VS Code runtime parity plus regression coverage.


## 2.10.0-color-pickers — 2026-08-31

- Added universal paired text + visual color controls.
- Added structured CSS Tools, manual canvas editing and direct alignment controls.
- Preserved Penpot, Storybook, Plasmic/composition, animation, source-aware workspace and VS Code capabilities.

## 2.7.0-hermes — 2026-08-30

- Added Hermes Agent MCP and project skill integration.
