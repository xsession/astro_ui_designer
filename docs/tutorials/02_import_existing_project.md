# Tutorial: import an existing UI project

## Goal

Bring an existing supported project into the designer, inspect adapter detection and make a reviewed source change.

## Steps

1. Choose **Import Project** in the toolbar or **File → Import Existing Project…** (`Ctrl+Shift+I`).
2. Select the project directory. In the standalone/VS Code host this is a live workspace; in a plain browser the fallback is a source snapshot.
3. Review the detection dialog. Confirm the adapter, detected entry file, source-file count and supported capability list. Override the adapter only if detection is wrong.
   - **GUI entry point** lists the files that start the user interface. They are found by searching the whole project, see [How the entry point is found](#how-the-entry-point-is-found). The one in use is highlighted. Click another to switch the adapter and entry file.
   - If the framework has **no plugin yet** (for example Flutter, Compose, Avalonia or Swing), choose **Train a plugin for this framework…**. The trainer opens with the entry file and related source files as examples. After you save the plugin, import the project again.
4. Import the project and open Round-trip Studio.
5. Inspect a mapped source node. Confirm its backend, relative path, stable source identity and baseline fingerprint.
6. Make a simple visual change that the backend explicitly supports, such as text, pixel geometry or a literal color.
7. Review the visual→source plan before applying it. If the source fingerprint changed externally, reconcile/reload instead of forcing the patch.
8. Apply the patch and inspect the source file in Code/Sources.
9. Create a checkpoint before larger edits. Use history/rollback if the result is not acceptable.

## How the entry point is found

The importer reads every source file in the folder and its subfolders. It skips build output, dependencies and caches (`node_modules`, `build`, `dist`, `.dart_tool`, `Pods`, `bin/obj` …). It then ranks the files that start a user interface:

1. **Manifests name the framework**, and often the entry file:
   - `package.json` (Astro, Next.js, React, Vue, Svelte, Electron `main`);
   - `pubspec.yaml` (Flutter, `lib/main.dart`);
   - `Cargo.toml` (egui, Slint, iced);
   - `pyproject.toml`, `requirements.txt` or `setup.cfg` (PyQt/PySide, NiceGUI, Kivy, wxPython, and declared app scripts);
   - `CMakeLists.txt` (Qt Quick `QML_FILES`, Qt Widgets, LVGL, `add_executable` sources);
   - Gradle (Compose, Android), `.csproj` (Avalonia, WPF, MAUI, WinForms), `go.mod` (Fyne), `.qmlproject` (`mainFile`).
2. **Startup code marks the entry file**:
   - `createRoot().render`, `createApp().mount` (React, Vue);
   - `runApp` (Flutter), `setContent` / `application {}` (Compose), `@main … App` (SwiftUI);
   - `.mainloop()` (Tk), `ui.run` (NiceGUI), `QApplication` / `QQmlApplicationEngine` (Qt);
   - `lv_init` (LVGL), `eframe::run_native` (egui), `AppBuilder.Configure<>` (Avalonia);
   - `JFrame` (Swing), `new BrowserWindow` (Electron), and similar.
3. **References lead to the file that holds the UI**:
   - `index.html` → `src/main.tsx` → the rendered `App.tsx`;
   - a C++ or Python main → the QML file it loads (`load()` or `loadFromModule`);
   - an Electron main → the HTML page it loads;
   - an Android activity → its `res/layout` XML;
   - a WPF `StartupUri` → its window.
4. **Ranking.** Files in `test`, `example`, `docs`, `samples` or `fixtures` folders, and `*.test.*` / `*.spec.*` files, rank lower. Shallow `main` / `app` / `index` files rank higher.

The adapter is the one that imports the best entry point. That is a built-in backend, or a [trained plugin](../how_to/train_framework.md) that recognises the entry file. File-type counts are only a fallback when no startup code is found.

## UIs that are built at runtime

Some web apps have no markup to import. They create their whole interface in code when they run: custom elements (`class X extends HTMLElement` with `customElements.define`), DOM-API code, Lit, jQuery or Angular. [Chili3D](https://github.com/xiangechen/chili3d) is an example. Its `index.html` body contains only a `<noscript>` notice, and the UI comes from `packages/web/src/index.ts`, which `rspack.config.ts` names as the bundle entry.

The importer recognises this. It reads the bundle entry from the `rspack`, `webpack`, `vite`, `rollup` or `rsbuild` config and counts the custom elements and DOM-building files. The review dialog then says **This interface is built at runtime** and offers **Import rendered UI…** (also in **File → Import Rendered UI…**):

1. Choose **Start its dev server** (`npm run dev`). If the app is already running, choose **It is already running at a local URL** and enter that URL.
2. The app opens in Live view through the local preview proxy. The importer waits until the interface stops changing. Apps that load WebAssembly or lazy modules keep building after the page load.
3. It captures every visible element: structure, text, computed styles (only what differs from browser defaults), inline SVG icons (sprite `<use>` references are resolved), images (inlined) and form controls. `<canvas>` content such as a 3D viewport is drawn at runtime and appears as a labelled placeholder.
4. The capture becomes a new project. Custom elements keep their tag as the layer name, and CSS-module classes become readable names (`home-left`).

### More screens: Capture screen as page

The app keeps running in **Live** view after the import. Use it like the real app: open a document, a dialog or a settings panel. Then choose **Capture screen as page** in the Live toolbar (also **File → Capture Screen as Page**). Every screen is captured at the project's desktop width, so all pages share one layout width. For Chili3D, click **New Document** and capture again to get the ribbon editor: the ribbon, the Items and Properties panels, the view controls and the snap bar.

Screens that need WebGL, such as Chili3D's editor with its 3D view, open in the desktop app (`start_electron`) or a normal Chrome. The built-in browser pane of some IDE hosts has WebGL disabled, and those apps fail to open there.

### Does editing sync back to the source?

**No.** A captured project is a **visual copy**: you can edit, restyle and export it like any design, but nothing is written to the app's source.

- **Design → source and Live Loop are blocked** for captured projects. A generated export would otherwise overwrite the app's real files.
- **The sync status shows "Captured UI"** instead of "Design changed".
- **The capture keeps each layer's original classes, text and style.** That is what a reviewed write-back needs: a CSS-module class such as `_packages_ui_src_home_home_module_css-left` names the rule `.left` in `packages/ui/src/home/home.module.css`, and a text such as "New Document" can be found in the app's i18n files.

- **Dependencies.** The dev server needs the project's dependencies. If the app cannot start, run `npm install` in its folder first.
- **File watcher limit.** If the system runs out of file watchers (`EMFILE` / `ENOSPC`), the designer restarts the dev server once with polling watchers.
- **Open the designer at `http://127.0.0.1:<port>`, not `localhost`.** The preview proxy only accepts pages from the same site.

## Important distinction

A live workspace can write reviewed patches to the original folder. A browser directory snapshot cannot write back to the original filesystem. It is still useful for visual analysis and cross-framework export.
