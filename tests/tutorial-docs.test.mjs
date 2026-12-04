import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

// The zero-to-hero tutorials: recorded assets exist and the generated pages point at them.
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(import.meta.url);
const scenarios = require(path.join(root, 'docs/scripts/tutorial_scenarios.cjs'));
const assets = path.join(root, 'docs/assets/tutorials');
assert.deepEqual(Object.keys(scenarios), ['build_from_zero', 'rework_existing_gui']);
for (const [id, s] of Object.entries(scenarios)) {
  assert.equal(typeof s.run, 'function'); assert.ok(s.title && s.intro && s.poster, `${id} has a title, intro and poster`);
  for (const ext of ['.mp4', '.vtt', '_poster.png']) assert.ok(fs.statSync(path.join(assets, `${id}${ext}`)).size > 0, `${id}${ext} recorded`);
  assert.match(fs.readFileSync(path.join(assets, `${id}.vtt`), 'utf8'), /^WEBVTT\n\n1\n\d\d:\d\d:\d\d\.\d{3} --> /);
  assert.ok(!fs.existsSync(path.join(assets, `${id}_failure.png`)) && !fs.existsSync(path.join(assets, `${id}_recording.json`)), `${id}: no leftovers of a failed recording`);
  const pageFile = path.join(root, 'docs/tutorials', `zero_to_hero_${id}.md`), page = fs.readFileSync(pageFile, 'utf8');
  assert.ok(page.startsWith('<!-- GENERATED FILE.'), `${id} page is generated`);
  assert.ok(page.includes(`<source src="../../assets/tutorials/${id}.mp4" type="video/mp4">`) && page.includes(`src="../../assets/tutorials/${id}.vtt"`));
  const images = [...page.matchAll(/!\[[^\]]*\]\(([^)]+\.png)\)/g)].map(m => m[1]);
  assert.ok(images.length >= 6, `${id} page has screenshots`);
  for (const img of images) assert.ok(fs.existsSync(path.resolve(path.dirname(pageFile), img)), `${id}: ${img} exists`);
  const shots = fs.readdirSync(path.join(assets, id));
  assert.ok(shots.every(f => /^\d\d_[a-z0-9_]+\.png$/.test(f)), 'snake_case screenshot names');
  assert.ok(shots.every(f => page.includes(`${id}/${f}`)), `${id}: every screenshot is used`);
}
const nav = fs.readFileSync(path.join(root, 'mkdocs.yml'), 'utf8');
for (const page of ['zero_to_hero', 'zero_to_hero_build_from_zero', 'zero_to_hero_rework_existing_gui']) assert.ok(nav.includes(`tutorials/${page}.md`), `${page} is in the navigation`);
assert.match(fs.readFileSync(path.join(root, 'package.json'), 'utf8'), /"docs:tutorials": "node docs\/scripts\/record_tutorials\.mjs"/);

// Fixes the recordings rely on
const css = fs.readFileSync(path.join(root, 'standalone/styles.css'), 'utf8');
assert.ok(css.includes('.unit-select,.field-combo>.unit-select{position:absolute;right:2px;top:2px;bottom:2px;width:42px;'), 'the unit picker stays narrow inside property rows, so the value field can be clicked');
const app = fs.readFileSync(path.join(root, 'standalone/js/app.js'), 'utf8');
assert.ok(/p\.children\.splice\(i,1,inst\);setSelection\(\[inst\.id\],inst\.id\)/.test(app), 'extracting a component selects the new instance');
assert.ok(/if\(root&&root!==state\.project\.workspace\?\.rootPath\)\{try\{const wasDirty=state\.dirty;await openWorkspacePath\(root\)/.test(app), 'Import Rendered UI from a newly picked folder opens that folder as the workspace');
assert.ok(app.includes("const rootPath=root||state.project.workspace?.rootPath||'';"));
assert.ok(fs.readFileSync(path.join(root, 'launch-designer.mjs'), 'utf8').includes('process.env.ASTRO_UI_DESIGNER_PICK_FOLDER'), 'scripted runs can answer the folder picker');
for (const f of ['legacy-site/index.html', 'legacy-site/styles.css', 'shop-app/package.json', 'shop-app/serve.mjs', 'shop-app/src/main.js', 'shop-app/src/strings.js', 'shop-app/src/styles.css']) assert.ok(fs.existsSync(path.join(root, 'examples/tutorial', f)), `fixture ${f}`);

console.log('tutorial-docs.test.mjs passed');
