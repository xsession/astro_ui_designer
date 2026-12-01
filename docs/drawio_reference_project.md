# Draw.io reference-project workflow — 2.20

Astro UI Designer 2.20 can ship a concrete application reference project derived from a diagrams.net/Draw.io source without discarding the original drawing.

## Supplied source

The bundled source for this release is:

`examples/mprog-firmware-collector/reference/design.drawio`

It is copied verbatim from the user-supplied `design.drawio` and remains the visual/architecture source of truth.

The file contains two diagrams:

- `GUI_design` — the operator-facing **MProg - Firmware Collector** layout.
- `C4-C1-Architectural_design` — firmware-repository/programmer architecture reference.

## GUI mapping

The main GUI frame is Draw.io `mxCell id="2"` and is exactly **640 × 730 px**. The generated editable designer project uses that frame as its canvas rather than importing the surrounding menu callouts as permanently visible objects.

The source-derived application structure includes:

- MProg product title
- File / Recents / Settings / Help menu triggers
- firmware search field
- Results area
- current/total step display
- Next Step control
- instruction image region
- operator instruction region
- File menu Save / Exit choices
- Recents concept
- Settings Dark / Light / Manual selector choices
- Help Tutorial / About choices
- Release / Product type / Modality / Subsystem / Component manual selector

The original Draw.io popup/callout elements are interpreted as transient menus or modal UI in the functional implementation.

## Designer project

Run:

```bash
npm run generate:mprog
```

This regenerates:

- `examples/mprog-firmware-collector/designer-project.json`
- `examples/mprog-firmware-collector/mprog-firmware-collector.astro-ui.json`
- bundled standalone/VS Code example JSON

The project is available from **Project → Load MProg Draw.io Example** and from the command palette.

The generated model preserves Draw.io provenance in `design.interchange.sourceReference` and provides stable IDs for the major interactive controls so Simulation and regression tests can address them deterministically.

## Functional Astro example

`examples/mprog-firmware-collector/src/` implements the wireframe as an operable Astro application. It adds the minimum runtime fixture data needed to demonstrate the interactions that the drawing implies: EB/EL search results and example programming-step text.

Those sample identifiers and step descriptions are **not sourced from the Draw.io file**. They are explicitly test/demo fixtures. The visual labels, layout, menu choices and manual-selector categories are source-derived.

A dependency-free copy lives at `examples/mprog-firmware-collector/preview/index.html` for inspection without installing Astro.

## Architecture page

`C4-C1-Architectural_design` contains elements such as `fw-repo`, `Mprog gui`, `config file`, `mprog_package`, `programmers interfaces`, `openocd_driver`, `openfpgaloader_driver`, MCU/FPGA targets, OpenOCD, OpenFPGALoader, PICkit, XDS110 and JTAG variants.

This page is retained and documented as architecture reference. The Draw.io source does not provide enough implementation-level contracts to claim that those external systems or hardware programmers are implemented by the browser reference application.

## Regression guarantees

`tests/mprog-design-reference.test.mjs` verifies the source geometry/labels, generated project metadata, key model nodes, Simulation behavior, functional app files, bundled loader command and standalone/VS Code example parity.
