// The extension's bundled designer must be identical to standalone/. Edit standalone/ and run
// `npm run sync:designer`; never edit vscode-extension/designer by hand.
import assert from 'node:assert/strict';
import { compareDesignerCopy } from '../scripts/sync_designer_copy.mjs';

const { missing, extra, changed } = compareDesignerCopy();
assert.deepEqual({ missing, extra, changed }, { missing: [], extra: [], changed: [] }, 'vscode-extension/designer differs from standalone. Run: npm run sync:designer');
console.log('designer-copy.test.mjs passed');
