# Documentation maintenance

The documentation source is under `docs/`; the site navigation is defined in `mkdocs.yml`. Use snake_case filenames and directory names. Preserve historical records under `docs/archive/` and mark their scope clearly.

- Put conceptual explanations in `theory/` and end-to-end exercises in `tutorials/`.
- Update the navigation when adding a current guide.
- Run `npm run docs:generate` after changing source-derived reference data.
- Run `npm run docs:check` and `mkdocs build --strict` before submitting changes.
- Keep screenshots and animations in `docs/assets/images/`, with captions or nearby text that explain what they show. Recorded tutorial assets live in `docs/assets/tutorials/`.
- Preserve editable diagrams alongside their rendered versions.

## Tutorial videos

The [zero to hero](../tutorials/zero_to_hero.md) videos, their screenshots, captions and pages are generated from the real application:

```sh
npm run docs:tutorials                       # both tutorials
npm run docs:tutorials -- rework_existing_gui  # one tutorial
```

It needs Electron (a dev dependency) and `ffmpeg` with libx264. `docs/scripts/record_tutorials.mjs` copies `examples/tutorial/*` to a temporary git repository and starts the designer with `ASTRO_UI_DESIGNER_PICK_FOLDER` answering the folder picker. It then runs `docs/scripts/tutorial_recorder.cjs` in an off-screen Electron window, which clicks and types through each scenario of `docs/scripts/tutorial_scenarios.cjs`. Outputs go to `docs/assets/tutorials/` (`<id>.mp4`, `<id>.vtt`, `<id>_poster.png`, `<id>/NN_<step>.png`) and `docs/tutorials/zero_to_hero_<id>.md`. If a step fails, the recorder stops and saves `<id>_failure.png` with the last frame.

Change the steps or captions in the scenario file, not in the generated pages, then re-record. Re-record after any change to the user interface that the videos show.

## Build and preview

Create a Python virtual environment, then install and run MkDocs:

```sh
python -m pip install -r docs/requirements.txt
npm run docs:generate
npm run docs:check
npm run docs:build
npm run docs:serve
```

The static site is generated in `site/`; `docs:serve` starts a local preview. The repository root and package entry points retain conventional `README.md` and `SKILL.md` names where GitHub, VS Code or agent tooling expects them. Example projects retain their own runnable package documentation.
