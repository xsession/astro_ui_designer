import assert from 'node:assert/strict';
import { findGuiEntries, isImportableSource } from '../standalone/js/entry-finder.js';
import { installRoundTripAppBridge } from '../standalone/js/roundtrip-app-bridge.js';
import { learnFromExamples, validateTrainedPlugin } from '../standalone/js/framework-trainer.js';
import { activateLearnedPlugin } from '../standalone/js/framework-learning.js';
import { unregisterRoundTripAdapter } from '../standalone/js/roundtrip-adapter-sdk.js';
import { createSampleProject } from '../standalone/js/model.js';

const best = files => findGuiEntries(files).best;

// --- importable files: new languages and manifests, build folders skipped ---
for (const ok of ['lib/main.dart', 'app/src/main/java/com/x/MainActivity.kt', 'Sources/App/ContentView.swift', 'src/MainWindow.axaml', 'ui/window.ui', 'pubspec.yaml', 'pyproject.toml', 'Demo.csproj', 'go.mod', 'app/build.gradle.kts', 'src/main.rs', 'qml/Main.qml']) assert.ok(isImportableSource(ok), ok);
for (const no of ['node_modules/react/index.js', 'build/app.js', '.dart_tool/x.dart', 'bin/Debug/App.dll', 'photo.png', 'ios/Pods/x.swift']) assert.ok(!isImportableSource(no), no);

// --- Vite + React: index.html → main.tsx → App.tsx; tests and examples rank lower ---
const vite = [
  { filename: 'package.json', content: JSON.stringify({ dependencies: { react: '^19', 'react-dom': '^19' }, devDependencies: { vite: '^7' } }) },
  { filename: 'index.html', content: '<!doctype html><div id="root"></div><script type="module" src="/src/main.tsx"></script>' },
  { filename: 'src/main.tsx', content: "import { createRoot } from 'react-dom/client';\nimport App from './App';\ncreateRoot(document.getElementById('root')!).render(<App />);" },
  { filename: 'src/App.tsx', content: 'export default function App(){ return <main><h1>Shop</h1></main> }' },
  { filename: 'examples/demo/main.tsx', content: "import { createRoot } from 'react-dom/client';\nimport Demo from './Demo';\ncreateRoot(el).render(<Demo />);" },
  { filename: 'src/App.test.tsx', content: "import { createRoot } from 'react-dom/client'; createRoot(x).render(<App/>)" },
];
let b = best(vite);
assert.equal(b.file, 'src/main.tsx');
assert.equal(b.uiFile, 'src/App.tsx', 'follows the rendered component');
assert.equal(b.framework, 'react');
assert.ok(b.reasons.some(r => /createRoot/.test(r)) && b.reasons.some(r => /package\.json/.test(r)));
const viteAll = findGuiEntries(vite).candidates;
assert.ok(viteAll.find(c => c.file === 'examples/demo/main.tsx').score < b.score, 'examples rank lower');
assert.ok(!viteAll.slice(0, 2).some(c => c.file.includes('.test.')), 'tests rank lowest');

// --- Qt Quick: C++ main loads the QML that holds the UI ---
const qt = [
  { filename: 'CMakeLists.txt', content: 'find_package(Qt6 REQUIRED COMPONENTS Quick)\nqt_add_executable(app src/main.cpp)\nqt_add_qml_module(app URI Demo QML_FILES qml/Main.qml qml/Panel.qml)' },
  { filename: 'src/main.cpp', content: '#include <QGuiApplication>\n#include <QQmlApplicationEngine>\nint main(int argc, char *argv[]) { QGuiApplication app(argc, argv); QQmlApplicationEngine engine; engine.loadFromModule("Demo", "Main"); return app.exec(); }' },
  { filename: 'qml/Main.qml', content: 'import QtQuick\nApplicationWindow {\n  visible: true\n  Panel {}\n}' },
  { filename: 'qml/Panel.qml', content: 'import QtQuick\nRectangle { }' },
  { filename: 'tests/tst_main.cpp', content: 'int main() { QQmlApplicationEngine e; }' },
];
b = best(qt);
assert.equal(b.framework, 'qml');
assert.ok(['src/main.cpp', 'qml/Main.qml'].includes(b.file));
const qtMain = findGuiEntries(qt).candidates.find(c => c.file === 'src/main.cpp');
assert.equal(qtMain.uiFile, 'qml/Main.qml', 'loadFromModule resolves to the QML file');

// --- Tkinter app in a package, with tkinter snippets in docs/ ---
const tk = [
  { filename: 'pyproject.toml', content: '[project]\nname = "notes"\n[project.gui-scripts]\nnotes = "notes.app:main"\n' },
  { filename: 'notes/app.py', content: 'import tkinter as tk\nfrom notes.widgets import Toolbar\ndef main():\n    root = tk.Tk()\n    Toolbar(root)\n    root.mainloop()\nif __name__ == "__main__":\n    main()\n' },
  { filename: 'notes/widgets.py', content: 'import tkinter as tk\nclass Toolbar(tk.Frame): pass\n' },
  { filename: 'docs/snippets/hello.py', content: 'import tkinter as tk\nr = tk.Tk()\nr.mainloop()\n' },
];
b = best(tk);
assert.equal(b.file, 'notes/app.py');
assert.equal(b.framework, 'tkinter');
assert.ok(b.reasons.some(r => /pyproject\.toml declares it as the app script/.test(r)));

// --- Flutter with no plugin installed: detected, and training is suggested ---
const flutter = [
  { filename: 'pubspec.yaml', content: 'name: shop\ndependencies:\n  flutter:\n    sdk: flutter\n' },
  { filename: 'lib/main.dart', content: "import 'package:flutter/material.dart';\nvoid main() => runApp(const ShopApp());\nclass ShopApp extends StatelessWidget { Widget build(BuildContext c) { return MaterialApp(home: Scaffold(body: Column(children: [Text('Hi'), ElevatedButton(onPressed: () {}, child: Text('Buy'))]))); } }" },
  { filename: 'test/widget_test.dart', content: "import 'package:flutter_test/flutter_test.dart';\nvoid main() { testWidgets('x', (t) async { await t.pumpWidget(const ShopApp()); }); }" },
];
b = best(flutter);
assert.equal(b.file, 'lib/main.dart');
assert.equal(b.label, 'Flutter');
assert.equal(b.adapter, '', 'no built-in Flutter adapter');

// --- Electron: main process opens a window that loads the renderer HTML ---
const electron = [
  { filename: 'package.json', content: JSON.stringify({ main: 'main.js', devDependencies: { electron: '^38' } }) },
  { filename: 'main.js', content: "const { app, BrowserWindow } = require('electron');\napp.whenReady().then(() => { const w = new BrowserWindow(); w.loadFile('renderer/index.html'); });" },
  { filename: 'renderer/index.html', content: '<!doctype html><body><h1>Notes</h1><script src="./app.js"></script></body>' },
  { filename: 'renderer/app.js', content: 'document.querySelector("h1").textContent = "Notes";' },
];
b = best(electron);
assert.equal(b.file, 'main.js');
assert.equal(b.uiFile, 'renderer/index.html');

// --- analyzeFileSet: the entry point decides the adapter and entry file ---
const project = createSampleProject();
const api = installRoundTripAppBridge({ getProject: () => project, getSelected: () => project.pages[0].root, markDirty() {}, render() {} });
let a = await api.analyzeFiles(vite);
assert.equal(a.backend, 'react');
assert.equal(a.entryFile, 'src/main.tsx');
assert.equal(a.entrySource, 'detected');
assert.ok(a.entryCandidates.length >= 2 && a.entryCandidates[0].adapter === 'react');
a = await api.analyzeFiles(qt);
assert.equal(a.backend, 'qml', 'QML adapter chosen from the C++ entry point, not from .cpp file counts');
assert.equal(a.entryFile, 'qml/Main.qml');
a = await api.analyzeFiles(tk);
assert.equal(a.backend, 'tkinter');
assert.equal(a.entryFile, 'notes/app.py', 'not the docs snippet');
a = await api.analyzeFiles(electron);
assert.equal(a.backend, 'vanilla-js');
assert.equal(a.entryFile, 'renderer/index.html', 'Electron imports the renderer page');
a = await api.analyzeFiles(flutter);
assert.equal(a.ok, false);
assert.match(a.message, /looks like a Flutter project \(entry point lib\/main\.dart/);
assert.equal(a.suggestTraining.file, 'lib/main.dart');

// a trained plugin for Flutter is picked up through the entry point
const { draft } = learnFromExamples([flutter[1]], { label: 'Flutter' });
const spec = validateTrainedPlugin(draft);
activateLearnedPlugin(spec);
a = await api.analyzeFiles(flutter);
assert.equal(a.ok, true);
assert.equal(a.backend, spec.id);
assert.equal(a.entryFile, 'lib/main.dart', 'the app, not test/widget_test.dart');
unregisterRoundTripAdapter(spec.id);
await api.dispose();

console.log('entry-finder.test.mjs passed');

// The VS Code extension's CommonJS scanner keeps an identical copy of the lists.
{
  const { readFileSync } = await import('node:fs');
  const { IMPORT_SOURCE_EXT, IMPORT_SOURCE_NAMES, IMPORT_IGNORE_DIRS } = await import('../standalone/js/entry-finder.js');
  const ext = readFileSync(new URL('../vscode-extension/lib/workspace.js', import.meta.url), 'utf8');
  assert.ok(ext.includes(`const IMPORT_SOURCE_EXT=${IMPORT_SOURCE_EXT.toString()};`), 'extension extension list in sync');
  assert.ok(ext.includes(`const IMPORT_SOURCE_NAMES=${JSON.stringify(IMPORT_SOURCE_NAMES)};`), 'extension manifest names in sync');
  for (const d of IMPORT_IGNORE_DIRS) assert.ok(ext.includes(`"${d}"`), `extension ignores ${d}`);
  console.log('extension scanner lists in sync');
}
