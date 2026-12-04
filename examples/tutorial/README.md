# Tutorial fixtures

Small apps used by the "zero to hero" tutorial videos (see
`docs/tutorials/zero_to_hero.md` and `docs/scripts/record_tutorials.mjs`).
The recorder copies them to a temporary folder before editing, so these
originals never change.

- `legacy-site/`: a hand-written HTML and CSS page, imported with
  **Import Existing Project**. Edits are written back to the source as reviewed patches.
- `shop-app/`: a shop whose interface is built by JavaScript at runtime, imported with
  **Import Rendered UI**. Edits are written back automatically to `src/styles.css`
  and `src/strings.js`. `npm run dev` starts it with no dependencies.
