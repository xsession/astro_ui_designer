// Cross-page event model shared by the simulator, the exported runtime, the
// editor and the validator.
//
//   Listen:    action.event = 'on:<name>' | 'pageEnter' | 'pageLeave' | native ('click', …)
//   Emit:      { type:'emit', value:'<name>', payload:'k=v; k2={{state.x}}', deliver:'here'|'next'|'both' }
//   Navigate:  { type:'navigate', target:'<pageId>', value:'?tab=2' }   (or value:'/route' / URL)
//
// Listener actions can read {{event.<key>}} (payload, plus from/route on page
// events) and {{query.<key>}} (URL query of the current page).

export const PAGE_EVENTS = Object.freeze(['pageEnter', 'pageLeave']);
export const NATIVE_EVENTS = Object.freeze(['click', 'input', 'change', 'submit', 'focus', 'blur', 'mouseenter', 'mouseleave']);
export const DELIVERY_MODES = Object.freeze([
  { id: 'here', label: 'This page' },
  { id: 'next', label: 'Next page (after navigation)' },
  { id: 'both', label: 'This page and next page' },
]);
const CUSTOM = 'on:';
export const MAX_EVENT_DEPTH = 8;

export function isCustomEvent(ev) { return String(ev || '').startsWith(CUSTOM) && String(ev).length > CUSTOM.length; }
export function customEventName(ev) { return isCustomEvent(ev) ? String(ev).slice(CUSTOM.length).trim() : ''; }
export function customEventTrigger(name) { return `${CUSTOM}${normalizeEventName(name)}`; }
export function normalizeEventName(name) { return String(name || '').trim().replace(/\s+/g, '-').replace(/[^\w:.-]/g, '').slice(0, 80); }
export function deliveryOf(action) { const d = String(action?.deliver || 'here'); return ['here', 'next', 'both'].includes(d) ? d : 'here'; }

/** "a=1; b={{state.x}}" or JSON object text → plain object (values unresolved). */
export function parsePayload(text) {
  if (text && typeof text === 'object') return { ...text };
  const s = String(text ?? '').trim();
  if (!s) return {};
  if (s.startsWith('{')) { try { const v = JSON.parse(s); return v && typeof v === 'object' && !Array.isArray(v) ? v : { value: v }; } catch { /* fall through */ } }
  const out = {};
  for (const part of s.split(/[;\n]/)) {
    const i = part.indexOf('=');
    if (i < 1) { if (part.trim()) out.value = part.trim(); continue; }
    out[part.slice(0, i).trim()] = part.slice(i + 1).trim();
  }
  return out;
}

/** Resolve each payload value with `resolve(text)` (e.g. {{state.x}} interpolation). */
export function resolvePayload(payload, resolve) {
  const out = {};
  for (const [k, v] of Object.entries(parsePayload(payload))) out[k] = typeof v === 'string' && resolve ? resolve(v) : v;
  return out;
}

export function parseQuery(search = '') {
  const s = String(search || '').replace(/^[^?]*\?/, '');
  const out = {};
  if (!s) return out;
  for (const part of s.split('&')) { if (!part) continue; const [k, v = ''] = part.split('='); try { out[decodeURIComponent(k)] = decodeURIComponent(v.replace(/\+/g, ' ')); } catch { out[k] = v; } }
  return out;
}

function pageById(project, id) { return (project?.pages || []).find(p => p.id === id) || null; }

/** URL a navigate action leads to; page-id targets resolve to the page's current route. */
export function resolveNavigateUrl(project, action) {
  const target = String(action?.target || '').trim();
  const value = String(action?.value ?? action?.url ?? '').trim();
  const page = target ? pageById(project, target) : null;
  if (page) return `${page.route || '/'}${value.startsWith('?') || value.startsWith('#') ? value : ''}`;
  return value || target || '/';
}

/** The page a navigate action targets (by id, route or name), or null for external URLs. */
export function navigateTargetPage(project, action) {
  const target = String(action?.target || '').trim();
  if (target) { const p = pageById(project, target); if (p) return p; }
  const url = String(action?.value ?? '').trim().replace(/[?#].*$/, '');
  if (!url) return null;
  return (project?.pages || []).find(p => p.route === url || p.name === url) || null;
}

function walk(node, fn, parent = null) { if (!node) return; fn(node, parent); for (const c of node.children || []) walk(c, fn, node); }

/** All { node, action } pairs on a page whose trigger equals `trigger`. */
export function listenersOn(pageRoot, trigger) {
  const out = [];
  walk(pageRoot, node => { for (const action of node.actions || []) if (String(action.event || 'click') === trigger) out.push({ node, action }); });
  return out;
}

/** Map of every custom event: who emits it and who listens, across all pages. */
export function eventCatalog(project) {
  const events = new Map();
  const entry = name => { if (!events.has(name)) events.set(name, { name, emitters: [], listeners: [] }); return events.get(name); };
  const navigations = [];
  const lifecycle = [];
  for (const page of project?.pages || []) {
    walk(page.root, node => {
      for (const action of node.actions || []) {
        const where = { pageId: page.id, pageName: page.name, route: page.route || '/', nodeId: node.id, nodeName: node.name || node.type, actionId: action.id || '' };
        const ev = String(action.event || 'click');
        if (isCustomEvent(ev)) entry(customEventName(ev)).listeners.push({ ...where, type: action.type, value: action.value || '' });
        if (PAGE_EVENTS.includes(ev)) lifecycle.push({ ...where, event: ev, type: action.type });
        if (action.type === 'emit' && normalizeEventName(action.value)) entry(normalizeEventName(action.value)).emitters.push({ ...where, trigger: ev, deliver: deliveryOf(action), payload: action.payload || '' });
        if (action.type === 'navigate') { const to = navigateTargetPage(project, action); navigations.push({ ...where, trigger: ev, toPageId: to?.id || '', toRoute: to?.route || resolveNavigateUrl(project, action), external: !to }); }
      }
    });
  }
  return { events: [...events.values()].sort((a, b) => a.name.localeCompare(b.name)), navigations, lifecycle };
}

/** Validation warnings for the event graph. */
export function eventProblems(project) {
  const out = [];
  const cat = eventCatalog(project);
  for (const ev of cat.events) {
    if (!ev.listeners.length) for (const e of ev.emitters) out.push({ severity: 'warning', code: 'EVENT_NO_LISTENER', nodeId: e.nodeId, pageId: e.pageId, message: `“${ev.name}” is emitted on ${e.pageName} but nothing listens for it.` });
    if (!ev.emitters.length) for (const l of ev.listeners) out.push({ severity: 'warning', code: 'EVENT_NEVER_EMITTED', nodeId: l.nodeId, pageId: l.pageId, message: `${l.pageName} listens for “${ev.name}”, but no action emits it.` });
    for (const e of ev.emitters) {
      const listenerPages = new Set(ev.listeners.map(l => l.pageId));
      if (e.deliver === 'here' && ev.listeners.length && !listenerPages.has(e.pageId)) out.push({ severity: 'info', code: 'EVENT_OTHER_PAGE', nodeId: e.nodeId, pageId: e.pageId, message: `“${ev.name}” is delivered on ${e.pageName} only, but its listeners are on other pages. Use delivery “next page” or “both”.` });
    }
  }
  for (const n of cat.navigations) {
    if (n.external) continue;
    if (!n.toPageId) out.push({ severity: 'error', code: 'NAVIGATE_MISSING_PAGE', nodeId: n.nodeId, pageId: n.pageId, message: `Navigation from ${n.pageName} points to a page that no longer exists.` });
  }
  return out;
}

/**
 * Deliver an event in a host (simulator or runtime). `host` provides:
 *   listeners(trigger) → [{node, action}]   on the current page
 *   run(node, action, eventContext)        executes one listener action
 *   queue(name, payload)                   stores for the next page
 */
export function deliverEvent(host, name, payload = {}, { deliver = 'here', depth = 0, source = '' } = {}) {
  const ev = normalizeEventName(name);
  if (!ev) return { delivered: 0, queued: false };
  if (depth >= MAX_EVENT_DEPTH) return { delivered: 0, queued: false, loop: true };
  let delivered = 0, queued = false;
  if (deliver === 'here' || deliver === 'both') {
    for (const { node, action } of host.listeners(customEventTrigger(ev))) { host.run(node, action, { ...payload, name: ev, source }, depth + 1); delivered++; }
  }
  if (deliver === 'next' || deliver === 'both') { host.queue(ev, payload); queued = true; }
  return { delivered, queued };
}
