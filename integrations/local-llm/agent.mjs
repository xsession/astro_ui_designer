#!/usr/bin/env node
// Universal UI Designer — local agent runner (no dependencies).
// Connects an OpenAI-compatible chat endpoint (LM Studio, Ollama, llama.cpp,
// vLLM, …) to the compact MCP server and runs a tool loop.
//
//   node integrations/local-llm/agent.mjs --project ./designer-project.json --task "Add a pricing page"
//   node integrations/local-llm/agent.mjs --project ./designer-project.json          # interactive
//
// Env / flags:
//   LLM_BASE_URL  --base-url   default http://127.0.0.1:1234/v1 (LM Studio). Ollama: http://127.0.0.1:11434/v1
//   LLM_MODEL     --model      default qwen3.8-27b
//   LLM_API_KEY                optional bearer token
//   --max-steps N (default 24)  --temperature T (default 0.3)  --max-tokens N (default 2048)
//   --context-chars N (default 48000)  history budget in characters
//   --no-think    append "/no_think" to user turns (only for models that support that switch)
//   --log FILE    write a JSONL trace
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const flag = (name, fallback) => { const i = process.argv.indexOf(name); return i >= 0 ? process.argv[i + 1] : fallback; };
const has = name => process.argv.includes(name);

export const config = {
  baseUrl: (flag('--base-url', process.env.LLM_BASE_URL || 'http://127.0.0.1:1234/v1')).replace(/\/+$/, ''),
  model: flag('--model', process.env.LLM_MODEL || 'qwen3.8-27b'),
  apiKey: process.env.LLM_API_KEY || '',
  project: path.resolve(flag('--project', process.env.AUD_PROJECT || 'designer-project.json')),
  task: flag('--task', ''),
  maxSteps: Number(flag('--max-steps', 24)),
  temperature: Number(flag('--temperature', 0.3)),
  maxTokens: Number(flag('--max-tokens', 2048)),
  contextChars: Number(flag('--context-chars', 48000)),
  noThink: has('--no-think'),
  log: flag('--log', ''),
  quiet: has('--quiet'),
};

// ------------------------------------------------------------ text helpers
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
  while (size() > budget && messages.length > 6) {
    const cut = messages.findIndex((m, i) => i > 1 && m.role === 'user');
    const next = messages.findIndex((m, i) => i > cut && m.role === 'user');
    if (cut < 0 || next < 0) break;
    messages.splice(cut, next - cut, { role: 'user', content: '(earlier steps removed to save context)' });
  }
  return messages;
}

// ------------------------------------------------------------ MCP client
export class McpClient {
  constructor(args) { this.args = args; this.id = 0; this.pending = new Map(); this.buf = ''; }
  start() {
    this.proc = spawn(process.execPath, this.args, { stdio: ['pipe', 'pipe', 'inherit'] });
    this.proc.stdout.on('data', d => { this.buf += d; let i; while ((i = this.buf.indexOf('\n')) >= 0) { const line = this.buf.slice(0, i); this.buf = this.buf.slice(i + 1); if (!line.trim()) continue; let m; try { m = JSON.parse(line); } catch { continue; } const p = this.pending.get(m.id); if (p) { this.pending.delete(m.id); m.error ? p.reject(new Error(m.error.message)) : p.resolve(m.result); } } });
    return this.request('initialize', { protocolVersion: '2025-06-18', clientInfo: { name: 'aud-local-agent', version: '1.0.0' } }).then(r => { this.notify('notifications/initialized'); return r; });
  }
  request(method, params = {}) { const id = ++this.id; this.proc.stdin.write(JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n'); return new Promise((resolve, reject) => this.pending.set(id, { resolve, reject })); }
  notify(method, params = {}) { this.proc.stdin.write(JSON.stringify({ jsonrpc: '2.0', method, params }) + '\n'); }
  async tools() { return (await this.request('tools/list')).tools; }
  async call(name, args) { const r = await this.request('tools/call', { name, arguments: args }); return { text: (r.content || []).map(c => c.text || '').join('\n'), isError: Boolean(r.isError) }; }
  stop() { try { this.proc.kill(); } catch { /* gone */ } }
}

// ------------------------------------------------------------ agent loop
export async function chat(cfg, messages, tools) {
  const res = await fetch(`${cfg.baseUrl}/chat/completions`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(cfg.apiKey ? { Authorization: `Bearer ${cfg.apiKey}` } : {}) },
    body: JSON.stringify({ model: cfg.model, messages, tools, tool_choice: 'auto', temperature: cfg.temperature, max_tokens: cfg.maxTokens, stream: false }),
  });
  if (!res.ok) throw new Error(`LLM server ${res.status}: ${(await res.text()).slice(0, 300)}`);
  const data = await res.json();
  return data.choices?.[0]?.message || { role: 'assistant', content: '' };
}

export async function runTask(cfg, mcp, tools, messages, task, { onEvent = () => {} } = {}) {
  messages.push({ role: 'user', content: cfg.noThink ? `${task}\n/no_think` : task });
  const seen = new Map();
  for (let step = 1; step <= cfg.maxSteps; step++) {
    compactHistory(messages, cfg.contextChars);
    const msg = await chat(cfg, messages, tools);
    const content = stripThinking(msg.content || '');
    let calls = (msg.tool_calls || []).map(tc => ({ id: tc.id, name: tc.function?.name, arguments: tc.function?.arguments }));
    if (!calls.length) calls = textToolCalls(msg.content || '').map((c, i) => ({ id: `text-${step}-${i}`, ...c }));
    if (!calls.length) { messages.push({ role: 'assistant', content }); onEvent({ type: 'final', step, content }); return content; }
    messages.push({ role: 'assistant', content, tool_calls: calls.map(c => ({ id: c.id || `call-${step}`, type: 'function', function: { name: c.name, arguments: typeof c.arguments === 'string' ? c.arguments : JSON.stringify(c.arguments || {}) } })) });
    for (const c of calls) {
      let args, result;
      try { args = repairJson(c.arguments); } catch (e) { result = { text: `Error: ${e.message}. Send arguments as a JSON object.`, isError: true }; }
      if (!result) {
        const key = `${c.name}:${JSON.stringify(args)}`, n = (seen.get(key) || 0) + 1; seen.set(key, n);
        result = n >= 3 && !['outline', 'check', 'events', 'catalog'].includes(c.name)
          ? { text: 'Error: you already made this exact call twice. Change the arguments, call outline, or finish.', isError: true }
          : await mcp.call(c.name, args).catch(e => ({ text: `Error: ${e.message}`, isError: true }));
      }
      onEvent({ type: 'tool', step, name: c.name, args, result });
      messages.push({ role: 'tool', tool_call_id: c.id || `call-${step}`, name: c.name, content: result.text });
    }
  }
  const msg = 'Stopped: reached the step limit. Run `check` and ask me to continue if needed.';
  onEvent({ type: 'final', step: cfg.maxSteps, content: msg });
  return msg;
}

export function toOpenAiTools(mcpTools) { return mcpTools.map(t => ({ type: 'function', function: { name: t.name, description: t.description, parameters: t.inputSchema || { type: 'object', properties: {} } } })); }

async function main() {
  const cfg = config;
  const system = fs.readFileSync(path.join(here, 'prompts', 'system.md'), 'utf8');
  const mcp = new McpClient([path.join(here, 'mcp', 'server.mjs'), '--project', cfg.project, '--init']);
  await mcp.start();
  const tools = toOpenAiTools(await mcp.tools());
  const messages = [{ role: 'system', content: system }];
  const log = cfg.log ? fs.createWriteStream(cfg.log, { flags: 'a' }) : null;
  const onEvent = e => {
    log?.write(JSON.stringify({ at: new Date().toISOString(), ...e }) + '\n');
    if (cfg.quiet) return;
    if (e.type === 'tool') console.log(`  · ${e.name} ${JSON.stringify(e.args).slice(0, 100)}\n    ${e.result.isError ? '✗' : '✓'} ${e.result.text.split('\n')[0].slice(0, 140)}`);
    if (e.type === 'final') console.log(`\n${e.content}\n`);
  };
  console.log(`Universal UI Designer agent · model ${cfg.model} @ ${cfg.baseUrl} · project ${cfg.project}`);
  try {
    if (cfg.task) { await runTask(cfg, mcp, tools, messages, cfg.task, { onEvent }); return; }
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout, prompt: 'ui> ' });
    rl.prompt();
    for await (const line of rl) { const t = line.trim(); if (t === 'exit' || t === 'quit') break; if (t) await runTask(cfg, mcp, tools, messages, t, { onEvent }).catch(e => console.error(`Error: ${e.message}`)); rl.prompt(); }
  } finally { mcp.stop(); log?.end(); }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main().catch(e => { console.error(`Error: ${e.message}`); process.exit(1); });
