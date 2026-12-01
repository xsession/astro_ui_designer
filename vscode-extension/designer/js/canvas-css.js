// Lightweight CSS cascade for the editor canvas.
// Source/workspace CSS is kept as project data; this module only resolves the
// subset needed for an honest live canvas preview (selectors, classes, ids,
// attributes, descendants, and responsive rule metadata).

const camel = key => String(key).trim().replace(/-([a-z])/g, (_, letter) => letter.toUpperCase());
const kebab = key => String(key).replace(/[A-Z]/g, letter => `-${letter.toLowerCase()}`);
const text = value => String(value ?? '').trim();

export function ensureCanvasCssProject(project) {
  project.design ||= {};
  project.design.cssRules ||= [];
  return project.design.cssRules;
}

function parseDeclarations(body = '') {
  const style = {};
  let token = '';
  let depth = 0;
  const commit = value => {
    const index = value.indexOf(':');
    if (index < 0) return;
    const key = text(value.slice(0, index));
    const val = text(value.slice(index + 1));
    if (key && val) style[key.startsWith('--') ? key : camel(key)] = val;
  };
  for (const character of String(body)) {
    if (character === '(') depth += 1;
    if (character === ')') depth = Math.max(0, depth - 1);
    if (character === ';' && depth === 0) { commit(token); token = ''; } else token += character;
  }
  commit(token);
  return style;
}

export function parseCssRules(source = '', { filename = '' } = {}) {
  const clean = String(source).replace(/\/\*[\s\S]*?\*\//g, '');
  const rules = [];
  let order = 0;
  // Track the actual bounds of media blocks: a previous @media must not
  // affect unrelated rules that appear after its closing brace.
  const ranges = [], stack = []; let boundary = 0, quote = '', escaped = false;
  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    if (quote) { if (escaped) escaped = false; else if (ch === '\\') escaped = true; else if (ch === quote) quote = ''; continue; }
    if (ch === '"' || ch === "'") { quote = ch; continue; }
    if (ch === '{') { const header = clean.slice(boundary, i).trim(); const media = header.match(/@media\s*([^{}]+)$/i)?.[1] || ''; stack.push({ start:i, media }); boundary = i + 1; }
    else if (ch === '}') { const block=stack.pop(); if(block?.media)ranges.push({start:block.start,end:i,media:block.media}); boundary = i + 1; }
  }
  const re = /([^{}]+)\{([^{}]*)\}/g;
  let match;
  while ((match = re.exec(clean))) {
    const rawSelector = text(match[1]);
    if (!rawSelector || rawSelector.startsWith('@')) continue;
    const media = ranges.filter(range => range.start < match.index && match.index < range.end).map(range => range.media).join(' and ');
    const style = parseDeclarations(match[2]);
    if (!Object.keys(style).length) continue;
    for (const selector of rawSelector.split(',')) {
      const value = text(selector);
      if (value) rules.push({ selector: value, style, media, filename, order: order++ });
    }
  }
  return rules;
}

const parsedFileRules = new WeakMap();
// Follow the application's module imports so later CSS files override earlier
// ones in the same order as the running application. Fall back to the snapshot
// order for projects without a recognizable JS entry point.
const orderedFilesCache = new WeakMap();
function orderedWorkspaceFiles(files) {
  const name = f => text(f.filename || f.relativePath).replace(/\\/g, '/');
  const cached=orderedFilesCache.get(files);
  if(cached && cached.snapshot.length===files.length && files.every((file,i)=>cached.snapshot[i].file===file && cached.snapshot[i].name===name(file) && cached.snapshot[i].source===(file.source ?? file.content ?? '')))return cached.ordered;
  const remember=ordered=>{orderedFilesCache.set(files,{ordered,snapshot:files.map(file=>({file,name:name(file),source:file.source??file.content??''}))});return ordered};
  const byName = new Map(files.map(f => [name(f), f]));
  const entry = files.find(f => /^(?:src\/)?main\.[cm]?[jt]sx?$/.test(name(f))) || files.find(f => /^(?:src\/)?index\.[cm]?[jt]sx?$/.test(name(f)));
  if (!entry) return remember(files);
  const seen = new Set(), ordered = [];
  const visit = file => {
    const filename = name(file); if (seen.has(filename)) return; seen.add(filename);
    if (/\.(?:css|scss|sass|less)$/i.test(filename)) { ordered.push(file); return; }
    const source = String(file.source ?? file.content ?? '');
    const imports = /(?:\bimport\s*(?:[^'";]*?\sfrom\s*)?|\bexport\s+[^'";]*?\sfrom\s*)['"](\.[^'"]+)['"]/g;
    for (const match of source.matchAll(imports)) {
      const parts = filename.split('/'); parts.pop();
      for (const part of match[1].split('/')) { if (part === '..') parts.pop(); else if (part !== '.') parts.push(part); }
      const target = parts.join('/');
      const found = [target, ...['.tsx','.ts','.jsx','.js','.css','/index.tsx','/index.ts','/index.jsx','/index.js'].map(ext => target + ext)].map(p => byName.get(p)).find(Boolean);
      if (found) visit(found);
    }
  };
  visit(entry);
  if (!ordered.length) return remember(files);
  // Component-local style blocks remain available even when their import is
  // handled by a framework compiler rather than a CSS import statement.
  return remember([...ordered, ...files.filter(f => /\.(?:astro|svelte|vue|html?)$/i.test(name(f)))]);
}
function sourceRules(project) {
  const out = [];
  const explicit = [
    ...(project?.design?.cssRules || []),
    ...(project?.cssRules || []),
    ...(project?.workspace?.cssRules || []),
  ];
  explicit.slice().sort((a,b)=>Number(a?.order||0)-Number(b?.order||0)).forEach((rule, index) => {
    if (!rule) return;
    const selector = text(rule.selector || rule.selectors);
    const style = rule.style || rule.declarations || rule.styles || {};
    if (selector && Object.keys(style).length) out.push({ ...rule, selector, style, order: Number(rule.order ?? index) });
  });
  for (const file of orderedWorkspaceFiles(project?.workspace?.files || [])) {
    const filename = text(file.filename || file.relativePath);
    if (!/\.(?:css|scss|sass|less|astro|svelte|vue|html?)$/i.test(filename)) continue;
    const raw = file.source ?? file.content ?? '';
    let cached = parsedFileRules.get(file);
    if (!cached || cached.raw !== raw || cached.filename !== filename) {
      const markup = /\.(?:astro|svelte|vue|html?)$/i.test(filename);
      const clean = markup ? String(raw).replace(/<!--[\s\S]*?-->|<script\b[^>]*>[\s\S]*?<\/script\s*>/gi, '') : raw;
      const source = markup ? [...clean.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style\s*>/gi)].map(match=>match[1]).join('\n') : clean;
      cached = { raw, filename, rules: parseCssRules(source, { filename }) };
      parsedFileRules.set(file, cached);
    }
    out.push(...cached.rules);
  }
  return out;
}

function nodeTag(node) {
  if (node?.meta?.sourceBackend === 'react' && /^(?:a|article|aside|b|button|code|div|em|fieldset|footer|form|h[1-6]|header|hr|img|input|kbd|label|li|main|nav|ol|option|p|section|select|small|span|strong|table|tbody|td|textarea|th|thead|tr|ul)$/i.test(node?.meta?.sourceTag || '')) return node.meta.sourceTag.toLowerCase();
  if (node?.type === 'heading') return `h${Math.max(1, Math.min(6, Number(node.props?.level) || 2))}`;
  const map = { page: 'main', section: 'section', container: 'div', row: 'div', column: 'div', stack: 'div', grid: 'div', freeform: 'div', group: 'div', card: 'article', header: 'header', footer: 'footer', nav: 'nav', form: 'form', fieldset: 'fieldset', text: 'p', badge: 'span', list: 'ul', image: 'img', video: 'video', icon: 'span', link: 'a', button: 'button', label: 'label', input: 'input', textarea: 'textarea', select: 'select', checkbox: 'input', radio: 'input', divider: 'hr', spacer: 'div', slot: 'slot', repeater: 'div', island: 'div', externalComponent: 'div', componentInstance: 'div' };
  return map[node?.type] || 'div';
}

function classList(node) { return text(node?.meta?.className).split(/\s+/).filter(Boolean); }

function simpleMatches(simple, node, tag, isRoot = false) {
  let value = text(simple);
  if (/::/.test(value)) return false;
  if (/:root\b/.test(value)) { if (!isRoot) return false; value = value.replace(/:root\b/g, ''); }
  if (/:not\(/.test(value)) return false; // Unsupported complex conditions must not match everything.
  if (/:disabled\b/.test(value) && !node?.props?.disabled) return false;
  if (/:(?!hover\b|focus-visible\b|focus\b|active\b|disabled\b)[\w-]+/i.test(value)) return false;
  value = value.replace(/:(?:hover|focus-visible|focus|active|disabled)\b/g, '');
  if (!value || value === '*') return true;
  const id = text(node?.meta?.domId);
  if (id && value.includes(`#${id}`)) value = value.replaceAll(`#${id}`, '');
  else if (value.includes('#')) return false;
  const classes = classList(node);
  for (const match of value.matchAll(/\.([\w-]+)/g)) if (!classes.includes(match[1])) return false;
  value = value.replace(/\.[\w-]+/g, '');
  for (const match of value.matchAll(/\[([^\]=~*^$|\s]+)(?:\s*([~|^$*]?=)\s*["']?([^\]"']+)["']?)?\]/g)) {
    const attr = match[1];
    const expected = match[3];
    const actual = attr === 'class' ? text(node?.meta?.className) : attr === 'id' ? id : attr === 'data-ui-type' ? node?.type : node?.meta?.[attr] ?? node?.props?.[attr];
    if (actual == null || (actual === false && /^(?:hidden|disabled|checked|required|readonly|multiple|selected|autofocus)$/i.test(attr))) return false;
    if (expected != null && (match[2] === '~=' ? !text(actual).split(/\s+/).includes(expected) : String(actual) !== expected)) return false;
  }
  value = value.replace(/\[[^\]]+\]/g, '').trim();
  return !value || value.toLowerCase() === String(tag).toLowerCase();
}

function selectorMatches(selector, node, ancestors, tag, pseudo = 'base') {
  const pseudoStates = [...text(selector).matchAll(/:(hover|focus-visible|focus|active)\b/g)].map(match => match[1] === 'focus-visible' ? 'focusVisible' : match[1]);
  if (pseudoStates.length && !pseudoStates.includes(pseudo)) return false;
  const tokens = text(selector).replace(/\s*>\s*/g, ' > ').split(/\s+/).filter(Boolean);
  if (!tokens.length || !simpleMatches(tokens.at(-1), node, tag, !(ancestors || []).length && node?.type === 'page')) return false;
  if (tokens.length === 1) return true;
  let ancestorIndex = (ancestors || []).length - 1;
  for (let i = tokens.length - 2; i >= 0; i -= 1) {
    const direct=tokens[i]==='>';if(direct)i-=1;
    if(i<0||tokens[i]==='>')return false;
    let found = false;
    for (; ancestorIndex >= 0; ancestorIndex -= 1) {
      const ancestor = ancestors[ancestorIndex];
      if (simpleMatches(tokens[i], ancestor, nodeTag(ancestor), ancestorIndex === 0 && ancestor?.type === 'page')) { found = true; ancestorIndex -= 1; break; }
      if(direct)break;
    }
    if (!found) return false;
  }
  return true;
}

function specificity(selector) {
  const source = text(selector);
  const ids = (source.match(/#[\w-]+/g) || []).length;
  const classes = (source.match(/[.\[]/g) || []).length;
  const tags = source.replace(/[#.\[][\s\S]*?/g, '').trim() ? (source.match(/(?:^|[\s>])([a-z][\w-]*)/gi) || []).length : 0;
  return ids * 100 + classes * 10 + tags;
}

function breakpointMatches(rule, breakpoint) {
  const wanted = text(rule.breakpoint || rule.bp || 'all');
  if (wanted && wanted !== 'all' && wanted !== breakpoint) return false;
  const media = text(rule.media);
  if (!media) return true;
  if ([...media.matchAll(/\(\s*([a-z-]+)\s*:/gi)].some(([,feature])=>!['min-width','max-width'].includes(feature.toLowerCase()))) return false;
  const width = ({ base: 1280, tablet: 820, mobile: 390 })[breakpoint] || 1280;
  const limits = [...media.matchAll(/(min|max)-width\s*:\s*(\d+)px/gi)];
  if (!limits.length) return false;
  return limits.every(([, bound, number]) => bound.toLowerCase() === 'min' ? width >= Number(number) : width <= Number(number));
}

export function resolveCanvasStyle(project, node, { ancestors = [], breakpoint = 'base', pseudo = 'base', tagName = '' } = {}) {
  const tag = tagName || nodeTag(node);
  const matches = sourceRules(project).map((rule,index)=>({rule,index})).filter(({rule}) => breakpointMatches(rule, breakpoint) && selectorMatches(rule.selector, node, ancestors, tag, pseudo));
  matches.sort((a, b) => specificity(a.rule.selector) - specificity(b.rule.selector) || a.index - b.index);
  const style = {}, important = new Set();
  for (const {rule} of matches) for (const [key, value] of Object.entries(rule.style || {})) {
    const property=key.startsWith('--') ? key : camel(key), priority=/\s*!important\s*$/i.test(String(value));
    if (important.has(property) && !priority) continue;
    if (priority) important.add(property);
    style[property]=priority ? String(value).replace(/\s*!important\s*$/i,'') : value;
  }
  return style;
}

export function applyCanvasStyle(element, style = {}) {
  if (!element) return;
  for (const [key, value] of Object.entries(style || {})) {
    if (value == null || value === '') continue;
    if (key.startsWith('--') || key.includes('-')) element.style.setProperty(key, String(value));
    else element.style[key] = value;
  }
}

export function styleRuleSpecificity(selector) { return specificity(selector); }
