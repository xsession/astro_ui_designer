// The pixel view of a display screen, used the way a person uses it: with the mouse and the keyboard only.
//
// The real launcher serves the real designer to headless Chrome. Everything that is DONE goes through the browser's
// input pipeline (Input.dispatchMouseEvent / dispatchKeyEvent): the pointer travels to a place, a button goes down,
// a key is pressed. No element is clicked by script, no command is run by name, no state is set from outside.
// Script is used only to LOOK: where a control is on the screen (and that nothing covers it there), what the canvas
// shows, what the design holds.
//
// The one thing done for the user beforehand is what the embeddyn Lab does before it shows the designer: the folder
// of the display (with embeddyn-display.json) is opened as the workspace.
//
//   node tests/display-pixels-human.test.mjs            HUMAN_SHOTS=dir keeps a screenshot of every step
// Without Chrome/Chromium the test is skipped (exit 0) unless REQUIRE_BROWSER=1.
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function findBrowser() {
  if (process.env.CHROME_PATH && fs.existsSync(process.env.CHROME_PATH)) return process.env.CHROME_PATH;
  for (const n of ['chromium', 'chromium-browser', 'google-chrome', 'google-chrome-stable', 'microsoft-edge', 'brave-browser']) {
    const r = spawnSync(process.platform === 'win32' ? 'where' : 'which', [n], { encoding: 'utf8' });
    if (r.status === 0 && r.stdout.trim()) return r.stdout.trim().split(/\r?\n/)[0];
  }
  return '';
}
const browserPath = findBrowser();
if (!browserPath) {
  const msg = 'display-pixels-human.test.mjs skipped: no Chrome/Chromium found (set CHROME_PATH to run it)';
  if (process.env.REQUIRE_BROWSER === '1') { console.error(msg); process.exit(1); }
  console.log(msg); process.exit(0);
}
const freePort = () => new Promise((resolve) => { const s = net.createServer(); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => resolve(p)); }); });
async function waitFor(fn, label, timeout = 15000) {
  const end = Date.now() + timeout; let last;
  while (Date.now() < end) { try { const v = await fn(); if (v) return v; } catch (e) { last = e; } await sleep(80); }
  throw new Error(`Timed out waiting for ${label}${last ? `: ${last.message}` : ''}`);
}

// ---- the browser ----------------------------------------------------------------------------------------------------
let socket, seq = 0; const pending = new Map(), pageErrors = [];
function cdp(method, params = {}) {
  const id = ++seq;
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => { pending.delete(id); reject(new Error(`CDP timeout on ${method}`)); }, 20000);
    pending.set(id, (m) => { clearTimeout(timer); m.error ? reject(new Error(`${method}: ${m.error.message}`)) : resolve(m.result); });
    socket.send(JSON.stringify({ id, method, params }));
  });
}
// LOOKING: read something off the page.
async function look(expression) {
  const r = await cdp('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
  return r.result.value;
}

// ---- the hands ------------------------------------------------------------------------------------------------------
const CTRL = 2, SHIFT = 8;
const pointer = { x: 5, y: 5, buttons: 0 };
let held = 0;   // modifier keys held down
async function moveTo(x, y) {
  const steps = Math.max(2, Math.min(12, Math.round(Math.hypot(x - pointer.x, y - pointer.y) / 30)));
  const x0 = pointer.x, y0 = pointer.y;
  for (let i = 1; i <= steps; i++) {
    pointer.x = x0 + (x - x0) * i / steps; pointer.y = y0 + (y - y0) * i / steps;
    await cdp('Input.dispatchMouseEvent', { type: 'mouseMoved', x: pointer.x, y: pointer.y, button: pointer.buttons ? 'left' : 'none', buttons: pointer.buttons, modifiers: held });
    await sleep(12);
  }
}
async function press() { pointer.buttons = 1; await cdp('Input.dispatchMouseEvent', { type: 'mousePressed', x: pointer.x, y: pointer.y, button: 'left', buttons: 1, clickCount: 1, modifiers: held }); }
async function release() { pointer.buttons = 0; await cdp('Input.dispatchMouseEvent', { type: 'mouseReleased', x: pointer.x, y: pointer.y, button: 'left', buttons: 0, clickCount: 1, modifiers: held }); }
async function clickAt(x, y) { await moveTo(x, y); await sleep(40); await press(); await sleep(40); await release(); await sleep(120); }
async function wheel(notches) {   // one notch of a mouse wheel; up is negative
  for (let i = 0; i < Math.abs(notches); i++) {
    await cdp('Input.dispatchMouseEvent', { type: 'mouseWheel', x: pointer.x, y: pointer.y, deltaX: 0, deltaY: notches < 0 ? -100 : 100, modifiers: held });
    await sleep(150);
  }
}
const KEYS = {
  Control: ['Control', 'ControlLeft', 17], Shift: ['Shift', 'ShiftLeft', 16], Equal: ['=', 'Equal', 187], Minus: ['-', 'Minus', 189],
  Digit0: ['0', 'Digit0', 48], Enter: ['Enter', 'Enter', 13], Escape: ['Escape', 'Escape', 27], KeyS: ['s', 'KeyS', 83], KeyP: ['p', 'KeyP', 80],
  ArrowLeft: ['ArrowLeft', 'ArrowLeft', 37], ArrowUp: ['ArrowUp', 'ArrowUp', 38], ArrowRight: ['ArrowRight', 'ArrowRight', 39], ArrowDown: ['ArrowDown', 'ArrowDown', 40],
};
async function keyDown(name) {
  const [key, code, vk] = KEYS[name];
  if (name === 'Control') held |= CTRL; if (name === 'Shift') held |= SHIFT;
  await cdp('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: held & SHIFT && key.length === 1 ? key.toUpperCase() : key, code, windowsVirtualKeyCode: vk, modifiers: held });
}
async function keyUp(name) {
  const [key, code, vk] = KEYS[name];
  if (name === 'Control') held &= ~CTRL; if (name === 'Shift') held &= ~SHIFT;
  await cdp('Input.dispatchKeyEvent', { type: 'keyUp', key, code, windowsVirtualKeyCode: vk, modifiers: held });
}
// "Control+Shift+KeyP": the modifiers go down, the key is struck, the modifiers come up.
async function chord(combo) {
  const names = combo.split('+');
  for (const n of names) { await keyDown(n); await sleep(25); }
  for (const n of names.reverse()) { await keyUp(n); await sleep(25); }
  await sleep(150);
}
async function type(text) {
  for (const ch of text) {
    const vk = ch.toUpperCase().charCodeAt(0);
    await cdp('Input.dispatchKeyEvent', { type: 'keyDown', key: ch, code: /[a-z]/i.test(ch) ? `Key${ch.toUpperCase()}` : '', windowsVirtualKeyCode: vk, text: ch });
    await cdp('Input.dispatchKeyEvent', { type: 'keyUp', key: ch, windowsVirtualKeyCode: vk });
    await sleep(35);
  }
  await sleep(200);
}

// ---- the eyes -------------------------------------------------------------------------------------------------------
// Where a control is, if a person can see and hit it: on screen, and the topmost thing at its middle.
const FIND = `(pick)=>{const el=typeof pick==='function'?pick():document.querySelector(pick);if(!el)return {missing:true};
  const r=el.getBoundingClientRect();if(!r.width||!r.height||el.hidden)return {hidden:true};
  const x=Math.min(innerWidth-2,Math.max(1,r.left+r.width/2)),y=Math.min(innerHeight-2,Math.max(1,r.top+r.height/2)),top=document.elementFromPoint(x,y);
  return {x,y,left:r.left,top:r.top,width:r.width,height:r.height,covered:!(top&&(top===el||el.contains(top)||top.contains(el)&&top.classList.contains('designer-node')===false&&false)),coveredBy:top&&top!==el&&!el.contains(top)?(top.id||top.className||top.tagName):''}}`;
async function see(pick, what) {
  const spot = await look(`(${FIND})(${pick.startsWith('()') ? pick : JSON.stringify(pick)})`);
  assert.ok(!spot.missing, `${what} is on the page`);
  assert.ok(!spot.hidden, `${what} is shown`);
  assert.ok(!spot.covered, `${what} can be clicked (it is under ${spot.coveredBy})`);
  return spot;
}
const click = async (pick, what) => { const s = await see(pick, what); await clickAt(s.x, s.y); return s; };
const TITLE = `()=>[...document.querySelectorAll('#artboard [data-node-id]')].find(e=>!e.querySelector('[data-node-id]')&&[...e.childNodes].some(n=>n.nodeType===3&&n.textContent.trim()==='Pump'))`;

// What the pixel view shows: the size of a panel pixel on screen, the gap, and the panel's picture one value a pixel
// (read at the middle of each drawn pixel).
const PICTURE = `()=>{const c=document.querySelector('.display-pixel-view');if(!c)return null;
  const cell=Number(c.dataset.cell),gap=Number(c.dataset.gap),w=c.width/cell,h=c.height/cell,d=c.getContext('2d').getImageData(0,0,c.width,c.height).data;
  const at=(x,y)=>{const i=(y*c.width+x)*4;return (d[i]<<16)|(d[i+1]<<8)|d[i+2]};
  const colours=new Set(),rows=[];let lit=0;const mid=Math.floor((cell-gap)/2);
  for(let y=0;y<h;y++){let row='';for(let x=0;x<w;x++){const v=at(x*cell+mid,y*cell+mid);colours.add(v);const on=v===0x7fd4ff;row+=on?'#':'.';if(on)lit++}rows.push(row)}
  let gapsDark=gap>0;if(gap)for(let x=0;x<w&&gapsDark;x++)for(let y=0;y<c.height;y+=3)if(at(x*cell+cell-1,y)!==0){gapsDark=false;break}
  if(gap)for(let y=0;y<h&&gapsDark;y++)for(let x=0;x<c.width;x+=3)if(at(x,y*cell+cell-1)!==0){gapsDark=false;break}
  const r=c.getBoundingClientRect();
  return {cell,gap,w,h,lit,rows,colours:[...colours].map(v=>'#'+v.toString(16).padStart(6,'0')).sort(),gapsDark,screen:{left:r.left,top:r.top,width:r.width,height:r.height},quantized:c.dataset.quantized}}`;
const picture = () => look(`(${PICTURE})()`);
// The lit pixels of the title, as rows relative to the first lit pixel: its shape, wherever it stands.
function shapeOf(pic, band) {
  const rows = pic.rows.slice(band.y0, band.y1);
  let minX = Infinity, maxX = -1, minY = Infinity, maxY = -1;
  rows.forEach((row, y) => { for (let x = 0; x < row.length; x++) if (row[x] === '#') { minX = Math.min(minX, x); maxX = Math.max(maxX, x); minY = Math.min(minY, y); maxY = Math.max(maxY, y); } });
  if (maxX < 0) return { x: null, y: null, shape: '' };
  return { x: minX, y: band.y0 + minY, shape: rows.slice(minY, maxY + 1).map((r) => r.slice(minX, maxX + 1)).join('\n') };
}
const zoom = () => look(`Number(document.querySelector('#zoom-label').textContent.replace('%',''))`);
const titleModel = () => look(`(()=>{const p=AstroUIDesigner.getProject(),n=p.pages[0].root.children[0].children.find(c=>c.name==='title');return {left:parseFloat(n.style.base.left),top:parseFloat(n.style.base.top)}})()`);
const whole = { y0: 0, y1: 31 };   // the rows above the bar (it starts at row 32): where the title is looked for
const settled = async () => { await sleep(350); return picture(); };

// ---- the stage ------------------------------------------------------------------------------------------------------
const appPort = await freePort(), cdpPort = await freePort();
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'aud-human-chrome-'));
const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'aud-human-display-'));
// A 128 x 64 one-colour OLED with blue pixels; the title is short so it can be moved about on the glass.
fs.writeFileSync(path.join(folder, 'embeddyn-display.json'), JSON.stringify({ width: 128, height: 64, mono: true, title: 'Pump', controller: 'ssd1306', color: '#7fd4ff' }));
const token = 'display-human-session-token-0123456789abcdef';
const server = spawn(process.execPath, [path.join(root, 'launch-designer.mjs'), '--no-browser'], {
  env: { ...process.env, ASTRO_UI_DESIGNER_PORT: String(appPort), ASTRO_UI_DESIGNER_HOST: '127.0.0.1', ASTRO_UI_DESIGNER_TOKEN: token }, stdio: ['ignore', 'ignore', 'inherit'] });
const chrome = spawn(browserPath, [...(path.basename(browserPath).startsWith('vivaldi') ? ['--disable-vivaldi'] : []), '--headless=new', '--no-sandbox', '--no-first-run', '--disable-gpu', '--disable-dev-shm-usage', '--hide-scrollbars',
  '--disable-background-timer-throttling', '--disable-renderer-backgrounding', `--remote-debugging-port=${cdpPort}`, `--user-data-dir=${profile}`, 'about:blank'], { stdio: 'ignore' });

const shots = process.env.HUMAN_SHOTS ? path.resolve(process.env.HUMAN_SHOTS) : '';
let shotNo = 0;
async function shot(name) {
  if (!shots) return;
  fs.mkdirSync(shots, { recursive: true });
  const r = await cdp('Page.captureScreenshot', { format: 'png' });
  fs.writeFileSync(path.join(shots, `${String(++shotNo).padStart(2, '0')}-${name}.png`), Buffer.from(r.data, 'base64'));
}
let stepNo = 0, failure = null;
async function step(name, run) {
  const started = Date.now();
  try { await run(); console.log(`PASS ${String(++stepNo).padStart(2)}. ${name} (${Date.now() - started} ms)`); await shot(name.replace(/[^a-z0-9]+/gi, '-').toLowerCase()); }
  catch (error) { await shot(`FAILED-${name.replace(/[^a-z0-9]+/gi, '-').toLowerCase()}`).catch(() => {}); throw new Error(`step "${name}": ${error.message}`); }
}

try {
  const base = `http://127.0.0.1:${appPort}`;
  await waitFor(() => fetch(`${base}/styles.css`, { signal: AbortSignal.timeout(1000) }).then((r) => r.ok), 'the designer server');
  // what the Lab does before it frames the designer: the display's folder is the workspace
  const opened = await fetch(`${base}/api/workspace/open`, { method: 'POST', headers: { 'content-type': 'application/json', 'X-AUD-Token': token, cookie: `aud_session_${appPort}=${token}` }, body: JSON.stringify({ rootPath: folder }) });
  assert.equal(opened.status, 200, `the workspace opens (${await opened.text().catch(() => '')})`);

  const target = await waitFor(async () => (await (await fetch(`http://127.0.0.1:${cdpPort}/json/list`)).json()).find((t) => t.type === 'page'), 'Chrome DevTools');
  socket = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => { socket.onopen = resolve; socket.onerror = () => reject(new Error('CDP socket failed')); });
  socket.onmessage = (ev) => {
    const m = JSON.parse(ev.data);
    if (m.id && pending.has(m.id)) { const p = pending.get(m.id); pending.delete(m.id); p(m); }
    else if (m.method === 'Runtime.exceptionThrown') pageErrors.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text);
  };
  await cdp('Page.enable'); await cdp('Runtime.enable'); await cdp('Network.enable');
  await cdp('Network.setCookie', { name: `aud_session_${appPort}`, value: token, url: `${base}/`, httpOnly: true, sameSite: 'Lax' });
  await cdp('Emulation.setDeviceMetricsOverride', { width: 1600, height: 900, deviceScaleFactor: 1, mobile: false });
  await cdp('Page.navigate', { url: `${base}/?display` });

  let fitZoom;

  await step('the screen opens as the panel shows it', async () => {
    await waitFor(() => look(`Boolean(document.querySelector('.display-pixel-view')?.dataset.quantized)`), 'the pixel view');
    const pic = await settled();
    assert.deepEqual([pic.w, pic.h], [128, 64], 'the picture has the panel\'s pixels, no more');
    assert.equal(pic.quantized, 'true');
    assert.deepEqual(pic.colours, ['#06080a', '#7fd4ff'], 'a one-colour panel shows two colours: unlit and lit, no grey');
    assert.ok(pic.lit > 40, 'the title and the bar are lit');
    fitZoom = await zoom();
    assert.ok(Number.isInteger(fitZoom / 100) && fitZoom >= 300, `the glass is magnified by a whole number so that it fills the canvas (${fitZoom} %)`);
    assert.ok(pic.screen.left >= 0 && pic.screen.left + pic.screen.width <= 1600, 'the whole glass is on screen');
    assert.ok(pic.gap >= 1 && pic.gapsDark, 'the gap between the pixels is drawn, dark');
    assert.equal(pic.cell * 100, fitZoom, 'a panel pixel is a whole number of screen pixels');
    const button = await see('#pixel-view-btn', 'the px (pixel view) button');
    assert.ok(button.width > 20);
    assert.equal(await look(`document.querySelector('#pixel-view-btn').getAttribute('aria-pressed')`), 'true', 'the px button shows that the view is on');
    assert.match(await look(`document.querySelector('#viewport-label').textContent`), /1 bit · \d+ grey pixels? forced on or off/, 'the label says what the panel did to the drawing');
  });

  await step('Ctrl + mouse wheel over the glass zooms one whole step a notch', async () => {
    const pic = await picture();
    await moveTo(pic.screen.left + pic.screen.width / 2, pic.screen.top + pic.screen.height / 2);
    await keyDown('Control'); await wheel(-2); await keyUp('Control');
    assert.equal(await zoom(), fitZoom + 200);
    const closer = await settled();
    assert.equal(closer.cell * 100, fitZoom + 200);
    assert.ok(closer.gapsDark);
    await keyDown('Control'); await wheel(3); await keyUp('Control');
    assert.equal(await zoom(), fitZoom - 100);
  });

  await step('Ctrl+= and Ctrl+- zoom in whole steps, Ctrl+0 is one screen pixel a panel pixel', async () => {
    await chord('Control+Equal');
    assert.equal(await zoom(), fitZoom);
    await chord('Control+Minus'); await chord('Control+Minus');
    assert.equal(await zoom(), fitZoom - 200);
    await chord('Control+Digit0');
    assert.equal(await zoom(), 100);
    const actual = await settled();
    assert.deepEqual([actual.cell, actual.gap, actual.screen.width, actual.screen.height], [1, 0, 128, 64], 'at 100 % the glass is its real pixel size and has no gaps');
    await chord('Control+Equal'); await chord('Control+Equal');
    const three = await settled();
    assert.deepEqual([await zoom(), three.cell, three.gap], [300, 3, 1], 'the gaps come back as soon as a pixel is three screen pixels wide');
  });

  await step('Ctrl+Shift+0 fits the glass again', async () => {
    await chord('Control+Shift+Digit0');
    assert.equal(await zoom(), fitZoom);
    const pic = await settled();
    assert.ok(pic.screen.left >= 0 && pic.screen.top >= 0 && pic.screen.left + pic.screen.width <= 1600 && pic.screen.top + pic.screen.height <= 900);
  });

  await step('the zoom menu offers the display steps; 800 % is picked with the mouse', async () => {
    await click('#zoom-label', 'the zoom percentage');
    const entries = await look(`[...document.querySelectorAll('.zoom-menu [data-zoom]')].map(b=>b.textContent.trim())`);
    assert.ok(entries.includes('800%') && entries.includes('3200%') && entries[0] === 'Fit display', `display zoom steps (${entries.join(', ')})`);
    await click(`()=>[...document.querySelectorAll('.zoom-menu [data-zoom]')].find(b=>b.textContent.trim()==='800%')`, 'the 800% entry');
    assert.equal(await zoom(), 800);
    assert.deepEqual([(await settled()).cell, (await picture()).gap], [8, 1]);
    await chord('Control+Shift+Digit0');
  });

  await step('clicking the title selects it; the selection shows over the pixels', async () => {
    const title = await see(TITLE, 'the title on the glass');
    const pic = await picture(), z = pic.cell;
    const band = { y0: Math.max(0, Math.floor((title.top - pic.screen.top) / z) - 1), y1: Math.ceil((title.top + title.height - pic.screen.top) / z) + 1 };
    assert.ok(shapeOf(pic, band).shape.includes('#'), 'the title is drawn in lit pixels where the widget is');
    await clickAt(title.x, title.y);
    assert.equal(await look(`(${TITLE})().classList.contains('selected')`), true);
    const overlay = await look(`(()=>{const o=document.querySelector('#artboard > .manual-selection-overlay'),c=document.querySelector('.display-pixel-view');if(!o)return null;return {above:Number(getComputedStyle(o).zIndex)>Number(getComputedStyle(c).zIndex),w:o.getBoundingClientRect().width}})()`);
    assert.ok(overlay && overlay.above && overlay.w > 0, 'the selection frame is above the pixel view');
  });

  await step('dragging the title moves it; the pixels follow while the button is still down', async () => {
    const before = await picture(), was = shapeOf(before, whole), model0 = await titleModel(), z = before.cell;
    const title = await see(TITLE, 'the title');
    await moveTo(title.x, title.y); await press();
    await moveTo(title.x + 20 * z, title.y + 2 * z);
    const during = await settled();
    // the pointer went 20 panel pixels right and 2 down (well clear of the bar); the designer's snapping may pull the widget a pixel or two
    // to a neighbour's edge, as it does for any drag
    const mid = shapeOf(during, whole);
    assert.notDeepEqual(during.rows, before.rows, 'the picture changes before the mouse button is let go');
    assert.ok(Math.abs(mid.x - was.x - 20) <= 3 && Math.abs(mid.y - was.y - 2) <= 3, `the title is under the pointer while it is dragged (${mid.x - was.x}, ${mid.y - was.y})`);
    await release();
    const after = await settled(), now = shapeOf(after, whole), model1 = await titleModel();
    const moved = [model1.left - model0.left, model1.top - model0.top];
    assert.ok(moved.every(Number.isInteger), `the design holds the new place in whole panel pixels (${moved})`);
    assert.deepEqual([now.x - was.x, now.y - was.y], moved, 'the lit pixels moved by what the design says');
    assert.deepEqual([now.x, now.y], [mid.x, mid.y], 'letting go leaves the title where it was shown');
    assert.equal(now.shape, was.shape, 'the title has the same pixels in its new place');
    assert.equal(after.lit, before.lit);
  });

  // On a display screen an arrow key is one panel pixel (elsewhere it is the 8-pixel step, and Alt makes it one).
  await step('the arrow keys nudge it one panel pixel a press', async () => {
    const was = shapeOf(await picture(), whole), model0 = await titleModel();
    for (let i = 0; i < 3; i++) await chord('ArrowRight');
    await chord('ArrowDown');
    const now = shapeOf(await settled(), whole), model1 = await titleModel();
    assert.deepEqual([model1.left - model0.left, model1.top - model0.top], [3, 1]);
    assert.deepEqual([now.x - was.x, now.y - was.y, now.shape === was.shape], [3, 1, true], 'three pixels right and one down on the glass, the same shape');
  });

  await step('the px button switches to the smooth drawing and back', async () => {
    const lit = (await picture()).lit;
    await click('#pixel-view-btn', 'the px (pixel view) button');
    assert.equal(await picture(), null, 'no pixel view');
    assert.equal(await look(`document.querySelector('#pixel-view-btn').getAttribute('aria-pressed')`), 'false');
    assert.doesNotMatch(await look(`document.querySelector('#viewport-label').textContent`), /1 bit/);
    await see(TITLE, 'the title in the smooth drawing');
    await click('#pixel-view-btn', 'the px (pixel view) button');
    const back = await settled();
    assert.equal(back.lit, lit, 'the same picture as before');
    assert.equal(await look(`document.querySelector('#pixel-view-btn').getAttribute('aria-pressed')`), 'true');
  });

  await step('the command palette (Ctrl+Shift+P) finds the pixel view by typing "pixel"', async () => {
    await chord('Control+Shift+KeyP');
    await type('pixel view');
    await chord('Enter');
    await sleep(300);
    assert.equal(await picture(), null, 'the command switched the pixel view off');
    await chord('Control+Shift+KeyP');
    await type('pixel view');
    await chord('Enter');
    assert.ok(await settled(), 'and on again');
  });

  await step('Ctrl+S writes the design and ui.c with the title where it was put', async () => {
    const model = await titleModel();
    await chord('Control+KeyS');
    const code = await waitFor(() => { const c = fs.readFileSync(path.join(folder, 'ui.c'), 'utf8'); return c.includes(`lv_obj_set_pos(ui_title, ${model.left}, ${model.top})`) && c; }, `ui.c with lv_obj_set_pos(ui_title, ${model.left}, ${model.top})`, 8000);
    assert.match(code, /lv_label_set_text\(ui_title, "Pump"\)/);
    const design = JSON.parse(fs.readFileSync(path.join(folder, 'screen.astro-ui.json'), 'utf8'));
    assert.deepEqual([design.display.width, design.display.height, design.display.color], [128, 64, '#7fd4ff'], 'the design keeps the panel it was drawn for');
  });

  assert.deepEqual(pageErrors, [], 'the page threw no error');
} catch (error) {
  failure = error;
} finally {
  try { socket?.close(); } catch { /* closed */ }
  chrome.kill('SIGTERM'); server.kill('SIGTERM');
  await sleep(250);
  fs.rmSync(profile, { recursive: true, force: true });
  fs.rmSync(folder, { recursive: true, force: true });
}
if (failure) { console.error(`display-pixels-human.test.mjs FAILED: ${failure.message}`); process.exit(1); }
console.log('display-pixels-human.test.mjs passed');
