import assert from 'node:assert/strict';
import { inspectSourceAst } from '../roundtrip-node.mjs';
import { reactImportMap, linkReactComponents, organizeConditionalScreens } from '../standalone/js/roundtrip-app-bridge.js';
import { createNeutralNode, createNeutralDocument } from '../standalone/js/roundtrip-neutral-ir.js';
import { neutralToDesignerProject } from '../standalone/js/roundtrip-conversion.js';

// --- the JSX inspector reports conditions, prop-passed JSX and literal fallback text ---
const app = `import Header from "./components/Header";
import { lazy, Suspense } from "react";
const Orders = lazy(() => import("./modules/Orders"));
export default function App() {
  return (
    <div>
      <Header />
      {route === "quote" && <Quote />}
      {route === "orders" && (
        <Suspense fallback={<p>Loading orders…</p>}>
          <Orders />
        </Suspense>
      )}
      <footer>{branding.company_name || "DFM Quote Suite"}</footer>
    </div>
  );
}`;
const ins = await inspectSourceAst({ backend: 'react', source: app, relativePath: 'src/App.tsx' });
const flat = []; const walk = list => { for (const n of list) { flat.push(n); walk(n.children || []); } }; walk(ins.tree);
const by = tag => flat.find(n => n.tag === tag);
assert.equal(by('Quote').condition, 'route === "quote"');
assert.equal(by('Suspense').condition, 'route === "orders"');
assert.equal(by('p').viaProp, 'fallback', 'JSX passed in a prop is marked');
assert.equal(by('footer').text, 'DFM Quote Suite', 'literal fallback of an expression is the preview text');
assert.equal(by('footer').dynamicText, true);
assert.ok(!by('Header').conditional);

// --- imports → files: default, named, aliased and React.lazy ---
const known = new Set(['src/components/Header.tsx', 'src/modules/Orders/index.tsx', 'src/modules/Quote.tsx', 'src/ui/Button.tsx']);
const map = reactImportMap('src/App.tsx', `${app}\nimport { Quote, Card as Box } from "./modules/Quote";\nimport Button from "@/ui/Button";\nimport type { X } from "./components/Header";`, known);
assert.deepEqual(map, { Header: 'src/components/Header.tsx', Quote: 'src/modules/Quote.tsx', Box: 'src/modules/Quote.tsx', Button: 'src/ui/Button.tsx', Orders: 'src/modules/Orders/index.tsx' });

// --- component usages become instances; route screens are named and only the first shows ---
const node = (tag, extra = {}, children = []) => createNeutralNode({ type: /^[A-Z]/.test(tag) ? 'component' : tag === 'p' ? 'text' : 'element', tag, name: tag, text: extra.text || '', source: { backend: 'react', filename: 'src/App.tsx', component: /^[A-Z]/.test(tag) ? tag : '', ...extra }, children });
const root = createNeutralNode({ type: 'root', tag: 'root', children: [node('div', {}, [
  node('Header'),
  node('Quote', { conditional: true, condition: 'route === "quote"' }),
  node('Suspense', { conditional: true, condition: 'route === "orders"' }, [node('p', { viaProp: 'fallback', text: 'Loading orders…' }), node('Orders')]),
])] });
const project = neutralToDesignerProject(createNeutralDocument({ backend: 'react', filename: 'src/App.tsx', root }), { name: 'shop' });
const comp = (file, id) => { const r = neutralToDesignerProject(createNeutralDocument({ backend: 'react', filename: file, root: createNeutralNode({ type: 'root', tag: 'root', children: [node('section', {}, [])] }) }), { name: file }).pages[0]; return { id, name: file, filename: file, root: r.root, props: [], variants: [], stories: [] }; };
project.components.push(comp('src/components/Header.tsx', 'c-header'), comp('src/modules/Quote.tsx', 'c-quote'), comp('src/modules/Orders/index.tsx', 'c-orders'));
const files = [{ filename: 'src/App.tsx', content: `${app}\nimport { Quote } from "./modules/Quote";` }, ...[...known].map(f => ({ filename: f, content: '' }))];
const linked = linkReactComponents(project, files, 'src/App.tsx');
assert.equal(linked, 3);
const shell = project.pages[0].root.children[0];
const [header, quote, suspense] = shell.children;
assert.equal(header.type, 'componentInstance', '<Header /> is an instance, not an HTML header');
assert.equal(header.props.definitionId, 'c-header');
assert.equal(project.components[0].root.type, 'container', 'component roots are not full pages');
assert.equal(project.components[0].root.style.base.minHeight, undefined);
const routes = organizeConditionalScreens(project);
assert.deepEqual(routes, [{ variable: 'route', values: ['quote', 'orders'] }]);
assert.equal(quote.name, 'route = quote'); assert.equal(quote.meta.hidden, false);
assert.equal(suspense.name, 'route = orders'); assert.equal(suspense.meta.hidden, true);
assert.equal(suspense.children[0].meta.hidden, true, 'the loading fallback is hidden');
assert.equal(suspense.children[1].type, 'componentInstance', 'lazy-loaded component linked');

console.log('react-import-linking.test.mjs passed');
