import assert from 'node:assert/strict';
import { createProject, createSampleProject, createNode, makeId } from '../standalone/js/model.js';
import { generateNextProject, codeComponentMappings, parsePropMap, formatPropMap, codeComponentProblem, usedElementTypes } from '../standalone/js/next-exporter.js';
import { styleToTailwind, nodeTailwind, arbitrary } from '../standalone/js/tailwind.js';
import { designLint, applyLintFixes, lintStyle } from '../standalone/js/design-lint.js';

// --- Tailwind mapping ---
assert.equal(arbitrary('1px solid red'), '[1px_solid_red]');
assert.deepEqual(styleToTailwind({ padding: '24px' }).classes, ['p-6']);
assert.deepEqual(styleToTailwind({ padding: '14px 24px' }).classes, ['py-3.5', 'px-6']);
assert.deepEqual(styleToTailwind({ display: 'flex', flexDirection: 'column', alignItems: 'center' }).classes, ['flex', 'flex-col', 'items-center']);
assert.deepEqual(styleToTailwind({ fontSize: '52px' }, 'tablet').classes, ['max-[960px]:text-[52px]']);
assert.deepEqual(styleToTailwind({ color: 'var(--color-text)' }).classes, ['text-[color:var(--color-text)]']);
assert.deepEqual(styleToTailwind({ gridTemplateColumns: 'repeat(3, 1fr)' }).classes, ['grid-cols-3']);
assert.deepEqual(styleToTailwind({ display: 'none' }, 'mobile').classes, ['max-[640px]:hidden']);
const border = styleToTailwind({ borderBottom: '1px solid var(--color-border)' });
assert.deepEqual(border.classes, []);
assert.equal(border.unmapped.borderBottom, '1px solid var(--color-border)', 'shorthands without a faithful utility stay inline');
const tw = nodeTailwind({ base: { width: '100%', transform: 'rotate(4deg)' }, mobile: { width: 'auto' } });
assert.equal(tw.className, 'w-full max-[640px]:w-auto');
assert.deepEqual(tw.inline, { transform: 'rotate(4deg)' });

// --- Design-system lint ---
const tokens = [{ name: 'color-primary', value: '#2f6fa7' }, { name: 'space-4', value: '16px' }, { name: 'space-6', value: '24px' }];
const findings = lintStyle({ color: '#2F6FA7', padding: '16px', gap: '18px', background: '#123456' }, tokens);
assert.deepEqual(findings.map(f => f.code).sort(), ['DS001', 'DS001', 'DS002', 'DS003']);
assert.equal(findings.find(f => f.key === 'gap').fixed, 'var(--space-4)');
assert.equal(lintStyle({ borderRadius: '999px' }, [{ name: 'radius-md', value: '10px' }]).length, 0, 'pill radius is not flagged');
const sample = createSampleProject();
const issues = designLint(sample);
assert.ok(issues.some(i => i.code === 'DS001'), 'sample project has hard-coded token values');
applyLintFixes(sample, issues.filter(i => i.code === 'DS001').map(i => i.fix));
assert.equal(designLint(sample).filter(i => i.code === 'DS001').length, 0, 'fixes remove every DS001');

// --- Next.js export ---
const p = createSampleProject();
const files = generateNextProject(p);
for (const f of ['package.json', 'postcss.config.mjs', 'next.config.mjs', 'tsconfig.json', 'app/layout.tsx', 'app/globals.css', 'app/page.tsx', 'lib/ui-runtime.ts', 'components/UiRuntime.tsx']) assert.ok(files[f], `missing ${f}`);
for (const page of p.pages.filter(pg => pg.route !== '/')) assert.ok(files[`app/${page.route.replace(/^\/|\/$/g, '')}/page.tsx`], `route ${page.route}`);
const pkg = JSON.parse(files['package.json']);
assert.ok(pkg.dependencies.next && pkg.devDependencies.tailwindcss && pkg.devDependencies['@tailwindcss/postcss']);
assert.match(files['app/globals.css'], /^@import "tailwindcss";/);
assert.match(files['app/globals.css'], /@layer base \{[\s\S]*--color-primary/);
assert.ok(!files['app/globals.css'].includes('/* Page:'), 'tailwind mode drops per-node CSS rules');
const home = files['app/page.tsx'];
assert.ok(home.includes('className="ui-page-') && /min-h-screen/.test(home), 'nodes carry Tailwind utilities');
const contact = files['app/contact/page.tsx'];
assert.ok(/rows=\{\d+\}/.test(contact) && !/rows="/.test(contact), 'numeric attributes are numbers');
assert.ok(!/class=/.test(home) && !/\bfor=/.test(home), 'JSX attribute names');
assert.ok(home.includes('"Astro UI Designer"') || home.includes('{"'), 'text is emitted as JSX string expressions');
assert.ok(files['components/UiRuntime.tsx'].startsWith("'use client'"));
assert.ok(files['app/layout.tsx'].includes('<UiRuntime />'));
const css = generateNextProject(p, { styling: 'css' });
assert.ok(!css['postcss.config.mjs'] && !JSON.parse(css['package.json']).devDependencies.tailwindcss);
assert.ok(css['app/globals.css'].includes('/* Page:'), 'css mode keeps per-node rules');
assert.ok(!/min-h-screen/.test(css['app/page.tsx']), 'css mode emits no utilities');

// navigate actions resolve page ids to routes
const nav = createProject();
nav.pages.push({ id: 'pg-about', name: 'About', route: '/about', filename: 'about.astro', seo: { title: 'About', description: '' }, root: createNode('page') });
const btn = createNode('button', { props: { text: 'About us' } });
btn.actions = [{ id: makeId('act'), event: 'click', type: 'navigate', target: 'pg-about', value: '' }];
nav.pages[0].root.children.push(btn);
const navFiles = generateNextProject(nav);
assert.ok(navFiles['app/page.tsx'].includes('&quot;') === false);
assert.match(navFiles['app/page.tsx'], /data-ui-actions=\{"\[\{\\"event\\":\\"click\\",\\"type\\":\\"navigate\\",\\"value\\":\\"\/about\\"\}\]"\}/);
assert.ok(navFiles['app/about/page.tsx']);

// components: props, defaults and slots
const cp = createProject();
const compRoot = createNode('card', { name: 'Root' });
compRoot.children.push(createNode('heading', { props: { text: 'Fallback', level: '3' }, bindings: { text: 'props.title' } }));
compRoot.children.push(createNode('slot', { props: { name: '' } }));
cp.components.push({ id: 'c1', name: 'feature card', props: [{ name: 'title', type: 'string', default: 'Default title' }, { name: 'count', type: 'number', default: 0 }], root: compRoot });
const inst = createNode('componentInstance', { props: { definitionId: 'c1', propValues: { title: 'Hello', count: '3' } } });
inst.children.push(createNode('text', { props: { text: 'Slotted' } }));
cp.pages[0].root.children.push(inst);
const cf = generateNextProject(cp);
const comp = cf['components/FeatureCard.tsx'];
assert.ok(comp, 'component file uses a PascalCase name');
assert.match(comp, /\{props\.title \?\? "Default title"\}/);
assert.match(comp, /\{children\}/);
assert.match(comp, /title\?: string; count\?: number;/);
assert.match(cf['app/page.tsx'], /import FeatureCard from '\.\.\/components\/FeatureCard';/);
assert.match(cf['app/page.tsx'], /<FeatureCard data-ui-id="[^"]+" title=\{"Hello"\} count=\{3\}>/);
assert.match(cf['app/page.tsx'], /\{"Slotted"\}/);

// --- Code component mapping ---
assert.deepEqual(parsePropMap('text=children\nhref = href\nbad=\n=x\nvariant=variant-name'), { text: 'children', href: 'href', variant: 'variant-name' });
assert.equal(formatPropMap({ text: 'children', disabled: 'disabled' }), 'text=children\ndisabled=disabled');
assert.equal(codeComponentProblem({ type: 'button', importPath: '@/ui', exportName: 'Button' }), '');
assert.match(codeComponentProblem({ type: 'button', importPath: '', exportName: 'Button' }), /Import path/);
assert.match(codeComponentProblem({ type: 'button', importPath: 'x', exportName: 'button' }), /PascalCase/);
assert.match(codeComponentProblem({ importPath: 'x', exportName: 'Button' }), /Choose/);
const mp = createProject();
mp.pages.push({ id: 'pg-deep', name: 'Deep', route: '/docs/intro', filename: 'docs/intro.astro', seo: {}, root: createNode('page') });
mp.pages[0].root.children.push(createNode('button', { props: { text: 'Buy', disabled: true } }), createNode('badge', { props: { text: 'New' } }));
mp.pages[1].root.children.push(createNode('badge', { props: { text: 'Deep' } }));
mp.codeComponents = [
  { type: 'button', importPath: '@/components/ui/button', exportName: 'Button', props: { text: 'children', disabled: 'disabled' } },
  { type: 'badge', importPath: './components/Pill', exportName: 'Pill', defaultExport: true, props: { text: 'label' }, passClassName: false },
  { type: 'text', importPath: '', exportName: 'Broken' },
];
assert.equal(codeComponentMappings(mp).length, 2, 'incomplete mappings are ignored');
assert.deepEqual(usedElementTypes(mp).map(([t]) => t).sort(), ['badge', 'button']);
const mf = generateNextProject(mp);
const mhome = mf['app/page.tsx'];
assert.match(mhome, /import \{ Button \} from "@\/components\/ui\/button";/);
assert.match(mhome, /import Pill from "\.\.\/components\/Pill";/);
assert.match(mhome, /<Button data-ui-id="[^"]+" className="ui-button-[^"]*" style=\{\{[^}]*\}\} disabled>\n\s+\{"Buy"\}\n\s+<\/Button>/);
assert.match(mhome, /<Pill data-ui-id="[^"]+" label="New" \/>/);
assert.ok(!/<button/.test(mhome), 'mapped type no longer renders as plain HTML');
assert.match(mf['app/docs/intro/page.tsx'], /import Pill from "\.\.\/\.\.\/\.\.\/components\/Pill";/, 'relative imports resolve from nested routes');
assert.ok(!mf['app/docs/intro/page.tsx'].includes('Button'), 'imports are per page');
assert.match(mf['README.md'], /Mapped code components: `Button`/);

console.log('next-export.test.mjs passed');
