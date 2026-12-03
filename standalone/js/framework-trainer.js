// Framework trainer: learn an unsupported UI framework from example source,
// let the user map its widgets to designer types, and save the result as a
// shareable plugin (pure JSON data: no code, no regexes) that imports that
// framework and generates code for it from templates.
//
// Two syntax families cover most UI toolkits:
//  - markup: tag trees (XAML/Avalonia, Android XML, GTK/Qt .ui, FXML, MXML…)
//  - code:   nested constructor calls (Flutter, Jetpack Compose, SwiftUI,
//            Slint-like DSLs) and imperative construction with parent links
//            (Swing, Tkinter, GTK/PyGObject, wxPython…).

import { createNeutralNode, createNeutralDocument } from './roundtrip-neutral-ir.js';

export const TRAINED_TYPES = ['container', 'row', 'column', 'grid', 'stack', 'text', 'heading', 'button', 'link', 'input', 'checkbox', 'radio', 'image', 'select', 'divider', 'ignore'];
const NAME = /^[A-Za-z_][\w.:-]{0,99}$/;
const MARKUP_EXT = new Set(['.xml', '.xaml', '.axaml', '.ui', '.fxml', '.mxml', '.xhtml', '.glade', '.blp', '.html', '.htm', '.vue', '.svelte', '.jsx', '.tsx', '.zul', '.xul']);
const HASH_COMMENT_EXT = new Set(['.py', '.rb', '.sh', '.pl', '.r', '.nim', '.cr', '.tcl', '.coffee']);
const TEXT_ATTRS = ['text', 'Text', 'content', 'Content', 'label', 'Label', 'title', 'Title', 'android:text', 'Header', 'caption', 'Caption', 'value', 'placeholder', 'hint', 'android:hint', 'Watermark', 'PlaceholderText'];
const CHILD_PARAMS = new Set(['children', 'child', 'content', 'body', 'items', 'home', 'controls', 'widgets', 'actions', 'tabs', 'pages', 'slivers', 'leading', 'trailing', 'title', 'label', 'icon', 'header', 'footer', 'appBar', 'bottomNavigationBar', 'floatingActionButton', 'drawer']);
const PARENT_METHODS = /^(add|append|insert|pack|attach|put|set_child|setChild|setContent|set_content|addView|addWidget|addChild|add_child|addItem|add_item|addTab|setCentralWidget|setLayout|setWidget|add_named)/;
const ext = name => (/\.[^./\\]+$/.exec(String(name || '').toLowerCase()) || [''])[0];
const fileName = f => String(f?.filename || f?.path || f?.relativePath || f?.name || '');
const fileSource = f => String(f?.content ?? f?.source ?? '');

/** Best-guess designer type from a widget name. */
export function guessType(name) {
  const n = String(name).split(/[.:]/).pop();
  if (/^(ignore|Modifier|EdgeInsets|TextStyle|Color|Colors|Duration|Size|Offset|Padding?Values|BorderRadius|Border|BoxDecoration|Theme|Font|Insets|Thickness|Brush|Key|Alignment|Icons?Data|MainAxis|CrossAxis|Spacer)$/.test(n)) return n === 'Spacer' ? 'container' : 'ignore';
  if (/check|switch|toggle/i.test(n)) return 'checkbox';
  if (/radio/i.test(n)) return 'radio';
  if (/button|btn$/i.test(n)) return 'button';
  if (/link|hyperlink/i.test(n)) return 'link';
  if (/combo|dropdown|picker|spinner$|select|choice/i.test(n)) return 'select';
  if (/entry|edit|input|textfield|textbox|textarea|field$|spinbox|search/i.test(n)) return 'input';
  if (/heading|headline|^h[1-6]$|title$/i.test(n) && !/bar/i.test(n)) return 'heading';
  if (/label|text|caption|typography|message/i.test(n)) return 'text';
  if (/image|picture|icon|avatar|bitmap|svg/i.test(n)) return 'image';
  if (/divider|separator|^hr$/i.test(n)) return 'divider';
  if (/^(h?stack|row|hbox|horizontal|flowrow|wrap)$|row$|hbox|horizontal/i.test(n)) return 'row';
  if (/^(v?stack|column|col|vbox|vertical|listview|list|lazycolumn)$|column$|vbox|vertical/i.test(n)) return 'column';
  if (/grid|table|uniform/i.test(n)) return 'grid';
  if (/zstack|^stack$|overlay|layered|canvas|absolute/i.test(n)) return 'stack';
  return 'container';
}

// ------------------------------------------------------------------ markup
function parseMarkup(source) {
  const s = String(source), root = { name: '#root', attrs: {}, text: '', children: [], line: 1 }, stack = [root];
  let i = 0, line = 1;
  const count = (a, b) => { for (let k = a; k < b; k++) if (s.charCodeAt(k) === 10) line++; };
  const skipTo = (marker) => { const j = s.indexOf(marker, i); const end = j < 0 ? s.length : j + marker.length; count(i, end); i = end; };
  while (i < s.length) {
    if (s.startsWith('<!--', i)) { skipTo('-->'); continue; }
    if (s.startsWith('<![CDATA[', i)) { const j = s.indexOf(']]>', i); const text = s.slice(i + 9, j < 0 ? s.length : j); stack.at(-1).text += text; skipTo(']]>'); continue; }
    if (s.startsWith('<?', i) || s.startsWith('<!', i)) { skipTo('>'); continue; }
    if (s[i] === '<' && s[i + 1] === '/') { const j = s.indexOf('>', i), at = i; const name = s.slice(i + 2, j < 0 ? s.length : j).trim(); count(i, j < 0 ? s.length : j + 1); i = j < 0 ? s.length : j + 1; for (let k = stack.length - 1; k > 0; k--) if (stack[k].name === name) { stack[k].innerEnd = at; stack[k].end = j < 0 ? s.length : j + 1; stack.length = k; break; } continue; }
    if (s[i] === '<' && /[A-Za-z_]/.test(s[i + 1] || '')) {
      let j = i + 1; while (j < s.length && !/[\s/>]/.test(s[j])) j++;
      const el = { name: s.slice(i + 1, j), attrs: {}, attrSpans: {}, text: '', children: [], line, start: i };
      // attributes
      while (j < s.length) {
        while (/\s/.test(s[j] || '')) { if (s[j] === '\n') line++; j++; }
        if (s[j] === '>' || (s[j] === '/' && s[j + 1] === '>') || j >= s.length) break;
        let k = j; while (k < s.length && !/[\s=/>]/.test(s[k])) k++; const j0 = j, k0 = k;
        const an = s.slice(j, k); j = k; let value = '';
        while (/\s/.test(s[j] || '')) j++;
        if (s[j] === '=') {
          j++; while (/\s/.test(s[j] || '')) j++;
          const q = s[j];
          if (q === '"' || q === "'") { const e = s.indexOf(q, j + 1); value = s.slice(j + 1, e < 0 ? s.length : e); el.attrSpans[s.slice(j0, k0)] = [j + 1, e < 0 ? s.length : e]; count(j, e < 0 ? s.length : e); j = e < 0 ? s.length : e + 1; }
          else if (q === '{') { let d = 0, e = j; for (; e < s.length; e++) { if (s[e] === '{') d++; else if (s[e] === '}' && --d === 0) break; } value = s.slice(j, e + 1); count(j, e); j = e + 1; }
          else { let e = j; while (e < s.length && !/[\s>]/.test(s[e]) && !(s[e] === '/' && s[e + 1] === '>')) e++; value = s.slice(j, e); j = e; }
        }
        if (an) el.attrs[an] = decodeEntities(value);
        if (j === k && !an) j++;
      }
      const selfClose = s[j] === '/';
      count(i, j); i = s.indexOf('>', j) + 1 || s.length; el.innerStart = i; if (selfClose) el.end = i;
      stack.at(-1).children.push(el);
      if (!selfClose && !/^(br|hr|img|input|meta|link)$/i.test(el.name)) stack.push(el);
      continue;
    }
    const j = s.indexOf('<', i + 1), end = j < 0 ? s.length : j, chunk = s.slice(i, end);
    stack.at(-1).text += decodeEntities(chunk); count(i, end); i = end;
  }
  return root;
}
function decodeEntities(v) { return String(v).replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n))).replace(/&amp;/g, '&'); }

/** Normalize markup quirks into a plain element tree: GTK <object class>, <property>, wrappers, XAML property elements. */
function markupElements(node, outer = null) {
  const out = [];
  for (const c of node.children) {
    if (c.name === 'property' && c.attrs.name) continue; // consumed by parent below
    if (/\./.test(c.name) && /^[A-Z]/.test(c.name)) continue; // XAML <Grid.RowDefinitions>
    if (/^(child|children|packing|items|template|layout|placeholder|style|resources|styles?)$/.test(c.name) && !c.attrs.class) { const only = c.children.filter(x => !(x.name === 'property' && x.attrs.name)).length === 1; out.push(...markupElements(c, only && c.end ? [c.start, c.end] : null)); continue; }
    const name = c.name === 'object' || c.name === 'widget' ? (c.attrs.class || c.name) : c.name;
    const attrs = { ...c.attrs };
    const textSpans = { ...c.attrSpans };
    for (const p of c.children) if (p.name === 'property' && p.attrs.name) { attrs[p.attrs.name] = p.text.trim(); if (p.innerEnd != null && !p.children.length) textSpans[p.attrs.name] = [p.innerStart, p.innerEnd]; }
    for (const p of c.children) if (p.name === 'string' && p.attrs.name && !attrs[p.attrs.name]) attrs[p.attrs.name] = p.text.trim(); // Qt .ui <property name="text"><string>…
    for (const p of c.children) if (p.name === 'property' && p.attrs.name) for (const q of p.children) if (q.name === 'string' && !attrs[p.attrs.name]) attrs[p.attrs.name] = q.text.trim();
    if (!c.children.length && c.innerEnd != null && c.text.trim()) textSpans['#content'] = [c.innerStart, c.innerEnd];
    const span = c.end ? [c.start, c.end] : null;
    out.push({ name, attrs, text: c.text.replace(/\s+/g, ' ').trim(), line: c.line, children: markupElements(c), syntax: 'markup', span, outer: outer && span ? outer : span, textSpans });
  }
  return out;
}

// ------------------------------------------------------------------ code
function tokenize(source, hashComments) {
  const s = String(source), out = []; let i = 0, line = 1;
  while (i < s.length) {
    const ch = s[i];
    if (ch === '\n') { line++; i++; continue; }
    if (/\s/.test(ch)) { i++; continue; }
    if (ch === '/' && s[i + 1] === '/') { while (i < s.length && s[i] !== '\n') i++; continue; }
    if (ch === '/' && s[i + 1] === '*') { const j = s.indexOf('*/', i + 2); const end = j < 0 ? s.length : j + 2; for (let k = i; k < end; k++) if (s[k] === '\n') line++; i = end; continue; }
    if (ch === '#' && hashComments) { while (i < s.length && s[i] !== '\n') i++; continue; }
    if (ch === '"' || ch === "'" || ch === '`') {
      const triple = s.startsWith(ch.repeat(3), i), q = triple ? ch.repeat(3) : ch;
      let j = i + q.length, value = '';
      while (j < s.length && !s.startsWith(q, j)) { if (s[j] === '\\' && !triple) { value += s[j + 1] === 'n' ? '\n' : s[j + 1] ?? ''; j += 2; continue; } if (s[j] === '\n') { line++; if (!triple && ch !== '`') break; } value += s[j++]; }
      out.push({ t: 'str', v: value, q: ch, line, s: i, e: j + q.length, qlen: q.length }); i = j + q.length; continue;
    }
    if (/[A-Za-z_$@]/.test(ch)) { let j = i + 1; while (j < s.length && /[\w$]/.test(s[j])) j++; out.push({ t: 'id', v: s.slice(i, j), line, s: i, e: j }); i = j; continue; }
    if (/\d/.test(ch)) { let j = i + 1; while (j < s.length && /[\w.]/.test(s[j])) j++; out.push({ t: 'num', v: s.slice(i, j), line, s: i, e: j }); i = j; continue; }
    out.push({ t: 'p', v: ch, line, s: i, e: i + 1 }); i++;
  }
  return out;
}

function parseCode(source, filename = '') {
  const toks = tokenize(source, HASH_COMMENT_EXT.has(ext(filename)));
  const symbols = new Map(), roots = [];
  const close = { '(': ')', '{': '}', '[': ']' };
  // qualified identifier ending at a constructor-ish name: a.b.Name or new Name / const Name
  function readName(i) {
    let j = i, parts = [];
    if (toks[j]?.t === 'id' && /^(new|const)$/.test(toks[j].v)) j++;
    if (toks[j]?.t !== 'id') return null;
    parts.push(toks[j].v); j++;
    while (toks[j]?.v === '.' && toks[j + 1]?.t === 'id') { parts.push(toks[j + 1].v); j += 2; }
    return { parts, next: j };
  }
  // Parse the balanced region opened at toks[i] (an opening bracket); returns { end, children, texts, named }
  function region(i, el) {
    const open = toks[i].v, want = close[open]; let j = i + 1, depth = 0, param = '';
    while (j < toks.length) {
      const tk = toks[j];
      if (tk.t === 'p' && (tk.v === '(' || tk.v === '{' || tk.v === '[') && !(depth === 0 && isCtorAt(j - 1))) { depth++; j++; continue; }
      if (tk.t === 'p' && (tk.v === ')' || tk.v === '}' || tk.v === ']')) { if (depth === 0) return j; depth--; j++; continue; }
      if (depth <= 1 && tk.t === 'id' && (toks[j + 1]?.v === ':' || (toks[j + 1]?.v === '=' && toks[j + 2]?.v !== '='))) { if (depth === 0 || open !== '(') param = tk.v; }
      if (tk.t === 'p' && tk.v === ',' && depth === 0) param = '';
      const ctor = ctorAt(j);
      if (ctor) {
        const child = ctor.el;
        child.param = depth <= 1 ? param : '';
        child.wrapper = open;
        if (child.param && !CHILD_PARAMS.has(child.param) && guessType(child.name) === 'container' && !child.children.length) child.valueOnly = true;
        el.children.push(child); j = ctor.end + 1; continue;
      }
      if (tk.t === 'str' && depth === 0 && open === '(') el.texts.push({ value: tk.v, key: param, quote: tk.q, s: tk.s + tk.qlen, e: tk.e - tk.qlen });
      j++;
    }
    return toks.length - 1;
  }
  function isCtorAt(j) { const tk = toks[j]; return tk?.t === 'id' && /^[A-Z]/.test(tk.v); }
  // A constructor: Name( … ) [ { … } ] or Name { … }
  function ctorAt(i) {
    const r = readName(i); if (!r) return null;
    // Name(...) or a named constructor such as Image.asset(...) / ElevatedButton.icon(...)
    const name = /^[A-Z]/.test(r.parts.at(-1)) ? r.parts.at(-1) : (r.parts.length > 1 && /^[A-Z]/.test(r.parts.at(-2)) ? r.parts.at(-2) : '');
    if (!name) return null;
    const nx = toks[r.next];
    if (!nx || nx.t !== 'p' || (nx.v !== '(' && nx.v !== '{')) return null;
    if (toks[i - 1]?.t === 'id' && /^(class|struct|interface|enum|object|fun|func|def|function|impl|extends|implements|trait|some|any|is|as|instanceof|typeof|record|protocol|extension|type|data|sealed|abstract|override|Widget)$/.test(toks[i - 1].v)) return null;
    if (nx.v === '{' && toks[i - 1]?.v === ':' ) return null; // type annotation `x: View {`
    const el = { name, attrs: {}, texts: [], children: [], line: toks[i].line, syntax: 'code', style: { paren: nx.v === '(', block: false } };
    let end = r.next;
    if (nx.v === '(') { end = region(r.next, el); }
    if (toks[end + 1]?.v === '{' && !(toks[end + 2]?.v === '}' && toks[end + 3]?.v === ')')) { // trailing block (Compose/SwiftUI/Kotlin DSL)
      el.style.block = true; const before = el.children.length; end = region(end + 1, el);
      for (const c of el.children.slice(before)) { c.param = c.param || ''; c.inBlock = true; }
    } else if (nx.v === '{') { el.style.block = true; }
    if (nx.v === '{') { el.style.paren = false; end = region(r.next, el); for (const c of el.children) c.inBlock = true; }
    el.span = [toks[i].s, toks[end]?.e ?? toks[i].e];
    return { el, end };
  }
  for (let i = 0; i < toks.length; i++) {
    // assignment: [val|var|let|const|final|auto] sym [: Type] = Ctor(...)
    let sym = '', k = i;
    if (toks[k]?.t === 'id' && /^(val|var|let|const|final|auto|private|public)$/.test(toks[k].v)) k++;
    if (toks[k]?.t === 'id' && toks[k + 1]?.v === '.' && toks[k + 2]?.t === 'id' && /^(self|this)$/.test(toks[k].v)) { sym = `${toks[k].v}.${toks[k + 2].v}`; k += 3; }
    else if (toks[k]?.t === 'id' && !/^[A-Z]/.test(toks[k].v)) { sym = toks[k].v; k++; }
    if (sym && toks[k]?.v === ':' && toks[k + 1]?.t === 'id') k += 2;
    if (sym && toks[k]?.v === '=' && toks[k + 1]?.v !== '=') {
      const c = ctorAt(k + 1);
      if (c) {
        // first positional argument naming a known symbol is the parent (Tkinter, wx, Gtk-style)
        const firstArg = toks[(() => { let j = k + 1; const r = readName(j); return r ? r.next + 1 : j; })()];
        const parentSym = firstArg?.t === 'id' && symbols.has(firstArg.v) ? firstArg.v : (firstArg?.t === 'id' && /^(self|this)$/.test(firstArg.v) && toks[(readName(k + 1)?.next ?? 0) + 2]?.v === '.' ? `${firstArg.v}.${toks[(readName(k + 1)?.next ?? 0) + 3]?.v}` : '');
        c.el.symbol = sym; c.el.stmtLine = toks[i].line; symbols.set(sym, c.el);
        if (parentSym && symbols.has(parentSym) && symbols.get(parentSym) !== c.el) { symbols.get(parentSym).children.push(c.el); c.el.linked = true; c.el.parentSym = parentSym; }
        else roots.push(c.el);
        i = c.end; continue;
      }
    }
    // parent.add(child)
    if (toks[i]?.t === 'id') {
      let j = i, path = [toks[j].v]; j++;
      while (toks[j]?.v === '.' && toks[j + 1]?.t === 'id') { path.push(toks[j + 1].v); j += 2; }
      const method = path.at(-1), owner = path.slice(0, -1).join('.');
      if (path.length > 1 && toks[j]?.v === '(' && PARENT_METHODS.test(method) && symbols.has(owner)) {
        const arg = toks[j + 1], argPath = arg?.t === 'id' ? (toks[j + 2]?.v === '.' && toks[j + 3]?.t === 'id' && /^(self|this)$/.test(arg.v) ? `${arg.v}.${toks[j + 3].v}` : arg.v) : '';
        const child = symbols.get(argPath);
        if (child && child !== symbols.get(owner)) {
          const at = roots.indexOf(child); if (at >= 0) roots.splice(at, 1);
          for (const el of symbols.values()) { const ci = el.children.indexOf(child); if (ci >= 0) el.children.splice(ci, 1); }
          symbols.get(owner).children.push(child); child.linked = true; child.addMethod = method; child.addLine = toks[i].line; child.addOwner = owner;
        }
        i = j; continue;
      }
    }
    const c = ctorAt(i);
    if (c) { roots.push(c.el); i = c.end; }
  }
  // texts → attrs; drop value-only constructs (style objects passed as named args)
  const finish = el => {
    el.children = el.children.filter(c => !c.valueOnly);
    for (const t of el.texts || []) { if (t.key) { if (el.attrs[t.key] == null) { el.attrs[t.key] = t.value; (el.textSpans ||= {})[t.key] = [t.s, t.e]; } } else if (el.attrs['#arg'] == null) { el.attrs['#arg'] = t.value; (el.textSpans ||= {})['#arg'] = [t.s, t.e]; } }
    el.quote = el.texts?.[0]?.quote || '"';
    el.children.forEach(finish);
    return el;
  };
  return roots.map(finish);
}

export function detectSyntax(files) {
  let markup = 0, code = 0;
  for (const f of files || []) { const e = ext(fileName(f)), src = fileSource(f).trimStart(); if (MARKUP_EXT.has(e) || src.startsWith('<')) markup++; else code++; }
  return markup > code ? 'markup' : 'code';
}

/** Parse one file into a generic element tree (array of roots). */
export function parseElements(source, { syntax = 'code', filename = '' } = {}) {
  return syntax === 'markup' ? markupElements(parseMarkup(source)) : parseCode(source, filename);
}

function walkEls(list, fn, parent = null) { for (const el of list) { fn(el, parent); walkEls(el.children || [], fn, el); } }
function textOf(el, rule) {
  if (!rule) return '';
  if (rule.textFrom === 'attr') return String(el.attrs?.[rule.textAttr] ?? '');
  if (rule.textFrom === 'arg') return String(el.attrs?.['#arg'] ?? '');
  if (rule.textFrom === 'content') return String(el.text ?? '');
  return '';
}

/**
 * Learn from example files. Returns { draft, report } where draft is an
 * editable plugin (validate before saving) and report lists stats per widget.
 */
export function learnFromExamples(files, { label = '', syntax = '' } = {}) {
  const list = (files || []).filter(f => fileSource(f).length && fileSource(f).length < 2_000_000).slice(0, 300);
  if (!list.length) throw new Error('Add at least one example source file.');
  syntax = syntax || detectSyntax(list);
  const stats = new Map(), extCount = new Map(), markerCount = new Map();
  for (const f of list) {
    const e = ext(fileName(f)); if (e) extCount.set(e, (extCount.get(e) || 0) + 1);
    const src = fileSource(f);
    for (const m of src.matchAll(/^\s*(?:import|from|using|#include|require|package|@import)\s+["'<]?([\w./:@-]{2,100})/gm)) markerCount.set(m[1], (markerCount.get(m[1]) || 0) + 1);
    for (const m of src.matchAll(/\bxmlns(?::\w+)?="([^"]{4,120})"/g)) markerCount.set(m[1], (markerCount.get(m[1]) || 0) + 1);
    let roots;
    try { roots = parseElements(src, { syntax, filename: fileName(f) }); } catch { continue; }
    const parentOf = new Map();
    walkEls(roots, (el, parent) => {
      if (parent) parentOf.set(el, parent);
      if (!NAME.test(el.name)) return;
      const st = stats.get(el.name) || { occ: [], top: 0, name: el.name, count: 0, withChildren: 0, maxChildren: 0, textAttrs: new Map(), contentText: 0, argText: 0, sample: '', params: new Map(), blocks: 0, parens: 0, quote: '"', childTextVia: new Map(), linked: 0, addMethods: new Map(), inParam: new Map() };
      st.count++;
      if (!parent) st.top++;
      { let d = 0, p = parent; while (p) { d++; p = parentOf.get(p); } st.depth = (st.depth || 0) + d; }
      if (st.occ.length < 40) st.occ.push({ el, src, lines: null });
      if (el.children.length) { st.withChildren++; st.maxChildren = Math.max(st.maxChildren, el.children.length); }
      for (const a of TEXT_ATTRS) if (typeof el.attrs?.[a] === 'string' && el.attrs[a].trim() && !/^[@{]/.test(el.attrs[a])) st.textAttrs.set(a, (st.textAttrs.get(a) || 0) + 1);
      for (const [k, v] of Object.entries(el.attrs || {})) if (k !== '#arg' && /^(text|title|label|content|value|caption|hint|placeholder)$/i.test(k) && typeof v === 'string' && v.trim()) st.textAttrs.set(k, (st.textAttrs.get(k) || 0) + 1);
      if (el.text) st.contentText++;
      if (el.attrs?.['#arg']) { st.argText++; st.quote = el.quote || st.quote; }
      if (!st.sample) st.sample = el.attrs?.['#arg'] || TEXT_ATTRS.map(a => el.attrs?.[a]).find(Boolean) || el.text || '';
      if (el.style?.block) st.blocks++; else if (el.style?.paren) st.parens++;
      for (const c of el.children) { if (c.param) st.params.set(c.param, (st.params.get(c.param) || 0) + 1); }
      if (el.children.length === 1 && !el.attrs?.['#arg'] && el.children[0].attrs?.['#arg']) st.childTextVia.set(`${el.children[0].param || ''}|${el.children[0].name}`, (st.childTextVia.get(`${el.children[0].param || ''}|${el.children[0].name}`) || 0) + 1);
      if (el.linked) st.linked++;
      if (el.addMethod) st.addMethods.set(el.addMethod, (st.addMethods.get(el.addMethod) || 0) + 1);
      if (el.param) st.inParam.set(el.param, (st.inParam.get(el.param) || 0) + 1);
      if (el.param && !CHILD_PARAMS.has(el.param) && !el.inBlock) st.valueUse = (st.valueUse || 0) + 1;
      stats.set(el.name, st);
    });
  }
  if (!stats.size) throw new Error(syntax === 'markup' ? 'No elements were found. Check that the examples are markup files (XML, XAML, .ui …).' : 'No widget constructors were found. Widgets must be written as Name(...) or Name { ... }.');
  const top = (m) => [...m.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] || '';
  const imperative = [...stats.values()].some(st => st.linked > 0);
  const elements = [...stats.values()].sort((a, b) => b.count - a.count).slice(0, 300).map(st => {
    let type = guessType(st.name);
    if (type === 'ignore' && st.withChildren) type = 'container';
    if (syntax === 'code' && st.valueUse === st.count && !st.withChildren) type = 'ignore'; // only ever a parameter value (InputDecoration, TextStyle …)
    if (type === 'container' && !st.withChildren && !st.textAttrs.size && !st.argText && !st.contentText && syntax === 'code' && [...st.inParam.keys()].some(p => !CHILD_PARAMS.has(p))) type = 'ignore';
    const textAttr = top(st.textAttrs);
    const textFrom = syntax === 'markup' ? (textAttr ? 'attr' : st.contentText ? 'content' : '') : (st.argText ? 'arg' : textAttr ? 'attr' : st.childTextVia.size ? 'child' : '');
    const [childParam = '', childName = ''] = top(st.childTextVia).split('|');
    const childrenParam = top(st.params);
    const rule = { name: st.name, type, count: st.count, sample: String(st.sample).slice(0, 80), textFrom, textAttr: textFrom === 'attr' ? textAttr : '', childText: textFrom === 'child' ? { param: childParam, name: childName } : null,
      childrenStyle: !st.withChildren && !['container', 'row', 'column', 'grid', 'stack'].includes(type) ? 'none' : syntax === 'markup' ? 'nested' : imperative && st.linked ? 'imperative' : st.blocks >= st.parens ? 'block' : 'param',
      childrenParam: syntax === 'code' && st.blocks < st.parens ? childrenParam : '', addMethod: top(st.addMethods), quote: st.quote };
    if (imperative && st.occ.some(o => o.el.symbol)) rule.childrenStyle = 'imperative';
    rule.rootShare = Math.round((st.top / st.count) * 100) / 100;
    rule.depth = Math.round(((st.depth || 0) / st.count) * 10) / 10;
    rule.symbol = st.occ.find(o => o.el.symbol && /^[A-Za-z_]\w*$/.test(o.el.symbol))?.el.symbol || '';
    Object.defineProperty(rule, '_occ', { value: st.occ, enumerable: false });
    const ownHead = o => { const s0 = (o.el.span || o.el.outer || [0])[0], h = o.src.slice(s0, s0 + 400); let n = 0; const m = [...h.matchAll(/<(?!\/|property\b|!)[A-Za-z]/g)]; for (const x of m) { if (++n === 2) return h.slice(0, x.index); } return h; };
    const horizontal = o => /horizontal|\bhbox\b/i.test(JSON.stringify(o.el.attrs || {})) || (syntax === 'markup' && /orientation[^<>]{0,40}>?\s*horizontal/i.test(ownHead(o)));
    const isBoxRule = ['container', 'row', 'column', 'grid', 'stack'].includes(type);
    const rowOcc = isBoxRule ? st.occ.filter(horizontal) : [], restOcc = isBoxRule && rowOcc.length ? st.occ.filter(o => !horizontal(o)) : st.occ;
    rule.template = sampleTemplate(rule, restOcc.length ? restOcc : st.occ, syntax) || defaultTemplate(rule, syntax);
    rule.rowTemplate = rowOcc.length && restOcc.length ? sampleTemplate(rule, rowOcc, syntax) : '';
    return rule;
  });
  const extensions = [...extCount.entries()].sort((a, b) => b[1] - a[1]).map(([e]) => e).slice(0, 6);
  const markers = [...markerCount.entries()].filter(([m]) => !/^(java|javax|kotlin|android\.os|std|os|sys|re|math|typing|System|Foundation|dart:core)$/.test(m)).sort((a, b) => b[1] - a[1]).map(([m]) => m).slice(0, 5);
  const draftLabel = String(label || markers[0]?.split(/[/.:]/).filter(Boolean).pop() || 'Custom framework').trim().slice(0, 120);
  const slug = draftLabel.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60) || 'framework';
  const draft = { version: 2, id: `learned.${slug}`, label: draftLabel, syntax, extensions, markers, elements, indent: syntax === 'markup' ? '  ' : '    ', fileTemplate: '{body}', exportExtension: extensions[0] || (syntax === 'markup' ? '.xml' : '.txt'), meta: { exampleFiles: list.length, trainedAt: new Date().toISOString() } };
  draft.fileTemplate = learnFileTemplate(draft, list) || '{body}';
  const used = elements.filter(e => e.type !== 'ignore');
  const report = { files: list.length, syntax, elements: elements.length, mapped: used.length, ignored: elements.length - used.length, imperative };
  return { draft, report };
}

const collapse = v => String(v).replace(/\s*\n\s*/g, ' ').replace(/[ \t]{2,}/g, ' ').replace(/([([])\s+/g, '$1').replace(/\s+([)\]])/g, '$1').replace(/,\s*([)\]])/g, '$1');
const escRe = v => String(v).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
function dedent(text) {
  const lines = String(text).split('\n');
  const rest = lines.slice(1).filter(l => l.trim());
  const min = rest.length ? Math.min(...rest.map(l => /^[ \t]*/.exec(l)[0].length)) : 0;
  return [lines[0], ...lines.slice(1).map(l => l.slice(Math.min(min, /^[ \t]*/.exec(l)[0].length)))].join('\n').replace(/[ \t]+$/gm, '');
}
function markupSample(rule, occ) {
  const isBox = ['container', 'row', 'column', 'grid', 'stack'].includes(rule.type), cands = [];
  for (const { el, src } of occ) {
    const o = el.outer || el.span; if (!o) continue;
    if (isBox) {
      const kids = el.children.map(c => c.outer || c.span); if (!kids.length || kids.some(k => !k)) continue;
      const first = Math.min(...kids.map(k => k[0])), last = Math.max(...kids.map(k => k[1]));
      const prefix = dedent(src.slice(o[0], first)).trimEnd(), suffix = dedent(src.slice(last, o[1]).trim());
      if (prefix.length > 400 || suffix.length > 120) continue;
      cands.push(`${prefix}\n{children}\n${suffix}`);
      continue;
    }
    if (el.children.length) continue;
    const key = rule.textFrom === 'attr' ? rule.textAttr : rule.textFrom === 'content' ? '#content' : '';
    const ts = key ? el.textSpans?.[key] : null;
    if (key && !ts) continue;
    const t = ts ? `${src.slice(o[0], ts[0])}${rule.type === 'image' ? '{src}' : '{text}'}${src.slice(ts[1], o[1])}` : src.slice(o[0], o[1]);
    if (t.length > 400) continue;
    cands.push(dedent(t));
  }
  return cands.sort((a, b) => a.length - b.length)[0] || '';
}
/** Build an export template from the shortest real occurrence in the examples, so the framework's own syntax is kept. */
function sampleTemplate(rule, occ, syntax) {
  if (rule.type === 'ignore') return '';
  if (syntax === 'markup') return markupSample(rule, occ);
  const isBox = ['container', 'row', 'column', 'grid', 'stack'].includes(rule.type);
  const cands = [];
  for (const { el, src } of occ) {
    if (rule.childrenStyle === 'imperative') {
      if (!el.symbol || !el.stmtLine) continue;
      const lines = src.split(/\r?\n/), symRe = new RegExp(`(^|[^\\w.$])${escRe(el.symbol)}(?![\\w$])`, 'g');
      let stmt = (lines[el.stmtLine - 1] || '').trim();
      if (!stmt || stmt.length > 240) continue;
      const text = textOf(el, rule);
      if (text) { const at = stmt.indexOf(text); if (at < 0) continue; stmt = `${stmt.slice(0, at)}{text}${stmt.slice(at + text.length)}`; }
      stmt = stmt.replace(symRe, '$1{var}');
      if (el.parentSym) stmt = stmt.replace(new RegExp(`(^|[^\\w.$])${escRe(el.parentSym)}(?![\\w$])`), '$1{parent}');
      let add = '';
      if (el.addLine && el.addOwner) add = (lines[el.addLine - 1] || '').trim().replace(symRe, '$1{var}').replace(new RegExp(`(^|[^\\w.$])${escRe(el.addOwner)}(?![\\w$])`), '$1{parent}');
      const after = lines.map(l => l.trim()).find(l => new RegExp(`^${escRe(el.symbol)}\\.(pack|grid|place|show|show_all|setVisible|set_visible|Show|present)\\b`).test(l));
      const parts = [stmt, add && add.length < 200 ? add : '', after ? after.replace(symRe, '$1{var}') : ''].filter(Boolean);
      if (isBox) parts.push('{children}');
      cands.push(parts.join('\n'));
      continue;
    }
    if (!el.span) continue;
    if (isBox) {
      // value arguments such as Modifier.padding(…) stay in the template; only real child widgets become {children}
      const kids = el.children.filter(c => c.span && (c.inBlock || !c.param || CHILD_PARAMS.has(c.param)) && guessType(c.name) !== 'ignore');
      if (!kids.length || new Set(kids.map(c => (c.inBlock ? '#block' : c.param))).size !== 1) continue;
      const lo = Math.min(...kids.map(c => c.span[0])), hi = Math.max(...kids.map(c => c.span[1]));
      if (el.children.some(c => !kids.includes(c) && c.span && c.span[0] > lo && c.span[1] < hi)) continue;
      const first = Math.min(...kids.map(c => c.span[0])), last = Math.max(...kids.map(c => c.span[1]));
      const prefix = collapse(src.slice(el.span[0], first)).trimEnd(), suffix = collapse(src.slice(last, el.span[1])).trim().replace(/^,\s*/, '').replace(/\s+/g, '').replace(/,(?=[)\]}])/g, '');
      if (prefix.length > 200 || suffix.length > 12) continue;
      cands.push(`${prefix}\n{children}\n${suffix}`);
      continue;
    }
    let host = el, key = rule.textFrom === 'arg' ? '#arg' : rule.textAttr;
    if (rule.textFrom === 'child') { host = el.children.find(c => c.name === rule.childText?.name && c.textSpans?.['#arg']); key = '#arg'; if (!host) continue; }
    if (el.children.some(c => c !== host && !c.valueOnly && c.span && guessType(c.name) !== 'ignore')) continue;
    const span = rule.textFrom ? host.textSpans?.[key] : null;
    if (rule.textFrom && !span) continue;
    const ph = rule.type === 'image' ? '{src}' : '{text}';
    const t = span ? `${src.slice(el.span[0], span[0])}${ph}${src.slice(span[1], el.span[1])}` : src.slice(el.span[0], el.span[1]);
    if (t.length > 300) continue;
    cands.push(collapse(t));
  }
  return cands.sort((a, b) => a.length - b.length)[0] || '';
}

/** The first example file with its UI replaced by {body}: imports, class/main wrappers and app shells survive export. */
function learnFileTemplate(draft, files) {
  const rules = exportRules(draft), first = files[0], src = fileSource(first);
  if (!src) return '';
  const imperative = draft.elements.some(e => e.childrenStyle === 'imperative' && e.type !== 'ignore');
  if (imperative) {
    const lines = src.split(/\r?\n/), used = [];
    for (const e of draft.elements) for (const o of e._occ || []) if (o.src === src && o.el.stmtLine) {
      used.push(o.el.stmtLine); if (o.el.addLine) used.push(o.el.addLine);
      lines.forEach((l, i) => { if (o.el.symbol && new RegExp(`^\\s*${escRe(o.el.symbol)}\\.(pack|grid|place|show|show_all|setVisible|set_visible|Show|present)\\b`).test(l)) used.push(i + 1); });
    }
    if (!used.length) return '';
    const lo = Math.min(...used), hi = Math.max(...used), pad = /^[ \t]*/.exec(lines[lo - 1])[0];
    // statements between lo and hi that are not widget lines (config, callbacks) are dropped; the root var keeps its example name
    const t = [...lines.slice(0, lo - 1), `${pad}{body}`, ...lines.slice(hi)].join('\n');
    return t.length <= 4000 ? t : '';
  }
  const target = rules.column || rules.container;
  const occ = (target?._occ || []).filter(o => o.src === src && (o.el.outer || o.el.span)).sort((a, b) => ((b.el.outer || b.el.span)[1] - (b.el.outer || b.el.span)[0]) - ((a.el.outer || a.el.span)[1] - (a.el.outer || a.el.span)[0]))[0];
  if (!occ) return '';
  const span = occ.el.outer || occ.el.span, t = `${src.slice(0, span[0])}{body}${src.slice(span[1])}`;
  return t.length <= 4000 ? t : '';
}

/** Starting export template for a rule; users can edit it in the mapping table. */
export function defaultTemplate(rule, syntax) {
  const n = rule.name, q = rule.quote === "'" ? "'" : '"', isBox = ['container', 'row', 'column', 'grid', 'stack'].includes(rule.type);
  if (syntax === 'markup') {
    if (isBox) return `<${n}>\n{children}\n</${n}>`;
    if (rule.textFrom === 'attr') return `<${n} ${rule.textAttr}="{text}" />`;
    if (rule.textFrom === 'content') return `<${n}>{text}</${n}>`;
    return `<${n} />`;
  }
  if (rule.childrenStyle === 'imperative') {
    const add = rule.addMethod || 'add';
    const text = rule.textFrom === 'arg' ? `${q}{text}${q}` : rule.textFrom === 'attr' ? `${rule.textAttr}=${q}{text}${q}` : '';
    return isBox ? `{var} = ${n}({parentArg})\n{parent}.${add}({var})\n{children}` : `{var} = ${n}(${['{parentArg}', text].filter(Boolean).join(', ')})\n{parent}.${add}({var})`;
  }
  if (isBox && rule.childrenStyle === 'param') { const p = rule.childrenParam || 'children'; return /^(children|items|actions|controls|widgets|tabs|pages|slivers|content)$/.test(p) ? `${n}(${p}: [\n{children}\n])` : `${n}(${p}:\n{children}\n)`; }
  if (isBox) return `${n} {\n{children}\n}`;
  if (rule.type === 'image' && rule.textFrom === 'arg') return `${n}(${q}{src}${q})`;
  if (rule.textFrom === 'arg') return `${n}(${q}{text}${q})`;
  if (rule.textFrom === 'attr') return `${n}(${rule.textAttr}: ${q}{text}${q})`;
  if (rule.textFrom === 'child' && rule.childText?.name) return `${n}(${rule.childText.param ? `${rule.childText.param}: ` : ''}${rule.childText.name}(${q}{text}${q}))`;
  return `${n}()`;
}

/** Validate a trained (version 2) plugin; returns a clean copy. Data only. */
export function validateTrainedPlugin(spec) {
  if (!spec || typeof spec !== 'object' || spec.version !== 2) throw new Error('Unsupported trained plugin format.');
  if (!/^learned\.[a-z0-9][a-z0-9-]{0,62}$/.test(spec.id || '')) throw new Error('Invalid plugin id.');
  const label = String(spec.label || '').trim(); if (!label || label.length > 120) throw new Error('A framework name is required.');
  if (!['markup', 'code'].includes(spec.syntax)) throw new Error('Syntax must be markup or code.');
  const str = (v, max) => { const s = String(v ?? ''); if (s.length > max) throw new Error('A plugin value is too long.'); return s; };
  const extensions = (spec.extensions || []).map(e => String(e).toLowerCase()).filter(e => /^\.[a-z0-9]{1,12}$/.test(e)).slice(0, 10);
  if (!extensions.length) throw new Error('At least one file extension is required (for example .dart).');
  const markers = (spec.markers || []).map(m => str(m, 160).trim()).filter(Boolean).slice(0, 10);
  if (!Array.isArray(spec.elements) || !spec.elements.length || spec.elements.length > 300) throw new Error('The plugin needs between 1 and 300 widget mappings.');
  const elements = spec.elements.map(e => {
    if (!e || !NAME.test(e.name || '')) throw new Error(`Invalid widget name: ${e?.name}`);
    if (!TRAINED_TYPES.includes(e.type)) throw new Error(`Invalid type for ${e.name}: ${e.type}`);
    const textFrom = ['attr', 'arg', 'content', 'child', ''].includes(e.textFrom || '') ? (e.textFrom || '') : '';
    const childrenStyle = ['block', 'param', 'nested', 'imperative', 'none'].includes(e.childrenStyle) ? e.childrenStyle : 'none';
    return { name: e.name, type: e.type, textFrom, textAttr: textFrom === 'attr' ? str(e.textAttr, 80) : '', childText: textFrom === 'child' && e.childText ? { param: str(e.childText.param, 60), name: str(e.childText.name, 100) } : null, childrenStyle, childrenParam: str(e.childrenParam, 60), addMethod: str(e.addMethod, 60), quote: e.quote === "'" ? "'" : '"', template: str(e.template, 2000), rowTemplate: str(e.rowTemplate, 2000), exportFor: Boolean(e.exportFor), count: Number(e.count) || 0, rootShare: Math.max(0, Math.min(1, Number(e.rootShare) || 0)), depth: Math.max(0, Math.min(99, Number(e.depth) || 0)), symbol: /^[A-Za-z_]\w{0,40}$/.test(e.symbol || '') ? e.symbol : '', sample: str(e.sample, 80) };
  });
  return { version: 2, id: spec.id, label, syntax: spec.syntax, extensions, markers, elements, indent: /^( {1,8}|\t)$/.test(spec.indent || '') ? spec.indent : '  ', fileTemplate: str(spec.fileTemplate || '{body}', 4000), exportExtension: /^\.[a-z0-9]{1,12}$/i.test(spec.exportExtension || '') ? spec.exportExtension.toLowerCase() : extensions[0], meta: { exampleFiles: Number(spec.meta?.exampleFiles) || 0, trainedAt: str(spec.meta?.trainedAt, 40), author: str(spec.meta?.author, 120), notes: str(spec.meta?.notes, 1000) } };
}

/** Score files for detection: 0..1. */
export function detectTrained(spec, files) {
  let best = 0;
  for (const f of files || []) {
    if (!spec.extensions.includes(ext(fileName(f)))) continue;
    const src = fileSource(f);
    if (spec.markers.length ? spec.markers.some(m => src.includes(m)) : true) best = Math.max(best, spec.markers.length ? 0.92 : 0.5);
  }
  return best;
}

const NEUTRAL_FOR = { container: 'container', row: 'container', column: 'container', grid: 'container', stack: 'container', text: 'text', heading: 'heading', button: 'button', link: 'link', input: 'input', checkbox: 'checkbox', radio: 'radio', image: 'image', select: 'select', divider: 'container' };

/** Import the entry file (or the first matching file) to a neutral document. */
export function importTrained(files, spec, entryFile = '') {
  spec = validateTrainedPlugin(spec);
  const candidates = (files || []).filter(f => spec.extensions.includes(ext(fileName(f))) && (!spec.markers.length || spec.markers.some(m => fileSource(f).includes(m))));
  const file = entryFile ? (files || []).find(f => fileName(f) === entryFile) : candidates[0] || (files || []).find(f => spec.extensions.includes(ext(fileName(f))));
  if (!file) throw new Error(entryFile ? `Entry file ${entryFile} was not found.` : `No ${spec.extensions.join('/')} file was found for ${spec.label}.`);
  const filename = fileName(file), rules = new Map(spec.elements.map(e => [e.name, e])), diagnostics = [];
  const unknown = new Map();
  const convert = (el) => {
    const rule = rules.get(el.name);
    const kids = el.children.flatMap(convert);
    if (!rule) { unknown.set(el.name, (unknown.get(el.name) || 0) + 1); return kids; }
    if (rule.type === 'ignore') return kids;
    let text = textOf(el, rule);
    let children = kids;
    if (!BOX.includes(rule.type) && (rule.textFrom === 'child' || (!text && ['button', 'link', 'checkbox', 'radio'].includes(rule.type) && kids.length === 1 && ['text', 'heading'].includes(kids[0].type)))) {
      const t = kids.find(k => ['text', 'heading'].includes(k.type));
      if (t && !text) { text = t.text; children = kids.filter(k => k !== t); }
    }
    const layout = ['row', 'column', 'grid', 'stack'].includes(rule.type) ? { kind: rule.type } : {};
    const attrs = {};
    for (const [k, v] of Object.entries(el.attrs || {})) if (k !== '#arg' && typeof v === 'string' && v.length < 300) attrs[k] = v;
    if (rule.type === 'image') { attrs.src ||= attrs.source || attrs.Source || attrs['android:src'] || text || ''; text = ''; }
    const node = createNeutralNode({ type: NEUTRAL_FOR[rule.type] || 'container', tag: rule.type === 'grid' ? 'grid' : rule.type === 'row' ? 'row' : rule.type === 'column' ? 'column' : el.name, name: el.symbol || el.name, text: ['container', 'row', 'column', 'grid', 'stack', 'divider'].includes(rule.type) ? '' : text, attrs, layout, source: { filename, line: el.line, backend: spec.id, symbolPath: el.symbol || '' } });
    node.children = children;
    return [node];
  };
  const roots = parseElements(fileSource(file), { syntax: spec.syntax, filename });
  const root = createNeutralNode({ type: 'root', tag: 'root', name: 'Root' });
  root.children = roots.flatMap(convert);
  if (unknown.size) diagnostics.push(`Not mapped (children kept): ${[...unknown.keys()].slice(0, 12).join(', ')}${unknown.size > 12 ? '…' : ''}. Map them in Train a Framework to import them as widgets.`);
  diagnostics.push(`Imported with the trained ${spec.label} plugin: a static approximation of the widget tree and literal text.`);
  return createNeutralDocument({ backend: spec.id, filename, root, diagnostics, metadata: { learned: true, trained: true, label: spec.label } });
}

// ------------------------------------------------------------------ export
const BOX = ['container', 'row', 'column', 'grid', 'stack'];
function designerKind(n) {
  const t = n.type;
  if (t === 'heading') return 'heading';
  if (['text', 'label'].includes(t)) return 'text';
  if (t === 'button') return 'button';
  if (t === 'link') return 'link';
  if (['input', 'textarea'].includes(t)) return 'input';
  if (t === 'select') return 'select';
  if (t === 'checkbox' || t === 'radio' || t === 'image') return t;
  const dir = String(n.style?.flexDirection || '').trim(), disp = String(n.style?.display || '');
  if (n.layout?.kind) return n.layout.kind;
  if (/grid/.test(disp) || /grid/i.test(n.tag || '')) return 'grid';
  if (/row/i.test(n.tag || '') || (/flex/.test(disp) && (!dir || dir === 'row'))) return 'row';
  return 'column';
}
/** Which rule to use for each kind when exporting (explicit exportFor wins, then most frequent). */
export function exportRules(spec) {
  const byType = new Map();
  for (const e of spec.elements) {
    if (e.type === 'ignore' || !e.template) continue;
    const cur = byType.get(e.type);
    const score = x => x.count * (1 - (x.rootShare || 0) * 0.9) + (x.depth || 0) * 0.05;
    if (!cur || (e.exportFor && !cur.exportFor) || (!cur.exportFor && !e.exportFor && score(e) > score(cur))) byType.set(e.type, e);
  }
  const pick = (...types) => { for (const t of types) if (byType.get(t)) return byType.get(t); return null; };
  return {
    heading: pick('heading', 'text'), text: pick('text', 'heading'), button: pick('button', 'link', 'text'), link: pick('link', 'button', 'text'),
    input: pick('input'), select: pick('select', 'input'), checkbox: pick('checkbox', 'radio'), radio: pick('radio', 'checkbox'), image: pick('image'),
    row: pick('row', 'container', 'column'), column: pick('column', 'container', 'row'), grid: pick('grid', 'column', 'container'), stack: pick('stack', 'container', 'column'), container: pick('container', 'column', 'row'),
  };
}
function escapeFor(spec, rule, value) {
  const v = String(value ?? '');
  if (spec.syntax === 'markup') return v.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const q = rule?.quote === "'" ? "'" : '"';
  return v.replace(/\\/g, '\\\\').replace(new RegExp(q, 'g'), `\\${q}`).replace(/\n/g, '\\n');
}
const reindent = (text, pad) => text.split('\n').map(l => (l ? pad + l : l)).join('\n');

/** Generate source for a neutral document. Returns { files, skipped }. */
export function generateTrained(doc, spec, { filename = '' } = {}) {
  spec = validateTrainedPlugin(spec);
  const rules = exportRules(spec), skipped = new Map(), ind = spec.indent || '  ';
  let counter = 0;
  const emit = (n, parentVar) => {
    const kind = BOX.includes(n.type) || n.type === 'container' || (n.children || []).length && !['button', 'link', 'text', 'heading'].includes(n.type) ? designerKind(n) : designerKind(n);
    const rule = rules[kind] || (n.children?.length ? rules.container : null);
    if (!rule) { skipped.set(kind, (skipped.get(kind) || 0) + 1); return (n.children || []).map(c => emit(c, parentVar)).filter(Boolean).join('\n'); }
    const isBox = BOX.includes(rule.type);
    const v = n.layout?.kind === '__root' && rule.symbol ? rule.symbol : `${String(rule.name).replace(/[^A-Za-z0-9]/g, '').replace(/^./, c => c.toLowerCase()) || 'w'}${++counter}`;
    const childText = isBox ? (n.children || []).map(c => emit(c, v)).filter(Boolean) : [];
    if (!isBox && (n.children || []).length) for (const c of n.children) { const k = designerKind(c); skipped.set(`${k} inside ${kind}`, (skipped.get(`${k} inside ${kind}`) || 0) + 1); }
    const sep = rule.childrenStyle === 'param' ? ',\n' : '\n';
    let out = kind === 'row' && rule.rowTemplate ? rule.rowTemplate : rule.template;
    // {children} is replaced line-aware: children take the indentation of the placeholder line plus one level
    out = childText.length ? out.replace(/^([ \t]*)\{children\}[ \t]*$/m, (m, pad) => reindent(childText.join(sep), rule.childrenStyle === 'imperative' ? pad : pad + ind)) : out.replace(/\n?^[ \t]*\{children\}[ \t]*$/m, '');
    out = out.replace(/\{children\}/g, childText.join(sep));
    out = out.replace(/\{text\}/g, escapeFor(spec, rule, n.text || n.attrs?.placeholder || '')).replace(/\{name\}/g, escapeFor(spec, rule, n.name || ''))
      .replace(/\{var\}/g, v).replace(/\{parent\}/g, parentVar || 'root').replace(/\{parentArg\}/g, parentVar || 'root')
      .replace(/\{src\}/g, escapeFor(spec, rule, n.attrs?.src || '')).replace(/\{placeholder\}/g, escapeFor(spec, rule, n.attrs?.placeholder || ''));
    return out.replace(/\n{3,}/g, '\n\n').replace(/\n+$/, '');
  };
  const roots = (doc.root?.children || []);
  let body;
  const imperative = spec.elements.some(e => e.childrenStyle === 'imperative' && e.type !== 'ignore');
  const appRoot = imperative ? spec.elements.filter(e => BOX.includes(e.type) && e.template && e.rootShare >= 0.5).sort((a, b) => b.rootShare - a.rootShare || b.count - a.count)[0] : null;
  if (appRoot) { const saved = rules.__root; rules.__root = appRoot; body = emit({ type: 'container', layout: { kind: '__root' }, children: roots, name: 'root', text: doc.metadata?.projectName || 'App' }, ''); rules.__root = saved; }
  else if (roots.length > 1 && spec.syntax === 'code' && rules.column) body = emit({ type: 'container', layout: { kind: 'column' }, children: roots, name: 'root' }, 'root');
  else body = roots.map(r => emit(r, 'root')).filter(Boolean).join('\n');
  const template = spec.fileTemplate || '{body}';
  const text = template.replace(/^([ \t]*)\{body\}[ \t]*$/m, (m, pad) => reindent(body, pad)).replace(/^([ \t]*)(.*?)\{body\}/m, (m, pad, before) => `${pad}${before}${body.split('\n').map((l, i) => (i && l ? pad + l : l)).join('\n')}`).replace(/\{title\}/g, escapeFor(spec, null, doc.metadata?.projectName || 'App'));
  const name = filename || `${String(doc.metadata?.projectName || 'ui').replace(/[^A-Za-z0-9_-]+/g, '_') || 'ui'}${spec.exportExtension}`;
  return { files: { [name]: text.endsWith('\n') ? text : `${text}\n` }, skipped: [...skipped.entries()].map(([kind, count]) => ({ kind, count })) };
}

/** Adapter descriptor for the round-trip SDK (import + generate). */
export function trainedAdapter(spec) {
  spec = validateTrainedPlugin(spec);
  return {
    id: spec.id, label: spec.label, family: spec.syntax === 'markup' ? 'markup' : 'code', extensions: spec.extensions, priority: 12,
    metadata: { learned: true, trained: true, syntax: spec.syntax },
    capabilities: { supported: ['Static widget tree and literal text from trained mappings', 'Code generation from templates'], partial: ['Layouts map to row/column/grid containers'], unsupported: ['Callbacks and runtime behaviour', 'Live preview', 'Reviewed source patches'] },
    detect: files => detectTrained(spec, files),
    importNeutral: ({ files, entryFile }) => importTrained(files, spec, entryFile),
    generate: ({ document }) => generateTrained(document, spec).files,
  };
}
