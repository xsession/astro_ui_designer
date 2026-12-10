// Branch / push / pull-request routes against a throwaway repo with a local bare "origin".
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'aud-git-'));
const remote = path.join(tmp, 'origin.git'), work = path.join(tmp, 'work');
const g = (cwd, ...args) => { const r = spawnSync('git', args, { cwd, encoding: 'utf8' }); if (r.status !== 0) throw new Error(r.stderr); return r.stdout.trim(); };
g(tmp, 'init', '--bare', '-b', 'main', remote);
fs.mkdirSync(work); g(work, 'init', '-b', 'main'); g(work, 'config', 'user.email', 'test@example.invalid'); g(work, 'config', 'user.name', 'Test');
fs.writeFileSync(path.join(work, 'index.html'), '<main data-ui-id="page-1"><h1>Hi</h1></main>\n');
g(work, 'add', '.'); g(work, 'commit', '-m', 'init'); g(work, 'remote', 'add', 'origin', remote); g(work, 'push', '-u', 'origin', 'main');

const token = 'git-workflow-test-token-0123456789abcdef';
const port = await new Promise(r => { const s = net.createServer(); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => r(p)); }); });
const proc = spawn(process.execPath, [path.join(root, 'launch-designer.mjs'), '--no-browser'], { env: { ...process.env, ASTRO_UI_DESIGNER_PORT: String(port), ASTRO_UI_DESIGNER_HOST: '127.0.0.1', ASTRO_UI_DESIGNER_TOKEN: token, PATH: process.env.PATH }, stdio: ['ignore', 'ignore', 'inherit'] });
const request = (method, p, body) => new Promise((resolve, reject) => { const req = http.request({ host: '127.0.0.1', port, method, path: p, headers: { Host: `127.0.0.1:${port}`, Origin: `http://127.0.0.1:${port}`, 'Content-Type': 'application/json', 'X-AUD-Token': token } }, res => { let d = ''; res.on('data', c => d += c); res.on('end', () => resolve({ status: res.statusCode, body: d ? JSON.parse(d) : {} })); }); req.on('error', reject); if (body) req.write(JSON.stringify(body)); req.end(); });
try {
  let started = false;
  for (let i = 0; i < 50 && !started; i++) { try { await new Promise((res, rej) => http.get({ host: '127.0.0.1', port, path: '/styles.css', headers: { Host: `127.0.0.1:${port}` } }, r => { r.resume(); r.on('end', res); }).on('error', rej)); started = true; } catch { await new Promise(r => setTimeout(r, 100)); } }
  assert.ok(started, 'server started');
  assert.equal((await request('POST', '/api/workspace/open', { rootPath: work })).status, 200);
  let info = (await request('POST', '/api/git/branches', {})).body;
  assert.equal(info.current, 'main'); assert.equal(info.defaultBranch, 'main'); assert.equal(info.upstream, 'origin/main');
  const bad = await request('POST', '/api/git/branch', { name: 'bad name..x' });
  assert.equal(bad.status, 400, 'invalid branch names are rejected');
  assert.equal((await request('POST', '/api/git/branch', { name: 'design/pricing' })).body.current, 'design/pricing');
  fs.writeFileSync(path.join(work, 'index.html'), '<main data-ui-id="page-1"><h1>Pricing</h1></main>\n');
  await request('POST', '/api/git/stage', {}); await request('POST', '/api/git/commit', { message: 'Pricing page' });
  info = (await request('POST', '/api/git/branches', {})).body;
  assert.equal(info.upstream, '', 'new branch has no upstream yet');
  const pushed = await request('POST', '/api/git/push', {});
  assert.equal(pushed.status, 200, `push works: ${JSON.stringify(pushed.body)}`);
  assert.match(g(tmp, '--git-dir', remote, 'branch', '--list'), /design\/pricing/, 'branch exists on origin');
  info = (await request('POST', '/api/git/branches', {})).body;
  assert.equal(info.upstream, 'origin/design/pricing'); assert.equal(info.ahead, 0);
  const same = await request('POST', '/api/git/pr', { title: 'x', base: 'design/pricing' });
  assert.equal(same.status, 400, 'PR base equal to head is refused');
  const pr = await request('POST', '/api/git/pr', { title: 'Pricing', base: 'main' });
  if (!info.hasGh) assert.match(pr.body.error || '', /GitHub CLI \(gh\) is not installed/, 'clear message without gh');
  assert.equal((await request('POST', '/api/git/switch', { name: 'nope' })).status, 400);
  assert.equal((await request('POST', '/api/git/switch', { name: 'main' })).body.current, 'main');
  console.log('git-workflow.test.mjs passed');
} finally { proc.kill('SIGTERM'); fs.rmSync(tmp, { recursive: true, force: true }); }
