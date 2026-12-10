/* Universal UI Designer — in-page end-to-end scenarios.
 * Plain script (no imports): defines window.__AUD_E2E. It is evaluated inside
 * the running designer page by tests/browser-e2e.test.mjs (headless Chrome via
 * CDP) and can also be run by hand from the browser console:
 *   await window.__AUD_E2E.run()            // all scenarios
 *   await window.__AUD_E2E.run(['layers'])  // a subset
 * Every scenario starts from a fresh sample project. */
(() => {
  const api = () => window.AstroUIDesigner;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const tick = (ms = 60) => new Promise(r => setTimeout(r, ms));
  // rAF never fires in hidden pages; fall back to a short timeout.
  const frame = () => new Promise(r => { let done = false; const finish = () => { if (!done) { done = true; r(); } }; requestAnimationFrame(finish); setTimeout(finish, 50); });
  class AssertionError extends Error {}
  const assert = (cond, msg) => { if (!cond) throw new AssertionError(msg); };
  const eq = (a, b, msg) => assert(Object.is(a, b) || JSON.stringify(a) === JSON.stringify(b), `${msg}: expected ${JSON.stringify(b)}, got ${JSON.stringify(a)}`);
  const allNodes = (n, out = []) => { out.push(n); (n.children || []).forEach(c => allNodes(c, out)); return out; };
  const page = () => api().getProject().pages[0];
  const nodes = () => allNodes(page().root);
  const byId = id => nodes().find(n => n.id === id);
  const errors = [];
  addEventListener('error', e => errors.push(e.message || String(e.error)));
  addEventListener('unhandledrejection', e => errors.push(`rejection: ${e.reason?.message || e.reason}`));

  async function closeOverlays() {
    for (const b of $$('.ui-dialog [data-dialog-cancel]')) b.click();
    for (const b of $$('.ui-dialog [data-dialog-confirm]')) if (!b.closest('.ui-dialog').querySelector('[data-dialog-cancel]')) b.click(); // information dialogs have one button
    $('#modal-layer') && ($('#modal-layer').innerHTML = '');
    $('#popover-layer') && ($('#popover-layer').innerHTML = '');
    $$('.start-backdrop').forEach(x => x.remove());
    $$('.toolbar-menu[open]').forEach(x => x.removeAttribute('open'));
    $('.agent-visual-dialog[open] [data-agent-visual-close]')?.click();
    $('#agent-panel:not([hidden]) [data-agent-close]')?.click();
    await tick(20);
  }
  async function confirmDialog() { const b = $('.ui-dialog [data-dialog-confirm]'); if (b) { b.click(); await tick(120); } }
  async function freshSample() {
    await closeOverlays();
    api().executeCommand('project.new');
    await tick(80); await confirmDialog(); await tick(80);
    api().setMode('design');
    api().activateDockPanel('bottom:problems');
    $('#toast-layer')?.replaceChildren();
  }
  const lastToast = () => $$('#toast-layer .toast-message').pop()?.textContent || '';
  async function until(check, description) {
    const end = performance.now() + 5000;
    while (performance.now() < end) {
      if (check()) return;
      await tick(50);
    }
    throw new AssertionError(`Timed out waiting for ${description}`);
  }

  const scenarios = {
    async importedWebStructure() {
      await freshSample();
      const {parseMarkupNeutral}=await import('/js/roundtrip-neutral-ir.js');
      const {neutralToDesignerProject}=await import('/js/roundtrip-conversion.js');
      const {unwrapNeutralWebDocument}=await import('/js/roundtrip-app-bridge.js');
      const markup='<main><label id="field">Name <input id="check" type="checkbox" checked></label><select id="choice" value="one"><optgroup label="Group"><option value="one">One &amp; only</option></optgroup></select><textarea id="draft">Draft text</textarea><button id="action" disabled><span>Open</span></button><br><script>window.notOnCanvas = "script sentinel"</script></main>';
      for(const backend of ['astro','vue','svelte','vanilla-js','vanilla-ts']){
        const source=backend==='vue'?`<template>${markup}</template>`:`<html><head><title>Hidden title</title></head><body>${markup}</body></html>`;
        const doc=parseMarkupNeutral(source,{backend,filename:'index.html'});
        doc.root=unwrapNeutralWebDocument(doc.root,backend);
        api().loadProjectObject(neutralToDesignerProject(doc,{name:backend,sourceFiles:[{filename:'index.html',content:'<style>body { background: rgb(12, 34, 56); }</style>'}]}));await tick(60);
        const byName=name=>{const node=nodes().find(n=>n.name===name);assert(node,`${backend}: ${name} in project`);return $(`[data-node-id="${CSS.escape(node.id)}"]`,$('#artboard'))};
        const label=byName('field'),check=byName('check'),choice=byName('choice'),draft=byName('draft'),action=byName('action');
        assert(label?.tagName==='LABEL'&&label.contains(check),`${backend}: label and nested input retained`);
        assert(check.checked&&check.type==='checkbox',`${backend}: checkbox state retained`);
        eq(choice.value,'one',`${backend}: select value`);eq(choice.options[0]?.textContent,'One & only',`${backend}: decoded option label`);eq(choice.querySelector('optgroup')?.label,'Group',`${backend}: option group retained`);
        eq(draft.value,'Draft text',`${backend}: textarea value`);assert(action.disabled&&action.querySelector('span')?.innerText==='Open',`${backend}: disabled button and nested text`);
        if(backend!=='vue')eq(getComputedStyle($('#artboard > .designer-node')).backgroundColor,'rgb(12, 34, 56)',`${backend}: body styles reach the canvas`);
        assert(!$('#artboard').textContent.includes('script sentinel')&&!$('#artboard').textContent.includes('Hidden title'),`${backend}: document shell and scripts are not rendered`);
      }
    },

    async importedReactStructure() {
      await freshSample();
      const { createNeutralNode, createNeutralDocument } = await import('/js/roundtrip-neutral-ir.js');
      const { neutralToDesignerProject } = await import('/js/roundtrip-conversion.js');
      const source = symbolPath => ({ backend: 'react', filename: 'App.tsx', symbolPath });
      const root = createNeutralNode({ type: 'root', children: [
        { type: 'element', tag: 'div', name: 'Imported container', source: source('jsx@0'), children: [{type:'text',tag:'span',text:'Child',source:source('jsx@0.1')}] },
        { type: 'label', tag: 'label', name: 'Imported label', text: 'Name', source: source('jsx@1'), children: [
          { type: 'input', tag: 'input', name: 'Imported input', attrs: { value: { expression: 'name' } }, source: source('jsx@2') },
        ] },
        { type: 'select', tag: 'select', name: 'Imported select', attrs:{value:'first-value'}, source: source('jsx@3'), children: [
          { type: 'text', tag: 'option', name: 'Imported option', text: 'First', attrs:{value:'first-value'}, source: source('jsx@4') },
        ] },
      ] });
      const doc = createNeutralDocument({ backend: 'react', filename: 'App.tsx', root });
      api().loadProjectObject(neutralToDesignerProject(doc, { sourceFiles: [{ filename: 'theme.css', source: '[hidden] { display: none; }' }] }));
      await tick(100);
      const element = name => {
        const node = nodes().find(n => n.name === name);
        assert(node, `${name} exists in imported project`);
        return $(`[data-node-id="${CSS.escape(node.id)}"]`, $('#artboard'));
      };
      const label = element('Imported label'), input = element('Imported input'), option = element('Imported option');
      assert(label && input && option, 'imported elements appear on the canvas');
      eq(label.tagName, 'LABEL', 'original React tag is retained');
      assert(label.contains(input) && input.tagName === 'INPUT', 'nested native input is retained');
      eq(option.tagName, 'OPTION', 'option remains a native option');
      eq(option.textContent, 'First', 'editor decorations do not alter option text');
      eq(option.value, 'first-value', 'option retains its source value');
      eq(element('Imported select').value, 'first-value', 'select resolves the source option value');
      assert(input.value !== '[object Object]', 'dynamic values are not stringified');
      assert(getComputedStyle(label).display !== 'none', 'false hidden attribute does not hide imported elements');
      assert(!element('Imported container').style.minHeight, 'designer container defaults do not distort imported React layout');
      const art=$('#artboard').getBoundingClientRect(),vertical=$('.canvas-ruler.vertical')?.getBoundingClientRect(),horizontal=$('.canvas-ruler.horizontal')?.getBoundingClientRect();
      if(vertical&&horizontal){assert(vertical.right<=art.left+1,'vertical ruler does not cover imported content');assert(horizontal.bottom<=art.top+1,'horizontal ruler does not cover imported content')}
    },

    async boot() {
      assert(api(), 'public API exists');
      assert(/^\d+\.\d+\.\d+/.test(api().version), 'version string');
      assert(document.title.endsWith('Universal UI Designer'), `document title: ${document.title}`);
      assert(!$('.panel-error'), 'no panel error on boot');
      assert($('meta[name="aud-api-token"]')?.content, 'API token injected by the server');
    },

    async security() {
      const noToken = await fetch('/api/workspace/info');
      eq(noToken.status, 403, 'API call without token is rejected');
      const textPlain = await fetch('/api/workspace/open', { method: 'POST', headers: { 'Content-Type': 'text/plain', 'X-AUD-Token': $('meta[name="aud-api-token"]').content }, body: '{"rootPath":"/"}' });
      eq(textPlain.status, 403, 'non-JSON POST is rejected');
    },

    async connectPreview() {
      await freshSample();
      api().executeCommand('workspace.connectPreview');
      await until(() => $('.ui-dialog input'), 'preview URL dialog');
      $('.ui-dialog input').value = location.origin + '/?nostart';
      $('.ui-dialog [data-dialog-confirm]').click();
      await until(() => $('#live-preview-frame').src.startsWith(location.origin), 'connected preview');
      assert($('#editor-stage').dataset.mode === 'live', 'the running preview occupies the canvas');
      const connected=$('#live-preview-frame').src;
      api().setMode('design');
      eq($('#live-preview-frame').src,connected,'switching to design preserves the running application');
      $('#live-mode-btn').click();await until(()=>$('#editor-stage').dataset.mode==='live','return to the running application');
      $('#live-disconnect-btn').click();await until(()=>$('#live-preview-frame').src==='about:blank','explicit disconnect');
      const response = await fetch('/', { cache: 'no-store' });
      assert(response.ok, 'disconnecting leaves the existing server running');
    },

    async menus() {
      const ids = api().commands().map(c => c.id).filter(id => !id.startsWith('panel.'));
      const seen = {};
      for (const b of $$('.menubar [data-menu]')) { b.click(); await tick(15); for (const x of $$('.menu-popover [data-menu-command]')) seen[x.dataset.menuCommand] = (seen[x.dataset.menuCommand] || 0) + 1; }
      await closeOverlays();
      eq(ids.filter(i => !seen[i]), [], 'every command is in a menu');
      eq(Object.entries(seen).filter(([, n]) => n > 1).map(([k]) => k), [], 'no command appears twice');
      $('.menubar [data-menu="file"]').click(); assert($('.app-menu [data-menu-command="workspace.importExisting"]'), 'import belongs in File'); await closeOverlays();
      $('.menubar [data-menu="check"]').click(); assert($('.app-menu [data-menu-command="panel.bottom.audit"]'), 'audit belongs in Check'); await closeOverlays();
      document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'F10', bubbles: true }));
      eq(document.activeElement?.dataset.menu, 'file', 'F10 focuses the menubar');
      document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
      await tick(30);
      assert(document.activeElement?.closest('.app-menu'), 'ArrowDown opens the menu and focuses an item');
      document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      await tick(20);
      assert(!$('.app-menu'), 'Escape closes the menu');
    },

    async panels() {
      await freshSample();
      const keys = $$('[data-dock-panel]').map(b => b.dataset.dockPanel);
      assert(keys.length >= 40, `dock panels registered (${keys.length})`);
      const leaf = nodes().find(n => n.type === 'heading').id;
      for (const sel of [page().root.id, leaf]) {
        api().selectNodes([sel]);
        for (const key of keys) {
          api().activateDockPanel(key); await tick(10);
          const zone = $(`[data-dock-panel="${key}"]`).closest('#left-tabs,#right-tabs,#bottom-tabs')?.id.replace('-tabs', '');
          const box = zone && $(`#${zone}-content`);
          assert(!box?.querySelector('.panel-error'), `${key} renders without error (${box?.querySelector('.panel-error p')?.textContent || ''})`);
        }
      }
      api().activateDockPanel('bottom:problems'); api().activateDockPanel('right:properties'); api().activateDockPanel('left:palette');
    },

    async commands() {
      await freshSample();
      const skip = /^(project\.(open|exportAstro|new)|workspace\.(importExisting|open|rescan|livePreview|liveLoop|roundtrip)|sync\.|view\.(focusMode|toggleTheme|themeSystem|themeContrast|density)|help\.(startScreen|documentation|tutorials|reportIssue))$/;
      const before = errors.length; const failed = [];
      for (const c of api().commands().filter(c => !c.id.startsWith('panel.') && !skip.test(c.id))) {
        api().selectNodes(nodes().filter(n => n.type === 'button' || n.type === 'link').slice(0, 2).map(n => n.id));
        try { api().executeCommand(c.id); } catch (e) { failed.push(`${c.id}: ${e.message}`); }
        await tick(30);
        if ($('#toast-layer .toast-error')) failed.push(`${c.id}: ${lastToast()}`);
        $('#toast-layer')?.replaceChildren();
        await closeOverlays();
        api().setMode('design');
      }
      eq(failed, [], 'commands run without errors');
      eq(errors.slice(before), [], 'no uncaught errors during the command sweep');
    },

    async groupFlow() {
      await freshSample();
      const col = nodes().find(n => n.type === 'column' && n.children.length >= 3);
      const ids = col.children.slice(0, 2).map(c => c.id), count = nodes().length;
      api().selectNodes(ids); api().executeCommand('selection.group'); await tick();
      eq(nodes().length, count + 1, 'grouping adds exactly one wrapper');
      const g = byId(col.id).children[0];
      eq(g.type, 'group', 'wrapper is a group'); eq(g.children.map(c => c.id), ids, 'children keep order');
      eq(g.style.base.position, 'relative', 'flow group is not absolutely positioned');
      api().executeCommand('edit.undo'); await tick();
      eq(nodes().length, count, 'undo restores the tree');
    },

    async alignFlow() {
      await freshSample();
      const row = nodes().find(n => n.type === 'row' && n.children.length === 2 && n.children[0].type === 'button');
      api().selectNodes(row.children.map(c => c.id));
      api().executeCommand('layout.alignVCenter'); await tick();
      eq(byId(row.id).children.map(c => c.style.base.alignSelf), ['center', 'center'], 'vertical align in a row sets align-self');
      assert(byId(row.id).children.every(c => c.style.base.left == null), 'no stale left/top written');
      api().executeCommand('layout.alignLeft'); await tick();
      assert(/Justify content/.test(lastToast()), 'horizontal align in a row explains the parent setting');
    },

    async layers() {
      await freshSample();
      api().activateDockPanel('bottom:objects'); await tick();
      const host = $('[data-dock-panel="bottom:objects"]').closest('#left-tabs,#right-tabs,#bottom-tabs').id.replace('-tabs', '-content');
      const box = $(`#${host}`);
      const heading = nodes().find(n => n.type === 'heading');
      const row = () => box.querySelector(`[data-layer="${heading.id}"]`);
      row().querySelector('[data-layer-hide]').click(); await tick();
      eq(byId(heading.id).meta.hidden, true, 'hide toggles meta.hidden');
      row().querySelector('.layer-name').dispatchEvent(new MouseEvent('dblclick', { bubbles: true })); await tick();
      const input = box.querySelector('.layer-rename'); input.value = 'E2E title';
      input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); await tick();
      eq(byId(heading.id).name, 'E2E title', 'inline rename');
      const f = box.querySelector('.layers-filter'); f.value = 'e2e'; f.dispatchEvent(new Event('input')); await tick();
      assert(box.querySelectorAll('.layer-row').length >= 2 && box.querySelectorAll('.layer-row').length < 10, 'filter keeps matches and ancestors only');
      f.value = ''; f.dispatchEvent(new Event('input')); await tick();
      const col = nodes().find(n => n.type === 'column' && n.children.length >= 3);
      const [a, , c] = col.children;
      const src = box.querySelector(`[data-layer="${a.id}"]`), dst = box.querySelector(`[data-layer="${c.id}"]`);
      const dt = new DataTransfer(); src.dispatchEvent(new DragEvent('dragstart', { bubbles: true, dataTransfer: dt }));
      const r = dst.getBoundingClientRect();
      dst.dispatchEvent(new DragEvent('dragover', { bubbles: true, cancelable: true, dataTransfer: dt, clientY: r.top + r.height * 0.9 }));
      dst.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: dt, clientY: r.top + r.height * 0.9 })); await tick();
      eq(byId(col.id).children.findIndex(x => x.id === a.id), 2, 'drag reorders after the target');
    },

    async history() {
      await freshSample();
      const node = nodes().find(n => n.type === 'heading');
      api().selectNodes([node.id]); api().activateDockPanel('right:layout'); await tick();
      const input = $$('#right-content .property-row').find(r => r.querySelector('label')?.textContent === 'width')?.querySelector('input');
      for (const v of ['10px', '20px', '30px']) { input.value = v; input.dispatchEvent(new Event('change', { bubbles: true })); await tick(20); }
      api().activateDockPanel('bottom:history'); await tick();
      const labels = $$('#bottom-content .history-row .history-label').map(x => x.textContent);
      assert(labels.some(l => /Layout width ×3/.test(l)), `rapid edits merge into one step (${labels.join(' | ')})`);
      api().executeCommand('edit.undo'); await tick();
      eq(byId(node.id).style.base?.width ?? byId(node.id).style[api().viewState().breakpoint]?.width, undefined, 'one undo reverts the whole burst');
      api().selectNodes([node.id]); api().executeCommand('edit.delete'); await tick();
      const undoBtn = $$('#toast-layer .toast-action').pop();
      assert(undoBtn?.textContent === 'Undo', 'delete offers an Undo toast');
      undoBtn.click(); await tick();
      assert(byId(node.id), 'Undo toast restores the node');
    },

    async dialogs() {
      await freshSample();
      const pages = api().getProject().pages.length;
      api().executeCommand('page.new'); await tick();
      const dlg = $('.ui-dialog');
      eq(dlg?.getAttribute('role'), 'dialog', 'page form is an accessible dialog'); eq(dlg?.getAttribute('aria-modal'), 'true', 'dialog is modal');
      eq(document.activeElement?.name, 'name', 'first field is focused');
      document.activeElement.value = 'E2E Page';
      dlg.querySelector('[name="route"]').value = '/e2e';
      dlg.querySelector('form').requestSubmit(); await tick(120);
      eq(api().getProject().pages.length, pages + 1, 'page created');
      assert(api().getProject().pages.some(p => p.route === '/e2e'), 'route saved');
    },

    async autoLayout() {
      await freshSample();
      const row = nodes().find(n => n.type === 'row' && n.children.length === 2 && n.children[1].type === 'card');
      api().selectNodes([row.id]); api().activateDockPanel('right:layout'); await tick();
      assert($('.auto-layout'), 'auto layout section shown for containers');
      $('[data-al-matrix="end|center"]').click(); await tick();
      const bp = api().viewState().breakpoint, st = () => ({ ...(byId(row.id).style.base || {}), ...(byId(row.id).style[bp] || {}) });
      eq([st().justifyContent, st().alignItems], ['flex-end', 'center'], 'matrix sets justify/align');
      $('[data-al="display"][data-al-value="grid"]').click(); await tick();
      $('[data-al-step="gridTemplateColumns"][data-al-delta="1"]').click(); await tick();
      eq(st().gridTemplateColumns, 'repeat(3, minmax(0, 1fr))', 'grid column stepper');
    },

    async fields() {
      await freshSample();
      const row = nodes().find(n => n.type === 'row' && n.children.length === 2 && n.children[1].type === 'card');
      api().selectNodes([row.id]); api().activateDockPanel('right:layout'); await tick();
      const gapRow = $$('#right-content .property-row').find(r => r.querySelector('label')?.textContent === 'gap');
      const input = gapRow.querySelector('input'), unit = gapRow.querySelector('.unit-select');
      assert(unit && input.getBoundingClientRect().width > 100, 'unit dropdown does not squeeze the value');
      input.value = '2'; unit.value = 'rem'; unit.dispatchEvent(new Event('change')); await tick();
      const bp = api().viewState().breakpoint;
      eq(byId(row.id).style[bp]?.gap, '2rem', 'unit change keeps the number');
      const g2 = $$('#right-content .property-row').find(r => r.querySelector('label')?.textContent === 'gap');
      g2.querySelector('.token-pick').click(); await tick();
      assert($('.token-popover'), 'token picker opens');
      await closeOverlays();
    },

    async palette() {
      await freshSample();
      api().executeCommand('view.commandPalette'); await tick();
      const input = $('[data-command-search]');
      input.value = 'tgl thm'; input.dispatchEvent(new Event('input')); await tick();
      eq($('.command-item strong')?.textContent, 'Toggle Dark / Light Theme', 'fuzzy command match');
      input.value = '/cont'; input.dispatchEvent(new Event('input')); await tick();
      eq($('.command-item strong')?.textContent, 'Contact', 'page prefix');
      input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); await tick(120);
      assert(/^(● )?Contact — /.test(document.title), `Enter opens the page (${document.title})`);
    },

    async startScreen() {
      await freshSample();
      api().executeCommand('help.startScreen'); await tick();
      assert($('.start-screen [data-start="blank"]'), 'start screen offers templates');
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); await tick();
      assert(!$('.start-screen'), 'Escape closes the start screen');
    },

    async responsive() {
      const bar = $('.toolbar');
      assert(bar.scrollWidth <= bar.clientWidth + 1, `toolbar fits at ${innerWidth}px (${bar.scrollWidth}/${bar.clientWidth})`);
      for (const zone of ['left', 'right', 'bottom']) {
        const strip = $(`#${zone}-tabs`), more = $(`#${zone}-tabs-more`);
        if (strip.scrollWidth > strip.clientWidth + 1) assert(more && !more.hidden, `${zone} dock offers its overflow list`);
      }
      const art = $('#artboard');
      eq(art.offsetWidth, api().viewState().breakpoint === 'base' ? 1280 : art.offsetWidth, 'artboard keeps the breakpoint width');
    },

    async pageEvents() {
      await freshSample();
      const p = api().getProject(), home = p.pages[0], contact = p.pages[1];
      const btn = allNodes(home.root).find(n => n.type === 'button');
      btn.actions = [
        { id: 'e2e-emit', event: 'click', type: 'emit', value: 'hello', payload: 'who=E2E', deliver: 'next' },
        { id: 'e2e-nav', event: 'click', type: 'navigate', target: contact.id, value: '?src=home' },
      ];
      contact.root.actions = [
        { id: 'e2e-enter', event: 'pageEnter', type: 'setState', value: 'entered={{query.src}}' },
        { id: 'e2e-hear', event: 'on:hello', type: 'setState', value: 'greeted={{event.who}}' },
      ];
      api().loadProjectObject(p); await tick(80);
      api().startSimulation({ pageId: home.id }); await tick(80);
      api().simulationEvent(btn.id, 'click'); await tick(80);
      const sim = api().simulationState();
      eq(sim.pageId, contact.id, 'simulation navigates to the target page');
      eq(sim.state.entered, 'home', 'pageEnter sees the query string');
      eq(sim.state.greeted, 'E2E', 'event emitted on Home is delivered on Contact with its payload');
      api().setMode('design');
      api().activateDockPanel('bottom:events'); await tick();
      assert($('#bottom-content .event-name')?.textContent.includes('hello'), 'Events panel lists the event');
      const runtime = api().exportAstro()['src/scripts/ui-runtime.ts'];
      assert(/aud:pending-events/.test(runtime) && /pageEnter/.test(runtime), 'export carries the same event runtime');
    },

    async canvasTools() {
      await freshSample();
      const heading = nodes().find(n => n.type === 'heading'), text = nodes().find(n => n.type === 'text');
      api().selectNodes([heading.id]); await tick();
      const el = $(`#artboard [data-node-id="${heading.id}"]`), r = el.getBoundingClientRect();
      el.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: r.left + 5, clientY: r.top + 5 })); await tick();
      const items = $$('.canvas-ctx-menu [data-ctx]').map(b => b.dataset.ctx);
      assert(items.includes('edit.copyFormat') && items.includes('selection.extractComponent'), `element context menu (${items.join(',')})`);
      assert(document.activeElement?.closest('.canvas-ctx-menu'), 'context menu takes keyboard focus');
      $('.canvas-ctx-menu [data-ctx="edit.copyFormat"]').click(); await tick();
      api().selectNodes([text.id]); api().executeCommand('edit.pasteFormat'); await tick();
      eq(byId(text.id).style.base.fontWeight, byId(heading.id).style.base.fontWeight, 'paste format copies style');
      api().selectNodes([text.id]); api().executeCommand('selection.extractComponent');
      await until(() => $('.ui-dialog [data-dialog-confirm]'), 'component name dialog'); await confirmDialog();
      const instance = api().getSelected();
      eq(instance.type, 'componentInstance', 'extracting a component selects the new instance');
      assert(!byId(text.id) && byId(instance.id), 'the instance replaces the extracted layer');
      const shell = $('#artboard-shell'), sr = shell.getBoundingClientRect();
      shell.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: sr.left + 8, clientY: sr.bottom - 8 })); await tick();
      assert($$('.canvas-ctx-menu [data-ctx]').some(b => b.dataset.ctx === 'view.toggleGrid'), 'empty-canvas menu offers the grid toggle');
      await closeOverlays();
      const gridBefore = shell.classList.contains('grid-off');
      api().executeCommand('view.toggleGrid'); await tick();
      eq(shell.classList.contains('grid-off'), !gridBefore, 'grid toggles');
      api().executeCommand('view.toggleGrid'); await tick();
      const count = nodes().length;
      api().selectNodes([page().root.id]); api().executeCommand('edit.quickInsert'); await tick();
      $('.quick-insert-menu [data-quick-insert="button"]').click(); await tick();
      eq(nodes().length, count + 1, 'quick insert adds one element');
      const z = api().viewState().zoom, ar = $('#artboard').getBoundingClientRect();
      shell.dispatchEvent(new WheelEvent('wheel', { bubbles: true, cancelable: true, ctrlKey: true, deltaY: -100, clientX: ar.left + 50, clientY: ar.top + 50 })); await tick();
      assert(api().viewState().zoom > z, 'Ctrl+wheel zooms in');
      api().activateDockPanel('bottom:workspaces'); await tick();
      assert($('#bottom-content [data-ws-save]'), 'Workspaces panel renders');
    },

    async designAgent() {
      await freshSample();
      await api().openWorkspacePath(window.__AUD_E2E_AGENT_WORKSPACE);
      const heading = nodes().find(node => node.type === 'heading');
      const liveHeading = () => $(`#artboard [data-node-id="${heading.id}"]`);
      const previous = heading.props.text;
      const proposed = 'A reviewed heading';
      liveHeading().dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 480, clientY: 190 }));
      $('[data-ctx="agent.open"]').click();
      const panel = $('#agent-panel');
      assert(!panel.hidden, 'context entry opens the Design Agent');
      assert($('[data-agent-context]').textContent.includes(heading.name), 'selected element is shown in the prompt context');
      $('.agent-connection').open = true;
      $('[data-agent-models]').click();
      await until(() => $('[data-agent-model]').value === 'designer-test', 'model discovery');
      $('.agent-connection').open = false;
      $('.agent-sources').open = true;
      const skill = () => $('[data-agent-skills] input[value="typography"]');
      await until(skill, 'the project skill');
      assert($('[data-agent-source-status]').textContent.includes('personal AGENTS.md and project AGENTS.md'), 'both instruction scopes are active');
      assert(skill().parentElement.textContent.includes('typography · project'), 'project skill takes precedence');
      skill().click();
      const send = async text => {
        $('#agent-prompt').value = text;
        $('[data-agent-send]').click();
        assert(!$('[data-agent-stop]').hidden, 'agent shows its working state');
        await until(() => !$('.agent-review').hidden && $('[data-agent-stop]').hidden, 'the draft');
      };
      await send(proposed);
      assert($('[data-agent-changes]').textContent.includes(proposed), 'property diff shows the targeted update');
      eq(byId(heading.id).props.text, previous, 'the active design is unchanged during review');
      $('[data-agent-preview]').click();
      const iframe = $('.agent-visual-dialog iframe');
      assert(iframe.hasAttribute('sandbox') && iframe.srcdoc.includes(proposed), 'visual comparison contains the proposed design');
      $('[data-side="before"]').click();
      assert(iframe.srcdoc.includes(previous) && !iframe.srcdoc.includes(proposed), 'before view contains the original design');
      $('[data-agent-visual-close]').click();
      await until(() => !$('.agent-visual-dialog'), 'comparison to close');
      $('[data-agent-apply]').click();
      eq(byId(heading.id).props.text, proposed, 'applying updates the selected heading');
      assert(liveHeading().textContent.includes(proposed), 'the new heading is present on the canvas');
      api().executeCommand('edit.undo');
      eq(byId(heading.id).props.text, previous, 'one undo reverts the draft');
      skill().click();
      await send('An unapplied heading');
      api().executeCommand('edit.duplicate');
      assert($('[data-agent-apply]').disabled && !$('.agent-stale').hidden, 'a concurrent edit disables draft apply');
      $('[data-agent-discard]').click();
      eq(byId(heading.id).props.text, previous, 'discard keeps the original heading');
      assert($('.agent-review').hidden, 'draft review closes after discard');
      $('[data-agent-close]').click();
    },

    async externalIntegrationFailures() {
      await freshSample();await api().openWorkspacePath(window.__AUD_E2E_AGENT_WORKSPACE);const before=JSON.stringify(api().getProject().pages);api().executeCommand('agent.open');await until(()=>!$('#agent-panel').hidden,'agent panel');const model=$('[data-agent-model]');model.value='designer-error';model.dispatchEvent(new Event('change',{bubbles:true}));const prompt=$('#agent-prompt');prompt.value='A request that should be retried';$('[data-agent-send]').click();await until(()=>$('.agent-message-error')?.textContent.includes('HTTP 503'),'model server error');eq(prompt.value,'A request that should be retried','failed model request keeps the prompt');eq(JSON.stringify(api().getProject().pages),before,'failed model request leaves the design untouched');assert($('.agent-review').hidden,'failed model request creates no draft');model.value='designer-test';model.dispatchEvent(new Event('change',{bubbles:true}));$('[data-agent-close]').click();
      const loop=await import('/js/live-roundtrip-ui.js');const summary={dirtyState:'clean',label:'Fixture',liveLoop:{enabled:false,mode:'manual'},watcher:{running:false}};const overlay=loop.openLiveRoundtripDialog({api:{summary:async()=>summary,setLiveLoop:async()=>{throw new Error('Mock setting rejected')},syncNow:async()=>({ok:false,message:'Mock sync failed'})}});await until(()=>overlay.querySelector('[data-live-mode]'),'live loop dialog');overlay.querySelector('[data-live-mode]').value='design-to-source';overlay.querySelector('[data-live-mode]').dispatchEvent(new Event('change',{bubbles:true}));await until(()=>overlay.textContent.includes('Mock setting rejected'),'live loop setting error');eq(overlay.querySelector('[data-live-mode]').value,'manual','failed setting is restored');overlay.querySelector('[data-live-sync]').click();await until(()=>overlay.textContent.includes('Mock sync failed'),'live loop sync error');overlay.querySelector('[data-live-close]').click();await freshSample();
    },

    async integrationProviderInteractions() {
      await freshSample();const plugin=await import('/js/plugin-api.js');let received=[];
      plugin.registerDesignerPlugin({id:'e2e-integrations',assistants:[{id:'e2e-selection',label:'Selection probe',run:({selection})=>{received=selection.map(n=>n.id);return {changed:false,message:`Selected ${selection.length} items`}}},{id:'e2e-failure',label:'Failure probe',run:async()=>{throw new Error('Mock service unavailable')}}],dataSources:[{id:'e2e-info',label:'Declarative connector',description:'Use in the data workbench.'}]});
      const chosen=nodes().filter(n=>n.type==='button'||n.type==='heading').slice(0,2);api().selectNodes(chosen.map(n=>n.id));api().activateDockPanel('bottom:integrations');await tick(60);
      assert(!document.querySelector('[data-id="e2e-info"]'),'declarative providers are not shown as runnable buttons');assert($('#bottom-content').textContent.includes('Use in the data workbench.'),'declarative provider explains its purpose');
      $('[data-id="e2e-selection"]').click();await until(()=>$('[data-integration-result]').textContent.includes('Selected 2 items'),'provider result');eq(received,chosen.map(n=>n.id),'integration receives the full selection');
      $('[data-id="e2e-failure"]').click();await until(()=>$('[data-integration-result]').textContent.includes('Mock service unavailable'),'provider failure');assert(!$('[data-id="e2e-failure"]').disabled,'failed action is available to retry');await freshSample();
    },

    async settingsFilePickerInteractions() {
      await freshSample();const choose=(input,file)=>{const transfer=new DataTransfer();transfer.items.add(file);input.files=transfer.files;input.dispatchEvent(new Event('change',{bubbles:true}))};
      api().activateDockPanel('bottom:hotkeys');await tick(30);let picker=$('[data-hotkey-import]');choose(picker,new File([JSON.stringify({format:'astro-ui-hotkeys',overrides:{'view.zoomIn':['Ctrl+Alt+9']}})],'hotkeys.json',{type:'application/json'}));await until(()=>api().commands().find(c=>c.id==='view.zoomIn').bindings.includes('Ctrl+Alt+9'),'hotkeys imported');
      picker=$('[data-hotkey-import]');choose(picker,new File(['invalid'],'bad.json',{type:'application/json'}));await until(()=>lastToast().includes('Hotkey import failed'),'invalid hotkeys error');assert(api().commands().find(c=>c.id==='view.zoomIn').bindings.includes('Ctrl+Alt+9'),'invalid import preserves existing hotkeys');$('#toast-layer')?.replaceChildren();
      api().executeCommand('workspace.learnFramework');await until(()=>$('[data-learn-file]'),'framework plugin dialog');const learn=await import('/js/framework-learning.js');const plugin=learn.learnFrameworkPlugin([{filename:'main.py',content:'import examplewidgets as ui\nwindow = ui.Window("Hello")\n'}],{module:'examplewidgets',label:'Fixture widgets'}).plugin;
      choose($('[data-learn-file]'),new File([JSON.stringify(plugin)],'plugin.json',{type:'application/json'}));await until(()=>$('[data-learn-result]').textContent.includes('Imported and activated Fixture widgets'),'plugin imported');assert($(`[data-learn-remove="${plugin.id}"]`),'imported plugin is listed');
      choose($('[data-learn-file]'),new File(['{}'],'bad-plugin.json',{type:'application/json'}));await until(()=>$('[data-learn-result]').textContent.includes('Plugin import failed'),'invalid plugin error');assert($(`[data-learn-remove="${plugin.id}"]`),'invalid plugin does not remove a working plugin');$(`[data-learn-remove="${plugin.id}"]`).click();await tick(20);assert(!$(`[data-learn-remove="${plugin.id}"]`),'plugin can be removed');$('[data-learn-close]').click();await freshSample();
    },

    async nativePickerReviewInteractions() {
      await freshSample();const previousBridge=window.__ASTRO_UI_VSCODE__,rt=window.AstroUIDesignerRoundTrip,originalImport=rt.importFiles,originalProject=api().getProject(),calls=[];let active='previous';
      window.__ASTRO_UI_VSCODE__={request:async(route,body)=>{calls.push({route,body});if(route==='workspace/browse')return {rootPath:'/chosen',files:['index.html']};if(route==='workspace/read-browsed')return {content:'<main><h1>Native fixture</h1></main>',bytes:36};if(route==='workspace/open'){active=body.rootPath;return {rootPath:active,files:['index.html']}}if(route==='workspace/finish-browse'){if(body.restore)active='previous';return {ok:true}}throw new Error('Unavailable in native picker test')}};
      try{
        await api().importExistingProject();await until(()=>$('[data-import-confirm]'),'native import review');eq(active,'previous','review does not activate selected folder');eq(api().getProject().workspace.rootPath,originalProject.workspace.rootPath,'review keeps current project workspace');$('[data-modal-close]').click();assert(!calls.some(call=>call.route==='workspace/open'),'cancelling review does not open folder');
        await api().importExistingProject();rt.importFiles=async()=>{throw new Error('mock import failure')};$('[data-import-confirm]').click();if($('.ui-dialog [data-dialog-confirm]'))await confirmDialog();await until(()=>$('[data-import-status]')?.textContent.includes('mock import failure'),'native import failure');eq(active,'previous','failed import restores host workspace');eq(api().getProject().workspace.rootPath,originalProject.workspace.rootPath,'failed import preserves project workspace');rt.importFiles=originalImport;
        $('[data-import-confirm]').click();if($('.ui-dialog [data-dialog-confirm]'))await confirmDialog();await until(()=>!$('[data-import-confirm]'),'native import completed');eq(active,'/chosen','accepted review activates selected folder');eq(api().getProject().workspace.rootPath,'/chosen','imported project remains connected to selected folder');assert(nodes().some(node=>node.props?.text==='Native fixture'),'native selection imports source on canvas');
      }finally{rt.importFiles=originalImport;if(previousBridge)window.__ASTRO_UI_VSCODE__=previousBridge;else delete window.__ASTRO_UI_VSCODE__;await closeOverlays();await freshSample()}
    },

    async snapshotPickerInteractions() {
      await freshSample();const previousBridge=window.__ASTRO_UI_VSCODE__,descriptor=Object.getOwnPropertyDescriptor(window,'showDirectoryPicker'),nativeClick=HTMLInputElement.prototype.click;
      window.__ASTRO_UI_VSCODE__={request:async route=>{if(route==='workspace/browse')throw new Error('No native picker');throw new Error('Unavailable in snapshot test')}};
      const picker=value=>Object.defineProperty(window,'showDirectoryPicker',{configurable:true,value});
      try{
        picker(async()=>{throw new DOMException('Cancelled','AbortError')});const modernCancelled=await api().importExistingProject();assert(modernCancelled==null&&!$('#modal-layer .project-import-modal'),'modern picker cancellation leaves no dialog');
        picker(undefined);let mode='cancel';HTMLInputElement.prototype.click=function(){if(this.type==='file'&&this.hasAttribute('webkitdirectory')){if(mode==='cancel')queueMicrotask(()=>this.dispatchEvent(new Event('cancel')));else{const file=(path,content)=>{const f=new File([content],path.split('/').pop());Object.defineProperty(f,'webkitRelativePath',{value:path});return f};Object.defineProperty(this,'files',{configurable:true,value:[file('vendor/index.html','<main><h1 id="fixture">Snapshot fixture</h1></main>'),file('vendor/node_modules/ignored.js','ignored')]});queueMicrotask(()=>this.dispatchEvent(new Event('change',{bubbles:true})))}return}return nativeClick.call(this)};
        const cancelled=await Promise.race([api().importExistingProject(),new Promise((_,reject)=>setTimeout(()=>reject(new Error('Folder picker cancellation did not settle')),1500))]);assert(cancelled==null,'fallback cancellation resolves');
        api().selectNode(nodes().find(n=>n.type==='heading').id);api().executeCommand('edit.duplicate');const previous=nodes().length;mode='files';await api().importExistingProject();await until(()=>$('#modal-layer [data-import-confirm]'),'snapshot import review');eq($('#modal-layer [data-import-name]').value,'vendor','chosen root name is preserved');assert($('#modal-layer').textContent.includes('1 (1 reachable)'),'root named vendor is imported while nested dependencies are skipped');
        $('#modal-layer [data-import-confirm]').click();await until(()=>$('.ui-dialog [data-dialog-cancel]'),'snapshot replacement confirmation');$('.ui-dialog [data-dialog-cancel]').click();await tick(30);eq(nodes().length,previous,'cancelling snapshot import keeps the dirty design');
        $('#modal-layer [data-import-confirm]').click();await until(()=>$('.ui-dialog [data-dialog-confirm]'),'snapshot replacement confirmation');await confirmDialog();await until(()=>!$('#modal-layer [data-import-confirm]'),'snapshot import completed');assert(nodes().some(node=>node.props?.text==='Snapshot fixture'),'snapshot source is imported on the canvas');
        picker(async()=>({name:'modern-fixture',async *entries(){yield ['index.html',{kind:'file',getFile:async()=>new File(['<h1>Modern fixture</h1>'],'index.html')}];yield ['node_modules',{kind:'directory'}]}}));await api().importExistingProject();await until(()=>$('#modal-layer [data-import-confirm]'),'modern picker review');eq($('#modal-layer [data-import-name]').value,'modern-fixture','modern directory picker is supported');$('#modal-layer [data-modal-close]').click();
      }finally{HTMLInputElement.prototype.click=nativeClick;if(descriptor)Object.defineProperty(window,'showDirectoryPicker',descriptor);else delete window.showDirectoryPicker;if(previousBridge)window.__ASTRO_UI_VSCODE__=previousBridge;else delete window.__ASTRO_UI_VSCODE__;await closeOverlays()}
      await freshSample();
    },

    async filePickerInteractions() {
      await freshSample();const beforeErrors=errors.length;
      const choose=(input,files)=>{const transfer=new DataTransfer();for(const file of files)transfer.items.add(file);input.files=transfer.files;input.dispatchEvent(new Event('change',{bubbles:true}))};
      const heading=nodes().find(n=>n.type==='heading');api().selectNode(heading.id);const saved=api().getProject();saved.name='Imported fixture';api().executeCommand('edit.duplicate');const dirtyCount=nodes().length;
      const projectFile=new File([JSON.stringify(saved)],'fixture.astro-ui.json',{type:'application/json'}),projectInput=$('#file-open');choose(projectInput,[projectFile]);await until(()=>$('.ui-dialog [data-dialog-cancel]'),'open-project confirmation');$('.ui-dialog [data-dialog-cancel]').click();await tick(30);eq(nodes().length,dirtyCount,'cancelling open keeps the dirty project');eq(projectInput.value,'','cancelled picker can select the same file again');
      choose(projectInput,[projectFile]);await until(()=>$('.ui-dialog [data-dialog-confirm]'),'open-project confirmation');await confirmDialog();eq(api().getProject().name,'Imported fixture','project JSON opens after confirmation');eq(projectInput.value,'','project picker resets after use');
      const beforeName=api().getProject().name;choose(projectInput,[new File(['{not json'],'bad.json',{type:'application/json'})]);await until(()=>lastToast().includes('Open failed'),'invalid project error');$('#toast-layer')?.replaceChildren();eq(api().getProject().name,beforeName,'invalid project leaves current project intact');
      const drawio=api().exportDrawioText();api().selectNode(nodes().find(n=>n.type==='heading').id);api().executeCommand('edit.duplicate');const beforeDrawio=nodes().length;
      api().activateDockPanel('bottom:interchange');await tick(30);const originalClick=HTMLInputElement.prototype.click;let supplied=0;HTMLInputElement.prototype.click=function(){if(this.type==='file'&&this.accept.includes('.drawio')){supplied++;choose(this,[new File([drawio],'fixture.drawio',{type:'application/xml'})]);return}return originalClick.call(this)};
      try{$('#drawio-import').click();await until(()=>$('.ui-dialog [data-dialog-cancel]'),'Draw.io confirmation');$('.ui-dialog [data-dialog-cancel]').click();await tick(30);eq(nodes().length,beforeDrawio,'cancelling Draw.io import preserves the project');$('#drawio-import').click();await until(()=>$('.ui-dialog [data-dialog-confirm]'),'Draw.io confirmation');await confirmDialog();await until(()=>api().getProject().name==='fixture','Draw.io import');eq(supplied,2,'Draw.io picker can be used again after cancellation')}finally{HTMLInputElement.prototype.click=originalClick}
      api().activateDockPanel('left:assets');await tick(30);const existing=(api().getProject().assets||[]).length,assetInput=$('[data-assets-picker]');choose(assetInput,[new File(['one'],'one.txt',{type:'text/plain'}),new File(['two'],'two.txt',{type:'text/plain'})]);await until(()=>(api().getProject().assets||[]).length===existing+2,'multiple assets imported');
      const NativeReader=window.FileReader;let pendingReader;window.FileReader=class {readAsDataURL(){pendingReader=this}};try{const current=$('[data-assets-picker]');choose(current,[new File(['late'],'late.txt')]);assert(pendingReader,'asset read started');api().loadProjectObject(saved);const count=(api().getProject().assets||[]).length;pendingReader.result='data:text/plain;base64,bGF0ZQ==';pendingReader.onload();eq((api().getProject().assets||[]).length,count,'late asset is not inserted into a replacement project');assert(lastToast().includes('project changed'),'late asset reports why it was skipped');api().activateDockPanel('left:assets');await tick(20);choose($('[data-assets-picker]'),[new File(['bad'],'bad.txt')]);pendingReader.error={message:'mock read error'};pendingReader.onerror();assert(lastToast().includes('mock read error'),'asset read failure is reported')}finally{window.FileReader=NativeReader;$('#toast-layer')?.replaceChildren()}
      eq(errors.slice(beforeErrors),[],'file picker paths do not throw');await freshSample();
    },

    async workbenchControlInteractions() {
      await freshSample();const beforeErrors=errors.length;const heading=nodes().find(n=>n.type==='heading');assert(heading,'sample has a heading');api().selectNode(heading.id);
      const panel=async(key,selector)=>{api().activateDockPanel(key);await tick(40);const el=$(selector);assert(el,`${key}: ${selector} is available`);return el};
      let input=await panel('right:properties','[data-prop="text"]');input.value='Edited heading';input.dispatchEvent(new Event('change',{bubbles:true}));eq(api().getSelected().props.text,'Edited heading','Properties edits selected content');
      input=await panel('right:layout','[data-k="display"]');input.value='flex';input.dispatchEvent(new Event('change',{bubbles:true}));await tick(30);eq(api().getSelected().style.base.display,'flex','Layout changes display');
      input=await panel('right:bindings','[data-binding="text"]');input.value='state.message';input.dispatchEvent(new Event('change',{bubbles:true}));eq(api().getSelected().bindings.text,'state.message','Bindings edits selected property');
      input=await panel('right:data','[data-k="alias"]');input.value='item';input.dispatchEvent(new Event('change',{bubbles:true}));eq(api().getSelected().dataContext.alias,'item','Data edits its alias');
      (await panel('right:actions','[data-action-add]')).click();await tick(30);assert(api().getSelected().actions.length>0,'Actions adds an action');
      (await panel('right:variants','[data-state-add]')).click();await tick(30);assert(api().getSelected().states.length>0,'States adds a node state');
      (await panel('right:effects','[data-fill-add]')).click();await tick(30);assert(api().getSelected().design.effects.fills.length>0,'Effects adds a fill');
      (await panel('bottom:css','[data-css-shadow]')).click();await tick(30);assert(api().getSelected().style.base.boxShadow,'CSS Tools applies a shadow');
      (await panel('bottom:animation','[data-anim-add-track]')).click();await tick(30);assert(api().getSelected().timeline.tracks.length>0,'Animation adds a track');
      const clipboardDescriptor=Object.getOwnPropertyDescriptor(navigator,'clipboard');Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async()=>{}}});try{$('[data-anim-copy-css]').click();input=$('#bottom-content [data-k="duration"]');input.value='875';input.dispatchEvent(new Event('change',{bubbles:true}));eq(api().getSelected().timeline.duration,875,'Animation edits still work after copying CSS')}finally{if(clipboardDescriptor)Object.defineProperty(navigator,'clipboard',clipboardDescriptor);else delete navigator.clipboard}
      const previousVariables=api().getProject().variables.length;(await panel('bottom:state','[data-var-add]')).click();await tick(30);eq(api().getProject().variables.length,previousVariables+1,'State adds a variable');
      (await panel('bottom:prototype','[data-pf-add]')).click();await tick(30);assert(api().getProject().design.flows.length>0,'Prototype adds a flow');
      for(const [key,selector,model,count] of [
        ['bottom:queries','[data-query-add]',p=>p.composition.queries,p=>p.length],
        ['bottom:content','[data-content-collection]',p=>p.content.collections,p=>p.length],
        ['bottom:tests','[data-test-add]',p=>p.recordedTests,p=>p.length],
        ['bottom:templates','[data-template-save]',p=>p.composition.templates,p=>p.length],
        ['bottom:locales','[data-locale-add]',p=>p.locales.available,p=>p.length],
      ]){const b=await panel(key,selector);const old=count(model(api().getProject()));b.click();await until(()=>$('.ui-dialog [data-dialog-confirm]'),`${key} dialog`);await confirmDialog();await tick(50);eq(count(model(api().getProject())),old+1,`${key} creates an item`)}
      (await panel('bottom:queries','[data-query-preview]')).click();assert($('[data-query-result]').textContent.trim(),'Queries previews the selected query');
      (await panel('bottom:content','[data-collection-entry]')).click();await tick(20);assert(api().getProject().content.collections.some(c=>c.entries.length>0),'Content adds an entry');
      (await panel('bottom:tests','[data-test-step="wait"]')).click();await tick(20);assert(api().getProject().recordedTests.some(t=>t.steps.some(step=>step.type==='wait')),'Tests adds a wait step');
      await panel('bottom:tokens','[data-token-del]');assert($('[data-token-del]').getAttribute('aria-label')?.startsWith('Remove token'),'icon-only token delete buttons have accessible names');
      input=$('[data-token="color-bg"]');input.value='#123456';input.dispatchEvent(new Event('change',{bubbles:true}));const theme=api().getProject().theme;eq(theme.themes[theme.active].tokens['color-bg'],'#123456','Design Tokens changes a value');
      input=await panel('bottom:manual','[data-layout-setting="snapEnabled"]');const snap=!input.checked;input.checked=snap;input.dispatchEvent(new Event('change',{bubbles:true}));eq(api().getProject().manualLayout.settings.snapEnabled,snap,'Layout Tools changes snap settings');
      $('[data-guide-add]').click();await tick(30);let custom=$('[data-custom-guide-position]');assert(custom,'Layout Tools creates a custom guide');custom.value='123';custom.dispatchEvent(new Event('change',{bubbles:true}));assert(api().getProject().design.guides.some(g=>g.position===123),'custom guide position is editable');let locked=$('[data-custom-guide-lock]');locked.checked=true;locked.dispatchEvent(new Event('change',{bubbles:true}));assert(api().getProject().design.guides.some(g=>g.position===123&&g.locked),'custom guide can be locked');let visible=$('[data-custom-guide-show]');visible.checked=false;visible.dispatchEvent(new Event('change',{bubbles:true}));assert(api().getProject().design.guides.some(g=>g.position===123&&g.hidden),'custom guide can be hidden');$('[data-custom-guide-delete]').click();await tick(20);assert(!api().getProject().design.guides.some(g=>g.position===123),'custom guide can be removed');
      (await panel('bottom:libraries','[data-library-kind="style"]')).click();await tick(40);assert($('[data-library-kind="style"]').classList.contains('active'),'Libraries switches catalogs');
      (await panel('bottom:comments','[data-comment-add]')).click();await until(()=>$('.ui-dialog [data-dialog-confirm]'),'comment dialog');await confirmDialog();assert(api().getProject().design.comments.length>0,'Comments creates a review comment');
      (await panel('bottom:workspaces','[data-ws-save]')).click();await until(()=>$('.ui-dialog [data-dialog-confirm]'),'workspace dialog');await confirmDialog();assert(api().getProject().workspaces.length>0,'Workspaces saves a layout');
      (await panel('right:composition','[data-mixin-create]')).click();await until(()=>$('.ui-dialog [data-dialog-confirm]'),'mixin dialog');await confirmDialog();assert(api().getProject().composition.mixins.length>0,'Composition creates a mixin');
      (await panel('bottom:actions','[data-connection-node]')).click();await tick(30);assert(api().getSelected().actions.length>0,'Connections locates its source element');
      (await panel('bottom:problems','[data-problems-refresh]')).click();await tick(20);(await panel('bottom:audit','[data-audit-refresh]')).click();await tick(20);
      eq(errors.slice(beforeErrors),[],'workbench controls do not throw');await freshSample();
    },

    async workbenchUtilityInteractions() {
      await freshSample();const beforeErrors=errors.length;
      const panel=async(key,selector)=>{api().activateDockPanel(key);await tick(35);const el=$(selector);assert(el,`${key}: ${selector} is available`);return el};
      const layerSearch=await panel('bottom:objects','.layers-filter');layerSearch.value='Home';layerSearch.dispatchEvent(new Event('input',{bubbles:true}));await tick(30);assert($('.layers-filter').value==='Home','Layers filters by name');
      (await panel('bottom:events','[data-events-simulate]')).click();await tick(30);eq(api().viewState().mode,'simulate','Events opens simulation');api().setMode('design');
      (await panel('bottom:roundtrip','[data-roundtrip-open]')).click();await until(()=>$('.rt-studio [data-close]'),'Round-trip Studio');$('.rt-studio [data-close]').click();await tick(20);
      const click=HTMLAnchorElement.prototype.click;let download='';HTMLAnchorElement.prototype.click=function(){if(this.download){download=this.download;return}return click.call(this)};try{(await panel('bottom:interchange','#drawio-export')).click();assert(download.endsWith('.drawio'),'Interchange generates a Draw.io download')}finally{HTMLAnchorElement.prototype.click=click}
      (await panel('bottom:integrations','[data-kind="assistants"][data-id="project-audit"]')).click();await tick(40);assert($('#status-middle').textContent.includes('Project structure audit'),'Integrations runs the local project audit');
      const heading=nodes().find(n=>n.type==='heading');api().selectNode(heading.id);const before=nodes().length;api().executeCommand('edit.duplicate');await tick(20);assert(nodes().length>before,'fixture edit is recorded');(await panel('bottom:history','[data-history-undo]')).click();await tick(30);eq(nodes().length,before,'History undo reverts the edit');
      eq(errors.slice(beforeErrors),[],'utility workbench controls do not throw');await freshSample();
    },

    async gitWorkbenchControls() {
      if(!window.__AUD_E2E_GIT_WORKSPACE)return;
      await freshSample();await api().openWorkspacePath(window.__AUD_E2E_GIT_WORKSPACE);
      const client=await import('/js/workspace-client.js');await client.writeWorkspaceFile('demo.txt',`changed at ${innerWidth}\n`);
      api().activateDockPanel('bottom:git');await until(()=>$('#bottom-content [data-git-status]')?.textContent.includes('demo.txt'),'git status');
      await tick(150);assert(!$$('#bottom-content [data-git-file]').some(b=>b.parentElement.textContent.includes('##')),'branch header is not a changed file');
      const row=$$('#bottom-content [data-git-file]').find(b=>b.parentElement.textContent.includes('demo.txt'));assert(row,'changed file is listed');row.click();try{await until(()=>$('#bottom-content [data-git-diff]')?.textContent.includes(`changed at ${innerWidth}`),'unstaged diff')}catch(error){throw new Error(`${error.message}; status=${$('#bottom-content [data-git-status]')?.textContent}; diff=${$('#bottom-content [data-git-diff]')?.textContent}`)}
      await client.writeWorkspaceFile(`new ${innerWidth}.txt`,'new file\n');$('[data-git-refresh]').click();await until(()=>$('#bottom-content [data-git-status]').textContent.includes(`new ${innerWidth}.txt`),'untracked file');const untracked=$$('#bottom-content [data-git-file]').find(b=>b.parentElement.textContent.includes(`new ${innerWidth}.txt`));untracked.click();assert($('#bottom-content [data-git-diff]').textContent.includes('Untracked file'),'untracked files have a clear explanation');
      $('[data-git-stage]').click();await until(()=>$$('#bottom-content [data-git-status] .git-row').some(row=>row.querySelector('span')?.textContent==='M '&&row.textContent.includes('demo.txt')),'staged status');
      const stagedNew=$$('#bottom-content [data-git-file]').find(b=>b.parentElement.textContent.includes(`new ${innerWidth}.txt`));stagedNew.click();await until(()=>$('#bottom-content [data-git-diff]').textContent.includes('new file'),'staged diff for a filename with spaces');
      const staged=$$('#bottom-content [data-git-file]').find(b=>b.parentElement.textContent.includes('demo.txt'));staged.click();await until(()=>$('#bottom-content [data-git-diff]').textContent.includes(`changed at ${innerWidth}`),'staged diff');
      await client.writeWorkspaceFile('demo.txt',`changed again at ${innerWidth}\n`);$('[data-git-refresh]').click();await until(()=>$('#bottom-content [data-git-status]').textContent.includes('MM'),'staged and unstaged status');$$('#bottom-content [data-git-file]').find(b=>b.parentElement.textContent.includes('demo.txt')).click();await until(()=>$('#bottom-content [data-git-diff]').textContent.includes('Unstaged changes:'),'combined diff');assert($('#bottom-content [data-git-diff]').textContent.includes('Staged changes:'),'both staged and unstaged changes are visible');$('[data-git-stage]').click();await until(()=>!$('#bottom-content [data-git-status]').textContent.includes('MM'),'restaged changes');
      $('[data-git-commit]').click();await until(()=>$('.ui-dialog [data-dialog-confirm]'),'commit dialog');await confirmDialog();await until(()=>$('#bottom-content [data-git-status]').textContent.includes('Working tree clean'),'clean Git status');
      const previousBridge=window.__ASTRO_UI_VSCODE__;let stagedRequest=false;window.__ASTRO_UI_VSCODE__={request:async(route,body)=>{if(route==='git/status')return {text:'## main\nM  demo.txt\n'};if(route==='git/diff'){stagedRequest=body.staged===true;return {text:'mock staged diff'}}throw new Error('Unexpected mocked route')}};
      try{api().activateDockPanel('bottom:git');await until(()=>$('#bottom-content [data-git-status]').textContent.includes('demo.txt'),'VS Code status');$('#bottom-content [data-git-file]').click();await until(()=>$('#bottom-content [data-git-diff]').textContent.includes('mock staged diff'),'VS Code staged diff');assert(stagedRequest,'VS Code requests the staged diff')}finally{if(previousBridge)window.__ASTRO_UI_VSCODE__=previousBridge;else delete window.__ASTRO_UI_VSCODE__}
      await freshSample();
    },

    async workbenchBrowseInteractions() {
      await freshSample();const beforeErrors=errors.length;
      const panel=async(key,selector)=>{api().activateDockPanel(key);await tick(35);const el=$(selector);assert(el,`${key}: ${selector} is available`);return el};
      const search=await panel('left:palette','[data-palette-search]');search.value='button';search.dispatchEvent(new Event('input',{bubbles:true}));const add=$('[data-add="button"]');assert(add&&!add.hidden,'Palette filters to Button');const count=nodes().length;add.click();await tick(30);eq(nodes().length,count+1,'Palette inserts a button');
      (await panel('left:assets','[data-library-favorite]')).click();await tick(30);assert($('[data-library-favorite]').getAttribute('aria-label')==='Remove favorite','Assets toggles favorite');
      (await panel('left:sources','[data-workspace-open]')).click();await until(()=>$('.ui-dialog [data-dialog-cancel]'),'workspace dialog');$('.ui-dialog [data-dialog-cancel]').click();await tick(20);
      (await panel('left:project','[data-project-settings]')).click();await until(()=>$('#modal-layer [data-p-setting="name"]'),'project settings dialog');await closeOverlays();
      const before=api().getProject().components.length;(await panel('left:components','[data-component-new]')).click();await until(()=>$('.ui-dialog [data-dialog-confirm]'),'component dialog');await confirmDialog();eq(api().getProject().components.length,before+1,'Components creates a reusable component');
      const component=api().getProject().components.at(-1),row=$(`[data-component="${component.id}"]`);assert(row,'created component is listed');assert(row.querySelector('[data-component-rename]').getAttribute('aria-label')==='Rename component','icon-only component rename has an accessible name');row.click();await tick(40);
      const oldStories=api().getProject().components.find(c=>c.id===component.id).stories.length;(await panel('right:story','[data-story-add]')).click();await tick(30);eq(api().getProject().components.find(c=>c.id===component.id).stories.length,oldStories+1,'Story inspector creates a story');
      const clip=Object.getOwnPropertyDescriptor(navigator,'clipboard');let copied='';Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async text=>{copied=text}}});try{(await panel('right:code','[data-code-copy="html"]')).click();await tick(20);assert(copied.includes('<'),'Code inspector copies HTML');copied='';(await panel('bottom:inspect','[data-inspect-copy="css"]')).click();await tick(20);assert(copied.includes('{'),'Inspect copies CSS')}finally{if(clip)Object.defineProperty(navigator,'clipboard',clip);else delete navigator.clipboard}
      await panel('bottom:storybook','[data-story-pass]');$('[data-story-pass]').click();await tick(30);assert($('#bottom-content').textContent.toLowerCase().includes('pass'),'Story Results marks a story as passed');
      (await panel('bottom:simulation','[data-sim-page]')).click();await tick(30);eq(api().viewState().mode,'simulate','Simulation opens its running view');api().setMode('design');
      await panel('bottom:usages','[data-usage-select]');const usage=$('[data-usage-select]');if(usage.options.length>1){usage.selectedIndex=1;usage.dispatchEvent(new Event('change',{bubbles:true}));await tick(30);assert($('[data-usage-select]'),'Usages stays usable after changing selection')}
      await panel('bottom:console','[data-console-clear]');$('[data-console-clear]').click();await tick(30);assert($('#bottom-content').textContent.includes('No log messages'),'Console clears the log');
      eq(errors.slice(beforeErrors),[],'workbench browsing controls do not throw');await freshSample();
    },

    async workbenchSearchAndRelocation() {
      await freshSample();
      for(const [panel,selector] of [['left:assets','[data-asset-library-search]'],['bottom:libraries','[data-library-search]'],['bottom:hotkeys','[data-hotkey-search]']]){
        api().activateDockPanel(panel);await tick(60);let field=$(selector);assert(field,`${panel} search is available`);field.focus();field.value='ar';field.setSelectionRange(1,1);field.dispatchEvent(new InputEvent('input',{bubbles:true,data:'r'}));await tick(30);field=$(selector);assert(field&&document.activeElement===field,`${panel} search keeps focus`);eq(field.value,'ar',`${panel} search retains text`);eq(field.selectionStart,1,`${panel} search retains caret`);
      }
      api().activateDockPanel('bottom:libraries');await tick(30);let composing=$('[data-library-search]');composing.focus();composing.value='中';composing.dispatchEvent(new InputEvent('input',{bubbles:true,data:'中',isComposing:true}));assert($('[data-library-search]')===composing,'search does not interrupt IME composition');composing.dispatchEvent(new CompositionEvent('compositionend',{bubbles:true,data:'中'}));await tick(30);eq($('[data-library-search]').value,'中','search applies completed IME input');
      api().activateDockPanel('bottom:problems');api().moveDockPanel('bottom:libraries','right');api().activateDockPanel('bottom:libraries');api().activateDockPanel('bottom:problems');await tick(60);
      if(!$('#app').classList.contains('bottom-minimized'))$('#bottom-toggle-btn').click();await tick(30);
      const field=$('#right-content [data-library-search]');assert(field,'relocated Libraries is displayed with bottom dock collapsed');field.value='blue';field.dispatchEvent(new InputEvent('input',{bubbles:true,data:'e'}));await tick(40);assert($('#right-content [data-library-search]'),'relocated Libraries stays open after filtering');
      api().floatDockPanel('bottom:libraries',{x:220,y:100,width:420,height:340});api().activateDockPanel('bottom:problems');await tick(60);
      const floating=$('.floating-dock-window[data-dock-panel="bottom:libraries"]');assert(floating?.querySelector('[data-library-search]'),'floating Libraries is displayed');const fs=floating.querySelector('[data-library-search]');fs.value='violet';fs.dispatchEvent(new InputEvent('input',{bubbles:true,data:'t'}));await tick(40);assert(floating.querySelector('[data-library-search]'),'floating Libraries stays open after filtering');
      api().floatDockPanel('bottom:console',{x:660,y:100,width:300,height:260});api().activateDockPanel('bottom:problems');await tick(60);const floatingSearch=floating.querySelector('[data-library-search]');floatingSearch.focus();const sampleHeading=nodes().find(n=>n.type==='heading');api().selectNode(sampleHeading.id);await tick(30);const currentSearch=floating.querySelector('[data-library-search]');currentSearch.focus();api().executeCommand('edit.copy');await tick(40);assert(floating.querySelector('[data-library-search]')===currentSearch,'updating a floating Console does not redraw another floating panel');assert(document.activeElement===currentSearch,'unrelated floating panel keeps keyboard focus');api().moveDockPanel('bottom:console','bottom');
      api().moveDockPanel('bottom:libraries','bottom');await freshSample();
      const heading=nodes().find(n=>n.type==='heading');api().selectNode(heading.id);api().moveDockPanel('bottom:console','right');api().activateDockPanel('bottom:console');api().activateDockPanel('bottom:problems');await tick(60);api().executeCommand('edit.copy');await tick(60);assert($('#right-content').textContent.includes('Copied 1 object'),'relocated Console receives new log entries');api().moveDockPanel('bottom:console','bottom');
      api().moveDockPanel('bottom:simulation','right');api().activateDockPanel('bottom:simulation');api().activateDockPanel('bottom:problems');await tick(60);const before=$('#right-content').textContent;const btn=nodes().find(n=>n.type==='button');api().simulationEvent(btn.id,'click');await tick(60);assert($('#right-content').textContent!==before,'relocated Simulation updates after an event');api().moveDockPanel('bottom:simulation','bottom');await freshSample();
    },

    async allWorkbenchPanels() {
      await freshSample();
      const keys=[...new Set($$('button[data-dock-panel]').map(button=>button.dataset.dockPanel))];
      assert(keys.length>=40,'all dock panels are discoverable');
      for(const key of keys){api().activateDockPanel(key);await tick(20);const error=$('.panel-error');assert(!error,`${key} renders without an error: ${error?.textContent||''}`)}
      await freshSample();
      const rt=window.AstroUIDesignerRoundTrip;
      await rt.importFiles([{filename:'index.html',content:'<html><body><h1 id="heading">Hello</h1></body></html>'}],{backend:'vanilla-js',name:'Review fixture',rootPath:'/mock-workspace'});
      api().activateDockPanel('bottom:roundtrip');await tick(50);
      assert($('[data-live-export-now]')?.disabled,'source-backed workbench disables unsupported bulk export');
      assert($('#bottom-content').textContent.includes('reviewed edits'),'workbench explains how to save source changes');
      const original=rt.syncNow;try{rt.syncNow=async()=>({ok:false,message:'Source read failed'});$('#toast-layer')?.replaceChildren();api().executeCommand('sync.sourceToDesign');await until(()=>lastToast().includes('Source read failed'),'sync failure message');assert(!lastToast().includes('Imported workspace'),'failed synchronization is not reported as success')}finally{rt.syncNow=original}
      await freshSample();
    },

    async editorLayoutAudit() {
      await freshSample(); api().activateDockPanel('left:palette'); await tick(100);
      const search=$('[data-palette-search]'); search.value='button';search.dispatchEvent(new Event('input',{bubbles:true}));
      const items=$$('.palette-item');const hidden=items.find(el=>el.hidden),shown=items.find(el=>!el.hidden);
      assert(hidden&&shown,'palette filtering finds matching and nonmatching components');assert(getComputedStyle(hidden).display==='none','filtered-out palette items are not visible');search.value='';search.dispatchEvent(new Event('input',{bubbles:true}));
      eq($('#design-mode-btn').getAttribute('aria-pressed'),'true','selected mode exposes its state');
      $('.menubar [data-menu="view"]').click();const live=$('.app-menu [data-menu-command="workspace.livePreview"]');assert(live&&live.getAttribute('role')==='menuitemcheckbox','Live mode is present and exposes its state in View');await closeOverlays();
      if(innerWidth<=920){
        const box=$('.workspace').getBoundingClientRect();assert(box.right<=innerWidth+1,'workspace fits the browser window');assert($('.right-dock').getBoundingClientRect().right<=innerWidth+1,'inspector is not clipped');assert($('#export-btn').getBoundingClientRect().right<=innerWidth+1,'export remains accessible');
        const grid=$('.palette-grid');assert(getComputedStyle(grid).gridTemplateColumns.split(' ').length===1,'narrow palette uses readable single-column items');
        const more=$('[data-toolbar-menu="more"]');assert(!more.hidden,'overflow is available');more.querySelector('summary').click();await tick(100);const code=$('#toolbar-overflow-panel [data-proxy-for="code-mode-btn"]');assert(code,'collapsed modes remain available in overflow');code.click();await tick(100);eq(api().viewState().mode,'code','overflow mode button switches modes');eq($('#code-mode-btn').getAttribute('aria-pressed'),'true','mode state updates');api().setMode('design');
      }
    },

    async tooltipModeration() {
      const save=$('#save-btn'),tip=$('#designer-tooltip');assert(save && tip,'tooltip layer is installed');
      save.dispatchEvent(new PointerEvent('pointerover',{bubbles:true,pointerType:'mouse'}));await tick(250);
      assert(tip.hidden,'hover does not open a tooltip immediately');await tick(800);
      assert(!tip.hidden && tip.textContent.includes('Save'),'informative tooltip appears after a pause');
      save.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,pointerType:'mouse'}));assert(tip.hidden,'click dismisses the tooltip');
      const keyboardButton=document.createElement('button');keyboardButton.textContent='Action';keyboardButton.dataset.tooltip='Help for this action';document.body.appendChild(keyboardButton);await tick(30);
      document.activeElement?.blur?.();document.dispatchEvent(new KeyboardEvent('keydown',{key:'Tab',bubbles:true}));keyboardButton.dispatchEvent(new FocusEvent('focusin',{bubbles:true}));await tick(50);assert(!tip.hidden,'keyboard focus exposes contextual help promptly');document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}));assert(tip.hidden,'Escape dismisses keyboard help');keyboardButton.remove();
      const plain=document.createElement('button');plain.textContent='Confirm';document.body.appendChild(plain);await tick(30);
      plain.dispatchEvent(new PointerEvent('pointerover',{bubbles:true,pointerType:'mouse'}));await tick(1000);assert(tip.hidden,'a visible button label is not echoed');plain.remove();
      const trigger=$('.menubar [data-menu="file"]');trigger.click();await tick(30);const item=$('.app-menu [data-menu-command]');item.dispatchEvent(new PointerEvent('pointerover',{bubbles:true,pointerType:'mouse'}));item.focus();await tick(1000);assert(tip.hidden,'menu hover and focus do not open tooltips');await closeOverlays();
      const native=document.createElement('button');native.textContent='?';native.title='More information';document.body.appendChild(native);await tick(30);assert(!native.hasAttribute('title')&&native.dataset.designerNativeTitle==='More information','native and custom tooltips do not overlap');native.remove();
    },

    async themes() {
      const rgb = s => (s.match(/[\d.]+/g) || []).map(Number);
      const lum = ([r, g, b]) => [r, g, b].map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }).reduce((a, v, i) => a + v * [0.2126, 0.7152, 0.0722][i], 0);
      const bgOf = el => { while (el) { const c = rgb(getComputedStyle(el).backgroundColor); if (c.length && (c[3] === undefined || c[3] > 0.5)) return c; el = el.parentElement; } return [255, 255, 255]; };
      const html = document.documentElement, original = html.dataset.theme;
      const issues = [];
      for (const theme of ['dark', 'light', 'contrast']) {
        html.classList.add('theme-switching'); html.dataset.theme = theme; await frame(); await frame();
        for (const el of $$('.menubar *, .toolbar *, .dock-tabs *, .bottom-tabs *, .statusbar *, #right-content *')) {
          const text = [...el.childNodes].filter(n => n.nodeType === 3 && n.textContent.trim()).map(n => n.textContent.trim()).join(' ');
          if (!text) continue;
          const r = el.getBoundingClientRect(); if (!r.width || !r.height || r.bottom < 0 || r.top > innerHeight) continue;
          const cs = getComputedStyle(el); if (cs.visibility === 'hidden' || Number(cs.opacity) < 0.3 || cs.backgroundImage.includes('gradient')) continue;
          const f = lum(rgb(cs.color)), b = lum(bgOf(el)), ratio = (Math.max(f, b) + 0.05) / (Math.min(f, b) + 0.05);
          if (ratio < 2.8) issues.push(`${theme}: "${text.slice(0, 20)}" ${ratio.toFixed(2)}`);
        }
      }
      html.dataset.theme = original; html.classList.remove('theme-switching');
      eq(issues.slice(0, 8), [], 'chrome text keeps readable contrast in every theme');
    },
  };

  async function run(names = Object.keys(scenarios)) {
    const results = [];
    for (const name of names) {
      const t0 = performance.now();
      try { await scenarios[name](); results.push({ name, ok: true, ms: Math.round(performance.now() - t0) }); }
      catch (e) { results.push({ name, ok: false, ms: Math.round(performance.now() - t0), error: e?.stack || e?.message || String(e) }); }
      await closeOverlays();
    }
    return results;
  }
  window.__AUD_E2E = { scenarios, run, names: Object.keys(scenarios) };
})();
