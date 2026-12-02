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
      const skip = /^(project\.(open|exportAstro|new)|workspace\.(importExisting|open|rescan|livePreview|liveLoop|roundtrip)|sync\.|view\.(focusMode|toggleTheme|themeSystem|themeContrast|density)|help\.startScreen)$/;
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
      catch (e) { results.push({ name, ok: false, ms: Math.round(performance.now() - t0), error: e?.message || String(e) }); }
      await closeOverlays();
    }
    return results;
  }
  window.__AUD_E2E = { scenarios, run, names: Object.keys(scenarios) };
})();
