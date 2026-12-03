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

### React apps with routes, lazy screens and Tailwind

- **Components show where they are used.** Each imported component is listed under Components, and every usage that imports it is linked to it as an instance. That covers `import Header from "./components/Header"`, named and aliased imports (`@/…`), and `React.lazy(() => import(…))`.
- **Screens chosen by a variable** (`{route === "quote" && …}`):
  - The first screen is shown. The others are hidden layers named `route = quote-single` and so on. Show one in Layers to work on it.
  - `<Suspense fallback>` loading views are hidden.
- **Texts with a fallback** (`{branding.company_name || "Shop"}`) show the literal fallback.
- **Styling.** A source import uses each layer's own style. Utility classes (Tailwind) and stylesheet classes are not applied on the canvas. For a faithful look, use **File → Import Rendered UI**, then edit and write back.
- **Monorepos.** Import Rendered UI lists every folder whose `package.json` has a `dev` script (for example `apps/web`, `packages/widget`), with UI apps first, and starts the one you pick.

### Writing edits back to the app's source

A captured project is a visual copy, so the generic **Design → source** export and Live Loop stay blocked: they would replace the app's files with a generated project. Edits you make to captured layers can still go back to the source through **Sync → Write Design Changes to Source…**, which patches only what you changed after you review it.

- **What can be written**
  - **Style edits** go to the rule behind the layer's classes, wherever the app keeps it:

    | App styling | Where the edit goes |
    | --- | --- |
    | Plain CSS, SCSS, Less | the rule for the class, including nested rules (`& .sidebar`) and BEM nesting (`.card { &__title { … } }`) |
    | CSS modules | rspack/css-loader names (`_packages_ui_src_editor_module_css-sidebar`), Next.js (`Card_title__a1B2c`), Vite and Vue `<style module>` dev names (`_title_q6ejf_1`) |
    | Vue, Svelte, Astro | the component's `<style>` block (scoped or not); Svelte's `svelte-xxxx` hash classes are skipped |
    | Angular | the component stylesheet or inline `styles:`; when several components define the class, the element's component (`app-header` → `header.component.scss`) wins |
    | Lit, web components | the `static styles = css\`…\`` template |
    | styled-components, emotion | the component's template (dev class names such as `Toolbar__Wrapper-sc-1x2y3z-0`, `css-1q2w3e-Button`) |
    | Tailwind, UnoCSS | the utility classes in the markup: `p-4` becomes `p-[4px_8px]`, a colour becomes `bg-[rgb(…)]`. Class lists built in templates or `clsx`/`cn` calls get the change in the piece that is shown (`` `… ${active ? "…" : "border-surface-200 bg-white"}` ``), and `@apply` lists in component classes (`.btn-primary`) are rewritten in place |

  - **Which rule.** For each property, the rule that already sets it is used (`.btn-primary` for its background, `.btn` for padding). New properties go to the element's first class. Rules for states, children or inside `@media` (`.btn:hover`, `.btn .icon`) are never the target.
  - **Breakpoints.** An edit made at a breakpoint goes to `@media (max-width: 820px)`. That is a block nested inside the rule when the file uses nesting, otherwise a top-level block that is reused next time. Tailwind gets `max-[820px]:` utilities.
  - **Text edits** go to the literal that produced the text:
    - The default language's translation files come first: JSON, TS/JS, YAML (unquoted values too), `.properties`, `.po` (`msgstr`), Flutter `.arb` and Android `strings.xml`.
    - Then markup and code. Text that spans lines and HTML entities (`&amp;`) are handled.
    - Test and story files are ignored, and so are JSON keys that equal the text.
    - Without a translation file, a literal in markup (JSX, templates) wins over one in plain code, and code wins over data files such as JSON fixtures.
    - **Interpolated strings:** editing "3 items selected" changes `"{{count}} items selected"` to `"{{count}} elements selected"`. An edit that changes the filled-in value (3 → 6) is not written.
- **How the patch is made**
  - The rule is edited in place. Existing declarations change value, new ones are appended with the rule's indentation, and removals delete the line. Nested rules (`& .sidebar { … }`) and the file's line endings (CRLF or LF) are kept.
  - Only differences from what was captured are written. Each layer remembers its original classes, text and style.
- **The review**
  - It shows a diff per file with a checkbox, and lists which layer each change comes from.
  - It warns when a change would replace a design token (for example `var(--background-color)` with a fixed colour, which stops theme switching).
  - When a text appears more than once (Chili3D's "Line" is `body.line`, `command.create.line` and `line.type.line`), you choose the occurrence.
- **Writing**
  - Every file is read again right before it is written. A file that changed on disk since the review is skipped, never overwritten.
  - Written edits become the new baseline, so they are not written twice. The status bar shows how many edits are still unwritten ("Captured UI · 3 edits to write").
  - The app's dev server reloads the running app.
- **Values**
  - A designer token the app doesn't define (`var(--space-2)`) is written as its value. A token with no value is not written.
  - Designer-only settings such as fill/hug sizing are not CSS and are never written.
- **Shared classes**
  - Restyling a class changes every element that uses it in the app. The review says so ("Also restyles 19 other layers using …").
  - After writing, those layers follow on the canvas unless they have edits of their own.
  - Two layers giving the same rule different values is reported instead of one overwriting the other.
- **What cannot be written**
  - Layers without a class: their style comes from inline code.
  - Values computed in JavaScript (`color: ${props => props.color}` in a styled component).
  - Classes only generated at runtime: emotion `css-xxxx` without a label, or a Tailwind class list built with `clsx`/`cn`.
  - Texts built entirely at runtime (concatenated strings, data values).
  - Canvas content.

  These are listed as **Not written**, with the reason.

### Writing edits back automatically

Turn on **Sync → Start Writing Design Changes Automatically** (or the **Live** toolbar button, or the *Write future changes automatically* box in the review) to skip the review for routine edits. About a second after each edit, the changed CSS rule or text literal is written and the app's dev server reloads, so the running app follows the canvas.

- **Held for review instead of written:**
  - changes that would replace a design token (`var(--…)`) with a fixed value;
  - texts that appear more than once, until you choose the occurrence once in the review (the choice is remembered).

  The status bar shows **Live** while it is on, and counts held edits ("Captured UI · 1 edit held for review · Live"). **Write Design Changes to Source…** writes them after review.
- **Safety:** a file that changed on disk is never overwritten. It is read again and the edit is planned on the new content.
- **Undo** writes the previous value back to the source.
- Turn it off with **Sync → Stop Writing Design Changes Automatically**. The setting is saved with the project.

## Important distinction

A live workspace can write reviewed patches to the original folder. A browser directory snapshot cannot write back to the original filesystem. It is still useful for visual analysis and cross-framework export.
