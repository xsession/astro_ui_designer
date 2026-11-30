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
//   --list-skills  show available skill IDs
//   --skill ID    include a skill (repeat to include more)
//   --log FILE    write a JSONL trace
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';
import { fileURLToPath } from 'node:url';
import { loadAgentContext } from '../../vscode-extension/lib/agent-context.mjs';
import { runAgentLoop, toOpenAiTools, withAgentInstructions } from '../../standalone/js/agent-core.js';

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

export { stripThinking, repairJson, textToolCalls, compactHistory, toOpenAiTools } from '../../standalone/js/agent-core.js';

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

export function runTask(cfg, mcp, tools, messages, task, { onEvent = () => {} } = {}) {
  return runAgentLoop({ chat: m => chat(cfg, m, tools), callTool: (name, args) => mcp.call(name, args), messages, task, maxSteps: cfg.maxSteps, contextChars: cfg.contextChars, noThink: cfg.noThink, onEvent });
}


async function main() {
  const cfg = config;
  const projectRoot = path.dirname(cfg.project);
  const selected = process.argv.flatMap((arg, index) => arg === '--skill' ? [process.argv[index + 1] || ''] : []);
  if (has('--list-skills')) {
    const { catalog } = await loadAgentContext({ projectRoot });
    console.log(catalog.length ? catalog.map(skill => [skill.id, skill.scope, skill.description].filter(Boolean).join('  ')).join('\n') : 'No skills found.');
    return;
  }
  const system = fs.readFileSync(path.join(here, 'prompts', 'system.md'), 'utf8');
  let context = await loadAgentContext({ projectRoot, selected });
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
  const run = task => {
    messages[0] = { role: 'system', content: withAgentInstructions(system, context) };
    for (const notice of context.notices) console.error(notice);
    return runTask(cfg, mcp, tools, messages, task, { onEvent });
  };
  console.log(`Universal UI Designer agent · model ${cfg.model} @ ${cfg.baseUrl} · project ${cfg.project}`);
  try {
    if (cfg.task) { await run(cfg.task); return; }
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout, prompt: 'ui> ' });
    rl.prompt();
    for await (const line of rl) {
      const task = line.trim();
      if (task === 'exit' || task === 'quit') break;
      if (task) {
        try { context = await loadAgentContext({ projectRoot, selected }); await run(task); }
        catch (error) { console.error(`Error: ${error.message}`); }
      }
      rl.prompt();
    }
  } finally { mcp.stop(); log?.end(); }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main().catch(e => { console.error(`Error: ${e.message}`); process.exit(1); });
