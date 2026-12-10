# Export / import runnability

Round-trip Studio runs a dependency-free preflight before generated files are downloaded. It checks the expected entry files and framework-specific entry points, then exposes any diagnostics beside the generated source.

The Convert pane also offers **Download all as ZIP** and **Verify import**. Verify import regenerates the selected backend and parses it back into the neutral IR without replacing the current designer project.

The full regression command is:

```bash
npm run test:export-import
```

`tests/export-import-runnability.test.mjs` generates a shared neutral fixture for Astro, React, Vanilla JS/TS, Vue, Svelte, Tkinter, NiceGUI, LVGL, QML and pwtk. Each generated file set is imported back through the matching neutral adapter. Python targets are checked with `py_compile`; Tkinter, NiceGUI and pwtk are launched with small local stubs so headless CI does not require a display or third-party packages; LVGL C is checked with a minimal header stub; QML receives deterministic structural checks because Qt may not be installed.

The test intentionally uses duplicate component names. Exporters must produce collision-safe identifiers rather than relying on visual names being unique.
