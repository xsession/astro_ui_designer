// Shared agent operations (browser + Node). Compact, forgiving designer operations for LLM agents (e.g. a ~27B Qwen
// served by LM Studio / Ollama / llama.cpp / vLLM). Pure functions over a
// project object; the MCP server handles files, backups and the protocol.
//
// Design rules for small-context models:
//  - few tools, flat arguments, short text results (no JSON dumps)
//  - accept common argument aliases and loosely typed values
//  - errors say what is valid and suggest the closest match
import { COMPONENTS } from './registry.js';
import { createNode, findProjectNode, findParent, allNodes, makeId, deepClone } from './model.js';
import { createPageEntity, updatePageEntity, deletePageEntity } from './project-pages.js';
import { validateProject } from './validator.js';
import { NATIVE_EVENTS, PAGE_EVENTS, normalizeEventName, customEventTrigger, eventCatalog } from './page-events.js';
import { createSimulationSession, dispatchSimulationEvent, simulationNodeView } from './simulation.js';

export const MAX_TEXT = Number((typeof process !== 'undefined' && process.env?.AUD_MCP_MAX_CHARS) || 6000);
const ACTION_TYPES = ['navigate', 'previous', 'emit', 'setState', 'toggleState', 'setText', 'show', 'hide', 'toggleClass', 'scrollTo', 'submit', 'openOverlay', 'closeOverlay', 'toggleOverlay', 'openUrl'];
const TEXT_TYPES = new Set(['heading', 'text', 'button', 'link', 'label', 'badge', 'option']);

export class ToolError extends Error {}
const fail = msg => { throw new ToolError(msg); };

function distance(a, b) {
  a = String(a).toLowerCase(); b = String(b).toLowerCase();
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return d[a.length][b.length];
}
export function closest(value, options, n = 3) {
  const v = String(value || '').toLowerCase();
  return [...options].map(o => ({ o, s: o.toLowerCase().startsWith(v) || v.startsWith(o.toLowerCase()) ? 0 : o.toLowerCase().includes(v) ? 1 : distance(v, o) + 2 })).sort((a, b) => a.s - b.s).slice(0, n).map(x => x.o);
}
export function clip(text, max = MAX_TEXT) { const s = String(text); return s.length > max ? `${s.slice(0, max)}\n… (${s.length - max} more chars; narrow the request, e.g. outline with page/node/depth)` : s; }

const camel = k => String(k).trim().replace(/-([a-z])/g, (_, c) => c.toUpperCase());
function objectArg(v, label) {
  if (v == null || v === '') return {};
  if (typeof v === 'object' && !Array.isArray(v)) return v;
  if (typeof v === 'string') {
    const s = v.trim();
    try { const o = JSON.parse(s); if (o && typeof o === 'object' && !Array.isArray(o)) return o; } catch { /* css-ish text */ }
    const out = {};
    for (const part of s.split(/[;\n]/)) { const i = part.indexOf(':') >= 0 ? part.indexOf(':') : part.indexOf('='); if (i > 0) out[part.slice(0, i).trim()] = part.slice(i + 1).trim(); }
    if (Object.keys(out).length) return out;
  }
  fail(`${label} must be an object like {"color":"#333"} or text like "color: #333; padding: 8px".`);
}
const styleArg = v => Object.fromEntries(Object.entries(objectArg(v, 'style')).map(([k, val]) => [camel(k), String(val)]));
const pick = (a, ...keys) => { for (const k of keys) if (a?.[k] != null && a[k] !== '') return a[k]; return undefined; };

/** Normalise loosely-typed tool arguments from small models. */
export function normalizeArgs(args = {}) {
  if (typeof args === 'string') { try { args = JSON.parse(args); } catch { args = {}; } }
  const a = { ...args };
  a.id = pick(args, 'id', 'node', 'nodeId', 'node_id', 'target_id', 'element');
  a.parent = pick(args, 'parent', 'parentId', 'parent_id', 'into', 'in');
  a.page = pick(args, 'page', 'pageId', 'page_id', 'route');
  a.type = pick(args, 'type', 'component', 'kind');
  return a;
}

function pageOf(project, ref) {
  const pages = project.pages || [];
  if (ref == null || ref === '') return pages[0] || fail('Project has no pages.');
  const s = String(ref).trim(), l = s.toLowerCase();
  const hit = pages.find(p => p.id === s || p.route === s || p.route === `/${s.replace(/^\//, '')}` || String(p.name).toLowerCase() === l || p.root?.id === s);
  if (hit) return hit;
  fail(`Unknown page "${s}". Pages: ${pages.map(p => `${p.name} (${p.route})`).join(', ')}.`);
}
function nodeHit(project, ref, refs = {}) {
  let id = String(ref ?? '').trim();
  if (!id) fail('Missing node id. Call outline to see ids.');
  if (id.startsWith('$')) id = refs[id.slice(1)] || fail(`Unknown reference ${id}; define it earlier in the batch with "as".`);
  const hit = findProjectNode(project, id);
  if (hit) return hit;
  const page = (project.pages || []).find(p => p.id === id || p.route === id || String(p.name).toLowerCase() === id.toLowerCase());
  if (page) return { node: page.root, root: page.root, owner: page, kind: 'page' };
  const all = (project.pages || []).flatMap(p => allNodes(p.root));
  const byName = all.find(n => String(n.name).toLowerCase() === id.toLowerCase());
  if (byName) return findProjectNode(project, byName.id);
  fail(`Unknown node "${id}". Did you mean: ${closest(id, all.flatMap(n => [n.id, n.name])).join(', ')}? Call outline for the full list.`);
}
function componentType(t) {
  const want = String(t || '').trim();
  const types = Object.keys(COMPONENTS).filter(k => k !== 'page');
  const hit = types.find(k => k.toLowerCase() === want.toLowerCase());
  if (hit) return hit;
  const alias = { div: 'container', box: 'container', p: 'text', paragraph: 'text', h1: 'heading', h2: 'heading', h3: 'heading', title: 'heading', a: 'link', img: 'image', picture: 'image', btn: 'button', hr: 'divider', ul: 'list', textbox: 'input', field: 'input' }[want.toLowerCase()];
  if (alias && COMPONENTS[alias]) return alias;
  fail(`Unknown component type "${want}". Closest: ${closest(want, types).join(', ')}. Call catalog for all types.`);
}
const short = v => { const s = String(v ?? '').replace(/\s+/g, ' ').trim(); return s.length > 40 ? `${s.slice(0, 37)}…` : s; };
const line = n => `${n.id} ${n.type}${n.name ? ` "${short(n.name)}"` : ''}${TEXT_TYPES.has(n.type) && n.props?.text ? ` text="${short(n.props.text)}"` : ''}${(n.actions || []).length ? ` [${n.actions.length} action${n.actions.length === 1 ? '' : 's'}]` : ''}`;

// ---------------------------------------------------------------- read tools
export function catalog() {
  const rows = Object.entries(COMPONENTS).filter(([k]) => k !== 'page').map(([k, s]) => `${k}${s.acceptsChildren ? '*' : ''}(${Object.keys(s.defaultProps || {}).slice(0, 5).join(',')})`);
  return `Component types (* = can contain children):\n${rows.join(' ')}\n\nwire.when: ${NATIVE_EVENTS.join(', ')}, pageEnter, pageLeave, on:<event-name>\nwire.do: ${ACTION_TYPES.join(', ')}\nTemplates in values: {{state.x}} {{event.x}} {{query.x}}`;
}

export function outline(project, { page, id, depth = 8 } = {}) {
  const startHit = id ? nodeHit(project, id) : null;
  const pages = startHit ? [startHit.owner] : page ? [pageOf(project, page)] : project.pages || [];
  const out = [];
  for (const pg of pages) {
    out.push(`# page ${pg.name} route=${pg.route || '/'} id=${pg.id}${(pg.root.actions || []).length ? ` [${pg.root.actions.length} page actions]` : ''}`);
    const walk = (n, d) => { if (d > Number(depth || 8)) return; out.push(`${'  '.repeat(d)}${line(n)}`); for (const c of n.children || []) walk(c, d + 1); };
    walk(startHit ? startHit.node : pg.root, 0);
  }
  return clip(out.join('\n'));
}

export function inspect(project, args) {
  const a = normalizeArgs(args), { node, owner } = nodeHit(project, a.id);
  const style = Object.entries(node.style?.base || {}).map(([k, v]) => `${k}: ${v}`).join('; ');
  const props = Object.entries(node.props || {}).filter(([, v]) => v !== '' && v != null && v !== false).map(([k, v]) => `${k}=${JSON.stringify(v)}`).join(' ');
  const acts = (node.actions || []).map((x, i) => `  ${i + 1}. when ${x.event || 'click'} → ${x.type}${x.target ? ` target=${x.target}` : ''}${x.value ? ` value=${JSON.stringify(x.value)}` : ''}${x.payload ? ` payload=${JSON.stringify(x.payload)}` : ''}${x.deliver && x.deliver !== 'here' ? ` deliver=${x.deliver}` : ''}`).join('\n');
  return clip(`${line(node)} on page ${owner.name}\nprops: ${props || '-'}\nstyle: ${style || '-'}\nchildren: ${(node.children || []).length}${acts ? `\nactions:\n${acts}` : ''}`);
}

export function check(project) {
  const issues = validateProject(project);
  const rank = { error: 0, warning: 1, info: 2 };
  issues.sort((a, b) => (rank[a.severity] ?? 3) - (rank[b.severity] ?? 3));
  const counts = issues.reduce((m, i) => (m[i.severity] = (m[i.severity] || 0) + 1, m), {});
  const top = issues.filter(i => i.severity !== 'info').slice(0, 15).map(i => `${i.severity.toUpperCase()} ${i.code}${i.nodeId ? ` @${i.nodeId}` : ''}: ${i.message}`);
  return `${counts.error || 0} errors, ${counts.warning || 0} warnings, ${counts.info || 0} info${top.length ? `\n${top.join('\n')}` : '\nNo errors or warnings.'}`;
}

export function events(project) {
  const cat = eventCatalog(project);
  const ev = cat.events.map(e => `event "${e.name}": emitted by ${e.emitters.map(x => `${x.pageName}/${x.nodeName}(${x.deliver})`).join(', ') || 'nothing'}; heard by ${e.listeners.map(x => `${x.pageName}/${x.nodeName}→${x.type}`).join(', ') || 'nobody'}`);
  const nav = cat.navigations.map(n => `nav ${n.pageName}/${n.nodeName} --${n.trigger}--> ${n.external ? n.toRoute : n.toRoute || '?'}`);
  const hooks = cat.lifecycle.map(h => `hook ${h.pageName}/${h.nodeName} ${h.event} → ${h.type}`);
  return clip([...ev, ...nav, ...hooks].join('\n') || 'No events, navigations or page hooks yet.');
}

// --------------------------------------------------------------- write tools
export function addNode(project, args, refs = {}) {
  const a = normalizeArgs(args);
  const type = componentType(a.type);
  const parentHit = a.parent != null ? nodeHit(project, a.parent, refs) : { node: pageOf(project, a.page).root };
  const parent = parentHit.node;
  if (!COMPONENTS[parent.type]?.acceptsChildren) {
    const host = findParent(parentHit.root || parent, parent.id);
    fail(`${parent.id} (${parent.type}) cannot contain children.${host ? ` Use its parent ${host.id} (${host.type}) instead.` : ''}`);
  }
  const props = objectArg(a.props, 'props');
  if (a.text != null) props.text = String(a.text);
  if (a.href != null) props.href = String(a.href);
  if (a.src != null) props.src = String(a.src);
  if (type === 'heading' && a.level != null) props.level = String(a.level);
  const node = createNode(type, { name: a.name || undefined, props, style: Object.keys(styleArg(a.style)).length ? { base: styleArg(a.style) } : {} });
  const at = a.index == null ? parent.children.length : Math.max(0, Math.min(parent.children.length, Number(a.index)));
  parent.children.splice(at, 0, node);
  if (a.as) refs[String(a.as).replace(/^\$/, '')] = node.id;
  return { id: node.id, text: `added ${line(node)} into ${parent.id}${a.as ? ` (ref $${String(a.as).replace(/^\$/, '')})` : ''}` };
}

export function updateNode(project, args, refs = {}) {
  const a = normalizeArgs(args), { node } = nodeHit(project, a.id, refs);
  if (a.name != null) node.name = String(a.name);
  node.props = { ...node.props, ...objectArg(a.props, 'props') };
  if (a.text != null) node.props.text = String(a.text);
  if (a.href != null) node.props.href = String(a.href);
  if (a.src != null) node.props.src = String(a.src);
  const bp = String(a.breakpoint || 'base');
  if (Object.hasOwn(Object.prototype, bp)) fail(`Invalid breakpoint "${bp}".`);
  const st = styleArg(a.style);
  if (Object.keys(st).length) { node.style ??= {}; node.style[bp] = { ...(node.style[bp] || {}) }; for (const [k, v] of Object.entries(st)) { if (v === '' || v === 'unset') delete node.style[bp][k]; else node.style[bp][k] = v; } }
  return { id: node.id, text: `updated ${line(node)}` };
}

export function removeNode(project, args, refs = {}) {
  const a = normalizeArgs(args), hit = nodeHit(project, a.id, refs);
  if (hit.node === hit.root) fail('Cannot remove a page root; use page op=delete.');
  const parent = findParent(hit.root, hit.node.id);
  parent.children = parent.children.filter(c => c.id !== hit.node.id);
  return { id: hit.node.id, text: `removed ${hit.node.id} (${allNodes(hit.node).length} node${allNodes(hit.node).length === 1 ? '' : 's'})` };
}

export function moveNode(project, args, refs = {}) {
  const a = normalizeArgs(args), hit = nodeHit(project, a.id, refs), dest = nodeHit(project, a.parent, refs).node;
  if (!COMPONENTS[dest.type]?.acceptsChildren) fail(`${dest.id} (${dest.type}) cannot contain children.`);
  if (allNodes(hit.node).some(n => n.id === dest.id)) fail('Cannot move a node inside itself.');
  const parent = findParent(hit.root, hit.node.id);
  parent.children = parent.children.filter(c => c.id !== hit.node.id);
  const at = a.index == null ? dest.children.length : Math.max(0, Math.min(dest.children.length, Number(a.index)));
  dest.children.splice(at, 0, hit.node);
  return { id: hit.node.id, text: `moved ${hit.node.id} into ${dest.id} at ${at}` };
}

export function wire(project, args, refs = {}) {
  const a = normalizeArgs(args), { node } = nodeHit(project, a.id, refs);
  let when = String(pick(args, 'when', 'event', 'trigger') || 'click').trim();
  if (/^on[:\s]/i.test(when) && !NATIVE_EVENTS.includes(when)) when = customEventTrigger(when.replace(/^on[:\s]+/i, ''));
  else if (!NATIVE_EVENTS.includes(when) && !PAGE_EVENTS.includes(when)) {
    const pageEv = { enter: 'pageEnter', load: 'pageEnter', pageenter: 'pageEnter', leave: 'pageLeave', unload: 'pageLeave', pageleave: 'pageLeave' }[when.toLowerCase()];
    if (pageEv) when = pageEv; else fail(`Unknown "when": ${when}. Use ${NATIVE_EVENTS.join('|')}|pageEnter|pageLeave|on:<event-name>.`);
  }
  const type = String(pick(args, 'do', 'action', 'type_') || '').trim() || fail(`Missing "do". One of: ${ACTION_TYPES.join(', ')}.`);
  if (!ACTION_TYPES.includes(type)) fail(`Unknown "do": ${type}. Closest: ${closest(type, ACTION_TYPES).join(', ')}.`);
  const action = { id: makeId('act'), event: when, type, target: '', value: pick(args, 'value') != null ? String(pick(args, 'value')) : '', condition: String(pick(args, 'condition', 'if') || '') };
  if (type === 'navigate') {
    const to = pick(args, 'to', 'page', 'route');
    if (to != null && !/^https?:/i.test(String(to))) { const pg = pageOf(project, String(to).replace(/[?#].*$/, '')); action.target = pg.id; const q = String(to).match(/[?#].*$/)?.[0] || ''; if (q) action.value = q; }
    else if (to != null) action.value = String(to);
  } else if (type === 'emit') {
    action.value = normalizeEventName(pick(args, 'event_name', 'name', 'value')) || fail('emit needs an event name in "value".');
    action.payload = typeof args.payload === 'object' ? Object.entries(args.payload).map(([k, v]) => `${k}=${v}`).join('; ') : String(args.payload || '');
    action.deliver = ['here', 'next', 'both'].includes(args.deliver) ? args.deliver : 'here';
  } else if (pick(args, 'target') != null) {
    action.target = nodeHit(project, pick(args, 'target'), refs).node.id;
  }
  if (type === 'setState' && !/=/.test(action.value)) fail('setState value must look like "name=value", e.g. "count=1" or "user={{event.name}}".');
  node.actions ??= [];
  node.actions.push(action);
  return { id: node.id, text: `wired ${node.id}: when ${when} → ${type}${action.target ? ` ${action.target}` : ''}${action.value ? ` ${JSON.stringify(action.value)}` : ''}${action.deliver && action.deliver !== 'here' ? ` deliver=${action.deliver}` : ''}` };
}

export function pageOp(project, args) {
  const a = normalizeArgs(args), op = String(a.op || a.action || 'list').toLowerCase();
  if (op === 'list') return { text: (project.pages || []).map(p => `${p.id} "${p.name}" route=${p.route || '/'} root=${p.root.id} nodes=${allNodes(p.root).length}`).join('\n') };
  if (op === 'create') { const p = createPageEntity(project, { name: a.name || 'New Page', route: a.route && String(a.route).startsWith('/') ? a.route : a.route ? `/${a.route}` : '' }); return { id: p.id, text: `created page ${p.id} "${p.name}" route=${p.route} root=${p.root.id}` }; }
  const pg = pageOf(project, a.page ?? a.id ?? a.name);
  if (op === 'rename' || op === 'update') { updatePageEntity(project, pg.id, { name: a.new_name || a.name || pg.name, route: a.new_route || (a.route !== pg.route ? a.route : undefined) || pg.route }); return { id: pg.id, text: `page ${pg.id} is now "${pg.name}" route=${pg.route}` }; }
  if (op === 'delete') { const r = deletePageEntity(project, pg.id); if (!r.ok) fail(r.reason === 'last-page' ? 'Cannot delete the last page.' : `Cannot delete: ${r.reason}`); return { id: pg.id, text: `deleted page ${pg.name}` }; }
  fail(`Unknown page op "${op}". Use list|create|rename|delete.`);
}

export function setVariable(project, args) {
  const name = String(args?.name || '').trim() || fail('variable needs a name.');
  project.variables ??= [];
  let v = project.variables.find(x => x.name === name);
  let initial = args.initial ?? args.value ?? '';
  if (initial === 'true' || initial === 'false') initial = initial === 'true'; else if (initial !== '' && !Number.isNaN(Number(initial))) initial = Number(initial);
  if (!v) { v = { id: makeId('var'), name, type: typeof initial === 'number' ? 'number' : typeof initial === 'boolean' ? 'boolean' : 'string', initial, persist: 'session' }; project.variables.push(v); }
  else v.initial = initial;
  return { text: `state.${name} = ${JSON.stringify(initial)} (shared across pages)` };
}

const BATCH_OPS = { add: addNode, update: updateNode, remove: removeNode, move: moveNode, wire };
/** Run many write ops in one call; "as" names a created node, "$name" refers to it later. */
export function batch(project, args, { defaultAdd } = {}) {
  const ops = Array.isArray(args?.ops) ? args.ops : typeof args?.ops === 'string' ? JSON.parse(args.ops) : fail('batch needs "ops": [{"op":"add",...}, ...].');
  if (!ops.length) fail('batch "ops" is empty.');
  if (ops.length > 60) fail('batch is limited to 60 ops per call.');
  const refs = Object.create(null), lines = [];
  ops.forEach((raw, i) => {
    const op = String(raw.op || raw.tool || raw.action || '').toLowerCase();
    if (!Object.hasOwn(BATCH_OPS, op)) fail(`op ${i + 1}: unknown op "${op}". Use add|update|remove|move|wire.`);
    const target = op === 'add' && defaultAdd ? normalizeArgs(raw) : null;
    const input = target && !target.page && !target.parent ? { ...raw, ...defaultAdd } : raw;
    try { lines.push(BATCH_OPS[op](project, input, refs).text); } catch (e) { throw new ToolError(`op ${i + 1} (${op}) failed: ${e.message} — nothing was saved.`); }
  });
  return { text: `${ops.length} ops applied:\n${lines.join('\n')}${Object.keys(refs).length ? `\nrefs: ${Object.entries(refs).map(([k, v]) => `$${k}=${v}`).join(' ')}` : ''}` };
}

// --------------------------------------------------------------- simulation
export function simulate(project, args = {}) {
  const start = pageOf(project, args.page);
  const session = createSimulationSession(project, { pageId: start.id });
  const out = [`start ${start.name} (${start.route})`];
  const steps = Array.isArray(args.steps) ? args.steps : typeof args.steps === 'string' ? JSON.parse(args.steps) : [];
  for (const step of steps.slice(0, 30)) {
    const ev = ['click', 'input', 'change', 'submit', 'focus', 'blur'].find(k => step[k] != null) || 'click';
    const id = nodeHit(project, step[ev] ?? step.id).node.id;
    const r = dispatchSimulationEvent(project, session, id, ev, step.value != null ? { value: step.value } : {});
    out.push(`${ev} ${id} → page ${session.route}${r.actions ? ` (${r.actions} action${r.actions === 1 ? '' : 's'})` : ''}`);
  }
  const cur = (project.pages || []).find(p => p.id === session.pageId);
  const texts = cur ? allNodes(cur.root).filter(n => session.nodeOverrides?.[n.id]?.props?.text != null).map(n => `${n.id}="${short(simulationNodeView(n, session).props.text)}"`) : [];
  const evlog = session.events.filter(e => ['emit', 'navigate', 'page-event', 'event-delivered', 'state-set', 'navigation-miss', 'unsupported-action'].includes(e.type)).slice(-12).map(e => `${e.type}${e.name ? ` ${e.name}` : ''}${e.route ? ` ${e.route}` : ''}${e.listeners != null ? ` listeners=${e.listeners}` : ''}`);
  return clip(`${out.join('\n')}\nnow on ${cur?.name || '?'} (${session.route})\nstate ${JSON.stringify(session.state)}${texts.length ? `\nchanged text: ${texts.join(' ')}` : ''}\nlog: ${evlog.join(' | ') || '-'}`);
}

export const TOOL_NAMES = ['catalog', 'outline', 'inspect', 'page', 'add', 'update', 'remove', 'move', 'wire', 'variable', 'batch', 'events', 'check', 'simulate', 'export', 'undo'];
export { deepClone };
