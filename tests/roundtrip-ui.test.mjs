import assert from 'node:assert/strict';
import fs from 'node:fs';
import { lineDiff } from '../standalone/js/roundtrip-ui.js';
const d=lineDiff('a\nb\nc','a\nB\nc\nd');assert.ok(d.some(x=>x.type==='del'&&x.text==='b'));assert.ok(d.some(x=>x.type==='add'&&x.text==='B'));assert.ok(d.some(x=>x.type==='add'&&x.text==='d'));
const ui=fs.readFileSync('standalone/js/roundtrip-ui.js','utf8');assert.match(ui,/downloadZip/);assert.match(ui,/data-download-all/);assert.match(ui,/verifyExport/);assert.match(ui,/Verify import/);console.log('roundtrip-ui.test.mjs passed');
