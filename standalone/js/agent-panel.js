import { AgentDraft, agentDocuments } from './agent-draft.js';
import { AGENT_SYSTEM_PROMPT, EDITOR_AGENT_RULES, TOOLS, runAgentLoop, toOpenAiTools, withAgentInstructions } from './agent-core.js';
import { agentChat, agentContext, agentModels } from './workspace-client.js';

const tools = toOpenAiTools(TOOLS.filter(tool => tool.name !== 'export').map(tool =>
  tool.name === 'undo' ? { ...tool, description: 'Revert the last change in the draft.' } : tool));
const SETTINGS_KEY = 'astro-ui-designer-agent-settings';

function savedSettings() {
  try { return JSON.parse(localStorage.getItem(SETTINGS_KEY)) || {}; } catch { return {}; }
}

export function createAgentPanel({ panel, indicator, getContext, applyProject, renderPreview }) {
  panel.innerHTML = `
    <header class="agent-panel-header">
      <strong id="agent-panel-title">Design Agent</strong>
      <button type="button" data-agent-close aria-label="Close agent panel">×</button>
    </header>
    <div class="agent-panel-scroll">
      <details class="agent-connection">
        <summary>Model connection</summary>
        <label>API base URL <input data-agent-url placeholder="Server default" spellcheck="false"></label>
        <label>Model ID <input data-agent-model placeholder="Server default" list="agent-model-list" spellcheck="false"></label>
        <datalist id="agent-model-list"></datalist>
        <button type="button" data-agent-models>Find models</button>
        <p data-agent-connection-status role="status"></p>
      </details>
      <details class="agent-connection agent-sources">
        <summary>Instructions and skills</summary>
        <p data-agent-source-status role="status"></p>
        <div data-agent-skills></div>
        <button type="button" data-agent-refresh-skills>Refresh</button>
      </details>
      <div class="agent-transcript" role="log" aria-label="Agent conversation"></div>
      <section class="agent-review" aria-label="Draft changes" hidden>
        <strong>Draft changes</strong>
        <p class="agent-stale" role="status" hidden>The project changed during this draft. Discard it before starting a new request.</p>
        <ul data-agent-changes></ul>
        <div class="agent-buttons">
          <button type="button" data-agent-preview>Visual comparison</button>
          <button type="button" data-agent-discard>Discard</button>
          <button type="button" data-agent-apply class="primary">Apply changes</button>
        </div>
      </section>
    </div>
    <form class="agent-composer">
      <label for="agent-prompt" data-agent-context></label>
      <textarea id="agent-prompt" placeholder="Describe a change…" rows="3"></textarea>
      <div class="agent-buttons">
        <span data-agent-status role="status"></span>
        <button type="button" data-agent-stop hidden>Stop</button>
        <button type="submit" data-agent-send class="primary">Send</button>
      </div>
    </form>
  `;
  const find = selector => panel.querySelector(selector);
  const prompt = find('#agent-prompt'), transcript = find('.agent-transcript');
  const review = find('.agent-review'), scroller = find('.agent-panel-scroll');
  const status = find('[data-agent-status]'), changesList = find('[data-agent-changes]');
  const url = find('[data-agent-url]'), model = find('[data-agent-model]');
  const findModels = find('[data-agent-models]');
  const modelStatus = find('[data-agent-connection-status]');
  const sources = find('.agent-sources'), sourceStatus = find('[data-agent-source-status]');
  const skillList = find('[data-agent-skills]');
  const settings = savedSettings();
  url.value = settings.baseUrl || '';
  model.value = settings.model || '';

  let draft = null, changes = [], messages = [], conversationProject = '', busy = null, returnFocus;
  let sourceRoot = '', sourceRevision = 0;
  const selectedSkills = new Set();
  const addMessage = (role, content) => {
    const row = document.createElement('p');
    row.className = `agent-message agent-message-${role}`;
    row.textContent = content;
    transcript.appendChild(row);
    scroller.scrollTop = scroller.scrollHeight;
  };
  const saveSettings = () => {
    const config = { baseUrl: url.value.trim(), model: model.value.trim() };
    try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(config)); } catch {}
    return config;
  };

  async function refreshSources() {
    const revision = ++sourceRevision;
    sourceStatus.textContent = 'Looking for instructions and skills…';
    try {
      const context = await agentContext(sourceRoot);
      if (revision !== sourceRevision) return;
      const { catalog, instructions, projectAttached, maxSkills } = context;
      const available = new Set(catalog.map(skill => skill.id));
      for (const id of selectedSkills) if (!available.has(id)) selectedSkills.delete(id);
      const summaries = instructions.map(entry => `${entry.scope} AGENTS.md`);
      const lines = [summaries.length ? `Using ${summaries.join(' and ')}.` : 'No instruction files found.'];
      if (!projectAttached) lines.push('Open a workspace to use project files.');
      if (catalog.length) lines.push(`Choose up to ${maxSkills} skills.`);
      sourceStatus.textContent = lines.join(' ');
      const controls = catalog.map(({ id, scope, description }) => {
        const label = document.createElement('label');
        const input = document.createElement('input');
        input.type = 'checkbox';
        input.value = id;
        input.checked = selectedSkills.has(id);
        input.onchange = () => {
          if (input.checked) selectedSkills.add(id);
          else selectedSkills.delete(id);
          updateLimits();
        };
        const name = document.createElement('span');
        name.textContent = `${id} · ${scope}`;
        if (description) {
          const detail = document.createElement('small');
          detail.textContent = description;
          name.append(detail);
        }
        label.append(input, name);
        return label;
      });
      function updateLimits() {
        for (const input of skillList.querySelectorAll('input')) {
          input.disabled = !input.checked && selectedSkills.size >= maxSkills;
        }
      }
      skillList.replaceChildren(...controls);
      updateLimits();
    } catch (error) {
      if (revision === sourceRevision) sourceStatus.textContent = error.message;
    }
  }

  function sync() {
    indicator.hidden = !panel.hidden || (!busy && !draft);
    indicator.textContent = busy ? 'Agent working…' : 'Agent draft ready';
    if (panel.hidden) return;
    const { doc, selection, project } = getContext();
    const workspaceRoot = project.workspace?.rootPath || '';
    if (workspaceRoot !== sourceRoot) {
      sourceRoot = workspaceRoot;
      sourceRevision++;
      selectedSkills.clear();
      skillList.replaceChildren();
      if (sources.open) refreshSources();
    }
    const targets = selection.map(node => node.name || node.type).join(', ');
    const context = find('[data-agent-context]');
    context.textContent = targets ? `${doc.name} · ${targets}` : doc.name;
    context.title = context.textContent;
    const stale = draft && !draft.matches(project);
    find('.agent-stale').hidden = !stale;
    find('[data-agent-stop]').hidden = !busy;
    find('[data-agent-send]').disabled = Boolean(busy || stale);
    find('[data-agent-apply]').disabled = Boolean(busy || stale);
    find('[data-agent-discard]').disabled = Boolean(busy);
    find('[data-agent-preview]').disabled = Boolean(busy) || !changes.some(change => change.docId);
    review.hidden = !draft;
  }

  function open() {
    if (panel.hidden) returnFocus = document.activeElement;
    panel.hidden = false;
    sync();
    prompt.focus();
  }

  function close() {
    panel.hidden = true;
    sync();
    const target = returnFocus?.isConnected && returnFocus.getClientRects().length ? returnFocus : document.querySelector('#command-btn');
    target?.focus();
  }

  function updateReview(next) {
    draft = next?.changed ? next : null;
    changes = draft?.diff() || [];
    changesList.replaceChildren();
    for (const change of changes) {
      const row = document.createElement('li');
      row.dataset.changeKind = change.kind;
      const title = document.createElement('strong');
      title.textContent = change.label;
      row.append(title);
      const description = [change.docName, ...change.details].filter(Boolean);
      if (description.length) {
        const detail = document.createElement('span');
        detail.textContent = description.join('\n');
        row.append(detail);
      }
      changesList.append(row);
    }
    sync();
  }

  async function send(event) {
    event.preventDefault();
    const task = prompt.value.trim();
    const { project, doc, selection } = getContext();
    if (!task || busy || (draft && !draft.matches(project))) return;
    const config = saveSettings();
    const documentContext = { pageId: doc.kind === 'page' ? doc.id : undefined, rootId: doc.root.id };
    const proposed = draft ? draft.fork(documentContext) : new AgentDraft(project, documentContext);
    const previous = draft || conversationProject === JSON.stringify(project) ? messages : [];
    const history = previous.slice(1);
    const context = {
      document: { kind: doc.kind, id: doc.id, name: doc.name, route: doc.route, rootId: doc.root.id },
      selection: selection.map(({ id, type, name }) => ({ id, type, name })),
    };
    const controller = new AbortController();
    busy = controller;
    prompt.value = '';
    addMessage('user', task);
    status.textContent = 'Loading instructions…';
    sync();
    try {
      const sources = await agentContext(project.workspace?.rootPath || '', [...selectedSkills], controller.signal);
      const system = withAgentInstructions(`${AGENT_SYSTEM_PROMPT}\n\n${EDITOR_AGENT_RULES}`, sources);
      history.unshift({ role: 'system', content: system });
      for (const notice of sources.notices) addMessage('notice', notice);
      status.textContent = 'Waiting for the model…';
      const reply = await runAgentLoop({
        chat: async messages => (await agentChat({ ...config, tools, messages }, controller.signal)).message,
        callTool: (name, args) => proposed.call(name, args),
        messages: history,
        task: `Context: ${JSON.stringify(context)}\n\n${task}`,
        maxSteps: 16,
        shouldStop: () => controller.signal.aborted,
        onEvent: event => {
          if (event.type === 'tool') status.textContent = `Working · ${event.name} · step ${event.step}`;
        },
      });
      if (!controller.signal.aborted) {
        messages = history;
        conversationProject = JSON.stringify(project);
        addMessage('assistant', reply || (proposed.changed ? 'Draft ready to review.' : 'The model returned no reply.'));
        updateReview(proposed);
      }
    } catch (error) {
      if (!controller.signal.aborted) {
        addMessage('error', error.message);
        if (!prompt.value) prompt.value = task;
      }
    } finally {
      status.textContent = controller.signal.aborted ? 'Stopped.' : '';
      busy = null;
      sync();
    }
  }

  find('.agent-composer').addEventListener('submit', send);
  sources.ontoggle = () => { if (sources.open) refreshSources(); };
  find('[data-agent-refresh-skills]').onclick = refreshSources;
  find('[data-agent-close]').onclick = close;
  find('[data-agent-stop]').onclick = () => busy?.abort();
  find('[data-agent-discard]').onclick = () => {
    if (busy) return;
    updateReview(null);
    messages = [];
    status.textContent = 'Draft discarded.';
    prompt.focus();
  };
  find('[data-agent-apply]').onclick = () => {
    if (busy || !draft) return;
    if (!draft.matches(getContext().project)) return sync();
    const revision = draft;
    updateReview(null);
    try {
      applyProject(revision.project);
      conversationProject = JSON.stringify(getContext().project);
      status.textContent = 'Draft applied.';
    } catch (error) {
      updateReview(revision);
      addMessage('error', error.message);
    }
    prompt.focus();
  };
  find('[data-agent-preview]').onclick = () => {
    if (!draft || busy) return;
    const ids = new Set(changes.map(change => change.docId).filter(Boolean));
    const documents = new Map([...agentDocuments(draft.base), ...agentDocuments(draft.project)]
      .filter(doc => ids.has(doc.id)).map(doc => [doc.id, doc.name]));
    showComparison(draft, documents, renderPreview);
  };
  findModels.onclick = async () => {
    findModels.disabled = true;
    modelStatus.textContent = 'Looking for models…';
    const config = saveSettings();
    try {
      const { models } = await agentModels(config.baseUrl);
      if (config.baseUrl !== url.value.trim()) { modelStatus.textContent = ''; return; }
      find('#agent-model-list').replaceChildren(...models.map(value => {
        const option = document.createElement('option');
        option.value = value;
        return option;
      }));
      if (models.length === 1 && !model.value.trim()) {
        model.value = models[0];
        saveSettings();
      }
      modelStatus.textContent = models.length ? `${models.length} model(s) available.` : 'No models returned.';
    } catch (error) {
      modelStatus.textContent = error.message;
    } finally {
      findModels.disabled = false;
    }
  };
  url.onchange = () => {
    find('#agent-model-list').replaceChildren();
    modelStatus.textContent = '';
    saveSettings();
  };
  model.onchange = saveSettings;
  panel.addEventListener('keydown', event => {
    if (event.key === 'Escape') {
      event.stopPropagation();
      close();
    } else if (event.target === prompt && event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
      event.preventDefault();
      find('.agent-composer').requestSubmit();
    }
  });
  indicator.onclick = open;
  return { open, sync };
}

function showComparison(draft, documents, renderPreview) {
  const dialog = document.createElement('dialog');
  dialog.className = 'agent-visual-dialog';
  dialog.setAttribute('aria-labelledby', 'agent-visual-title');
  dialog.innerHTML = `
    <header class="agent-panel-header">
      <strong id="agent-visual-title">Visual comparison</strong>
      <button type="button" data-agent-visual-close aria-label="Close visual comparison">×</button>
    </header>
    <div class="agent-visual-controls">
      <label>Document <select></select></label>
      <div class="agent-buttons" aria-label="Version">
        <button type="button" data-side="before" aria-pressed="false">Before</button>
        <button type="button" data-side="after" aria-pressed="true">After</button>
      </div>
    </div>
    <div class="agent-visual-stage"><iframe sandbox title="Design preview"></iframe><p hidden></p></div>
  `;
  const select = dialog.querySelector('select'), frame = dialog.querySelector('iframe');
  const notice = dialog.querySelector('.agent-visual-stage p'), buttons = [...dialog.querySelectorAll('[data-side]')];
  const stage = frame.parentElement;
  let side = 'after';
  let width = 0;
  function fit() {
    if (!width) return;
    const scale = Math.min(1, stage.clientWidth / width);
    frame.style.height = `${stage.clientHeight / scale}px`;
    frame.style.transform = `scale(${scale})`;
  }
  function render() {
    const project = side === 'before' ? draft.base : draft.project;
    const doc = agentDocuments(project).find(doc => doc.id === select.value);
    notice.hidden = Boolean(doc);
    frame.hidden = !doc;
    if (!doc) {
      frame.removeAttribute('srcdoc');
      notice.textContent = side === 'before' ? 'This document was added in the draft.' : 'This document was removed in the draft.';
      return;
    }
    const preview = renderPreview(project, doc);
    width = preview.width;
    frame.style.width = `${width}px`;
    frame.srcdoc = preview.html;
    fit();
  }
  for (const [id, name] of documents) {
    const option = document.createElement('option');
    option.value = id;
    option.textContent = name;
    select.append(option);
  }
  for (const button of buttons) {
    button.onclick = () => {
      side = button.dataset.side;
      for (const candidate of buttons) candidate.setAttribute('aria-pressed', String(candidate === button));
      render();
    };
  }
  select.onchange = render;
  const observer = new ResizeObserver(fit);
  dialog.querySelector('[data-agent-visual-close]').onclick = () => dialog.close();
  dialog.addEventListener('close', () => {
    observer.disconnect();
    dialog.remove();
  });
  document.body.append(dialog);
  dialog.showModal();
  observer.observe(stage);
  render();
}
