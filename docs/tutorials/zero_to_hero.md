# Zero to hero

Two video tutorials cover the major features of the designer, one for each way you are likely to start:

| You want to… | Tutorial | Covers |
|---|---|---|
| Build a new interface from nothing | [Build a UI from zero](zero_to_hero_build_from_zero.md) | Start screen, palette and layers, properties, auto layout, CSS tools, colour themes and design tokens, components, responsive breakpoints, pages and prototype links, preview, split code view, Dev mode hand-off, audit and export |
| Change an interface that already exists in code | [Rework an existing GUI](zero_to_hero_rework_existing_gui.md) | Import existing project, GUI entry detection, reviewed source patches for markup and stylesheets, the Git panel, Import Rendered UI for apps built at runtime, automatic write-back, Live view |

[![Build a UI from zero: the finished page in Prototype mode](../assets/tutorials/build_from_zero_poster.png)](zero_to_hero_build_from_zero.md)

[![Rework an existing GUI: the captured shop with edits written back](../assets/tutorials/rework_existing_gui_poster.png)](zero_to_hero_rework_existing_gui.md)

Each tutorial page has the video with captions, a chapter list, and the same steps written out with screenshots, so you can follow along at your own pace.

## Try it with the same apps

The rework tutorial uses two small apps that ship with the repository in `examples/tutorial/`:

- `legacy-site/` is a hand-written HTML and CSS page.
- `shop-app/` builds its interface with JavaScript at runtime. `npm run dev` in that folder starts it without installing anything.

Copy them somewhere else before you import them, so the originals stay unchanged.

## How the videos are made

The videos are recorded from the real application, not edited by hand. `npm run docs:tutorials` drives the designer with scripted mouse and keyboard input in an off-screen Electron window. It records each scenario to MP4 with ffmpeg and regenerates the tutorial pages, screenshots and captions. The scenarios live in `docs/scripts/tutorial_scenarios.cjs`. After a change to the user interface, re-record so the videos match what users see. See [Documentation maintenance](../contributor/documentation.md#tutorial-videos).
