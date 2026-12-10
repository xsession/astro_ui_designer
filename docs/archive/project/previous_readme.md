# Universal UI Designer 2.29.0 — modern multi-framework visual editor (formerly Astro UI Designer Pro)

A visual IDE for Astro and multi-framework UI work, in the style of Qt Creator / Qt Designer. It offers source round-trip, direct manipulation, deterministic UI simulation, relocatable workbenches and semantic MCP automation, all in a modern shell with dark and light themes.

## 2.29 highlights

- **Local LLM agents:** use **View → Open Design Agent** to prompt from the canvas selection and review a draft before applying it. The compact MCP server, skill, CLI runner, and Agent Link support external clients. See [Local LLM integration](../../../integrations/local-llm/README.md).
- Canvas context menus, copy/paste format, quick insert, grid/snap toggles, wheel zoom, panning and saved workspaces are back.

## 2.28 highlights

- The full Astro export is back, the export → import round trip is lossless, **Import existing project** brings in every page, and the live loop has been tested against a real folder.
- **Cross-page events:** page enter/leave hooks, custom events with payloads delivered to this page or the next, navigation by page, and shared state across pages — the same in Simulate mode and in the exported site. See `docs/multi_page_events.md`.

## 2.27 highlights

- Visual **Auto layout** controls (direction, a 3×3 alignment grid, spacing, grid columns/rows), unit dropdowns and design-token pickers in the inspector.
- Lean undo history: older steps are stored as small diffs instead of full copies.

## 2.26 highlights

- **Layers** panel (filter, rename, hide/lock, drag to reorder or nest) and a **History** panel with named, merged undo steps and Undo toasts.
- Inspector header with a breadcrumb, **drag-to-scrub** numeric labels and a **floating selection toolbar** on the canvas.
- **Start screen** with templates and recent projects. Themes: Follow System, Dark, Light, **High contrast**, plus Compact density.
- Command palette: `@` layers, `/` pages, fuzzy search.

## 2.25 highlights

- **Modern, themeable shell:** dark and light themes (title-bar toggle or `View → Toggle Dark / Light Theme`). Every chrome color comes from shared theme tokens.
- **Responsive at any width:** toolbar items collapse into a **⋯ More** menu, and each dock shows a **+N** chip with a searchable, grouped list of all its panels.
- **No more blocking browser dialogs:** toasts and in-app keyboard-accessible forms replace `alert`/`confirm`/`prompt`, so page create/edit also works inside VS Code.
- **Safer editing:** grouping flex/grid children keeps them in flow, align/distribute respect flex/grid layout, and failed edits roll back automatically.
- **Hardened local server:** API calls need the same origin, a JSON body and a per-launch token. Foreign hosts and cross-site requests are rejected.
- Full audit and fix plan: `docs/ui_ux_audit_2_25.md`.

## 2.24 highlights

- **Penpot-informed multi-page prototyping:** Prototype mode renders hotspot wires, named flow starts, page-to-page destinations, overlays and animation metadata directly over the canvas. The Prototype workbench keeps the trigger → action → destination → animation tuple editable and visible.
- **Flow preview closure:** Preview a named flow from Prototype mode (or its flow row) and jump straight into Simulation with the correct start page.
- **Live import ↔ export loop:** Live Loop supports manual, source-to-design, design-to-source and bidirectional-auto modes with debounce, conflict pausing, safe generated-file planning, explicit Import / Export / Sync controls and an audit trail. See `docs/penpot_live_workflow.md`.
- **Code/Split refresh:** `Refresh Canvas` applies the edited source buffer back into the visual model even for in-memory/browser workspaces, preserving nested routes and source identity mappings.
- **Fluent guided workflow:** an optional, persistent `Guide: On` status action keeps the current mode/page/selection visible and routes one concrete next action to Problems, Refresh Canvas, Prototype, Simulation, Save, Properties or Palette.
- **Interruption-safe re-entry:** recent recovery snapshots can be resumed from the same Next action, while the command palette keeps the last eight commands ready for keyboard navigation.
- **Immediate feedback:** the status context keeps the last action visible, and keyboard focus rings are consistent across native controls.
- **Practical CSS utilities:** CSS Tools now includes tested Flex row, Grid cards, card-surface, lift-interaction and soft-filter presets alongside the existing gradient, shadow, transition, pseudo-state and color-picker editors.

## 2.20 highlights

- **Flow-safe canvas editing:** the live canvas resolves selector-based CSS from the project and imported workspace files. New nodes inherit matching class/id/attribute rules, while flex/grid drags preview and commit sibling reorders without detaching children into overlapping absolute layers. Freeform and explicitly positioned layers keep direct geometry editing.

- **Export/import reliability:** Round-trip Studio preflights every generated target, can verify-import it without changing the current project, and downloads the complete backend as one ZIP. Tkinter output is import-safe and runnable through `build_ui()`, LVGL identifiers are collision-safe, pwtk entry filenames are normalized, and the 11-backend export/import matrix is exercised by `npm run test:export-import`.
- **Less tab overload:** Panel Navigator (`Ctrl+Shift+L`) searches every relocatable panel, while Focus mode (`Ctrl+Shift+F`) temporarily gives the canvas the full workspace. Existing drag, float, resize and persisted placement behavior is unchanged.

- **Library workflow continuation:** Assets and Libraries now provide All/Favorites/Recent scopes, derived category filters, sorting and Grid/List views for the offline catalog, with the same behavior in the VS Code webview.
- **Code / Split parity:** Code and Split modes now seed a generated Astro source surface even without a native workspace, keep the source buffer editable in memory, and expose Reload, Sync Selection and Save Source consistently in standalone and VS Code builds.
- **Offline design library:** the Assets and Libraries workbenches include a searchable, deterministic catalog of **18 color palettes, 24 style recipes and 52 inline SVG assets**, with favorites, recents, import/export and one-click application to the current project.
- **Color editing everywhere:** color-bearing inspector, CSS Tools and Design Tokens fields pair editable CSS text with native color pickers, preserving compound values such as gradients and shadows.
- **Dense Clean UI refactor:** lower-frequency toolbar commands are grouped into Edit/Arrange/Tools dropdowns, active tabs use quieter accent indicators, workbench cards are flatter, and panel/canvas contrast is reduced without removing functionality.
- **Persistent inspector disclosure:** secondary inspector sections default collapsed and each section remembers its open/collapsed state per workbench.
- **Clearer workflow grouping:** right/bottom dock strips keep all relocatable tabs but use subtle separators to make functional clusters easier to scan.
- **Draw.io reference-project workflow:** the supplied `design.drawio` is bundled verbatim and converted into an editable Astro UI Designer model rather than being used only as a screenshot/reference.
- **MProg Firmware Collector example:** load it from **Project → Load MProg Draw.io Example** or the command palette. The same source also includes a runnable Astro implementation and dependency-free preview.
- **Source-grounded mapping:** the 640 × 730 MProg GUI, menus, search/results workflow, step counter, instruction regions and manual selector follow the `GUI_design` page; the `C4-C1-Architectural_design` page is retained as architecture reference.

## Existing foundation

- **Penpot-like advanced manual editing:** multi-select, Shift/Ctrl/Cmd toggle selection, marquee selection, multi-object drag/resize/rotate, alignment, distribution, tidy spacing, group/ungroup, layer ordering, flip, lock, rulers, draggable guides, smart snapping and Alt measurement overlays.
- **Page / Project Simulation:** F7 Simulate mode plus a relocatable Simulation workbench. Run project routes, prototype flows, overlays, state, bindings, visibility conditions, form changes, delays and interaction event logs without executing arbitrary source code.
- **Expanded MCP:** semantic project summary/validation, page listing, node inspection, controlled geometry editing and arrangement, deterministic simulation sessions/events/state/reset, and contained Astro export.
- **Import Existing Project** from toolbar/menu/command palette (`Ctrl+Shift+I`) with native folder selection, adapter auto-detection and live/snapshot import review.
- **Qt Quick/QML round-trip** plus Astro, React, Vanilla JS/TS, Vue, Svelte, Tkinter, NiceGUI, LVGL and hardened pwtk/eel adapters.
- **42 relocatable tool panels** with concrete built-in behavior, floating windows, draggable splitters, persisted layouts and editable hotkeys.
- **Safe page entities:** create/edit/duplicate/delete project pages with reference repair and last-page protection.
- Draw.io / diagrams.net import/export, Component Lab, animation, CSS tools, design tokens, Git, prototype/comments/inspect, multi-platform interchange and VS Code integration.

## Run

```bash
npm install
npm start
```

The standalone host defaults to `http://127.0.0.1:8766`.

To run the Electron desktop app after installing dependencies:

```bash
npm run desktop
```

`npm run desktop:pack` creates an unpacked app in `release/`, and `npm run desktop:dist` builds installers for the current platform. The desktop app starts its own local designer host on port 18766 and stops it when the app closes. Set `ASTRO_UI_DESIGNER_DESKTOP_PORT` to a different fixed port if needed; keep it consistent to retain the desktop app’s local browser storage. Python with Tkinter is still needed for Tkinter previews.

## Test

```bash
npm test
npm run test:advanced
npm run test:simulation
npm run test:functional
npm run test:import
npm run test:export-import
npm run test:roundtrip
npm run test:drawio
npm run test:tooltips
npm run test:visual
npm run test:hardening
npm run test:e2e        # headless Chrome; set CHROME_PATH, REQUIRE_BROWSER=1 to fail when missing
npm run test:vscode
npm run test:hermes
npm run test:mprog
```

GitHub Actions runs the full suite on Linux with a virtual display and runs round-trip, VS Code, and browser checks on Windows and macOS. Successful Linux runs upload the VS Code extension package; desktop jobs upload unsigned Linux, Windows, and macOS packages as workflow artifacts. The workflow can also be started manually from the Actions tab.

Use **Sync → Learn a Framework…** to derive a reusable static Python GUI importer from workspace examples. Learned plugins can be exported as JSON; see [project import](../../features/project_import.md#learn-a-python-gui-framework) for supported patterns and limitations.

## Upstream baseline

The newest `xsession/astro_ui_designer` `main` verified for this release is:

`b4e8f4649c6cb34a7dd348b27abce0c39f641e0f` — `Reorganize docs into features/, c4/, and medical_device_firmware/ (2.18.1)`.

That commit is documentation/settings-only relative to the 2.18 runtime (`8034743…`): the designer runtime sources are unchanged. 2.20 therefore retains the validated 2.19 dense-clean runtime and adds the Draw.io-derived reference-project workflow described here. See `PROJECT_BUILD_MANIFEST.md` for provenance.

## Bundled MProg reference project

- `examples/mprog-firmware-collector/reference/design.drawio` — the supplied design, retained verbatim.
- `examples/mprog-firmware-collector/designer-project.json` — editable designer project generated from `GUI_design`.
- `examples/mprog-firmware-collector/src/` — functional Astro implementation.
- `examples/mprog-firmware-collector/preview/index.html` — dependency-free preview.
- `examples/mprog-firmware-collector/DESIGN_MAPPING.md` — source-cell mapping and explicit implementation additions.

Regenerate the editable project with `npm run generate:mprog`.

## Documentation

- `docs/drawio_reference_project.md` — reference-project workflow and MProg design grounding.
- `docs/ui_ux_refactor_2_19.md` — dense-clean UI review, hierarchy changes and progressive disclosure.
- `docs/ui_ux_deepsearch_2_21.md` — clean-room research synthesis for catalog browsing, responsive layout intent, design-token contexts and VS Code webview parity.
- `docs/advanced_manual_editing.md` — multi-selection, transforms, alignment, spacing, grouping, rulers/guides and measurements.
- `docs/direct_manipulation.md` — single-object drag/resize/rotate and responsive geometry behavior.
- `docs/simulation.md` — page/project simulation semantics and limitations.
- `docs/penpot_live_workflow.md` — clean-room Penpot-informed pages, flows, event interactions and live round-trip workflow.
- `docs/css_tools.md` — CSS breakpoint/state editing and tested quick presets.
- `docs/adhd_fluent_workflow.md` — research-grounded focus, orientation, recovery and guided-next-step workflow.
- `docs/mcp.md` — semantic MCP tools, mutation boundaries and simulation APIs.
- `docs/project_import.md` — existing-project browser and adapter review.
- `docs/qml_roundtrip.md` — Qt Quick/QML import/patch/export.
- `docs/functionality_audit.md` — built-in workbench audit.
- `docs/hotkeys.md` — editable shortcut architecture.
- `docs/page_entities.md` — page lifecycle and deletion repair.
- `docs/relocatable_docks.md` — docking/floating behavior.
- `docs/drawio_interchange.md` — diagrams.net interchange.
- `docs/layout_synth_roundtrip_integration.md` — source round-trip architecture.
- `docs/pwtk_roundtrip_review.md` — pwtk adapter review/hardening.
- `docs/tooltips.md` — global tooltip system.

## Direct manipulation quick reference

In Design mode, any unlocked non-root component can be manipulated directly. Multi-select with Shift/Ctrl/Cmd-click or marquee-select from the root canvas. Selection handles operate on the group bounds; transforms use top-level selected nodes so selecting a parent and its descendant never double-applies geometry. A real move detaches normal flow items only when positional geometry is required.

## Simulation quick reference

Press **F7** or click **Simulate**. Choose page/project scope, flow, start page and viewport. The runtime inspector exposes state, overlays, hotspots and event history. Simulation interprets the designer model; it is deliberately not a replacement for the actual Astro/Vue/QML/Python/native runtime.

## MCP quick reference

```bash
ASTRO_UI_PROJECT_ROOT=/path/to/project npm run mcp
```

The MCP server reads `designer-project.json` or `.astro-ui.json` in that root. Semantic mutation tools modify only that project file, and Astro export is constrained to the configured root.

## Provenance

This source package records the verified upstream `main` head listed above. Because that newest commit only reorganizes/adds documentation and editor settings, the runtime source remains the validated 2.18/2.19 foundation. The 2.20 Draw.io-reference changes are applied in the local release tree. This package does not imply the 2.20 changes were pushed to upstream `main`.
