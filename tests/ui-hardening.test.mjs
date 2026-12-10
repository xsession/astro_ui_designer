import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { flowGroupStyle, flowAlignDeclaration, preservesFlow } from '../standalone/js/layout-interaction.js';
import { ensureManualLayoutProject } from '../standalone/js/manual-layout.js';
import { classifyMessage, uiDialog, uiConfirm, uiPrompt, notify } from '../standalone/js/ui-dialogs.js';
import { createProject } from '../standalone/js/model.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = rel => fs.readFileSync(path.join(root, rel), 'utf8');
const app = read('standalone/js/app.js').replace(/\n\s*/g, '');
const workbenches = read('standalone/js/functional-workbenches.js');
const css = read('standalone/styles.css');
const html = read('standalone/index.html');

// P0-1: Layout Tools read settings from the object ensureManualLayoutProject returns.
const manual = ensureManualLayoutProject(createProject());
assert.equal(typeof manual.settings, 'object', 'ensureManualLayoutProject returns project.manualLayout');
assert.doesNotMatch(workbenches, /ensureManualLayoutProject\([^)]*\)\.manualLayout/, 'must not dereference .manualLayout on the ensure result');
assert.match(app, /function renderPanelError\(/, 'dock panels render behind an error boundary');
assert.match(app, /catch\(error\)\{renderPanelError\(target,panel,error\)\}/, 'renderNativePanelTo catches panel failures');

// P0-2 / P2-11: flow-aware grouping and alignment.
assert.deepEqual(flowGroupStyle({ display: 'flex', flexDirection: 'column', gap: '18px', alignItems: 'stretch' }), { position: 'relative', minWidth: '0', minHeight: '0', display: 'flex', flexDirection: 'column', gap: '18px', alignItems: 'stretch' });
assert.equal(flowGroupStyle({ display: 'grid', gap: '12px' }).display, 'flex', 'grid siblings group into a flex row');
assert.equal(flowGroupStyle({ display: 'grid', gap: '12px' }).gap, '12px');
assert.equal(flowGroupStyle({}).display, undefined, 'block flow parent keeps a plain wrapper');
assert.deepEqual(flowAlignDeclaration('vcenter', { display: 'flex' }), { ok: true, declaration: { alignSelf: 'center' } }, 'row: vertical align is cross-axis');
assert.equal(flowAlignDeclaration('left', { display: 'flex' }).ok, false, 'row: horizontal align belongs to the parent');
assert.deepEqual(flowAlignDeclaration('right', { display: 'flex', flexDirection: 'column' }), { ok: true, declaration: { alignSelf: 'flex-end' } });
assert.deepEqual(flowAlignDeclaration('top', { display: 'grid' }), { ok: true, declaration: { alignSelf: 'start' } });
assert.deepEqual(flowAlignDeclaration('hcenter', { display: 'grid' }), { ok: true, declaration: { justifySelf: 'center' } });
assert.equal(flowAlignDeclaration('bogus', { display: 'grid' }).ok, false);
assert.equal(preservesFlow({ display: 'flex' }, 'column', {}), true);
assert.match(app, /function groupSelection\(\)\{.*?if\(ctx\.flow\)/, 'groupSelection has a flow branch');
assert.match(app, /writeGeometry\(x\.node,local,\{position:true,size:true,absolute:true,parent:group\}\)/, 'freeform grouping passes the parent explicitly instead of looking up a detached node');
const groupStart = app.indexOf('function groupSelection(){');
const groupBody = app.slice(groupStart, app.indexOf('function ', groupStart + 10));
const freeformPart = groupBody.slice(groupBody.indexOf('rectBounds(items)'));
assert.ok(freeformPart.indexOf('writeGeometry') > 0 && freeformPart.indexOf('writeGeometry') < freeformPart.indexOf('parent.children=parent.children.filter'), 'freeform geometry is written before nodes are detached');

// P0-3: transactional mutate.
assert.match(app, /function mutate\(fn,label='Changed project',\{coalesceKey\}=\{\}\)\{.*?catch\(error\)\{state\.project=JSON\.parse\(snapshot\);if\(status==='pushed'\)dropHistory\(state\.undoStack\)/, 'mutate rolls back on failure');

// P1-4: no native blocking dialogs anywhere in the runtime.
const runtimeFiles = [...fs.readdirSync(path.join(root, 'standalone/js')).map(f => `standalone/js/${f}`), ...fs.readdirSync(path.join(root, 'standalone/plugins')).map(f => `standalone/plugins/${f}`)]
  .filter(f => f.endsWith('.js') && !f.endsWith('ui-dialogs.js'));
for (const file of runtimeFiles) {
  const src = read(file).replace(/\/\/[^\n]*/g, '');
  const hits = [...src.matchAll(/(?<![.\w$])(alert|confirm|prompt)\(/g)].map(m => m[1]);
  assert.deepEqual(hits, [], `${file} must use ui-dialogs instead of native ${hits.join(', ')}`);
}
assert.equal(classifyMessage('Draw.io import failed: bad xml'), 'error');
assert.equal(classifyMessage('Select a container with at least two children.'), 'warn');
assert.equal(classifyMessage('Saved'), 'info');
assert.equal(notify('info', 'headless').message, 'headless', 'notify is safe without a DOM');
assert.equal(await uiConfirm('x'), false, 'confirm without a DOM resolves false');
assert.equal(await uiPrompt('x'), null, 'prompt without a DOM resolves null');
assert.equal(await uiDialog({ fields: [{ name: 'a' }] }), null);

// P1-1: responsive toolbar — every command-bar item declares an overflow priority.
const toolbar = html.slice(html.indexOf('<div class="toolbar"'), html.indexOf('<div class="workspace">'));
const topLevel = [...toolbar.matchAll(/\n    <(div|details|button)\b([^>]*)>/g)].map(m => m[2]);
assert.ok(topLevel.length >= 8, 'toolbar items found');
for (const attrs of topLevel.filter(a => !/class="spacer"/.test(a))) assert.match(attrs, /data-priority="\d"/, `toolbar item needs data-priority: ${attrs.slice(0, 60)}`);
for (const id of ['export-btn', 'command-btn']) assert.match(toolbar, new RegExp(`id="${id}"[^>]*data-priority="1"`), `${id} is never hidden`);
assert.match(html, /data-toolbar-menu="more"/, 'overflow menu exists');
assert.match(app, /function installToolbarOverflow\(/);

// P1-2 / P1-3: tab overflow and bottom dock layout.
assert.match(app, /function installTabOverflow\(/);
assert.match(app, /const PANEL_GROUPS=/);
assert.doesNotMatch(css.replace(/:where\(\[data-designer-tooltip\]\)/g, ''), /\[data-designer-tooltip\]\{position:relative\}/, 'tooltip positioning must not outrank component rules');
assert.match(app, /astro-ui-designer-bottom-expanded/, 'bottom dock expansion persists');

// P1-5 / P1-6
assert.match(workbenches, /if\(!state\.project\.workspace\?\.rootPath\)\{host\.innerHTML=empty\(/, 'git panel does not call the API without a workspace');
assert.match(read('standalone/js/roundtrip-app-bridge.js'), /if\(watchStarted\)\{watchStarted=false;try\{await roundTripWatchStop\(\)\}catch\{\}\}/);
assert.match(app, /async function disconnectLivePreview\(\)[\s\S]*?if\(bridge\?\.kind==='tkinter'\)await stopTkPreview\(\);else\{if\(bridge\)await disconnectPreview\(\);if\(owned\)await stopPreview\(\)/, 'explicit disconnect stops the owned Tk or web preview');

// Version: one source of truth.
const version = read('VERSION').trim();
assert.equal(JSON.parse(read('package.json')).version, version, 'package version matches VERSION');
assert.equal(JSON.parse(read('vscode-extension/package.json')).version, version, 'extension version matches VERSION');
// The designer carries no version of its own: the host writes it into the page.
assert.doesNotMatch(app, /function appVersion\(\)\{return '/, 'no version number is hard-coded in the designer');
assert.match(app, /meta\[name="aud-version"\]/, 'the designer reads the version from the page');
assert.match(read('launch-designer.mjs'), /<meta name="aud-version" content="\$\{appVersion\}"/, 'the local host writes the version into the page');
assert.match(read('vscode-extension/lib/webview.js'), /<meta name="aud-version" content="\$\{version\}">/, 'the VS Code host writes the version into the page');
assert.doesNotMatch(app, /2\.24\.0-penpot-live-loop/);

// Phase 3: information architecture.
const menuBlock = app.slice(app.indexOf('const MENU_COMMANDS={'), app.indexOf('};', app.indexOf('const MENU_COMMANDS={')));
const menuIds = [...menuBlock.matchAll(/'([a-z]+\.[A-Za-z.]+)'/g)].map(m => m[1]);
const dupes = menuIds.filter((id, i) => menuIds.indexOf(id) !== i);
assert.deepEqual(dupes, [], 'each command lives in exactly one menu');
const commandIds = [...app.matchAll(/\{id:'([a-z]+\.[A-Za-z]+)',category:/g)].map(m => m[1]);
assert.deepEqual(commandIds.filter(id => !menuIds.includes(id)), [], 'every palette command is reachable from a menu');
assert.deepEqual([...html.matchAll(/data-menu="([a-z]+)"/g)].map(m => m[1]), ['file','edit','object','arrange','page','view','sync','check','help']);
assert.match(html, /class="menubar" role="menubar"/);
assert.match(app, /role="menu"/); assert.match(app, /e\.key==='ArrowRight'\|\|e\.key==='ArrowLeft'/, 'menus switch with arrow keys');
const fkeys = Object.fromEntries([...app.matchAll(/\{id:'view\.(design|prototype|split|code|preview|simulate|lab)'[^}]*?defaultBindings:\['(F\d)'\]/g)].map(m => [m[1], m[2]]));
assert.deepEqual(fkeys, { prototype: 'F3', design: 'F2', split: 'F4', code: 'F5', preview: 'F6', simulate: 'F7', lab: 'F8' }, 'F-keys follow the toolbar order');
assert.match(html, /data-toolbar-menu="sync"/, 'Sync hub exists');
for (const id of ['import-project-btn', 'workspace-btn', 'live-roundtrip-btn', 'live-preview-btn', 'roundtrip-btn']) assert.ok(html.slice(html.indexOf('data-toolbar-menu="sync"'), html.indexOf('data-toolbar-menu="tools"')).includes(`id="${id}"`), `${id} lives in the Sync hub`);
assert.match(app, /function syncStatusModel\(/);
assert.match(app, /function updateDocumentTitle\(\)\{[^}]*document\.title=/);
assert.match(app, /function autoFitCanvas\(/); assert.match(css, /\.artboard\{flex:none\}/, 'artboard is laid out at the true breakpoint width');
assert.match(html, /<button id="zoom-label"/, 'zoom label is a menu button');

// Phase 4: features.
assert.match(app, /undoStack:createHistory\(\)/, 'labelled history module drives undo');
assert.doesNotMatch(app, /state\.history\b|state\.future\b/, 'legacy snapshot arrays are gone');
assert.match(app, /isDestructiveLabel\(label\)[^;]*notify\('info',label,\{action:\{label:'Undo'/, 'destructive edits offer an Undo toast');
assert.match(html, /data-bottom-tab="history">History</);
assert.match(html, /data-bottom-tab="objects">Layers</);
assert.match(app, /DEFAULT_PANEL_PLACEMENTS=\{'bottom:objects':\{zone:'left',index:1\}\}/, 'Layers default to the left dock');
for (const hook of ['data-layer-hide', 'data-layer-lock', 'layer-rename', 'application/x-aud-layer', 'layers-filter']) assert.ok(workbenches.includes(hook), `Layers panel supports ${hook}`);
assert.match(workbenches, /function nodeHeader\(n\)/); assert.match(workbenches, /data-crumb=/, 'inspector breadcrumb');
assert.match(app, /function installScrubbing\(/); assert.match(app, /try\{label\.setPointerCapture/, 'scrubbing tolerates missing pointer capture');
assert.match(app, /function positionSelectionToolbar\(/); assert.match(css, /\.selection-toolbar\.floating\{/);
assert.match(app, /function openStartScreen\(/); assert.match(app, /RECENTS_KEY=/);
assert.match(app, /setThemePreference\('contrast'\)/); assert.match(css, /:root\[data-theme=contrast\]\{/);
assert.match(app, /applyDensity\(/); assert.match(css, /:root\[data-density=compact\] \.app\{/);
assert.match(app, /function fuzzyScore\(/); assert.match(app, /prefix==='@'/); assert.match(app, /prefix==='\/'/);

// 2.27: inspector controls, tab groups, badge placement.
assert.match(workbenches, /function autoLayoutSection\(n,base\)/); assert.match(workbenches, /data-al-matrix=/); assert.match(workbenches, /data-al-step=/);
assert.match(workbenches, /bindAutoLayout\(box,n\)/, 'auto layout controls are bound in the Layout tab');
assert.match(app, /function enhanceInspectorFields\(/); assert.match(app, /function openTokenPicker\(/); assert.match(app, /enhanceInspectorFields\(target\)/);
assert.match(css, /\.field-combo>input\{width:100%!important/, 'unit/token controls never squeeze the value');
assert.match(app, /contiguous=new Set\(runs\)\.size===runs\.length/, 'tab group separators only when groups are contiguous');
const bottomOrder = [...html.matchAll(/data-bottom-tab="([a-z]+)"/g)].map(m => m[1]);
assert.equal(bottomOrder[0], 'problems', 'Problems stays the default bottom tab');
assert.match(app, /function placeSelectionBadges\(/);

console.log('ui-hardening.test.mjs passed');
