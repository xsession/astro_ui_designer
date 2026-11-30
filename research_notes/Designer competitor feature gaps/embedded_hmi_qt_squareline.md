# Embedded/HMI UI design tools (Qt Design Studio, SquareLine Studio, LVGL Pro, TouchGFX, EEZ Studio, Crank Storyboard): feature gaps vs. our baseline

Research date: 2026-11-30. Tool versions referenced: Qt Design Studio 4.8.x LTS (docs 4.8.2; 4.8.3 latest point release found), SquareLine Studio 1.6.3 (30 Oct 2026), LVGL Pro Editor ("v2.0" banner, downloads listed as Editor/CLI v1.2.1), TouchGFX 4.27.0 (Oct 2026), Qt for MCUs 2.11, Crank Storyboard 9.0, EEZ Studio (GPL-3.0, release up to ~v0.28 seen).

## What standout features do these tools have in 2026 that our baseline lacks?

### Takeaway
The biggest gaps are on the embedded-target side: device/target profiles (color depth, non-square pixels), font/image conversion pipelines (dither, optimal pixel format, compression, linker sections), C code export with board templates and build-system projects, hardware/on-device preview, memory/performance profiling, design-tool bridges (Figma/Photoshop/Illustrator/Sketch/XD), and recorded UI tests. Qt Design Studio also has a full timeline/states/transitions editor plus 3D/effects, and has added an agentic, MCP-based AI assistant. Our baseline already covers some areas that competitors advertise: states per node, timeline animation, bindings, tokens/themes and prototype mode. Those are less of a gap.

### Cited Findings

**Qt Design Studio (QDS) 4.8 LTS**
- 4.8 (Oct 2025) is an LTS release with up to five years of support. It adds a new internal QML code model and a "Project Storage" backend optimized for visual GUI creation. File and component switching is about 50% faster and Bridge imports about 5x faster. Login now goes through the system browser. Experimental features can be toggled with a [beta] tag. Required libraries are bundled, so handoff to a developer IDE works offline. Qt is "exploring" open-sourcing the Bridges — [Qt blog: QDS 4.8 released](https://www.qt.io/blog/qt-design-studio-4.8-released)
- Feature areas in the docs (v4.8.2):
  - States, transitions with an animated transition editor, timeline animations, easing-curve and curve editing, morph and skeletal animation.
  - Connections (property bindings, signals). Data models and placeholder data, simulated logic (JavaScript), and simulated dynamic systems (Simulink).
  - 2D bridges for Adobe Illustrator, Photoshop, XD, Figma (with a Figma Bridge template) and Sketch.
  - 3D (scenes, materials/shaders, instancing, 3D repeaters), 2D/3D effects, Effect Composer and particles.
  - Previews on desktop and device, Qt Design Viewer for online sharing, and a UI viewer for Android.
  - MCU projects with an SDK compatibility matrix, QML debugging and QML performance profiling, translations import/export, Git integration, and annotations.
  — [Qt Design Studio docs 4.8.2](https://doc.qt.io/qtdesignstudio/index.html)
- 4.8.1 (Nov 2025) added an AI Assistant in beta that generates UI without QML knowledge, for commercial license holders only, along with many MCU workflow fixes — [search summary of Qt blog 4.8.1](https://www.qt.io/blog/qt-design-studio-4.8.1-released?hsLang=en)
- 4.8.2 (6 May 2026) rebuilt the assistant as a "fully agentic AI Assistant powered by the Model Context Protocol". It works project-wide, reads files, creates and modifies components, and runs a plan, tool, execute and check loop with every step visible. It supports Anthropic, Google and OpenAI models, can switch provider mid-conversation, is available to all users and can be extended with external MCP servers. The bundled Qt Kit moved from 6.8.5 to 6.8.7 — [Qt blog: QDS 4.8.2](https://www.qt.io/blog/qt-design-studio-4.8.2-released)
- 4.8.3 improved the Figma workflow and made two MCU properties editable (Text.lineHeight and rotation). It also includes an OpenSSL security update — [search summary of Qt blog 4.8.3](https://qt.io/blog/qt-design-studio-4.8.3-released) (I have not verified the details on the page itself).

**Qt for MCUs (QDS's MCU target runtime)**
- The resource compiler `qulrcc` prepares image and font resources from declarations — [Qt for MCUs 2.11 resources](https://doc.qt.io/QtForMCUs-2.11/qtul-resources.html)
- The memory optimization guide covers PNG/RLE compression (QUL_RESOURCE_COMPRESSION) and placing resources in a separate storage section. Per Qt's profiling, the demos use no more than 11 kB of stack — [Qt for MCUs 2.11 memory optimization](https://doc.qt.io/QtForMCUs-2.11/performance-guide-memory-optimization.html)
- Performance logging reports performance metrics and memory footprint for Qt Quick Ultralite apps — [Qt for MCUs performance logging](https://doc.qt.io/QtForMCUs-2.11/qtul-performance-logging.html)
- 2.11 reduced the footprint for apps that don't use PathSvg — [Qt for MCUs 2.11 changes](https://doc.qt.io/QtForMCUs/qtul-changes211.html)

**SquareLine Studio (LVGL), 1.5 to 1.6.3**
- Exports C or Python (MicroPython) projects. Panels include Animation, Assets, Font manager, Hierarchy, History, Screens, Inspector and Error. Documented features include styles, global colors and themes, events and actions, Open Board Platform (OBP) board templates, components, multilanguage support, assets on an external drive and command-line export — [SquareLine docs 1.6](https://docs.squareline.io/docs/squareline)
- Changelog highlights — [SquareLine changelog](https://docs.squareline.io/docs/miscellanos/changelog)
  - **1.6.0 (8 Jan 2026):** LVGL 9.3 support and removal of LVGL 8.3.6. Custom linker sections for image data. Option to save screens in separate files for parallel work. New M5Stack and other boards. Extended click area for all widgets.
  - **1.6.1 (22 Apr 2026):** Image dither for low bit-depth displays, screenshot export and configurable event order.
  - **1.6.2 (10 Aug 2026):** LVGL 9.5. Images exported in the most suitable LVGL image format, SVG widget, state inheritance, offline license activation and full Apple-silicon support.
  - **1.6.3 (30 Oct 2026):** LVGL 9.6. Built-in font converter, "physical preview" for screens with non-square pixels, and identical exported code formatting across OSes.
  - **1.5.x (2024–2025):** Screen groups, snappable scroll, screen transition "out" phases, UI destroy functions, re-localization functions, .slp export paths for multi-user workflows, warnings for missing assets and components, and new Elecrow, Renesas RA6M3 and Nuvoton boards. OBP templates for cmake_sdl, Eclipse SDL and VS Code SDL simulators.
- The 1.6.1 announcement (dated 24 Apr 2026 by the forum post, 22 Apr in the changelog) lists dither, Export Screenshots and the return of Label recolor in LVGL 9.3 — [SquareLine forum](https://forum.squareline.io/t/squareline-studio-1-6-1-now-available/6390)

**LVGL Pro (official LVGL editor)**
- UI is authored as modular XML (components, widgets, screens), which suits Git, automation and AI. XML can be exported to C or loaded at runtime with no recompile.
- Pixel-perfect live preview with an inspector for measuring spacing and adjusting size and position. Record-and-run UI tests, translations, timeline animations and data bindings.
- A Figma plugin syncs styles and images; full element and screen sync is "on the way".
- Online sharing via GitHub plus viewer.lvgl.io. A CLI validates XML, generates C, bundles files and runs tests in CI.
- Royalty-free licensing with a free start, yearly seats and product licensing.
- The page carries a "v2.0" banner while the download section lists v1.2.1, so the versioning is inconsistent.
— [lvgl.io/editor](https://lvgl.io/editor)
- The preview uses real LVGL rendering. Bindings can be tested in the preview without reflashing. Tests catch visual and behavioral regressions. Languages can be switched in the preview. A VS Code project template runs the UI on the desktop — [LVGL Pro Editor overview](https://lvgl.io/docs/pro/editor/overview.mdx)
- Runs as a desktop app (Windows/Linux/macOS), a VS Code extension or in a browser. Has a Subjects tab (observer-pattern data). Custom-code components can't be loaded from XML at runtime — [LVGL XML editor overview](https://lvgl.io/docs/open/xml/editor/overview.mdx); [LVGL XML intro](https://lvgl.io/docs/open/xml/intro.mdx)
- The Figma plugin shows style properties for copy-paste and node IDs, so styles can be pulled from Figma into the XML with one click or one CLI command. It works without a Figma subscription — [LVGL Pro Figma docs](https://docs.pro.lvgl.io/tools/figma.html)

**TouchGFX (ST)**
- **4.26.0 (17 Sep 2025):**
  - Designer: reorder and duplicate interactions, duplicate typography, a setting for the text bitmap compression cache size.
  - Core: ST Arm Clang support, an L8 external dynamic bitmap, a partial framebuffer strategy for LTDC displays and 4bpp font compression.
  - Nearest-neighbor image scaling and a DMA2D speedup.
  — [TouchGFX changelog](https://support.touchgfx.com/docs/miscellaneous/changelog); [ST community 4.26](https://community.st.com/stm32-software-tools-165/touchgfx-4-26-0-now-available-with-latest-updates-and-fixes-157911)
- **4.26.1 (2 Mar 2026):** support for STM32H5F5/E5 and H5F4/E4 with Chrom-ART 2 — [ST community 4.26.1](https://community.st.com/stm32-mcus-touchgfx-and-gui-33/x-cube-touchgfx-4-26-1-is-out-163489)
- **4.27.0 (announced 6 Oct 2026):**
  - Hybrid double buffering: external RAM framebuffers plus internal SRAM render blocks.
  - Delta-compressed bitmap animations to save flash (code only, no Designer support yet).
  - An asset-bank offset for OTA and runtime asset updates.
  - SVGImage::getSVGId and dynamicBitmapClear.
  - Faster text on NeoChrom.
  — [ST community 4.27.0](https://community.st.com/stm32-software-tools-165/touchgfx-4-27-0-is-now-available-with-the-latest-updates-and-fixes-168733)

**EEZ Studio**
- GPL-3.0 and free. Supports LVGL 8.x and 9.x. Generates code for STM32CubeIDE and the Arduino IDE. EEZ Flow is a flowchart-based low-code logic tool; projects that use Flow are MIT and must link eez-framework. Runs on Windows, macOS, Linux and Raspberry Pi — [GitHub eez-open/studio](https://github.com/eez-open/studio)
- Flow handles screen changes, widget properties and variables — [EEZ Studio wiki Q&A](https://github.com/eez-open/studio/wiki/Q&A)

**Crank Storyboard 9.0**
- New Text Field, Accordion, Date Picker and Radio Button components, plus "Enhanced Testing Features" — [Crank: Storyboard 9.0 announcement](https://www.cranksoftware.com/resources/blogs/Design-without-constraints-develop-without-limits-announcing-Storyboard-90)
- Enhanced Figma import and re-import of changed design files — [Crank Figma import blog](https://www.cranksoftware.com/resources/blogs/How-to-import-Figma-design-files-into-Storyboard); [Storyboard 9.0 webinar](https://info.cranksoftware.com/storyboard-9-0-product-release-webinar)
- Prototypes can be validated in a simulator or on target hardware — [Logic: Storyboard Designer](https://logic.nl/tools/ui-builder/storyboard-designer)

### Inferences
- **Gap list vs. our baseline (features none of our list covers):**
  1. Target/device profiles (color depth, non-square pixel aspect, board templates via SquareLine OBP and QDS MCU kits).
  2. Embedded asset pipeline: font converter with glyph ranges and bpp, image pixel-format selection, dithering, compression (RLE/PNG/L8/4bpp fonts), linker or section placement.
  3. C or MicroPython code export with build scaffolding (CMake/SDL simulator, STM32CubeIDE, Arduino, VS Code).
  4. Hardware preview or on-device viewers (QDS Android viewer and device preview; Storyboard on target).
  5. Memory and performance profiling (QML profiler, Qt for MCUs footprint logs).
  6. Figma, Photoshop, Illustrator, Sketch and XD bridges with re-import or sync.
  7. Recorded UI regression tests runnable from a CI CLI (LVGL Pro, Storyboard).
  8. Visual logic flow editor (EEZ Flow) or a state/transition editor (QDS states and transitions).
  9. Online share/viewer links (Qt Design Viewer, viewer.lvgl.io).
  10. Agentic AI assistant with MCP (QDS 4.8.2). We already ship local LLM agents and MCP (commit c931ffe), so this may be parity rather than a gap.
  11. Translations and localization management with language switching in preview (LVGL Pro, SquareLine, QDS).
  12. Runtime-loadable UI description (LVGL XML), which partly mirrors our source round-trip.
  13. 3D, particles and shader effects (QDS only).
- Our LVGL adapter would benefit most from matching LVGL Pro's XML format (components, subjects, styles), because LVGL is converging on XML as its interchange format. A round-trip with LVGL XML might be more strategic than C-only round-trip. This is an inference, not stated by LVGL.
- A cheap, differentiating step would be a minimal "target profile" (resolution, color depth, pixel aspect, font bpp) plus estimating image and font memory from those settings. All the MCU tools surface these details and our baseline has none.

### Gaps
- I could not confirm what changed in LVGL Pro "v2.0" or when it shipped: the page shows a v2.0 banner but downloads at v1.2.1. Pricing tiers were not retrieved.
- I did not fetch the full QDS 4.8.3 page, so the Figma-workflow details come only from a search summary.
- I did not verify whether SquareLine has a Figma import (none is mentioned in the 1.5 to 1.6 changelog), or the current state of its MicroPython export.
- I did not retrieve details of TouchGFX Designer's simulator, image converter UI or memory report, nor details of Crank Storyboard's testing, Lua or backend data model.
- I found no source quantifying memory-budget estimation inside any designer UI. Qt for MCUs and TouchGFX do this through build or logging tools, not in the canvas.

## What workflows do embedded UI teams rely on (simulation, on-device testing, asset conversion)?

### Takeaway
Teams commonly follow a common loop: design (often in Figma) and bridge or sync it into the tool, build in a WYSIWYG editor that uses the real runtime renderer, run on a desktop simulator (SDL/VS Code/Eclipse templates or the QDS preview), export C or QML into a board-specific project, flash and test on device, then tune memory (compression, framebuffer strategy, asset placement). CI CLIs and online viewers for stakeholder review are increasingly common.

### Cited Findings
- **Real-renderer preview:** The LVGL Pro preview uses real LVGL rendering and matches the device. Bindings can be tested without reflashing, and a VS Code template runs the UI on the desktop — [LVGL Pro Editor overview](https://lvgl.io/docs/pro/editor/overview.mdx)
- **CI and stakeholder review:** The LVGL Pro CLI validates XML, generates C and runs tests in CI/CD. viewer.lvgl.io lets non-developers view, test or modify the UI from GitHub — [lvgl.io/editor](https://lvgl.io/editor)
- **SquareLine simulator and boards:** SquareLine ships OBP templates for cmake_sdl, Eclipse SDL and VS Code SDL simulators, plus vendor board templates (Elecrow, Renesas, Nuvoton, M5Stack) — [SquareLine changelog](https://docs.squareline.io/docs/miscellanos/changelog)
- **SquareLine multi-user work:** Screens can be saved in separate files and export paths live in .slp — [SquareLine changelog](https://docs.squareline.io/docs/miscellanos/changelog)
- **QDS preview and sharing:** QDS covers desktop preview, device preview, a UI viewer for Android, Qt Design Viewer for online sharing, and "Jump to the Code" handoff to Qt Creator — [QDS docs](https://doc.qt.io/qtdesignstudio/index.html)
- **QDS simulated backends:** Placeholder data, JavaScript-simulated logic and Simulink-simulated dynamic systems stand in for a missing backend — [QDS docs](https://doc.qt.io/qtdesignstudio/index.html)
- **Asset conversion:**
  - Qt for MCUs: qulrcc with PNG/RLE compression and separate storage sections — [Qt for MCUs memory optimization](https://doc.qt.io/QtForMCUs-2.11/performance-guide-memory-optimization.html)
  - SquareLine: dither, automatic optimal LVGL image format, built-in font converter and linker sections for image data — [SquareLine changelog](https://docs.squareline.io/docs/miscellanos/changelog)
  - TouchGFX: 4bpp font compression, a text bitmap compression cache, L8 bitmaps and delta-compressed animations — [TouchGFX changelog](https://support.touchgfx.com/docs/miscellaneous/changelog); [ST 4.27.0](https://community.st.com/stm32-software-tools-165/touchgfx-4-27-0-is-now-available-with-the-latest-updates-and-fixes-168733)
- **Framebuffer and OTA tuning:** Hybrid double buffering, partial framebuffers and asset-bank offsets for OTA updates are part of the TouchGFX workflow — [ST 4.27.0](https://community.st.com/stm32-software-tools-165/touchgfx-4-27-0-is-now-available-with-the-latest-updates-and-fixes-168733)
- **Profiling:** Qt for MCUs performance logging reports metrics and memory footprint — [Qt for MCUs performance logging](https://doc.qt.io/QtForMCUs-2.11/qtul-performance-logging.html)
- **Figma-first design:** LVGL Pro's plugin pulls styles by node ID through the CLI — [LVGL Pro Figma](https://docs.pro.lvgl.io/tools/figma.html). Crank supports Figma re-import — [Crank blog](https://www.cranksoftware.com/resources/blogs/How-to-import-Figma-design-files-into-Storyboard). QDS has a Figma Bridge template — [QDS docs](https://doc.qt.io/qtdesignstudio/index.html)

### Inferences
- Our "deterministic page simulation (no device emulation)" is closest to these tools' desktop previews. The missing piece is fidelity: they render with the actual runtime (LVGL or Qt Quick) instead of an approximation. Embedding LVGL compiled to WASM in our browser canvas would close this gap. That is an inference; LVGL does publish a browser viewer, which suggests a WASM build is feasible.
- An export of SDL/CMake simulator project scaffolding (like SquareLine OBP) would be a low-effort, high-value addition to our LVGL adapter.

### Gaps
- I found no first-hand survey data on how widespread each workflow step is; the description above is assembled from vendor docs.
- I did not verify the specifics of TouchGFX Designer's simulator or Crank's on-target deploy flow.

## What do users praise/criticize?

### Takeaway
Little first-hand 2025–2026 review content surfaced. Forum sentiment says SquareLine is feature-rich but has been called crashy and lags LVGL widget coverage, and its future direction is uncertain after LVGL ended the partnership. EEZ Studio is praised as free and stable but criticized as less intuitive and missing flex/grid (an older comment). LVGL built its own editor partly because of the split. For Qt Design Studio, Qt's own release notes implicitly concede past performance and code-model problems.

### Cited Findings
- LVGL ended its collaboration with SquareLine. SquareLine said it would keep supporting LVGL but wants to become a broader cross-platform UI solution — [LVGL forum: LVGL ends collaboration with SquareLine](https://forum.lvgl.io/t/lvgl-ends-its-collaboration-with-squareline-studio/14638)
- Users reported that SquareLine doesn't support all LVGL widgets (meter missing), suffered "constant crashes and bugs" and is costly. EEZ Studio was called "by far way more stable" but lacking grid/flex and not intuitive. A user said LVGL needed a new partner or its own software — [LVGL forum: LVGL Editing Tools](https://forum.lvgl.io/t/lvgl-editing-tools/18641); [LVGL forum: EEZ Studio thread](https://forum.lvgl.io/t/free-and-open-source-eez-studio/12954?page=3) (these comments are probably from 2024 and may be outdated)
- Qt said its old QML code model "was never optimized for WYSIWYG GUI creation". That motivated the 4.8 rewrite, with about 50% faster file switching and about 5x faster Bridge imports — [Qt blog 4.8](https://www.qt.io/blog/qt-design-studio-4.8-released); [AlternativeTo news](https://alternativeto.net/news/2025/10/qt-design-studio-4-8-debuts-new-qml-code-model-and-project-storage)
- The QDS 4.8.1 AI assistant was initially limited to commercial license holders; 4.8.2 opened it to all users — [Qt blog 4.8.2](https://www.qt.io/blog/qt-design-studio-4.8.2-released)
- One user reported that TouchGFX 4.26's nearest-neighbor ScalableImage rendering didn't work on their board — [ST community 4.26](https://community.st.com/stm32-software-tools-165/touchgfx-4-26-0-now-available-with-latest-updates-and-fixes-157911)
- A user reported that TouchGFX Designer did not show the 4.26.0 update — [ST community thread](https://community.st.com/stm32-mcus-touchgfx-and-gui-33/touchgfx-designer-doesn-t-show-the-update-4-26-0-157245)
- SquareLine 1.6.2 added offline license activation and 1.6.3 made exported code identical across OSes. These look like answers to friction in licensing and multi-OS teams — [SquareLine changelog](https://docs.squareline.io/docs/miscellanos/changelog)

### Inferences
- Pain points we could address as differentiators: stability, free/local use (our tool is local and browser-based), full widget coverage, layout support (flex/grid, which we already have) and text-based, diff-friendly sources (our round-trip and LVGL XML).
- The licensing and pricing friction around SquareLine (cost, offline activation) and QDS (commercial-only features) favors an open or local tool.

### Gaps
- No Reddit or independent 2026 reviews surfaced. Sentiment for LVGL Pro, QDS 4.8 and Crank 9 in 2026 is unverified.
- I found no G2 or TrustRadius quotes with substance (the Slashdot and SourceForge comparison pages show zero or few ratings).
