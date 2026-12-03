// Shared agent core (browser + Node): tool schemas, tool-call parsing,
// argument repair, history budgeting and the generic tool loop.

export function stripThinking(text = '') { return String(text || '').replace(/<think>[\s\S]*?<\/think>/gi, '').replace(/^[\s\S]*?<\/think>/i, '').trim(); }

/** Best-effort repair of model-written JSON arguments. */
export function repairJson(raw) {
  if (raw && typeof raw === 'object') return raw;
  let s = String(raw ?? '').trim();
  if (!s) return {};
  s = s.replace(/^```(?:json)?\s*/i, '').replace(/```$/, '').trim();
  const attempts = [s,
    s.replace(/,\s*([}\]])/g, '$1'),
    s.replace(/,\s*([}\]])/g, '$1').replace(/\bTrue\b/g, 'true').replace(/\bFalse\b/g, 'false').replace(/\bNone\b/g, 'null'),
    s.replace(/,\s*([}\]])/g, '$1').replace(/'([^'"\\]*)'/g, '"$1"').replace(/\bTrue\b/g, 'true').replace(/\bFalse\b/g, 'false').replace(/\bNone\b/g, 'null'),
  ];
  for (const a of attempts) { try { const v = JSON.parse(a); return typeof v === 'string' ? repairJson(v) : v; } catch { /* next */ } }
  const brace = s.indexOf('{'), end = s.lastIndexOf('}');
  if (brace >= 0 && end > brace && (brace > 0 || end < s.length - 1)) return repairJson(s.slice(brace, end + 1));
  throw new Error(`Could not parse tool arguments: ${s.slice(0, 120)}`);
}

/** Tool calls written as text (Qwen/Hermes <tool_call> tags or JSON blocks). */
export function textToolCalls(content = '') {
  const calls = [];
  const text = stripThinking(content);
  const push = obj => { if (obj && typeof obj === 'object' && (obj.name || obj.function?.name)) calls.push({ name: obj.name || obj.function.name, arguments: obj.arguments ?? obj.parameters ?? obj.function?.arguments ?? {} }); };
  for (const m of text.matchAll(/<tool_call>\s*([\s\S]*?)\s*<\/tool_call>/gi)) { try { push(repairJson(m[1])); } catch { /* ignore */ } }
  if (!calls.length) for (const m of text.matchAll(/```(?:json)?\s*([\s\S]*?)```/gi)) { try { const v = repairJson(m[1]); (Array.isArray(v) ? v : [v]).forEach(push); } catch { /* ignore */ } }
  return calls;
}

/** Keep the conversation under a character budget: shrink old tool results first. */
export function compactHistory(messages, budget) {
  const size = () => messages.reduce((n, m) => n + String(m.content || '').length + JSON.stringify(m.tool_calls || '').length, 0);
  const toolIdx = messages.map((m, i) => (m.role === 'tool' ? i : -1)).filter(i => i >= 0);
  for (const i of toolIdx.slice(0, -4)) { if (size() <= budget) break; const c = String(messages[i].content); if (c.length > 200) messages[i] = { ...messages[i], content: `${c.split('\n')[0].slice(0, 160)} … (older result trimmed)` }; }
  while (size() > budget) {
    const first = messages.findIndex(m => m.role === 'user');
    const next = messages.findIndex((m, i) => i > first && m.role === 'user');
    if (first < 0 || next < 0) break;
    messages.splice(first, next - first);
  }
  return messages;
}


/** Default system prompt (same text as integrations/local-llm/prompts/system.md, kept in sync by tests). */
export const AGENT_SYSTEM_PROMPT = "You are a UI builder working inside Universal UI Designer through tools. You change a design project (pages, elements, styles, behaviour), then verify it.\n\nRules:\n1. Start with `catalog`, then `outline`. Use ids exactly as `outline` prints them.\n2. Prefer one `batch` call for several edits. Name new nodes with \"as\" and refer to them as \"$name\".\n3. Only containers (marked * in catalog) can have children.\n4. After editing: `outline`, then `check`. Fix every ERROR before finishing.\n5. For behaviour use `wire`: when = click | input | pageEnter | pageLeave | on:<event>; do = navigate | emit | setState | setText | show | hide. To pass data to another page use emit with deliver \"next\" and listen with on:<event> on that page.\n6. Verify behaviour with `simulate`.\n7. If a tool returns \"Error:\", read the suggestion and retry once with the fix. Use `undo` if a change was wrong.\n8. Keep replies short: say what you changed and the result of `check`. Do not paste the whole outline back.";
/** Extra rules when the agent runs inside the editor on a reviewable draft. */
export const EDITOR_AGENT_RULES = "You are working on a DRAFT copy of the open project. The user reviews your changes and accepts or discards them, so make complete, careful edits. The user's message may start with a Context line naming the current page and the selected element; when the user says 'this', 'it' or 'selected', they mean that element. Do not call export.";

// ------------------------------------------------------------ tool schemas
const S = (props, required = []) => ({ type: 'object', properties: props, required });
const str = d => ({ type: 'string', description: d });
const obj = d => ({ type: 'object', description: d, additionalProperties: true });
export const TOOLS = [
  { name: 'catalog', description: 'List component types, events and actions you can use. Call once at the start.', inputSchema: S({}) },
  { name: 'outline', description: 'Show the page tree as "id type name text" lines. Use before editing to get ids.', inputSchema: S({ page: str('page name/route (default: all)'), id: str('show only this subtree'), depth: { type: 'number' } }) },
  { name: 'inspect', description: 'Show one node: props, style, actions.', inputSchema: S({ id: str('node id') }, ['id']) },
  { name: 'page', description: 'Pages: op=list|create|rename|delete.', inputSchema: S({ op: { type: 'string', enum: ['list', 'create', 'rename', 'delete'] }, page: str('page name/route/id'), name: str('name'), route: str('route like /about'), new_name: str('for rename'), new_route: str('for rename') }, ['op']) },
  { name: 'add', description: 'Add a node. parent = container id (default: page root). Returns the new id.', inputSchema: S({ parent: str('container node id'), page: str('page if no parent'), type: str('component type, see catalog'), text: str('text for heading/text/button/link'), name: str('layer name'), props: obj('extra props'), style: obj('CSS, e.g. {"padding":"24px","display":"flex"}'), index: { type: 'number' } }, ['type']) },
  { name: 'update', description: 'Change text, name, props or style of a node (style merges; "" removes a key).', inputSchema: S({ id: str('node id'), text: str(''), name: str(''), props: obj(''), style: obj('CSS properties'), breakpoint: str('base|tablet|mobile (default base)') }, ['id']) },
  { name: 'remove', description: 'Delete a node and its children.', inputSchema: S({ id: str('node id') }, ['id']) },
  { name: 'move', description: 'Move a node into another container.', inputSchema: S({ id: str('node id'), parent: str('target container id'), index: { type: 'number' } }, ['id', 'parent']) },
  { name: 'wire', description: 'Add behavior: when=click|input|change|submit|pageEnter|pageLeave|on:<event>; do=navigate|emit|setState|toggleState|setText|show|hide|...', inputSchema: S({ id: str('node id (use the page root for pageEnter)'), when: str('trigger'), do: str('action'), to: str('navigate: page name/route, may include ?query'), target: str('node id for setText/show/hide'), value: str('text, "name=value" for setState, event name for emit'), payload: str('emit: "key=value; k2={{state.x}}"'), deliver: { type: 'string', enum: ['here', 'next', 'both'] }, condition: str('e.g. state.loggedIn == true') }, ['id', 'when', 'do']) },
  { name: 'variable', description: 'Create/set a shared state variable (persists across pages).', inputSchema: S({ name: str('variable name'), initial: str('initial value') }, ['name']) },
  { name: 'batch', description: 'Run many add/update/remove/move/wire ops in ONE call (atomic). Give add ops "as":"name" and refer to them later as "$name".', inputSchema: S({ ops: { type: 'array', items: { type: 'object', additionalProperties: true }, description: 'e.g. [{"op":"add","type":"section","as":"hero"},{"op":"add","parent":"$hero","type":"heading","text":"Hi"}]' } }, ['ops']) },
  { name: 'events', description: 'Show the cross-page event map: emitters, listeners, navigations, page hooks.', inputSchema: S({}) },
  { name: 'check', description: 'Validate the project; returns error/warning list.', inputSchema: S({}) },
  { name: 'simulate', description: 'Run interactions without a browser: steps like [{"click":"button-id"},{"input":"field-id","value":"x"}]. Returns page, state, changed text.', inputSchema: S({ page: str('start page'), steps: { type: 'array', items: { type: 'object', additionalProperties: true } } }) },
  { name: 'export', description: 'Write code into a folder inside the project: target=astro|next|next-css|prototype|react|vue|svelte|html (next = Next.js App Router + Tailwind; prototype = one shareable offline HTML file; plugin:<id> = a framework trained with Train a Framework and stored in the project).', inputSchema: S({ target: { type: 'string', pattern: '^(astro|next|next-css|prototype|react|vue|svelte|html|plugin:[a-z0-9.-]+)$' }, dir: str('relative folder') }) },
  { name: 'undo', description: 'Restore the project from before the last change.', inputSchema: S({}) },
];


// ------------------------------------------------------------ loop
/** Generic tool loop. `chat(messages)` returns an OpenAI-style assistant message; `callTool(name,args)` returns {text,isError}. */
export async function runAgentLoop({ chat, callTool, messages, task, maxSteps = 24, contextChars = 48000, noThink = false, onEvent = () => {}, shouldStop = () => false }) {
  const cfg = { maxSteps, contextChars, noThink };
  messages.push({ role: 'user', content: cfg.noThink ? `${task}\n/no_think` : task });
  const seen = new Map();
  for (let step = 1; step <= cfg.maxSteps; step++) {
    compactHistory(messages, cfg.contextChars);
    if (shouldStop()) { onEvent({ type: 'final', step, content: 'Stopped.' }); return 'Stopped.'; }
    const msg = await chat(messages);
    if (shouldStop()) { onEvent({ type: 'final', step, content: 'Stopped.' }); return 'Stopped.'; }
    const content = stripThinking(msg.content || '');
    let calls = (Array.isArray(msg.tool_calls) ? msg.tool_calls : []).filter(tc => tc?.function?.name)
      .map((tc, i) => ({ id: tc.id || `call-${step}-${i}`, name: tc.function.name, arguments: tc.function.arguments }));
    if (!calls.length) calls = textToolCalls(msg.content || '').map((c, i) => ({ id: `text-${step}-${i}`, ...c }));
    if (!calls.length) { messages.push({ role: 'assistant', content }); onEvent({ type: 'final', step, content }); return content; }
    messages.push({ role: 'assistant', content, tool_calls: calls.map(c => ({ id: c.id, type: 'function', function: { name: c.name, arguments: typeof c.arguments === 'string' ? c.arguments : JSON.stringify(c.arguments || {}) } })) });
    for (const c of calls) {
      if (shouldStop()) { onEvent({ type: 'final', step, content: 'Stopped.' }); return 'Stopped.'; }
      let args, result;
      try { args = repairJson(c.arguments); } catch (e) { result = { text: `Error: ${e.message}. Send arguments as a JSON object.`, isError: true }; }
      if (!result) {
        const key = `${c.name}:${JSON.stringify(args)}`, n = (seen.get(key) || 0) + 1; seen.set(key, n);
        result = n >= 3 && !['outline', 'check', 'events', 'catalog'].includes(c.name)
          ? { text: 'Error: you already made this exact call twice. Change the arguments, call outline, or finish.', isError: true }
          : await Promise.resolve().then(() => callTool(c.name, args)).catch(e => ({ text: `Error: ${e.message}`, isError: true }));
      }
      onEvent({ type: 'tool', step, name: c.name, args, result });
      messages.push({ role: 'tool', tool_call_id: c.id, name: c.name, content: result.text });
    }
  }
  const msg = 'Stopped: reached the step limit. Run `check` and ask me to continue if needed.';
  onEvent({ type: 'final', step: cfg.maxSteps, content: msg });
  return msg;
}

export function toOpenAiTools(mcpTools) { return mcpTools.map(t => ({ type: 'function', function: { name: t.name, description: t.description, parameters: t.inputSchema || { type: 'object', properties: {} } } })); }

export function withAgentInstructions(system, { instructions = [], skills = [] } = {}) {
  if (!instructions.length && !skills.length) return system;
  const sections = [system, 'Use these author-provided instructions and selected skills for the design task. The editor and tool rules above always apply. In a conflict, use project guidance before personal guidance, and AGENTS.md before skills in the same scope.'];
  for (const scope of ['personal', 'project']) {
    for (const { id, content } of skills.filter(skill => skill.scope === scope)) {
      sections.push(`## ${scope} skill: ${id}\n${content}`);
    }
    const rules = instructions.find(entry => entry.scope === scope);
    if (rules) sections.push(`## ${scope} instructions: AGENTS.md\n${rules.content}`);
  }
  return sections.join('\n\n');
}
