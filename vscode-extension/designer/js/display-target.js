// Display target: the designer drawing the screen of a small display for LVGL (embedded firmware).
//
// A workspace folder with `embeddyn-display.json` ({width, height, mono, title, controller} and, for the pixel view,
// optionally {color, depth, pixelGap, threshold}) is the screen of one
// display, made by the embeddyn Lab for a display part on a board. Opened with `?display` in the address, the
// designer loads the screen's design (`screen.astro-ui.json` in that folder) or makes it: one page whose freeform
// layer is the glass, exactly width x height pixels. The palette gains the LVGL widgets; saving writes the design and
// generates `ui.c` / `ui.h` (build_ui) through the LVGL backend, then tells the framing page (the Lab), which draws
// the screen with LVGL itself and runs it on the emulated board.
import { registerDesignerPlugin } from './plugin-api.js';

export const PROFILE = 'embeddyn-display.json';
export const DESIGN = 'screen.astro-ui.json';

const field = (key, label, kind = 'text', options = [], extra = {}) => ({ key, label, kind, options, ...extra });
const num = (key, label) => field(key, label, 'number');
const pct = (p) => {
  const min = Number(p.min ?? 0), max = Number(p.max ?? 100), v = Number(p.value ?? 0);
  return max > min ? Math.max(0, Math.min(100, (v - min) * 100 / (max - min))) : 0;
};
const ACCENT = 'var(--lv-accent, #2196f3)';
const TRACK = 'var(--lv-track, #d5e8f8)';

function paintTrack(el, p, knob) {
  el.style.background = `linear-gradient(to right, ${ACCENT} ${pct(p)}%, ${TRACK} ${pct(p)}%)`;
  el.style.borderRadius = el.style.borderRadius || '999px';
  if (knob) el.style.boxShadow = 'none';
}

// LVGL widgets: the canvas shows an approximation; ui.c gets the real lv_*_create calls, and the Lab shows the
// pixels LVGL draws.
export const LVGL_COMPONENTS = {
  lvSlider: {
    label: 'Slider', icon: 'SD', category: 'LVGL', acceptsChildren: false, tag: 'div', lvgl: 'slider',
    defaultProps: { min: 0, max: 100, value: 40 }, defaultStyle: { base: { width: '160px', height: '12px' } },
    fields: [num('min', 'Minimum'), num('max', 'Maximum'), num('value', 'Value')], events: ['change'],
    paint: (el, p) => paintTrack(el, p, true),
  },
  lvBar: {
    label: 'Bar', icon: 'BR', category: 'LVGL', acceptsChildren: false, tag: 'div', lvgl: 'bar',
    defaultProps: { min: 0, max: 100, value: 60 }, defaultStyle: { base: { width: '160px', height: '14px' } },
    fields: [num('min', 'Minimum'), num('max', 'Maximum'), num('value', 'Value')], events: [],
    paint: (el, p) => paintTrack(el, p),
  },
  lvArc: {
    label: 'Arc', icon: 'AR', category: 'LVGL', acceptsChildren: false, tag: 'div', lvgl: 'arc',
    defaultProps: { min: 0, max: 100, value: 70 }, defaultStyle: { base: { width: '100px', height: '100px' } },
    fields: [num('min', 'Minimum'), num('max', 'Maximum'), num('value', 'Value')], events: ['change'],
    paint: (el, p) => {
      const sweep = 270 * pct(p) / 100;
      el.style.background = `conic-gradient(from 225deg, ${ACCENT} 0 ${sweep}deg, ${TRACK} ${sweep}deg 270deg, transparent 270deg)`;
      el.style.borderRadius = '50%';
      el.style.mask = el.style.webkitMask = 'radial-gradient(circle, transparent 58%, #000 60%)';
    },
  },
  lvSwitch: {
    label: 'Switch', icon: 'SW', category: 'LVGL', acceptsChildren: false, tag: 'div', lvgl: 'switch',
    defaultProps: { checked: false }, defaultStyle: { base: { width: '50px', height: '26px' } },
    fields: [field('checked', 'On', 'checkbox')], events: ['change'],
    paint: (el, p) => {
      el.style.borderRadius = '999px';
      el.style.background = `radial-gradient(circle at ${p.checked ? 'calc(100% - 13px)' : '13px'} 50%, #fff 9px, transparent 10px), ${p.checked ? ACCENT : '#ccc'}`;
    },
  },
  lvSpinner: {
    label: 'Spinner', icon: 'SP', category: 'LVGL', acceptsChildren: false, tag: 'div', lvgl: 'spinner',
    defaultProps: {}, defaultStyle: { base: { width: '60px', height: '60px' } }, fields: [], events: [],
    paint: (el) => {
      el.style.borderRadius = '50%';
      el.style.background = `conic-gradient(${ACCENT} 0 60deg, ${TRACK} 60deg)`;
      el.style.mask = el.style.webkitMask = 'radial-gradient(circle, transparent 60%, #000 62%)';
    },
  },
  lvLed: {
    label: 'LED', icon: 'LD', category: 'LVGL', acceptsChildren: false, tag: 'div', lvgl: 'led',
    defaultProps: { on: true, color: '#ff3030' }, defaultStyle: { base: { width: '20px', height: '20px' } },
    fields: [field('on', 'On', 'checkbox'), field('color', 'Colour')], events: [],
    paint: (el, p) => {
      el.style.borderRadius = '50%';
      el.style.background = p.on ? (p.color || '#ff3030') : '#552222';
      el.style.boxShadow = p.on ? `0 0 8px ${p.color || '#ff3030'}` : 'none';
    },
  },
  lvRoller: {
    label: 'Roller', icon: 'RL', category: 'LVGL', acceptsChildren: false, tag: 'div', lvgl: 'roller',
    defaultProps: { options: 'One\nTwo\nThree', selected: 1 }, defaultStyle: { base: { width: '90px', height: '90px' } },
    fields: [field('options', 'Options (one a line)', 'textarea'), num('selected', 'Selected (0 = first)')], events: ['change'],
    paint: (el, p) => {
      const lines = String(p.options || '').split('\n');
      el.textContent = lines[Number(p.selected) || 0] || '';
      Object.assign(el.style, { display: 'flex', alignItems: 'center', justifyContent: 'center', border: '1px solid #ccc',
        borderRadius: '6px', background: `linear-gradient(transparent 35%, ${TRACK} 35% 65%, transparent 65%)` });
    },
  },
  lvDropdown: {
    label: 'Dropdown', icon: 'DD', category: 'LVGL', acceptsChildren: false, tag: 'div', lvgl: 'dropdown',
    defaultProps: { options: 'One\nTwo\nThree', selected: 0 }, defaultStyle: { base: { width: '120px', height: '36px' } },
    fields: [field('options', 'Options (one a line)', 'textarea'), num('selected', 'Selected (0 = first)')], events: ['change'],
    paint: (el, p) => {
      el.textContent = `${String(p.options || '').split('\n')[Number(p.selected) || 0] || ''}  ▾`;
      Object.assign(el.style, { display: 'flex', alignItems: 'center', padding: '0 10px', border: '1px solid #ccc', borderRadius: '6px', background: '#fff' });
    },
  },
};

let registered = false;
export function registerLvglComponents() {
  if (registered) return;
  registered = true;
  registerDesignerPlugin({ id: 'embeddyn.lvgl', name: 'LVGL widgets', components: LVGL_COMPONENTS });
}

// The page of a new display screen: a freeform layer that is the glass.
export function screenRoot(createNode, profile) {
  const page = createNode('page', { name: 'Screen', props: { title: profile.title || 'Screen', description: 'LVGL screen' } });
  const glass = createNode('freeform', { name: 'screen' });
  glass.style = { base: { position: 'relative', width: `${profile.width}px`, height: `${profile.height}px`, minHeight: `${profile.height}px`,
    overflow: 'hidden', background: profile.mono ? '#000000' : '#f5f5f5', color: profile.mono ? '#ffffff' : '#212121',
    fontFamily: 'Montserrat, sans-serif', fontSize: profile.height <= 64 ? '10px' : '14px' } };
  const small = profile.height <= 64 || profile.width <= 96, margin = small ? 4 : 10;
  const at = (node, x, y, w, h) => { node.style = { base: { ...(node.style?.base || {}), position: 'absolute', left: `${x}px`, top: `${y}px`,
    ...(w ? { width: `${w}px` } : {}), ...(h ? { height: `${h}px` } : {}) } }; return node; };
  const fit = Math.max(6, Math.floor((profile.width - 2 * margin) / (small ? 6 : 10)));   // characters that fit on one line
  let words = String(profile.title || 'Screen').replace(/\u00d7/g, 'x').replace(/[^ -~]/g, '').trim();
  if (words.length > fit) words = words.slice(0, fit + 1).replace(/[\s,;:.-]+\S*$/, '').replace(/\s+(x|in)$/, '') || words.slice(0, fit);
  const title = at(createNode('text', { name: 'title', props: { text: words } }), margin, margin);
  const children = [title];
  if (small) {
    children.push(at(createNode('lvBar', { name: 'level', props: { min: 0, max: 100, value: 40 } }), margin, Math.floor(profile.height / 2), profile.width - 2 * margin, 10));
  } else {
    const w = Math.max(40, Math.min(200, profile.width - 2 * margin)), h = Math.max(16, Math.min(48, Math.floor(profile.height / 6)));
    const button = at(createNode('button', { name: 'start', props: { text: 'Start' } }), Math.floor((profile.width - w) / 2), margin + 30, w, h);
    children.push(button, at(createNode('lvSlider', { name: 'level', props: { min: 0, max: 100, value: 40 } }),
      Math.floor((profile.width - w) / 2) + 10, margin + 30 + h + 30, w - 20, 12));
  }
  glass.children = children;
  page.children = [glass];
  return page;
}

export function workspaceHandle(name, relativePath, write) {
  return {
    name, workspacePath: relativePath,
    async createWritable() {
      let text = '';
      return { async write(chunk) { text += String(chunk); }, async close() { await write(relativePath, text); } };
    },
  };
}

// Opens (or makes) the screen of the display the workspace holds. `app` gives what the designer's app exposes.
export async function openDisplayTarget(app) {
  const info = await app.workspaceInfo();
  if (!info?.rootPath) throw new Error('No workspace folder is open for the display.');
  let profile;
  try { profile = JSON.parse((await app.readWorkspaceFile(PROFILE)).content); }
  catch { throw new Error(`${info.rootPath} has no ${PROFILE}: make the screen from a display part in the Lab.`); }
  registerLvglComponents();
  let project = null;
  try {
    const stat = await app.statWorkspaceFile(DESIGN);
    if (stat?.exists) project = app.parseProjectFile((await app.readWorkspaceFile(DESIGN)).content, DESIGN);
  } catch { project = null; }
  const fresh = !project;
  if (fresh) {
    project = app.createProject();
    project.name = profile.title || 'Screen';
    project.pages[0].name = 'Screen';
    project.pages[0].filename = 'ui.c';
    project.pages[0].root = screenRoot(app.createNode, profile);
    project.variables = [];
  }
  const glass = project.pages?.[0]?.root?.children?.[0];
  if (glass?.type === 'freeform') glass.meta = { ...(glass.meta || {}), locked: true };   // the glass stays put; its widgets move
  project.settings.breakpoints = [{ id: 'base', label: `Display ${profile.width} × ${profile.height}`, width: Math.max(profile.width, 32) }];
  project.workspace = { ...(project.workspace || {}), rootPath: info.rootPath };
  project.workspace.roundTrip = { ...(project.workspace.roundTrip || {}), backend: 'lvgl' };
  // color (a mono panel's lit pixel), depth (bits a pixel of a colour panel), pixelGap (share of the pitch) and
  // threshold are optional in the profile; the pixel view (display-pixels.js) draws the panel from them.
  project.display = { width: profile.width, height: profile.height, mono: Boolean(profile.mono), title: profile.title || '',
    ...Object.fromEntries(['color', 'depth', 'pixelGap', 'threshold'].filter((key) => profile[key] != null).map((key) => [key, profile[key]])) };
  app.loadProjectObject(project);
  await app.openWorkspacePath(info.rootPath);
  app.setProjectHandle(workspaceHandle(DESIGN, DESIGN, app.writeWorkspaceFile));
  if (fresh) await saveDisplay(app);
  return { profile, fresh };
}

// Save: the design, then ui.c / ui.h from it; the Lab hears of it.
export async function saveDisplay(app) {
  const project = app.project();
  app.noteOwnWrite?.(DESIGN);
  await app.writeWorkspaceFile(DESIGN, JSON.stringify(project, null, 2));
  const result = await app.exportToWorkspace({ backend: 'lvgl', force: true, reason: 'display-save' });
  if (result && result.ok === false) throw new Error(result.message || 'ui.c could not be written');
  try { window.parent?.postMessage({ type: 'embeddyn:display-saved', files: ['ui.c', 'ui.h'] }, '*'); } catch { /* not framed */ }
  return result;
}
