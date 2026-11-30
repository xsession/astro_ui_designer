import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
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
  const conditional='const command = {title: collapsed ? "Expand sidebar" : "Collapse sidebar"};';
  fs.writeFileSync(path.join(root,'conditional.tsx'),conditional);
  const found=await findPreviewLiterals({root,files:['conditional.tsx'],value:'Expand sidebar'});
  assert.equal(found.matches[0].kind,'conditional-branch');
  const branch=await planPreviewLiteral({root,candidate:found.matches[0],value:'Expand sidebar',nextValue:'Open sidebar'});
  assert.ok(branch.nextSource.includes('collapsed ? "Open sidebar" : "Collapse sidebar"'));
  const catalog='{"menu":{"label":"Hello","other":"Hello"}}';
  fs.writeFileSync(path.join(root,'en.json'),catalog);
  const translated=await findPreviewLiterals({root,files:['en.json'],value:'Hello'});
  assert.equal(translated.matches.length,2);assert.equal(translated.matches[0].kind,'json-value');
  const translatedPlan=await planPreviewLiteral({root,candidate:translated.matches[0],value:'Hello',nextValue:'Hello "world"'});
  assert.deepEqual(JSON.parse(translatedPlan.nextSource),{menu:{label:'Hello "world"',other:'Hello'}});
  assert.equal((await findPreviewLiterals({root,files:['en.json'],value:'menu'})).matches.length,0);
  const html=`<style>.x{content:"<h1>Heading</h1>"}</style><!-- <h1>Heading</h1> --><script>const text = "<h1>Heading</h1>";</script><h1 data-example=">">Heading</h1><p><strong>Heading</strong> nested</p>`;
  fs.writeFileSync(path.join(root,'index.html'),html);
  const htmlMatches=await findPreviewLiterals({root,files:['index.html'],value:'Heading'});
  assert.equal(htmlMatches.matches.length,2);assert.ok(htmlMatches.matches.every(x=>x.kind==='html-text'));
  const htmlPlan=await planPreviewLiteral({root,candidate:htmlMatches.matches[0],value:'Heading',nextValue:'Updated <&> Heading'});
  assert.ok(htmlPlan.nextSource.includes('<h1 data-example=">">Updated &lt;&amp;&gt; Heading</h1>'));
  assert.ok(htmlPlan.nextSource.includes('<strong>Heading</strong>'));
  const tips=`<button data-info='title="Zoom in"' title="Zoom in">+</button><button title='Zoom in'>-</button><script>const text = '<button title="Zoom in">';</script>`;
  fs.writeFileSync(path.join(root,'tips.html'),tips);
  const tipMatches=await findPreviewLiterals({root,files:['tips.html'],value:'Zoom in'});assert.equal(tipMatches.matches.length,2);
  const tipPlan=await planPreviewLiteral({root,candidate:tipMatches.matches[1],value:'Zoom in',nextValue:`Zoom 'A' & B`});
  assert.ok(tipPlan.nextSource.includes("title='Zoom &#39;A&#39; &amp; B'"));

  const generated='host.innerHTML = `<section><h3>Studio Tools</h3><button title="Run it">Run</button></section>`;';
  fs.writeFileSync(path.join(root,'ui.js'),generated);
  const generatedMatches=await findPreviewLiterals({root,files:['ui.js'],value:'Studio Tools'});assert.equal(generatedMatches.matches[0].kind,'template-html-text');
  const generatedPlan=await planPreviewLiteral({root,candidate:generatedMatches.matches[0],value:'Studio Tools',nextValue:'Studio `${x}` & tools'});
  const generatedHost={};vm.runInNewContext(generatedPlan.nextSource,{host:generatedHost});assert.ok(generatedHost.innerHTML.includes('Studio `${x}` &amp; tools'));
  const generatedTip=await findPreviewLiterals({root,files:['ui.js'],value:'Run it'});assert.equal(generatedTip.matches[0].kind,'template-html-attribute');
  fs.mkdirSync(path.join(root,'ts'));fs.writeFileSync(path.join(root,'ts','ui.ts'),'');
  await assert.rejects(()=>planPreviewLiteral({root,candidate:generatedMatches.matches[0],value:'Studio Tools',nextValue:'Other'}),/original source/);
  fs.writeFileSync(file,source+'// changed\n');
  await assert.rejects(()=>planPreviewLiteral({root,candidate:jsx,value:'Commands',nextValue:'changed'}),/changed since/);
  await assert.rejects(()=>planPreviewLiteral({root,candidate:{...jsx,relativePath:'../outside.tsx'},value:'Commands',nextValue:'changed'}));
  console.log('Preview literal tests passed');
}finally{fs.rmSync(root,{recursive:true,force:true})}
