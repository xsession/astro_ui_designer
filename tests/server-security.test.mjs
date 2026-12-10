// Starts the real launcher on a spare port and verifies the local API only
// answers this designer page (Host + Origin + Sec-Fetch-Site + JSON + token),
// and that the page with the token only opens for a client holding the launch link.
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const port = await new Promise(resolve => { const s = net.createServer(); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => resolve(p)); }); });
const env = { ...process.env, ASTRO_UI_DESIGNER_PORT: String(port), ASTRO_UI_DESIGNER_HOST: '127.0.0.1' };
for (const name of ['ASTRO_UI_DESIGNER_TOKEN', 'ASTRO_UI_DESIGNER_TRUST_LOCAL_CLIENTS', 'ASTRO_UI_DESIGNER_ALLOW_REMOTE', 'ASTRO_UI_DESIGNER_E2E']) delete env[name];
const proc = spawn(process.execPath, [path.join(root, 'launch-designer.mjs'), '--no-browser'], { env, stdio: ['ignore', 'pipe', 'pipe'] });
let output = '';
proc.stdout.on('data', data => { output += data; });

function request(method, pathname, { headers = {}, body = '' } = {}) {
  return new Promise((resolve, reject) => {
    const req = http.request({ host: '127.0.0.1', port, method, path: pathname, headers: { Host: `127.0.0.1:${port}`, ...headers } }, res => { let data = ''; res.on('data', c => data += c); res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body: data })); });
    req.on('error', reject); if (body) req.write(body); req.end();
  });
}

try {
  let locked;
  for (let i = 0; i < 50; i++) { try { locked = await request('GET', '/'); break; } catch { await new Promise(r => setTimeout(r, 100)); } }
  assert.ok(locked, 'server started');

  // A client that only knows the port gets a locked page, never the token.
  assert.equal(locked.status, 401, 'the bare address is locked');
  assert.doesNotMatch(locked.body, /aud-api-token/, 'the locked page does not carry the token');
  assert.match(locked.body, /name="token"/, 'the locked page asks for the access token');
  for (let i = 0; i < 50 && !/\?token=[a-f0-9]+/.test(output); i++) await new Promise(r => setTimeout(r, 100));
  const token = output.match(/\?token=([a-f0-9]+)/)?.[1];
  assert.ok(token && token.length >= 32, 'the launch link is printed for the person who started the server');
  const wrong = await request('GET', `/?token=${'f'.repeat(token.length)}`);
  assert.equal(wrong.status, 401, 'a wrong token stays locked');
  assert.doesNotMatch(wrong.body, /aud-api-token/);
  assert.equal((await request('GET', `/?launch=${crypto.randomBytes(18).toString('hex')}`)).status, 401, 'an unknown launch code stays locked');
  const exchange = await request('GET', `/?token=${token}&nostart=1`);
  assert.equal(exchange.status, 302, 'the launch link is exchanged for a session');
  assert.equal(exchange.headers.location, '/?nostart=1', 'the secret leaves the address, other parameters stay');
  const cookie = String(exchange.headers['set-cookie']?.[0] || '');
  assert.match(cookie, new RegExp(`^aud_session_${port}=${token}; Path=/; HttpOnly; SameSite=Lax$`), 'session cookie is HttpOnly and named per port');
  const page = await request('GET', '/', { headers: { Cookie: cookie.split(';')[0] } });
  assert.equal(page.status, 200, 'the session opens the page');
  assert.equal(page.body.match(/name="aud-api-token" content="([a-f0-9]+)"/)?.[1], token, 'index.html carries the per-launch API token');
  assert.equal(page.body.match(/name="aud-version" content="([^"]+)"/)?.[1], fs.readFileSync(path.join(root, 'VERSION'), 'utf8').trim(), 'index.html carries the version from the VERSION file');
  assert.equal((await request('GET', '/', { headers: { Cookie: `aud_session_${port + 1}=${token}` } })).status, 401, 'a cookie of another instance is not accepted');
  assert.equal((await request('GET', '/styles.css')).status, 200, 'static assets carry no secret and stay open');
  assert.equal(page.headers['x-content-type-options'], 'nosniff');
  const csp = String(page.headers['content-security-policy'] || '');
  assert.match(csp, /script-src 'self'(;|$)/, 'scripts only load from the designer itself');
  assert.match(csp, /object-src 'none'/);
  assert.doesNotMatch(csp.match(/script-src[^;]*/)[0], /unsafe-inline|unsafe-eval|\*|https?:/, 'no inline or remote script');
  const origin = `http://127.0.0.1:${port}`;
  const target = JSON.stringify({ rootPath: os.tmpdir() });
  const good = { 'Content-Type': 'application/json', 'X-AUD-Token': token, Origin: origin };

  const cases = [
    ['CSRF text/plain form post', { 'Content-Type': 'text/plain' }],
    ['JSON without token', { 'Content-Type': 'application/json', Origin: origin }],
    ['wrong token', { ...good, 'X-AUD-Token': 'f'.repeat(token.length) }],
    ['foreign Origin', { ...good, Origin: 'https://evil.example' }],
    ['cross-site fetch metadata', { ...good, 'Sec-Fetch-Site': 'cross-site' }],
    ['DNS-rebinding Host', { ...good, Host: `evil.example:${port}` }],
  ];
  for (const [label, headers] of cases) {
    const res = await request('POST', '/api/workspace/open', { headers, body: target });
    assert.equal(res.status, 403, `${label} must be rejected (got ${res.status} ${res.body})`);
  }
  assert.equal((await request('GET', '/', { headers: { Host: `evil.example:${port}` } })).status, 403, 'static files refuse foreign Host');

  assert.equal((await request('POST', '/api/agent/models', { headers: { 'Content-Type': 'application/json' }, body: '{}' })).status, 403, 'agent routes require a token');
  assert.equal((await request('POST', '/api/agent/context', { headers: { 'Content-Type': 'application/json' }, body: '{}' })).status, 403, 'agent instructions require a token');
  const unrelatedRoot = await request('POST', '/api/agent/context', { headers: good, body: JSON.stringify({ workspaceRoot: root }) });
  assert.equal(JSON.parse(unrelatedRoot.body).projectAttached, false, 'a context request cannot open an unrelated folder');
  const unconfiguredAgent = await request('POST', '/api/agent/models', { headers: good, body: JSON.stringify({ baseUrl: 'https://unconfigured.invalid/v1' }) });
  assert.equal(unconfiguredAgent.status, 400, 'agent URL override requires a loopback or configured endpoint');
  assert.match(unconfiguredAgent.body, /configure LLM_BASE_URL/);

  const info = await request('GET', '/api/workspace/info', { headers: { 'X-AUD-Token': token } });
  assert.equal(info.status, 200, 'same-origin page with token can read workspace info');
  const health = await request('POST', '/api/roundtrip/health', { headers: good, body: '{}' });
  assert.equal(health.status, 200, 'valid JSON + token + same Origin is accepted');
  const localhost = await request('POST', '/api/roundtrip/health', { headers: { ...good, Host: `localhost:${port}`, Origin: `http://localhost:${port}` }, body: '{}' });
  assert.equal(localhost.status, 200, 'localhost alias is accepted');
  assert.equal((await request('GET', '/__e2e/scenarios.js')).status, 404, 'E2E scenarios are not served unless ASTRO_UI_DESIGNER_E2E=1');
  // Paths: symbolic links cannot lead out of the workspace, and a git path cannot be read as an option.
  const scratch = fs.mkdtempSync(path.join(os.tmpdir(), 'aud-security-'));
  try {
    const workspace = path.join(scratch, 'workspace'), outside = path.join(scratch, 'outside');
    fs.mkdirSync(workspace); fs.mkdirSync(outside);
    fs.writeFileSync(path.join(outside, 'secret.txt'), 'outside');
    fs.writeFileSync(path.join(workspace, 'page.html'), '<p>inside</p>');
    let linked = true;
    try { fs.symlinkSync(path.join(outside, 'secret.txt'), path.join(workspace, 'link.txt')); fs.symlinkSync(outside, path.join(workspace, 'dir'), 'dir'); } catch { linked = false; } // Windows without the symlink privilege
    const api = (route, data) => request('POST', route, { headers: good, body: JSON.stringify(data) });
    assert.equal((await api('/api/workspace/open', { rootPath: workspace })).status, 200);
    assert.equal(JSON.parse((await api('/api/workspace/read', { relativePath: 'page.html' })).body).content, '<p>inside</p>');
    assert.equal((await api('/api/workspace/read', { relativePath: '../outside/secret.txt' })).status, 400, 'parent traversal is refused');
    if (linked) {
      for (const relativePath of ['link.txt', 'dir/secret.txt']) {
        const res = await api('/api/workspace/read', { relativePath });
        assert.equal(res.status, 400, `${relativePath} is refused`);
        assert.match(res.body, /symbolic link/);
      }
      assert.equal((await api('/api/workspace/write', { relativePath: 'dir/created.txt', content: 'x' })).status, 400, 'writing through a linked folder is refused');
      assert.equal(fs.existsSync(path.join(outside, 'created.txt')), false);
    }
    const written = await api('/api/workspace/write', { relativePath: 'nested/new.txt', content: 'saved' });
    assert.equal(written.status, 200);
    assert.equal(fs.readFileSync(path.join(workspace, 'nested', 'new.txt'), 'utf8'), 'saved');
    assert.deepEqual(fs.readdirSync(path.join(workspace, 'nested')), ['new.txt'], 'no temporary file is left behind');
    if (spawnSync('git', ['-C', workspace, 'init', '-q']).status === 0) {
      const option = await api('/api/git/stage', { relativePath: '--dry-run' });
      assert.equal(option.status, 400, 'a path that looks like an option is not passed to git as one');
      assert.equal((await api('/api/git/stage', { relativePath: '../outside/secret.txt' })).status, 400, 'paths outside the workspace are not staged');
      assert.equal((await api('/api/git/stage', { relativePath: 'page.html' })).status, 200);
      assert.match(JSON.parse((await api('/api/git/status', {})).body).text, /^A {2}page\.html$/m);
    }
  } finally { fs.rmSync(scratch, { recursive: true, force: true }); }

  // Automated runs answer the folder picker without a dialog. That needs the test switch as well as the folder.
  {
    const picked = fs.mkdtempSync(path.join(os.tmpdir(), 'aud-picked-'));
    const scriptedPort = await new Promise(resolve => { const s = net.createServer(); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => resolve(p)); }); });
    const scriptedToken = crypto.randomBytes(24).toString('hex');
    const scripted = spawn(process.execPath, [path.join(root, 'launch-designer.mjs'), '--no-browser'], {
      env: { ...env, ASTRO_UI_DESIGNER_PORT: String(scriptedPort), ASTRO_UI_DESIGNER_TOKEN: scriptedToken, ASTRO_UI_DESIGNER_E2E: '1', ASTRO_UI_DESIGNER_PICK_FOLDER: picked }, stdio: 'ignore',
    });
    try {
      const browse = () => new Promise((resolve, reject) => {
        const headers = { Host: `127.0.0.1:${scriptedPort}`, 'Content-Type': 'application/json', 'X-AUD-Token': scriptedToken, Origin: `http://127.0.0.1:${scriptedPort}` };
        const req = http.request({ host: '127.0.0.1', port: scriptedPort, method: 'POST', path: '/api/workspace/browse', headers }, res => { let data = ''; res.on('data', c => data += c); res.on('end', () => resolve({ status: res.statusCode, body: data })); });
        req.on('error', reject); req.end(JSON.stringify({ staged: true }));
      });
      let answer;
      for (let i = 0; i < 80 && !answer; i++) { try { answer = await browse(); } catch { await new Promise(r => setTimeout(r, 100)); } }
      assert.equal(answer?.status, 200, 'the scripted folder picker answers');
      assert.equal(fs.realpathSync(JSON.parse(answer.body).rootPath), fs.realpathSync(picked), 'a scripted run gets the configured folder without a dialog');
    } finally { scripted.kill('SIGTERM'); fs.rmSync(picked, { recursive: true, force: true }); }
  }

  // Listening beyond this computer has to be asked for.
  const remote = spawnSync(process.execPath, [path.join(root, 'launch-designer.mjs'), '--no-browser'], { env: { ...env, ASTRO_UI_DESIGNER_HOST: '0.0.0.0', ASTRO_UI_DESIGNER_PORT: '0' }, encoding: 'utf8', timeout: 15000 });
  assert.equal(remote.status, 1, 'a non-loopback address is refused by default');
  assert.match(remote.stderr, /ASTRO_UI_DESIGNER_ALLOW_REMOTE/);
  console.log('server-security.test.mjs passed');
} finally {
  proc.kill('SIGTERM');
}
