#!/usr/bin/env node
// Universal UI Designer — compact MCP server for local LLMs.
//   node integrations/local-llm/mcp/server.mjs --project ./designer-project.json [--init] [--read-only]
// Env: AUD_PROJECT (project file), AUD_MCP_MAX_CHARS (result size cap, default 6000).
import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';
import { createSampleProject, createProject, migrateProject } from '../../../standalone/js/model.js';
import { generateAstroProject } from '../../../standalone/js/astro-exporter.js';
import { exportReact, exportVue, exportSvelte, exportStaticHtml } from '../../../standalone/js/platform-io.js';
import * as ops from './ops.mjs';

const VERSION = '1.0.0';
const BACKUPS = 20;

function arg(name) { const i = process.argv.indexOf(name); return i >= 0 ? process.argv[i + 1] : undefined; }
const projectFile = path.resolve(arg('--project') || process.env.AUD_PROJECT || path.join(process.cwd(), 'designer-project.json'));
const readOnly = process.argv.includes('--read-only');
const projectDir = path.dirname(projectFile);
const backupDir = path.join(projectDir, '.aud-backups');

if (!fs.existsSync(projectFile)) {
  if (process.argv.includes('--init')) { fs.mkdirSync(projectDir, { recursive: true }); fs.writeFileSync(projectFile, JSON.stringify(process.argv.includes('--blank') ? createProject() : createSampleProject(), null, 2) + '\n'); }
}

function load() {
  if (!fs.existsSync(projectFile)) throw new ops.ToolError(`Project file not found: ${projectFile}. Start the server with --init to create one.`);
  return migrateProject(JSON.parse(fs.readFileSync(projectFile, 'utf8')));
}
function backup() {
  if (!fs.existsSync(projectFile)) return;
  fs.mkdirSync(backupDir, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  fs.copyFileSync(projectFile, path.join(backupDir, `${path.basename(projectFile)}.${stamp}.json`));
  const files = fs.readdirSync(backupDir).filter(f => f.startsWith(path.basename(projectFile))).sort();
  for (const old of files.slice(0, Math.max(0, files.length - BACKUPS))) fs.rmSync(path.join(backupDir, old), { force: true });
}
function save(project) {
  if (readOnly) throw new ops.ToolError('Server is read-only (--read-only).');
  backup();
  const tmp = `${projectFile}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(project, null, 2) + '\n', 'utf8');
  fs.renameSync(tmp, projectFile);
}
/** Load → mutate → save atomically; nothing is written if the op throws. */
function write(fn) { const project = load(); const r = fn(project); save(project); return typeof r === 'string' ? r : r.text; }
function undo() {
  const files = fs.existsSync(backupDir) ? fs.readdirSync(backupDir).filter(f => f.startsWith(path.basename(projectFile))).sort() : [];
  const last = files.pop();
  if (!last) throw new ops.ToolError('Nothing to undo (no backups yet).');
  fs.copyFileSync(path.join(backupDir, last), projectFile);
  fs.rmSync(path.join(backupDir, last), { force: true });
  return `restored the project from before the last change (${files.length} older backup${files.length === 1 ? '' : 's'} left)`;
}
function contained(rel) {
  const out = path.resolve(projectDir, String(rel || 'export'));
  if (out !== projectDir && !out.startsWith(projectDir + path.sep)) throw new ops.ToolError('Export directory must be inside the project folder.');
  return out;
}
function exportTo({ target = 'astro', dir = '' } = {}) {
  const project = load(), t = String(target).toLowerCase();
  const out = contained(dir || (t === 'astro' ? 'export-astro' : `export-${t}`));
  let files;
  if (t === 'astro') files = generateAstroProject(project);
  else if (t === 'react') files = { 'DesignerPage.jsx': exportReact(project) };
  else if (t === 'vue') files = { 'DesignerPage.vue': exportVue(project) };
  else if (t === 'svelte') files = { 'DesignerPage.svelte': exportSvelte(project) };
  else if (t === 'html') { const r = exportStaticHtml(project); files = typeof r === 'string' ? { 'index.html': r } : r; }
  else throw new ops.ToolError(`Unknown export target "${target}". Use astro|react|vue|svelte|html.`);
  for (const [rel, content] of Object.entries(files)) { const p = path.join(out, rel); if (!p.startsWith(out)) continue; fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, typeof content === 'string' ? content : Buffer.from(content)); }
  return `exported ${Object.keys(files).length} file${Object.keys(files).length === 1 ? '' : 's'} (${t}) to ${path.relative(projectDir, out) || '.'}/ (inside the project folder)`;
}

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
  { name: 'export', description: 'Write code into a folder inside the project: target=astro|react|vue|svelte|html.', inputSchema: S({ target: { type: 'string', enum: ['astro', 'react', 'vue', 'svelte', 'html'] }, dir: str('relative folder') }) },
  { name: 'undo', description: 'Restore the project from before the last change.', inputSchema: S({}) },
];

export function callTool(name, rawArgs = {}) {
  const args = ops.normalizeArgs(rawArgs);
  switch (name) {
    case 'catalog': return ops.catalog();
    case 'outline': return ops.outline(load(), args);
    case 'inspect': return ops.inspect(load(), args);
    case 'events': return ops.events(load());
    case 'check': return ops.check(load());
    case 'simulate': return ops.simulate(load(), args);
    case 'page': return String(args.op || 'list') === 'list' ? ops.pageOp(load(), args).text : write(p => ops.pageOp(p, args));
    case 'add': return write(p => ops.addNode(p, args));
    case 'update': return write(p => ops.updateNode(p, args));
    case 'remove': return write(p => ops.removeNode(p, args));
    case 'move': return write(p => ops.moveNode(p, args));
    case 'wire': return write(p => ops.wire(p, args));
    case 'variable': return write(p => ops.setVariable(p, args));
    case 'batch': return write(p => ops.batch(p, rawArgs));
    case 'export': return exportTo(args);
    case 'undo': return undo();
    default: throw new ops.ToolError(`Unknown tool "${name}". Tools: ${TOOLS.map(t => t.name).join(', ')}.`);
  }
}

function reply(id, result) { process.stdout.write(JSON.stringify({ jsonrpc: '2.0', id, result }) + '\n'); }
function replyError(id, code, message) { process.stdout.write(JSON.stringify({ jsonrpc: '2.0', id, error: { code, message } }) + '\n'); }

if (import.meta.url === `file://${process.argv[1]}` || process.argv[1]?.endsWith('server.mjs')) {
  const rl = readline.createInterface({ input: process.stdin });
  rl.on('line', lineText => {
    if (!lineText.trim()) return;
    let m; try { m = JSON.parse(lineText); } catch { return replyError(null, -32700, 'Parse error'); }
    if (m.method === 'initialize') return reply(m.id, { protocolVersion: m.params?.protocolVersion || '2025-06-18', capabilities: { tools: {} }, serverInfo: { name: 'universal-ui-designer-local', version: VERSION }, instructions: 'Edit a Universal UI Designer project. Start with catalog and outline. Prefer batch for multi-step edits. Use ids exactly as outline prints them.' });
    if (m.method === 'notifications/initialized' || m.id === undefined) return;
    if (m.method === 'ping') return reply(m.id, {});
    if (m.method === 'tools/list') return reply(m.id, { tools: TOOLS });
    if (m.method === 'tools/call') {
      try { return reply(m.id, { content: [{ type: 'text', text: ops.clip(callTool(m.params?.name, m.params?.arguments || {})) }] }); }
      catch (e) { return reply(m.id, { content: [{ type: 'text', text: `Error: ${e.message}` }], isError: true }); }
    }
    return replyError(m.id, -32601, `Method not found: ${m.method}`);
  });
}
