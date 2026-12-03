// Project-wide find and replace over pages and components.
// Scopes: text (visible text/labels), props (other string props), styles (CSS
// values at every breakpoint) and names (layer names).

const TEXT_PROPS = new Set(['text', 'label', 'placeholder', 'alt', 'title', 'caption', 'value', 'html']);
const SKIP_PROPS = new Set(['definitionId', 'svg', 'src', 'propValues']);

export const FIND_SCOPES = ['text', 'props', 'styles', 'names'];

function escapeRegExp(s) { return String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }

/** Build the matcher; returns { re, error }. */
export function buildMatcher({ query = '', regex = false, matchCase = false, wholeWord = false } = {}) {
  if (!query) return { re: null, error: '' };
  try {
    let src = regex ? query : escapeRegExp(query);
    if (wholeWord) src = `\\b(?:${src})\\b`;
    const re = new RegExp(src, matchCase ? 'g' : 'gi');
    if (re.test('')) return { re: null, error: 'The pattern matches empty text.' };
    return { re, error: '' };
  } catch (e) {
    return { re: null, error: `Invalid regular expression: ${e.message}` };
  }
}

function owners(project) {
  return [
    ...(project.pages || []).map(p => ({ kind: 'page', item: p })),
    ...(project.components || []).map(c => ({ kind: 'component', item: c })),
  ];
}

function* walk(node, depth = 0) {
  if (!node) return;
  yield node;
  for (const c of node.children || []) yield* walk(c, depth + 1);
}

/** Every searchable field of a node, as { field, key, breakpoint, get, set }. */
function fields(node, scopes) {
  const out = [];
  if (scopes.has('names') && typeof node.name === 'string') out.push({ field: 'name', key: 'name', get: () => node.name, set: v => { node.name = v; } });
  for (const [key, value] of Object.entries(node.props || {})) {
    if (typeof value !== 'string' || SKIP_PROPS.has(key)) continue;
    const scope = TEXT_PROPS.has(key) ? 'text' : 'props';
    if (scopes.has(scope)) out.push({ field: scope, key, get: () => node.props[key], set: v => { node.props[key] = v; } });
  }
  if (scopes.has('styles')) {
    for (const [breakpoint, style] of Object.entries(node.style || {})) {
      for (const [key, value] of Object.entries(style || {})) {
        if (typeof value !== 'string' && typeof value !== 'number') continue;
        out.push({ field: 'styles', key, breakpoint, get: () => String(style[key]), set: v => { style[key] = v; } });
      }
    }
  }
  return out;
}

function preview(value, index, length, radius = 28) {
  const start = Math.max(0, index - radius), end = Math.min(value.length, index + length + radius);
  return {
    before: (start > 0 ? '…' : '') + value.slice(start, index),
    match: value.slice(index, index + length),
    after: value.slice(index + length, end) + (end < value.length ? '…' : ''),
  };
}

/**
 * Find matches. Returns { matches, error, truncated }.
 * Each match: { id, ownerKind, ownerId, ownerName, nodeId, nodeName, nodeType, field, key, breakpoint, count, preview }.
 */
export function findInProject(project, options = {}) {
  const { re, error } = buildMatcher(options);
  if (!re) return { matches: [], error, truncated: false, total: 0 };
  const scopes = new Set(options.scopes?.length ? options.scopes : ['text']);
  const limit = options.limit ?? 500;
  const matches = [];
  let total = 0, truncated = false;
  for (const { kind, item } of owners(project)) {
    if (options.ownerId && item.id !== options.ownerId) continue;
    for (const node of walk(item.root)) {
      for (const f of fields(node, scopes)) {
        const value = f.get();
        re.lastIndex = 0;
        const hits = [...value.matchAll(re)];
        if (!hits.length) continue;
        total += hits.length;
        if (matches.length >= limit) { truncated = true; continue; }
        const first = hits[0];
        matches.push({
          id: `${item.id}:${node.id}:${f.field}:${f.breakpoint || ''}:${f.key}`,
          ownerKind: kind, ownerId: item.id, ownerName: item.name || item.id,
          nodeId: node.id, nodeName: node.name || node.type, nodeType: node.type,
          field: f.field, key: f.key, breakpoint: f.breakpoint || '',
          count: hits.length, preview: preview(value, first.index, first[0].length),
        });
      }
    }
  }
  return { matches, error: '', truncated, total };
}

/** Replace in the given match ids (or all matches when ids is omitted). Returns replacement count. */
export function replaceInProject(project, options = {}, ids = null) {
  const { re } = buildMatcher(options);
  if (!re) return 0;
  const scopes = new Set(options.scopes?.length ? options.scopes : ['text']);
  const wanted = ids ? new Set(ids) : null;
  const replacement = String(options.replacement ?? '');
  let n = 0;
  for (const { item } of owners(project)) {
    if (options.ownerId && item.id !== options.ownerId) continue;
    for (const node of walk(item.root)) {
      for (const f of fields(node, scopes)) {
        if (wanted && !wanted.has(`${item.id}:${node.id}:${f.field}:${f.breakpoint || ''}:${f.key}`)) continue;
        const value = f.get();
        re.lastIndex = 0;
        const hits = value.match(re);
        if (!hits) continue;
        re.lastIndex = 0;
        // Regex mode supports $1 group references; literal mode inserts the text as typed.
        const next = options.regex ? value.replace(re, replacement) : value.replace(re, () => replacement);
        if (next === value) continue;
        f.set(next);
        n += hits.length;
      }
    }
  }
  return n;
}
