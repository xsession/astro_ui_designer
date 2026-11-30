import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import {findGeneratedExpressions,instrumentGeneratedTemplates,planGeneratedExpression,eligibleGeneratedSource,sourceHash} from '../vscode-extension/lib/preview-generated.mjs';
let ts;try{ts=await import('typescript')}catch{console.log('Generated preview tests skipped: TypeScript unavailable');process.exit(0)}
const root=fs.mkdtempSync(path.join(os.tmpdir(),'aud-generated-'));
try{
  const source='const output = rows.map(row => `<strong>${row.name}</strong>`).join("");\nhost.innerHTML = rows.map(row => `<button><strong>${row.name}</strong></button>`).join("");';
  fs.writeFileSync(path.join(root,'ui.js'),source);
  const nodes=findGeneratedExpressions(source,'ui.js',ts);assert.equal(nodes.length,1);assert.equal(source.slice(nodes[0].start,nodes[0].end),'row.name');
  const instrumented=instrumentGeneratedTemplates(source,'ui.js',ts),encoded=instrumented.match(/data-aud-source="aud64:([^"]+)"/)[1];
  assert.deepEqual(JSON.parse(Buffer.from(encoded,'base64').toString()),['ui.js',nodes[0].line,nodes[0].column,sourceHash(source),'js-template']);
  assert.equal(eligibleGeneratedSource(root,'/ui.js?x=1',source).relative,'ui.js');assert.equal(eligibleGeneratedSource(root,'/static/ui.js?x=1',source).relative,'ui.js');assert.equal(eligibleGeneratedSource(root,'/ui.js','changed'),null);
  const options={root,relativePath:'ui.js',baselineFingerprint:sourceHash(source),line:nodes[0].line,column:nodes[0].column,expected:'One & Two',nextValue:'Changed <safe>',locale:'en'};
  const plan=await planGeneratedExpression(options);
  function render(value,language){const host={},ctx={host,rows:[{name:value}],document:{documentElement:{lang:language}}};vm.runInNewContext(plan.nextSource,ctx);return host.innerHTML}
  assert.equal(render('One & Two','en'),'<button><strong>Changed &lt;safe&gt;</strong></button>');
  assert.equal(render('Other','en'),'<button><strong>Other</strong></button>');
  assert.equal(render('One & Two','fr'),'<button><strong>One & Two</strong></button>');
  const numericPlan=await planGeneratedExpression({...options,expected:'42',nextValue:'forty-two'});
  const numericHost={};vm.runInNewContext(numericPlan.nextSource,{host:numericHost,rows:[{name:42}],document:{documentElement:{lang:'en'}}});assert.equal(numericHost.innerHTML,'<button><strong>forty-two</strong></button>');
  const unsafe='host.innerHTML = rows.map(row => `<input/>${row.name}</input><strong data-aud-source="existing">${row.name}</strong>`).join("");';
  assert.equal(findGeneratedExpressions(unsafe,'ui.js',ts).length,0);
  await assert.rejects(()=>planGeneratedExpression({...options,baselineFingerprint:'stale'}),/changed since/);
  await assert.rejects(()=>planGeneratedExpression({...options,column:1}),/no longer unique/);
  fs.mkdirSync(path.join(root,'ts'));fs.writeFileSync(path.join(root,'ts','ui.ts'),'');assert.equal(eligibleGeneratedSource(root,'/ui.js',source),null);
  await assert.rejects(()=>planGeneratedExpression(options),/generated from TypeScript/);
  console.log('Generated preview tests passed');
}finally{fs.rmSync(root,{recursive:true,force:true})}
