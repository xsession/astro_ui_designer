// Runs tests/e2e/scenarios.js inside the real designer page served by the real
// launcher, in headless Chrome/Chromium over the DevTools protocol.
// - Browser: $CHROME_PATH, or the first of chromium / google-chrome / … on PATH.
// - Without a browser the suite is skipped (exit 0) unless REQUIRE_BROWSER=1.
// - E2E_WIDTHS=1440,1024 controls the viewport passes (first width runs every
//   scenario, later widths re-run the width-sensitive ones).
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const WIDTH_SENSITIVE = ['responsive', 'themes', 'menus', 'layers', 'fields', 'autoLayout'];
const sleep = ms => new Promise(r => setTimeout(r, ms));

function findBrowser() {
  if (process.env.CHROME_PATH && fs.existsSync(process.env.CHROME_PATH)) return process.env.CHROME_PATH;
  const names = ['chromium', 'chromium-browser', 'google-chrome', 'google-chrome-stable', 'microsoft-edge', 'brave-browser'];
  for (const n of names) { const r = spawnSync(process.platform === 'win32' ? 'where' : 'which', [n], { encoding: 'utf8' }); if (r.status === 0 && r.stdout.trim()) return r.stdout.trim().split(/\r?\n/)[0]; }
  for (const p of ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe']) if (fs.existsSync(p)) return p;
  return '';
}
const freePort = () => new Promise(resolve => { const s = net.createServer(); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => resolve(p)); }); });
async function waitFor(fn, { timeout = 15000, every = 100, label = 'condition' } = {}) {
  const end = Date.now() + timeout; let last;
  while (Date.now() < end) { try { const v = await fn(); if (v) return v; } catch (e) { last = e; } await sleep(every); }
  throw new Error(`Timed out waiting for ${label}${last ? `: ${last.message}` : ''}`);
}

class Cdp {
  constructor(url) { this.url = url; this.id = 0; this.pending = new Map(); }
  async open() {
    this.ws = new WebSocket(this.url);
    await new Promise((resolve, reject) => { this.ws.onopen = resolve; this.ws.onerror = () => reject(new Error('CDP socket failed')); });
    this.ws.onmessage = ev => { const msg = JSON.parse(ev.data); const p = this.pending.get(msg.id); if (p) { this.pending.delete(msg.id); msg.error ? p.reject(new Error(msg.error.message)) : p.resolve(msg.result); } };
  }
  send(method, params = {}) { const id = ++this.id; this.ws.send(JSON.stringify({ id, method, params })); return new Promise((resolve, reject) => this.pending.set(id, { resolve, reject })); }
  async eval(expression, { awaitPromise = true } = {}) {
    const r = await this.send('Runtime.evaluate', { expression, awaitPromise, returnByValue: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
    return r.result.value;
  }
  close() { try { this.ws.close(); } catch {} }
}

const browserPath = findBrowser();
if (!browserPath) {
  const msg = 'browser-e2e.test.mjs skipped: no Chrome/Chromium found (set CHROME_PATH to run it)';
  if (process.env.REQUIRE_BROWSER === '1') { console.error(msg); process.exit(1); }
  console.log(msg); process.exit(0);
}

const appPort = await freePort(), cdpPort = await freePort();
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'aud-e2e-'));
const server = spawn(process.execPath, [path.join(root, 'launch-designer.mjs'), '--no-browser'], { env: { ...process.env, ASTRO_UI_DESIGNER_PORT: String(appPort), ASTRO_UI_DESIGNER_HOST: '127.0.0.1', ASTRO_UI_DESIGNER_E2E: '1' }, stdio: ['ignore', 'ignore', 'inherit'] });
const chrome = spawn(browserPath, ['--headless=new', '--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage', '--hide-scrollbars', `--remote-debugging-port=${cdpPort}`, `--user-data-dir=${profile}`, 'about:blank'], { stdio: 'ignore' });
let cdp, failed = 0;
try {
  const appUrl = `http://127.0.0.1:${appPort}/?nostart`;
  await waitFor(() => fetch(`http://127.0.0.1:${appPort}/`).then(r => r.ok), { label: 'designer server' });
  const target = await waitFor(async () => (await (await fetch(`http://127.0.0.1:${cdpPort}/json/list`)).json()).find(t => t.type === 'page'), { label: 'Chrome DevTools' });
  cdp = new Cdp(target.webSocketDebuggerUrl); await cdp.open();
  await cdp.send('Page.enable'); await cdp.send('Runtime.enable');
  const widths = String(process.env.E2E_WIDTHS || '1440,1024').split(',').map(Number).filter(Boolean);
  for (const [i, width] of widths.entries()) {
    await cdp.send('Emulation.setDeviceMetricsOverride', { width, height: width >= 1280 ? 900 : 768, deviceScaleFactor: 1, mobile: false });
    await cdp.send('Page.navigate', { url: appUrl });
    await waitFor(() => cdp.eval(`Boolean(window.AstroUIDesigner && document.querySelector('.palette-item'))`), { label: 'designer boot' });
    await cdp.eval(`new Promise((res, rej) => { const s = document.createElement('script'); s.src = '/__e2e/scenarios.js'; s.onload = res; s.onerror = () => rej(new Error('scenario script not served')); document.head.appendChild(s); })`);
    const names = i === 0 ? null : WIDTH_SENSITIVE;
    const results = await cdp.eval(`window.__AUD_E2E.run(${names ? JSON.stringify(names) : ''})`);
    for (const r of results) { console.log(`${r.ok ? 'PASS' : 'FAIL'} [${width}px] ${r.name} (${r.ms} ms)${r.ok ? '' : ` — ${r.error}`}`); if (!r.ok) failed++; }
  }
} catch (e) {
  console.error(`browser-e2e harness error: ${e.message}`); failed++;
} finally {
  cdp?.close(); chrome.kill('SIGTERM'); server.kill('SIGTERM');
  await sleep(200); fs.rmSync(profile, { recursive: true, force: true });
}
if (failed) { console.error(`browser-e2e.test.mjs: ${failed} failure(s)`); process.exit(1); }
console.log('browser-e2e.test.mjs passed');
