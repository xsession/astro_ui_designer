# Astro UI Designer VS Code 2.24.0

The 2.24 embedded designer includes the bundled **MProg Draw.io Example** command, Penpot-informed multi-page Prototype mode, and the same live source ↔ design loop as the standalone host.

Embeds the full Astro UI Designer 2.24 experience in a VS Code webview with workspace-aware source access.

Highlights:

- advanced multi-selection/manual editing: marquee, group transforms, align/distribute/tidy, layer order, group/ungroup, flip, lock, rulers/guides and smart snapping
- F7 page/project Simulation mode with state, navigation, overlays, flows, hotspots and event log
- Prototype mode with hotspot wires, named starting flows, page/node destinations, overlays and animation metadata
- Live Loop with manual/source-to-design/design-to-source/bidirectional-auto sync, debounce and conflict pausing
- native **Import Existing Project…** folder chooser with adapter auto-detection/review
- Qt Quick/QML plus Astro, React, Vue, Svelte, Vanilla JS/TS, Tkinter, NiceGUI, LVGL and pwtk round-trip support
- 42 relocatable/floating workbenches, editable hotkeys and Draw.io interchange
- source/workspace API, Git helpers and reviewed source round-trip
- clean-room Penpot workflow notes in `../docs/PENPOT_LIVE_WORKFLOW.md`

The embedded `designer/` source is synchronized with the standalone editor for release validation.
