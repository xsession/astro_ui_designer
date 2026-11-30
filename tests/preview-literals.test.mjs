import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {findPreviewLiterals,planPreviewLiteral} from '../vscode-extension/lib/preview-literals.mjs';
let available=true;try{await import('typescript')}catch{available=false}
if(!available){console.log('Preview literal tests skipped: TypeScript is unavailable');process.exit(0)}
const root=fs.mkdtempSync(path.join(os.tmpdir(),'aud-literals-'));
try{
  const file=path.join(root,'App.tsx');const source=`import x from "Commands";\nconst item = {label: "Commands", title: "tip"};\nconst node = <Tool label="Commands" title="tip" />;\nconst dynamic = {label: item.label};\n`;
  fs.writeFileSync(file,source);
  const result=await findPreviewLiterals({root,files:['App.tsx','../outside.tsx'],value:'Commands'});
  assert.equal(result.matches.length,2);assert.equal(result.skipped,1);assert.deepEqual(result.matches.map(x=>x.kind),['object-property','jsx-attribute']);
  const jsx=result.matches[1];const plan=await planPreviewLiteral({root,candidate:jsx,value:'Commands',nextValue:'Try "A" & B'});
  assert.ok(plan.nextSource.includes('label="Try &quot;A&quot; &amp; B"'));
  assert.ok(plan.nextSource.includes('{label: "Commands"'));
  const obj=await planPreviewLiteral({root,candidate:result.matches[0],value:'Commands',nextValue:'Next\nline'});
  assert.ok(obj.nextSource.includes('label: "Next\\nline"'));
  fs.writeFileSync(file,source+'// changed\n');
  await assert.rejects(()=>planPreviewLiteral({root,candidate:jsx,value:'Commands',nextValue:'changed'}),/changed since/);
  await assert.rejects(()=>planPreviewLiteral({root,candidate:{...jsx,relativePath:'../outside.tsx'},value:'Commands',nextValue:'changed'}));
  console.log('Preview literal tests passed');
}finally{fs.rmSync(root,{recursive:true,force:true})}
