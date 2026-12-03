#!/usr/bin/env node
// Universal UI Designer — compact MCP server for local LLMs.
//   node integrations/local-llm/mcp/server.mjs --project ./designer-project.json [--init] [--read-only]
// Env: AUD_PROJECT (project file), AUD_MCP_MAX_CHARS (result size cap, default 6000).
import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';
import { createSampleProject, createProject, migrateProject } from '../../../standalone/js/model.js';
import { generateAstroProject } from '../../../standalone/js/astro-exporter.js';
import { generateNextProject } from '../../../standalone/js/next-exporter.js';
import { generatePrototypeBundle } from '../../../standalone/js/prototype-bundle.js';
import { generateTrained } from '../../../standalone/js/framework-trainer.js';
import { designerProjectToNeutral } from '../../../standalone/js/roundtrip-conversion.js';
import { exportReact, exportVue, exportSvelte, exportStaticHtml } from '../../../standalone/js/platform-io.js';
import * as ops from './ops.mjs';
import { TOOLS } from '../../../standalone/js/agent-core.js';
export { TOOLS };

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
  else if (t === 'next' || t === 'nextjs') files = generateNextProject(project, { styling: 'tailwind' });
  else if (t === 'next-css') files = generateNextProject(project, { styling: 'css' });
  else if (t === 'prototype') files = { 'index.html': generatePrototypeBundle(project) };
  else if (t.startsWith('plugin:')) { const spec = (project.trainedPlugins || []).find(p => p.id === t.slice(7) || p.id === `learned.${t.slice(7)}`); if (!spec) throw new ops.ToolError(`No trained plugin "${t.slice(7)}" is stored in the project. Stored: ${(project.trainedPlugins || []).map(p => p.id.replace(/^learned\./, '')).join(', ') || 'none'}.`); files = generateTrained(designerProjectToNeutral(project), spec).files; }
  else if (t === 'react') files = { 'DesignerPage.jsx': exportReact(project) };
  else if (t === 'vue') files = { 'DesignerPage.vue': exportVue(project) };
  else if (t === 'svelte') files = { 'DesignerPage.svelte': exportSvelte(project) };
  else if (t === 'html') { const r = exportStaticHtml(project); files = typeof r === 'string' ? { 'index.html': r } : r; }
  else throw new ops.ToolError(`Unknown export target "${target}". Use astro|next|next-css|prototype|react|vue|svelte|html|plugin:<trained plugin id>.`);
  for (const [rel, content] of Object.entries(files)) { const p = path.join(out, rel); if (!p.startsWith(out)) continue; fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, typeof content === 'string' ? content : Buffer.from(content)); }
  return `exported ${Object.keys(files).length} file${Object.keys(files).length === 1 ? '' : 's'} (${t}) to ${path.relative(projectDir, out) || '.'}/ (inside the project folder)`;
}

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
