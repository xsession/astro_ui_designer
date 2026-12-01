# Astro UI Designer 2.24.0 — test report

**Release:** `2.24.0-penpot-live-loop`  
**Date:** 2026-09-23

## Aggregate regression

`npm test`: **PASS — 38/38 suites**

The aggregate includes model, round-trip engine/SDK/history/UI/node/conversion/plugin/app bridge, pwtk, QML, Draw.io, workspace scanning/import, runtime module checks, relocatable docks, tooltips, Component Lab, hotkeys, page entities, workbench functionality, direct manipulation, advanced manual editing, simulation, dense-clean UI, MProg Draw.io reference-project regression, design-library catalog/browser coverage, responsive flex/grid layout controls, CSS utility presets and Code/Split source-surface coverage.

## MProg / Draw.io reference project

`npm run test:mprog`: **PASS**

Verified:

- supplied Draw.io contains `GUI_design` and `C4-C1-Architectural_design`
- GUI application frame `mxCell 2` is exactly 640 × 730
- source GUI labels are present
- architecture-reference labels are present
- generated designer project is one editable route/page with stable MProg node IDs
- File menu show action works in deterministic Simulation
- Next Step updates the step label and operator instruction
- Settings → Manual selector exposes the selector modal
- generated designer JSON, `.astro-ui.json`, standalone bundled example and VS Code bundled example are byte-identical
- generated Draw.io export reimports successfully
- Astro source, CSS, JS, dependency-free preview and design-mapping docs exist

`npm run generate:mprog` is byte-deterministic for the generated designer model after source stabilization.

## Specialized suites

| Command | Result |
| --- | --- |
| `npm run test:advanced` | PASS |
| `npm run test:simulation` | PASS |
| `npm run test:roundtrip` | PASS — 12/12 round-trip groups |
| `npm run test:drawio` | PASS — 2/2 |
| `npm run test:tooltips` | PASS — 2/2 |
| `npm run test:functional` | PASS |
| `npm run test:import` | PASS |
| `npm run test:hermes` | PASS — MCP + skill |
| `npm run test:visual` | PASS |
| `npm run test:vscode` | PASS |
| `npm run package:vscode` | PASS — VSIX 2.24.0 |

## Static integrity

- JS/MJS files syntax checked with `node --check`: **125**, zero failures.
- Runtime relative imports resolved: **161**, zero missing.
- standalone ↔ VS Code `index.html`: **PASS**.
- standalone ↔ VS Code `styles.css`: **PASS**.
- standalone ↔ VS Code `js/app.js`: **PASS**.
- standalone ↔ VS Code bundled MProg project JSON: **PASS**.
- MProg application JS syntax: **PASS**.

## Host smoke

A real local designer host was started with `launch-designer.mjs --no-browser`.

- `/`: HTTP 200
- `/api/workspace/info`: HTTP 200 and valid workspace capability JSON
- `/examples/mprog-firmware-collector.json`: HTTP 200, valid JSON, project `mprog-firmware-collector`, 1 page

The application preview is also provided as dependency-free HTML because the validation environment does not have the MProg example's Astro dependency installed locally and external package installation is not part of this release test.
