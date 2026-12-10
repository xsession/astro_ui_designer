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

// Behaviour the recordings rely on is tested where it lives: the unit picker and component extraction
// in tests/e2e/scenarios.js, the scripted folder picker in tests/server-security.test.mjs.
for (const f of ['legacy-site/index.html', 'legacy-site/styles.css', 'shop-app/package.json', 'shop-app/serve.mjs', 'shop-app/src/main.js', 'shop-app/src/strings.js', 'shop-app/src/styles.css']) assert.ok(fs.existsSync(path.join(root, 'examples/tutorial', f)), `fixture ${f}`);

console.log('tutorial-docs.test.mjs passed');
