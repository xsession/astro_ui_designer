# Existing project import

The designer adds a visible project-folder import workflow for the round-trip adapters.

## Entry points

The same command is available from several places:

- top toolbar: **Import Project**
- **File > Import Existing Project…**
- **Project > Import Existing Project…**
- **Round-trip** workbench: **Import Existing Project…**
- command palette: `Import Existing Project…`
- default keyboard shortcut: `Ctrl+Shift+I` (editable in the Hotkeys workbench)

## Import flow

1. Choose a project folder.
2. Universal UI Designer scans supported source files while excluding generated and dependency directories such as `node_modules`, `.git`, `dist`, `build`, `vendor`, `externals`, virtual environments and framework build caches. Open a dependency folder directly if it is the project you want to import.
3. The round-trip adapter registry detects the best matching language/framework.
4. A review dialog shows:
   - detected adapter and adapter family
   - project name
   - entry file
   - source and reachable file counts
   - adapter capabilities
   - live-workspace or snapshot mode
5. The adapter can be overridden before import if detection is ambiguous.
6. Import builds the neutral UI IR, converts it to the designer model, creates source identities, and opens the Round-trip workbench.

## Native live workspace mode

When the standalone Node host is running, **Import Project** invokes an OS-native folder chooser through `/api/workspace/browse`:

- Windows: FolderBrowserDialog through PowerShell
- macOS: Finder folder chooser through AppleScript
- Linux: `zenity` or `kdialog` when installed

The VS Code extension uses VS Code's native `showOpenDialog` folder chooser.

**Sync → Open Workspace** (`Ctrl+Alt+O`) asks for the folder path in a dialog with a **Browse…** button beside the
field. Browse opens the same native folder chooser, starting at the path typed so far (or the open workspace), and only
fills the field: nothing is opened or scanned until you confirm. The host answers it on `POST /api/workspace/pick-folder`
(`{initialPath}` in, `{path}` or `{canceled: true}` out), so a page shown in a frame of another program (the embeddyn
Lab's UI workspace) still opens the dialog on the computer the host runs on. Any dialog field that takes a path has to
offer such a button: `tests/path-browse.test.mjs` fails on a path prompt without one.

A live workspace keeps the selected root connected to the workspace API. Source reads, file watching, AST/structural inspection, reviewed patch application, checkpoints and rollback can therefore operate on the real project.

### React and TSX workspaces

Install the optional TypeScript 5.9 compiler (`typescript@5.9.3`) before importing a React workspace. TypeScript 7 does not expose the compiler API used by this adapter. The importer parses the entry file, its reachable JSX/TSX modules, and filesystem-routed pages under `pages/` or `app/*/page.tsx`. It places the entry's JSX in the page and exposes other modules as component documents, including components used for menus and dialogs. Literal `title`, ARIA labels, classes, and plain text are retained. JSX inside render-prop attributes and conditional expressions appears in the imported structure.

The design canvas presents a static view of the source, preserving supported HTML tags, nested elements, and literal class names. Conditional menus, dialogs, loading panels, and similar overlays are hidden initially to avoid stacking mutually exclusive states on the canvas; use the Layers panel to reveal them. Dynamic values, conditional visibility, hooks, callbacks, and component runtime behavior remain in the source. Imported components do not automatically become connected instances of the running application, and their static appearance can differ from the running application.

To interact with a running application in the canvas, start its development server and choose **Sync → Connect running preview…**. Enter its local HTTP URL. The **Live** and **Design** buttons switch views without restarting the application; use **Disconnect** in the live toolbar to close the connection. For Chrono's default development setup, the Vite URL is `http://127.0.0.1:1420/`.

For a source-mapped React component, open the desired state in the running application, select that component's document tab, and choose **Capture state in Design**. The design view temporarily reflects mapped conditional elements, repeated instances, simple runtime text, control values and states, supported inline layout values, and unambiguously mapped local helper placement. Password, file, and hidden input values are excluded. The snapshot does not edit the project or update as application state changes; return to Live and capture again for a new state, or choose **Clear captured state** to remove it. Inspector edits to a repeated element target its shared source template and can affect all instances. Dragging captured elements is disabled because their displayed structure can differ from their source structure. Components absent from the running view, unsupported expressions, and values without source mappings cannot always be reconstructed. Live remains the faithful view for interacting with the complete application.

Select a mapped element, change a literal value, and use **Round-trip Studio** to review and apply the source patch. JSX mappings use source offsets tied to the imported file fingerprint. If the file changes independently, reimport it before editing its mapped elements. Automatic bulk design-to-source export is disabled for source-backed imports. Files larger than 2 MB, files that exceed the 24 MB scan budget, and unreadable files appear in the import review's skipped-file list.

### Astro, Vue, Svelte, and HTML workspaces

The static canvas preserves supported native HTML structure and literal form values, including nested controls, selected options, and body styles. Scripts are not executed during static import. To inspect application state, connect a running preview, open the desired view, and choose **Capture state in Design**. The temporary snapshot matches source elements using unique IDs, literal data attributes, or unambiguous tag and class signatures. It can show repeated elements, runtime text, control values, visibility, and selected layout properties. Dynamically created children of an otherwise empty mapped container can appear as read-only runtime elements. Ambiguous or unsupported elements can be missing or approximate; recapture after state changes. The live preview remains interactive, and its displayed-text and tooltip tools can locate supported source literals for review. Runtime snapshots themselves do not write source.

### Rust and Python webview applications

Tauri and Python Eel applications with a supported web frontend can be imported using the appropriate web adapter. Start the application or its frontend server separately, then connect its local HTTP URL to inspect and edit the rendered web UI. Native window controls and Rust or Python callback behavior are not reconstructed by the web importer.

For native Rust applications, projects using egui or eframe can be detected and imported as a static outline of supported literal widget calls. Dynamic expressions, native layout, callbacks, and runtime state are not reconstructed; native egui preview and source write-back are not yet supported.

### LVGL C and C++ projects

Import the project folder and choose the LVGL adapter if automatic detection selects another backend. The importer scans C and C++ files for supported LVGL object creation calls and builds a static canvas hierarchy. Literal label text, common controls, positions, sizes, background colors, radii, and checked states are included when recognizable. Each imported object keeps its source file and symbol; separate screens may be displayed together in the static canvas.

Use Round-trip Studio to review supported literal text and position or size edits. The host needs the optional `tree-sitter` 0.22.4 and `tree-sitter-c` 0.23.4 packages to validate C before applying an edit. Install the project dependencies with `npm install`; the VS Code package bundles the installed parser for the platform on which it is packaged. Ambiguous symbols, repeated setters, unsupported changes and nonliteral geometry are rejected rather than guessed. Changing one coordinate preserves the other. The source fingerprint is checked before applying a reviewed patch.

This import does not execute LVGL or emulate its layout engine. Macros, expressions, callbacks, state changes, themes, custom widgets, and relationships across files may be incomplete. Run the application on a device or simulator to verify its behavior and appearance; the native simulator is not embedded in the design canvas.

## Browser snapshot fallback

If no native host picker is available, the browser uses `showDirectoryPicker()` where supported and falls back to `webkitdirectory` file selection.

Snapshot import deliberately has limits:

- maximum 2 MB per source file
- maximum 24 MB total source text
- maximum 3000 supported source files
- generated/vendor directories are skipped

Snapshot mode supports visual editing and cross-framework generation. Direct source write-back is disabled until the folder is opened through a live workspace host.

## Adapter detection

Detection is supplied by the unified round-trip adapter SDK. Current built-in targets include Astro, React, Vanilla JS/TS, Vue, Svelte, Tkinter, NiceGUI, LVGL, pwtk, Qt Quick/QML and static egui/eframe import. Qt Widgets applications written with PyQt or PySide are not currently supported by the Qt Quick/QML adapter.

The import review always exposes an adapter override so a project with mixed technologies can be opened with the intended UI backend.

## Safety

Project-folder import does not immediately rewrite source. Design-to-source changes are still dry-run/reviewed operations with baseline fingerprints, source checkpoints and stale-source rejection.

Source refresh stops when the canvas has unapplied design changes, so importing source does not silently replace those edits. Apply or undo the design changes first. If a file cannot be read or inspected, the refresh reports the failure and leaves that file marked as changed. Source-backed imports use reviewed element patches instead of bulk design export.


### Select elements in a running React preview

Import the project as a live workspace, start its development server, and choose **Tools → Connect running preview…**. In the preview toolbar, choose **Select element**, then click a rendered element. The Properties inspector selects the matching imported source element. Change an editable property and choose **Review source edit** to inspect and apply the patch; the development server can then refresh the running preview. Turn selection off to interact with menus and dialogs normally.

Selection currently recognizes React development builds that include JSX source locations (such as Vite's development transform). Install the optional TypeScript dependency for this feature. For a value supplied through a component prop or menu/dialog data, select the rendered element and choose **Edit displayed text** or **Edit tooltip**. The designer searches supported string literals and presents matching file locations; choose the intended location and review the diff before applying. Text matches are not proof of a data-flow connection, and a shared literal can affect multiple components. Reopen a menu or dialog if it retains an earlier value after hot reload. Computed values, translations, and data supplied at runtime may have no editable source literal. If the source has changed since import, reimport it before using mapped node edits. Production builds and elements without source locations cannot be mapped by this method.


### Computed values, translations, and runtime data

The displayed-value search also finds string literals in conditional branches, fallback expressions, and JSON translation catalogs. Select the intended candidate and inspect the source diff; a text match alone does not establish which value produced the rendered output. Computed or interpolated output may not match any literal.

For those values, select an element and use **Preview text** or **Preview tooltip** to try a temporary visual value. **Reset preview values** restores the latest value supplied by the application. These controls do not write source, change the application's state, or persist between preview sessions; the override is removed if its particular DOM element is replaced. Text overrides require an element with one text node so child controls and React-owned structure remain intact.


### Save a runtime presentation edit

After trying **Preview text** or **Preview tooltip**, choose **Save preview text** or **Save preview tooltip** and review the JSX diff. For a selected React element containing one dynamic text expression, or a dynamic `title` expression, the saved edit preserves the original expression and substitutes the previewed text when the expression produces the observed value. If the document declares a language, the substitution is restricted to that language. The application’s state and data are unchanged; other values pass through. The source change also affects other instances of the same expression when their value and language match.

The designer checks the imported source fingerprint and refuses ambiguous, stale, static, or mixed-child JSX rather than replacing arbitrary code. Reimport after applying a source change. Translation catalogs remain editable through **Edit displayed text**; a runtime presentation edit is useful for translated or computed output that cannot be matched to a catalog literal.


### Plain HTML previews

Running HTML/JavaScript previews can be selected and temporarily edited even when they do not expose React source locations. **Edit displayed text** searches for matching text-only HTML elements, and **Edit tooltip** searches quoted HTML title attributes; choose the intended source location and review the patch before applying. Script- or data-generated content without a matching literal remains preview-only.


### Generated HTML in JavaScript

For JavaScript served unchanged from the opened workspace, the preview can track a single interpolated value inside a text-only element in an `innerHTML` template. Select the generated text, use **Preview text**, then **Save preview text** to review and save a guarded expression edit. The expression still runs, and the substitution applies only to the observed value and document language; matching instances may also change. The replacement is HTML-escaped.

Static text and quoted titles inside eligible JavaScript HTML templates are also available through **Edit displayed text** and **Edit tooltip**. The designer rejects stale source, ambiguous expressions, and JavaScript recognized as generated from a TypeScript source. Templates built through other APIs, mixed child markup, and values without a traceable expression remain preview-only or require a direct source edit.


### Tkinter projects

Import a Tkinter workspace, then choose **Tools → Live Preview**. The designer starts the selected Python entry file and displays an interactive view backed by that Tk process. Button and menu commands execute in the application; labels and input controls reflect Tk variables. `Toplevel`, message-box, and common file dialogs appear in the canvas. File dialogs use a path-entry view rather than the operating system's native file picker.

Use **Select element** to select a uniquely mapped widget. Changing its text in Properties updates the running widget immediately; **Review source edit** shows and applies a supported literal change to Python. Undo and redo update the running widget too. The temporary live edit is independent of source until the review is applied.

The preview requires Python with Tkinter and a graphical display. It reconstructs common widgets and basic pack/grid layout rather than streaming pixels. Tk Canvas rectangles, ovals, lines, polygons, and text are displayed, and clicks are sent to the running application. In selection mode, select a canvas item to edit its fill or text in the running process; these item changes are temporary and do not modify source. Scales and listboxes can also be operated. Canvas images, embedded windows, complex geometry, other native-only widgets, arbitrary event bindings, and widgets without unique source symbols may not be represented or editable. Variable-controlled text must be changed through its bound input rather than overwritten as literal text. Launching the preview runs the project's Python code.

### Learn a Python GUI framework

Open a workspace containing example Python GUI source files, then choose **Sync → Learn a Python Framework…**. Enter the framework's import module (for example `pyqtgraph` or `PyQt5`) and choose **Analyze workspace**. Review the observed classes and methods, then choose **Save plugin**. The resulting adapter is available in project import and is restored when the designer is reopened on the same origin. Use the plugin panel to download a JSON copy, import one on another installation, or remove a saved plugin.

The learner observes at most 200 Python files and records assigned widget constructors, simple parent relationships, observed `add…` methods and literal text. It does not execute the examples or generate executable plugin code. It currently supports Python only, and the canvas is a static approximation: dynamic components, complex layouts, graphics, callbacks, live preview, and source write-back require a purpose-built adapter. Reimport the project after source changes. Plugins are stored in the browser or desktop app's local storage; use JSON export to move them between installations or origins.
