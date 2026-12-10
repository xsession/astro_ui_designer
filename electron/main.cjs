const { app, BrowserWindow, dialog, shell } = require('electron');
const { spawn } = require('node:child_process');
const path = require('node:path');
const crypto = require('node:crypto');
const fs = require('node:fs');

let backend;
let window;
let quitting = false;
const smoke = process.argv.includes('--smoke-test');
// The designer page is only served to a client that presents this session's token.
const sessionToken = crypto.randomBytes(24).toString('hex');

// Up to 1.0.4 the app was named "Astro UI Designer". Keep using that profile folder when it exists,
// so recent projects, shortcuts and learned plugins survive the rename.
try {
  const legacyProfile = path.join(app.getPath('appData'), 'Astro UI Designer');
  if (fs.existsSync(legacyProfile) && !fs.existsSync(app.getPath('userData'))) app.setPath('userData', legacyProfile);
} catch {}

let backendStopPromise;
function stopBackend() {
  if (!backend) return backendStopPromise || Promise.resolve();
  const child = backend;
  backend = null;
  backendStopPromise = new Promise(resolve => {
    if (child.exitCode !== null || child.signalCode !== null) { resolve(); return; }
    const timer = setTimeout(() => { if (child.exitCode === null) child.kill(); }, 6000);
    timer.unref();
    child.once('exit', () => { clearTimeout(timer); resolve(); });
    // Closing the pipe lets the host stop its own preview children and server.
    child.stdin.on('error', () => {});
    child.stdin.end();
  });
  return backendStopPromise;
}

function startBackend() {
  return new Promise((resolve, reject) => {
    const root = app.getAppPath();
    const child = spawn(process.execPath, [path.join(root, 'launch-designer.mjs'), '--no-browser'], {
      cwd: root,
      env: { ...process.env, ELECTRON_RUN_AS_NODE: '1', ASTRO_UI_DESIGNER_HOST: '127.0.0.1', ASTRO_UI_DESIGNER_PORT: smoke ? '0' : (process.env.ASTRO_UI_DESIGNER_DESKTOP_PORT || '18766'), AUD_ELECTRON_PARENT_PIPE: '1', ASTRO_UI_DESIGNER_TOKEN: sessionToken },
      stdio: ['pipe', 'pipe', 'pipe'],
      windowsHide: true,
    });
    backend = child;
    let output = '';
    let settled = false;
    const timer = setTimeout(() => finish(new Error('The designer host did not start within 20 seconds.')), 20000);
    function finish(error, address) {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (error) { stopBackend(); reject(error); } else resolve(address);
    }
    function record(data) {
      output = (output + data.toString()).slice(-30000);
      const match = output.match(/(?:^|\n)AUD_DESIGNER_READY:(http:\/\/127\.0\.0\.1:\d+)(?:\r?\n)/);
      if (match) finish(null, match[1]);
    }
    child.stdout.on('data', record);
    child.stderr.on('data', data => { output = (output + data.toString()).slice(-30000); });
    child.once('error', error => finish(error));
    child.once('exit', code => {
      if (!settled) finish(new Error(`Designer host exited (${code}): ${output.slice(-2000)}`));
      else if (!quitting) {
        dialog.showErrorBox('Designer host stopped', `The local designer host exited unexpectedly (${code}).`);
        app.quit();
      }
    });
  });
}

async function runSmokeTest() {
  const deadline = Date.now() + 20000;
  while (Date.now() < deadline) {
    const result = await window.webContents.executeJavaScript(`(async () => {
      const token = document.querySelector('meta[name="aud-api-token"]')?.content;
      if (!window.AstroUIDesigner || !document.querySelector('#artboard') || !token) return false;
      const response = await fetch('/api/workspace/info', { headers: { 'X-AUD-Token': token } });
      return response.ok && (await response.json()).available === true;
    })()`);
    if (result) { console.log('Electron smoke test passed'); quitting = true; await stopBackend(); app.exit(0); return; }
    await new Promise(resolve => setTimeout(resolve, 200));
  }
  throw new Error('The designer UI or local API did not become ready.');
}

async function launch() {
  const address = await startBackend();
  window = new BrowserWindow({
    width: 1440, height: 900, minWidth: 860, minHeight: 600,
    show: !smoke, title: 'Universal UI Designer', autoHideMenuBar: true,
    webPreferences: { nodeIntegration: false, contextIsolation: true, sandbox: true },
  });
  window.webContents.on('will-navigate', (event, target) => {
    if (new URL(target).origin !== address) { event.preventDefault(); }
  });
  window.webContents.setWindowOpenHandler(({ url }) => {
    try { if (['http:', 'https:'].includes(new URL(url).protocol)) shell.openExternal(url); } catch {}
    return { action: 'deny' };
  });
  await window.loadURL(`${address}/?token=${sessionToken}`);
  if (smoke) await runSmokeTest();
}

const hasLock = smoke || app.requestSingleInstanceLock();
if (!hasLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (!window) return;
    if (window.isMinimized()) window.restore();
    window.focus();
  });
  app.whenReady().then(launch).catch(async error => {
    console.error(error);
    if (!smoke) dialog.showErrorBox('Designer could not start', String(error.message || error));
    quitting = true;
    await stopBackend();
    app.exit(1);
  });
}
app.on('window-all-closed', () => app.quit());
app.on('before-quit', () => { quitting = true; stopBackend(); });
app.on('will-quit', () => { quitting = true; stopBackend(); });
