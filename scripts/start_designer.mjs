#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
if (args.includes('--help') || args.includes('-h')) {
  console.log('Usage: start_designer [--browser | --desktop] [arguments]\n\n  --browser  Start the local host and open a browser (default).\n  --desktop  Start the Electron desktop app; run npm install first.\n\nRemaining arguments are passed to the selected application.');
  process.exit(0);
}
const mode = args[0] === '--desktop' ? 'desktop' : 'browser';
if (args[0] === '--desktop' || args[0] === '--browser') args.shift();
const entry = mode === 'desktop' ? path.join(root, 'node_modules', 'electron', 'cli.js') : path.join(root, 'launch-designer.mjs');
if (!fs.existsSync(entry)) {
  console.error('Electron is not installed. Run npm install in the project folder, then retry.');
  process.exit(1);
}
const child = spawn(process.execPath, [entry, ...(mode === 'desktop' ? [root] : []), ...args], { cwd: root, stdio: 'inherit' });
child.once('error', error => { console.error(`Could not start the designer: ${error.message}`); process.exitCode = 1; });
child.once('exit', (code, signal) => { process.exitCode = code ?? (signal ? 1 : 0); });
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => { if (!child.killed) child.kill(signal); });
