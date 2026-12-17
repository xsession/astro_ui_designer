// Every dialog that asks for a folder or file path offers a Browse button, and the picker route only picks:
// it opens no workspace. Text prompts for a path without `browse` fail this test.
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (path) => fs.readFileSync(new URL(path, import.meta.url), 'utf8');
const dialogs = read('../standalone/js/ui-dialogs.js');
const server = read('../launch-designer.mjs');
const client = read('../standalone/js/workspace-client.js');
const scripts = fs.readdirSync(new URL('../standalone/js/', import.meta.url))
  .filter((name) => name.endsWith('.js'))
  .map((name) => ({ name, text: read(`../standalone/js/${name}`) }));

// The dialog helper renders a Browse button for fields that carry a browse action, and uiPrompt passes it on.
assert.match(dialogs, /typeof f\.browse === 'function'/);
assert.match(dialogs, /dataset\.dialogBrowse/);
assert.match(dialogs, /uiPrompt\(label, value = '', \{[^}]*browse = null/);

// The picker route answers with a path and changes nothing on the server.
const route = server.match(/pathname==='\/api\/workspace\/pick-folder'\)\{([^\n]*)\}/);
assert.ok(route, 'the /api/workspace/pick-folder route is missing');
assert.doesNotMatch(route[1], /workspaceRoot=|browsedCandidate=/, 'pick-folder must not open or stage a workspace');
assert.match(client, /export async function pickFolder\(/);

// Every text prompt that asks for a path has a Browse action.
const missing = [];
for (const { name, text } of scripts) {
  for (const match of text.matchAll(/uiPrompt\(\s*'([^']*)'([^;]*)/g)) {
    const [, label, rest] = match;
    if (/\b(path|folder|directory)\b/i.test(label) && !/browse\s*:/.test(rest.slice(0, 600))) missing.push(`${name}: ${label}`);
  }
}
assert.deepEqual(missing, [], `path prompts without a Browse button: ${missing.join(', ')}`);

console.log('path-browse.test.mjs passed');
