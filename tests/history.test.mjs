import assert from 'node:assert/strict';
import { createHistory, record, undo, redo, jumpTo, redoSteps, dropLast, listHistory, clearHistory, coalesceKeyFor, isDestructiveLabel, historyBytes } from '../standalone/js/history.js';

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
assert.equal(h.past[0].json, 'S7', 'oldest dropped first');
h = createHistory({ maxBytes: 1000 });
for (let i = 0; i < 10; i++) record(h, 'x'.repeat(200), `big ${i}`);
assert.ok(historyBytes(h) <= 1000, 'total snapshot bytes are capped');
assert.ok(h.past.length >= 1);
clearHistory(h);
assert.equal(listHistory(h).past.length, 0);

console.log('history.test.mjs passed');
