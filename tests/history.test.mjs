import assert from 'node:assert/strict';
import { createHistory, record, undo, redo, jumpTo, redoSteps, dropLast, listHistory, clearHistory, coalesceKeyFor, isDestructiveLabel, historyBytes, encodeDelta, decodeDelta, fullSnapshots } from '../standalone/js/history.js';

// Coalescing: a burst of edits to the same selection becomes one undo step.
let h = createHistory({ windowMs: 1000 });
const key = coalesceKeyFor('Layout width', ['a']);
assert.equal(record(h, 'S0', 'Layout width', { coalesceKey: key, now: 0 }), 'pushed');
assert.equal(record(h, 'S1', 'Layout width', { coalesceKey: key, now: 400 }), 'coalesced');
assert.equal(record(h, 'S2', 'Layout width', { coalesceKey: key, now: 900 }), 'coalesced', 'window slides with each edit');
assert.equal(record(h, 'S3', 'Layout width', { coalesceKey: key, now: 2500 }), 'pushed', 'a pause starts a new step');
assert.equal(h.past.length, 2);
assert.equal(listHistory(h).past[0].count, 3);
assert.equal(undo(h, 'CUR').json, 'S3');
assert.equal(undo(h, 'S3').json, 'S0', 'undo returns to the state before the burst');
assert.equal(redo(h, 'S0').json, 'S3');

// Different selection or destructive labels never coalesce.
h = createHistory();
record(h, 'A', 'Layout width', { coalesceKey: coalesceKeyFor('Layout width', ['a']), now: 0 });
assert.equal(record(h, 'B', 'Layout width', { coalesceKey: coalesceKeyFor('Layout width', ['b']), now: 10 }), 'pushed');
assert.equal(coalesceKeyFor('Deleted 2 objects', ['a']), '');
assert.ok(isDestructiveLabel('Grouped 2 objects'));
assert.ok(!isDestructiveLabel('Layout width'));

// Recording clears redo; dropLast supports rollback.
h = createHistory();
record(h, 'A', 'one'); record(h, 'B', 'two'); undo(h, 'C');
assert.equal(h.future.length, 1);
record(h, 'B2', 'three');
assert.equal(h.future.length, 0, 'a new change discards redo');
assert.equal(dropLast(h).json, 'B2');

// jumpTo / redoSteps move several steps at once.
h = createHistory();
for (const [json, label] of [['P0', 'a'], ['P1', 'b'], ['P2', 'c']]) record(h, json, label);
assert.equal(jumpTo(h, 1, 'NOW'), 'P1');
assert.equal(h.past.length, 1);
assert.equal(h.future.length, 2);
assert.equal(redoSteps(h, 2, 'P1'), 'NOW');
assert.equal(h.past.length, 3);

// Bounded by count and by bytes.
h = createHistory({ limit: 5 });
for (let i = 0; i < 12; i++) record(h, `S${i}`, `step ${i}`);
assert.equal(h.past.length, 5);
{ let c = 'NOW', last = null; while (h.past.length) { last = undo(h, c).json; c = last; } assert.equal(last, 'S7', 'oldest dropped first'); }
h = createHistory({ maxBytes: 1000 });
for (let i = 0; i < 10; i++) record(h, 'x'.repeat(200), `big ${i}`);
assert.ok(historyBytes(h) <= 1000, 'total snapshot bytes are capped');
assert.ok(h.past.length >= 1);
clearHistory(h);
assert.equal(listHistory(h).past.length, 0);

// Delta encoding: exact round trips, tiny storage, only stack tops are full.
for (const [a, b] of [['', 'x'], ['abc', 'abc'], ['hello world', 'hello brave world'], ['{"w":"100%"}', '{"w":"120%"}'], ['aaaa', 'aa'], ['ab', 'ba']]) {
  assert.equal(decodeDelta(encodeDelta(a, b), b), a, `delta ${a} <- ${b}`);
}
const big = JSON.stringify({ pages: Array.from({ length: 400 }, (_, i) => ({ id: `n${i}`, name: `Node ${i}`, style: { width: '100px' } })) });
h = createHistory();
let cur = big; const states = [cur];
for (let i = 0; i < 30; i++) { record(h, cur, `edit ${i}`); cur = cur.replace(`"Node ${i}"`, `"Renamed ${i}"`); states.push(cur); }
assert.equal(fullSnapshots(h), 1, 'only the newest past entry is a full snapshot');
assert.ok(historyBytes(h) < big.length * 2 * 1.2, `30 steps cost about one snapshot (got ${historyBytes(h)} bytes)`);
for (let i = 29; i >= 0; i--) { const e = undo(h, cur); assert.equal(e.json, states[i], `undo ${i} restores exactly`); cur = e.json; }
assert.ok(fullSnapshots(h) <= 1, 'future stack is delta-encoded too');
for (let i = 1; i <= 30; i++) { const e = redo(h, cur); assert.equal(e.json, states[i], `redo ${i} restores exactly`); cur = e.json; }
assert.equal(jumpTo(h, 10, cur), states[10]);

console.log('history.test.mjs passed');
