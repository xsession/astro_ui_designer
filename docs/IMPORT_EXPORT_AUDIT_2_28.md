# Import, export and live edit — investigation and fixes (2.28)

## What was wrong

| # | Finding | Root cause | Status |
|---|---|---|---|
| 1 | **Astro export lost most features**: no components, `global.css`, layout, actions/state runtime, i18n, tokens or source map. | Commit `060c7b9` ("try to integrate layout_synth", 8 Sep) replaced the 41 KB exporter with a 4 KB stub. | ✅ Restored from `3dbd68a`: 21 files incl. `BaseLayout.astro`, `global.css`, `ui-runtime.ts`, `designer-source-map.json`. |
| 2 | Same commit cut `platform-io.js` (26→4 KB: HTML import dumped the markup into one text node; React/Vue/Svelte exported page 1 only), `validator.js` (10→1 KB) and `zip.js` (no binary assets). | Same commit. | ✅ Restored and merged with what was added since (Draw.io adapter and re-exports, `downloadZip(files,name)` signature, which also accepts the old argument order). |
| 3 | **32 test files were never run by `npm test`**; 12 of them were failing, which hid #1 and #2. | `tests/run-all.mjs` was never updated. | ✅ 17 recovered and registered (60 suites). Stale assertions updated: schema 8→9, `SKILL.md` case, a Svelte script-tag test contradiction. |
| 4 | **Refreshing from unchanged source corrupted the design**: 19 types, 42 names, 30 styles and 9 prop sets changed (`SiteHeader→header`, heading `18px→32px`, `required` lost, `submit→button`). | The merge did `Object.assign(current, incoming)`, so tag names and the parser's *default* styles/props overwrote designer values. | ✅ `mergeImportedNode`: designer type/name are kept unless the source element really changed, and only values that differ from the parser defaults count (including breakpoints). The parser now reads `type`, `required`, `disabled`, `rows`, `value`, `min/max`, `pattern`, `target` and `for`. **Export → re-import is now lossless (0 differences).** |
| 5 | Re-import wrapped `<BaseLayout>` and the frontmatter into new nodes. | Unwrapping only knew `<html><body>`. | ✅ Anchors on the page's `data-ui-id`, then descends through layout components (`*Layout`, `*Shell`, `*Page`, `*Frame`, `*Wrapper`) and drops `script`/`style`/frontmatter artefacts. |
| 6 | **"Import existing project" imported only the first page.** | `importFiles` converted the entry file only. | ✅ Every `src/pages/**/*.astro` becomes a page, with its route taken from the filename. |
| 7 | Re-importing a folder this tool exported threw away the embedded `designer-project.json` (names, actions, tokens, components…). | Not used. | ✅ When present and valid it is loaded losslessly, then source edits made after export are merged on top. |
| 8 | The generated class was duplicated on every round trip (`ui-x ui-x ui-x…`). | The import stored the generated class as a custom class, and the export added it again. | ✅ Export de-duplicates and import drops the generated class; stable across cycles. |
| 9 | Right after a clean import the status showed "Design changed". | The design hash was taken before the post-import render normalised the project. | ✅ The hash is re-baselined after the import's render. |
| 10 | A live-sync conflict was only visible in the Sync chip. | No notification. | ✅ A warning notification with **Review** (opens Round-trip Studio). |
| 11 | The exported runtime reset state on every page load; `emit` reached no listener; there were no page hooks; the simulator kept state across pages, so prototype and export disagreed. | Per-page in-memory state, and a fixed native-event list. | ✅ See `MULTI_PAGE_EVENTS.md`. |

## Verified live against a real folder

All of these were run against a real workspace folder:

1. Export the sample to disk, then **Import existing project**: 2 pages, lossless, status *In sync*.
2. Live loop *source → design*, edit `index.astro` on disk: the canvas updates in about 1 s, designer names are kept, the status returns to *In sync*.
3. Live loop *design → source*:
   - a text edit is written to `index.astro`, and the earlier disk edit is preserved;
   - a padding edit is written to `src/styles/global.css`;
   - `designer-project.json` is updated.
4. *Bidirectional* with edits on both sides: status *Both changed*, and nothing is overwritten on either side.

## Still open

- **`storybook-cleanroom.js`** is still the cut-down version. The Component Lab was rewritten against its smaller API, so restoring it needs a separate migration. Its test stays out of `npm test`.
- **Canvas features from `741347c`** — context menu, copy/paste format, quick insert, grid/snap toggles, Workspaces panel — were dropped by `759ff76` ("level up"). `tests/workspaces.test.mjs` documents them and stays out of `npm test` until they are restored.
