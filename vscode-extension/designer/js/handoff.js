// Dev handoff: "ready for dev" marks with a snapshot of the marked subtree,
// change detection against that snapshot, and inspect specs for a node.
// Pure functions over the project model; the editor renders the UI.

import { nodeTailwind } from './tailwind.js';

const kebab = k => String(k).startsWith('--') ? k : String(k).replace(/[A-Z]/g, m => `-${m.toLowerCase()}`);
const slug = v => String(v || 'node').replace(/[^A-Za-z0-9_-]/g, '-');
const clone = v => (v == null ? v : JSON.parse(JSON.stringify(v)));
const COLOR_RE = /#(?:[0-9a-f]{8}|[0-9a-f]{6}|[0-9a-f]{3,4})\b|rgba?\([^)]*\)|hsla?\([^)]*\)/gi;
const TRACKED = ['name', 'type', 'props', 'style', 'bindings', 'actions', 'visibilityCondition', 'cssStates', 'states', 'variant'];

export const HANDOFF_STATUS = { ready: 'Ready for dev', changed: 'Changed since ready', removed: 'Removed since ready', none: 'Not marked' };

export function ensureHandoff(project) {
  project.handoff ||= {};
  project.handoff.marks ||= [];
  return project.handoff;
}

function owners(project) {
  return [...(project.pages || []).map(item => ({ kind: 'page', item })), ...(project.components || []).map(item => ({ kind: 'component', item }))];
}
function findIn(node, id) {
  if (!node) return null;
  if (node.id === id) return node;
  for (const c of node.children || []) { const hit = findIn(c, id); if (hit) return hit; }
  return null;
}
/** A comparable copy of a subtree: only fields a developer implements. */
export function snapshotNode(node) {
  const out = { id: node.id };
  for (const k of TRACKED) if (node[k] !== undefined && node[k] !== null && node[k] !== '') out[k] = clone(node[k]);
  out.children = (node.children || []).map(snapshotNode);
  return out;
}
function locate(project, nodeId, ownerId = '') {
  for (const o of owners(project)) {
    if (ownerId && o.item.id !== ownerId) continue;
    const node = findIn(o.item.root, nodeId);
    if (node) return { owner: o.item, kind: o.kind, node };
  }
  return null;
}

export function markReady(project, nodeId, { note = '', ownerId = '', at = new Date().toISOString() } = {}) {
  const hit = locate(project, nodeId, ownerId);
  if (!hit) throw new Error('Element not found.');
  const h = ensureHandoff(project);
  const existing = h.marks.find(m => m.nodeId === nodeId);
  const mark = { id: existing?.id || `handoff-${slug(nodeId)}`, nodeId, ownerId: hit.owner.id, ownerKind: hit.kind, note: String(note || existing?.note || ''), markedAt: at, snapshot: snapshotNode(hit.node) };
  if (existing) Object.assign(existing, mark); else h.marks.push(mark);
  return mark;
}
export function clearMark(project, nodeId) {
  const h = ensureHandoff(project), i = h.marks.findIndex(m => m.nodeId === nodeId);
  if (i >= 0) h.marks.splice(i, 1);
  return i >= 0;
}
export function markFor(project, nodeId) { return (project.handoff?.marks || []).find(m => m.nodeId === nodeId) || null; }
/** The closest marked ancestor-or-self of a node (marks cover their whole subtree). */
export function coveringMark(project, ownerRoot, nodeId) {
  const marks = project.handoff?.marks || [];
  if (!marks.length) return null;
  const path = [];
  const walk = (n) => { path.push(n.id); if (n.id === nodeId) return true; for (const c of n.children || []) if (walk(c)) return true; path.pop(); return false; };
  if (!walk(ownerRoot)) return null;
  for (let i = path.length - 1; i >= 0; i--) { const m = marks.find(x => x.nodeId === path[i]); if (m) return m; }
  return null;
}

function flatten(prefix, value, out) {
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    for (const [k, v] of Object.entries(value)) flatten(prefix ? `${prefix}.${k}` : k, v, out);
  } else if (value !== undefined && value !== null && value !== '') out[prefix] = Array.isArray(value) ? JSON.stringify(value) : String(value);
  return out;
}
function fieldsOf(snap) {
  const out = {};
  for (const k of TRACKED) if (snap[k] !== undefined) {
    if (k === 'actions' || k === 'states') out[k] = JSON.stringify((snap[k] || []).map(({ id, ...rest }) => rest));
    else flatten(k, snap[k], out);
  }
  return out;
}
function index(snap, parent = '', at = 0, map = new Map()) {
  map.set(snap.id, { snap, parent, at });
  (snap.children || []).forEach((c, i) => index(c, snap.id, i, map));
  return map;
}

/** Changes from `before` to `after` (both snapshots). */
export function diffSnapshots(before, after) {
  const a = before ? index(before) : new Map(), b = after ? index(after) : new Map(), changes = [];
  for (const [id, cur] of b) {
    const prev = a.get(id);
    const name = cur.snap.name || cur.snap.type || id;
    if (!prev) { changes.push({ kind: 'added', nodeId: id, name, type: cur.snap.type, fields: [] }); continue; }
    const fa = fieldsOf(prev.snap), fb = fieldsOf(cur.snap), fields = [];
    for (const key of new Set([...Object.keys(fa), ...Object.keys(fb)])) if (fa[key] !== fb[key]) fields.push({ path: key, before: fa[key] ?? '', after: fb[key] ?? '' });
    fields.sort((x, y) => x.path.localeCompare(y.path));
    if (prev.parent !== cur.parent) fields.push({ path: 'parent', before: a.get(prev.parent)?.snap.name || prev.parent, after: b.get(cur.parent)?.snap.name || cur.parent });
    else if (prev.at !== cur.at) fields.push({ path: 'order', before: String(prev.at + 1), after: String(cur.at + 1) });
    if (fields.length) changes.push({ kind: 'changed', nodeId: id, name, type: cur.snap.type, fields });
  }
  for (const [id, prev] of a) if (!b.has(id)) changes.push({ kind: 'removed', nodeId: id, name: prev.snap.name || prev.snap.type || id, type: prev.snap.type, fields: [] });
  return changes;
}

/** Status and change list for one mark. */
export function markStatus(project, mark) {
  const hit = locate(project, mark.nodeId, mark.ownerId);
  if (!hit) return { status: 'removed', changes: [], node: null, owner: null };
  const changes = diffSnapshots(mark.snapshot, snapshotNode(hit.node));
  return { status: changes.length ? 'changed' : 'ready', changes, node: hit.node, owner: hit.owner };
}

/** Every mark with its live status, grouped by owner order. */
export function handoffSummary(project) {
  const order = new Map(owners(project).map((o, i) => [o.item.id, i]));
  return (project.handoff?.marks || []).map(mark => {
    const s = markStatus(project, mark);
    const owner = owners(project).find(o => o.item.id === mark.ownerId)?.item;
    return { mark, ...s, ownerName: owner?.name || '(deleted)', nodeName: s.node?.name || mark.snapshot?.name || mark.nodeId };
  }).sort((x, y) => (order.get(x.mark.ownerId) ?? 1e9) - (order.get(y.mark.ownerId) ?? 1e9));
}

/** Node ids changed or added inside marked subtrees (for canvas highlighting). */
export function changedNodeIds(project) {
  const ids = new Set();
  for (const mark of project.handoff?.marks || []) for (const c of markStatus(project, mark).changes) if (c.kind !== 'removed') ids.add(c.nodeId);
  return ids;
}

function tokenMap(project) {
  const t = project?.theme, tokens = t?.themes?.[t?.active]?.tokens || {};
  return Object.fromEntries(Object.entries(tokens).map(([k, v]) => [String(k).replace(/^--/, ''), String(v)]));
}
/** Resolve var(--x) against the active theme (one level of fallbacks). */
export function resolveTokens(value, tokens) {
  return String(value ?? '').replace(/var\(--([\w-]+)(?:\s*,\s*([^)]*))?\)/g, (m, name, fallback) => tokens[name] ?? fallback ?? m);
}

/** Inspect specs for one node at a breakpoint. */
export function nodeSpec(project, node, { breakpoint = 'base' } = {}) {
  const tokens = tokenMap(project), byValue = new Map(Object.entries(tokens).map(([k, v]) => [v.trim().toLowerCase(), k]));
  const base = node.style?.base || {}, over = breakpoint !== 'base' ? node.style?.[breakpoint] || {} : {};
  const effective = { ...base, ...over };
  const usedTokens = [];
  for (const [key, value] of Object.entries(effective)) {
    for (const m of String(value).matchAll(/var\(--([\w-]+)/g)) usedTokens.push({ key, token: m[1], value: tokens[m[1]] ?? '(not defined)' });
  }
  const colors = [];
  for (const [key, value] of Object.entries(effective)) {
    const resolved = resolveTokens(value, tokens);
    for (const c of resolved.match(COLOR_RE) || []) {
      const viaVar = /var\(--([\w-]+)/.exec(String(value))?.[1];
      colors.push({ key, value: c, token: (viaVar && tokens[viaVar] && resolveTokens(tokens[viaVar], tokens).toLowerCase().includes(c.toLowerCase()) ? viaVar : byValue.get(c.toLowerCase())) || '' });
    }
  }
  const cls = `.ui-${slug(node.id)}`;
  const block = (style, indent = '') => Object.entries(style).filter(([, v]) => v !== '' && v != null).map(([k, v]) => `${indent}  ${kebab(k)}: ${v};`).join('\n');
  let css = Object.keys(base).length ? `${cls} {\n${block(base)}\n}` : `${cls} {}`;
  for (const bp of project.settings?.breakpoints || []) {
    if (bp.id === 'base') continue;
    const s = node.style?.[bp.id];
    if (s && Object.keys(s).length) css += `\n\n/* ${bp.label || bp.id} */\n@media (max-width: ${bp.width}px) {\n  ${cls} {\n${block(s, '  ')}\n  }\n}`;
  }
  for (const [state, style] of Object.entries(node.cssStates || {})) if (style && Object.keys(style).length) css += `\n\n${cls}:${kebab(state)} {\n${block(style)}\n}`;
  const tw = nodeTailwind(node.style || {});
  return {
    id: node.id, name: node.name || node.type, type: node.type,
    text: typeof node.props?.text === 'string' ? node.props.text : '',
    effective, usedTokens, colors, css, tailwind: tw.className, tailwindInline: tw.inline,
    overrides: Object.keys(over),
  };
}
