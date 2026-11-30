import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createProject, createNode, allNodes } from '../standalone/js/model.js';
import { AgentDraft } from '../standalone/js/agent-draft.js';
import { AGENT_SYSTEM_PROMPT, runAgentLoop } from '../standalone/js/agent-core.js';
import { loadAgentContext } from '../vscode-extension/lib/agent-context.mjs';
import * as ops from '../integrations/local-llm/mcp/ops.mjs';
import { repairJson, textToolCalls, stripThinking, compactHistory, toOpenAiTools } from '../integrations/local-llm/agent.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

// ---------------------------------------------------------------- ops
const p = createProject();
assert.match(ops.catalog(), /button\(text/);
assert.throws(() => ops.addNode(p, { type: 'buton' }), /Closest: button/);
assert.throws(() => ops.addNode(p, { type: 'text', parent: 'nope' }), /Unknown node "nope"/);
const added = ops.addNode(p, { component: 'h1', text: 'Hi', props: '{"level":"1"}', style: 'padding: 8px; font-size: 20px' });
const h = allNodes(p.pages[0].root).find(n => n.id === added.id);
assert.equal(h.type, 'heading', 'h1 alias maps to heading');
assert.equal(h.style.base.fontSize, '20px', 'css text style with kebab keys');
assert.throws(() => ops.addNode(p, { parent: added.id, type: 'text' }), /cannot contain children/);
ops.updateNode(p, { node_id: added.id, text: 'Hello', style: { color: 'red' } });
assert.equal(h.props.text, 'Hello');
assert.equal(h.style.base.color, 'red');

// batch is atomic and supports $refs
const before = JSON.stringify(p);
const clone = JSON.parse(before);
assert.throws(() => ops.batch(clone, { ops: [{ op: 'add', type: 'section', as: 's' }, { op: 'add', parent: '$s', type: 'nope' }] }), /op 2 \(add\) failed/);
const okBatch = ops.batch(p, { ops: [{ op: 'add', type: 'section', as: 's' }, { op: 'add', parent: '$s', type: 'button', text: 'Go', as: 'b' }] });
assert.match(okBatch.text, /refs: \$s=section-.* \$b=button-/);

// wire: navigate by page name with query, emit, pageEnter alias, validation
ops.pageOp(p, { op: 'create', name: 'Cart', route: 'cart' });
const btn = allNodes(p.pages[0].root).find(n => n.type === 'button');
ops.wire(p, { id: btn.id, when: 'click', do: 'emit', value: 'Added Item', payload: { sku: 'A1' }, deliver: 'next' });
ops.wire(p, { id: btn.id, when: 'click', do: 'navigate', to: 'Cart?from=home' });
const cartRoot = p.pages[1].root;
const line = ops.addNode(p, { parent: cartRoot.id, type: 'text', text: '-' }).id;
ops.wire(p, { id: cartRoot.id, when: 'on:Added Item', do: 'setText', target: line, value: '{{event.sku}} via {{query.from}}' });
ops.wire(p, { id: cartRoot.id, when: 'load', do: 'setState', value: 'seen=yes' });
assert.equal(btn.actions[0].value, 'Added-Item', 'event names are normalized');
assert.equal(btn.actions[1].target, p.pages[1].id, 'navigate stores the page id');
assert.equal(cartRoot.actions[1].event, 'pageEnter', '"load" alias → pageEnter');
assert.throws(() => ops.wire(p, { id: btn.id, when: 'click', do: 'setState', value: 'x' }), /name=value/);
assert.throws(() => ops.wire(p, { id: btn.id, when: 'tap', do: 'navigate' }), /Unknown "when"/);
const sim = ops.simulate(p, { steps: [{ click: btn.id }] });
assert.match(sim, /now on Cart/);
assert.match(sim, /A1 via home/);
assert.match(ops.events(p), /event "Added-Item": emitted by Home/);
assert.doesNotMatch(ops.check(p), /ERROR ACT03/, 'navigate-by-page targets are valid');
assert.match(ops.outline(p, { page: 'Cart' }), /# page Cart route=\/cart/);
assert.ok(ops.clip('x'.repeat(10), 5).includes('more chars'));

// ---------------------------------------------------------------- agent helpers
assert.deepEqual(repairJson('```json\n{"a":1,}\n```'), { a: 1 });
assert.deepEqual(repairJson("{'op':'list'}"), { op: 'list' });
assert.deepEqual(repairJson('{"x": True, "y": None}'), { x: true, y: null });
assert.deepEqual(repairJson('"{\\"a\\":2}"'), { a: 2 }, 'double-encoded arguments');
assert.equal(stripThinking('<think>secret plan</think>Done.'), 'Done.');
assert.deepEqual(textToolCalls('<think>x</think><tool_call>{"name":"outline","arguments":{"page":"Home"}}</tool_call>'), [{ name: 'outline', arguments: { page: 'Home' } }]);
assert.equal(textToolCalls('```json\n{"name":"check","arguments":{}}\n```')[0].name, 'check');
const hist = [{ role: 'system', content: 's' }, { role: 'user', content: 'u' }, ...Array.from({ length: 12 }, (_, i) => ({ role: 'tool', content: `line${i}\n${'z'.repeat(2000)}` }))];
compactHistory(hist, 12000);
assert.ok(hist.filter(m => /trimmed/.test(m.content)).length >= 4, 'old tool results are trimmed first');
assert.equal(toOpenAiTools([{ name: 'a', description: 'd', inputSchema: { type: 'object', properties: {} } }])[0].function.name, 'a');
assert.equal(AGENT_SYSTEM_PROMPT, fs.readFileSync(path.join(root, 'integrations/local-llm/prompts/system.md'), 'utf8').trim());
const multipleTurns = [
  { role: 'system', content: 'system' },
  { role: 'user', content: 'x'.repeat(100) },
  { role: 'user', content: 'y'.repeat(100) },
  { role: 'user', content: 'latest' },
];
compactHistory(multipleTurns, 24);
assert.deepEqual(multipleTurns.map(message => message.content), ['system', 'latest']);

// The in-editor tool loop only works on a copy and cancels before executing a late reply.
const draftBase = JSON.stringify(p);
const draft = new AgentDraft(p, { pageId: p.pages[1].id });
assert.match(draft.call('outline').text, /^# page Cart/);
assert.equal(draft.call('batch', { ops: [{ op: 'add', type: 'heading', text: 'Draft only' }] }).isError, false);
assert.ok(draft.diff().some(change => change.docId === p.pages[1].id && change.details.includes('Draft only')));
assert.equal(draft.call('batch', { ops: [{ op: 'add', type: 'button' }, { op: 'add', type: 'invalid' }] }).isError, true);
assert.equal(draft.call('export').isError, true);
assert.equal(draft.call('undo').isError, false, 'failed calls do not pop earlier successful changes');
assert.equal(draft.changed, false);
assert.equal(JSON.stringify(p), draftBase);

const componentRoot = createNode('section');
const componentProject = { ...p, components: [{ id: 'component', name: 'Widget', root: componentRoot }] };
const componentDraft = new AgentDraft(componentProject, { rootId: componentRoot.id });
assert.match(componentDraft.call('outline').text, new RegExp(componentRoot.id));
assert.equal(componentDraft.call('add', { type: 'text', text: 'Component draft' }).isError, false);
assert.ok(componentDraft.diff().some(change => change.docId === 'component'));
assert.equal(componentDraft.matches({ ...componentProject, name: 'Changed elsewhere' }), false);
const workspaceDraft = new AgentDraft({ ...p, workspace: { rootPath: '/workspace' } });
assert.ok(workspaceDraft.matches({ ...p, workspace: { rootPath: '/workspace', roundTrip: { watcher: { token: 1 } } } }));
assert.equal(workspaceDraft.matches({ ...p, workspace: { rootPath: '/other' } }), false);
assert.equal(componentDraft.call('add', { type: 'rawSvg', props: { markup: '<svg></svg>' } }).isError, true);

let stopped = false, toolInvoked = false;
await runAgentLoop({
  chat: async () => { stopped = true; return { tool_calls: [{ function: { name: 'add', arguments: '{}' } }] }; },
  callTool: () => { toolInvoked = true; },
  messages: [], task: 'Add an item', shouldStop: () => stopped,
});
assert.equal(toolInvoked, false, 'a reply that arrives after stopping executes no tools');

// ---------------------------------------------------------------- agent ↔ mock LLM ↔ MCP server
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'aud-llm-'));
const projectFile = path.join(dir, 'designer-project.json');
fs.writeFileSync(projectFile, JSON.stringify(createProject(), null, 2));
const personal = path.join(dir, 'personal');
const env = { ...process.env, AUD_AGENT_HOME: personal };
const writeSkill = (root, id, source) => {
  const folder = path.join(root, id);
  fs.mkdirSync(folder, { recursive: true });
  fs.writeFileSync(path.join(folder, 'SKILL.md'), source);
};
writeSkill(path.join(personal, 'skills'), 'tone', '---\ndescription: "A personal skill"\n---\nPersonal tone guidance.');
writeSkill(path.join(personal, 'skills'), 'brand', 'Private default brand.');
writeSkill(path.join(dir, '.agents', 'skills'), 'brand', '---\ndescription: >-\n  Project brand\n  guidance\n---\nUse the project brand.');
writeSkill(path.join(dir, '.agents', 'skills'), 'unselected', 'UNSELECTED BODY');
writeSkill(path.join(dir, '.agents', 'skills'), 'long', 'x'.repeat(5000));
fs.writeFileSync(path.join(dir, 'AGENTS.md'), 'Project instructions.');
fs.writeFileSync(path.join(personal, 'AGENTS.md'), 'Personal instructions.');
const loaded = await loadAgentContext({ projectRoot: dir, selected: ['brand', 'tone'], env });
assert.deepEqual(loaded.instructions.map(item => item.content), ['Personal instructions.', 'Project instructions.']);
assert.deepEqual(loaded.skills.map(item => item.content), ['Personal tone guidance.', 'Use the project brand.']);
assert.deepEqual(loaded.catalog.find(item => item.id === 'brand'), { id: 'brand', description: 'Project brand guidance', scope: 'project' });
assert.equal((await loadAgentContext({ env })).catalog.find(item => item.id === 'brand').scope, 'personal');
const long = await loadAgentContext({ projectRoot: dir, selected: ['long'], env });
assert.equal(long.skills[0].content.length, 4000);
assert.match(long.notices[0], /shortened/);
await assert.rejects(loadAgentContext({ projectRoot: dir, selected: ['../brand'], env }), /folder names/);
await assert.rejects(loadAgentContext({ projectRoot: dir, selected: ['missing'], env }), /unavailable/);

const requests = [];
const script = [
  () => ({ tool_calls: [{ id: 'c1', type: 'function', function: { name: 'outline', arguments: '{}' } }] }),
  () => ({ content: '<think>I will add a heading.</think>\n<tool_call>{"name":"batch","arguments":{"ops":[{"op":"add","type":"heading","text":"Hello local model",},]}}</tool_call>' }),
  () => ({ tool_calls: [{ id: 'c3', type: 'function', function: { name: 'page', arguments: "{'op':'create','name':'About','route':'/about'}" } }] }),
  () => ({ tool_calls: [{ id: 'c4', type: 'function', function: { name: 'check', arguments: '' } }] }),
  () => ({ content: '<think>done</think>Added the heading and an About page. check: 0 errors.' }),
];
const server = http.createServer(async (req, res) => {
  let body = ''; for await (const c of req) body += c;
  const data = JSON.parse(body); requests.push(data);
  const msg = script[Math.min(requests.length - 1, script.length - 1)]();
  res.writeHead(200, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify({ choices: [{ message: { role: 'assistant', content: msg.content || '', tool_calls: msg.tool_calls } }] }));
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const baseUrl = `http://127.0.0.1:${server.address().port}/v1`;
const out = await new Promise((resolve, reject) => {
  const child = spawn(process.execPath, [path.join(root, 'integrations/local-llm/agent.mjs'), '--project', projectFile, '--base-url', baseUrl, '--model', 'qwen3.8-27b', '--skill', 'brand', '--skill', 'tone', '--task', 'Add a heading and an About page'], { env, stdio: ['ignore', 'pipe', 'pipe'] });
  let text = ''; child.stdout.on('data', d => text += d); child.stderr.on('data', d => text += d);
  const timer = setTimeout(() => { child.kill(); reject(new Error(`agent timed out:\n${text}`)); }, 30000);
  child.on('exit', code => { clearTimeout(timer); code === 0 ? resolve(text) : reject(new Error(`agent exited ${code}:\n${text}`)); });
});
server.close();
const saved = JSON.parse(fs.readFileSync(projectFile, 'utf8'));
assert.equal(requests.length, 5, 'one LLM request per step');
assert.equal(requests[0].model, 'qwen3.8-27b');
const system = requests[0].messages[0].content;
for (const phrase of ['Project instructions.', 'Personal instructions.', 'Use the project brand.', 'Personal tone guidance.']) {
  assert.ok(system.includes(phrase), `system prompt includes ${phrase}`);
}
assert.doesNotMatch(system, /UNSELECTED BODY|Private default brand/);
assert.equal(requests[0].tools.length, 16, 'all compact tools offered');
assert.ok(JSON.stringify(requests[0].tools).length < 7000, 'tool schemas stay compact');
assert.ok(allNodes(saved.pages[0].root).some(n => n.props?.text === 'Hello local model'), 'text-encoded tool call with trailing commas was executed');
assert.ok(saved.pages.some(p => p.route === '/about'), 'single-quoted arguments were repaired');
assert.ok(!requests.slice(1).some(r => r.messages.some(m => m.role === 'assistant' && /<think>/.test(m.content || ''))), 'reasoning is not sent back to the model');
assert.ok(requests.at(-1).messages.some(m => m.role === 'tool' && /errors/.test(m.content)), 'tool results go back to the model');
assert.match(out, /Added the heading and an About page/);
fs.rmSync(dir, { recursive: true, force: true });

console.log('local-llm.test.mjs passed');
