import assert from 'node:assert/strict';import fs from 'node:fs';import os from 'node:os';import path from 'node:path';
import { inspectSourceAst,buildSyntaxPatchPlan,createRoundTripNodeRuntime,parserAvailability } from '../roundtrip-node.mjs';
const astro=await inspectSourceAst({backend:'astro',source:'<div data-ui-id="hero" class="hero">Hello</div>',relativePath:'src/pages/index.astro'});assert.ok(astro.nodes.some(x=>x.dataUiId==='hero'));assert.ok(astro.parser);
const py=await inspectSourceAst({backend:'tkinter',source:"import tkinter as tk\nroot=tk.Tk()\nlabel=tk.Label(root,text='Hi')",relativePath:'main.py'});assert.ok(py.nodes.some(x=>x.symbolPath==='label'));assert.ok(['python-ast','python-lexical'].includes(py.parser));if(py.astValidated){const pp=await buildSyntaxPatchPlan({backend:'tkinter',source:"import tkinter as tk\nroot=tk.Tk()\nlabel=tk.Label(root,text='Hi')",relativePath:'main.py',sourceIdentity:{symbolPath:'label'},changes:[{id:'t',domain:'text',property:'text',value:'Bye'}]});assert.equal(pp.ok,true);assert.match(pp.plan.nextSource,/text=\"Bye\"/);assert.equal(pp.plan.resolution.strategy,'ast-exact-symbol');}
const lv=await inspectSourceAst({backend:'lvgl',source:'lv_obj_t * label = lv_label_create(parent);',relativePath:'ui.c'});assert.ok(lv.nodes.some(x=>x.symbolPath==='label'));
const avail=await parserAvailability();assert.equal(typeof avail.python,'boolean');assert.equal(typeof avail['@astrojs/compiler-rs'],'boolean');assert.equal(avail.qmlStructural,true);assert.equal(typeof avail.qmlRuntime,'boolean');
if(avail.typescript){
  const source=`type Item = {name: string};
export default function App({items}:{items:Item[]}) {
  return <main><button title="Open menu" onClick={() => items.map(x => x.name)}>Open</button>{items.map(item => <div key={item.name}>{item.name}</div>)}</main>;
}`;
  const inspected=await inspectSourceAst({backend:'react',source,relativePath:'src/App.tsx'});
  assert.equal(inspected.parser,'typescript');
  assert.equal(inspected.astValidated,true);
  assert.equal(inspected.tree[0].tag,'main');
  assert.equal(inspected.tree[0].children[0].attributes.title,'Open menu');
  assert.equal(inspected.tree[0].children[1].tag,'div');
  const button=inspected.nodes.find(node=>node.tag==='button');
  const identity={symbolPath:button.symbolPath,sourceFingerprint:inspected.fingerprint};
  const edit=await buildSyntaxPatchPlan({backend:'react',source,relativePath:'src/App.tsx',sourceIdentity:identity,changes:[{domain:'text',property:'text',value:'Show menu'}]});
  assert.equal(edit.ok,true);
  assert.match(edit.plan.nextSource,/>Show menu<\/button>/);
  assert.match(edit.plan.nextSource,/onClick=\{\(\) => items\.map/);
  const stale=await buildSyntaxPatchPlan({backend:'react',source:'// changed\n'+source,relativePath:'src/App.tsx',sourceIdentity:identity,changes:[{domain:'text',property:'text',value:'Wrong target'}]});
  assert.equal(stale.ok,false);
  assert.match(stale.message,/Reimport/);
  const route=await inspectSourceAst({backend:'react',source:'export default () => <Route element={<Dialog title="Details"><button>Close</button></Dialog>} onClick={() => <Other/>}/>;',relativePath:'src/Routes.tsx'});
  assert.equal(route.tree[0].children[0].tag,'Dialog');
  assert.equal(route.tree[0].children[0].children[0].text,'Close');
  assert.ok(!route.nodes.some(node=>node.tag==='Other'));
  const conditional=await inspectSourceAst({backend:'react',source:'const App=()=> <div className={`ux-app${open ? " active" : ""}`}><span>Review &amp; commit</span>{open && <><div className="view-popover">Menu</div><button className="context-backdrop"/></>}</div>;',relativePath:'src/App.tsx'});
  assert.equal(conditional.tree[0].attributes.className,'ux-app');
  assert.equal(conditional.tree[0].children[0].text,'Review & commit');
  assert.equal(conditional.tree[0].children[1].conditional,true,'JSX inside a conditional fragment must stay conditional');
  assert.equal(conditional.tree[0].children[2].conditional,true);
  const unsafe=await inspectSourceAst({backend:'react',source:'const App=()=> <div className={`prefix${suffix}`}/>;',relativePath:'src/App.tsx'});
  assert.equal(typeof unsafe.tree[0].attributes.className,'object','a potentially concatenated class is not assumed to be static');
}
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'rt-watch-'));fs.mkdirSync(path.join(dir,'src'));fs.writeFileSync(path.join(dir,'src','a.astro'),'<div/>');const rt=createRoundTripNodeRuntime();let start=await rt.handle('roundtrip/watch/start',{},dir);fs.appendFileSync(path.join(dir,'src','a.astro'),'\n<span/>');await new Promise(r=>setTimeout(r,120));let poll=await rt.handle('roundtrip/watch/poll',{after:start.token},dir);assert.ok(poll.events.some(e=>e.relativePath==='src/a.astro'));const before=fs.readFileSync(path.join(dir,'src','a.astro'),'utf8');const fp=(await rt.handle('roundtrip/inspect',{backend:'astro',relativePath:'src/a.astro'},dir)).fingerprint;await rt.handle('roundtrip/apply',{relativePath:'src/a.astro',baselineFingerprint:fp,nextSource:before+'\n<!-- applied -->'},dir);assert.match(fs.readFileSync(path.join(dir,'src','a.astro'),'utf8'),/applied/);await assert.rejects(()=>rt.handle('roundtrip/apply',{relativePath:'src/a.astro',baselineFingerprint:fp,nextSource:'stale'},dir),/Stale source/);rt.dispose();fs.rmSync(dir,{recursive:true,force:true});
// Forced polling fallback (maxInotify=0): hosts with exhausted inotify instances must still get events.
{const pdir=fs.mkdtempSync(path.join(os.tmpdir(),'rt-watch-poll-'));for(let i=0;i<12;i++){const d=path.join(pdir,'d'+String(i).padStart(2,'0'));fs.mkdirSync(d,{recursive:true});fs.writeFileSync(path.join(d,'f.tsx'),'<div/>')}
  const prt=createRoundTripNodeRuntime();const pstart=await prt.handle('roundtrip/watch/start',{maxInotify:0},pdir);assert.equal(pstart.inotifyDirs,0);assert.ok(pstart.pollDirs>=12);
  fs.writeFileSync(path.join(pdir,'d03','f.tsx'),'<div>changed</div>');let pp=await prt.handle('roundtrip/watch/poll',{after:pstart.token},pdir);assert.ok(pp.events.some(e=>e.relativePath==='d03/f.tsx'&&e.event==='change'));
  fs.writeFileSync(path.join(pdir,'d05','new.tsx'),'<p/>');pp=await prt.handle('roundtrip/watch/poll',{after:pp.token},pdir);assert.ok(pp.events.some(e=>e.relativePath==='d05/new.tsx'&&e.event==='create'));
  fs.unlinkSync(path.join(pdir,'d01','f.tsx'));pp=await prt.handle('roundtrip/watch/poll',{after:pp.token},pdir);assert.ok(pp.events.some(e=>e.relativePath==='d01/f.tsx'&&e.event==='delete'));
  pp=await prt.handle('roundtrip/watch/poll',{after:pp.token},pdir);assert.equal(pp.events.length,0,'idle polling must not emit stale events');
  prt.dispose();fs.rmSync(pdir,{recursive:true,force:true});}
console.log('roundtrip-node.test.mjs passed');
