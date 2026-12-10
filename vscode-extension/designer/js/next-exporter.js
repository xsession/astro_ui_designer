// Next.js (App Router) export with Tailwind CSS v4 or plain CSS, plus
// code-component mapping: designer element types or component definitions can
// be rendered as the user's real React components (import path + prop names).
import { generateAstroProject } from './astro-exporter.js';
import { nodeTailwind } from './tailwind.js';
import { resolveNavigateUrl } from './page-events.js';
import { allNodes } from './model.js';
import { sanitizeSvgMarkup } from './svg-sanitize.js';

const slug = v => String(v || 'node').replace(/[^A-Za-z0-9_-]/g, '-');
const pascal = v => (String(v || 'Component').replace(/[^A-Za-z0-9]+(.)?/g, (_, c) => (c || '').toUpperCase()).replace(/^./, c => c.toUpperCase()).replace(/^[^A-Za-z]/, 'C$&')) || 'Component';
const camel = k => String(k).replace(/-([a-z])/g, (_, c) => c.toUpperCase());
const TAGS = { page: 'main', section: 'section', container: 'div', row: 'div', column: 'div', grid: 'div', stack: 'div', card: 'article', group: 'div', freeform: 'div', mask: 'div', header: 'header', footer: 'footer', nav: 'nav', form: 'form', fieldset: 'fieldset', text: 'p', badge: 'span', link: 'a', button: 'button', label: 'label', input: 'input', textarea: 'textarea', select: 'select', checkbox: 'input', radio: 'input', image: 'img', video: 'video', audio: 'audio', iframe: 'iframe', divider: 'hr', spacer: 'div', icon: 'span', list: 'ul', shapeRect: 'div', shapeEllipse: 'div', svgPath: 'div', rawSvg: 'div', canvas: 'canvas' };
const VOID = new Set(['input', 'img', 'hr']);
const TEXT_TYPES = new Set(['heading', 'text', 'badge', 'link', 'button', 'label', 'icon']);

const jsxString = v => `{${JSON.stringify(String(v ?? ''))}}`;
// JSX string attributes are raw (no escapes), so values with quotes, backslashes,
// braces or newlines become {"…"} expressions.
const attr = (name, value) => {
  if (value == null || value === '' || value === false) return '';
  if (value === true) return ` ${name}`;
  const v = String(value);
  return /["\\\n\r{}<>&]/.test(v) ? ` ${name}={${JSON.stringify(v)}}` : ` ${name}="${v}"`;
};

/** Normalised code-component mappings from the project. */
export function codeComponentMappings(project) {
  return (project?.codeComponents || []).filter(m => m && (m.type || m.componentId) && m.importPath && m.exportName).map(m => ({
    id: m.id || '', type: m.type || '', componentId: m.componentId || '', importPath: String(m.importPath).trim(), exportName: String(m.exportName).trim(),
    defaultExport: Boolean(m.defaultExport), props: { ...(m.props || {}) }, passClassName: m.passClassName !== false,
  }));
}

function mappingFor(node, mappings) {
  if (node.type === 'componentInstance') { const m = mappings.find(x => x.componentId && x.componentId === node.props?.definitionId); if (m) return m; }
  return mappings.find(x => x.type && x.type === node.type) || null;
}

// Navigate actions that target a page id are resolved to that page's route.
const actionsJson = (node, project) => JSON.stringify(node.actions.map(({ id, ...a }) => (a.type === 'navigate' && a.target && project.pages.some(pg => pg.id === a.target) ? { ...a, value: resolveNavigateUrl(project, a), target: undefined } : a)));

// React types numeric attributes (rows, cols, tabIndex…) as numbers.
const numAttr = (name, value) => (value === '' || value == null || !Number.isFinite(Number(value)) ? '' : ` ${name}={${Number(value)}}`);

function propsAttrs(node, project) {
  const p = node.props || {}, out = [];
  if (node.type === 'link') out.push(attr('href', p.href || '#'), attr('target', p.target));
  if (node.type === 'image') out.push(attr('src', p.src), attr('alt', p.alt ?? ''), attr('loading', p.loading));
  if (node.type === 'button') out.push(attr('type', p.buttonType || 'button'), attr('disabled', Boolean(p.disabled)));
  if (node.type === 'input') out.push(attr('type', p.inputType || 'text'), attr('name', p.name), attr('placeholder', p.placeholder), attr('defaultValue', p.value), attr('required', Boolean(p.required)), attr('disabled', Boolean(p.disabled)));
  if (node.type === 'checkbox' || node.type === 'radio') out.push(attr('type', node.type), attr('name', p.name), attr('value', p.value), attr('defaultChecked', Boolean(p.checked)));
  if (node.type === 'textarea') out.push(attr('name', p.name), attr('placeholder', p.placeholder), numAttr('rows', p.rows), attr('required', Boolean(p.required)));
  if (node.type === 'select') out.push(attr('name', p.name), attr('required', Boolean(p.required)));
  if (node.type === 'label') out.push(attr('htmlFor', p.htmlFor));
  if (node.type === 'form') out.push(attr('method', p.method), attr('action', p.action), attr('noValidate', Boolean(p.noValidate)));
  if (node.type === 'video' || node.type === 'audio') out.push(attr('src', p.src), attr('controls', Boolean(p.controls)), attr('autoPlay', Boolean(p.autoplay)), attr('muted', Boolean(p.muted)), attr('loop', Boolean(p.loop)));
  if (node.type === 'iframe') out.push(attr('src', p.src), attr('title', p.title || node.name));
  if (node.meta?.ariaLabel || p.ariaLabel) out.push(attr('aria-label', node.meta?.ariaLabel || p.ariaLabel));
  if (node.meta?.domId) out.push(attr('id', node.meta.domId));
  if (node.actions?.length) out.push(attr('data-ui-actions', actionsJson(node, project)));
  for (const [key, expr] of Object.entries(node.bindings || {})) { const m = /^state\.([A-Za-z_$][\w$]*)$/.exec(String(expr || '')); if (m) out.push(attr(`data-ui-bind-${key.replace(/[A-Z]/g, c => `-${c.toLowerCase()}`)}`, m[1])); }
  if (node.visibilityCondition) out.push(attr('data-ui-visible-if', node.visibilityCondition));
  return out.join('');
}

function styleObject(inline) {
  const entries = Object.entries(inline || {}).filter(([, v]) => v !== '' && v != null);
  if (!entries.length) return '';
  return ` style={{${entries.map(([k, v]) => `${JSON.stringify(camel(k))}: ${JSON.stringify(String(v))}`).join(', ')}}}`;
}

function renderNode(node, ctx, depth) {
  const pad = '  '.repeat(depth);
  const tw = ctx.styling === 'tailwind' ? nodeTailwind(node.style) : { className: '', inline: {} };
  const classes = [`ui-${slug(node.id)}`, node.meta?.className, tw.className].filter(Boolean).join(' ');
  const mapping = mappingFor(node, ctx.mappings);
  const kids = (node.children || []).map(c => renderNode(c, ctx, depth + 1));
  if (node.type === 'slot' && ctx.inComponent) return `${pad}{children}`;
  if (node.type === 'externalComponent' && node.props?.importPath && node.props?.symbol && !mapping) {
    const name = ctx.importName({ importPath: node.props.importPath, exportName: pascal(node.props.symbol), defaultExport: Boolean(node.props.defaultExport) });
    return kids.length ? `${pad}<${name}${attr('data-ui-id', node.id)}>\n${kids.join('\n')}\n${pad}</${name}>` : `${pad}<${name}${attr('data-ui-id', node.id)} />`;
  }
  if (node.type === 'componentInstance' && !mapping) {
    const def = (ctx.project.components || []).find(c => c.id === node.props?.definitionId);
    if (def) {
      ctx.usedLocal.add(def.id);
      const values = node.props?.propValues || {};
      const props = (def.props || []).filter(cp => Object.prototype.hasOwnProperty.call(values, cp.name)).map(cp => {
        const v = values[cp.name];
        if (cp.type === 'number') return ` ${cp.name}={${Number(v) || 0}}`;
        if (cp.type === 'boolean') return ` ${cp.name}={${v === true || v === 'true'}}`;
        return ` ${cp.name}=${jsxString(v)}`;
      }).join('');
      const open = `${pad}<${pascal(def.name)}${attr('data-ui-id', node.id)}${props}`;
      return kids.length ? `${open}>\n${kids.join('\n')}\n${pad}</${pascal(def.name)}>` : `${open} />`;
    }
  }
  if (mapping) {
    const name = ctx.importName(mapping);
    const props = [attr('data-ui-id', node.id), mapping.passClassName ? `${attr('className', classes)}${styleObject(tw.inline)}` : ''];
    let childText = '';
    for (const [designerProp, codeProp] of Object.entries(mapping.props)) {
      const v = node.props?.[designerProp];
      if (v == null || v === '') continue;
      if (codeProp === 'children') childText = String(v);
      else props.push(typeof v === 'boolean' ? (v ? ` ${codeProp}` : '') : typeof v === 'number' ? ` ${codeProp}={${v}}` : attr(codeProp, v));
    }
    if (node.actions?.length) props.push(attr('data-ui-actions', actionsJson(node, ctx.project)));
    const inner = [childText ? `${pad}  ${jsxString(childText)}` : '', ...kids].filter(Boolean);
    return inner.length ? `${pad}<${name}${props.join('')}>\n${inner.join('\n')}\n${pad}</${name}>` : `${pad}<${name}${props.join('')} />`;
  }
  const tag = node.type === 'heading' ? `h${Math.min(6, Math.max(1, Number(node.props?.level) || 2))}` : TAGS[node.type] || 'div';
  const attrs = `${attr('data-ui-id', node.id)}${attr('className', classes)}${propsAttrs(node, ctx.project)}${styleObject(tw.inline)}`;
  if (VOID.has(tag)) return `${pad}<${tag}${attrs} />`;
  if (node.type === 'rawSvg' && (node.props?.markup ?? node.props?.svg)) return `${pad}<${tag}${attrs} dangerouslySetInnerHTML={{ __html: ${JSON.stringify(sanitizeSvgMarkup(node.props.markup ?? node.props.svg))} }} />`;
  const inner = [];
  const propBinding = ctx.inComponent && /^props\.([A-Za-z_$][\w$]*)$/.exec(String(node.bindings?.text || ''));
  if (TEXT_TYPES.has(node.type) && propBinding) { const def = ctx.component?.props?.find(cp => cp.name === propBinding[1]); inner.push(`${pad}  {props.${propBinding[1]} ?? ${JSON.stringify(String(def?.default ?? node.props?.text ?? ''))}}`); }
  else if (TEXT_TYPES.has(node.type) && node.props?.text) inner.push(`${pad}  ${jsxString(node.props.text)}`);
  if (node.type === 'list') for (const item of String(node.props?.items || '').split(/\r?\n/).filter(Boolean)) inner.push(`${pad}  <li>${jsxString(item)}</li>`);
  if (node.type === 'select') for (const line of String(node.props?.options || '').split(/\r?\n/).filter(Boolean)) { const [label, value = label] = line.split('|'); inner.push(`${pad}  <option value=${JSON.stringify(value.trim())}>${jsxString(label.trim())}</option>`); }
  inner.push(...kids);
  return inner.length ? `${pad}<${tag}${attrs}>\n${inner.join('\n')}\n${pad}</${tag}>` : `${pad}<${tag}${attrs}></${tag}>`;
}

function makeCtx(project, styling) {
  const mappings = codeComponentMappings(project);
  const imports = new Map(), used = new Set();
  return {
    project, styling, mappings, usedLocal: new Set(), inComponent: false,
    importName(m) { const key = `${m.importPath}::${m.exportName}::${m.defaultExport}`; imports.set(key, m); used.add(key); return m.exportName; },
    importLines(fromDepth) {
      const byPath = new Map();
      for (const key of used) { const m = imports.get(key); const path = m.importPath.startsWith('.') ? `${'../'.repeat(fromDepth)}${m.importPath.replace(/^\.\//, '')}` : m.importPath; if (!byPath.has(path)) byPath.set(path, { named: new Set(), def: '' }); const e = byPath.get(path); if (m.defaultExport) e.def = m.exportName; else e.named.add(m.exportName); }
      return [...byPath].map(([path, e]) => `import ${[e.def, e.named.size ? `{ ${[...e.named].join(', ')} }` : ''].filter(Boolean).join(', ')} from ${JSON.stringify(path)};`);
    },
    resetImports() { used.clear(); },
  };
}

const routeDir = route => String(route || '/').replace(/^\/+|\/+$/g, '');

/** Generate a Next.js App Router project. styling: 'tailwind' (default) | 'css'. */
export function generateNextProject(project, { styling = 'tailwind' } = {}) {
  const astro = generateAstroProject(project);
  const files = {};
  const name = slug(project.name || 'designer-app').toLowerCase();
  const deps = { next: '^15.0.0', react: '^19.0.0', 'react-dom': '^19.0.0' };
  const dev = { typescript: '^5.6.0', '@types/react': '^19.0.0', '@types/node': '^22.0.0', ...(styling === 'tailwind' ? { tailwindcss: '^4.0.0', '@tailwindcss/postcss': '^4.0.0' } : {}) };
  files['package.json'] = JSON.stringify({ name, private: true, version: '0.1.0', scripts: { dev: 'next dev', build: 'next build', start: 'next start' }, dependencies: deps, devDependencies: dev }, null, 2) + '\n';
  files['next.config.mjs'] = "/** @type {import('next').NextConfig} */\nconst nextConfig = {};\nexport default nextConfig;\n";
  files['tsconfig.json'] = JSON.stringify({ compilerOptions: { target: 'ES2020', lib: ['dom', 'dom.iterable', 'esnext'], allowJs: false, skipLibCheck: true, strict: true, noEmit: true, esModuleInterop: true, module: 'esnext', moduleResolution: 'bundler', resolveJsonModule: true, isolatedModules: true, jsx: 'preserve', incremental: true, plugins: [{ name: 'next' }], paths: { '@/*': ['./*'] } }, include: ['next-env.d.ts', '**/*.ts', '**/*.tsx', '.next/types/**/*.ts'], exclude: ['node_modules'] }, null, 2) + '\n';
  files['next-env.d.ts'] = '/// <reference types="next" />\n/// <reference types="next/image-types/global" />\n';
  if (styling === 'tailwind') files['postcss.config.mjs'] = "export default { plugins: { '@tailwindcss/postcss': {} } };\n";
  const astroCss = astro['src/styles/global.css'] || '';
  const preamble = astroCss.split(/\n\/\* Page:/)[0];
  files['app/globals.css'] = styling === 'tailwind' ? `@import "tailwindcss";\n\n/* Design tokens and base styles live in the base layer so Tailwind utilities override them. */\n@layer base {\n${preamble.trim()}\n}\n` : astroCss;
  files['lib/ui-runtime.ts'] = `// @ts-nocheck — generated runtime shared with the Astro export (actions, state, cross-page events)\n${(astro['src/scripts/ui-runtime.ts'] || '').replace("from './ui-animation-definitions'", "from './ui-animation-definitions'")}`;
  files['lib/ui-animation-definitions.ts'] = `// @ts-nocheck\n${astro['src/scripts/ui-animation-definitions.ts'] || 'export const uiAnimationDefinitions = {};\n'}`;
  files['components/UiRuntime.tsx'] = "'use client';\nimport { useEffect } from 'react';\n\n/** Loads the designer runtime once on the client (actions, shared state, page events). */\nexport default function UiRuntime() {\n  useEffect(() => { import('../lib/ui-runtime'); }, []);\n  return null;\n}\n";
  const title = JSON.stringify(project.pages?.[0]?.seo?.title || project.name || 'App');
  files['app/layout.tsx'] = `import type { Metadata } from 'next';\nimport './globals.css';\nimport UiRuntime from '../components/UiRuntime';\n\nexport const metadata: Metadata = { title: ${title} };\n\nexport default function RootLayout({ children }: { children: React.ReactNode }) {\n  return (\n    <html lang=${JSON.stringify(project.settings?.language || 'en')}>\n      <body>\n        {children}\n        <UiRuntime />\n      </body>\n    </html>\n  );\n}\n`;
  const ctx = makeCtx(project, styling);
  for (const c of project.components || []) {
    ctx.resetImports(); ctx.usedLocal.clear(); ctx.inComponent = true; ctx.component = c;
    const body = renderNode(c.root, ctx, 2);
    ctx.inComponent = false;
    const local = [...ctx.usedLocal].filter(id => id !== c.id).map(id => (project.components || []).find(x => x.id === id)).filter(Boolean).map(x => `import ${pascal(x.name)} from './${pascal(x.name)}';`);
    const imports = [...ctx.importLines(1), ...local];
    const typeMap = { number: 'number', boolean: 'boolean' };
    const propTypes = (c.props || []).map(cp => `${cp.name}?: ${typeMap[cp.type] || 'string'}`);
    files[`components/${pascal(c.name)}.tsx`] = `import type { ReactNode } from 'react';\n${imports.join('\n')}${imports.length ? '\n' : ''}\nexport default function ${pascal(c.name)}({ children, ...props }: { children?: ReactNode; ${propTypes.map(t => `${t}; `).join('')}[key: string]: unknown }) {\n  return (\n${body}\n  );\n}\n`;
  }
  for (const page of project.pages || []) {
    ctx.resetImports(); ctx.usedLocal.clear();
    const dir = routeDir(page.route);
    const depth = dir ? dir.split('/').length + 1 : 1;
    const body = renderNode(page.root, ctx, 2);
    const local = [...ctx.usedLocal].map(id => (project.components || []).find(c => c.id === id)).filter(Boolean).map(c => `import ${pascal(c.name)} from '${'../'.repeat(depth)}components/${pascal(c.name)}';`);
    const imports = [...ctx.importLines(depth), ...local];
    const meta = `export const metadata = { title: ${JSON.stringify(page.seo?.title || page.name || 'Page')}, description: ${JSON.stringify(page.seo?.description || '')} };`;
    files[`app/${dir ? `${dir}/` : ''}page.tsx`] = `${imports.join('\n')}${imports.length ? '\n\n' : ''}${meta}\n\nexport default function ${pascal(page.name)}Page() {\n  return (\n${body}\n  );\n}\n`;
  }
  const mapped = codeComponentMappings(project);
  files['README.md'] = `# ${project.name || 'Designer app'} (Next.js${styling === 'tailwind' ? ' + Tailwind CSS' : ''})\n\nGenerated by Universal UI Designer.\n\n\`\`\`bash\nnpm install\nnpm run dev\n\`\`\`\n\n- Pages: ${(project.pages || []).map(p => `\`${p.route}\``).join(', ')}\n- Styling: ${styling === 'tailwind' ? 'Tailwind CSS v4 utilities (design tokens in app/globals.css)' : 'app/globals.css'}\n- Behaviour (actions, shared state, cross-page events) runs from lib/ui-runtime.ts\n${mapped.length ? `- Mapped code components: ${mapped.map(m => `\`${m.exportName}\` from \`${m.importPath}\``).join(', ')}\n` : ''}`;
  files['designer-project.json'] = JSON.stringify(project, null, 2) + '\n';
  return files;
}

/** Element types present in a project (for the code-mapping UI). */
export function usedElementTypes(project) {
  const types = new Map();
  for (const p of project.pages || []) for (const n of allNodes(p.root)) if (n.type !== 'page') types.set(n.type, (types.get(n.type) || 0) + 1);
  return [...types].sort((a, b) => b[1] - a[1]);
}

/** Parse "designerProp=codeProp" lines (one per line) into a props map. */
export function parsePropMap(text) {
  const out = {};
  for (const line of String(text || '').split(/[\r\n,]+/)) { const [a, b] = line.split('=').map(s => s?.trim()); if (a && b && /^[A-Za-z_$][\w$-]*$/.test(b)) out[a] = b; }
  return out;
}
export const formatPropMap = props => Object.entries(props || {}).map(([a, b]) => `${a}=${b}`).join('\n');

/** Validate one mapping; returns '' or a problem message. */
export function codeComponentProblem(m) {
  if (!m.type && !m.componentId) return 'Choose an element type or component to map.';
  if (!String(m.importPath || '').trim()) return 'Import path is required.';
  if (!/^[A-Z][A-Za-z0-9_]*$/.test(String(m.exportName || '').trim())) return 'Export name must be a PascalCase React component name.';
  return '';
}
