# MProg Firmware Collector — Draw.io-derived reference project

This example is built from the supplied `design.drawio`. The first Draw.io page, `GUI_design`, contains a 640 × 730 application frame (`mxCell id="2"`). That frame is the geometry source of truth for the editable designer project.

## Included outputs

- `reference/design.drawio` — original supplied reference, retained verbatim.
- `designer-project.json` — editable Astro UI Designer project generated from the GUI frame.
- `mprog-firmware-collector.astro-ui.json` — same model with a project-oriented extension.
- `generated/mprog-firmware-collector.drawio` — Draw.io export generated back from the editable model.
- `src/pages/index.astro` — functional Astro implementation.
- `src/styles/mprog.css` — visual implementation mapped to the wireframe.
- `src/scripts/mprog.js` — search, recents, workflow stepping, theme, save/exit simulation, help and manual-selector behavior.
- `preview/index.html` — dependency-free preview.
- `DESIGN_MAPPING.md` — source-cell mapping and source-vs-fixture boundary.
- `OPEN_IN_ASTRO_UI_DESIGNER.md` — loading instructions.

## Open in the designer

Start Astro UI Designer 2.20 and choose **Project → Load MProg Draw.io Example**, or search for **Load MProg Draw.io Example** in the command palette.

The generated project can also be regenerated from the bundled source with:

```bash
npm run generate:mprog
```

from the parent Astro UI Designer repository.

## Reference mapping

The main frame follows the Draw.io geometry: 640 × 730 px, 30 px window chrome, 50 px product title, 30 px menu bar, 280 px left search/results workflow, and 270 px right instruction column. The external Draw.io notes/menu callouts are interpreted as popup menus and the manual selector rather than permanently visible canvas elements.

The second Draw.io page (`C4-C1-Architectural_design`) is retained as architectural reference. It describes the firmware repository, package/programmer interfaces and external programming tools/targets. It is not rendered as an end-user application page and is not treated as proof that those hardware integrations are implemented in this browser example.

## Functional fixture boundary

The Draw.io wireframe defines UI labels, menu choices and structure but does not specify a full firmware catalog or complete programming procedure. The runnable sample therefore adds a small local EB/EL dataset and sample step text to make the UI testable. These records are implementation fixtures, not information extracted from the drawing.
