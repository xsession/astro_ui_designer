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
  const mediaStack = [];
  // Extract regular blocks first. Nested @media blocks are intentionally
  // flattened with their condition retained; this is enough for the three
  // editor breakpoints and avoids pretending to be a full CSS parser.
  const re = /([^{}]+)\{([^{}]*)\}/g;
  let match;
  while ((match = re.exec(clean))) {
    const rawSelector = text(match[1]);
    if (!rawSelector || rawSelector.startsWith('@')) continue;
    const before = clean.slice(0, match.index);
    const media = [...before.matchAll(/@media\s*\(([^)]+)\)/gi)].at(-1)?.[1] || '';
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
function sourceRules(project) {
  const out = [];
  const explicit = [
    ...(project?.design?.cssRules || []),
    ...(project?.cssRules || []),
    ...(project?.workspace?.cssRules || []),
  ];
  explicit.forEach((rule, index) => {
    if (!rule) return;
    const selector = text(rule.selector || rule.selectors);
    const style = rule.style || rule.declarations || rule.styles || {};
    if (selector && Object.keys(style).length) out.push({ ...rule, selector, style, order: Number(rule.order ?? index) });
  });
  for (const file of project?.workspace?.files || []) {
    const filename = text(file.filename || file.relativePath);
    if (!/\.(?:css|scss|sass|less|astro|svelte|vue|html?)$/i.test(filename)) continue;
    const source = file.source ?? file.content ?? '';
    let cached = parsedFileRules.get(file);
    if (!cached || cached.source !== source || cached.filename !== filename) {
      cached = { source, filename, rules: parseCssRules(source, { filename }) };
      parsedFileRules.set(file, cached);
    }
    out.push(...cached.rules);
  }
  return out;
}

function nodeTag(node) {
  if (node?.type === 'heading') return `h${Math.max(1, Math.min(6, Number(node.props?.level) || 2))}`;
  const map = { page: 'main', section: 'section', container: 'div', row: 'div', column: 'div', stack: 'div', grid: 'div', freeform: 'div', group: 'div', card: 'article', header: 'header', footer: 'footer', nav: 'nav', form: 'form', fieldset: 'fieldset', text: 'p', badge: 'span', list: 'ul', image: 'img', video: 'video', icon: 'span', link: 'a', button: 'button', label: 'label', input: 'input', textarea: 'textarea', select: 'select', checkbox: 'input', radio: 'input', divider: 'hr', spacer: 'div', slot: 'slot', repeater: 'div', island: 'div', externalComponent: 'div', componentInstance: 'div' };
  return map[node?.type] || 'div';
}

function classList(node) { return text(node?.meta?.className).split(/\s+/).filter(Boolean); }

function simpleMatches(simple, node, tag) {
  let value = text(simple).replace(/::?[\w-]+(?:\([^)]*\))?/g, '').replace(/:not\([^)]*\)/g, '');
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
    if (actual == null) return false;
    if (expected != null && (match[2] === '~=' ? !text(actual).split(/\s+/).includes(expected) : String(actual) !== expected)) return false;
  }
  value = value.replace(/\[[^\]]+\]/g, '').trim();
  return !value || value.toLowerCase() === String(tag).toLowerCase();
}

function selectorMatches(selector, node, ancestors, tag, pseudo = 'base') {
  const pseudoStates = [...text(selector).matchAll(/:(hover|focus-visible|focus|active|disabled)\b/g)].map(match => match[1] === 'focus-visible' ? 'focusVisible' : match[1]);
  if (pseudoStates.length && !pseudoStates.includes(pseudo)) return false;
  const parts = text(selector).replace(/\s*>\s*/g, ' > ').split(/\s+/).filter(Boolean).filter(x => x !== '>');
  if (!parts.length || !simpleMatches(parts.at(-1), node, tag)) return false;
  if (parts.length === 1) return true;
  let ancestorIndex = (ancestors || []).length - 1;
  for (let i = parts.length - 2; i >= 0; i -= 1) {
    let found = false;
    for (; ancestorIndex >= 0; ancestorIndex -= 1) {
      const ancestor = ancestors[ancestorIndex];
      if (simpleMatches(parts[i], ancestor, nodeTag(ancestor))) { found = true; ancestorIndex -= 1; break; }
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
  if (/max-width\s*:\s*\d+px/i.test(media)) {
    const max = Number(media.match(/max-width\s*:\s*(\d+)/i)[1]);
    const widths = { base: 1280, tablet: 820, mobile: 390 };
    return (widths[breakpoint] || 1280) <= max;
  }
  return true;
}

export function resolveCanvasStyle(project, node, { ancestors = [], breakpoint = 'base', pseudo = 'base', tagName = '' } = {}) {
  const tag = tagName || nodeTag(node);
  const matches = sourceRules(project).filter(rule => breakpointMatches(rule, breakpoint) && selectorMatches(rule.selector, node, ancestors, tag, pseudo));
  matches.sort((a, b) => specificity(a.selector) - specificity(b.selector) || Number(a.order || 0) - Number(b.order || 0));
  const style = {};
  for (const rule of matches) for (const [key, value] of Object.entries(rule.style || {})) style[key.startsWith('--') ? key : camel(key)] = value;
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
