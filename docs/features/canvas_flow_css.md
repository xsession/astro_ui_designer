# Canvas flow and CSS rules

The editor canvas now uses the same layout contract as the generated UI:

- `design.cssRules`, `project.cssRules`, `workspace.cssRules`, and indexed CSS/HTML/Astro/Svelte/Vue stylesheets are resolved for the active breakpoint.
- Class, id, tag, attribute and descendant selectors are applied before authored node overrides. Component defaults are treated as fallbacks, so a matching selector can style a newly inserted node without erasing a deliberate inspector edit.
- A pointer move in a `flex`, `inline-flex`, `grid`, or `inline-grid` container previews a translated item and commits a sibling reorder on release. The child stays in normal CSS flow, so neighboring cells do not overlap.
- Freeform containers and children explicitly marked `absolute` or `fixed` continue to use geometry editing.

The deterministic primitives live in `standalone/js/layout-interaction.js` and `standalone/js/canvas-css.js`; their tests are in `tests/canvas-layout-interaction.test.mjs`.

