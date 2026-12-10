#!/usr/bin/env node
// Records the "zero to hero" tutorial videos and writes their documentation.
//
//   node docs/scripts/record_tutorials.mjs                  # both tutorials
//   node docs/scripts/record_tutorials.mjs rework_existing_gui
//
// Needs Electron (a dev dependency) and ffmpeg with libx264 on PATH.
// For each scenario in docs/scripts/tutorial_scenarios.cjs it:
//   1. copies examples/tutorial/* to a temporary folder and commits them to a
//      throwaway git repository (the originals never change),
//   2. starts the designer server, answering its folder picker with those copies,
//   3. records the scenario off-screen with docs/scripts/tutorial_recorder.cjs,
//   4. writes docs/assets/tutorials/<id>.mp4, <id>.vtt (captions), <id>_poster.png,
//      screenshots in docs/assets/tutorials/<id>/ and docs/tutorials/zero_to_hero_<id>.md.
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const require = createRequire(import.meta.url);
const scenariosFile = path.join(root, 'docs', 'scripts', 'tutorial_scenarios.cjs');
const scenarios = require(scenariosFile);
const assets = path.join(root, 'docs', 'assets', 'tutorials');
const pages = path.join(root, 'docs', 'tutorials');
const wanted = process.argv.slice(2).filter(a => !a.startsWith('-'));
const ids = wanted.length ? wanted : Object.keys(scenarios);

if (spawnSync('ffmpeg', ['-version'], { stdio: 'ignore' }).status !== 0) { console.error('ffmpeg is required (with libx264).'); process.exit(1); }
const electron = require('electron');

const freePort = () => new Promise((resolve, reject) => { const s = net.createServer(); s.once('error', reject); s.listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => resolve(port)); }); });
const git = (cwd, ...args) => { const r = spawnSync('git', ['-C', cwd, '-c', 'user.name=Tutorial', '-c', 'user.email=tutorial@example.invalid', ...args], { encoding: 'utf8' }); if (r.status !== 0) throw new Error(r.stderr); };

function workspace(folders) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'aud-tutorial-'));
  for (const name of folders) {
    const target = path.join(dir, name);
    fs.cpSync(path.join(root, 'examples', 'tutorial', name), target, { recursive: true });
    git(target, 'init', '-q'); git(target, 'add', '-A'); git(target, 'commit', '-qm', 'Original app');
  }
  return dir;
}

async function startDesigner(env) {
  const port = await freePort();
  const proc = spawn(process.execPath, [path.join(root, 'launch-designer.mjs'), '--no-browser'], { cwd: root, env: { ...process.env, ASTRO_UI_DESIGNER_PORT: String(port), ASTRO_UI_DESIGNER_HOST: '127.0.0.1', ...env }, stdio: ['ignore', 'pipe', 'inherit'] });
  await new Promise((resolve, reject) => { proc.stdout.on('data', d => { if (/is running at/.test(String(d))) resolve(); }); proc.once('exit', code => reject(new Error(`designer exited (${code})`))); });
  return { url: `http://127.0.0.1:${port}/`, stop: () => new Promise(r => { proc.once('exit', r); proc.kill('SIGTERM'); setTimeout(r, 6000); }) };
}

const stamp = s => { const t = Math.max(0, s); const h = Math.floor(t / 3600), m = Math.floor(t / 60) % 60, sec = (t % 60).toFixed(3).padStart(6, '0'); return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${sec}`; };
const clock = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

function writeCaptions(meta) {
  const lines = ['WEBVTT', ''];
  meta.cues.forEach((c, i) => { lines.push(String(i + 1), `${stamp(c.start)} --> ${stamp(Math.max(c.end, c.start + 1))}`, c.text, ''); });
  fs.writeFileSync(path.join(assets, `${meta.id}.vtt`), lines.join('\n'));
}

function writePage(meta, scenario, other) {
  const rel = `../assets/tutorials/${meta.id}`;
  const out = [
    '<!-- GENERATED FILE. Source: docs/scripts/tutorial_scenarios.cjs, recorded by docs/scripts/record_tutorials.mjs. Edit the scenario and re-record instead of editing this page. -->',
    '',
    `# ${scenario.title}`,
    '',
    scenario.intro,
    '',
    // Raw HTML is not rewritten by MkDocs, so the player uses site-relative paths (pages are served as /tutorials/<page>/).
    `<video controls preload="metadata" width="100%" poster="../../assets/tutorials/${meta.id}_poster.png">`,
    `  <source src="../../assets/tutorials/${meta.id}.mp4" type="video/mp4">`,
    `  <track kind="captions" src="../../assets/tutorials/${meta.id}.vtt" srclang="en" label="English" default>`,
    '</video>',
    '',
    `[![Video poster: ${scenario.title}](${rel}_poster.png)](${rel}.mp4)`,
    '',
    `Video: [${meta.id}.mp4](${rel}.mp4) (${clock(meta.duration)}, captions in [${meta.id}.vtt](${rel}.vtt)).`,
    '',
    '## Chapters',
    '',
    '| Time | Chapter |',
    '|---|---|',
    ...meta.chapters.map(c => `| ${clock(c.start)} | [${c.title}](#${c.n}-${c.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}) |`),
    '',
  ];
  for (const item of meta.doc) {
    if (item.type === 'chapter') out.push('', `## ${item.n}. ${item.title}`, '', item.sub ? `*${item.sub}*` : '', '', ...(item.doc ? [item.doc, ''] : []));
    else if (item.type === 'step') out.push(`- ${item.text}`);
    else if (item.type === 'note') out.push('', item.text, '');
    else if (item.type === 'shot') out.push('', `![${item.alt}](../assets/tutorials/${item.file})`, '');
  }
  if (scenario.outro) out.push('', scenario.outro);
  out.push('', '## Next', '', ...other.map(o => `- [${o.title}](zero_to_hero_${o.id}.md)`), '- [Zero to hero overview](zero_to_hero.md)', '- [Import an existing project in depth](02_import_existing_project.md)', '');
  fs.writeFileSync(path.join(pages, `zero_to_hero_${meta.id}.md`), out.join('\n').replace(/\n{3,}/g, '\n\n'));
}

fs.mkdirSync(assets, { recursive: true });
let failed = 0;
for (const id of ids) {
  const scenario = scenarios[id];
  if (!scenario) { console.error(`Unknown tutorial ${id}. Known: ${Object.keys(scenarios).join(', ')}`); failed++; continue; }
  const folders = scenario.folders || [];
  const ws = workspace(folders);
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'aud-tutorial-profile-'));
  // Automation mode: scripted folder answers, and the bare address opens without the launch link.
  const designer = await startDesigner({ ASTRO_UI_DESIGNER_E2E: '1', ASTRO_UI_DESIGNER_TRUST_LOCAL_CLIENTS: '1', ASTRO_UI_DESIGNER_PICK_FOLDER: folders.map(f => path.join(ws, f)).join(path.delimiter) });
  console.log(`Recording ${id} …`);
  const started = Date.now();
  const code = await new Promise(resolve => {
    const child = spawn(electron, ['--no-sandbox', path.join(root, 'docs', 'scripts', 'tutorial_recorder.cjs'), `--user-data-dir=${profile}`, `--scenario=${id}`, `--scenarios=${scenariosFile}`, `--out=${assets}`, `--url=${designer.url}`, `--context=${JSON.stringify({ workspace: ws })}`], { stdio: 'inherit' });
    child.on('exit', resolve);
  });
  await designer.stop();
  const metaFile = path.join(assets, `${id}_recording.json`);
  const meta = fs.existsSync(metaFile) ? JSON.parse(fs.readFileSync(metaFile, 'utf8')) : null;
  if (code !== 0 || !meta || meta.failed) {
    console.error(`${id} failed after ${Math.round((Date.now() - started) / 1000)} s${meta?.failed ? `: ${meta.failed.split('\n')[0]}` : ''}. Last frame: ${path.join(assets, `${id}_failure.png`)}`);
    failed++; continue;
  }
  fs.rmSync(path.join(assets, `${id}_failure.png`), { force: true });
  const poster = (scenario.poster && meta.shots.find(s => s.file.endsWith(`_${scenario.poster}.png`))) || meta.shots.at(-1);
  if (poster) fs.copyFileSync(path.join(assets, id, poster.file), path.join(assets, `${id}_poster.png`));
  writeCaptions(meta);
  writePage(meta, scenario, ids.filter(x => x !== id).map(x => ({ id: x, title: scenarios[x].title })).concat(Object.keys(scenarios).filter(x => x !== id && !ids.includes(x)).map(x => ({ id: x, title: scenarios[x].title }))));
  fs.rmSync(metaFile);
  fs.rmSync(ws, { recursive: true, force: true });
  fs.rmSync(profile, { recursive: true, force: true });
  const size = fs.statSync(path.join(assets, `${id}.mp4`)).size;
  console.log(`${id}: ${clock(meta.duration)} video (${(size / 1048576).toFixed(1)} MB), ${meta.shots.length} screenshots, ${meta.chapters.length} chapters.`);
}
process.exit(failed ? 1 : 0);
