import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import webview from '../lib/webview.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
for (const file of ['package.json', 'extension.js', 'lib/workspace.js', 'lib/agent-provider.mjs', 'lib/agent-context.mjs', 'lib/typescript-compiler.mjs', 'lib/tk-preview.mjs', 'lib/tk-preview.py', 'lib/tk-preview.html', 'designer/index.html', 'designer/js/app.js']) {
  assert.ok(fs.existsSync(path.join(root, file)), `missing ${file}`);
}

const html = webview.designerHtml(root, { asWebviewUri: () => 'https://webview.test/designer' }, { file: file => file });
assert.match(html, /<base href="https:\/\/webview.test\/designer\/">/);
assert.match(html, /<aside id="agent-panel"/);
assert.match(html, /id="artboard"/);
assert.match(html, /acquireVsCodeApi\(\)[\s\S]*<script type="module" src="\.\/js\/app.js"><\/script>/);
console.log('VS Code source package smoke test passed');
