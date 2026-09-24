# Astro UI Designer 2.20.0 — validation

**Integrated version:** `2.20.0-drawio-reference-project`  
**Date:** 2026-09-23

## Upstream review

Newest verified upstream `main`:

`b4e8f4649c6cb34a7dd348b27abce0c39f641e0f` — `Reorganize docs into features/, c4/, and medical_device_firmware/ (2.18.1)`.

A commit comparison against runtime commit `803474319d39937026d254460c21f471e5103d4f` shows the newest upstream delta is restricted to `.vscode/settings.json` and documentation additions/renames. No standalone, VS Code designer runtime, round-trip, simulation, MCP or application-model source changed in that commit. The 2.20 local release therefore retains the already validated 2.19 runtime and applies the new Draw.io-derived reference-project work to it.

## Uploaded design grounding

The supplied `design.drawio` is retained verbatim at:

`examples/mprog-firmware-collector/reference/design.drawio`

Its two pages are used according to what the source supports:

- `GUI_design`: concrete visual source for the MProg application.
- `C4-C1-Architectural_design`: architecture reference only.

The GUI's main application frame (`mxCell 2`) is 640 × 730. The generated designer project keeps those dimensions and maps the title, menu triggers, search/results area, step counter, Next Step, instruction-image area, operator instructions and manual-selector concepts into editable nodes.

The drawing does not provide a complete firmware catalog or executable programmer contracts. Demo EB/EL values and programming-step instructions in the runnable example are therefore clearly marked as implementation fixtures rather than source-derived facts. The browser example does not claim to implement the external OpenOCD/OpenFPGALoader/PICkit/XDS110 hardware architecture shown on the C4 page.

## Delivered reference-project forms

- editable Astro UI Designer JSON
- `.astro-ui.json` project copy
- bundled one-click Project-menu/command-palette example
- functional Astro application source
- dependency-free HTML preview
- original Draw.io source
- generated Draw.io export from the editable model
- source-cell design mapping documentation

## Functional validation

- aggregate regression: **34/34 PASS**
- MProg source/model/simulation regression: **PASS**
- 42 relocatable workbenches preserved
- direct manipulation / advanced manual editing: **PASS**
- page/project Simulation: **PASS**
- semantic MCP + Hermes skill: **PASS**
- project import / workspace source scanning: **PASS**
- QML and pwtk round trip: **PASS**
- Draw.io import/export: **PASS**
- global tooltips: **PASS**
- dense-clean UI regression: **PASS**
- offline design library (18 palettes, 24 styles, 52 assets): **PASS**
- library browser scopes, filters, sorting and Grid/List views: **PASS**
- responsive flex/grid layout controls (wrap, alignment, auto-flow and tracks): **PASS**
- Code/Split source surfaces and static toolbar action audit: **PASS**
- VS Code source smoke: **PASS**
- VSIX 2.20 packaging: **PASS**

## Static / runtime integrity

- 125 JS/MJS files pass `node --check`.
- 161 runtime relative imports resolve with zero missing.
- standalone and VS Code shell/app/CSS sources remain byte-identical.
- standalone and VS Code MProg bundled-model files remain byte-identical.
- MProg generator is deterministic for the designer JSON.
- live local host/API smoke returned HTTP 200 for the editor, workspace API and bundled MProg example.

## Responsive validator note

The editable MProg designer project deliberately reproduces a fixed 640 × 730 desktop application frame. The generic Astro UI Designer validator also audits narrow mobile widths, so it can report overflow warnings for this desktop reference model. Those warnings are not silently suppressed. The separate runnable HTML/Astro MProg implementation uses CSS scaling/adaptation for smaller viewports.

## Environment limitation

The release environment did not contain the MProg example's Astro dependency locally and internet installation is disabled, so no native `astro build` is claimed for the dedicated example. The browser-independent application JavaScript is syntax-valid, the dependency-free preview is included, and the editor/model/simulation integration is fully regression-tested.

## Result

**PASS.** The supplied Draw.io is represented as a source-grounded editable MProg project inside Astro UI Designer and as a runnable application example, without replacing unsupported architecture details with invented implementation claims.
