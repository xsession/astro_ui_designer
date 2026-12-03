// Design-system lint: flags hard-coded style values where the active theme
// defines a token, and offers a one-click fix that swaps in var(--token).
//
//  DS001 (warning)  value equals a token exactly          → fix: use var(--token)
//  DS002 (info)     raw colour with no matching token      → consider adding a token
//  DS003 (info)     spacing/radius off the token scale     → nearest token suggested

const COLOR_KEYS = /^(color|background|backgroundColor|borderColor|border|borderTop|borderRight|borderBottom|borderLeft|outlineColor|fill|stroke|caretColor|textDecorationColor|boxShadow)$/;
const SPACE_KEYS = /^(padding|paddingTop|paddingRight|paddingBottom|paddingLeft|margin|marginTop|marginRight|marginBottom|marginLeft|gap|rowGap|columnGap)$/;
const RADIUS_KEYS = /^(borderRadius|borderTopLeftRadius|borderTopRightRadius|borderBottomLeftRadius|borderBottomRightRadius)$/;
const COLOR_RE = /#(?:[0-9a-f]{8}|[0-9a-f]{6}|[0-9a-f]{3,4})\b|rgba?\([^)]*\)|hsla?\([^)]*\)/gi;
const PX_RE = /^(-?\d+(?:\.\d+)?)px$/;

const normColor = v => {
  const s = String(v).trim().toLowerCase().replace(/\s+/g, '');
  const m = /^#([0-9a-f])([0-9a-f])([0-9a-f])$/.exec(s);
  return m ? `#${m[1]}${m[1]}${m[2]}${m[2]}${m[3]}${m[3]}` : s;
};

export function activeTokens(project) {
  const t = project?.theme;
  return Object.entries(t?.themes?.[t?.active]?.tokens || {}).map(([name, value]) => ({ name: String(name).replace(/^--/, ''), value: String(value) }));
}

function walk(node, fn) { if (!node) return; fn(node); for (const c of node.children || []) walk(c, fn); }

/** Lint one style object; returns findings without node context. */
export function lintStyle(style, tokens) {
  const out = [];
  const byExact = new Map(tokens.map(t => [t.value.trim().toLowerCase().replace(/\s+/g, ' '), t]));
  const byColor = new Map(tokens.filter(t => /^(#|rgb|hsl)/i.test(t.value.trim())).map(t => [normColor(t.value), t]));
  const scale = kind => tokens.filter(t => (kind === 'space' ? /^space|^spacing|^gap/ : /^radius/).test(t.name)).map(t => ({ ...t, px: Number(PX_RE.exec(t.value.trim())?.[1]) })).filter(t => Number.isFinite(t.px));
  for (const [key, raw] of Object.entries(style || {})) {
    const value = String(raw ?? '').trim();
    if (!value || value.includes('var(--')) continue;
    const exact = byExact.get(value.toLowerCase().replace(/\s+/g, ' '));
    if (exact && (COLOR_KEYS.test(key) || SPACE_KEYS.test(key) || RADIUS_KEYS.test(key) || key === 'boxShadow')) {
      out.push({ code: 'DS001', severity: 'warning', key, value, token: exact.name, fixed: `var(--${exact.name})`, message: `${key}: ${value} matches token --${exact.name}; use var(--${exact.name}).` });
      continue;
    }
    if (COLOR_KEYS.test(key)) {
      let fixed = value, replaced = [], unknown = [];
      for (const c of value.match(COLOR_RE) || []) {
        const tok = byColor.get(normColor(c));
        if (tok) { fixed = fixed.replace(c, `var(--${tok.name})`); replaced.push(tok.name); } else unknown.push(c);
      }
      if (replaced.length) out.push({ code: 'DS001', severity: 'warning', key, value, token: replaced[0], fixed, message: `${key} uses a hard-coded colour that matches --${replaced.join(', --')}.` });
      else if (unknown.length && tokens.length) out.push({ code: 'DS002', severity: 'info', key, value, message: `${key} uses raw colour ${unknown[0]} that is not a design token.` });
      continue;
    }
    const kind = SPACE_KEYS.test(key) ? 'space' : RADIUS_KEYS.test(key) ? 'radius' : '';
    const px = PX_RE.exec(value);
    if (kind && px) {
      const s = scale(kind);
      if (!s.length) continue;
      const n = Number(px[1]), hit = s.find(t => t.px === n);
      if (!hit && kind === 'radius' && n >= 999) continue; // pill radius is intentional, not off-scale
      if (hit) { out.push({ code: 'DS001', severity: 'warning', key, value, token: hit.name, fixed: `var(--${hit.name})`, message: `${key}: ${value} equals --${hit.name}; use var(--${hit.name}).` }); continue; }
      const near = s.reduce((a, b) => (Math.abs(b.px - n) < Math.abs(a.px - n) ? b : a));
      out.push({ code: 'DS003', severity: 'info', key, value, token: near.name, fixed: `var(--${near.name})`, message: `${key}: ${value} is off the ${kind} scale; nearest token is --${near.name} (${near.value}).` });
    }
  }
  return out;
}

/** Lint every page/component node; each finding carries a fix descriptor. */
export function designLint(project) {
  const tokens = activeTokens(project);
  if (!tokens.length) return [];
  const issues = [];
  const owners = [...(project.pages || []).map(p => ({ owner: p, pageId: p.id })), ...(project.components || []).map(c => ({ owner: c, pageId: '' }))];
  for (const { owner, pageId } of owners) walk(owner.root, node => {
    for (const [breakpoint, style] of Object.entries(node.style || {})) {
      for (const f of lintStyle(style, tokens)) issues.push({ ...f, nodeId: node.id, pageId: pageId || owner.id, breakpoint, message: `${node.name || node.type}${breakpoint !== 'base' ? ` (${breakpoint})` : ''}: ${f.message}`, fix: f.fixed ? { type: 'style', nodeId: node.id, breakpoint, key: f.key, value: f.fixed } : null });
    }
  });
  return issues;
}

/** Apply fix descriptors (from designLint) to a project in place; returns count. */
export function applyLintFixes(project, fixes) {
  let n = 0;
  const index = new Map();
  for (const owner of [...(project.pages || []), ...(project.components || [])]) walk(owner.root, node => index.set(node.id, node));
  for (const f of fixes || []) {
    if (f?.type !== 'style') continue;
    const node = index.get(f.nodeId);
    if (!node?.style?.[f.breakpoint] || node.style[f.breakpoint][f.key] == null) continue;
    node.style[f.breakpoint][f.key] = f.value;
    n++;
  }
  return n;
}
