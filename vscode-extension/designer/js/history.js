// Labelled undo/redo history of serialized project snapshots.
// - Rapid edits with the same coalesce key (typing in a field, nudging) merge
//   into one step, so Undo returns to the state before the burst.
// - Size is bounded by entry count and by total bytes, oldest dropped first.

const DESTRUCTIVE = /^(deleted|delete|cut|removed|grouped|ungrouped|wrapped|replaced|imported|created|added|duplicated|pasted|loaded)\b/i;

export function createHistory({ limit = 150, maxBytes = 48 * 1024 * 1024, windowMs = 1000 } = {}) {
  return { past: [], future: [], limit, maxBytes, windowMs };
}

export function isDestructiveLabel(label = '') { return DESTRUCTIVE.test(String(label).trim()); }

/** Default coalesce key: repeated non-structural edits of the same selection. */
export function coalesceKeyFor(label = '', selectionIds = []) {
  const l = String(label).trim();
  if (!l || isDestructiveLabel(l)) return '';
  return `${l}::${[...selectionIds].sort().join(',')}`;
}

function bytesOf(json) { return typeof json === 'string' ? json.length * 2 : 0; }
export function historyBytes(h) { return [...h.past, ...h.future].reduce((n, e) => n + (e.bytes || 0), 0); }

function trim(h) {
  while (h.past.length > h.limit) h.past.shift();
  while (h.past.length > 1 && historyBytes(h) > h.maxBytes) h.past.shift();
}

/**
 * Record the snapshot taken *before* a change. Returns 'pushed' or
 * 'coalesced' (the earlier snapshot of the burst is kept).
 */
export function record(h, json, label = 'Changed project', { coalesceKey = '', now = Date.now() } = {}) {
  const last = h.past[h.past.length - 1];
  h.future = [];
  if (coalesceKey && last && last.key === coalesceKey && now - last.lastAt <= h.windowMs) {
    last.lastAt = now; last.count = (last.count || 1) + 1;
    return 'coalesced';
  }
  h.past.push({ json, label: String(label || 'Changed project'), at: now, lastAt: now, key: coalesceKey, count: 1, bytes: bytesOf(json) });
  trim(h);
  return 'pushed';
}

/** Remove the most recent entry (used when a change is rolled back). */
export function dropLast(h) { return h.past.pop() || null; }

export function canUndo(h) { return h.past.length > 0; }
export function canRedo(h) { return h.future.length > 0; }

/** Undo: returns the snapshot to restore, storing `currentJson` for redo. */
export function undo(h, currentJson) {
  const entry = h.past.pop();
  if (!entry) return null;
  h.future.push({ ...entry, json: currentJson, bytes: bytesOf(currentJson) });
  return entry;
}

export function redo(h, currentJson) {
  const entry = h.future.pop();
  if (!entry) return null;
  h.past.push({ ...entry, json: currentJson, bytes: bytesOf(currentJson), at: Date.now(), lastAt: Date.now() });
  return entry;
}

/**
 * Move to the state right after past[index] was recorded, i.e. undo until
 * `past.length === index`. Returns the json to restore, or null.
 */
export function jumpTo(h, index, currentJson) {
  const target = Math.max(0, Math.min(h.past.length, Number(index) || 0));
  let json = null, cur = currentJson;
  while (h.past.length > target) { const e = undo(h, cur); json = e.json; cur = e.json; }
  return json;
}

/** Re-apply future steps until `count` redos were done. */
export function redoSteps(h, count, currentJson) {
  let json = null, cur = currentJson;
  for (let i = 0; i < count && h.future.length; i++) { const e = redo(h, cur); json = e.json; cur = e.json; }
  return json;
}

/** Lightweight listing for UI (no snapshot payloads). */
export function listHistory(h) {
  return {
    past: h.past.map((e, i) => ({ index: i, label: e.label, at: e.at, count: e.count || 1 })),
    future: h.future.map((e, i) => ({ index: i, label: e.label, at: e.at, count: e.count || 1 })).reverse(),
    bytes: historyBytes(h),
  };
}

export function clearHistory(h) { h.past = []; h.future = []; return h; }
