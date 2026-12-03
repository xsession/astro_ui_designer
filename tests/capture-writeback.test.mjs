import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { captureEdits, resolveClass, patchCssRule, ruleDeclarations, findTextLiteral, planWriteback, acceptWrittenEdits, writebackCandidates, baselineOf, applyBaseline } from '../standalone/js/capture-writeback.js';
import { snapshotToNodes } from '../standalone/js/rendered-import.js';
import { createProject } from '../standalone/js/model.js';

// --- source fixtures shaped like chili3d (CSS modules with nesting, CRLF, i18n) ---
const editorCss = ['.root {', '    display: flex;', '}', '', '.content {', '    display: flex;', '', '    & .sidebar {', '        display: flex;', '        background-color: var(--background-color);', '        width: 320px;', '    }', '}', ''].join('\r\n');
const homeCss = '.left {\n    display: flex;\n    flex: 0 0 320px;\n}\n\n.right {\n    flex: 1 1 auto;\n}\n';
const en = 'export default {\n    translation: {\n        "items.header": "Items",\n        "body.line": "Line",\n        "command.create.line": "Line",\n        "home.welcome": "Welcome to chili3d",\n    },\n};\n';
const zh = 'export default {\n    translation: {\n        "items.header": "项目",\n        "body.line": "Line",\n    },\n};\n';
const files = [
  { filename: 'packages/ui/src/editor.module.css', content: editorCss },
  { filename: 'packages/ui/src/home/home.module.css', content: homeCss },
  { filename: 'packages/i18n/src/en.ts', content: en },
  { filename: 'packages/i18n/src/zh-cn.ts', content: zh },
  { filename: 'src/styles/global.css', content: '.toolbar { gap: 4px; }\n' },
  { filename: 'src/Card.module.css', content: '.title {\n  font-size: 14px;\n}\n' },
  { filename: 'src/app.ts', content: 'el.textContent = "Ready";\n' },
];

// --- class → stylesheet rule ---
assert.deepEqual(resolveClass('_packages_ui_src_editor_module_css-sidebar', files), { file: 'packages/ui/src/editor.module.css', local: 'sidebar', via: 'css-module', region: 0 });
assert.deepEqual(resolveClass('_packages_ui_src_home_home_module_css-left', files), { file: 'packages/ui/src/home/home.module.css', local: 'left', via: 'css-module', region: 0 });
assert.deepEqual(resolveClass('Card_title__a1B2c', files), { file: 'src/Card.module.css', local: 'title', via: 'css-module', region: 0 });
assert.deepEqual(resolveClass('toolbar', files), { file: 'src/styles/global.css', local: 'toolbar', via: 'global', region: 0 });
assert.equal(resolveClass('unknown-class', files), null);

// --- CSS patching keeps formatting, nesting and line endings ---
let out = patchCssRule(editorCss, 'sidebar', [{ property: 'background-color', after: 'rgb(40, 20, 20)' }, { property: 'padding', after: '4px 8px' }]);
assert.ok(out.includes('        background-color: rgb(40, 20, 20);\r\n'), 'value replaced in place');
assert.ok(out.includes('        width: 320px;\r\n        padding: 4px 8px;\r\n    }\r\n}'), 'new declaration appended with the rule indent, CRLF and the nested closing brace intact');
assert.equal(out.split('\r\n').length, editorCss.split('\r\n').length + 1, 'exactly one line added');
out = patchCssRule(homeCss, 'left', [{ property: 'flex', after: '' }]);
assert.ok(!/flex: 0 0 320px/.test(out) && /\.right \{\n    flex: 1 1 auto;/.test(out), 'removal only touches the target rule');
assert.deepEqual(ruleDeclarations(editorCss, 'sidebar'), { display: 'flex', 'background-color': 'var(--background-color)', width: '320px' });
assert.equal(patchCssRule(homeCss, 'missing', [{ property: 'color', after: 'red' }]), null);

// --- text literals: i18n first, default language only ---
assert.deepEqual(findTextLiteral('Items', files).map(h => h.file), ['packages/i18n/src/en.ts'], 'the default-language file, not zh-cn');
assert.equal(findTextLiteral('Line', files).length, 2, 'ambiguous text is reported, not guessed');
assert.deepEqual(findTextLiteral('Ready', files).map(h => h.file), ['src/app.ts'], 'falls back to source literals');

// --- full plan from captured layers ---
const snapshot = { title: 'x', viewport: { width: 1280, height: 800 }, records: [
  { id: 1, parentId: null, tag: 'div', classes: ['_packages_ui_src_editor_module_css-sidebar'], style: { display: 'flex', 'background-color': 'rgb(24, 24, 24)' }, text: '' },
  { id: 2, parentId: 1, tag: 'span', classes: [], style: {}, text: 'Items' },
  { id: 3, parentId: 1, tag: 'label', classes: [], style: {}, text: 'Line' },
  { id: 4, parentId: 1, tag: 'div', classes: ['no-rule-here'], style: { color: 'red' }, text: '' },
  { id: 5, parentId: 1, tag: 'canvas', classes: [], style: { width: '100px', height: '100px' }, text: '', rect: { w: 100, h: 100 } },
] };
const project = createProject();
project.pages[0].root = snapshotToNodes(snapshot).root;
const [sidebar] = project.pages[0].root.children;
const [items, line, noRule, canvas] = sidebar.children;
assert.equal(captureEdits(project).length, 0, 'a fresh capture has nothing to write (canvas placeholders included)');
sidebar.style.base.backgroundColor = 'rgb(40, 20, 20)';
sidebar.style.base.padding = '4px 8px';
items.props.text = 'Model items';
line.props.text = 'Line tool';
noRule.style.base.color = 'blue';
const edits = captureEdits(project);
assert.deepEqual(edits.map(e => `${e.kind}:${e.nodeName}`).sort(), ['style:div.editor-sidebar', 'style:div.no-rule-here', 'text:label', 'text:span'].sort());
let plan = planWriteback(project, files);
assert.deepEqual(plan.patches.map(p => p.file).sort(), ['packages/i18n/src/en.ts', 'packages/ui/src/editor.module.css']);
const cssPatch = plan.patches.find(p => p.file.endsWith('.css'));
assert.deepEqual(cssPatch.edits[0].tokens, [{ property: 'background-color', was: 'var(--background-color)' }], 'replacing a design token is flagged');
assert.ok(plan.patches.find(p => p.file.endsWith('en.ts')).after.includes('"items.header": "Model items"'));
const ambiguous = plan.unresolved.find(u => u.kind === 'text');
assert.equal(ambiguous.choices.length, 2);
assert.deepEqual(ambiguous.choices.map(c => c.context), ['"body.line": "Line",', '"command.create.line": "Line",']);
assert.ok(plan.unresolved.some(u => u.kind === 'style' && /no-rule-here/.test(u.reason)));
// choosing the second occurrence patches exactly that line
plan = planWriteback(project, files, { choices: { [line.id]: 1 } });
const enAfter = plan.patches.find(p => p.file.endsWith('en.ts')).after;
assert.ok(enAfter.includes('"body.line": "Line",') && enAfter.includes('"command.create.line": "Line tool",') && enAfter.includes('"items.header": "Model items",'));
assert.equal(plan.patches.find(p => p.file.endsWith('en.ts')).edits.length, 2, 'both text edits land in one patch');
// automatic mode holds design-token replacements for review, writes the rest
const autoPlan = planWriteback(project, files, { choices: { [line.id]: 1 }, auto: true });
assert.deepEqual(autoPlan.patches.map(p => p.file), ['packages/i18n/src/en.ts'], 'the token-replacing CSS edit is not written automatically');
assert.ok(autoPlan.unresolved.some(u => u.held && u.nodeId === sidebar.id && /design token var\(--background-color\)/.test(u.reason)));
// after writing, the design becomes the new baseline
acceptWrittenEdits(project, plan.patches.flatMap(p => p.edits.map(e => e.nodeId)));
assert.deepEqual(captureEdits(project).map(e => e.nodeName), ['div.no-rule-here'], 'only the unwritten edit remains');
// undo restores an older snapshot; re-applying the written baseline makes the undone value an edit again
const written = baselineOf(project, [items.id]);
const older = structuredClone(project);
const olderItems = older.pages[0].root.children[0].children[0];
olderItems.props.text = 'Items'; olderItems.meta.captured.text = 'Items';
assert.ok(!captureEdits(older).some(e => e.nodeId === items.id), 'restored snapshot alone loses track of the write');
applyBaseline(older, written);
assert.deepEqual(captureEdits(older).filter(e => e.nodeId === items.id).map(e => [e.before, e.after]), [['Model items', 'Items']], 'undo writes the old text back');

// --- which files are read ---
assert.deepEqual(writebackCandidates(['src/a.module.css', 'node_modules/x/y.css', 'dist/a.css', 'locales/en.json', 'src/main.ts', 'logo.png']), ['src/a.module.css', 'locales/en.json', 'src/main.ts']);

// --- app wiring and safety ---
const app = readFileSync(new URL('../standalone/js/app.js', import.meta.url), 'utf8');
assert.ok(app.includes("{id:'workspace.captureWriteback'") && app.includes("'workspace.captureWriteback','workspace.captureAutoWriteback','workspace.trainFramework'"), 'Sync menu command');
assert.ok(/const now=String\(\(await readWorkspaceFile\(p\.file\)\)\.content\|\|''\);if\(now!==p\.before\)\{conflicts\.push/.test(app), 'files changed since review are skipped, never overwritten');
assert.ok(app.includes("edit${pending===1?'':'s'} ${auto?'held for review':'to write'}"), 'sync status counts unwritten edits');
assert.ok(app.includes("{id:'workspace.captureAutoWriteback'") && app.includes("'workspace.captureWriteback','workspace.captureAutoWriteback'"), 'automatic write-back command in the Sync menu');
assert.ok(/renderAll\(\);scheduleCaptureAutoWrite\(\);/.test(app), 'every design edit schedules the automatic write');
assert.ok(/planWriteback\(state\.project,files,\{choices:ws\.renderedImport\.writebackChoices\|\|\{\},auto:true\}\)/.test(app), 'automatic writes hold token replacements and reuse chosen occurrences');
assert.ok(/if\(now!==p\.before\)\{if\(entry\)entry\.content=now;retry=true;continue\}/.test(app), 'automatic writes never overwrite a file changed on disk');
assert.ok(app.includes('applyBaseline(state.project,state.captureWritten)'), 'undo/redo keeps the written baseline');
console.log('capture-writeback.test.mjs passed');
