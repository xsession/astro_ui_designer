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

## Important distinction

A live workspace can write reviewed patches to the original folder. A browser directory snapshot cannot write back to the original filesystem. It is still useful for visual analysis and cross-framework export.
