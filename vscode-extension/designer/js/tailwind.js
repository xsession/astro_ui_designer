// CSS (designer style objects) → Tailwind CSS v4 utility classes.
// Known values map to named utilities; everything else uses arbitrary values
// (e.g. p-[18px], bg-[var(--color-primary)]) so the output is always faithful.

const BREAKPOINT_VARIANTS = { base: '', tablet: 'max-[960px]:', mobile: 'max-[640px]:' };
const SPACE = { '0': '0', '0px': '0', '1px': 'px', '2px': '0.5', '4px': '1', '6px': '1.5', '8px': '2', '10px': '2.5', '12px': '3', '14px': '3.5', '16px': '4', '20px': '5', '24px': '6', '28px': '7', '32px': '8', '36px': '9', '40px': '10', '44px': '11', '48px': '12', '56px': '14', '64px': '16', '80px': '20', '96px': '24', '128px': '32' };
const RADIUS = { '0': 'none', '0px': 'none', '2px': 'xs', '4px': 'sm', '6px': 'md', '8px': 'lg', '12px': 'xl', '16px': '2xl', '24px': '3xl', '999px': 'full', '9999px': 'full', '50%': 'full' };
const FONT_SIZE = { '12px': 'xs', '14px': 'sm', '16px': 'base', '18px': 'lg', '20px': 'xl', '24px': '2xl', '30px': '3xl', '36px': '4xl', '48px': '5xl', '60px': '6xl', '72px': '7xl' };
const FONT_WEIGHT = { '100': 'thin', '200': 'extralight', '300': 'light', '400': 'normal', '500': 'medium', '600': 'semibold', '700': 'bold', '800': 'extrabold', '900': 'black', bold: 'bold', normal: 'normal' };
const KEYWORDS = {
  display: { block: 'block', 'inline-block': 'inline-block', inline: 'inline', flex: 'flex', 'inline-flex': 'inline-flex', grid: 'grid', 'inline-grid': 'inline-grid', none: 'hidden', contents: 'contents' },
  flexDirection: { row: 'flex-row', column: 'flex-col', 'row-reverse': 'flex-row-reverse', 'column-reverse': 'flex-col-reverse' },
  flexWrap: { wrap: 'flex-wrap', nowrap: 'flex-nowrap', 'wrap-reverse': 'flex-wrap-reverse' },
  alignItems: { 'flex-start': 'items-start', start: 'items-start', center: 'items-center', 'flex-end': 'items-end', end: 'items-end', stretch: 'items-stretch', baseline: 'items-baseline' },
  justifyContent: { 'flex-start': 'justify-start', start: 'justify-start', center: 'justify-center', 'flex-end': 'justify-end', end: 'justify-end', 'space-between': 'justify-between', 'space-around': 'justify-around', 'space-evenly': 'justify-evenly' },
  alignSelf: { 'flex-start': 'self-start', start: 'self-start', center: 'self-center', 'flex-end': 'self-end', end: 'self-end', stretch: 'self-stretch', auto: 'self-auto' },
  justifySelf: { start: 'justify-self-start', center: 'justify-self-center', end: 'justify-self-end', stretch: 'justify-self-stretch', auto: 'justify-self-auto' },
  justifyItems: { start: 'justify-items-start', center: 'justify-items-center', end: 'justify-items-end', stretch: 'justify-items-stretch' },
  position: { relative: 'relative', absolute: 'absolute', fixed: 'fixed', sticky: 'sticky', static: 'static' },
  textAlign: { left: 'text-left', center: 'text-center', right: 'text-right', justify: 'text-justify', start: 'text-start', end: 'text-end' },
  overflow: { hidden: 'overflow-hidden', auto: 'overflow-auto', scroll: 'overflow-scroll', visible: 'overflow-visible' },
  textDecoration: { none: 'no-underline', underline: 'underline', 'line-through': 'line-through' },
  textTransform: { uppercase: 'uppercase', lowercase: 'lowercase', capitalize: 'capitalize', none: 'normal-case' },
  whiteSpace: { nowrap: 'whitespace-nowrap', normal: 'whitespace-normal', pre: 'whitespace-pre', 'pre-wrap': 'whitespace-pre-wrap' },
  cursor: { pointer: 'cursor-pointer', default: 'cursor-default', 'not-allowed': 'cursor-not-allowed' },
  boxSizing: { 'border-box': 'box-border', 'content-box': 'box-content' },
  objectFit: { cover: 'object-cover', contain: 'object-contain', fill: 'object-fill', none: 'object-none' },
  resize: { none: 'resize-none', vertical: 'resize-y', horizontal: 'resize-x', both: 'resize' },
};
const SPACING_PREFIX = { padding: 'p', paddingTop: 'pt', paddingRight: 'pr', paddingBottom: 'pb', paddingLeft: 'pl', margin: 'm', marginTop: 'mt', marginRight: 'mr', marginBottom: 'mb', marginLeft: 'ml', gap: 'gap', rowGap: 'gap-y', columnGap: 'gap-x', top: 'top', right: 'right', bottom: 'bottom', left: 'left' };
const SIZE_PREFIX = { width: 'w', height: 'h', minWidth: 'min-w', maxWidth: 'max-w', minHeight: 'min-h', maxHeight: 'max-h' };
const ARBITRARY = { color: 'text', background: 'bg', backgroundColor: 'bg', borderColor: 'border', fontFamily: 'font', lineHeight: 'leading', letterSpacing: 'tracking', boxShadow: 'shadow', opacity: 'opacity', zIndex: 'z', gridTemplateColumns: 'grid-cols', gridTemplateRows: 'grid-rows', aspectRatio: 'aspect', flex: 'flex', flexBasis: 'basis', flexGrow: 'grow', flexShrink: 'shrink', order: 'order', gridColumn: 'col', gridRow: 'row' };

/** Arbitrary value: spaces become underscores, as Tailwind requires. */
export function arbitrary(value) { return `[${String(value).trim().replace(/_/g, '\\_').replace(/\s+/g, '_')}]`; }

function spacing(prefix, value) {
  const v = String(value).trim();
  if (v === 'auto') return `${prefix}-auto`;
  const parts = v.split(/\s+/);
  if (parts.length > 1 && /^(p|m)$/.test(prefix)) {
    const [t, r = t, b = t, l = r] = parts;
    if (t === b && r === l) return [spacing(`${prefix}y`, t), spacing(`${prefix}x`, r)].join(' ');
    return [spacing(`${prefix}t`, t), spacing(`${prefix}r`, r), spacing(`${prefix}b`, b), spacing(`${prefix}l`, l)].join(' ');
  }
  const neg = v.startsWith('-') && SPACE[v.slice(1)] ? '-' : '';
  if (SPACE[v.replace(/^-/, '')] != null) return `${neg}${prefix}-${SPACE[v.replace(/^-/, '')]}`;
  return `${prefix}-${arbitrary(v)}`;
}

function size(prefix, value) {
  const v = String(value).trim();
  if (v === '100%') return `${prefix}-full`;
  if (v === 'auto') return `${prefix}-auto`;
  if (v === '100vw' && prefix.endsWith('w')) return `${prefix}-screen`;
  if (v === '100vh' && prefix.endsWith('h')) return `${prefix}-screen`;
  if (v === 'fit-content') return `${prefix}-fit`;
  if (v === 'min-content') return `${prefix}-min`;
  if (v === 'max-content') return `${prefix}-max`;
  if (SPACE[v] != null) return `${prefix}-${SPACE[v]}`;
  return `${prefix}-${arbitrary(v)}`;
}

/** Classes for one style object at one breakpoint. Returns { classes, unmapped }. */
export function styleToTailwind(style = {}, breakpoint = 'base') {
  const variant = BREAKPOINT_VARIANTS[breakpoint] ?? `max-[${breakpoint}]:`;
  const classes = [], unmapped = {};
  const push = c => { for (const one of String(c).split(' ').filter(Boolean)) classes.push(`${variant}${one}`); };
  for (const [key, raw] of Object.entries(style || {})) {
    const value = String(raw ?? '').trim();
    if (!value) continue;
    if (KEYWORDS[key]) { const k = KEYWORDS[key][value]; if (k) push(k); else unmapped[key] = value; continue; }
    if (SPACING_PREFIX[key]) { push(spacing(SPACING_PREFIX[key], value)); continue; }
    if (SIZE_PREFIX[key]) { push(size(SIZE_PREFIX[key], value)); continue; }
    if (key === 'borderRadius') { push(RADIUS[value] ? (RADIUS[value] === 'none' ? 'rounded-none' : `rounded-${RADIUS[value]}`) : `rounded-${arbitrary(value)}`); continue; }
    if (key === 'fontSize') { push(FONT_SIZE[value] ? `text-${FONT_SIZE[value]}` : `text-${arbitrary(/^\d/.test(value) ? value : `length:${value}`)}`); continue; }
    if (key === 'fontWeight') { push(FONT_WEIGHT[value] ? `font-${FONT_WEIGHT[value]}` : `font-${arbitrary(value)}`); continue; }
    if (key === 'fontStyle') { push(value === 'italic' ? 'italic' : 'not-italic'); continue; }
    if (key === 'gridTemplateColumns') { const m = /^repeat\((\d+),\s*(?:minmax\(0,\s*1fr\)|1fr)\)$/.exec(value); push(m ? `grid-cols-${m[1]}` : `grid-cols-${arbitrary(value)}`); continue; }
    if (key === 'gridTemplateRows') { const m = /^repeat\((\d+),\s*(?:minmax\(0,\s*1fr\)|1fr)\)$/.exec(value); push(m ? `grid-rows-${m[1]}` : `grid-rows-${arbitrary(value)}`); continue; }
    if (key === 'opacity') { const n = Number(value); push(Number.isFinite(n) && n <= 1 ? `opacity-${Math.round(n * 100)}` : `opacity-${arbitrary(value)}`); continue; }
    if (key === 'zIndex') { push(/^-?\d+$/.test(value) ? `z-${value}` : `z-${arbitrary(value)}`); continue; }
    if (key === 'color') { push(`text-${arbitrary(/^(#|rgb|hsl)/.test(value) ? value : `color:${value}`)}`); continue; }
    if (key === 'borderColor') { push(`border-${arbitrary(`color:${value}`)}`); continue; }
    // Shorthands without a faithful utility (border, transform, filter, transition, outline…) stay inline.
    if (ARBITRARY[key]) { push(`${ARBITRARY[key]}-${arbitrary(value)}`); continue; }
    unmapped[key] = value;
  }
  return { classes, unmapped };
}

/** Classes for a node's whole style map (base + breakpoints). */
export function nodeTailwind(styleMap = {}) {
  const classes = [], inline = {};
  for (const [bp, style] of Object.entries(styleMap || {})) {
    const r = styleToTailwind(style, bp);
    classes.push(...r.classes);
    if (bp === 'base') Object.assign(inline, r.unmapped);
  }
  return { className: [...new Set(classes)].join(' '), inline };
}
