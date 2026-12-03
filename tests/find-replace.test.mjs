import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createProject, createSampleProject, createNode } from '../standalone/js/model.js';
import { buildMatcher, findInProject, replaceInProject } from '../standalone/js/find-replace.js';

// --- matcher ---
assert.equal(buildMatcher({ query: '' }).re, null);
assert.match(buildMatcher({ query: '(', regex: true }).error, /Invalid regular expression/);
assert.match(buildMatcher({ query: 'a*', regex: true }).error, /empty text/);
assert.ok(buildMatcher({ query: 'a.b' }).re.test('xa.by'), 'literal mode escapes regex characters');
assert.ok(!buildMatcher({ query: 'a.b' }).re.test('axb'));

// --- find across pages and components ---
const p = createProject();
p.pages[0].root.children.push(
  createNode('heading', { name: 'Title', props: { text: 'Hello world', level: '1' }, style: { base: { padding: '16px' }, mobile: { padding: '16px 8px' } } }),
  createNode('button', { name: 'Hello button', props: { text: 'Say hello', href: '/hello' } }),
);
const compRoot = createNode('card', { name: 'Root' });
compRoot.children.push(createNode('text', { props: { text: 'hello from a component' } }));
p.components.push({ id: 'c1', name: 'Greeting', props: [], root: compRoot });

let r = findInProject(p, { query: 'hello' });
assert.equal(r.error, '');
assert.equal(r.matches.length, 3, 'text scope: heading, button text and component text');
assert.ok(r.matches.some(m => m.ownerKind === 'component' && m.ownerName === 'Greeting'));
assert.equal(r.matches[0].preview.match, 'Hello', 'case-insensitive by default; preview keeps original case');
assert.equal(findInProject(p, { query: 'hello', matchCase: true }).matches.length, 2);
assert.equal(findInProject(p, { query: 'hell', wholeWord: true }).matches.length, 0);
assert.equal(findInProject(p, { query: 'hello', scopes: ['props'] }).matches.length, 1, 'props scope finds href');
assert.equal(findInProject(p, { query: 'hello', scopes: ['names'] }).matches.length, 1, 'names scope finds the layer name');
assert.equal(findInProject(p, { query: 'hello', ownerId: p.pages[0].id }).matches.length, 2, 'document filter');
const headingId = p.pages[0].root.children[0].id;
const styles = findInProject(p, { query: '16px', scopes: ['styles'] }).matches.filter(m => m.nodeId === headingId);
assert.deepEqual(styles.map(m => m.breakpoint).sort(), ['base', 'mobile']);

// --- replace ---
let n = replaceInProject(p, { query: 'hello', replacement: 'Hi' });
assert.equal(n, 3);
assert.equal(p.pages[0].root.children[0].props.text, 'Hi world');
assert.equal(p.pages[0].root.children[1].props.href, '/hello', 'other scopes are untouched');
assert.equal(compRoot.children[0].props.text, 'Hi from a component');

// literal replacement keeps $ as typed; regex replacement supports groups
const q = createProject();
q.pages[0].root.children.push(createNode('text', { props: { text: 'price 10' } }));
replaceInProject(q, { query: '10', replacement: '$20' });
assert.equal(q.pages[0].root.children[0].props.text, 'price $20');
replaceInProject(q, { query: 'price \\$(\\d+)', regex: true, replacement: '$1 EUR' });
assert.equal(q.pages[0].root.children[0].props.text, '20 EUR');

// selected-ids replace touches only the chosen fields (styles, per breakpoint)
const ids = findInProject(p, { query: '16px', scopes: ['styles'] }).matches.filter(m => m.nodeId === headingId && m.breakpoint === 'mobile').map(m => m.id);
n = replaceInProject(p, { query: '16px', scopes: ['styles'], replacement: 'var(--space-4)' }, ids);
assert.equal(n, 1);
assert.equal(p.pages[0].root.children[0].style.base.padding, '16px');
assert.equal(p.pages[0].root.children[0].style.mobile.padding, 'var(--space-4) 8px');

// result limit is reported, not silently dropped
const big = createSampleProject();
const limited = findInProject(big, { query: 'e', scopes: ['text', 'props', 'styles', 'names'], limit: 3 });
assert.equal(limited.matches.length, 3);
assert.ok(limited.truncated && limited.total > 3);

// --- app wiring: commands, menus and the all-breakpoints canvas ---
const app = readFileSync(new URL('../standalone/js/app.js', import.meta.url), 'utf8');
for (const id of ['edit.find', 'edit.replace', 'view.allBreakpoints']) assert.ok(app.includes(`{id:'${id}'`), `command ${id}`);
assert.ok(app.includes("'#Find','edit.find','edit.replace'"), 'Edit menu lists Find');
assert.ok(app.includes("'view.allBreakpoints','view.toggleGrid'"), 'View menu lists all breakpoints');
assert.ok(/renderCanvasGuides\(\);renderBreakpointCompanions\(\);/.test(app), 'companions render with the canvas');
assert.ok(app.includes('delete x.dataset.nodeId'), 'companion previews drop node ids so lookups hit the editable artboard');

console.log('find-replace.test.mjs passed');
