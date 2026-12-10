import assert from 'node:assert/strict';
import { parseProjectFile, validateProjectData, projectFileName, canPickFiles, pickProjectFile, writeProjectFile, ProjectFileError } from '../standalone/js/project-file.js';
import { createProject, createSampleProject, migrateProject, PROJECT_SCHEMA_VERSION } from '../standalone/js/model.js';

// A saved project opens, also when wrapped by the interchange export.
const sample = createSampleProject();
const reopened = parseProjectFile(JSON.stringify(sample), 'site.astro-ui.json');
assert.equal(reopened.name, sample.name);
assert.equal(validateProjectData({ format: 'astro-ui-interchange', version: 2, project: sample }), sample);
assert.equal(createProject().schemaVersion, PROJECT_SCHEMA_VERSION);
assert.equal(migrateProject({ pages: [] }).schemaVersion, PROJECT_SCHEMA_VERSION, 'migration ends at the version this build writes');

// Files that are not projects are refused with a message for the user, never a JavaScript error.
const problems = [
  ['{not json', /bad\.json is not a designer project: it is not valid JSON\./],
  ['"hello"', /does not contain a designer project/],
  ['[1,2,3]', /does not contain a designer project/],
  ['{}', /no pages were found/],
  ['{"pages":null}', /no pages were found/],
  ['{"pages":"oops"}', /no pages were found/],
  ['{"mxfile":{}}', /Draw\.io diagram/],
  ['{"pages":[{"id":"p1","name":"Home"}]}', /Page 1 \("Home"\) has no content tree/],
  ['{"pages":[42]}', /Page 1 is not valid/],
  ['{"pages":[{"name":"A","root":{"type":"page","children":"x"}}]}', /children are not a list/],
  ['{"pages":[{"name":"A","root":{"type":"page","children":[{"props":{}}]}}]}', /a layer that is not valid/],
  ['{"pages":[],"components":{}}', /component list is not valid/],
  ['{"pages":[],"components":[{"name":"Card"}]}', /Component 1 has no content tree/],
  ['{"pages":[],"schemaVersion":"new"}', /format version is not valid/],
  [`{"pages":[],"schemaVersion":${PROJECT_SCHEMA_VERSION + 1}}`, /saved by a newer version of the designer \(file format \d+, this version reads up to \d+\)\. Update the designer/],
];
for (const [text, expected] of problems) {
  assert.throws(() => parseProjectFile(text, 'bad.json'), error => {
    assert.ok(error instanceof ProjectFileError, text);
    assert.match(error.message, expected, text);
    assert.doesNotMatch(error.message, /undefined|is not iterable|Cannot read|Unexpected token/, 'no internals leak into the message');
    return true;
  });
}
let deep = { type: 'container', children: [] };
for (let i = 0; i < 500; i++) deep = { type: 'container', children: [deep] };
assert.throws(() => validateProjectData({ pages: [{ name: 'Deep', root: deep }] }), /nested too deeply/);
assert.doesNotThrow(() => validateProjectData({ pages: [] }), 'an empty project is valid; the app adds a page');
assert.doesNotThrow(() => validateProjectData({ pages: [{ root: { type: 'page', children: [{ type: 'somethingNew' }] } }] }), 'unknown layer types still open');

// File names are safe on every platform.
assert.equal(projectFileName({ name: 'My Site' }), 'My Site.astro-ui.json');
assert.equal(projectFileName({ name: 'a/b\\c:d*e?"f<g>h|i' }), 'a-b-c-d-e-f-g-h-i.astro-ui.json');
assert.equal(projectFileName({ name: '..' }), 'astro-ui-project.astro-ui.json');
assert.equal(projectFileName({ name: 'done.astro-ui.json' }), 'done.astro-ui.json');
assert.equal(projectFileName(null), 'astro-ui-project.astro-ui.json');

// Saving: a fake browser scope stands in for the File System Access API.
const named = (name, message = name) => Object.assign(new Error(message), { name });
function fakeHandle(name, log) {
  return { name, async createWritable() { return { async write(text) { log.push([name, text]); }, async close() { log.push([name, 'closed']); } }; } };
}
function scopeWith({ save, open }) { return { showSaveFilePicker: save, showOpenFilePicker: open || (async () => { throw named('AbortError'); }), navigator: {} }; }
const downloads = [];
const download = (name, text) => downloads.push([name, text]);

{ // first save asks where, later saves go straight to the same file
  const writes = [], asked = [];
  const scope = scopeWith({ save: async options => { asked.push(options.suggestedName); return fakeHandle('picked.astro-ui.json', writes); } });
  const first = await writeProjectFile({ suggestedName: 'site.astro-ui.json', text: 'v1', download }, scope);
  assert.deepEqual({ saved: first.saved, name: first.name, downloaded: first.downloaded }, { saved: true, name: 'picked.astro-ui.json', downloaded: false });
  const second = await writeProjectFile({ handle: first.handle, suggestedName: 'site.astro-ui.json', text: 'v2', download }, scope);
  assert.equal(second.handle, first.handle);
  assert.deepEqual(asked, ['site.astro-ui.json'], 'the dialog opens once');
  assert.deepEqual(writes, [['picked.astro-ui.json', 'v1'], ['picked.astro-ui.json', 'closed'], ['picked.astro-ui.json', 'v2'], ['picked.astro-ui.json', 'closed']]);
  await writeProjectFile({ handle: first.handle, saveAs: true, suggestedName: 'copy.astro-ui.json', text: 'v3', download }, scope);
  assert.deepEqual(asked, ['site.astro-ui.json', 'copy.astro-ui.json'], 'Save As asks again');
  assert.equal(downloads.length, 0);
}
{ // closing the dialog saves nothing and keeps the current file
  const handle = fakeHandle('kept.astro-ui.json', []);
  const result = await writeProjectFile({ handle, saveAs: true, suggestedName: 'x', text: 't', download }, scopeWith({ save: async () => { throw named('AbortError'); } }));
  assert.deepEqual({ saved: result.saved, downloaded: result.downloaded }, { saved: false, downloaded: false });
  assert.equal(result.handle, handle);
  assert.equal(downloads.length, 0);
}
{ // without a click or key press the browser refuses the dialog: download instead
  const result = await writeProjectFile({ suggestedName: 'auto.astro-ui.json', text: 'body', download }, scopeWith({ save: async () => { throw named('SecurityError'); } }));
  assert.deepEqual({ saved: result.saved, downloaded: result.downloaded, handle: result.handle }, { saved: true, downloaded: true, handle: null });
  assert.deepEqual(downloads.pop(), ['auto.astro-ui.json', 'body']);
}
{ // browsers without the API, automated browsers and the VS Code webview download
  for (const scope of [{}, { ...scopeWith({ save: async () => fakeHandle('n', []) }), navigator: { webdriver: true } }, { ...scopeWith({ save: async () => fakeHandle('n', []) }), __ASTRO_UI_VSCODE__: true }]) {
    assert.equal(canPickFiles(scope), false);
    assert.equal((await writeProjectFile({ suggestedName: 'd.astro-ui.json', text: 'b', download }, scope)).downloaded, true);
    assert.equal(await pickProjectFile(scope), undefined, 'the caller falls back to the file input');
  }
  assert.equal(downloads.length, 3);
}
{ // a real write error is reported, not swallowed
  const broken = { name: 'ro.json', async createWritable() { throw named('NoModificationAllowedError', 'The file is read-only.'); } };
  await assert.rejects(writeProjectFile({ handle: broken, suggestedName: 'x', text: 't', download }, scopeWith({ save: async () => broken })), /read-only/);
}
{ // opening returns the handle so the next save goes back to the same file
  const handle = { name: 'opened.astro-ui.json', async getFile() { return { name: 'opened.astro-ui.json', async text() { return '{"pages":[]}'; } }; } };
  const picked = await pickProjectFile(scopeWith({ save: async () => handle, open: async () => [handle] }));
  assert.deepEqual({ name: picked.name, text: picked.text }, { name: 'opened.astro-ui.json', text: '{"pages":[]}' });
  assert.equal(picked.handle, handle);
  assert.equal(await pickProjectFile(scopeWith({ save: async () => handle, open: async () => { throw named('AbortError'); } })), null, 'closing the dialog is not an error');
}

console.log('project-file.test.mjs passed');
