# Documentation maintenance

The documentation source is under `docs/`; the site navigation is defined in `mkdocs.yml`. Use snake_case filenames and directory names. Preserve historical records under `docs/archive/` and mark their scope clearly.

- Put conceptual explanations in `theory/` and end-to-end exercises in `tutorials/`.
- Update the navigation when adding a current guide.
- Run `npm run docs:generate` after changing source-derived reference data.
- Run `npm run docs:check` and `mkdocs build --strict` before submitting changes.
- Keep screenshots and animations in `docs/assets/images/`, with captions or nearby text that explain what they show.
- Preserve editable diagrams alongside their rendered versions.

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
