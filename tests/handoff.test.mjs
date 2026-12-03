import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createProject, createSampleProject, createNode, makeId } from '../standalone/js/model.js';
import { markReady, clearMark, markFor, coveringMark, markStatus, handoffSummary, changedNodeIds, diffSnapshots, snapshotNode, nodeSpec, resolveTokens } from '../standalone/js/handoff.js';
import { renderNodeHtml } from '../standalone/js/astro-exporter.js';

// --- marks and change detection ---
const p = createProject();
const section = createNode('section', { name: 'Hero' });
const title = createNode('heading', { name: 'Title', props: { text: 'Hello', level: '1' }, style: { base: { padding: '16px' } } });
const cta = createNode('button', { name: 'CTA', props: { text: 'Buy' } });
section.children.push(title, cta);
p.pages[0].root.children.push(section);

const mark = markReady(p, section.id, { note: 'Use Card', at: '2026-12-03T10:00:00Z' });
assert.equal(mark.ownerId, p.pages[0].id);
assert.equal(markFor(p, section.id).note, 'Use Card');
assert.equal(markStatus(p, mark).status, 'ready', 'fresh mark is ready');
assert.equal(coveringMark(p, p.pages[0].root, title.id)?.nodeId, section.id, 'children are covered by the parent mark');
assert.equal(coveringMark(p, p.pages[0].root, p.pages[0].root.id), null);

title.props.text = 'Hello world';
title.style.mobile = { ...(title.style.mobile || {}), padding: '8px' };
cta.actions = [{ id: makeId('a'), event: 'click', type: 'navigate', target: '', value: '/buy' }];
const added = createNode('text', { name: 'Fine print', props: { text: 'Terms apply' } });
section.children.push(added);
let st = markStatus(p, mark);
assert.equal(st.status, 'changed');
const byNode = Object.fromEntries(st.changes.map(c => [c.nodeId, c]));
assert.deepEqual(byNode[title.id].fields.map(f => f.path), ['props.text', 'style.mobile.padding']);
assert.equal(byNode[title.id].fields[0].before, 'Hello');
assert.equal(byNode[title.id].fields[0].after, 'Hello world');
assert.equal(byNode[cta.id].fields[0].path, 'actions');
assert.equal(byNode[added.id].kind, 'added');
assert.deepEqual([...changedNodeIds(p)].sort(), [title.id, cta.id, added.id].sort());

// reorder and removal
section.children.reverse();
section.children = section.children.filter(c => c.id !== cta.id);
st = markStatus(p, mark);
assert.ok(st.changes.some(c => c.nodeId === cta.id && c.kind === 'removed'));
assert.ok(st.changes.some(c => c.fields.some(f => f.path === 'order')), 'reordering is reported');

// action ids alone are not a change
const a = snapshotNode(cta), b = snapshotNode({ ...cta, actions: cta.actions.map(x => ({ ...x, id: 'other' })) });
assert.deepEqual(diffSnapshots(a, b), []);

// re-marking accepts the changes; clearing removes the mark
markReady(p, section.id, { at: '2026-12-04T10:00:00Z' });
assert.equal(markStatus(p, mark).status, 'ready');
assert.equal(markFor(p, section.id).note, 'Use Card', 're-marking keeps the note');
p.pages[0].root.children = [];
assert.equal(markStatus(p, markFor(p, section.id)).status, 'removed');
assert.equal(handoffSummary(p)[0].status, 'removed');
assert.ok(clearMark(p, section.id));
assert.equal(handoffSummary(p).length, 0);
assert.throws(() => markReady(p, 'missing'), /not found/);

// --- inspect specs ---
const s = createSampleProject();
s.theme.themes[s.theme.active].tokens['color-primary'] = '#2f6fa7';
const node = createNode('button', { props: { text: 'Go' }, style: { base: { background: 'var(--color-primary)', color: '#ffffff', padding: '12px 20px' }, mobile: { padding: '8px' } } });
s.pages[0].root.children.push(node);
const spec = nodeSpec(s, node, { breakpoint: 'mobile' });
assert.equal(spec.effective.padding, '8px', 'breakpoint override wins');
assert.ok(spec.overrides.includes('padding'), 'overrides at this breakpoint are listed');
assert.ok(spec.usedTokens.some(t => t.token === 'color-primary' && t.value === '#2f6fa7'));
assert.ok(spec.colors.some(c => c.key === 'background' && c.value === '#2f6fa7' && c.token === 'color-primary'), 'token colours resolve with their name');
assert.match(spec.css, /background: var\(--color-primary\);/);
assert.match(spec.css, /\/\* Mobile \*\/\n@media \(max-width: 390px\) \{\n  \.ui-[^ ]+ \{[^}]*\n    padding: 8px;/);
assert.match(spec.tailwind, /max-\[640px\]:p-2/);
assert.equal(spec.text, 'Go');
assert.equal(resolveTokens('1px solid var(--x, red)', {}), '1px solid red');
assert.match(renderNodeHtml(node, s), /^<button [^>]*>Go<\/button>$/);

// --- app wiring ---
const app = readFileSync(new URL('../standalone/js/app.js', import.meta.url), 'utf8');
const html = readFileSync(new URL('../standalone/index.html', import.meta.url), 'utf8');
assert.ok(app.includes("{id:'view.handoff'") && app.includes("'view.lab','view.handoff'"), 'command and View menu entry');
assert.ok(html.includes('id="handoff-mode-btn"'), 'Dev mode button');
assert.ok(/state\.mode==='handoff'&&!\/\^Handoff\/\.test\(label\)/.test(app), 'Dev mode blocks edits except handoff marks');
assert.ok(app.includes("if(zone==='right'){const on=state.mode==='handoff'"), 'right dock shows the inspector in Dev mode');

console.log('handoff.test.mjs passed');
