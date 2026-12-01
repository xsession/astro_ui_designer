import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';

async function start() {
  const child = spawn(process.execPath, ['launch-designer.mjs', '--no-browser'], {
    env: { ...process.env, ASTRO_UI_DESIGNER_HOST: '127.0.0.1', ASTRO_UI_DESIGNER_PORT: '0', AUD_ELECTRON_PARENT_PIPE: '1' },
    stdio: ['pipe', 'pipe', 'pipe'],
  });
  const address = await new Promise((resolve, reject) => {
    let output = '';
    const timer = setTimeout(() => reject(new Error('Host did not become ready')), 15000);
    child.stdout.on('data', data => {
      output += data;
      const match = output.match(/AUD_DESIGNER_READY:(http:\/\/127\.0\.0\.1:\d+)\r?\n/);
      if (match) { clearTimeout(timer); resolve(match[1]); }
    });
    child.once('error', reject);
    child.once('exit', code => { clearTimeout(timer); reject(new Error(`Host exited early: ${code}`)); });
  }).catch(error => { child.kill(); throw error; });
  return { child, address };
}
const hosts = [];
try {
  hosts.push(await start(), await start());
  assert.notEqual(hosts[0].address, hosts[1].address, 'desktop instances use independent ports');
  for (const { address } of hosts) {
    const response = await fetch(address);
    assert.equal(response.status, 200);
    const token = (await response.text()).match(/<meta name="aud-api-token" content="([^"]+)"/)[1];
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
