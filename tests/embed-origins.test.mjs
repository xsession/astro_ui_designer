// A host application on this computer may frame the designer only when its origin is named in
// ASTRO_UI_DESIGNER_EMBED_ORIGINS; without it, and for any origin off this computer, framing stays refused.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import http from 'node:http';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const freePort = () => new Promise(resolve => { const s = net.createServer(); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => resolve(p)); }); });

async function headersWith(embed) {
  const port = await freePort();
  const env = { ...process.env, ASTRO_UI_DESIGNER_PORT: String(port), ASTRO_UI_DESIGNER_HOST: '127.0.0.1' };
  for (const name of ['ASTRO_UI_DESIGNER_TOKEN', 'ASTRO_UI_DESIGNER_TRUST_LOCAL_CLIENTS', 'ASTRO_UI_DESIGNER_ALLOW_REMOTE', 'ASTRO_UI_DESIGNER_E2E', 'ASTRO_UI_DESIGNER_EMBED_ORIGINS']) delete env[name];
  if (embed !== undefined) env.ASTRO_UI_DESIGNER_EMBED_ORIGINS = embed;
  const proc = spawn(process.execPath, [path.join(root, 'launch-designer.mjs'), '--no-browser'], { env, stdio: 'ignore' });
  try {
    for (let i = 0; i < 80; i++) {
      try {
        return await new Promise((resolve, reject) => {
          http.get({ host: '127.0.0.1', port, path: '/', headers: { Host: `127.0.0.1:${port}` } }, res => { res.resume(); resolve(res.headers); }).on('error', reject);
        });
      } catch { await new Promise(r => setTimeout(r, 100)); }
    }
    throw new Error('server did not start');
  } finally { proc.kill(); }
}

const plain = await headersWith(undefined);
assert.equal(plain['x-frame-options'], 'SAMEORIGIN', 'unframeable by default');
assert.match(plain['content-security-policy'], /frame-ancestors 'self'(;|$)/, 'only itself by default');

const hosted = await headersWith('http://127.0.0.1:8765 http://localhost:8765');
assert.equal(hosted['x-frame-options'], undefined, 'the blanket refusal gives way to the list');
assert.match(hosted['content-security-policy'], /frame-ancestors 'self' http:\/\/127\.0\.0\.1:8765 http:\/\/localhost:8765(;|$)/, 'the named local origins may frame it');

const remote = await headersWith("https://example.com http://10.0.0.5:80 * 'unsafe'");
assert.equal(remote['x-frame-options'], 'SAMEORIGIN', 'origins off this computer are ignored');
assert.match(remote['content-security-policy'], /frame-ancestors 'self'(;|$)/, 'and never reach the policy');

console.log('embed-origins: ok');
