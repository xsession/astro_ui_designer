// Labelled undo/redo history of serialized project snapshots.
// - Rapid edits with the same coalesce key (typing in a field, nudging) merge
//   into one step, so Undo returns to the state before the burst.
// - Size is bounded by entry count and by total bytes, oldest dropped first.
// - Storage is delta-encoded: only the top entry of each stack holds a full
//   snapshot; every older entry stores the changed span relative to the
//   entry above it (edits are local, so deltas are usually a few hundred bytes).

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

/** Minimal span delta that turns `newer` back into `older`. */
export function encodeDelta(older, newer) {
  const max = Math.min(older.length, newer.length);
  let p = 0; while (p < max && older.charCodeAt(p) === newer.charCodeAt(p)) p++;
  let q = 0; while (q < max - p && older.charCodeAt(older.length - 1 - q) === newer.charCodeAt(newer.length - 1 - q)) q++;
  return { p, s: q, m: older.slice(p, older.length - q) };
}
export function decodeDelta(delta, newer) { return newer.slice(0, delta.p) + delta.m + newer.slice(newer.length - delta.s); }
function entryBytes(e) { return e.delta ? e.delta.m.length * 2 + 32 : bytesOf(e.json); }
/** Push a full entry; the previous top becomes a delta against it. */
function pushFull(stack, entry) {
  const top = stack[stack.length - 1];
  if (top && top.json != null) { top.delta = encodeDelta(top.json, entry.json); top.json = null; top.bytes = entryBytes(top); }
  entry.bytes = bytesOf(entry.json); stack.push(entry);
}
/** Pop the full top entry; the new top is re-expanded from it. */
function popFull(stack) {
  const top = stack.pop(); if (!top) return null;
  const next = stack[stack.length - 1];
  if (next && next.delta) { next.json = decodeDelta(next.delta, top.json); next.delta = null; next.bytes = bytesOf(next.json); }
  return top;
}
export function historyBytes(h) { return [...h.past, ...h.future].reduce((n, e) => n + (e.bytes || 0), 0); }
export function fullSnapshots(h) { return [...h.past, ...h.future].filter(e => e.json != null).length; }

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
  pushFull(h.past, { json, label: String(label || 'Changed project'), at: now, lastAt: now, key: coalesceKey, count: 1 });
  trim(h);
  return 'pushed';
}

/** Remove the most recent entry (used when a change is rolled back). */
export function dropLast(h) { return popFull(h.past); }

export function canUndo(h) { return h.past.length > 0; }
export function canRedo(h) { return h.future.length > 0; }

/** Undo: returns the snapshot to restore, storing `currentJson` for redo. */
export function undo(h, currentJson) {
  const entry = popFull(h.past);
  if (!entry) return null;
  pushFull(h.future, { ...entry, json: currentJson, delta: null });
  return entry;
}

export function redo(h, currentJson) {
  const entry = popFull(h.future);
  if (!entry) return null;
  pushFull(h.past, { ...entry, json: currentJson, delta: null, at: Date.now(), lastAt: Date.now() });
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
