import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { inspectSourceAst, buildSyntaxPatchPlan } from '../roundtrip-node.mjs';
import { patchCssRule } from '../standalone/js/capture-writeback.js';
import { findGuiEntries } from '../standalone/js/entry-finder.js';

// Plain HTML/CSS projects (the vanilla-js adapter) get a validated parse, so reviewed patches can be planned.
const dir = new URL('../examples/tutorial/legacy-site/', import.meta.url);
const html = readFileSync(new URL('index.html', dir), 'utf8'), css = readFileSync(new URL('styles.css', dir), 'utf8');
const page = await inspectSourceAst({ backend: 'vanilla-js', source: html, relativePath: 'index.html' });
assert.equal(page.parser, 'html');
assert.equal(page.astValidated, true, 'HTML pages are parsed, not regex-scanned');
assert.ok(page.nodes.some(n => n.selectorPath === '.hero-title' && n.text === 'We design calm software'));
const sheet = await inspectSourceAst({ backend: 'vanilla-js', source: css, relativePath: 'styles.css' });
assert.equal(sheet.parser, 'css');
assert.equal(sheet.astValidated, true);
assert.ok(sheet.styleRules.some(r => r.selector === '.button'));
assert.equal((await inspectSourceAst({ backend: 'vanilla-js', source: '.a { color: red;', relativePath: 'broken.css' })).astValidated, false, 'unbalanced stylesheets are not trusted');
assert.equal((await inspectSourceAst({ backend: 'astro', source: css, relativePath: 'src/styles/global.css' })).parser, 'css', 'stylesheets of any web backend use the CSS inspector');

// Text edit on the page
let r = await buildSyntaxPatchPlan({ backend: 'vanilla-js', source: html, relativePath: 'index.html', sourceIdentity: { selectorPath: '.hero-title' }, changes: [{ property: 'text', value: 'We design calm, honest software' }] });
assert.equal(r.ok, true, r.message);
assert.ok(r.plan.nextSource.includes('<h1 class="hero-title">We design calm, honest software</h1>'));
assert.equal(r.plan.nextSource.split('\n').length, html.split('\n').length);

// Style edits on the stylesheet that holds the rule (the page has none)
r = await buildSyntaxPatchPlan({ backend: 'vanilla-js', source: css, relativePath: 'styles.css', sourceIdentity: { selectorPath: '.button' }, changes: [{ domain: 'style', property: 'padding', value: '14px 28px' }] });
assert.equal(r.ok, true, r.message);
assert.ok(r.plan.nextSource.includes('.button {\n  display: inline-block;\n  padding: 14px 28px;'));

// New declarations: real newlines, the rule's indent and line endings, no doubled semicolon
const plan = async (source, selector, change) => (await buildSyntaxPatchPlan({ backend: 'vanilla-js', source, relativePath: 's.css', sourceIdentity: { selectorPath: selector }, changes: [{ domain: 'style', ...change }] })).plan?.nextSource;
assert.equal(await plan('.b {\n  display: block;\n}\n', '.b', { property: 'borderRadius', value: '6px' }), '.b {\n  display: block;\n  border-radius: 6px;\n}\n');
assert.equal(await plan('.b {\r\n    display: block;\r\n}\r\n', '.b', { property: 'gap', value: '4px' }), '.b {\r\n    display: block;\r\n    gap: 4px;\r\n}\r\n');
assert.equal(await plan('.b { color: red }\n', '.b', { property: 'padding', value: '4px' }), '.b { color: red; padding: 4px; }\n', 'single-line rules stay on one line');
// A plain-colour background shorthand takes a background-color edit
assert.equal(await plan('.b {\n  background: #2f6f4e;\n}\n', '.b', { property: 'backgroundColor', value: '#b45309' }), '.b {\n  background: #b45309;\n}\n');
assert.ok((await plan('.b {\n  background: url(x.png) #fff;\n}\n', '.b', { property: 'backgroundColor', value: '#b45309' })).includes('background-color: #b45309;'), 'image backgrounds keep their shorthand');
// …and the same in automatic write-back
assert.equal(patchCssRule('.add {\n  border: none;\n  background: #2f6f4e;\n}\n', 'add', [{ property: 'background-color', after: '#b45309' }]), '.add {\n  border: none;\n  background: #b45309;\n}\n');

// An HTML shell with an empty mount point and one script that builds the DOM is a runtime-rendered UI
const load = name => ['index.html', 'package.json', 'serve.mjs', 'src/main.js', 'src/strings.js', 'src/styles.css'].map(f => ({ filename: f, content: readFileSync(new URL(`../examples/tutorial/${name}/${f}`, import.meta.url), 'utf8') }));
const shop = findGuiEntries(load('shop-app'));
const top = (shop.candidates || shop)[0];
assert.equal(top.runtimeRendered, true);
assert.ok(top.reasons.some(x => /1 file builds DOM/.test(x)));

console.log('vanilla-html-roundtrip.test.mjs passed');
