// In-app replacements for window.alert / confirm / prompt.
// Toasts are non-blocking; dialogs are themed, keyboard accessible
// (focus trap, Esc = cancel, Enter = submit) and return Promises.

const TOAST_LIMIT = 4;
const KIND_ICONS = { info: 'i', success: '✓', warn: '!', error: '×' };
let toastSeq = 0;

function doc() { return typeof document === 'undefined' ? null : document; }

function layer(id, className) {
  const d = doc(); if (!d) return null;
  let el = d.getElementById(id);
  if (!el) { el = d.createElement('div'); el.id = id; el.className = className; d.body.appendChild(el); }
  return el;
}

function text(value) { return String(value ?? ''); }

/** Classify a free-form message so legacy alert() text gets a sensible tone. */
export function classifyMessage(message = '') {
  const m = text(message);
  if (/\b(fail(ed|ure)?|error|cannot|can't|could not|invalid|unavailable|denied|blocked)\b/i.test(m)) return 'error';
  if (/\b(requires?|select|open .* first|must|no .* found|start .* first)\b/i.test(m)) return 'warn';
  return 'info';
}

/**
 * Show a toast. `action` = { label, run } adds a button (e.g. Undo).
 * Returns a handle with dismiss().
 */
export function notify(kind = 'info', message = '', { action = null, timeout } = {}) {
  const host = layer('toast-layer', 'toast-layer');
  const msg = text(message);
  if (!host) return { dismiss() {}, message: msg };
  host.setAttribute('aria-live', 'polite');
  host.setAttribute('role', 'status');
  const k = KIND_ICONS[kind] ? kind : 'info';
  const el = doc().createElement('div');
  el.className = `toast toast-${k}`;
  el.dataset.toastId = String(++toastSeq);
  const icon = doc().createElement('span'); icon.className = 'toast-icon'; icon.setAttribute('aria-hidden', 'true'); icon.textContent = KIND_ICONS[k];
  const body = doc().createElement('span'); body.className = 'toast-message'; body.textContent = msg;
  el.append(icon, body);
  let timer = 0;
  const dismiss = () => { clearTimeout(timer); el.classList.add('leaving'); setTimeout(() => el.remove(), 160); };
  if (action?.label && typeof action.run === 'function') {
    const btn = doc().createElement('button'); btn.type = 'button'; btn.className = 'toast-action'; btn.textContent = action.label;
    btn.onclick = () => { dismiss(); action.run(); };
    el.appendChild(btn);
  }
  const close = doc().createElement('button'); close.type = 'button'; close.className = 'toast-close'; close.setAttribute('aria-label', 'Dismiss notification'); close.textContent = '×'; close.onclick = dismiss;
  el.appendChild(close);
  host.appendChild(el);
  while (host.children.length > TOAST_LIMIT) host.firstElementChild.remove();
  const ms = timeout ?? (k === 'error' ? 9000 : action ? 7000 : 4200);
  if (ms > 0) {
    timer = setTimeout(dismiss, ms);
    el.addEventListener('pointerenter', () => clearTimeout(timer));
    el.addEventListener('pointerleave', () => { timer = setTimeout(dismiss, 2500); });
  }
  return { dismiss, element: el, message: msg };
}

/** Drop-in for alert(): non-blocking toast with an inferred tone. */
export function uiAlert(message, kind) { return notify(kind || classifyMessage(message), message); }

function focusables(root) {
  return [...root.querySelectorAll('button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])')]
    .filter(el => el.offsetParent !== null || el === doc().activeElement);
}

/**
 * Generic dialog. fields: [{ name, label, value, type:'text'|'textarea'|'select'|'number', options, placeholder, required, hint }]
 * Resolves to the values object, true (no fields), or null when cancelled.
 */
export function uiDialog({ title = '', message = '', fields = [], confirmLabel = 'OK', cancelLabel = 'Cancel', danger = false, validate = null, links = [] } = {}) {
  const d = doc();
  if (!d) return Promise.resolve(fields.length ? null : false);
  const host = layer('dialog-layer', 'dialog-layer');
  const previous = d.activeElement;
  return new Promise(resolve => {
    const backdrop = d.createElement('div');
    backdrop.className = 'modal-backdrop ui-dialog-backdrop';
    const modal = d.createElement('div');
    modal.className = 'modal ui-dialog';
    modal.setAttribute('role', fields.length ? 'dialog' : 'alertdialog');
    modal.setAttribute('aria-modal', 'true');
    const titleId = `ui-dialog-title-${++toastSeq}`;
    modal.setAttribute('aria-labelledby', titleId);
    const head = d.createElement('div'); head.className = 'modal-head';
    const h = d.createElement('span'); h.id = titleId; h.textContent = title || (fields.length ? 'Enter details' : 'Please confirm');
    head.appendChild(h);
    const form = d.createElement('form'); form.className = 'modal-body ui-dialog-body'; form.noValidate = true;
    if (message) { const p = d.createElement('p'); p.className = 'ui-dialog-message'; p.textContent = message; form.appendChild(p); }
    if (links.length) {
      // Links open outside the designer; the host decides how (browser tab, system browser, VS Code).
      const list = d.createElement('p'); list.className = 'ui-dialog-links';
      for (const link of links) { const a = d.createElement('a'); a.href = link.href; a.textContent = link.label; a.target = '_blank'; a.rel = 'noopener noreferrer'; list.appendChild(a); }
      form.appendChild(list);
    }
    const inputs = {};
    const error = d.createElement('div'); error.className = 'ui-dialog-error'; error.setAttribute('role', 'alert');
    for (const f of fields) {
      const row = d.createElement('label'); row.className = 'ui-dialog-field';
      const cap = d.createElement('span'); cap.textContent = f.label || f.name; row.appendChild(cap);
      let input;
      if (f.type === 'select') {
        input = d.createElement('select');
        for (const opt of f.options || []) { const o = d.createElement('option'); const v = typeof opt === 'object' ? opt.value : opt; o.value = v; o.textContent = typeof opt === 'object' ? (opt.label ?? v) : v; if (String(v) === String(f.value ?? '')) o.selected = true; input.appendChild(o); }
      } else if (f.type === 'textarea') {
        input = d.createElement('textarea'); input.rows = f.rows || 6; input.value = text(f.value);
      } else {
        input = d.createElement('input'); input.type = f.type || 'text'; input.value = text(f.value);
      }
      input.name = f.name; if (f.placeholder) input.placeholder = f.placeholder; if (f.required) input.required = true;
      input.setAttribute('autocomplete', 'off'); input.spellcheck = false;
      if (typeof f.browse === 'function') {
        // a path field: the input and a Browse button that fills it
        const line = d.createElement('span'); line.className = 'ui-dialog-path';
        const pick = d.createElement('button'); pick.type = 'button'; pick.textContent = 'Browse…'; pick.dataset.dialogBrowse = '';
        pick.onclick = async (event) => {
          event.preventDefault();
          try { const chosen = await f.browse(input.value); if (chosen) { input.value = chosen; input.dispatchEvent(new Event('input', { bubbles: true })); } }
          catch (problem) { error.textContent = problem?.message || String(problem); }
        };
        line.append(input, pick); row.appendChild(line);
      } else row.appendChild(input);
      if (f.hint) { const hint = d.createElement('small'); hint.textContent = f.hint; row.appendChild(hint); }
      form.appendChild(row);
      inputs[f.name] = input;
    }
    form.appendChild(error);
    const actions = d.createElement('div'); actions.className = 'modal-actions';
    const cancel = d.createElement('button'); cancel.type = 'button'; cancel.textContent = cancelLabel; cancel.dataset.dialogCancel = '';
    const ok = d.createElement('button'); ok.type = 'submit'; ok.textContent = confirmLabel; ok.className = danger ? 'primary danger' : 'primary'; ok.dataset.dialogConfirm = '';
    ok.setAttribute('form', form.id = `ui-dialog-form-${toastSeq}`);
    // cancelLabel: null gives a single-button dialog for plain information.
    if (cancelLabel) actions.append(cancel, ok); else actions.append(ok);
    modal.append(head, form, actions);
    backdrop.appendChild(modal);
    host.appendChild(backdrop);

    const finish = value => {
      d.removeEventListener('keydown', onKey, true);
      backdrop.remove();
      if (previous && typeof previous.focus === 'function' && previous.isConnected) previous.focus();
      resolve(value);
    };
    const collect = () => Object.fromEntries(Object.entries(inputs).map(([k, el]) => [k, el.value]));
    const submit = () => {
      const values = collect();
      for (const f of fields) if (f.required && !text(values[f.name]).trim()) { error.textContent = `${f.label || f.name} is required.`; inputs[f.name].focus(); return; }
      const problem = validate ? validate(values) : '';
      if (problem) { error.textContent = problem; return; }
      finish(fields.length ? values : true);
    };
    form.addEventListener('submit', e => { e.preventDefault(); submit(); });
    cancel.onclick = () => finish(fields.length ? null : false);
    backdrop.addEventListener('pointerdown', e => { if (e.target === backdrop) finish(fields.length ? null : false); });
    const onKey = e => {
      if (!backdrop.isConnected) return;
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); finish(fields.length ? null : false); return; }
      if (e.key === 'Enter' && !fields.length && !e.target.closest?.('button[data-dialog-cancel]')) { e.preventDefault(); e.stopPropagation(); submit(); return; }
      if (e.key === 'Tab') {
        const items = focusables(modal); if (!items.length) return;
        const first = items[0], last = items[items.length - 1];
        if (e.shiftKey && d.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && d.activeElement === last) { e.preventDefault(); first.focus(); }
      }
      e.stopPropagation();
    };
    d.addEventListener('keydown', onKey, true);
    const firstInput = Object.values(inputs)[0];
    setTimeout(() => { (firstInput || (danger ? cancel : ok)).focus(); firstInput?.select?.(); }, 0);
  });
}

/** Drop-in for confirm(): resolves true/false. */
export function uiConfirm(message, { title = 'Please confirm', confirmLabel = 'Continue', danger = false } = {}) {
  return uiDialog({ title, message, confirmLabel, danger });
}

/** Information with a single Close button. `links` = [{ label, href }]. */
export function uiInfo(message, { title = 'Information', closeLabel = 'Close', links = [] } = {}) {
  return uiDialog({ title, message, confirmLabel: closeLabel, cancelLabel: null, links });
}

/** Drop-in for prompt(): resolves the string or null. */
export async function uiPrompt(label, value = '', { title = '', type = 'text', hint = '', required = false, browse = null } = {}) {
  const result = await uiDialog({ title: title || label, fields: [{ name: 'value', label, value, type, hint, required, browse }] });
  return result ? result.value : null;
}

/** Multi-field form; resolves values or null. */
export function uiForm(title, fields, options = {}) {
  return uiDialog({ title, fields, confirmLabel: options.confirmLabel || 'Save', ...options });
}
