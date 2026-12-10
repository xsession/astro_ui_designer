// "Import Rendered UI": turn a snapshot of a running web app's DOM (taken by the
// preview bridge) into designer layers. This is how UIs that are built at
// runtime — custom elements, DOM-API code, Lit, jQuery, Angular … — become
// editable: a static source import only sees their empty HTML shell.
// The result is a visual copy, not a source-mapped round trip.

import { createProject, createNode } from './model.js';
import { sanitizeSvgMarkup } from './svg-sanitize.js';

const camel = k => String(k).replace(/-([a-z])/g, (_, c) => c.toUpperCase());
const HEADINGS = /^h[1-6]$/;
const TEXT_TAGS = new Set(['p', 'span', 'small', 'strong', 'b', 'em', 'i', 'u', 's', 'code', 'pre', 'kbd', 'mark', 'sub', 'sup', 'abbr', 'cite', 'q', 'time', 'figcaption', 'legend', 'dt', 'dd', 'li', 'th', 'td', 'caption', 'blockquote']);
const SECTION_TAGS = { header: 'header', footer: 'footer', nav: 'nav', section: 'section', main: 'section', aside: 'section', article: 'card', form: 'form', fieldset: 'fieldset' };

function typeFor(r) {
  const t = r.tag;
  if (HEADINGS.test(t)) return 'heading';
  if (t === 'a') return 'link';
  if (t === 'button' || (r.ariaLabel && /^button$/i.test(r.role || ''))) return 'button';
  if (t === 'img') return r.src ? 'image' : 'container';
  if (t === 'svg') return r.svg ? 'rawSvg' : 'container';
  if (t === 'input') return r.inputType === 'checkbox' ? 'checkbox' : r.inputType === 'radio' ? 'radio' : 'input';
  if (t === 'textarea') return 'textarea';
  if (t === 'select') return 'select';
  if (t === 'label') return 'label';
  if (t === 'hr') return 'divider';
  if (SECTION_TAGS[t]) return SECTION_TAGS[t];
  if (TEXT_TAGS.has(t)) return 'text';
  return 'container';
}

/** Convert one record's captured CSS into a designer style object (camelCase, shorthands merged). */
export function snapshotStyle(css = {}) {
  const s = {};
  for (const [k, v] of Object.entries(css)) if (v != null && v !== '') s[camel(k)] = String(v);
  const sides = (prefix, suffix = '') => ['Top', 'Right', 'Bottom', 'Left'].map(d => `${prefix}${d}${suffix}`);
  const merge = (keys, into) => {
    const vals = keys.map(k => s[k]);
    if (vals.every(v => v == null)) return;
    const all = vals.map(v => v ?? '0px');
    for (const k of keys) delete s[k];
    s[into] = all.every(v => v === all[0]) ? all[0] : all[1] === all[3] && all[0] === all[2] ? `${all[0]} ${all[1]}` : all.join(' ');
  };
  merge(sides('margin'), 'margin');
  merge(sides('padding'), 'padding');
  // borders: equal sides collapse to `border`
  const bw = sides('border', 'Width').map(k => s[k]), bs = sides('border', 'Style').map(k => s[k]), bc = sides('border', 'Color').map(k => s[k]);
  if ([...bw, ...bs, ...bc].some(v => v != null)) {
    const same = a => a.every(v => v === a[0]);
    for (const k of [...sides('border', 'Width'), ...sides('border', 'Style'), ...sides('border', 'Color')]) delete s[k];
    if (same(bw) && same(bs) && same(bc)) { if (bs[0] && bs[0] !== 'none') s.border = `${bw[0] || '0px'} ${bs[0]} ${bc[0] || 'currentcolor'}`; }
    else ['Top', 'Right', 'Bottom', 'Left'].forEach((d, i) => { if (bs[i] && bs[i] !== 'none') s[`border${d}`] = `${bw[i] || '0px'} ${bs[i]} ${bc[i] || 'currentcolor'}`; });
  }
  const radii = ['borderTopLeftRadius', 'borderTopRightRadius', 'borderBottomRightRadius', 'borderBottomLeftRadius'];
  if (radii.some(k => s[k] != null)) { const r = radii.map(k => s[k] || '0px'); radii.forEach(k => delete s[k]); s.borderRadius = r.every(v => v === r[0]) ? r[0] : r.join(' '); }
  if (s.rowGap != null || s.columnGap != null) { const r = s.rowGap || 'normal', c = s.columnGap || 'normal'; delete s.rowGap; delete s.columnGap; s.gap = r === c ? r : `${r} ${c}`; }
  if (s.overflowX != null || s.overflowY != null) { const x = s.overflowX || 'visible', y = s.overflowY || 'visible'; delete s.overflowX; delete s.overflowY; s.overflow = x === y ? x : `${x} ${y}`; }
  if (s.textDecorationLine) { s.textDecoration = s.textDecorationLine; delete s.textDecorationLine; }
  if (s.backgroundImage === 'none') delete s.backgroundImage;
  for (const k of ['backgroundSize', 'backgroundPosition', 'backgroundRepeat']) if (!s.backgroundImage) delete s[k];
  return s;
}

/** Readable layer name: custom element tag, #id, or a cleaned-up class (CSS-module hashes removed). */
export function nameFor(r) {
  if (r.customElement) return r.tag;
  if (r.domId) return `${r.tag}#${r.domId}`;
  const raw = (r.classes || [])[0] || '';
  let cls = raw;
  const mod = /([A-Za-z0-9]+)_module_(?:s?css|less|sass|styl)[-_]+(.+)$/.exec(raw); // _packages_ui_src_home_home_module_css-root → home-root
  if (mod) cls = `${mod[1]}-${mod[2]}`;
  else cls = raw.replace(/__[A-Za-z0-9_-]{5,}$/, '').replace(/[-_][a-f0-9]{6,}$/i, ''); // Button_primary__a1B2c, card-3f9a1c2
  return cls ? `${r.tag}.${cls}` : r.tag;
}

/**
 * Build designer nodes from snapshot records. Returns { root, stats }.
 * root is a `page` node whose children are the top-level rendered elements.
 */
export function snapshotToNodes(snapshot) {
  const records = snapshot?.records || [];
  const byParent = new Map();
  for (const r of records) { const list = byParent.get(r.parentId ?? null) || []; list.push(r); byParent.set(r.parentId ?? null, list); }
  const stats = { elements: 0, text: 0, images: 0, icons: 0, canvases: 0, customElements: 0, inputs: 0 };
  const page = createNode('page', { name: snapshot?.title || 'Rendered page', props: { title: snapshot?.title || 'Rendered page', description: '' } });
  page.style = { base: { margin: '0', minHeight: `${snapshot?.viewport?.height || 800}px`, ...snapshotStyle(snapshot?.page || {}) } };
  const build = r => {
    let type = typeFor(r);
    if (r.tag === 'canvas') type = 'container';
    stats.elements++;
    if (r.customElement) stats.customElements++;
    const style = snapshotStyle(r.style);
    const kids = byParent.get(r.id) || [];
    const text = r.text || '';
    const textLeaf = text && !kids.length;
    // A container with only text becomes a text layer of that tag's flavour.
    if (type === 'container' && textLeaf) type = 'text';
    const props = {};
    if (['heading', 'text', 'link', 'button', 'label', 'badge'].includes(type)) props.text = textLeaf || !r.mixed ? text : '';
    if (type === 'heading') props.level = r.tag.slice(1);
    if (type === 'link') props.href = r.href || '#';
    if (type === 'image') { props.src = r.src; props.alt = r.alt || ''; stats.images++; }
    if (type === 'rawSvg') { props.markup = sanitizeSvgMarkup(r.svg); stats.icons++; }
    if (['input', 'textarea'].includes(type)) { props.placeholder = r.placeholder || ''; props.value = r.value || ''; if (type === 'input') props.inputType = r.inputType || 'text'; stats.inputs++; }
    if (type === 'checkbox' || type === 'radio') { props.checked = r.checked; props.label = r.ariaLabel || ''; stats.inputs++; }
    if (type === 'select') { props.options = (r.options || []).join('\n'); stats.inputs++; }
    if (textLeaf) stats.text++;
    const node = createNode(type, { name: nameFor(r), props });
    node.style = { base: style };
    // The original classes, text and style are kept so edits can later be traced back to the app's source (CSS-module rules, i18n strings).
    node.meta = { ...node.meta, className: '', domId: r.domId || '', title: r.title || '', ariaLabel: r.ariaLabel || '', sourceTag: r.tag, renderedSnapshot: true, captured: { classes: (r.classes || []).slice(0, 40), text: textLeaf ? text : '', style: { ...style } } };
    if (r.tag === 'canvas') {
      stats.canvases++;
      node.name = `canvas (${r.rect?.w || 0}×${r.rect?.h || 0})`;
      node.style.base = { ...node.style.base, width: style.width || `${r.rect?.w || 300}px`, height: style.height || `${r.rect?.h || 150}px`, background: 'repeating-linear-gradient(45deg,#2a2f37,#2a2f37 10px,#252a31 10px,#252a31 20px)', display: 'grid', placeItems: 'center' };
      const label = createNode('text', { name: 'Canvas note', props: { text: 'Canvas: drawn at runtime (3D/2D graphics are not captured)' } });
      label.style = { base: { color: '#8e9aa8', fontSize: '12px' } };
      node.children = [label];
      node.meta.captured = { ...node.meta.captured, style: { ...node.style.base }, placeholder: true };
      return node;
    }
    // Mixed content: keep text runs in order between child elements.
    if (r.mixed && Array.isArray(r.runs)) {
      let k = 0;
      node.children = r.runs.flatMap(run => {
        if (run.el) { const c = kids[k++]; return c ? [build(c)] : []; }
        const t = createNode('text', { name: 'text', props: { text: run.text } });
        t.style = { base: {} }; stats.text++;
        return [t];
      });
      for (; k < kids.length; k++) node.children.push(build(kids[k]));
    } else if (!['image', 'rawSvg', 'input', 'textarea', 'select', 'checkbox', 'radio', 'divider'].includes(type)) {
      node.children = kids.map(build);
      if (['text', 'heading', 'link', 'button', 'label'].includes(type) && node.children.length && !props.text) {
        // text-bearing tags with element children render as containers so the children survive
        node.type = 'container';
        delete node.props.text;
      }
    }
    return node;
  };
  page.children = (byParent.get(null) || []).map(build);
  return { root: page, stats };
}

/** A new project holding the snapshot as its home page. */
export function projectFromSnapshot(snapshot, { name = '' } = {}) {
  const project = createProject();
  const { root, stats } = snapshotToNodes(snapshot);
  project.name = name || snapshot?.title || 'Rendered UI';
  const page = project.pages[0];
  page.name = snapshot?.title || 'Rendered page';
  page.seo = { ...page.seo, title: snapshot?.title || page.seo.title, description: `Captured from ${snapshot?.url || 'a running app'}` };
  page.root = root;
  const w = Number(snapshot?.viewport?.width) || 0;
  if (w) {
    const base = project.settings.breakpoints.find(b => b.id === 'base');
    if (base) { base.width = Math.max(320, Math.round(w)); base.label = base.label || 'Desktop'; }
  }
  project.workspace = { ...(project.workspace || {}), renderedImport: { url: snapshot?.url || '', capturedAt: new Date().toISOString(), viewport: snapshot?.viewport || null, stats, truncated: Boolean(snapshot?.truncated) } };
  return { project, stats };
}
