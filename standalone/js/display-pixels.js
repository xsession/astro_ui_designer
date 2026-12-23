// Pixel view of a display target: the glass as the panel's own pixels, not as the browser's smooth drawing.
//
// A small display has few pixels and each one is seen. What reads well as a vector drawing at 800 % can be a smear
// on the panel: a hairline that falls between two pixels, grey edge pixels that a 1-bit panel turns fully on or off,
// a gradient that bands at 16 bits, text whose strokes merge. The pixel view shows that before the firmware runs:
//
//   1. the glass is drawn once at its own resolution (one canvas pixel for one panel pixel),
//   2. each pixel is reduced to what the panel can show (1 bit for a mono panel, RGB565 or the profile's depth),
//   3. the result is magnified without smoothing, with the dark gap between neighbouring pixels drawn in.
//
// The widgets are still the browser's approximation of LVGL's (see display-target.js): the fonts and the exact
// rounding are LVGL's own only in the Lab, which runs the generated ui.c. This view answers "does it survive the
// pixel grid", the Lab answers "is it exactly this".

export const MAX_DISPLAY_ZOOM = 32;
export const DEFAULT_PIXEL_GAP = 0.15;   // share of the pixel pitch that is the dark gap

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

export function parseColor(text, fallback = [255, 255, 255]) {
  const s = String(text || '').trim();
  let m = /^#([0-9a-f]{3})$/i.exec(s);
  if (m) return [...m[1]].map((c) => parseInt(c + c, 16));
  m = /^#([0-9a-f]{6})$/i.exec(s);
  if (m) return [0, 2, 4].map((i) => parseInt(m[1].slice(i, i + 2), 16));
  m = /^rgba?\(\s*(\d+)[\s,]+(\d+)[\s,]+(\d+)/i.exec(s);
  if (m) return [1, 2, 3].map((i) => clamp(Number(m[i]), 0, 255));
  return fallback;
}

// Bits of red, green and blue for a colour depth in bits a pixel.
export function channelBits(depth) {
  switch (Number(depth)) {
    case 8: return [3, 3, 2];
    case 12: return [4, 4, 4];
    case 15: return [5, 5, 5];
    case 18: return [6, 6, 6];
    case 24: case 32: return [8, 8, 8];
    default: return [5, 6, 5];
  }
}

// What the panel can show, from the display profile ({mono, color, depth, pixelGap, threshold}).
export function pixelFormat(display = {}) {
  const mono = Boolean(display.mono);
  const gap = Number.isFinite(Number(display.pixelGap)) && display.pixelGap !== null && display.pixelGap !== ''
    ? clamp(Number(display.pixelGap), 0, 0.5) : DEFAULT_PIXEL_GAP;
  return {
    mono, gap,
    depth: mono ? 1 : (Number(display.depth) || 16),
    bits: mono ? [1, 1, 1] : channelBits(display.depth),
    on: parseColor(display.color, [255, 255, 255]),      // a lit pixel of a mono panel
    off: [6, 8, 10],                                      // an unlit one: nearly black, so the gaps still show
    threshold: clamp(Number(display.threshold) || 128, 1, 255),
  };
}

const level = (v, bits) => {
  if (bits >= 8) return v;
  const max = (1 << bits) - 1;
  return Math.round((v >> (8 - bits)) * 255 / max);
};

// Reduces RGBA bytes in place to the panel's colours. Returns how many pixels changed by more than a rounding step:
// on a mono panel these are the grey (anti-aliased) pixels that the panel shows fully on or fully off.
export function quantize(data, format) {
  let changed = 0;
  if (format.mono) {
    const { on, off, threshold } = format;
    for (let i = 0; i < data.length; i += 4) {
      const lum = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
      if (lum > 40 && lum < 215) changed++;
      const c = lum >= threshold ? on : off;
      data[i] = c[0]; data[i + 1] = c[1]; data[i + 2] = c[2]; data[i + 3] = 255;
    }
    return changed;
  }
  const [rb, gb, bb] = format.bits;
  for (let i = 0; i < data.length; i += 4) {
    const r = level(data[i], rb), g = level(data[i + 1], gb), b = level(data[i + 2], bb);
    if (Math.abs(r - data[i]) > 8 || Math.abs(g - data[i + 1]) > 8 || Math.abs(b - data[i + 2]) > 8) changed++;
    data[i] = r; data[i + 1] = g; data[i + 2] = b; data[i + 3] = 255;
  }
  return changed;
}

// Screen pixels one panel pixel takes at this zoom, and how many of them are the gap. Below three screen pixels a
// gap would hide a third of the picture or more, so there is none.
export function cellGeometry(zoom, devicePixelRatio = 1, gap = DEFAULT_PIXEL_GAP) {
  const cell = Math.max(1, Math.round(Math.max(0.01, zoom) * (devicePixelRatio || 1)));
  const gapPx = cell >= 3 && gap > 0 ? clamp(Math.round(cell * gap), 1, Math.floor(cell / 2)) : 0;
  return { cell, gapPx };
}

// The whole-number zoom at which a width x height glass fills the space it is given.
export function displayFitZoom(width, height, availableWidth, availableHeight, max = MAX_DISPLAY_ZOOM) {
  const z = Math.min(availableWidth / Math.max(1, width), availableHeight / Math.max(1, height));
  return z >= 1 ? clamp(Math.floor(z), 1, max) : Math.max(0.1, Math.round(z * 100) / 100);
}

// Zoom steps for a display: whole numbers above 100 %, because a panel pixel that is 2.3 screen pixels wide cannot be
// drawn with even gaps.
export function displayZoomStep(zoom, direction, max = MAX_DISPLAY_ZOOM) {
  if (direction > 0) return zoom < 1 ? Math.min(1, Math.round((zoom + 0.25) * 100) / 100) : clamp(Math.floor(zoom) + 1, 1, max);
  return zoom <= 1 ? Math.max(0.25, Math.round((zoom - 0.25) * 100) / 100) : Math.max(1, Math.ceil(zoom) - 1);
}

// ---- browser part -------------------------------------------------------------------------------------------------

const SKIP_PROPERTY = /^(outline|cursor|transition|animation|will-change|pointer-events|user-select|-webkit-user-select)/;
const SKIP_ELEMENT = /(^|\s)(node-badge|display-pixel-view|manual-|canvas-guide|resize-handle)/;

// A copy of the element that carries its looks in `style` attributes: inside an SVG image no style sheet applies.
function cloneStyled(source, isRoot) {
  if (source.nodeType === 3) return source.cloneNode(false);
  if (source.nodeType !== 1 || SKIP_ELEMENT.test(source.getAttribute('class') || '')) return null;
  const computed = getComputedStyle(source);
  if (computed.display === 'none') return null;
  const copy = source.cloneNode(false);
  let style = '';
  for (const name of computed) if (!SKIP_PROPERTY.test(name)) style += `${name}:${computed.getPropertyValue(name)};`;
  if (isRoot) style += 'position:relative;left:0;top:0;right:auto;bottom:auto;margin:0;transform:none;box-shadow:none;';
  for (const attribute of [...copy.attributes]) if (/^(class|id|style|draggable|contenteditable|data-)/.test(attribute.name)) copy.removeAttribute(attribute.name);
  copy.setAttribute('style', style);
  if ('value' in source && typeof source.value === 'string' && source.tagName !== 'SELECT') {
    if (source.tagName === 'TEXTAREA') copy.textContent = source.value; else copy.setAttribute('value', source.value);
  }
  if (source.checked) copy.setAttribute('checked', '');
  if (source.tagName !== 'TEXTAREA') for (const child of source.childNodes) { const c = cloneStyled(child, false); if (c) copy.appendChild(c); }
  return copy;
}

// Draws the element at one canvas pixel a CSS pixel. Resolves to a width x height canvas.
export async function rasterize(element, width, height) {
  const clone = cloneStyled(element, true);
  if (!clone) throw new Error('nothing to draw');
  const markup = new XMLSerializer().serializeToString(clone);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><foreignObject x="0" y="0" width="${width}" height="${height}">${markup}</foreignObject></svg>`;
  const image = new Image();
  image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  await image.decode();
  const canvas = document.createElement('canvas');
  canvas.width = width; canvas.height = height;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  context.fillStyle = '#000'; context.fillRect(0, 0, width, height);
  context.drawImage(image, 0, 0, width, height);
  return canvas;
}

function paint(target, source, cell, gapPx) {
  const w = source.width, h = source.height;
  if (target.width !== w * cell) target.width = w * cell;
  if (target.height !== h * cell) target.height = h * cell;
  const context = target.getContext('2d');
  context.imageSmoothingEnabled = false;
  context.drawImage(source, 0, 0, w * cell, h * cell);
  if (!gapPx) return;
  context.fillStyle = '#000';
  for (let x = 1; x <= w; x++) context.fillRect(x * cell - gapPx, 0, gapPx, h * cell);
  for (let y = 1; y <= h; y++) context.fillRect(0, y * cell - gapPx, w * cell, gapPx);
}

// The pixel view over one artboard. `update` is called after every canvas render; between renders it follows the
// glass by itself (a widget being dragged changes the DOM without a render).
export function createPixelView() {
  let overlay = null, observer = null, cache = null, token = 0, pending = 0, current = null, stats = null;

  const drop = () => { observer?.disconnect(); observer = null; overlay?.remove(); overlay = null; current = null; if (pending) cancelAnimationFrame(pending); pending = 0; };

  async function refresh() {
    pending = 0;
    const job = current, mine = ++token;
    if (!job || !job.glass.isConnected) return;
    const { width, height } = job.display, format = pixelFormat(job.display);
    let source;
    try { source = await rasterize(job.glass, width, height); } catch { return; }
    if (mine !== token || job !== current) return;
    let quantized = true, changed = 0;
    try {
      const context = source.getContext('2d'), pixels = context.getImageData(0, 0, width, height);
      changed = quantize(pixels.data, format);
      context.putImageData(pixels, 0, 0);
    } catch { quantized = false; }   // a browser that does not let the drawing be read back: the grid without the colour depth
    cache = { source, width, height };
    stats = { quantized, changed, total: width * height, format };
    if (overlay) { paint(overlay, source, job.cell, job.gapPx); overlay.dataset.quantized = String(quantized); overlay.dataset.changed = String(changed); }
    job.onStats?.(stats);
  }
  const schedule = () => { if (!pending) pending = requestAnimationFrame(refresh); };

  return {
    stats: () => stats,
    // art: the artboard (scaled by `zoom`); glass: the element that is the display's glass; display: project.display.
    update({ art, glass, display, zoom, enabled, onStats }) {
      drop();
      if (!enabled || !art || !glass || !display?.width || !display?.height) { stats = null; return; }
      const format = pixelFormat(display), { cell, gapPx } = cellGeometry(zoom, window.devicePixelRatio, format.gap);
      const a = art.getBoundingClientRect(), g = glass.getBoundingClientRect(), z = Math.max(0.01, zoom);
      overlay = document.createElement('canvas');
      overlay.className = 'display-pixel-view';
      overlay.setAttribute('aria-hidden', 'true');
      Object.assign(overlay.style, { left: `${(g.left - a.left) / z}px`, top: `${(g.top - a.top) / z}px`, width: `${display.width}px`, height: `${display.height}px` });
      overlay.dataset.cell = String(cell); overlay.dataset.gap = String(gapPx);
      art.appendChild(overlay);
      current = { glass, display, cell, gapPx, onStats };
      if (cache && cache.width === display.width && cache.height === display.height) paint(overlay, cache.source, cell, gapPx);   // no flash of the smooth drawing
      observer = new MutationObserver(schedule);
      observer.observe(glass, { subtree: true, childList: true, attributes: true, characterData: true });
      schedule();
    },
  };
}
