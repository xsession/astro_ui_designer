import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import {planRuntimeExpression} from '../vscode-extension/lib/preview-literals.mjs';
let ts;try{ts=await import('typescript')}catch{console.log('Runtime plan tests skipped: TypeScript unavailable');process.exit(0)}
function fingerprint(s){let h=0x811c9dc5;for(let i=0;i<s.length;i++){h^=s.charCodeAt(i);h=Math.imul(h,0x01000193)>>>0}return h.toString(16).padStart(8,'0')}
const root=fs.mkdtempSync(path.join(os.tmpdir(),'aud-runtime-plan-'));
try{
  const source='const view = <span title={getTip()}>{translate()}</span>;';fs.writeFileSync(path.join(root,'App.tsx'),source);
  const base={root,relativePath:'App.tsx',baselineFingerprint:fingerprint(source),line:1,column:14,expected:'Hello',nextValue:'Welcome',locale:'en'};
  const plan=await planRuntimeExpression({...base,kind:'text'});
  async function render(value,language,withDocument=true){let calls=0;const context={React:{createElement:(tag,props,...children)=>({tag,props,children})},getTip:()=>'',translate:()=>{calls++;return value}};if(withDocument)context.document={documentElement:{lang:language}};const js=ts.transpileModule(plan.nextSource+'\n;globalThis.viewResult=view;', {compilerOptions:{jsx:ts.JsxEmit.React,target:ts.ScriptTarget.ES2020}}).outputText;vm.runInNewContext(js,context);return {value:context.viewResult.children[0],calls}}
  assert.deepEqual(await render('Hello','en'),{value:'Welcome',calls:1});
  assert.deepEqual(await render('Hello','fr'),{value:'Hello',calls:1});
  assert.deepEqual(await render('Other','en'),{value:'Other',calls:1});
  assert.deepEqual(await render('Hello','en',false),{value:'Hello',calls:1});
  const tooltip=await planRuntimeExpression({...base,kind:'tooltip'});assert.match(tooltip.nextSource,/getTip\(\)/);
  await assert.rejects(()=>planRuntimeExpression({...base,kind:'text',baselineFingerprint:'stale'}),/changed since import/);
  await assert.rejects(()=>planRuntimeExpression({...base,kind:'text',column:1}),/unique JSX/);
  const mixed='const view = <span>prefix {translate()}</span>;';fs.writeFileSync(path.join(root,'App.tsx'),mixed);
  await assert.rejects(()=>planRuntimeExpression({...base,baselineFingerprint:fingerprint(mixed),kind:'text'}),/one dynamic JSX expression/);
  console.log('Persistent runtime plan tests passed');
}finally{fs.rmSync(root,{recursive:true,force:true})}
