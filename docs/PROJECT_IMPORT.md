# Existing project import

Astro UI Designer 2.17 adds a visible project-folder import workflow for the round-trip adapters.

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
2. Astro UI Designer scans supported source files while excluding generated/vendor directories such as `node_modules`, `.git`, `dist`, `build`, virtual environments and framework build caches.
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

A live workspace keeps the selected root connected to the workspace API. Source reads, file watching, AST/structural inspection, reviewed patch application, checkpoints and rollback can therefore operate on the real project.

### React and TSX workspaces

Install the optional `typescript` dependency before importing a React workspace. The importer parses the entry file, its reachable JSX/TSX modules, and filesystem-routed pages under `pages/` or `app/*/page.tsx`. It places the entry's JSX in the page and exposes other modules as component documents, including components used for menus and dialogs. Literal `title`, ARIA labels, classes, and plain text are retained. JSX inside render-prop attributes and conditional expressions appears in the imported structure.

The design canvas presents a static view of the source. Dynamic values, conditional visibility, hooks, callbacks, and component runtime behavior remain in the source. Imported components do not automatically become connected instances of the running application.

To interact with a running application in the canvas, start its development server and choose **Tools → Connect running preview…**. Enter its local HTTP URL. Leaving the preview disconnects the frame while the independently started server continues running. For Chrono's default development setup, the Vite URL is `http://127.0.0.1:1420/`. Selection and visual edits use the imported design view.

Select a mapped element, change a literal value, and use **Round-trip Studio** to review and apply the source patch. JSX mappings use source offsets tied to the imported file fingerprint. If the file changes independently, reimport it before editing its mapped elements. Automatic bulk design-to-source export is disabled for source-backed imports. Files larger than 2 MB, files that exceed the 24 MB scan budget, and unreadable files appear in the import review's skipped-file list.

## Browser snapshot fallback

If no native host picker is available, the browser uses `showDirectoryPicker()` where supported and falls back to `webkitdirectory` file selection.

Snapshot import deliberately has limits:

- maximum 2 MB per source file
- maximum 24 MB total source text
- maximum 3000 supported source files
- generated/vendor directories are skipped

Snapshot mode supports visual editing and cross-framework generation. Direct source write-back is disabled until the folder is opened through a live workspace host.

## Adapter detection

Detection is supplied by the unified round-trip adapter SDK. Current built-in targets include Astro, React, Vanilla JS/TS, Vue, Svelte, Tkinter, NiceGUI, LVGL, pwtk and Qt Quick/QML.

The import review always exposes an adapter override so a project with mixed technologies can be opened with the intended UI backend.

## Safety

Project-folder import does not immediately rewrite source. Design-to-source changes are still dry-run/reviewed operations with baseline fingerprints, source checkpoints and stale-source rejection.


### Select elements in a running React preview

Import the project as a live workspace, start its development server, and choose **Tools → Connect running preview…**. In the preview toolbar, choose **Select element**, then click a rendered element. The Properties inspector selects the matching imported source element. Change an editable property and choose **Review source edit** to inspect and apply the patch; the development server can then refresh the running preview. Turn selection off to interact with menus and dialogs normally.

Selection currently recognizes React development builds that include JSX source locations (such as Vite's development transform). Install the optional TypeScript dependency for this feature. For a value supplied through a component prop or menu/dialog data, select the rendered element and choose **Edit displayed text** or **Edit tooltip**. The designer searches supported string literals and presents matching file locations; choose the intended location and review the diff before applying. Text matches are not proof of a data-flow connection, and a shared literal can affect multiple components. Reopen a menu or dialog if it retains an earlier value after hot reload. Computed values, translations, and data supplied at runtime may have no editable source literal. If the source has changed since import, reimport it before using mapped node edits. Production builds and elements without source locations cannot be mapped by this method.
