import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as nodeModule from 'node:module';
import { createProject, createSampleProject, createNode, makeId } from '../standalone/js/model.js';
import { applyAnimationPreset } from '../standalone/js/animation.js';
import { exportRuntimeParts, renderPageHtml } from '../standalone/js/astro-exporter.js';
import { generatePrototypeBundle, prototypeRuntime, stripRuntimeTypes, assetDataUrl } from '../standalone/js/prototype-bundle.js';

const squash = s => s.replace(/\s+/g, '');

// --- the runtime type stripper matches Node's own TypeScript stripper ---
const animated = createSampleProject();
const hero = animated.pages[0].root.children.find(n => n.children?.length) || animated.pages[0].root.children[0];
applyAnimationPreset(hero, 'fadeUp');
hero.actions = [{ id: makeId('a'), event: 'click', type: 'playAnimation', target: hero.id, value: '' }];
for (const project of [createSampleProject(), animated]) {
  const { runtime, animations } = exportRuntimeParts(project);
  assert.ok(runtime.length > 1000, 'runtime generated');
  if (typeof nodeModule.stripTypeScriptTypes === 'function') {
    process.removeAllListeners('warning');
    assert.equal(squash(stripRuntimeTypes(runtime)), squash(nodeModule.stripTypeScriptTypes(runtime)), 'stripped runtime equals Node output');
    assert.equal(squash(stripRuntimeTypes(animations)), squash(nodeModule.stripTypeScriptTypes(animations)), 'animation definitions');
  }
  const js = prototypeRuntime(project);
  assert.doesNotThrow(() => new Function(js), 'patched runtime is valid JavaScript');
  assert.ok(!/location\.(href|search|pathname)|sessionStorage|history\.back/.test(js), 'navigation and storage go through __aud');
  assert.ok(js.includes('__aud.go(') && js.includes('__aud.store'), 'host hooks are used');
  assert.ok(!/^import /m.test(js) && !/\bexport\b/.test(js), 'no module syntax');
}
assert.ok(prototypeRuntime(animated).includes('const uiAnimationDefinitions'), 'animation definitions are inlined');
assert.equal(prototypeRuntime(createProject()), '', 'no runtime when nothing is interactive');

// stripper edge cases: ternaries with null and string literals survive
assert.equal(stripRuntimeTypes("const a=x?y:null;const b=c?d:'e';"), "const a=x?y:null;const b=c?d:'e';");
assert.equal(stripRuntimeTypes('function f(a:string,b?:number):void{}'), 'function f(a,b){}');
assert.equal(stripRuntimeTypes("let x:{el:HTMLElement,a:UIAction}[]=[];"), 'let x=[];');

// --- HTML page rendering for the bundle ---
const p = createProject();
p.name = 'Share <test>';
p.variables = [{ name: 'user', initial: 'Ada', type: 'string' }];
p.assets = [{ id: 'img1', filename: 'logo.png', base64: 'iVBORw0KGgo=' }];
p.pages.push({ id: 'pg-2', name: 'Pricing', route: '/pricing', filename: 'pricing.astro', seo: { title: 'Pricing' }, root: createNode('page') });
const compRoot = createNode('card', { name: 'Root' });
compRoot.children.push(createNode('heading', { props: { text: 'Fallback', level: '3' }, bindings: { text: 'props.title' } }));
compRoot.children.push(createNode('slot', { props: { name: '' } }));
p.components.push({ id: 'c1', name: 'Feature card', props: [{ name: 'title', type: 'string', default: 'Default' }], root: compRoot });
const inst = createNode('componentInstance', { props: { definitionId: 'c1', propValues: { title: 'From instance' } } });
inst.children.push(createNode('text', { props: { text: 'Slotted text' } }));
const greet = createNode('text', { props: { text: 'static' }, bindings: { text: 'state.user' } });
const logo = createNode('image', { props: { src: 'asset:img1', alt: 'Logo' } });
const svg = createNode('rawSvg', { props: { markup: '<svg><circle r="4"/><script>alert(1)</script></svg>' } });
const nav = createNode('button', { props: { text: 'See pricing' } });
nav.actions = [{ id: makeId('a'), event: 'click', type: 'navigate', target: 'pg-2', value: '' }];
p.pages[0].root.children.push(inst, greet, logo, svg, nav);

const html = renderPageHtml(p.pages[0], p);
assert.ok(!/<FeatureCard|\{props\.|set:html|<slot/.test(html), 'plain HTML: no Astro components, expressions or slots');
assert.match(html, />From instance</, 'component props are resolved');
assert.match(html, />Slotted text</, 'slot children are inlined');
assert.match(html, />Ada</, 'state bindings use the initial value');
assert.match(html, /<circle r="4"\/>/);
assert.ok(!html.includes('<script'), 'scripts in raw SVG are removed');

// --- the bundle ---
const bundle = generatePrototypeBundle(p, { startPageId: 'pg-2', generatedAt: '2026-12-03' });
assert.match(bundle, /^<!doctype html>/);
assert.match(bundle, /<title>Share &lt;test&gt; · Prototype<\/title>/, 'project name is escaped');
assert.match(bundle, /2 pages · 2026-12-03/);
const json = bundle.match(/<script type="application\/json" id="pv-data">([\s\S]*?)<\/script>/)[1];
assert.ok(!json.includes('<'), 'payload cannot close its script tag');
const data = JSON.parse(json);
assert.equal(data.start, '/pricing', 'starts on the requested page');
assert.deepEqual(data.pages.map(x => x.route), ['/', '/pricing']);
assert.deepEqual(data.breakpoints.map(b => b.width), [1280, 820, 390]);
assert.ok(data.pages[0].html.includes(`src="${assetDataUrl(p.assets[0])}"`), 'assets are inlined as data URLs');
assert.ok(assetDataUrl(p.assets[0]).startsWith('data:image/png;base64,'));
assert.match(data.pages[0].html, /data-ui-actions="[^"]*&quot;value&quot;:&quot;\/pricing&quot;/, 'navigate actions point at routes');
assert.ok(data.runtime.includes('__aud.go('), 'runtime included when the project is interactive');
assert.ok(data.css.includes('--color-primary') && data.css.includes('@media (max-width: 820px)'), 'tokens and breakpoint CSS');
assert.ok(!/https?:\/\/(?!tr\.designtokens)/.test(bundle.replace(/data:[^"']+/g, '')), 'no network references');

// --- app wiring ---
const app = readFileSync(new URL('../standalone/js/app.js', import.meta.url), 'utf8');
assert.ok(app.includes("{id:'project.exportPrototype'"), 'command registered');
assert.ok(app.includes("export:['#Code','project.exportAstro'"), 'Export button menu');
assert.ok(/'project\.exportNextCss',(?:'project\.exportTrained',)?'project\.exportPrototype'/.test(app), 'File menu entry');
const server = readFileSync(new URL('../integrations/local-llm/mcp/server.mjs', import.meta.url), 'utf8');
assert.ok(server.includes("t === 'prototype'"), 'MCP export target');

console.log('prototype-bundle.test.mjs passed');
