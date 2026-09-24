import assert from 'node:assert/strict';
import fs from 'node:fs';

const html = fs.readFileSync(new URL('../standalone/index.html', import.meta.url), 'utf8');
const app = fs.readFileSync(new URL('../standalone/js/app.js', import.meta.url), 'utf8');
const workbenches = fs.readFileSync(new URL('../standalone/js/functional-workbenches.js', import.meta.url), 'utf8');
const runtime = `${app}\n${workbenches}`;
const ids = [...html.matchAll(/<button[^>]*id=["']([^"']+)["']/g)].map(match => match[1]);

for (const id of ids) {
  const wired = runtime.includes(`#${id}`) || runtime.includes(`'${id}'`) || runtime.includes(`"${id}"`);
  assert.ok(wired, `static button #${id} has no runtime binding`);
}

assert.match(app, /live-open-external/);
assert.match(app, /window\.open\(state\.livePreviewUrl/);
console.log(`button-audit.test.mjs passed (${ids.length} static buttons audited)`);
