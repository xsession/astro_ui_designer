// Flow-layout interaction primitives used by the canvas and its tests.
// These helpers deliberately operate on plain model/rect data so the editor
// can keep flex/grid children in normal CSS flow while a pointer drag is in
// progress. Absolute positioning is reserved for freeform/explicit layers.

const n = (value, fallback = 0) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
};

export function layoutMode(style = {}, parentType = '') {
  if (parentType === 'freeform') return 'freeform';
  const display = String(style.display || '').trim().toLowerCase();
  if (display === 'grid' || display === 'inline-grid') return 'grid';
  if (display === 'flex' || display === 'inline-flex') return 'flex';
  return 'flow';
}

export function preservesFlow(parentStyle = {}, parentType = '', childStyle = {}) {
  const position = String(childStyle.position || '').trim().toLowerCase();
  if (parentType === 'freeform' || position === 'absolute' || position === 'fixed') return false;
  return layoutMode(parentStyle, parentType) === 'grid' || layoutMode(parentStyle, parentType) === 'flex';
}

function primaryAxis(mode, style = {}) {
  if (mode === 'grid') return 'grid';
  const direction = String(style.flexDirection || 'row').toLowerCase();
  return direction.startsWith('column') ? 'y' : 'x';
}

function center(rect) {
  return { x: n(rect.left) + n(rect.width) / 2, y: n(rect.top) + n(rect.height) / 2 };
}

function rowMajorGrid(items) {
  const values = [...items].sort((a, b) => {
    const ay = n(a.top) + n(a.height) / 2;
    const by = n(b.top) + n(b.height) / 2;
    const tolerance = Math.max(4, Math.min(n(a.height, 1), n(b.height, 1)) * 0.35);
    if (Math.abs(ay - by) > tolerance) return ay - by;
    return (n(a.left) + n(a.width) / 2) - (n(b.left) + n(b.width) / 2);
  });
  return values;
}

/**
 * Return an insertion position among the non-moving children. `point` is the
 * pointer position in the parent's local coordinate space. The result is a
 * stable slot in [0, remaining.length], suitable for reorderFlowChildren().
 */
export function flowDropIndex(items = [], movingIds = [], point = { x: 0, y: 0 }, { mode = 'flex', style = {} } = {}) {
  const moving = new Set((movingIds || []).map(String));
  const remaining = (items || []).filter(item => item && !moving.has(String(item.id)));
  if (!remaining.length) return 0;
  const p = { x: n(point.x), y: n(point.y) };
  const axis = primaryAxis(mode, style);
  const ordered = mode === 'grid' ? rowMajorGrid(remaining) : remaining;
  let nearest = 0;
  let distance = Infinity;
  ordered.forEach((item, index) => {
    const c = center(item);
    const d = mode === 'grid'
      ? Math.hypot(c.x - p.x, c.y - p.y)
      : Math.abs((axis === 'x' ? c.x : c.y) - (axis === 'x' ? p.x : p.y));
    if (d < distance) {
      distance = d;
      nearest = index;
    }
  });
  const target = ordered[nearest];
  const c = center(target);
  let before;
  if (mode === 'grid') {
    const rowDistance = Math.abs(p.y - c.y);
    const colDistance = Math.abs(p.x - c.x);
    before = rowDistance >= colDistance ? p.y < c.y : p.x < c.x;
  } else {
    before = (axis === 'x' ? p.x : p.y) < (axis === 'x' ? c.x : c.y);
  }
  return Math.max(0, Math.min(remaining.length, nearest + (before ? 0 : 1)));
}

/** Reorder a block of moving children while preserving their relative order. */
export function reorderFlowChildren(children = [], movingIds = [], targetIndex = 0) {
  const moving = new Set((movingIds || []).map(String));
  const selected = (children || []).filter(child => child && moving.has(String(child.id)));
  if (!selected.length) return [...(children || [])];
  const remaining = (children || []).filter(child => child && !moving.has(String(child.id)));
  const index = Math.max(0, Math.min(remaining.length, Math.round(n(targetIndex))));
  remaining.splice(index, 0, ...selected);
  return remaining;
}

export function flowDragPreview(items = [], movingIds = [], startPoint = { x: 0, y: 0 }, delta = { x: 0, y: 0 }, options = {}) {
  const index = flowDropIndex(items, movingIds, { x: n(startPoint.x) + n(delta.x), y: n(startPoint.y) + n(delta.y) }, options);
  return { index, point: { x: n(startPoint.x) + n(delta.x), y: n(startPoint.y) + n(delta.y) } };
}


const FLOW_GROUP_PROPS = ['display', 'flexDirection', 'flexWrap', 'gap', 'rowGap', 'columnGap', 'alignItems', 'justifyContent'];

/**
 * Style for a wrapper that groups flow siblings without changing how they
 * are laid out: a flex parent's arrangement is mirrored; grid cells become a
 * row that keeps the grid gap. Freeform/absolute groups are handled elsewhere.
 */
export function flowGroupStyle(parentStyle = {}, parentType = '') {
  const mode = layoutMode(parentStyle, parentType);
  const out = { position: 'relative', minWidth: '0', minHeight: '0' };
  if (mode === 'flex') {
    for (const key of FLOW_GROUP_PROPS) if (parentStyle[key] != null && parentStyle[key] !== '') out[key] = parentStyle[key];
    out.display = 'flex';
  } else if (mode === 'grid') {
    out.display = 'flex';
    out.flexDirection = 'row';
    out.gap = parentStyle.columnGap || parentStyle.gap || '0';
    out.alignItems = 'stretch';
  }
  return out;
}

const ALIGN_VALUES = { left: 'start', hcenter: 'center', right: 'end', top: 'start', vcenter: 'center', bottom: 'end' };

/**
 * Align for children that stay in CSS flow. Returns the per-child declaration
 * that realises the alignment (align-self / justify-self), or a reason why the
 * requested axis is controlled by the parent instead.
 */
export function flowAlignDeclaration(alignMode = '', parentStyle = {}, parentType = '') {
  const mode = layoutMode(parentStyle, parentType);
  const value = ALIGN_VALUES[alignMode];
  if (!value) return { ok: false, reason: `Unknown alignment “${alignMode}”.` };
  const horizontal = ['left', 'hcenter', 'right'].includes(alignMode);
  if (mode === 'grid') return { ok: true, declaration: { [horizontal ? 'justifySelf' : 'alignSelf']: value } };
  if (mode === 'flex') {
    const direction = String(parentStyle.flexDirection || 'row').toLowerCase();
    const column = direction.startsWith('column');
    const crossIsHorizontal = column;
    if (horizontal === crossIsHorizontal) return { ok: true, declaration: { alignSelf: value === 'start' ? 'flex-start' : value === 'end' ? 'flex-end' : 'center' } };
    return { ok: false, reason: `These objects are laid out in a flex ${column ? 'column' : 'row'}; ${horizontal ? 'horizontal' : 'vertical'} alignment is set on the parent (Justify content).` };
  }
  return { ok: false, reason: 'Alignment of objects in normal flow is controlled by the parent layout.' };
}
