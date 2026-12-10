import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import crypto from 'node:crypto';

// Like electron/main.cjs: the desktop app creates the session token and hands it to its host.
async function start() {
  const token = crypto.randomBytes(24).toString('hex');
  const child = spawn(process.execPath, ['launch-designer.mjs', '--no-browser'], {
    env: { ...process.env, ASTRO_UI_DESIGNER_HOST: '127.0.0.1', ASTRO_UI_DESIGNER_PORT: '0', AUD_ELECTRON_PARENT_PIPE: '1', ASTRO_UI_DESIGNER_TOKEN: token },
    stdio: ['pipe', 'pipe', 'pipe'],
  });
  let output = '';
  const address = await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Host did not become ready')), 15000);
    child.stdout.on('data', data => {
      output += data;
      const match = output.match(/AUD_DESIGNER_READY:(http:\/\/127\.0\.0\.1:\d+)\r?\n/);
      if (match) { clearTimeout(timer); resolve(match[1]); }
    });
    child.once('error', reject);
    child.once('exit', code => { clearTimeout(timer); reject(new Error(`Host exited early: ${code}`)); });
  }).catch(error => { child.kill(); throw error; });
  return { child, address, token, output: () => output };
}
const hosts = [];
try {
  hosts.push(await start(), await start());
  assert.notEqual(hosts[0].address, hosts[1].address, 'desktop instances use independent ports');
  for (const { address, token, output } of hosts) {
    assert.equal((await fetch(address)).status, 401, 'the bare address is locked');
    assert.doesNotMatch(output(), new RegExp(token), 'the host does not print the token the desktop app gave it');
    const exchange = await fetch(`${address}/?token=${token}`, { redirect: 'manual' });
    assert.equal(exchange.status, 302);
    const response = await fetch(address, { headers: { Cookie: exchange.headers.get('set-cookie').split(';')[0] } });
    assert.equal(response.status, 200);
    assert.equal((await response.text()).match(/<meta name="aud-api-token" content="([^"]+)"/)[1], token);
    const api = await fetch(`${address}/api/workspace/info`, { headers: { 'X-AUD-Token': token } });
    assert.equal((await api.json()).available, true);
  }
  for (const { child } of hosts) child.stdin.end();
  await Promise.all(hosts.map(async ({ child }) => {
    if (child.exitCode === null) await Promise.race([once(child, 'exit'), new Promise((_, reject) => { const timer = setTimeout(() => reject(new Error('Host did not exit after its parent pipe closed')), 8000); timer.unref(); })]);
    assert.equal(child.exitCode, 0);
  }));
  console.log('Electron host lifecycle test passed');
} finally {
  for (const { child } of hosts) if (child.exitCode === null) child.kill();
}
