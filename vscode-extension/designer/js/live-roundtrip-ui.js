const esc = value => String(value ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

let installed = false;
function installStyle() {
  if (installed || typeof document === 'undefined') return;
  installed = true;
  const style = document.createElement('style');
  style.textContent = `
    .live-loop-overlay{position:fixed;inset:0;z-index:100001;display:grid;place-items:center;padding:24px;background:#07101dcc;font:13px/1.45 system-ui,sans-serif;color:#e5e7eb}
    .live-loop-dialog{width:min(720px,94vw);background:#111827;border:1px solid #334155;border-radius:12px;box-shadow:0 24px 80px #0009;overflow:hidden}
    .live-loop-head,.live-loop-foot{display:flex;align-items:center;gap:10px;padding:13px 16px;background:#0f172a;border-bottom:1px solid #334155}.live-loop-foot{border-top:1px solid #334155;border-bottom:0;justify-content:flex-end}
    .live-loop-head strong{font-size:15px}.live-loop-spacer{flex:1}.live-loop-body{padding:16px;display:grid;gap:12px}.live-loop-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:10px}.live-loop-card{border:1px solid #334155;background:#172033;border-radius:8px;padding:11px}.live-loop-card strong{display:block;margin-bottom:5px}.live-loop-card small,.live-loop-muted{color:#94a3b8}.live-loop-row{display:flex;align-items:center;gap:8px;flex-wrap:wrap}.live-loop-row label{display:grid;gap:4px;color:#cbd5e1}.live-loop-row select,.live-loop-row input{background:#0f172a;color:#e5e7eb;border:1px solid #475569;border-radius:5px;padding:7px}.live-loop-actions{display:flex;gap:8px;flex-wrap:wrap}.live-loop-actions button,.live-loop-foot button{border:1px solid #475569;background:#1e293b;color:#e2e8f0;border-radius:6px;padding:7px 11px}.live-loop-actions button.primary,.live-loop-foot button.primary{background:#2563eb;border-color:#3b82f6}.live-loop-status{border-radius:7px;padding:9px 11px;border:1px solid #475569;background:#0f172a}.live-loop-status.safe{border-color:#166534;background:#052e16}.live-loop-status.warning{border-color:#92400e;background:#451a03}.live-loop-status.blocked{border-color:#991b1b;background:#450a0a}.live-loop-status code{font:12px ui-monospace,SFMono-Regular,Menlo,monospace}
  `;
  document.head.appendChild(style);
}

function statusClass(summary) {
  const state = summary?.dirtyState || 'clean';
  return state === 'clean' ? 'safe' : state === 'both-dirty' ? 'blocked' : 'warning';
}

export function openLiveRoundtripDialog({ api, title = 'Live import ↔ export loop' } = {}) {
  installStyle();
  if (typeof document === 'undefined' || !api) return null;
  const overlay = document.createElement('div');
  overlay.className = 'live-loop-overlay';
  document.body.appendChild(overlay);
  let busy = false;
  const close = () => overlay.remove();
  const render = async (message = '') => {
    const summary = await api.summary();
    const loop = summary.liveLoop || {};
    overlay.innerHTML = `<div class="live-loop-dialog" role="dialog" aria-modal="true" aria-label="${esc(title)}">
      <header class="live-loop-head"><strong>${esc(title)}</strong><span class="live-loop-spacer"></span><button data-live-close aria-label="Close">×</button></header>
      <main class="live-loop-body">
        <div class="live-loop-status ${statusClass(summary)}"><strong>${esc(summary.dirtyState || 'clean')}</strong> · ${esc(summary.label || summary.backend || 'workspace')} · ${summary.watcher?.running ? 'watching source' : 'watcher idle'}${loop.lastError ? `<div class="live-loop-muted">${esc(loop.lastError)}</div>` : ''}${message ? `<div class="live-loop-muted">${esc(message)}</div>` : ''}</div>
        <div class="live-loop-grid">
          <section class="live-loop-card"><strong>Source → design</strong><div>${summary.sourceFiles || 0} indexed files</div><div>${summary.mappings || 0} stable mappings</div><small>${loop.lastImportAt ? `Last import ${esc(loop.lastImportAt)}` : 'No live import yet'}</small></section>
          <section class="live-loop-card"><strong>Design → source</strong><div>${summary.reachableFiles || 0} reachable files</div><div>${summary.historyCount || 0} checkpoints</div><small>${loop.lastExportAt ? `Last export ${esc(loop.lastExportAt)}` : 'No live export yet'}</small></section>
        </div>
        <div class="live-loop-row">
          <label>Loop mode<select data-live-mode><option value="manual" ${loop.mode === 'manual' ? 'selected' : ''}>Manual review</option><option value="source-to-design" ${loop.mode === 'source-to-design' ? 'selected' : ''}>Auto import source</option><option value="design-to-source" ${loop.mode === 'design-to-source' ? 'selected' : ''}>Auto export design</option><option value="bidirectional-auto" ${loop.mode === 'bidirectional-auto' ? 'selected' : ''}>Bidirectional auto</option></select></label>
          <label>Debounce (ms)<input data-live-debounce type="number" min="250" max="5000" step="50" value="${Number(loop.debounceMs) || 750}"></label>
          <label><input data-live-enabled type="checkbox" ${loop.enabled ? 'checked' : ''}> Keep loop running</label>
        </div>
        <div class="live-loop-actions"><button data-live-import>Import source now</button><button data-live-export class="primary">Export design now</button><button data-live-sync>Sync best direction</button></div>
        <p class="live-loop-muted">The loop watches only the opened workspace. When both sides change, it pauses and keeps the source intact so you can review the conflict.</p>
      </main><footer class="live-loop-foot"><span class="live-loop-spacer"></span><button data-live-close>Close</button></footer>
    </div>`;
    overlay.querySelectorAll('[data-live-close]').forEach(button => button.onclick = close);
    const applySettings = async () => {
      const enabled = overlay.querySelector('[data-live-enabled]')?.checked;
      const mode = overlay.querySelector('[data-live-mode]')?.value;
      const debounceMs = Number(overlay.querySelector('[data-live-debounce]')?.value || 750);
      await api.setLiveLoop({ enabled, mode, debounceMs });
    };
    const changeSettings = async () => {
      try { await applySettings(); await render(); }
      catch (error) { await render(error.message || String(error)); }
    };
    overlay.querySelector('[data-live-enabled]')?.addEventListener('change', changeSettings);
    overlay.querySelector('[data-live-mode]')?.addEventListener('change', changeSettings);
    overlay.querySelector('[data-live-debounce]')?.addEventListener('change', changeSettings);
    const action = async (button, fn, label) => {
      if (busy) return;
      busy = true; button.disabled = true; button.textContent = 'Working…';
      try { const result = await fn(); await render(result?.ok === false ? result.message || 'Sync paused for review.' : label); }
      catch (error) { await render(error.message || String(error)); }
      finally { busy = false; }
    };
    overlay.querySelector('[data-live-import]')?.addEventListener('click', event => action(event.currentTarget, () => api.syncNow('source-to-design'), 'Imported source into the visual model.'));
    overlay.querySelector('[data-live-export]')?.addEventListener('click', event => action(event.currentTarget, () => api.syncNow('design-to-source'), 'Exported the visual model to the workspace.'));
    overlay.querySelector('[data-live-sync]')?.addEventListener('click', event => action(event.currentTarget, () => api.syncNow('auto'), 'Completed the best-direction sync.'));
  };
  render();
  overlay.addEventListener('pointerdown', event => { if (event.target === overlay) close(); });
  return overlay;
}

