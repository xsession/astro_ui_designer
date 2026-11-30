// Starts the real launcher on a spare port and verifies the local API only
// answers this designer page (Host + Origin + Sec-Fetch-Site + JSON + token).
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import http from 'node:http';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const port = await new Promise(resolve => { const s = net.createServer(); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => resolve(p)); }); });
const proc = spawn(process.execPath, [path.join(root, 'launch-designer.mjs'), '--no-browser'], { env: { ...process.env, ASTRO_UI_DESIGNER_PORT: String(port), ASTRO_UI_DESIGNER_HOST: '127.0.0.1' }, stdio: ['ignore', 'pipe', 'pipe'] });

function request(method, pathname, { headers = {}, body = '' } = {}) {
  return new Promise((resolve, reject) => {
    const req = http.request({ host: '127.0.0.1', port, method, path: pathname, headers: { Host: `127.0.0.1:${port}`, ...headers } }, res => { let data = ''; res.on('data', c => data += c); res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body: data })); });
    req.on('error', reject); if (body) req.write(body); req.end();
  });
}

try {
  let page;
  for (let i = 0; i < 50; i++) { try { page = await request('GET', '/'); break; } catch { await new Promise(r => setTimeout(r, 100)); } }
  assert.ok(page, 'server started');
  const token = page.body.match(/name="aud-api-token" content="([a-f0-9]+)"/)?.[1];
  assert.ok(token && token.length >= 32, 'index.html carries a per-launch API token');
  assert.equal(page.headers['x-content-type-options'], 'nosniff');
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
  console.log('server-security.test.mjs passed');
} finally {
  proc.kill('SIGTERM');
}
