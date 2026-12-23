# Make your first edit

This walkthrough uses the sample project and changes a heading without touching source files.

1. [Start the designer](getting_started.md). On the start screen choose **Sample landing page**. You should see a page on the canvas in the centre, the palette on the left and the inspector on the right.
2. Select a heading on the canvas. Its name appears in the inspector on the right.
3. In **Properties → Content / props**, change **Text**. The canvas updates as the design model changes.
4. Use **Edit → Undo** or the toolbar Undo button, then redo the edit.
5. Save the designer project with **File → Save Project** (`Ctrl+S`). The first save asks where to put the `.astro-ui.json` file; later saves write to the same file, and **Save Project As…** chooses a new one. In browsers that cannot write files directly (Firefox, Safari) and in the VS Code view, each save downloads the file instead. Export is a separate action; it produces source files from the current design.

![Real capture of selecting a heading, editing its text, and undoing the change](../assets/images/select_edit_undo.gif)

The animation shows the real editor: overview, selected heading, edited inspector value and undo. The left palette adds elements; the canvas shows the current page; the right inspector edits the selection; and the bottom workbenches provide history, problems and other tools.

![Heading selected with its properties visible](../assets/images/designer_selection.png)

Try selecting the **Contact** page tab, then return to **Home**. For the name and purpose of every part of the window, read [A tour of the screen](screen_tour.md). Next, [export and simulate](export_and_simulate.md), or [import an existing project](import_project.md).
