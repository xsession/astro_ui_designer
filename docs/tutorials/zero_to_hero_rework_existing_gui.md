<!-- GENERATED FILE. Source: docs/scripts/tutorial_scenarios.cjs, recorded by docs/scripts/record_tutorials.mjs. Edit the scenario and re-record instead of editing this page. -->

# Zero to hero: rework an existing GUI

This tutorial takes two existing apps and edits them visually: a hand-written HTML/CSS site, edited through reviewed source patches, and a shop whose interface is built by JavaScript at runtime, captured and edited with automatic write-back. Every edit ends up in the original source files.

<video controls preload="metadata" width="100%" poster="../../assets/tutorials/rework_existing_gui_poster.png">
  <source src="../../assets/tutorials/rework_existing_gui.mp4" type="video/mp4">
  <track kind="captions" src="../../assets/tutorials/rework_existing_gui.vtt" srclang="en" label="English" default>
</video>

[![Video poster: Zero to hero: rework an existing GUI](../assets/tutorials/rework_existing_gui_poster.png)](../assets/tutorials/rework_existing_gui.mp4)

Video: [rework_existing_gui.mp4](../assets/tutorials/rework_existing_gui.mp4) (2:39, captions in [rework_existing_gui.vtt](../assets/tutorials/rework_existing_gui.vtt)).

## Chapters

| Time | Chapter |
|---|---|
| 0:04 | [Import an existing project](#1-import-an-existing-project) |
| 0:25 | [Edit text, review the patch](#2-edit-text-review-the-patch) |
| 0:49 | [Edit styles in the stylesheet](#3-edit-styles-in-the-stylesheet) |
| 1:16 | [Apps built at runtime](#4-apps-built-at-runtime) |
| 1:39 | [Automatic write-back](#5-automatic-write-back) |
| 2:22 | [See it live](#6-see-it-live) |

## 1. Import an existing project

*Connect a source folder*

- Choose Import existing project and pick the project folder.
- The designer finds the GUI entry point and the matching adapter: plain HTML, CSS and JavaScript here.

![The Import Existing Project dialog: Vanilla JS adapter, entry file index.html, live workspace](../assets/tutorials/rework_existing_gui/01_import_review.png)

- The page opens on the canvas with its real styles. The folder stays connected, so edits can go back to disk.

## 2. Edit text, review the patch

*Reviewed source round trip*

- Open Round-trip Studio and build a review for the selected element.
- The patch is planned on the parsed source and shown as a diff. Nothing is written until you apply it.

![Visual to source review: a one-line diff in index.html changing the heading text](../assets/tutorials/rework_existing_gui/02_review_text.png)

## 3. Edit styles in the stylesheet

*The patch lands in styles.css*

- Give the button more padding in the Layout panel.
- The page has no rule for .button, so the review targets the stylesheet that does.

![The review for the padding change targets styles.css and changes the .button rule](../assets/tutorials/rework_existing_gui/03_review_css.png)

- The Git panel shows both files changed on disk, ready to commit.

![The Git panel listing index.html and styles.css as modified](../assets/tutorials/rework_existing_gui/04_git_changes.png)

## 4. Apps built at runtime

*Import Rendered UI*

- This shop builds its whole interface with JavaScript. Import it the same way.
- The designer sees that the page is drawn by code, so a source import would be empty. It offers Import Rendered UI.

![The import dialog explains that this interface is built at runtime and offers Import rendered UI](../assets/tutorials/rework_existing_gui/05_runtime_notice.png)

- It starts the app with its own dev server and captures what it draws.
- Every element of the running app is now an editable layer.

![The captured shop: header, intro and three product cards as editable layers](../assets/tutorials/rework_existing_gui/06_rendered_import.png)

## 5. Automatic write-back

*Edits go straight to the source*

- Turn on automatic write-back from the Sync menu.
- The new text is written to src/strings.js, where the app keeps it.
- Recolour one Add to cart button. All three share the .add-button rule, so all three follow.

![All three Add to cart buttons recoloured after one edit, with automatic write-back on](../assets/tutorials/rework_existing_gui/07_auto_writeback.png)

- Git shows exactly two small changes: the tagline in strings.js and the colour in styles.css.

![The Git panel listing src/strings.js and src/styles.css as modified](../assets/tutorials/rework_existing_gui/08_shop_git.png)

## 6. See it live

*The running app picks up the change*

- Live view runs the real app: the new tagline and button colour come from the edited source.

![Live view of the running shop with the new tagline and button colour](../assets/tutorials/rework_existing_gui/09_live_view.png)

## Next

- [Zero to hero: build a UI from zero](zero_to_hero_build_from_zero.md)
- [Zero to hero overview](zero_to_hero.md)
- [Import an existing project in depth](02_import_existing_project.md)
