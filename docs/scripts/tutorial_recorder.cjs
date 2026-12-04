// Electron main process that records one tutorial video.
// Started by docs/scripts/record_tutorials.mjs; not meant to be run by hand.
//
// It loads the designer off-screen, drives it with real mouse and keyboard
// events (plus a drawn cursor, captions and chapter cards), pipes the painted
// frames to ffmpeg, and saves clean screenshots for the written tutorial.
'use strict';
const { app, BrowserWindow } = require('electron');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const args = Object.fromEntries(process.argv.slice(2).filter(a => a.startsWith('--')).map(a => { const [k, ...v] = a.slice(2).split('='); return [k, v.join('=')]; }));
const WIDTH = 1440, HEIGHT = 900, FPS = Number(args.fps || 20);
const scenarioId = args.scenario, outDir = args.out, url = args.url;
const context = JSON.parse(args.context || '{}');

if (args['user-data-dir']) app.setPath('userData', args['user-data-dir']); // a fresh profile: no remembered session or layout
app.commandLine.appendSwitch('force-device-scale-factor', '1');
app.commandLine.appendSwitch('disable-gpu');
app.disableHardwareAcceleration();

const sleep = ms => new Promise(r => setTimeout(r, ms));

// Overlay: cursor, caption, chapter card. Injected after every page load; pointer-events off so it never takes clicks.
const OVERLAY = String.raw`(() => {
  if (window.__tut) return;
  const css = document.createElement('style');
  css.textContent = ${'`'}
  #tut-layer{position:fixed;inset:0;pointer-events:none;z-index:2147483646;font-family:Inter,system-ui,sans-serif}
  #tut-cursor{position:absolute;left:0;top:0;width:26px;height:30px;transform:translate(-200px,-200px);transition:transform .55s cubic-bezier(.3,.7,.2,1);filter:drop-shadow(0 2px 3px rgba(0,0,0,.45))}
  #tut-ring{position:absolute;width:34px;height:34px;margin:-17px 0 0 -17px;border-radius:50%;border:3px solid #fbbf24;opacity:0;transform:scale(.4)}
  #tut-ring.on{animation:tutring .45s ease-out}
  @keyframes tutring{0%{opacity:.95;transform:scale(.4)}100%{opacity:0;transform:scale(1.6)}}
  #tut-caption{position:absolute;left:50%;bottom:46px;transform:translateX(-50%);max-width:900px;padding:12px 22px;border-radius:12px;background:rgba(10,14,22,.88);color:#f8fafc;font-size:21px;line-height:1.35;text-align:center;box-shadow:0 8px 28px rgba(0,0,0,.35);opacity:0;transition:opacity .25s}
  #tut-caption.on{opacity:1}
  #tut-chip{position:absolute;left:50%;transform:translateX(-50%);top:5px;padding:6px 12px;border-radius:999px;background:rgba(10,14,22,.82);color:#cbd5e1;font-size:13px;opacity:0;transition:opacity .25s}
  #tut-chip.on{opacity:1}
  #tut-card{position:absolute;inset:0;display:grid;place-items:center;background:radial-gradient(circle at 30% 20%,#1e3a8a,#0b1020 70%);color:#f8fafc;opacity:0;transition:opacity .35s}
  #tut-card.on{opacity:1}
  #tut-card .box{text-align:center;max-width:980px;padding:0 40px}
  #tut-card .kicker{font-size:18px;letter-spacing:.14em;text-transform:uppercase;color:#93c5fd}
  #tut-card h1{font-size:54px;margin:14px 0 12px;font-weight:700}
  #tut-card p{font-size:24px;color:#cbd5e1;margin:0}
  #tut-layer.hidden{display:none}
  ${'`'};
  document.head.appendChild(css);
  const layer = document.createElement('div'); layer.id = 'tut-layer';
  layer.innerHTML = '<div id="tut-card"><div class="box"><div class="kicker"></div><h1></h1><p></p></div></div><div id="tut-chip"></div><div id="tut-caption"></div><div id="tut-ring"></div>' +
    '<svg id="tut-cursor" viewBox="0 0 26 30"><path d="M2 2 L2 24 L8 18.5 L12.5 28 L16.5 26.2 L12.2 17 L20 17 Z" fill="#fff" stroke="#111" stroke-width="1.6" stroke-linejoin="round"/></svg>';
  document.body.appendChild(layer);
  const $ = s => layer.querySelector(s);
  const visible = el => { const r = el.getBoundingClientRect(), cs = getComputedStyle(el); return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none'; };
  const norm = s => String(s || '').replace(/\s+/g, ' ').trim();
  window.__tut = {
    pos: { x: -200, y: -200 },
    find(spec) {
      const scope = spec.within ? [...document.querySelectorAll(spec.within)].find(visible) : document;
      if (!scope) return null;
      let list;
      if (spec.css) list = [...scope.querySelectorAll(spec.css)];
      else {
        const want = norm(spec.text);
        list = [...scope.querySelectorAll(spec.tags || 'button,a,summary,label,[role=button],[role=menuitem],[role=tab],option,.palette-item,[data-start]')]
          .filter(el => spec.exact === false ? norm(el.textContent).includes(want) : norm(el.textContent) === want || norm(el.getAttribute('aria-label')) === want);
      }
      list = list.filter(el => !el.closest('#tut-layer') && visible(el));
      const el = list[spec.index || 0];
      if (!el) return null;
      el.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      const r = el.getBoundingClientRect();
      return { x: r.left, y: r.top, w: r.width, h: r.height };
    },
    move(x, y) { this.pos = { x, y }; $('#tut-cursor').style.transform = 'translate(' + (x - 2) + 'px,' + (y - 2) + 'px)'; },
    ring(x, y) { const r = $('#tut-ring'); r.style.left = x + 'px'; r.style.top = y + 'px'; r.classList.remove('on'); void r.offsetWidth; r.classList.add('on'); },
    caption(text) { const c = $('#tut-caption'); if (text) { c.textContent = text; c.classList.add('on'); } else c.classList.remove('on'); },
    chip(text) { const c = $('#tut-chip'); if (text) { c.textContent = text; c.classList.add('on'); } else c.classList.remove('on'); },
    card(kicker, title, sub) { const c = $('#tut-card'); if (title) { c.querySelector('.kicker').textContent = kicker || ''; c.querySelector('h1').textContent = title; c.querySelector('p').textContent = sub || ''; c.classList.add('on'); } else c.classList.remove('on'); },
    hide(on) { layer.classList.toggle('hidden', on); },
  };
})()`;

class Recorder {
  constructor(win) {
    this.win = win; this.wc = win.webContents;
    this.latest = null; this.dirty = false; this.jpeg = null;
    this.frames = 0; this.paused = 0; this.pausedAt = 0; this.started = 0;
    this.chapters = []; this.cues = []; this.shots = []; this.caption = null; this.doc = [];
    this.wc.on('paint', (_e, _dirty, image) => { this.latest = image; this.dirty = true; });
  }
  now() { return (Date.now() - this.started - this.paused - (this.pausedAt ? Date.now() - this.pausedAt : 0)) / 1000; }
  startVideo(file) {
    this.ffmpeg = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-c:v', 'mjpeg', '-framerate', String(FPS), '-i', '-',
      '-c:v', 'libx264', '-preset', 'slow', '-crf', '27', '-tune', 'stillimage', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', file], { stdio: ['pipe', 'inherit', 'inherit'] });
    this.ffmpegDone = new Promise(r => this.ffmpeg.on('close', r));
    this.started = Date.now();
    this.timer = setInterval(() => this.pump(), 1000 / FPS / 2);
  }
  pump() {
    if (this.pausedAt || !this.latest) return;
    if (this.dirty || !this.jpeg) { this.jpeg = this.latest.toJPEG(92); this.dirty = false; }
    const due = Math.floor(this.now() * FPS);
    while (this.frames < due) { this.ffmpeg.stdin.write(this.jpeg); this.frames++; }
  }
  pause() { if (!this.pausedAt) { this.pump(); this.pausedAt = Date.now(); } }
  resume() { if (this.pausedAt) { this.paused += Date.now() - this.pausedAt; this.pausedAt = 0; } }
  async stopVideo() { clearInterval(this.timer); this.pump(); this.closeCue(); this.ffmpeg.stdin.end(); await this.ffmpegDone; }
  closeCue() { if (this.caption) { this.caption.end = this.now(); this.cues.push(this.caption); this.caption = null; } }
}

async function main() {
  await app.whenReady();
  const win = new BrowserWindow({ width: WIDTH, height: HEIGHT, show: false, useContentSize: true, webPreferences: { offscreen: true, backgroundThrottling: false } });
  win.webContents.setFrameRate(30);
  const rec = new Recorder(win);
  const wc = win.webContents;
  wc.on('dom-ready', () => wc.executeJavaScript(OVERLAY).catch(() => {}));
  wc.on('console-message', (_e, level, message) => { if (level >= 3) console.error(`[page] ${message}`); });
  const evalJs = (code) => wc.executeJavaScript(code, true);
  const fnCall = (fn, ...a) => evalJs(`(${fn.toString()})(...${JSON.stringify(a)})`);

  fs.mkdirSync(path.join(outDir, scenarioId), { recursive: true });
  for (const f of fs.readdirSync(path.join(outDir, scenarioId))) if (f.endsWith('.png')) fs.unlinkSync(path.join(outDir, scenarioId, f));

  let chapterNo = 0, shotNo = 0;
  const t = {
    context,
    js: (code, ...a) => typeof code === 'function' ? fnCall(code, ...a) : evalJs(code),
    sleep,
    wait: ms => sleep(ms),
    async waitFor(code, { timeout = 20000, label = 'condition' } = {}) {
      const end = Date.now() + timeout;
      while (Date.now() < end) { try { if (await t.js(code)) return true; } catch {} await sleep(150); }
      throw new Error(`Timed out waiting for ${label}`);
    },
    async load(target) {
      await wc.loadURL(target);
      await t.waitFor('Boolean(window.AstroUIDesigner && window.__tut)', { label: 'designer boot' });
      await sleep(900);
    },
    async chapter(title, sub = '', doc = '') {
      chapterNo++;
      rec.closeCue();
      await t.js((k, a, b) => { __tut.caption(''); __tut.card(k, a, b); }, `Part ${chapterNo}`, title, sub);
      rec.chapters.push({ n: chapterNo, title, sub, start: rec.now() });
      rec.doc.push({ type: 'chapter', n: chapterNo, title, sub, doc });
      await sleep(2300);
      await t.js((c) => { __tut.card(''); __tut.chip(c); }, `${chapterNo} · ${title}`);
      await sleep(400);
    },
    async say(text, ms) {
      rec.closeCue();
      rec.caption = { start: rec.now(), text };
      rec.doc.push({ type: 'step', text });
      await t.js(x => __tut.caption(x), text);
      await sleep(ms ?? Math.max(2200, Math.min(5200, text.length * 55)));
    },
    async hush() { rec.closeCue(); await t.js(() => __tut.caption('')); },
    async locate(spec) {
      const s = typeof spec === 'string' ? { css: spec } : spec;
      const end = Date.now() + (s.timeout || 8000);
      while (Date.now() < end) { const r = await t.js(x => __tut.find(x), s); if (r) return r; await sleep(150); }
      throw new Error(`Element not found: ${JSON.stringify(s)}`);
    },
    async point(spec, { dx = 0.5, dy = 0.5 } = {}) {
      const r = await t.locate(spec);
      const x = Math.round(r.x + r.w * (r.w > 300 ? Math.min(dx, 0.5) : dx)), y = Math.round(r.y + r.h * dy);
      await t.js((a, b) => __tut.move(a, b), x, y);
      await sleep(650);
      return { x, y };
    },
    async click(spec, opts = {}) {
      const { x, y } = await t.point(spec, opts);
      wc.sendInputEvent({ type: 'mouseMove', x, y });
      await sleep(80);
      await t.js((a, b) => __tut.ring(a, b), x, y);
      wc.sendInputEvent({ type: 'mouseDown', x, y, button: 'left', clickCount: 1 });
      await sleep(60);
      wc.sendInputEvent({ type: 'mouseUp', x, y, button: 'left', clickCount: 1 });
      if (opts.double) { await sleep(60); wc.sendInputEvent({ type: 'mouseDown', x, y, button: 'left', clickCount: 2 }); await sleep(40); wc.sendInputEvent({ type: 'mouseUp', x, y, button: 'left', clickCount: 2 }); }
      await sleep(opts.after ?? 650);
    },
    async hover(spec) { const { x, y } = await t.point(spec); wc.sendInputEvent({ type: 'mouseMove', x, y }); await sleep(500); },
    async drag(from, to, { steps = 18 } = {}) {
      const a = await t.point(from), b = typeof to === 'object' && 'dx' in to ? { x: a.x + to.dx, y: a.y + to.dy } : await (async () => { const r = await t.locate(to); return { x: Math.round(r.x + r.w / 2), y: Math.round(r.y + r.h / 2) }; })();
      wc.sendInputEvent({ type: 'mouseMove', x: a.x, y: a.y });
      wc.sendInputEvent({ type: 'mouseDown', x: a.x, y: a.y, button: 'left', clickCount: 1 });
      for (let i = 1; i <= steps; i++) {
        const x = Math.round(a.x + (b.x - a.x) * i / steps), y = Math.round(a.y + (b.y - a.y) * i / steps);
        wc.sendInputEvent({ type: 'mouseMove', x, y, button: 'left', modifiers: ['leftButtonDown'] });
        await t.js((p, q) => __tut.move(p, q), x, y);
        await sleep(30);
      }
      wc.sendInputEvent({ type: 'mouseUp', x: b.x, y: b.y, button: 'left', clickCount: 1 });
      await sleep(600);
    },
    async key(keyCode, modifiers = []) {
      wc.sendInputEvent({ type: 'keyDown', keyCode, modifiers });
      if (keyCode.length === 1 && !modifiers.some(m => m === 'control' || m === 'meta')) wc.sendInputEvent({ type: 'char', keyCode, modifiers });
      wc.sendInputEvent({ type: 'keyUp', keyCode, modifiers });
      await sleep(120);
    },
    async type(text, { delay = 45 } = {}) {
      for (const ch of text) { wc.sendInputEvent({ type: 'char', keyCode: ch }); await sleep(delay); }
      await sleep(250);
    },
    async fill(spec, value, { enter = true, ...opts } = {}) {
      await t.click(spec, { after: 150, dx: opts.dx ?? 0.2 }); // left part: combo fields put a unit picker on the right
      // Ctrl+A / Backspace on the canvas would select and delete layers: only type into a focused text field.
      const focus = await t.js(() => { const a = document.activeElement; return a && (a.matches('input:not([type=checkbox]):not([type=radio]),textarea') || a.isContentEditable) ? '' : (a?.outerHTML || 'nothing').slice(0, 160); });
      if (focus) throw new Error(`fill ${JSON.stringify(spec)}: the click focused ${focus}, not a text field`);
      await t.key('A', ['control']);
      await t.key('Backspace');
      await t.type(value);
      if (enter) await t.key('Enter');
      // Commit now: a later blur would re-render the inspector under the next click.
      await t.js(() => document.activeElement?.blur?.());
      await sleep(450);
    },
    async shot(name, alt) {
      shotNo++;
      const file = `${String(shotNo).padStart(2, '0')}_${name}.png`;
      rec.pause();
      await t.js(() => __tut.hide(true));
      await sleep(250); wc.invalidate(); await sleep(250);
      fs.writeFileSync(path.join(outDir, scenarioId, file), rec.latest.toPNG());
      await t.js(() => __tut.hide(false));
      await sleep(250); wc.invalidate(); await sleep(150);
      rec.resume();
      rec.shots.push({ file, alt });
      rec.doc.push({ type: 'shot', file: `${scenarioId}/${file}`, alt });
    },
    note(text) { rec.doc.push({ type: 'note', text }); },
    async offCamera(fn) { rec.pause(); try { return await fn(); } finally { await sleep(200); wc.invalidate(); await sleep(150); rec.resume(); } },
    async title(kicker, title, sub, ms = 3600) { await t.js((k, a, b) => __tut.card(k, a, b), kicker, title, sub); await sleep(ms); await t.js(() => __tut.card('')); await sleep(400); },
  };

  const scenarios = require(path.resolve(args.scenarios));
  const scenario = scenarios[scenarioId];
  if (!scenario) throw new Error(`Unknown scenario ${scenarioId}`);
  const videoFile = path.join(outDir, `${scenarioId}.mp4`);
  let failure = null;
  try {
    await scenario.prepare?.(t, url);
    rec.startVideo(videoFile);
    await scenario.run(t, url);
    await sleep(800);
  } catch (error) {
    failure = error;
    try { fs.writeFileSync(path.join(outDir, `${scenarioId}_failure.png`), rec.latest?.toPNG() || Buffer.alloc(0)); } catch {}
  }
  if (rec.ffmpeg) await rec.stopVideo();
  const meta = { id: scenarioId, title: scenario.title, duration: rec.now(), chapters: rec.chapters, cues: rec.cues, shots: rec.shots, doc: rec.doc, failed: failure ? String(failure.stack || failure) : null };
  fs.writeFileSync(path.join(outDir, `${scenarioId}_recording.json`), JSON.stringify(meta, null, 2));
  if (failure) { console.error(failure.stack || failure); app.exit(1); return; }
  app.exit(0);
}

main().catch(error => { console.error(error.stack || error); app.exit(1); });
