import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { snapshotStyle, snapshotToNodes, projectFromSnapshot, nameFor } from '../standalone/js/rendered-import.js';
import { findGuiEntries } from '../standalone/js/entry-finder.js';
import { previewBridge } from '../vscode-extension/lib/preview-proxy.mjs';
import { allNodes } from '../standalone/js/model.js';

// --- style conversion: camelCase and shorthands ---
assert.deepEqual(snapshotStyle({ 'padding-top': '8px', 'padding-right': '12px', 'padding-bottom': '8px', 'padding-left': '12px' }), { padding: '8px 12px' });
assert.deepEqual(snapshotStyle({ 'margin-top': '4px', 'margin-right': '4px', 'margin-bottom': '4px', 'margin-left': '4px' }), { margin: '4px' });
assert.deepEqual(snapshotStyle({ 'border-top-width': '1px', 'border-right-width': '1px', 'border-bottom-width': '1px', 'border-left-width': '1px', 'border-top-style': 'solid', 'border-right-style': 'solid', 'border-bottom-style': 'solid', 'border-left-style': 'solid', 'border-top-color': 'red', 'border-right-color': 'red', 'border-bottom-color': 'red', 'border-left-color': 'red' }), { border: '1px solid red' });
assert.deepEqual(snapshotStyle({ 'border-bottom-width': '2px', 'border-bottom-style': 'dashed', 'border-bottom-color': 'blue' }), { borderBottom: '2px dashed blue' });
assert.deepEqual(snapshotStyle({ 'row-gap': '8px', 'column-gap': '8px', 'overflow-x': 'hidden', 'overflow-y': 'hidden' }), { gap: '8px', overflow: 'hidden' });
assert.deepEqual(snapshotStyle({ 'border-top-left-radius': '6px', 'border-top-right-radius': '6px', 'border-bottom-right-radius': '6px', 'border-bottom-left-radius': '6px', 'background-color': 'rgb(1, 2, 3)' }), { borderRadius: '6px', backgroundColor: 'rgb(1, 2, 3)' });

// --- readable layer names ---
assert.equal(nameFor({ tag: 'chili-home', customElement: true, classes: ['x'] }), 'chili-home');
assert.equal(nameFor({ tag: 'div', classes: ['_packages_ui_src_home_home_module_css-left'] }), 'div.home-left');
assert.equal(nameFor({ tag: 'div', classes: ['Button_primary__a1B2c'] }), 'div.Button_primary');
assert.equal(nameFor({ tag: 'section', domId: 'hero', classes: [] }), 'section#hero');

// --- records → layers (a chili3d-like start screen) ---
const snapshot = {
  title: 'Chili3D', url: 'http://127.0.0.1:4400/', viewport: { width: 1276, height: 796 }, page: { 'background-color': 'rgb(24, 24, 24)', color: 'rgb(255, 255, 255)' },
  records: [
    { id: 1, parentId: null, tag: 'chili-home', customElement: true, classes: [], style: { display: 'flex', width: '1276px', height: '796px' }, text: '' },
    { id: 2, parentId: 1, tag: 'div', classes: ['_x_home_module_css-left'], style: { display: 'flex', 'flex-direction': 'column' }, text: '' },
    { id: 3, parentId: 2, tag: 'button', classes: [], style: { 'background-color': 'rgb(60, 60, 60)' }, text: 'New Document' },
    { id: 4, parentId: 2, tag: 'select', classes: [], style: {}, text: '', options: ['English', '简体中文'] },
    { id: 5, parentId: 1, tag: 'div', classes: [], style: {}, text: 'Welcome to', mixed: true, runs: [{ text: 'Welcome to' }, { el: true }] },
    { id: 6, parentId: 5, tag: 'span', classes: [], style: { 'font-weight': '700' }, text: 'chili3d' },
    { id: 7, parentId: 2, tag: 'svg', classes: [], style: { width: '16px', height: '16px' }, text: '', svg: '<svg width="16" height="16"><path d="M0 0h4"/></svg>' },
    { id: 8, parentId: 1, tag: 'canvas', classes: [], style: { width: '640px', height: '480px' }, text: '', rect: { w: 640, h: 480 } },
    { id: 9, parentId: 2, tag: 'img', classes: [], style: {}, text: '', src: 'data:image/png;base64,AAAA', alt: 'logo' },
    { id: 10, parentId: 2, tag: 'input', classes: [], style: {}, text: '', inputType: 'checkbox', checked: true },
  ],
};
const { root, stats } = snapshotToNodes(snapshot);
assert.equal(root.type, 'page');
assert.equal(root.style.base.backgroundColor, 'rgb(24, 24, 24)', 'page colours come from body/html');
const home = root.children[0];
assert.equal(home.name, 'chili-home');
assert.equal(home.style.base.display, 'flex');
const left = home.children[0];
assert.equal(left.name, 'div.home-left');
assert.deepEqual(left.meta.captured.classes, ['_x_home_module_css-left'], 'original classes are kept for tracing edits to CSS-module rules');
assert.equal(left.children[0].meta.captured.text, 'New Document');
assert.equal(left.children[0].meta.captured.style.backgroundColor, 'rgb(60, 60, 60)');
const types = left.children.map(n => n.type);
assert.deepEqual(types, ['button', 'select', 'rawSvg', 'image', 'checkbox']);
assert.equal(left.children[0].props.text, 'New Document');
assert.equal(left.children[1].props.options, 'English\n简体中文');
assert.equal(left.children[0].style.base.padding, undefined, 'no designer default styles are mixed in');
const welcome = home.children[1];
assert.deepEqual(welcome.children.map(n => `${n.type}:${n.props.text}`), ['text:Welcome to', 'text:chili3d'], 'mixed text keeps its order');
const canvas = home.children[2];
assert.match(canvas.name, /^canvas \(640×480\)/);
assert.equal(canvas.children[0].props.text.startsWith('Canvas: drawn at runtime'), true);
assert.deepEqual({ ...stats }, { elements: 10, text: 3, images: 1, icons: 1, canvases: 1, customElements: 1, inputs: 2 });
assert.ok(allNodes(root).every(n => n.meta.renderedSnapshot || n.type === 'page' || n.name === 'text' || n.name === 'Canvas note'), 'captured layers are marked as a snapshot');
const { project } = projectFromSnapshot(snapshot, { name: 'chili3d' });
assert.equal(project.name, 'chili3d');
assert.equal(project.pages[0].name, 'Chili3D');
assert.equal(project.settings.breakpoints.find(b => b.id === 'base').width, 1276, 'desktop width follows the captured viewport');
assert.equal(project.workspace.renderedImport.url, 'http://127.0.0.1:4400/');

// --- the preview bridge offers the snapshot, read-only ---
const bridgeSource = previewBridge.toString();
assert.doesNotThrow(() => new Function(bridgeSource));
assert.match(bridgeSource, /aud-preview-snapshot-result/);
assert.match(bridgeSource, /createElement\('iframe'\)/, 'defaults are measured in a blank iframe, not the app');

// --- entry finder: bundler config entries and runtime-built UIs (chili3d layout) ---
const chili = [
  { filename: 'package.json', content: JSON.stringify({ scripts: { dev: 'rspack dev' }, devDependencies: { '@rspack/cli': '1.7.3' } }) },
  { filename: 'rspack.config.ts', content: 'export default defineConfig({ entry: { main: "./packages/web/src/index.ts" }, plugins: [new rspack.HtmlRspackPlugin({ template: "./public/index.html" })] });' },
  { filename: 'public/index.html', content: '<!DOCTYPE html><html><head><script type="text/javascript">(function(){})()</script></head><body><noscript>You need to enable JavaScript to run this app.</noscript></body></html>' },
  { filename: 'packages/web/src/index.ts', content: 'import { AppBuilder } from "@chili3d/builder";\nconst loading = new Loading();\ndocument.body.appendChild(loading);\nnew AppBuilder().useUI().build();' },
  { filename: 'packages/ui/src/mainWindow.ts', content: 'export class MainWindow extends HTMLElement { }\ncustomElements.define("chili3d-main-window", MainWindow);' },
  { filename: 'packages/ui/src/home.ts', content: 'export class Home extends HTMLElement { }\ncustomElements.define("chili-home", Home);' },
  { filename: 'plugins/hello/rspack.config.ts', content: 'export default { entry: "./src/index.ts" }' },
  { filename: 'plugins/hello/src/index.ts', content: 'export default {}' },
];
const found = findGuiEntries(chili);
assert.equal(found.best.file, 'packages/web/src/index.ts', 'the bundler entry, not the empty HTML template');
assert.equal(found.best.runtimeRendered, true);
assert.ok(found.best.reasons.some(r => /rspack\.config\.ts names it as the rspack entry/.test(r)));
assert.ok(found.best.reasons.some(r => /2 custom elements/.test(r)));
assert.equal(found.runtime.customElements, 2);

// --- managed preview: dev-server URL lines and the watcher-limit retry ---
const launch = readFileSync(new URL('../launch-designer.mjs', import.meta.url), 'utf8');
const urlRe = /\\b\(\?:Local\|Loopback\)/;
assert.match(launch, urlRe, 'Vite "Local:" and webpack/rspack "Loopback:" URLs are recognised');
const WATCHER = /\b(?:EMFILE|ENOSPC)\b[^\n]*(?:watch|inotify)|too many open files[^\n]*watch|System limit for number of file watchers/i;
assert.ok(WATCHER.test("Error: EMFILE: too many open files, watch '/x/public'"));
assert.ok(launch.includes("CHOKIDAR_USEPOLLING:'1'") && launch.includes("WATCHPACK_POLLING:'true'"), 'retries with polling watchers');

const app = readFileSync(new URL('../standalone/js/app.js', import.meta.url), 'utf8');
assert.ok(app.includes("{id:'workspace.captureScreen'") && app.includes('id="live-screen-btn"') === false, 'capture screen command');
assert.ok(readFileSync(new URL('../standalone/index.html', import.meta.url), 'utf8').includes('id="live-screen-btn"'), 'Live toolbar button');
assert.ok(app.includes("el.innerHTML=sanitizeSvgMarkup(n.props?.markup??n.props?.svg"), 'Raw SVG layers render their sanitised markup on the canvas');
assert.ok(app.includes("ws.renderedImport){"), 'sync status marks captured projects');
const bridgeJs = readFileSync(new URL('../standalone/js/roundtrip-app-bridge.js', import.meta.url), 'utf8');
assert.ok(bridgeJs.includes("if(p?.workspace?.renderedImport)throw new Error"), 'design → source is blocked for captures');
assert.ok(app.includes("{id:'workspace.importRendered'") && app.includes("'workspace.importExisting','workspace.importRendered'"), 'File menu command');
assert.ok(app.includes('data-import-rendered'), 'offered in the import review for runtime-built UIs');
console.log('rendered-import.test.mjs passed');

// A captured project can never be written back over the app's files.
{
  const { installRoundTripAppBridge } = await import('../standalone/js/roundtrip-app-bridge.js');
  const { project: captured } = projectFromSnapshot(snapshot, { name: 'cap' });
  captured.workspace.rootPath = '/tmp/does-not-matter';
  const api = installRoundTripAppBridge({ getProject: () => captured, getSelected: () => captured.pages[0].root, markDirty() {}, render() {} });
  await assert.rejects(api.syncNow('design-to-source'), /capture of a running app/);
  await assert.rejects(api.setLiveLoop({ enabled: true, mode: 'design-to-source' }), /not available for a captured running app/);
  await api.dispose();
  console.log('captured projects are protected from design → source');
}
