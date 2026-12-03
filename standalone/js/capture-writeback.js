// Write design edits made on a captured app (Import Rendered UI) back to that
// app's source, as reviewed patches:
//   style edits → the CSS rule behind the layer's class (CSS modules or a
//                 global class defined in exactly one stylesheet)
//   text edits  → the string literal that produced the text (i18n files first)
// Each captured layer keeps its original classes, text and style in
// meta.captured; only differences from that baseline are written.

const kebab = k => String(k).startsWith('--') ? k : String(k).replace(/[A-Z]/g, m => `-${m.toLowerCase()}`);
const CSS_EXT = /\.(css|scss|sass|less|styl)$/i;
const MODULE_EXT = /\.module\.(css|scss|sass|less|styl)$/i;
const TEXT_TYPES = new Set(['text', 'heading', 'link', 'button', 'label', 'badge']);
const I18N_PATH = /(^|\/)(i18n|l10n|locales?|lang|langs|languages|translations?|messages)(\/|$)|(^|\/)(en|en[-_]us|en[-_]gb)\.(json|ts|js|ya?ml|po)$/i;

function walk(node, fn) { if (!node) return; fn(node); for (const c of node.children || []) walk(c, fn); }

/** Style and text edits since capture, per layer. */
export function captureEdits(project) {
  const edits = [];
  for (const page of project.pages || []) walk(page.root, node => {
    const cap = node.meta?.captured;
    if (!cap || cap.placeholder) return;
    const now = node.style?.base || {}, was = cap.style || {}, changes = [];
    for (const key of new Set([...Object.keys(was), ...Object.keys(now)])) {
      const a = was[key] ?? '', b = now[key] ?? '';
      if (String(a) !== String(b)) changes.push({ property: kebab(key), before: String(a), after: String(b) });
    }
    if (changes.length) edits.push({ kind: 'style', nodeId: node.id, nodeName: node.name, pageId: page.id, classes: cap.classes || [], changes });
    if (TEXT_TYPES.has(node.type) && cap.text && typeof node.props?.text === 'string' && node.props.text !== cap.text) edits.push({ kind: 'text', nodeId: node.id, nodeName: node.name, pageId: page.id, before: cap.text, after: node.props.text });
  });
  return edits;
}

const norm = p => String(p).replace(/\\+/g, '/').replace(/^\.\//, '');
const pathKey = p => norm(p).replace(MODULE_EXT, '').replace(/[^A-Za-z0-9]/g, '_').toLowerCase();

/** Which stylesheet and selector a generated class name comes from. */
export function resolveClass(className, files) {
  const cls = String(className || '');
  const sheets = files.filter(f => CSS_EXT.test(f.filename));
  // rspack/css-loader "[path][name]_module_css-[local]": _packages_ui_src_home_home_module_css-left
  let m = /^_?(.+?)_module_(?:css|scss|sass|less|styl)[-_]{1,2}(.+)$/.exec(cls);
  if (m) {
    const key = m[1].toLowerCase().replace(/^_+/, '');
    const hit = sheets.filter(f => MODULE_EXT.test(f.filename) && (pathKey(f.filename) === key || pathKey(f.filename).endsWith(`_${key}`) || key.endsWith(pathKey(f.filename))));
    if (hit.length === 1) return { file: hit[0].filename, local: m[2], via: 'css-module' };
  }
  // "[name]_[local]__[hash]" (Next.js, Vite): Home_left__a1B2c
  m = /^([A-Za-z0-9-]+)_([A-Za-z0-9-]+)__[A-Za-z0-9_-]{4,}$/.exec(cls);
  if (m) {
    const hit = sheets.filter(f => MODULE_EXT.test(f.filename) && norm(f.filename).split('/').pop().replace(MODULE_EXT, '').toLowerCase() === m[1].toLowerCase());
    if (hit.length === 1) return { file: hit[0].filename, local: m[2], via: 'css-module' };
  }
  // A plain global class defined in exactly one stylesheet.
  if (/^[A-Za-z_][\w-]*$/.test(cls)) {
    const re = new RegExp(`\\.${cls.replace(/[-]/g, '\\-')}(?![\\w-])`);
    const hit = sheets.filter(f => !MODULE_EXT.test(f.filename) && re.test(String(f.content || '')));
    if (hit.length === 1) return { file: hit[0].filename, local: cls, via: 'global' };
  }
  return null;
}

/** Find the rule block for `.local` (prefers a rule whose whole selector is that class). */
function findRule(source, local) {
  const src = String(source), esc = local.replace(/[-]/g, '\\-');
  const re = new RegExp(`(^|[}\\s,;])([^{}@;]*\\.${esc}(?![\\w-])[^{}]*)\\{`, 'gm');
  let best = null, m;
  while ((m = re.exec(src))) {
    const selector = m[2].trim(), open = m.index + m[0].length - 1;
    let depth = 0, close = -1;
    for (let i = open; i < src.length; i++) { if (src[i] === '{') depth++; else if (src[i] === '}' && --depth === 0) { close = i; break; } }
    if (close < 0) continue;
    const exact = selector.split(',').map(s => s.trim()).includes(`.${local}`);
    const rule = { selector, open, close, exact };
    if (!best || (exact && !best.exact)) best = rule;
    if (exact && selector === `.${local}`) break;
  }
  return best;
}

/** Current declarations of the rule for `.local` (own block only, nested rules excluded). */
export function ruleDeclarations(source, local) {
  const src = String(source), rule = findRule(src, local);
  if (!rule) return null;
  let body = src.slice(rule.open + 1, rule.close), out = {}, depth = 0, flat = '';
  for (const ch of body) { if (ch === '{') depth++; else if (ch === '}') { depth--; continue; } if (!depth) flat += ch; }
  for (const part of flat.split(';')) { const m = /^\s*([-\w]+)\s*:\s*([\s\S]+?)\s*$/.exec(part); if (m) out[m[1]] = m[2]; }
  return out;
}

/** Apply property changes inside one rule, keeping its formatting. Returns the new source or null. */
export function patchCssRule(source, local, changes) {
  const src = String(source), rule = findRule(src, local);
  if (!rule) return null;
  let body = src.slice(rule.open + 1, rule.close);
  const nl = src.includes('\r\n') ? '\r\n' : '\n'; // keep the file's own line endings
  const tail = /\s*$/.exec(body)[0] || nl;
  const indent = /\n([ \t]+)\S/.exec(body)?.[1] || '    ';
  for (const ch of changes) {
    const prop = ch.property.replace(/[-]/g, '\\-');
    const decl = new RegExp(`(^|[;{\\s])(${prop})\\s*:\\s*([^;{}]*?)(\\s*)(;|(?=\\s*$))`, 'm');
    if (!ch.after) { body = body.replace(new RegExp(`\\n?[ \\t]*${prop}\\s*:[^;{}]*;?`, 'm'), ''); continue; }
    if (decl.test(body)) body = body.replace(decl, (m0, lead, p, _v, ws, semi) => `${lead}${p}: ${ch.after}${semi || ';'}`);
    else body = `${body.replace(/\s*$/, '')}${/[;{}]\s*$/.test(body.trim()) || !body.trim() ? '' : ';'}${nl}${indent}${ch.property}: ${ch.after};${tail}`;
  }
  return src.slice(0, rule.open + 1) + body + src.slice(rule.close);
}

/** Where a visible text literal lives: i18n files first, then other source files. */
export function findTextLiteral(text, files) {
  const t = String(text || '');
  if (!t.trim() || t.length > 400) return [];
  const quoted = [`"${t.replace(/"/g, '\\"')}"`, `'${t.replace(/'/g, "\\'")}'`, `\`${t}\``];
  const hits = [];
  for (const f of files) {
    if (CSS_EXT.test(f.filename) || /\.(png|jpe?g|svg|woff2?|wasm)$/i.test(f.filename)) continue;
    const src = String(f.content || '');
    for (const q of quoted) {
      let i = src.indexOf(q);
      while (i >= 0) { hits.push({ file: f.filename, index: i, length: q.length, quote: q[0], i18n: I18N_PATH.test(norm(f.filename)) }); i = src.indexOf(q, i + q.length); }
    }
    const tag = `>${t}<`;
    let j = src.indexOf(tag);
    while (j >= 0) { hits.push({ file: f.filename, index: j + 1, length: t.length, quote: '', i18n: false, markup: true }); j = src.indexOf(tag, j + tag.length); }
  }
  // Prefer i18n hits for the default language; never mix in other languages' files.
  const i18n = hits.filter(h => h.i18n);
  if (!i18n.length) return hits;
  const primary = i18n.filter(h => /(^|\/)en([-_][a-z]{2})?\.(json|ts|js|ya?ml|po)$/i.test(norm(h.file)) || /(^|\/)en(\/|$)/i.test(norm(h.file)));
  return primary.length ? primary : i18n;
}

const lineOf = (src, index) => String(src).slice(0, index).split('\n').length;
const contextOf = (src, index) => { const s = String(src), a = s.lastIndexOf('\n', index) + 1, b = s.indexOf('\n', index); return s.slice(a, b < 0 ? undefined : b).trim().slice(0, 160); };
function replaceLiteral(source, hit, nextText) {
  const q = hit.quote;
  const escaped = q === '"' ? nextText.replace(/\\/g, '\\\\').replace(/"/g, '\\"') : q === "'" ? nextText.replace(/\\/g, '\\\\').replace(/'/g, "\\'") : q === '`' ? nextText.replace(/`/g, '\\`').replace(/\$\{/g, '\\${') : nextText.replace(/</g, '&lt;');
  const replacement = q ? `${q}${escaped}${q}` : escaped;
  return source.slice(0, hit.index) + replacement + source.slice(hit.index + hit.length);
}

/**
 * Build the write-back plan. files: [{filename, content}] from the app's workspace.
 * Returns { patches: [{file, before, after, edits:[...]}], unresolved: [{nodeName, kind, reason}] }.
 */
export function planWriteback(project, files, { choices = {}, auto = false } = {}) {
  const byFile = new Map(), unresolved = [];
  const content = name => (byFile.get(name)?.after ?? files.find(f => f.filename === name)?.content ?? '');
  const record = (file, before, after, edit) => {
    const entry = byFile.get(file) || { file, before, after, edits: [] };
    entry.after = after; entry.edits.push(edit); byFile.set(file, entry);
  };
  for (const edit of captureEdits(project)) {
    if (edit.kind === 'style') {
      const target = edit.classes.map(c => resolveClass(c, files)).find(Boolean);
      if (!target) { unresolved.push({ nodeName: edit.nodeName, kind: 'style', reason: edit.classes.length ? `No stylesheet rule found for class ${edit.classes[0]}.` : 'The element has no class, so there is no rule to edit (its style comes from inline code).' }); continue; }
      const before = files.find(f => f.filename === target.file)?.content ?? '';
      const current = content(target.file);
      const after = patchCssRule(current, target.local, edit.changes);
      if (after == null) { unresolved.push({ nodeName: edit.nodeName, kind: 'style', reason: `Rule .${target.local} not found in ${target.file}.` }); continue; }
      const existing = ruleDeclarations(current, target.local) || {};
      const tokens = edit.changes.filter(c => /var\(--/.test(existing[c.property] || '') && !/var\(--/.test(c.after)).map(c => ({ property: c.property, was: existing[c.property] }));
      // Automatic write-back never replaces a design token on its own: that edit waits for a review.
      if (auto && tokens.length) { unresolved.push({ nodeId: edit.nodeId, nodeName: edit.nodeName, kind: 'style', held: true, reason: `Replaces design token ${tokens[0].was} on ${tokens[0].property}; held for review (Sync → Write Design Changes to Source).` }); continue; }
      record(target.file, byFile.get(target.file)?.before ?? before, after, { ...edit, target: `${target.file} .${target.local}`, tokens });
    } else {
      const hits = findTextLiteral(edit.before, files);
      const files_ = [...new Set(hits.map(h => h.file))];
      if (!hits.length) { unresolved.push({ nodeName: edit.nodeName, kind: 'text', reason: `“${edit.before}” was not found as a literal in the source (it may be built at runtime).` }); continue; }
      const chosen = Number.isInteger(choices[edit.nodeId]) ? hits[choices[edit.nodeId]] : null;
      if (hits.length > 1 && !chosen) { unresolved.push({ nodeId: edit.nodeId, nodeName: edit.nodeName, kind: 'text', reason: `“${edit.before}” appears ${hits.length} times (${files_.slice(0, 3).join(', ')}). Choose which one this element shows.`, choices: hits.map((h, i) => ({ index: i, file: h.file, line: lineOf(files.find(f => f.filename === h.file)?.content || '', h.index), context: contextOf(files.find(f => f.filename === h.file)?.content || '', h.index) })) }); continue; }
      const hit = chosen || hits[0], before = files.find(f => f.filename === hit.file)?.content ?? '';
      // Re-locate in the current (possibly already patched) content.
      const current = content(hit.file), sameFile = hits.filter(h => h.file === hit.file), nth = sameFile.indexOf(hit), again = findTextLiteral(edit.before, [{ filename: hit.file, content: current }]).filter(h => h.quote === hit.quote)[Math.max(0, nth)] || hit;
      record(hit.file, byFile.get(hit.file)?.before ?? before, replaceLiteral(current, again, edit.after), { ...edit, target: `${hit.file}${hit.i18n ? ' (translation)' : ''}` });
    }
  }
  return { patches: [...byFile.values()].filter(p => p.after !== p.before), unresolved };
}

/** After applying, make the current design the new baseline for the written layers. */
export function acceptWrittenEdits(project, nodeIds) {
  const ids = new Set(nodeIds);
  for (const page of project.pages || []) walk(page.root, node => {
    if (!ids.has(node.id) || !node.meta?.captured) return;
    node.meta.captured.style = { ...(node.style?.base || {}) };
    if (typeof node.props?.text === 'string' && node.meta.captured.text) node.meta.captured.text = node.props.text;
  });
}

/** Which workspace files the plan needs: stylesheets, i18n files and text-bearing sources. */
export function writebackCandidates(paths) {
  return paths.map(norm).filter(p => !/(^|\/)(node_modules|dist|build|\.git|coverage)\//.test(p) && (CSS_EXT.test(p) || I18N_PATH.test(p) || /\.(ts|tsx|js|jsx|mjs|vue|svelte|html?|json)$/i.test(p))).slice(0, 4000);
}

/** The written baseline of some layers, kept outside undo history so undo can write the old value back. */
export function baselineOf(project, nodeIds) {
  const ids = new Set(nodeIds), out = {};
  for (const page of project.pages || []) walk(page.root, node => {
    if (ids.has(node.id) && node.meta?.captured) out[node.id] = { style: { ...(node.meta.captured.style || {}) }, text: node.meta.captured.text || '' };
  });
  return out;
}

/** Put a remembered written baseline back onto layers (after undo/redo restored older ones). */
export function applyBaseline(project, baseline = {}) {
  for (const page of project.pages || []) walk(page.root, node => {
    const b = baseline[node.id];
    if (!b || !node.meta?.captured) return;
    node.meta.captured.style = { ...b.style };
    if (node.meta.captured.text) node.meta.captured.text = b.text;
  });
  return project;
}
