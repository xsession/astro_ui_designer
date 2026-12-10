// The VS Code extension ships its own copy of the designer (vscode-extension/designer),
// because a packaged extension cannot reach files outside its folder.
//
//   node scripts/sync_designer_copy.mjs          copy standalone/ over the extension's copy
//   node scripts/sync_designer_copy.mjs --check  exit 1 when the two differ (used by the tests)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const source = path.join(root, 'standalone');
const copy = path.join(root, 'vscode-extension', 'designer');
const IGNORED = new Set(['__pycache__', '.DS_Store']);

function listFiles(dir, base = dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (IGNORED.has(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) listFiles(full, base, out);
    else out.push(path.relative(base, full).split(path.sep).join('/'));
  }
  return out.sort();
}

/** Returns the differences as { missing, extra, changed } lists of relative paths. */
export function compareDesignerCopy() {
  const sourceFiles = listFiles(source), copyFiles = new Set(listFiles(copy));
  const missing = [], changed = [];
  for (const file of sourceFiles) {
    if (!copyFiles.has(file)) { missing.push(file); continue; }
    copyFiles.delete(file);
    if (!fs.readFileSync(path.join(source, file)).equals(fs.readFileSync(path.join(copy, file)))) changed.push(file);
  }
  return { missing, extra: [...copyFiles], changed };
}

export function syncDesignerCopy() {
  const { missing, extra, changed } = compareDesignerCopy();
  for (const file of [...missing, ...changed]) {
    fs.mkdirSync(path.dirname(path.join(copy, file)), { recursive: true });
    fs.copyFileSync(path.join(source, file), path.join(copy, file));
  }
  for (const file of extra) fs.rmSync(path.join(copy, file), { force: true });
  return { copied: missing.length + changed.length, removed: extra.length };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (process.argv.includes('--check')) {
    const { missing, extra, changed } = compareDesignerCopy();
    const total = missing.length + extra.length + changed.length;
    if (total) {
      for (const [label, files] of [['missing', missing], ['extra', extra], ['changed', changed]]) for (const file of files) console.error(`${label}: ${file}`);
      console.error(`vscode-extension/designer differs from standalone in ${total} file(s). Run: npm run sync:designer`);
      process.exit(1);
    }
    console.log('vscode-extension/designer matches standalone.');
  } else {
    const { copied, removed } = syncDesignerCopy();
    console.log(`Designer copy synced: ${copied} file(s) copied, ${removed} removed.`);
  }
}
