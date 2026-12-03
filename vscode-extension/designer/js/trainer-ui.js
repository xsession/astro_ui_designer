// "Train a Framework" workbench: examples → map widgets → test & share.
import { learnFromExamples, validateTrainedPlugin, importTrained, generateTrained, defaultTemplate, TRAINED_TYPES } from './framework-trainer.js';
import { readLearnedPlugins, saveLearnedPlugin, removeLearnedPlugin, validateLearnedPlugin } from './framework-learning.js';
import { designerProjectToNeutral } from './roundtrip-conversion.js';

const e = v => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const TYPE_LABELS = { container: 'Container', row: 'Row (horizontal)', column: 'Column (vertical)', grid: 'Grid', stack: 'Stack (layered)', text: 'Text', heading: 'Heading', button: 'Button', link: 'Link', input: 'Input', checkbox: 'Checkbox / switch', radio: 'Radio', image: 'Image', select: 'Select / dropdown', divider: 'Divider', ignore: 'Ignore (keep children)' };
const MAX_FILE = 2_000_000, MAX_TOTAL = 8_000_000;

/**
 * ctx: { project(), notify(kind,msg), download(name,text,mime), workspaceFiles() → Promise<[{filename,content}]>,
 *        bundleIntoProject(spec), removeFromProject(id), bundled() → specs }
 */
export function openFrameworkTrainer(ctx, { editId = '', step = '', files = [], label = '' } = {}) {
  const layer = document.getElementById('modal-layer');
  const st = { step: step || 'examples', files: (files || []).map(f => ({ filename: String(f.filename), content: String(f.content ?? f.source ?? '') })), label: String(label || ''), syntax: '', draft: null, report: null, filter: '', hideIgnored: false, testFile: '', output: null, preview: null };
  if (editId) {
    const spec = [...readLearnedPlugins(), ...(ctx.bundled?.() || [])].find(p => p.id === editId && p.version === 2);
    if (spec) { st.draft = JSON.parse(JSON.stringify(spec)); st.label = spec.label; st.step = step || 'map'; }
  }
  layer.innerHTML = `<div class="modal-backdrop"><div class="modal trainer-modal" role="dialog" aria-label="Train a framework"><div class="modal-head"><span>Train a Framework</span><button type="button" data-tr-close aria-label="Close">×</button></div><nav class="trainer-steps" role="tablist"></nav><div class="modal-body trainer-body"></div><div class="modal-actions trainer-actions"></div></div></div>`;
  const modal = layer.querySelector('.trainer-modal'), body = modal.querySelector('.trainer-body'), steps = modal.querySelector('.trainer-steps'), actions = modal.querySelector('.trainer-actions');
  const close = () => { layer.innerHTML = ''; };
  modal.querySelector('[data-tr-close]').onclick = close;
  modal.onkeydown = ev => { if (ev.key === 'Escape' && !ev.target.closest('textarea')) close(); };

  const STEPS = [['examples', '1 · Examples'], ['map', '2 · Map widgets'], ['test', '3 · Test & share'], ['installed', 'Installed plugins']];
  function go(step) { st.step = step; render(); }
  function render() {
    steps.innerHTML = STEPS.map(([k, l]) => `<button type="button" role="tab" aria-selected="${st.step === k}" data-tr-step="${k}" ${(k === 'map' || k === 'test') && !st.draft ? 'disabled title="Analyze examples first"' : ''}>${l}</button>`).join('');
    steps.querySelectorAll('[data-tr-step]').forEach(b => b.onclick = () => go(b.dataset.trStep));
    ({ examples: renderExamples, map: renderMap, test: renderTest, installed: renderInstalled })[st.step]();
  }

  // ---------------------------------------------------------- 1 · Examples
  function renderExamples() {
    const total = st.files.reduce((n, f) => n + f.content.length, 0);
    body.innerHTML = `<p class="trainer-lead">Teach the designer a UI framework it does not support yet. Add a few example screens written in that framework. The more widgets the examples use, the better the mapping.</p>
      <div class="modal-grid"><label for="tr-label">Framework name</label><input id="tr-label" data-tr-label placeholder="e.g. Flutter, Jetpack Compose, Avalonia, GTK" value="${e(st.label)}">
      <label for="tr-syntax">Syntax</label><select id="tr-syntax" data-tr-syntax><option value="">Detect automatically</option><option value="markup" ${st.syntax === 'markup' ? 'selected' : ''}>Markup: tags such as &lt;Button Text="…"/&gt; (XAML, Android XML, GTK/Qt .ui)</option><option value="code" ${st.syntax === 'code' ? 'selected' : ''}>Code: calls such as Button("…") or Column { … } (Flutter, Compose, SwiftUI, Swing, Tkinter)</option></select></div>
      <div class="trainer-sources"><label class="trainer-drop"><input type="file" multiple data-tr-files hidden><strong>Add example files…</strong><small>Any text source files, up to 2 MB each</small></label><button type="button" data-tr-workspace>Use files from the open workspace</button><button type="button" data-tr-paste-toggle>Paste code</button></div>
      <div class="trainer-paste" data-tr-paste hidden><input data-tr-paste-name placeholder="File name with extension, e.g. main.dart"><textarea data-tr-paste-code rows="8" placeholder="Paste an example screen here"></textarea><button type="button" data-tr-paste-add>Add example</button></div>
      <div class="trainer-files">${st.files.length ? st.files.map((f, i) => `<div class="trainer-file"><span>${e(f.filename)}</span><small>${Math.max(1, Math.round(f.content.length / 1024))} KB</small><button type="button" data-tr-remove="${i}" aria-label="Remove ${e(f.filename)}">×</button></div>`).join('') : '<p class="hint">No examples yet.</p>'}</div>
      <p class="hint" data-tr-status>${st.files.length ? `${st.files.length} file${st.files.length === 1 ? '' : 's'}, ${Math.round(total / 1024)} KB.` : ''} Examples are only read, never run. The plugin stores widget names and code templates: no executable code.</p>`;
    actions.innerHTML = `<button type="button" data-tr-installed-link>Installed plugins…</button><span class="spacer"></span><button type="button" class="primary" data-tr-analyze ${st.files.length ? '' : 'disabled'}>Analyze examples →</button>`;
    const status = body.querySelector('[data-tr-status]');
    body.querySelector('[data-tr-label]').oninput = ev => { st.label = ev.target.value; };
    body.querySelector('[data-tr-syntax]').onchange = ev => { st.syntax = ev.target.value; };
    body.querySelector('[data-tr-files]').onchange = async ev => {
      for (const file of ev.target.files || []) {
        if (file.size > MAX_FILE) { ctx.notify('warn', `${file.name} is larger than 2 MB and was skipped.`); continue; }
        const content = await file.text();
        if (st.files.reduce((n, f) => n + f.content.length, 0) + content.length > MAX_TOTAL) { ctx.notify('warn', 'Example limit reached (8 MB).'); break; }
        st.files = st.files.filter(f => f.filename !== file.name).concat({ filename: file.name, content });
      }
      render();
    };
    body.querySelector('[data-tr-workspace]').onclick = async () => {
      status.textContent = 'Reading workspace files…';
      try { const rows = await ctx.workspaceFiles(); if (!rows.length) throw new Error('Open a project folder first (Sync → Open Workspace).'); for (const r of rows) st.files = st.files.filter(f => f.filename !== r.filename).concat(r); render(); }
      catch (error) { status.textContent = error.message; }
    };
    body.querySelector('[data-tr-paste-toggle]').onclick = () => { const p = body.querySelector('[data-tr-paste]'); p.hidden = !p.hidden; if (!p.hidden) p.querySelector('input').focus(); };
    body.querySelector('[data-tr-paste-add]').onclick = () => {
      const name = body.querySelector('[data-tr-paste-name]').value.trim() || `example-${st.files.length + 1}.txt`, code = body.querySelector('[data-tr-paste-code]').value;
      if (!code.trim()) return ctx.notify('info', 'Paste some code first.');
      st.files = st.files.filter(f => f.filename !== name).concat({ filename: name, content: code }); render();
    };
    body.querySelectorAll('[data-tr-remove]').forEach(b => b.onclick = () => { st.files.splice(Number(b.dataset.trRemove), 1); render(); });
    actions.querySelector('[data-tr-installed-link]').onclick = () => go('installed');
    actions.querySelector('[data-tr-analyze]').onclick = () => {
      try {
        const { draft, report } = learnFromExamples(st.files, { label: st.label, syntax: st.syntax });
        st.draft = draft; st.report = report; st.label = draft.label; st.testFile = st.files[0]?.filename || '';
        ctx.notify('success', `Found ${report.elements} widget types; ${report.mapped} mapped automatically. Check the mapping.`);
        go('map');
      } catch (error) { status.textContent = error.message; status.classList.add('is-error'); }
    };
  }

  // ---------------------------------------------------------- 2 · Map
  function textChoices(rule) {
    const out = [['', 'No text']];
    if (st.draft.syntax === 'code') out.push(['arg', 'First string argument'], ['child', 'Text of a child widget']);
    else out.push(['content', 'Element content']);
    const attrs = new Set(['text', 'Text', 'label', 'Label', 'title', 'Title', 'Content', 'content', 'android:text', 'value', 'placeholder', 'Watermark', 'Header']);
    if (rule.textAttr) attrs.add(rule.textAttr);
    for (const a of attrs) out.push([`attr:${a}`, `${st.draft.syntax === 'code' ? 'Named argument' : 'Attribute'} ${a}`]);
    return out;
  }
  function renderMap() {
    const d = st.draft, q = st.filter.toLowerCase();
    const rows = d.elements.map((r, i) => ({ r, i })).filter(({ r }) => (!q || r.name.toLowerCase().includes(q) || r.type.includes(q)) && !(st.hideIgnored && r.type === 'ignore'));
    const isBox = r => ['container', 'row', 'column', 'grid', 'stack'].includes(r.type);
    body.innerHTML = `<div class="trainer-maphead"><div class="modal-grid"><label for="tr-name">Framework name</label><input id="tr-name" data-tr-name value="${e(d.label)}"><label for="tr-ext">File extensions</label><input id="tr-ext" data-tr-ext value="${e(d.extensions.join(' '))}" placeholder=".dart"><label for="tr-markers">Detect files containing</label><input id="tr-markers" data-tr-markers value="${e(d.markers.join(' | '))}" placeholder="package:flutter/material.dart"></div>
      <p class="hint">Choose what each widget is in the designer. <strong>Template</strong> is the code written on export: <code>{text}</code> is the widget's text, <code>{children}</code> its children${d.elements.some(x => x.childrenStyle === 'imperative') ? ', <code>{var}</code> its variable and <code>{parent}</code> the parent variable' : ''}. Templates start from your own examples.</p>
      <div class="trainer-mapbar"><input type="search" data-tr-filter placeholder="Filter widgets" value="${e(st.filter)}"><label><input type="checkbox" data-tr-hide ${st.hideIgnored ? 'checked' : ''}> Hide ignored</label><span>${d.elements.filter(x => x.type !== 'ignore').length} of ${d.elements.length} mapped</span></div></div>
      <table class="data-table trainer-table"><thead><tr><th>Widget</th><th>Seen</th><th>Maps to</th><th>Text from</th><th>Export template</th></tr></thead><tbody>
      ${rows.map(({ r, i }) => `<tr class="${r.type === 'ignore' ? 'is-ignored' : ''}"><td><strong>${e(r.name)}</strong>${r.sample ? `<small>“${e(r.sample)}”</small>` : ''}</td><td>${r.count}</td>
        <td><select data-tr-type="${i}" aria-label="Designer type for ${e(r.name)}">${TRAINED_TYPES.map(t => `<option value="${t}" ${t === r.type ? 'selected' : ''}>${TYPE_LABELS[t]}</option>`).join('')}</select>${r.type !== 'ignore' ? `<label class="trainer-pref" title="Use this widget when exporting ${e(r.type)} elements"><input type="checkbox" data-tr-pref="${i}" ${r.exportFor ? 'checked' : ''}> Prefer on export</label>` : ''}</td>
        <td>${r.type === 'ignore' || isBox(r) ? '<span class="muted">—</span>' : `<select data-tr-text="${i}" aria-label="Text source for ${e(r.name)}">${textChoices(r).map(([v, l]) => { const cur = r.textFrom === 'attr' ? `attr:${r.textAttr}` : r.textFrom; return `<option value="${e(v)}" ${v === cur ? 'selected' : ''}>${e(l)}</option>`; }).join('')}</select>`}</td>
        <td>${r.type === 'ignore' ? '<span class="muted">not exported</span>' : `<textarea data-tr-tpl="${i}" rows="${Math.min(6, Math.max(1, r.template.split('\n').length))}" spellcheck="false" aria-label="Export template for ${e(r.name)}">${e(r.template)}</textarea>${isBox(r) && (r.rowTemplate || r.type === 'container') ? `<details${r.rowTemplate ? ' open' : ''}><summary>Horizontal variant</summary><textarea data-tr-rowtpl="${i}" rows="3" spellcheck="false" placeholder="Template used for rows (optional)">${e(r.rowTemplate || '')}</textarea></details>` : ''}<button type="button" class="trainer-reset" data-tr-reset="${i}" title="Rebuild a simple template from the mapping">Reset</button>`}</td></tr>`).join('')}
      </tbody></table>
      <details class="trainer-filetpl" ${d.fileTemplate !== '{body}' ? '' : 'open'}><summary>File template (wraps the exported UI; <code>{body}</code> marks where it goes)</summary><textarea data-tr-filetpl rows="8" spellcheck="false">${e(d.fileTemplate)}</textarea><div class="modal-grid"><label for="tr-out">Export file extension</label><input id="tr-out" data-tr-outext value="${e(d.exportExtension)}"><label for="tr-indent">Indent</label><select id="tr-indent" data-tr-indent>${[['  ', '2 spaces'], ['    ', '4 spaces'], ['\t', 'Tab']].map(([v, l]) => `<option value="${e(v)}" ${d.indent === v ? 'selected' : ''}>${l}</option>`).join('')}</select></div></details>`;
    actions.innerHTML = `<button type="button" data-tr-back>← Examples</button><span class="spacer"></span><button type="button" class="primary" data-tr-next>Test & share →</button>`;
    body.querySelector('[data-tr-name]').oninput = ev => { d.label = ev.target.value; };
    body.querySelector('[data-tr-ext]').onchange = ev => { d.extensions = ev.target.value.split(/[\s,]+/).filter(Boolean).map(x => (x.startsWith('.') ? x : `.${x}`).toLowerCase()); };
    body.querySelector('[data-tr-markers]').onchange = ev => { d.markers = ev.target.value.split('|').map(x => x.trim()).filter(Boolean); };
    body.querySelector('[data-tr-filter]').oninput = ev => { st.filter = ev.target.value; const pos = ev.target.selectionStart; renderMap(); const f = body.querySelector('[data-tr-filter]'); f.focus(); f.setSelectionRange(pos, pos); };
    body.querySelector('[data-tr-hide]').onchange = ev => { st.hideIgnored = ev.target.checked; renderMap(); };
    body.querySelectorAll('[data-tr-type]').forEach(sel => sel.onchange = () => { const r = d.elements[Number(sel.dataset.trType)]; const wasDefault = !r.template || r.template === defaultTemplate(r, d.syntax); r.type = sel.value; if (['container', 'row', 'column', 'grid', 'stack'].includes(r.type) && r.childrenStyle === 'none') r.childrenStyle = d.syntax === 'markup' ? 'nested' : 'block'; if (wasDefault) r.template = defaultTemplate(r, d.syntax); renderMap(); });
    body.querySelectorAll('[data-tr-pref]').forEach(c => c.onchange = () => { const r = d.elements[Number(c.dataset.trPref)]; for (const x of d.elements) if (x.type === r.type) x.exportFor = false; r.exportFor = c.checked; renderMap(); });
    body.querySelectorAll('[data-tr-text]').forEach(sel => sel.onchange = () => { const r = d.elements[Number(sel.dataset.trText)], [from, attr = ''] = sel.value.split(/:(.*)/); r.textFrom = from; r.textAttr = from === 'attr' ? attr : ''; if (from === 'child' && !r.childText) r.childText = { param: 'child', name: 'Text' }; });
    body.querySelectorAll('[data-tr-tpl]').forEach(t => t.oninput = () => { d.elements[Number(t.dataset.trTpl)].template = t.value; });
    body.querySelectorAll('[data-tr-rowtpl]').forEach(t => t.oninput = () => { d.elements[Number(t.dataset.trRowtpl)].rowTemplate = t.value; });
    body.querySelectorAll('[data-tr-reset]').forEach(b => b.onclick = () => { const r = d.elements[Number(b.dataset.trReset)]; r.template = defaultTemplate(r, d.syntax); renderMap(); });
    body.querySelector('[data-tr-filetpl]').oninput = ev => { d.fileTemplate = ev.target.value; };
    body.querySelector('[data-tr-outext]').onchange = ev => { d.exportExtension = ev.target.value.trim(); };
    body.querySelector('[data-tr-indent]').onchange = ev => { d.indent = ev.target.value; };
    actions.querySelector('[data-tr-back]').onclick = () => go('examples');
    actions.querySelector('[data-tr-next]').onclick = () => go('test');
  }

  // ---------------------------------------------------------- 3 · Test & share
  function checked() { try { return { spec: validateTrainedPlugin(st.draft), error: '' }; } catch (error) { return { spec: null, error: error.message }; } }
  function tree(n, depth = 0) { return (n.children || []).map(c => `<div class="trainer-node" style="--d:${depth}"><span class="trainer-kind">${e(c.layout?.kind || c.type)}</span> ${e(c.tag)}${c.text ? ` <em>“${e(c.text)}”</em>` : ''}</div>${tree(c, depth + 1)}`).join(''); }
  function renderTest() {
    const { spec, error } = checked();
    if (spec && !st.preview && st.files.length) runPreview(spec);
    if (spec && !st.output) runExport(spec);
    body.innerHTML = `${error ? `<p class="trainer-error">${e(error)}</p>` : ''}<div class="trainer-test">
      <section><h4>Import an example</h4>${st.files.length ? `<select data-tr-testfile aria-label="Example file">${st.files.map(f => `<option ${f.filename === st.testFile ? 'selected' : ''}>${e(f.filename)}</option>`).join('')}</select>` : '<p class="hint">Add examples in step 1 to test importing.</p>'}
        <div class="trainer-tree">${st.preview?.error ? `<p class="trainer-error">${e(st.preview.error)}</p>` : st.preview ? tree(st.preview.doc.root) || '<p class="hint">Nothing was imported.</p>' : ''}</div>${st.preview?.doc?.diagnostics?.length ? `<p class="hint">${st.preview.doc.diagnostics.map(e).join('<br>')}</p>` : ''}</section>
      <section><h4>Export the current design</h4><p class="hint">Page “${e(ctx.project().pages?.[0]?.name || '')}” written with this plugin's templates.</p><pre class="trainer-code">${st.output?.error ? e(st.output.error) : e(Object.values(st.output?.files || {})[0] || '')}</pre>${st.output?.skipped?.length ? `<p class="hint">Not exported (no template): ${st.output.skipped.map(s => `${e(s.kind)} ×${s.count}`).join(', ')}. Map a widget to that type in step 2.</p>` : ''}</section></div>
      <section class="trainer-share"><h4>Save and share</h4><p class="hint"><strong>Save & install</strong> keeps the plugin on this computer: <em>Import Existing Project</em> then recognises ${e(spec?.extensions.join(', ') || 'these')} files, and the Export menu can write them. <strong>Download</strong> gives you a <code>.uiplugin.json</code> file for colleagues (they use <em>Install from file</em>). <strong>Add to project</strong> stores it in the project file, so anyone who opens the project gets it.</p></section>`;
    actions.innerHTML = `<button type="button" data-tr-back>← Map widgets</button><span class="spacer"></span><button type="button" data-tr-download ${spec ? '' : 'disabled'}>Download plugin</button><button type="button" data-tr-bundle ${spec ? '' : 'disabled'}>Add to project</button><button type="button" data-tr-dl-code ${spec && st.output?.files ? '' : 'disabled'}>Download export</button><button type="button" class="primary" data-tr-save ${spec ? '' : 'disabled'}>Save & install</button>`;
    body.querySelector('[data-tr-testfile]')?.addEventListener('change', ev => { st.testFile = ev.target.value; st.preview = null; renderTest(); });
    actions.querySelector('[data-tr-back]').onclick = () => { st.preview = null; st.output = null; go('map'); };
    if (!spec) return;
    actions.querySelector('[data-tr-save]').onclick = () => { try { saveLearnedPlugin(spec); ctx.notify('success', `${spec.label} plugin installed. Import a ${spec.extensions[0]} project to use it.`); go('installed'); } catch (err) { ctx.notify('error', err.message); } };
    actions.querySelector('[data-tr-download]').onclick = () => ctx.download(`${spec.id.replace(/^learned\./, '')}.uiplugin.json`, JSON.stringify(spec, null, 2), 'application/json');
    actions.querySelector('[data-tr-bundle]').onclick = () => { ctx.bundleIntoProject(spec); ctx.notify('success', `${spec.label} plugin stored in the project. Save the project to share it.`); };
    actions.querySelector('[data-tr-dl-code]').onclick = () => { const [name, text] = Object.entries(st.output.files)[0]; ctx.download(name, text, 'text/plain'); };
  }
  function runPreview(spec) { const file = st.files.find(f => f.filename === st.testFile) || st.files[0]; try { st.preview = { doc: importTrained([file], spec, file.filename) }; } catch (error) { st.preview = { error: error.message }; } }
  function runExport(spec) { try { st.output = generateTrained(designerProjectToNeutral(ctx.project()), spec); } catch (error) { st.output = { error: error.message, files: null }; } }

  // ---------------------------------------------------------- Installed
  function renderInstalled() {
    const installed = readLearnedPlugins(), bundled = ctx.bundled?.() || [];
    const row = (p, where) => `<div class="trainer-plugin"><div><strong>${e(p.label)}</strong><small>${p.version === 2 ? `${p.syntax === 'markup' ? 'Markup' : 'Code'} · ${e(p.extensions.join(' '))} · ${p.elements.filter(x => x.type !== 'ignore').length} widgets · import + export` : `Python · ${e(p.module)} · import only`}${where === 'project' ? ' · stored in this project' : ''}</small></div><div class="row-actions">${p.version === 2 ? `<button type="button" data-tr-edit="${e(p.id)}">Edit</button><button type="button" data-tr-export="${e(p.id)}">Export design</button>` : ''}<button type="button" data-tr-dl="${e(p.id)}" data-where="${where}">Download</button>${where === 'project' ? `<button type="button" data-tr-install="${e(p.id)}">Install</button><button type="button" data-tr-unbundle="${e(p.id)}">Remove from project</button>` : `<button type="button" data-tr-uninstall="${e(p.id)}">Remove</button>`}</div></div>`;
    body.innerHTML = `<section><h4>Installed on this computer</h4>${installed.map(p => row(p, 'local')).join('') || '<p class="hint">No trained plugins installed yet.</p>'}</section>
      ${bundled.length ? `<section><h4>Stored in this project</h4>${bundled.map(p => row(p, 'project')).join('')}</section>` : ''}
      <section><h4>From a colleague</h4><label class="trainer-drop"><input type="file" accept=".json,.uiplugin.json,application/json" data-tr-installfile hidden><strong>Install from file…</strong><small>A .uiplugin.json file made with Train a Framework (data only, never runs code)</small></label></section>`;
    actions.innerHTML = `<button type="button" data-tr-new>Train a new framework</button><span class="spacer"></span><button type="button" data-tr-done>Close</button>`;
    const find = id => [...installed, ...bundled].find(p => p.id === id);
    body.querySelectorAll('[data-tr-edit]').forEach(b => b.onclick = () => { st.draft = JSON.parse(JSON.stringify(find(b.dataset.trEdit))); st.label = st.draft.label; st.preview = null; st.output = null; go('map'); });
    body.querySelectorAll('[data-tr-export]').forEach(b => b.onclick = () => { st.draft = JSON.parse(JSON.stringify(find(b.dataset.trExport))); st.preview = null; st.output = null; go('test'); });
    body.querySelectorAll('[data-tr-dl]').forEach(b => b.onclick = () => { const p = find(b.dataset.trDl); ctx.download(`${p.id.replace(/^learned\./, '')}.uiplugin.json`, JSON.stringify(p, null, 2), 'application/json'); });
    body.querySelectorAll('[data-tr-uninstall]').forEach(b => b.onclick = () => { removeLearnedPlugin(b.dataset.trUninstall); ctx.notify('info', 'Plugin removed from this computer.'); renderInstalled(); });
    body.querySelectorAll('[data-tr-install]').forEach(b => b.onclick = () => { try { saveLearnedPlugin(find(b.dataset.trInstall)); ctx.notify('success', 'Installed on this computer.'); renderInstalled(); } catch (err) { ctx.notify('error', err.message); } });
    body.querySelectorAll('[data-tr-unbundle]').forEach(b => b.onclick = () => { ctx.removeFromProject(b.dataset.trUnbundle); renderInstalled(); });
    body.querySelector('[data-tr-installfile]').onchange = async ev => {
      const file = ev.target.files?.[0]; ev.target.value = '';
      if (!file) return;
      try { if (file.size > 500_000) throw new Error('Plugin file is too large.'); const spec = validateLearnedPlugin(JSON.parse(await file.text())); saveLearnedPlugin(spec); ctx.notify('success', `Installed ${spec.label}.`); renderInstalled(); }
      catch (err) { ctx.notify('error', `Could not install the plugin: ${err.message}`); }
    };
    actions.querySelector('[data-tr-new]').onclick = () => { Object.assign(st, { files: [], label: '', syntax: '', draft: null, report: null, preview: null, output: null }); go('examples'); };
    actions.querySelector('[data-tr-done]').onclick = close;
  }
  render();
  return { close, state: st };
}
