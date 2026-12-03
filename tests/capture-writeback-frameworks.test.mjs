import assert from 'node:assert/strict';
import { planWriteback, acceptWrittenEdits, captureEdits, resolveClass, patchCssRule, patchUtilityClasses, findTextLiteral, writebackCandidates } from '../standalone/js/capture-writeback.js';
import { snapshotToNodes } from '../standalone/js/rendered-import.js';
import { createProject } from '../standalone/js/model.js';

// A captured project from snapshot records; returns the project and its layers by record id.
function capture(records) {
  const project = createProject();
  project.pages[0].root = snapshotToNodes({ title: 'x', viewport: { width: 1280, height: 800 }, records }).root;
  const byRecord = {};
  const walk = (n, list) => { for (const c of n.children || []) { list.push(c); walk(c, list); } return list; };
  const layers = walk(project.pages[0].root, []);
  records.forEach((r, i) => { byRecord[r.id] = layers.filter(l => l.meta?.captured)[i]; });
  return { project, n: byRecord };
}
const rec = (id, classes, extra = {}) => ({ id, parentId: null, tag: 'div', classes, style: {}, text: '', ...extra });
const after = (plan, file) => plan.patches.find(p => p.file === file)?.after;
const tablet = p => p.settings.breakpoints.find(b => b.id !== 'base' && b.width > 600);

// --- the rule that sets a property wins; states, children and @media rules are never the target ---
{
  const css = '.btn { padding: 4px; }\n.btn:hover { color: red; }\n.btn .icon { color: blue; }\n@media (max-width: 600px) { .btn-primary { color: green; } }\n.btn-primary {\n  background-color: blue;\n}\n';
  const files = [{ filename: 'src/styles.css', content: css }];
  const { project, n } = capture([rec(1, ['btn', 'btn-primary'])]);
  Object.assign(n[1].style.base, { backgroundColor: 'red', padding: '8px', color: 'white' });
  const out = after(planWriteback(project, files), 'src/styles.css');
  assert.ok(out.includes('.btn-primary {\n  background-color: red;\n}'), 'background goes to .btn-primary, which sets it');
  assert.ok(out.includes('.btn { padding: 8px; color: white; }'), 'padding and the new colour go to .btn (single-line rule kept on one line)');
  assert.ok(out.includes('.btn:hover { color: red; }') && out.includes('.btn .icon { color: blue; }') && out.includes('.btn-primary { color: green; }'), 'hover, child and @media rules untouched');
}

// --- property removal only removes that property (not flex-direction for flex) ---
assert.equal(patchCssRule('.a {\n  flex-direction: row;\n  flex: 1;\n}\n', 'a', [{ property: 'flex', after: '' }]), '.a {\n  flex-direction: row;\n}\n');

// --- Vue SFC: scoped SCSS with BEM nesting; multi-line template text ---
{
  const vue = '<template>\n  <article class="card">\n    <h2 class="card__title">\n      Hello   world\n    </h2>\n  </article>\n</template>\n\n<style scoped lang="scss">\n.card {\n  display: grid;\n\n  &__title {\n    color: #222;\n  }\n}\n</style>\n';
  const files = [{ filename: 'src/components/Card.vue', content: vue }];
  assert.deepEqual(resolveClass('card__title', files), { file: 'src/components/Card.vue', local: 'card__title', via: 'global', region: 0 });
  const { project, n } = capture([rec(1, ['card']), rec(2, ['card__title'], { parentId: 1, tag: 'h2', text: 'Hello world' })]);
  n[2].style.base.color = 'rgb(200, 0, 0)';
  n[2].props.text = 'Hello designer';
  const plan = planWriteback(project, files);
  const out = after(plan, 'src/components/Card.vue');
  assert.ok(out.includes('  &__title {\n    color: rgb(200, 0, 0);\n  }'), 'BEM element rule patched inside its block');
  assert.ok(out.includes('<h2 class="card__title">\n      Hello designer\n    </h2>'), 'multi-line template text replaced, layout kept');
  assert.equal(plan.unresolved.length, 0);
}

// --- Svelte: the svelte-hash class is skipped, the component's <style> rule is used ---
{
  const files = [{ filename: 'src/lib/Header.svelte', content: '<header class="title">Shop</header>\n<style>\n  .title { font-size: 20px; }\n</style>\n' }];
  const { project, n } = capture([rec(1, ['title', 'svelte-1x2y3z'], { tag: 'header', text: 'Shop' })]);
  n[1].style.base.fontSize = '24px';
  assert.ok(after(planWriteback(project, files), 'src/lib/Header.svelte').includes('.title { font-size: 24px; }'));
  const only = capture([rec(1, ['svelte-1x2y3z'])]);
  only.n[1].style.base.color = 'red';
  assert.match(planWriteback(only.project, files).unresolved[0].reason, /Svelte generates the class svelte-1x2y3z/);
}

// --- Angular: same class in two components → the element's component wins; otherwise a choice ---
{
  const files = [
    { filename: 'src/app/header/header.component.scss', content: '.title {\n  font-weight: 600;\n}\n' },
    { filename: 'src/app/footer/footer.component.scss', content: '.title {\n  font-weight: 400;\n}\n' },
  ];
  const inHeader = capture([rec(1, [], { tag: 'app-header', customElement: true }), rec(2, ['title', 'ng-star-inserted'], { parentId: 1 })]);
  inHeader.n[2].style.base.fontWeight = '700';
  const plan = planWriteback(inHeader.project, files);
  assert.deepEqual(plan.patches.map(p => p.file), ['src/app/header/header.component.scss'], 'the custom element tag picks the component stylesheet');
  const loose = capture([rec(1, ['title'])]);
  loose.n[1].style.base.fontWeight = '700';
  const amb = planWriteback(loose.project, files);
  assert.equal(amb.patches.length, 0);
  const u = amb.unresolved[0];
  assert.equal(u.choices.length, 2);
  assert.match(u.reason, /\.title is defined in 2 places/);
  const picked = planWriteback(loose.project, files, { choices: { [u.choiceKey]: 1 } });
  assert.ok(after(picked, u.choices[1].file).includes('font-weight: 700;'), 'the chosen rule is patched');
}

// --- Lit: static styles = css`…`; interpolated values are left to code ---
{
  const lit = "import { LitElement, css, unsafeCSS } from 'lit';\nexport class Chip extends LitElement {\n  static styles = css`\n    .label {\n      color: ${unsafeCSS(brand)};\n      padding: 2px;\n    }\n  `;\n}\ncustomElements.define('x-chip', Chip);\n";
  const files = [{ filename: 'src/chip.ts', content: lit }];
  const { project, n } = capture([rec(1, [], { tag: 'x-chip', customElement: true }), rec(2, ['label'], { parentId: 1 })]);
  Object.assign(n[2].style.base, { padding: '4px 6px', color: 'red' });
  const plan = planWriteback(project, files);
  assert.ok(after(plan, 'src/chip.ts').includes('      color: ${unsafeCSS(brand)};\n      padding: 4px 6px;'), 'padding patched, the interpolation kept');
  assert.ok(plan.unresolved.some(x => /color in .* is computed in JavaScript/.test(x.reason)));
}

// --- styled-components (dev class names) and emotion labels ---
{
  const sc = "import styled from 'styled-components';\nconst Wrapper = styled.div`\n  display: flex;\n  padding: 4px;\n`;\nexport const Button = styled.button.attrs({ type: 'button' })`\n  color: ${p => p.color};\n`;\n";
  const files = [{ filename: 'src/Toolbar.tsx', content: sc }];
  const { project, n } = capture([rec(1, ['Toolbar__Wrapper-sc-1x2y3z-0', 'kXyZab'])]);
  Object.assign(n[1].style.base, { padding: '8px', gap: '4px' });
  const out = after(planWriteback(project, files), 'src/Toolbar.tsx');
  assert.ok(out.includes('const Wrapper = styled.div`\n  display: flex;\n  padding: 8px;\n  gap: 4px;\n`;'));
  const emo = capture([rec(1, ['css-1q2w3e'])]);
  emo.n[1].style.base.color = 'red';
  assert.match(planWriteback(emo.project, files).unresolved[0].reason, /emotion generates the class/);
}

// --- Vite CSS-module dev names ---
{
  const files = [{ filename: 'src/Card.module.css', content: '.title {\n  margin: 0;\n}\n' }, { filename: 'src/Other.module.css', content: '.body { margin: 0; }\n' }];
  assert.deepEqual(resolveClass('_title_q6ejf_1', files), { file: 'src/Card.module.css', local: 'title', via: 'css-module', region: 0 });
}

// --- Tailwind: utilities in the markup are rewritten; breakpoint edits get a max-[…]: variant ---
{
  const files = [
    { filename: 'package.json', content: '{"devDependencies":{"tailwindcss":"^4"}}' },
    { filename: 'src/App.tsx', content: 'export default () => (\n  <div className="flex p-4 bg-blue-500 rounded-lg">Hi</div>\n);\n' },
  ];
  const { project, n } = capture([rec(1, ['flex', 'p-4', 'bg-blue-500', 'rounded-lg'], { text: 'Hi' })]);
  Object.assign(n[1].style.base, { padding: '4px 8px', backgroundColor: 'rgb(1, 2, 3)', justifyContent: 'space-between' });
  const bp = tablet(project);
  n[1].style[bp.id] = { padding: '2px' };
  const plan = planWriteback(project, files);
  const out = after(plan, 'src/App.tsx');
  assert.ok(out.includes(`className="flex p-[4px_8px] bg-[rgb(1,2,3)] rounded-lg justify-between max-[${bp.width}px]:p-[2px]"`), out);
  acceptWrittenEdits(project, plan.patches.flatMap(p => p.edits));
  assert.deepEqual(n[1].meta.captured.classes, ['flex', 'p-[4px_8px]', 'bg-[rgb(1,2,3)]', 'rounded-lg', 'justify-between', `max-[${bp.width}px]:p-[2px]`], 'the new class list is the next baseline');
  assert.equal(captureEdits(project).length, 0);
  assert.deepEqual(patchUtilityClasses(['text-sm', 'text-gray-500', 'md:p-2'], [{ property: 'color', after: '#111' }]), ['text-sm', 'text-[#111]', 'md:p-2'], 'text size and other variants untouched');
  const dynamic = capture([rec(1, ['p-4', 'flex'])]);
  dynamic.n[1].style.base.padding = '1px';
  assert.match(planWriteback(dynamic.project, files).unresolved[0].reason, /not written literally in the source/);
}

// --- breakpoints: @media blocks, appended once and reused; nested in SCSS ---
{
  const files = [{ filename: 'src/site.css', content: '.card {\n  padding: 16px;\n}\n' }, { filename: 'src/panel.scss', content: '.panel {\n  gap: 8px;\n}\n' }];
  const { project, n } = capture([rec(1, ['card']), rec(2, ['panel'])]);
  const bp = tablet(project);
  n[1].style[bp.id] = { padding: '8px' };
  n[2].style[bp.id] = { gap: '4px' };
  let plan = planWriteback(project, files);
  const css = after(plan, 'src/site.css');
  assert.equal(css, `.card {\n  padding: 16px;\n}\n\n@media (max-width: ${bp.width}px) {\n  .card {\n    padding: 8px;\n  }\n}\n`);
  assert.equal(after(plan, 'src/panel.scss'), `.panel {\n  gap: 8px;\n\n  @media (max-width: ${bp.width}px) {\n    gap: 4px;\n  }\n}\n`);
  acceptWrittenEdits(project, plan.patches.flatMap(p => p.edits));
  n[1].style[bp.id].padding = '6px';
  plan = planWriteback(project, [{ filename: 'src/site.css', content: css }]);
  assert.ok(after(plan, 'src/site.css').includes('  .card {\n    padding: 6px;\n  }') && after(plan, 'src/site.css').split('@media').length === 2, 'the existing @media block is patched, not duplicated');
}

// --- tokens, designer-only keys, shared classes and conflicting edits ---
{
  const files = [{ filename: 'src/ui.css', content: ':root { --brand: #0a6; }\n.item {\n  color: #333;\n}\n' }];
  const { project, n } = capture([rec(1, ['item']), rec(2, ['item']), rec(3, ['item'])]);
  project.theme = { active: 'light', themes: { light: { tokens: { 'space-2': '8px' } } } };
  Object.assign(n[1].style.base, { color: 'var(--brand)', padding: 'var(--space-2)', sizingX: 'fill' });
  let plan = planWriteback(project, files);
  const out = after(plan, 'src/ui.css');
  assert.ok(out.includes('  color: var(--brand);\n  padding: 8px;'), 'app tokens kept, designer-only tokens become their value');
  assert.ok(!/sizing/.test(out), 'designer-only keys are not CSS');
  assert.deepEqual(plan.patches[0].edits[0].alsoAffects.sort(), [n[2].id, n[3].id].sort());
  const touched = acceptWrittenEdits(project, plan.patches.flatMap(p => p.edits));
  assert.deepEqual(touched.sort(), [n[2].id, n[3].id].sort());
  assert.equal(n[3].style.base.color, 'var(--brand)', 'layers sharing the class follow on the canvas');
  assert.equal(captureEdits(project).length, 0);
  n[2].style.base.color = 'red'; n[3].style.base.color = 'blue';
  plan = planWriteback(project, files);
  assert.equal(plan.patches[0].edits.length, 1);
  assert.match(plan.unresolved[0].reason, /sets the same rule to red/);
  n[3].style.base.color = 'var(--missing)';
  n[2].style.base.color = 'var(--brand)';
  assert.match(planWriteback(project, files).unresolved[0].reason, /designer token --missing/);
}

// --- texts in other formats ---
{
  const files = [
    { filename: 'config/locales/en.yml', content: 'en:\n  nav:\n    items: Items\n    cart: "Cart"\n' },
    { filename: 'src/locales/en.json', content: '{\n  "Save": "Save",\n  "count": "{{count}} items selected"\n}\n' },
    { filename: 'src/locales/de.json', content: '{\n  "Save": "Speichern"\n}\n' },
    { filename: 'lib/l10n/app_en.arb', content: '{\n  "title": "Shop"\n}\n' },
    { filename: 'lib/l10n/app_hu.arb', content: '{\n  "title": "Shop"\n}\n' },
    { filename: 'src/App.test.tsx', content: 'expect(screen.getByText("Shop"))' },
    { filename: 'src/Footer.jsx', content: '<p>Tom &amp; Jerry</p>' },
  ];
  assert.deepEqual(findTextLiteral('Items', files).map(h => h.bare), ['yaml'], 'unquoted YAML value');
  assert.equal(findTextLiteral('Save', files).length, 1, 'a JSON key equal to the text is not a hit');
  assert.deepEqual(findTextLiteral('Shop', files).map(h => h.file), ['lib/l10n/app_en.arb'], 'default-language .arb; tests ignored');
  const { project, n } = capture([
    rec(1, [], { tag: 'span', text: 'Items' }), rec(2, [], { tag: 'span', text: '3 items selected' }),
    rec(3, [], { tag: 'span', text: 'Tom & Jerry' }), rec(4, [], { tag: 'span', text: '5 items selected' }),
  ]);
  n[1].props.text = 'Products: all';
  n[2].props.text = '3 elements selected';
  n[3].props.text = 'Tom & Jerry <3';
  n[4].props.text = '6 items selected';
  const plan = planWriteback(project, files);
  assert.ok(after(plan, 'config/locales/en.yml').includes('    items: "Products: all"\n'), 'YAML value quoted when needed');
  assert.ok(after(plan, 'src/locales/en.json').includes('"count": "{{count}} elements selected"'), 'fixed part of a placeholder string');
  assert.ok(after(plan, 'src/Footer.jsx').includes('<p>Tom &amp; Jerry &lt;3</p>'), 'markup entities');
  assert.ok(plan.unresolved.some(u => /changes a value filled in at runtime/.test(u.reason)), 'a changed placeholder value is not written');
}

// --- Tailwind apps in the wild: @apply components, class lists built in templates, texts in markup over data ---
{
  const files = [
    { filename: 'package.json', content: '{"devDependencies":{"tailwindcss":"^3"}}' },
    { filename: 'src/index.css', content: '@layer components {\n  .btn-primary {\n    @apply inline-flex rounded-xl\n           bg-brand-600 px-6 py-3 text-sm;\n  }\n}\n' },
    { filename: 'src/Intake.tsx', content: 'export const Intake = ({ active }) => (\n  <button className={`rounded-lg border p-3 text-left ${active ? "border-brand-500 bg-brand-50" : "border-surface-200 bg-white"}`}>\n    <h1 className="text-2xl font-bold">Quote your parts</h1>\n  </button>\n);\n' },
    { filename: 'src/routes.ts', content: 'export const routes = [{ title: "Quote your parts" }];\n' },
    { filename: 'design/captures/01.json', content: '{"text":"Quote your parts"}' },
  ];
  const { project, n } = capture([
    rec(1, ['btn-primary'], { tag: 'button' }),
    rec(2, ['rounded-lg', 'border', 'p-3', 'text-left', 'border-surface-200', 'bg-white'], { tag: 'button' }),
    rec(3, ['text-2xl', 'font-bold'], { parentId: 2, tag: 'h1', text: 'Quote your parts' }),
  ]);
  n[1].style.base.padding = '10px 20px';
  n[1].style.base.boxShadow = 'none';
  n[2].style.base.backgroundColor = 'rgb(240, 249, 255)';
  n[2].style.base.padding = '16px';
  n[3].props.text = 'Quote your prototypes';
  const plan = planWriteback(project, files);
  assert.ok(after(plan, 'src/index.css').includes('    @apply inline-flex rounded-xl\n           bg-brand-600 p-[10px_20px] text-sm;\n    box-shadow: none;\n'), after(plan, 'src/index.css'));
  const tsx = after(plan, 'src/Intake.tsx');
  assert.ok(tsx.includes('className={`rounded-lg border p-[16px] text-left ${active ? "border-brand-500 bg-brand-50" : "border-surface-200 bg-[rgb(240,249,255)]"}`}'), 'the shown branch gets the colour, the fixed part the padding');
  assert.ok(tsx.includes('<h1 className="text-2xl font-bold">Quote your prototypes</h1>'), 'the markup literal, not the route title or a data file');
  assert.equal(plan.unresolved.length, 0, JSON.stringify(plan.unresolved));
}

// --- which files are read ---
assert.deepEqual(writebackCandidates(['package.json', 'package-lock.json', 'src/App.vue', 'src/x.d.ts', '.next/static/a.css', 'lib/l10n/app_en.arb', 'res/values/strings.xml']), ['package.json', 'src/App.vue', 'lib/l10n/app_en.arb', 'res/values/strings.xml']);

console.log('capture-writeback-frameworks.test.mjs passed');
