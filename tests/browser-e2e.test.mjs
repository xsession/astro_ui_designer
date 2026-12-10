// Runs tests/e2e/scenarios.js inside the real designer page served by the real
// launcher, in headless Chrome/Chromium over the DevTools protocol.
// - Browser: $CHROME_PATH, or the first of chromium / google-chrome / … on PATH.
// - Without a browser the suite is skipped (exit 0) unless REQUIRE_BROWSER=1.
// - E2E_WIDTHS=1440,1024 controls the viewport passes (first width runs every
//   scenario, later widths re-run the width-sensitive ones).
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const WIDTH_SENSITIVE = ['responsive', 'themes', 'menus', 'layers', 'fields', 'autoLayout', 'designAgent'];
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
    await new Promise((resolve, reject) => {
      const timeout = setTimeout(() => reject(new Error('CDP socket did not open')), 5000);
      this.ws.onopen = () => { clearTimeout(timeout); resolve(); };
      this.ws.onerror = () => { clearTimeout(timeout); reject(new Error('CDP socket failed')); };
    });
    this.ws.onmessage = ev => { const msg = JSON.parse(ev.data); const p = this.pending.get(msg.id); if (p) { this.pending.delete(msg.id); msg.error ? p.reject(new Error(msg.error.message)) : p.resolve(msg.result); } };
  }
  send(method, params = {}) {
    const id = ++this.id;
    return new Promise((resolve, reject) => {
      const timeout = setTimeout(() => {
        this.pending.delete(id);
        reject(new Error(`CDP timeout on ${method}`));
      }, 45000);
      this.pending.set(id, {
        resolve: result => { clearTimeout(timeout); resolve(result); },
        reject: error => { clearTimeout(timeout); reject(error); },
      });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }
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
const model = http.createServer(async (req, res) => {
  res.setHeader('Content-Type', 'application/json');
  if (req.url === '/v1/models') return res.end(JSON.stringify({ data: [{ id: 'designer-test' }] }));
  let body = '';
  for await (const chunk of req) body += chunk;
  const { messages, tools, model: modelId } = JSON.parse(body);
  if(modelId==='designer-error'){res.statusCode=503;return res.end(JSON.stringify({error:'fixture unavailable'}));}
  const request = messages.findLast(message => message.role === 'user').content;
  const [context, task] = request.split('\n\n', 2);
  const target = JSON.parse(context.slice('Context: '.length)).selection[0].id;
  const action = { name: 'update', arguments: JSON.stringify({ id: target, text: task }) };
  const system = messages[0].content;
  const selected = task === 'A reviewed heading';
  const invalid = tools.some(tool => tool.function.name === 'export') || modelId !== 'designer-test' ||
    !system.includes('Personal browser instructions.') || !system.includes('Project browser instructions.') ||
    system.includes('Personal fallback recipe.') || system.includes('Project typography recipe.') !== selected;
  const message = invalid ? { content: 'Unexpected model configuration.' }
    : messages.at(-1).role === 'tool' ? { content: 'Updated the text in the draft.' }
      : { tool_calls: [{ id: 'edit', type: 'function', function: action }] };
  res.end(JSON.stringify({ choices: [{ message }] }));
});
await new Promise((resolve, reject) => model.once('error', reject).listen(0, '127.0.0.1', resolve));
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'aud-e2e-'));
const fixtures = fs.mkdtempSync(path.join(os.tmpdir(), 'aud-e2e-context-'));
const project = path.join(fixtures, 'project'), personal = path.join(fixtures, 'personal');
const projectSkill = path.join(project, '.agents', 'skills', 'typography');
const personalSkill = path.join(personal, 'skills', 'typography');
fs.mkdirSync(projectSkill, { recursive: true });
fs.mkdirSync(personalSkill, { recursive: true });
fs.writeFileSync(path.join(project, 'AGENTS.md'), 'Project browser instructions.');
fs.writeFileSync(path.join(personal, 'AGENTS.md'), 'Personal browser instructions.');
fs.writeFileSync(path.join(projectSkill, 'SKILL.md'), '---\ndescription: Browser exercise\n---\nProject typography recipe.');
fs.writeFileSync(path.join(personalSkill, 'SKILL.md'), 'Personal fallback recipe.');
const gitProject=path.join(fixtures,'git-project');fs.mkdirSync(gitProject,{recursive:true});fs.writeFileSync(path.join(gitProject,'demo.txt'),'original\n');
let gitAvailable=true;
for(const args of [['init','-q'],['config','user.name','Workbench Test'],['config','user.email','workbench@example.invalid'],['add','demo.txt'],['commit','-qm','Initial fixture']]){const result=spawnSync('git',['-C',gitProject,...args],{encoding:'utf8'});if(result.status!==0){gitAvailable=false;break}}

const sessionToken = 'browser-e2e-session-token-0123456789abcdef';
const server = spawn(process.execPath, [path.join(root, 'launch-designer.mjs'), '--no-browser'], { env: { ...process.env, ASTRO_UI_DESIGNER_PORT: String(appPort), ASTRO_UI_DESIGNER_HOST: '127.0.0.1', ASTRO_UI_DESIGNER_E2E: '1', ASTRO_UI_DESIGNER_TOKEN: sessionToken, LLM_BASE_URL: `http://127.0.0.1:${model.address().port}/v1`, AUD_AGENT_HOME: personal }, stdio: ['ignore', 'ignore', 'inherit'] });
const browserArgs = ['--headless=new', '--no-sandbox', '--no-first-run', '--disable-gpu', '--disable-dev-shm-usage', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--hide-scrollbars'];
if (path.basename(browserPath).startsWith('vivaldi')) browserArgs.push('--disable-vivaldi');
const chrome = spawn(browserPath, [...browserArgs, `--remote-debugging-port=${cdpPort}`, `--user-data-dir=${profile}`, 'about:blank'], { stdio: 'ignore' });
let cdp, failed = 0;
try {
  const appUrl = `http://127.0.0.1:${appPort}/?nostart`;
  const localFetch = url => fetch(url, { signal: AbortSignal.timeout(1000) });
  await waitFor(() => localFetch(`http://127.0.0.1:${appPort}/styles.css`).then(r => r.ok), { label: 'designer server' });
  const target = await waitFor(async () => (await (await localFetch(`http://127.0.0.1:${cdpPort}/json/list`)).json()).find(t => t.type === 'page'), { label: 'Chrome DevTools' });
  cdp = new Cdp(target.webSocketDebuggerUrl); await cdp.open();
  await cdp.send('Page.enable'); await cdp.send('Runtime.enable');
  await cdp.send('Network.enable');
  await cdp.send('Network.setCookie', { name: `aud_session_${appPort}`, value: sessionToken, url: `http://127.0.0.1:${appPort}/`, httpOnly: true, sameSite: 'Lax' });
  const widths = String(process.env.E2E_WIDTHS || '1440,1024').split(',').map(Number).filter(Boolean);
  for (const [i, width] of widths.entries()) {
    await cdp.send('Emulation.setDeviceMetricsOverride', { width, height: width >= 1280 ? 900 : 768, deviceScaleFactor: 1, mobile: false });
    const viewportUrl = `${appUrl}&width=${width}`;
    await cdp.send('Page.navigate', { url: viewportUrl });
    await waitFor(() => cdp.eval(`location.href === ${JSON.stringify(viewportUrl)} && Boolean(window.AstroUIDesigner && document.querySelector('#artboard .designer-node'))`),
      { label: `designer boot at ${width}px` });
    await cdp.eval(`new Promise((res, rej) => { const s = document.createElement('script'); s.src = '/__e2e/scenarios.js'; s.onload = res; s.onerror = () => rej(new Error('scenario script not served')); document.head.appendChild(s); })`);
    await cdp.eval(`window.__AUD_E2E_AGENT_WORKSPACE = ${JSON.stringify(project)}`);
    await cdp.eval(`window.__AUD_E2E_GIT_WORKSPACE = ${JSON.stringify(gitAvailable?gitProject:'')}`);
    const names = process.env.E2E_SCENARIOS?.split(',').filter(Boolean) ||
      (i === 0 ? await cdp.eval('window.__AUD_E2E.names') : WIDTH_SENSITIVE);
    for (const name of names) {
      let result;
      try {
        [result] = await cdp.eval(`window.__AUD_E2E.run(${JSON.stringify([name])})`);
      } catch (error) {
        throw new Error(`[${width}px] ${name}: ${error.message}`);
      }
      const { ok, ms, error } = result;
      console.log(`${ok ? 'PASS' : 'FAIL'} [${width}px] ${name} (${ms} ms)${ok ? '' : ` — ${error}`}`);
      if (!ok) failed++;
    }
  }
} catch (e) {
  console.error(`browser-e2e harness error: ${e.message}`); failed++;
} finally {
  cdp?.close(); chrome.kill('SIGTERM'); server.kill('SIGTERM');
  model.close();
  await sleep(200); fs.rmSync(profile, { recursive: true, force: true });
  fs.rmSync(fixtures, { recursive: true, force: true });
}
if (failed) { console.error(`browser-e2e.test.mjs: ${failed} failure(s)`); process.exit(1); }
console.log('browser-e2e.test.mjs passed');
