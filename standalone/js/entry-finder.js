// Find a project's GUI entry point by searching every source file recursively:
// build manifests name the framework and often the entry file; bootstrap code
// (runApp, createRoot().render, mainloop, QQmlApplicationEngine.load …) marks
// the file that actually starts the UI; references are followed to the file
// that holds the visual tree (main.tsx → App.tsx, main.cpp → Main.qml …).
// The result tells the importer which framework plugin to use and which file
// to import, with human-readable reasons.

/** Files the importer collects (browser picker and native workspace scan share this list). */
export const IMPORT_SOURCE_EXT = /\.(astro|tsx?|jsx?|mjs|cjs|vue|svelte|html?|css|scss|sass|less|json|pyi?|rs|c|h|cc|cpp|hpp|ino|qml|qmltypes|qmlproject|qrc|dart|kt|kts|swift|java|cs|fs|vb|xaml|axaml|ui|fxml|glade|blp|slint|go|lua|m|mm|xml|csproj|fsproj|vbproj|gradle|nim|zig|toml)$/i;
export const IMPORT_SOURCE_NAMES = ['CMakeLists.txt', 'Cargo.toml', 'qmldir', 'qtquickcontrols2.conf', 'pubspec.yaml', 'pyproject.toml', 'setup.cfg', 'requirements.txt', 'go.mod', 'meson.build', 'Package.swift', 'build.gradle', 'build.gradle.kts', 'settings.gradle', 'settings.gradle.kts', 'AndroidManifest.xml', 'Podfile', 'project.godot'];
export const IMPORT_IGNORE_DIRS = ['node_modules', '.git', 'dist', 'build', 'release', '.astro', '.svelte-kit', '.next', '.nuxt', 'coverage', 'target', 'vendor', 'externals', 'external', 'third_party', 'third-party', '.venv', 'venv', '__pycache__', '.gradle', '.dart_tool', '.pub-cache', 'Pods', 'DerivedData', '.build', '.idea', '.vs', 'bin', 'obj', 'out', '.cache', '.vercel', '.netlify', '.tox', '.mypy_cache', '.pytest_cache', 'site-packages', 'ephemeral', 'generated'];
export function isImportableSource(name = '') {
  const n = String(name).replace(/\\+/g, '/'), base = n.split('/').pop() || '';
  if (n.split('/').some(part => IMPORT_IGNORE_DIRS.includes(part))) return false;
  return IMPORT_SOURCE_EXT.test(base) || IMPORT_SOURCE_NAMES.includes(base);
}

/** Display names, and the built-in adapter that imports each framework (others need a trained plugin). */
export const FRAMEWORKS = {
  astro: { label: 'Astro', adapter: 'astro' }, react: { label: 'React', adapter: 'react' }, next: { label: 'Next.js', adapter: 'react' }, vue: { label: 'Vue', adapter: 'vue' }, svelte: { label: 'Svelte', adapter: 'svelte' },
  dom: { label: 'Web UI built at runtime (DOM / custom elements)', adapter: 'vanilla-ts' },
  'vanilla-js': { label: 'HTML + JavaScript', adapter: 'vanilla-js' }, 'vanilla-ts': { label: 'HTML + TypeScript', adapter: 'vanilla-ts' }, electron: { label: 'Electron', adapter: '' },
  tkinter: { label: 'Tkinter', adapter: 'tkinter' }, nicegui: { label: 'NiceGUI', adapter: 'nicegui' }, 'qt-python': { label: 'Qt for Python (PyQt/PySide)', adapter: '' }, kivy: { label: 'Kivy', adapter: '' }, wx: { label: 'wxPython', adapter: '' }, gtk: { label: 'GTK', adapter: '' },
  qml: { label: 'Qt Quick / QML', adapter: 'qml' }, 'qt-widgets': { label: 'Qt Widgets', adapter: '' }, lvgl: { label: 'LVGL', adapter: 'lvgl' }, egui: { label: 'egui', adapter: 'egui' }, slint: { label: 'Slint', adapter: '' }, iced: { label: 'iced', adapter: '' },
  flutter: { label: 'Flutter', adapter: '' }, compose: { label: 'Jetpack Compose', adapter: '' }, android: { label: 'Android Views', adapter: '' }, swiftui: { label: 'SwiftUI', adapter: '' },
  avalonia: { label: 'Avalonia', adapter: '' }, wpf: { label: 'WPF', adapter: '' }, maui: { label: '.NET MAUI', adapter: '' }, winforms: { label: 'Windows Forms', adapter: '' },
  swing: { label: 'Java Swing', adapter: '' }, javafx: { label: 'JavaFX', adapter: '' }, fyne: { label: 'Fyne', adapter: '' }, godot: { label: 'Godot', adapter: '' },
};

const fileName = f => String(f?.filename || f?.relativePath || f?.path || '').replace(/\\+/g, '/').replace(/^\.\//, '');
const fileText = f => String(f?.content ?? f?.source ?? '');
const dirOf = p => { const i = p.lastIndexOf('/'); return i < 0 ? '' : p.slice(0, i); };
const join = (base, rel) => { const parts = []; for (const part of [base, rel].filter(Boolean).join('/').split('/')) { if (!part || part === '.') continue; if (part === '..') parts.pop(); else parts.push(part); } return parts.join('/'); };
const baseName = p => (p.split('/').pop() || '').replace(/\.[^.]+$/, '');
const NOISE_DIR = /(^|\/)(tests?|__tests__|spec|specs|e2e|examples?|samples?|demos?|docs?|fixtures?|benchmarks?|scripts?|tools?|storybook|stories|mocks?|templates?|playground)\//i;

// Bootstrap signals: [framework, extension test, pattern, weight, reason]
const SIGNALS = [
  ['react', /\.[jt]sx?$/, /createRoot\s*\([\s\S]{0,200}?\)\s*\.render\s*\(|ReactDOM\.render\s*\(|hydrateRoot\s*\(/, 40, 'mounts React (createRoot().render)'],
  ['vue', /\.[jt]s$/, /createApp\s*\([\s\S]{0,120}?\.mount\s*\(/, 40, 'mounts Vue (createApp().mount)'],
  ['svelte', /\.[jt]s$/, /new\s+App\s*\(\s*\{\s*target|\bmount\s*\(\s*App\b/, 40, 'mounts a Svelte app'],
  ['electron', /\.[cm]?[jt]s$/, /new\s+BrowserWindow\s*\(/, 25, 'opens an Electron BrowserWindow'],
  ['dom', /\.[cm]?[jt]s$/, /document\.body\.(?:appendChild|append|prepend|replaceChildren)\s*\(|document\.getElementById\([^)]*\)[!?]?\.(?:appendChild|append|replaceChildren)\s*\(/, 20, 'builds its UI with the DOM API at runtime'],
  ['tkinter', /\.py$/, /\.mainloop\s*\(\s*\)/, 35, 'runs the Tk main loop'],
  ['tkinter', /\.py$/, /\b(?:tk|tkinter)\.Tk\s*\(|^\s*from\s+tkinter\s+import|^\s*import\s+tkinter/m, 10, 'uses tkinter'],
  ['nicegui', /\.py$/, /\bui\.run\s*\(/, 40, 'starts NiceGUI (ui.run)'],
  ['qt-python', /\.py$/, /\bQ(?:Gui)?Application\s*\(/, 30, 'creates a QApplication'],
  ['qml', /\.py$/, /QQmlApplicationEngine\s*\(/, 30, 'loads QML from Python'],
  ['kivy', /\.py$/, /\bApp\s*\)\s*:[\s\S]*\.run\s*\(\)|from\s+kivy/, 25, 'runs a Kivy App'],
  ['wx', /\.py$/, /\bwx\.App\s*\(/, 30, 'creates a wx.App'],
  ['gtk', /\.(py|c|js|vala|rs)$/, /Gtk\.(?:Application|Window)\s*\(|gtk_application_new\s*\(|gtk_window_new\s*\(/, 30, 'creates a GTK window'],
  ['flutter', /\.dart$/, /\brunApp\s*\(/, 40, 'starts Flutter (runApp)'],
  ['compose', /\.kts?$/, /\bsetContent\s*\{/, 30, 'sets Compose content (setContent)'],
  ['compose', /\.kts?$/, /fun\s+main\s*\(\s*\)\s*=\s*application\s*\{/, 40, 'starts Compose Desktop (application { })'],
  ['android', /\.(kt|java)$/, /setContentView\s*\(\s*R\.layout\.(\w+)/, 25, 'inflates an Android layout'],
  ['swiftui', /\.swift$/, /@main[\s\S]{0,200}:\s*App\s*\{|WindowGroup\s*\{/, 40, 'declares the SwiftUI @main App'],
  ['qml', /\.(c|cc|cpp)$/, /QQmlApplicationEngine|QQuickView/, 30, 'loads QML (QQmlApplicationEngine)'],
  ['qt-widgets', /\.(cc|cpp)$/, /\bQApplication\s+\w+\s*\(|\bQMainWindow\b/, 25, 'creates a Qt Widgets application'],
  ['lvgl', /\.(c|cc|cpp|ino)$/, /\blv_init\s*\(\s*\)/, 35, 'initialises LVGL (lv_init)'],
  ['egui', /\.rs$/, /eframe::run_(?:native|simple_native)\s*\(|egui::/, 35, 'starts egui (eframe::run_native)'],
  ['slint', /\.rs$/, /slint::include_modules!|slint::slint!/, 35, 'loads Slint UI'],
  ['iced', /\.rs$/, /iced::(?:run|application)\s*\(|impl\s+(?:iced::)?Application\s+for/, 35, 'starts an iced application'],
  ['avalonia', /\.cs$/, /AppBuilder\s*\.\s*Configure\s*</, 40, 'configures an Avalonia AppBuilder'],
  ['maui', /\.cs$/, /MauiApp\s*\.\s*CreateBuilder/, 40, 'builds a .NET MAUI app'],
  ['winforms', /\.cs$/, /Application\.Run\s*\(\s*new\s+\w+/, 30, 'runs a Windows Forms window'],
  ['wpf', /\.xaml$/, /<Application\b[\s\S]{0,400}StartupUri\s*=\s*"([^"]+)"/, 35, 'declares the WPF StartupUri'],
  ['swing', /\.java$/, /\bJFrame\b|SwingUtilities\.invokeLater/, 25, 'creates a Swing JFrame'],
  ['javafx', /\.java$/, /extends\s+Application\b[\s\S]*\blaunch\s*\(|\bStage\b[\s\S]{0,200}\.show\s*\(/, 30, 'launches a JavaFX Application'],
  ['fyne', /\.go$/, /\bapp\.New\s*\(\s*\)|\.ShowAndRun\s*\(\s*\)/, 35, 'runs a Fyne window'],
];
const MAIN_FUNC = [/if\s+__name__\s*==\s*['"]__main__['"]/, /\bvoid\s+main\s*\(/, /\bint\s+main\s*\(/, /\bfn\s+main\s*\(/, /public\s+static\s+void\s+main\s*\(/, /static\s+(?:async\s+)?(?:void|int|Task)\s+Main\s*\(/, /\bfunc\s+main\s*\(\s*\)/, /^@main\b/m];

function manifestHints(files, byName) {
  const hints = []; // { framework, weight, reason, file, entry }
  const add = (framework, weight, reason, file, entry = '') => hints.push({ framework, weight, reason, file, entry: entry ? join(dirOf(file), entry) : '' });
  for (const f of files) {
    const name = fileName(f), base = name.split('/').pop(), text = fileText(f);
    if (base === 'package.json') {
      let pkg; try { pkg = JSON.parse(text); } catch { continue; }
      const deps = { ...(pkg.dependencies || {}), ...(pkg.devDependencies || {}) };
      if (deps.astro) add('astro', 25, 'package.json depends on astro', name, 'src/pages/index.astro');
      if (deps.next) add('next', 25, 'package.json depends on next', name, byName.has(join(dirOf(name), 'app/page.tsx')) ? 'app/page.tsx' : 'pages/index.tsx');
      if (deps.react && !deps.next) add('react', 20, 'package.json depends on react', name);
      if (deps.vue) add('vue', 20, 'package.json depends on vue', name);
      if (deps.svelte) add('svelte', 20, 'package.json depends on svelte', name);
      if (deps.electron) add('electron', 15, 'package.json depends on electron', name, typeof pkg.main === 'string' ? pkg.main : '');
    } else if (base === 'pubspec.yaml' && /\bsdk:\s*flutter\b|^\s*flutter:\s*$/m.test(text)) add('flutter', 35, 'pubspec.yaml uses the Flutter SDK', name, 'lib/main.dart');
    else if (base === 'Cargo.toml') {
      if (/^\s*(?:eframe|egui)\s*=/m.test(text)) add('egui', 30, 'Cargo.toml depends on eframe/egui', name, 'src/main.rs');
      if (/^\s*slint\s*=/m.test(text)) add('slint', 30, 'Cargo.toml depends on slint', name, 'src/main.rs');
      if (/^\s*iced\s*=/m.test(text)) add('iced', 30, 'Cargo.toml depends on iced', name, 'src/main.rs');
    } else if (base === 'pyproject.toml' || base === 'requirements.txt' || base === 'setup.cfg') {
      if (/\b(?:PyQt[56]|PySide[26])\b/i.test(text)) add('qt-python', 20, `${base} requires PyQt/PySide`, name);
      if (/\bnicegui\b/i.test(text)) add('nicegui', 25, `${base} requires nicegui`, name);
      if (/\bkivy\b/i.test(text)) add('kivy', 25, `${base} requires kivy`, name);
      if (/\bwxPython\b/i.test(text)) add('wx', 25, `${base} requires wxPython`, name);
      for (const m of text.matchAll(/^\s*[\w.-]+\s*=\s*["']([\w.]+):\w+["']/gm)) { const mod = m[1].replace(/\./g, '/'); for (const cand of [`${mod}.py`, `src/${mod}.py`, `${mod}/__main__.py`]) if (byName.has(join(dirOf(name), cand))) add('', 20, `${base} declares it as the app script`, name, cand); }
    } else if (base === 'CMakeLists.txt') {
      if (/qt_add_qml_module|Qt[56]?::Quick\b|Qt[56]Quick\b/.test(text)) { const qml = /QML_FILES\s+([^\s)]+\.qml)/.exec(text)?.[1]; add('qml', 30, 'CMakeLists.txt builds a Qt Quick module', name, qml || ''); }
      else if (/Qt[56]?::Widgets\b/.test(text)) add('qt-widgets', 25, 'CMakeLists.txt links Qt Widgets', name);
      if (/\blvgl\b/i.test(text)) add('lvgl', 25, 'CMakeLists.txt links LVGL', name);
      const exe = /add_executable\s*\(\s*[\w${}-]+\s+([^)]*)\)/.exec(text)?.[1]?.split(/\s+/).find(x => /\.(c|cc|cpp)$/.test(x));
      if (exe) add('', 15, 'CMakeLists.txt builds it as the executable', name, exe);
    } else if (/^build\.gradle(\.kts)?$/.test(base)) {
      if (/compose\s*(=\s*)?true|androidx\.compose|org\.jetbrains\.compose/.test(text)) add('compose', 25, `${base} enables Jetpack Compose`, name);
      else if (/com\.android\.application/.test(text)) add('android', 15, `${base} builds an Android app`, name);
    } else if (/\.(cs|fs|vb)proj$/.test(base)) {
      if (/Avalonia/.test(text)) add('avalonia', 30, `${base} references Avalonia`, name);
      if (/<UseWPF>\s*true/i.test(text)) add('wpf', 30, `${base} uses WPF`, name);
      if (/<UseMaui>\s*true/i.test(text)) add('maui', 30, `${base} uses .NET MAUI`, name);
      if (/<UseWindowsForms>\s*true/i.test(text)) add('winforms', 30, `${base} uses Windows Forms`, name);
    } else if (base === 'go.mod' && /fyne\.io\/fyne/.test(text)) add('fyne', 30, 'go.mod requires Fyne', name);
    else if (/\.qmlproject$/.test(base)) { const main = /mainFile\s*:\s*"([^"]+)"/.exec(text)?.[1]; add('qml', 30, `${base} names the main QML file`, name, main || ''); }
    else if (base === 'project.godot') add('godot', 30, 'project.godot found', name);
    else if (/^(rspack|webpack|vite|rollup|rsbuild|esbuild|parcel|farm)\.config\.[cm]?[jt]s$/.test(base) || /^rsbuild\.config/.test(base)) {
      const tool = base.split('.')[0];
      // entry: "./src/index.ts" | entry: { main: "./src/index.ts" } | input: "src/main.ts" | source: { entry: { index: './src/index.tsx' } }
      const block = /\b(?:entry|input|entryPoints)\s*:\s*(\{[\s\S]{0,600}?\}|\[[\s\S]{0,400}?\]|["'`][^"'`]+["'`])/.exec(text)?.[1] || '';
      for (const m of block.matchAll(/["'`](\.{0,2}\/?[\w@./-]+\.(?:[cm]?[jt]sx?|vue|svelte|html?))["'`]/g)) add('', 25, `${base} names it as the ${tool} entry`, name, m[1].replace(/^\.\//, ''));
    }
    else if (/\.(xml)$/.test(base) && /(^|\/)res\/layout\//.test(name)) add('android', 5, 'Android layout resource', name);
  }
  return hints;
}

function resolveRelative(from, spec, byName, exts) {
  if (!spec || !/^[./]/.test(spec)) return '';
  const base = spec.startsWith('/') ? spec.replace(/^\/+/, '') : join(dirOf(from), spec);
  for (const cand of [base, ...exts.map(e => `${base}${e}`), ...exts.map(e => `${base}/index${e}`)]) if (byName.has(cand)) return cand;
  // web roots: "/src/main.tsx" relative to the html file's folder
  if (spec.startsWith('/')) { const local = join(dirOf(from), spec.replace(/^\/+/, '')); if (byName.has(local)) return local; }
  return '';
}

/** The file that holds the visual tree for an entry (follows render/load/mount references). */
function followUi(file, framework, byName) {
  const text = fileText(byName.get(file));
  const webExt = ['.tsx', '.jsx', '.ts', '.js', '.vue', '.svelte'];
  if (/\.html?$/.test(file)) {
    const src = /<script[^>]+type=["']module["'][^>]*src=["']([^"']+)["']/i.exec(text)?.[1] || /<script[^>]+src=["']([^"']+)["'][^>]*type=["']module["']/i.exec(text)?.[1];
    const target = resolveRelative(file, src, byName, webExt);
    return target ? followUi(target, framework, byName) || target : '';
  }
  if (['react', 'vue', 'svelte', 'next'].includes(framework)) {
    const comp = /render\s*\(\s*(?:<\s*(?:React\.)?StrictMode\s*>\s*)?<\s*([A-Z]\w*)/.exec(text)?.[1] || /createApp\s*\(\s*([A-Z]\w*)/.exec(text)?.[1] || /(?:new\s+|mount\s*\(\s*)([A-Z]\w*)/.exec(text)?.[1];
    const spec = comp && new RegExp(`import\\s+${comp}\\s+from\\s+['"]([^'"]+)['"]`).exec(text)?.[1];
    return resolveRelative(file, spec, byName, webExt);
  }
  if (framework === 'electron') {
    const page = /loadFile\s*\(\s*(?:path\.join\s*\([^,]+,\s*)?['"]([^'"]+\.html?)['"]/.exec(text)?.[1];
    if (page) { const hit = [...byName.keys()].find(n => n === join(dirOf(file), page) || n.endsWith(`/${page.replace(/^\.?\//, '')}`)); if (hit) return hit; }
    return '';
  }
  if (framework === 'qml') {
    const url = /\.load\s*\(\s*(?:QUrl\s*\(\s*)?(?:u|QStringLiteral\s*\(\s*)?["'](?:qrc:\/?|:\/?)?([^"']+\.qml)["']/.exec(text)?.[1];
    if (url) { const tail = url.replace(/^\/+/, ''); const hit = [...byName.keys()].find(n => n === tail || n.endsWith(`/${tail}`) || n.endsWith(`/${tail.split('/').pop()}`)); if (hit) return hit; }
    const mod = /loadFromModule\s*\(\s*(?:u)?["'][\w.]+["']\s*,\s*(?:u)?["'](\w+)["']/.exec(text)?.[1];
    if (mod) { const hit = [...byName.keys()].find(n => n.endsWith(`/${mod}.qml`) || n === `${mod}.qml`); if (hit) return hit; }
    return [...byName.keys()].find(n => /(?:^|\/)(?:Main|main)\.qml$/.test(n)) || '';
  }
  if (framework === 'wpf') { const uri = /StartupUri\s*=\s*"([^"]+)"/.exec(text)?.[1]; return resolveRelative(file, uri ? `./${uri}` : '', byName, []); }
  if (framework === 'avalonia' || framework === 'wpf') return [...byName.keys()].find(n => /(?:^|\/)MainWindow\.a?xaml$/.test(n)) || '';
  if (framework === 'android') { const layout = /R\.layout\.(\w+)/.exec(text)?.[1]; return layout ? [...byName.keys()].find(n => n.endsWith(`res/layout/${layout}.xml`)) || '' : ''; }
  return '';
}

/**
 * Rank GUI entry points. Returns { candidates, best, manifests } where each candidate is
 * { file, uiFile, framework, label, adapter, score, reasons }.
 */
export function findGuiEntries(files = []) {
  const list = (files || []).map(f => ({ filename: fileName(f), content: fileText(f) })).filter(f => f.filename);
  const byName = new Map(list.map(f => [f.filename, f]));
  const manifests = manifestHints(list, byName);
  const scores = new Map(), pending = [];
  const bump = (file, framework, weight, reason) => {
    if (!byName.has(file)) return;
    const c = scores.get(file) || { file, frameworks: new Map(), score: 0, reasons: [], signals: 0 };
    c.score += weight; if (reason && !c.reasons.includes(reason)) c.reasons.push(reason);
    if (framework) c.frameworks.set(framework, (c.frameworks.get(framework) || 0) + weight);
    scores.set(file, c); return c;
  };
  for (const f of list) {
    const name = f.filename, text = f.content;
    if (text.length > 1_500_000) continue;
    for (const [fw, extRe, re, weight, reason] of SIGNALS) if (extRe.test(name) && re.test(text)) { const c = bump(name, fw, weight, reason); c.signals++; }
    if (MAIN_FUNC.some(re => re.test(text)) && scores.has(name)) bump(name, '', 10, 'defines the program entry (main)');
    if (/\.astro$/.test(name) && /(?:^|\/)src\/pages\/index\.astro$/.test(name)) { const c = bump(name, 'astro', 40, 'is the Astro home page (src/pages/index.astro)'); c.signals++; }
    if (/\.qml$/.test(name) && /^\s*(?:ApplicationWindow|Window)\s*\{/m.test(text)) { const c = bump(name, 'qml', 25, 'declares a QML ApplicationWindow'); c.signals++; }
    if (/\.a?xaml$/.test(name) && /<Window\b/.test(text)) { const c = bump(name, /\.axaml$/.test(name) || /avaloniaui/.test(text) ? 'avalonia' : 'wpf', 20, 'declares a XAML Window'); c.signals++; }
    if (/\.ui$/.test(name) && /class="Gtk(?:Application)?Window"/.test(text)) { const c = bump(name, 'gtk', 20, 'declares a GTK window in a .ui file'); c.signals++; }
    if (/(?:^|\/)index\.html?$/.test(name) && /<script\b/i.test(text)) {
      const c = bump(name, /\.tsx?["']/.test(text) ? 'vanilla-ts' : 'vanilla-js', 15, 'is an HTML entry page with scripts'); c.signals++;
      const src = /<script[^>]+type=["']module["'][^>]*src=["']([^"']+)["']/i.exec(text)?.[1] || /<script[^>]+src=["']([^"']+)["'][^>]*type=["']module["']/i.exec(text)?.[1];
      const target = resolveRelative(name, src, byName, ['.tsx', '.jsx', '.ts', '.js']);
      if (target) pending.push([target, `is loaded by ${name}`]);
    }
  }
  for (const [file, reason] of pending) if (scores.has(file)) bump(file, '', 15, reason);
  for (const h of manifests) {
    if (h.entry && byName.has(h.entry)) { const c = bump(h.entry, h.framework, 30, h.framework ? `${h.reason} and names this file` : h.reason); c.signals++; }
    for (const c of scores.values()) if (h.framework && c.frameworks.has(h.framework) && dirOf(c.file).startsWith(dirOf(h.file))) { c.score += h.weight; if (!c.reasons.includes(h.reason)) c.reasons.push(h.reason); c.frameworks.set(h.framework, c.frameworks.get(h.framework) + h.weight); }
  }
  // Project-wide: custom elements / DOM-built UI means a static source import cannot see the interface.
  let customElements = 0, domBuilders = 0;
  for (const f of list) if (/\.[cm]?[jt]sx?$/.test(f.filename) && !NOISE_DIR.test(`/${f.filename}`)) { customElements += (f.content.match(/customElements\.define\s*\(/g) || []).length; if (/\bextends\s+HTMLElement\b|document\.createElement\s*\(/.test(f.content)) domBuilders++; }
  const candidates = [];
  for (const c of scores.values()) {
    if (!c.signals) continue;
    const depth = c.file.split('/').length - 1, base = baseName(c.file);
    if (/^(main|app|index|program|application|mainwindow|mainactivity|__main__)$/i.test(base)) { c.score += 8; }
    c.score -= Math.min(12, depth * 2);
    if (NOISE_DIR.test(`/${c.file}`)) { c.score -= 30; c.reasons.push('ranked lower: inside a test/example/docs folder'); }
    if (/\.(test|spec|stories)\.[^.]+$/.test(c.file)) c.score -= 40;
    const framework = [...c.frameworks.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] || '';
    const uiFile = framework ? followUi(c.file, framework, byName) : '';
    if (uiFile && uiFile !== c.file) c.reasons.push(`the UI itself is in ${uiFile}`);
    // An HTML shell whose body is only empty mount points (<div id="app"></div>) plus scripts: the page is drawn by code.
    const emptyShell = /\.html?$/.test(c.file) && (() => { const body = /<body[^>]*>([\s\S]*?)<\/body>/i.exec(fileText(byName.get(c.file)))?.[1]; if (body == null) return false; const rest = body.replace(/<script\b[\s\S]*?<\/script>|<noscript\b[\s\S]*?<\/noscript>|<!--[\s\S]*?-->/gi, ''); return !rest.replace(/<[^>]+>/g, '').trim() && (rest.match(/<[a-z]/gi) || []).length <= 3; })();
    const runtimeRendered = (framework === 'dom' || ((framework === 'vanilla-ts' || framework === 'vanilla-js') && (customElements > 0 || domBuilders > 2 || (emptyShell && domBuilders > 0)))) || (/\.html?$/.test(c.file) && !/<body[^>]*>[\s\S]*<(?!script|noscript|\/body)[a-z]/i.test(fileText(byName.get(c.file))) && (customElements > 0 || domBuilders > 2));
    if (runtimeRendered && (customElements || domBuilders)) c.reasons.push(`the interface is created at runtime (${customElements ? `${customElements} custom elements` : `${domBuilders} ${domBuilders === 1 ? "file builds" : "files build"} DOM`})`);
    candidates.push({ runtimeRendered, file: c.file, uiFile: uiFile && uiFile !== c.file ? uiFile : '', framework, label: FRAMEWORKS[framework]?.label || framework || 'Unknown', adapter: FRAMEWORKS[framework]?.adapter || '', score: Math.round(c.score), reasons: c.reasons });
  }
  candidates.sort((a, b) => b.score - a.score || a.file.split('/').length - b.file.split('/').length || a.file.localeCompare(b.file));
  // A framework named only by a manifest (no bootstrap code found) still counts as a weak candidate.
  if (!candidates.length) for (const h of manifests) if (h.framework) candidates.push({ file: h.entry && byName.has(h.entry) ? h.entry : '', uiFile: '', framework: h.framework, label: FRAMEWORKS[h.framework]?.label || h.framework, adapter: FRAMEWORKS[h.framework]?.adapter || '', score: h.weight, reasons: [h.reason] });
  return { runtime: { customElements, domBuilders }, candidates: candidates.slice(0, 12), best: candidates[0] || null, manifests: manifests.map(({ framework, reason, file }) => ({ framework, reason, file })) };
}
