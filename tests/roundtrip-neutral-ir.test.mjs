import assert from 'node:assert/strict';
import { parseMarkupNeutral,parseTkinterNeutral,parseNiceGuiNeutral,parseLvglNeutral,generateNeutralBackend,importSourceToNeutral,importFilesToNeutral } from '../standalone/js/roundtrip-neutral-ir.js';
const html='<div data-ui-id="hero" class="hero"><h1>Hello</h1><button>Go</button></div><style>.hero{color:red;width:120px}</style>';
const doc=parseMarkupNeutral(html,{backend:'astro',filename:'index.astro'});assert.equal(doc.root.children[0].source.nodeId,'hero');assert.equal(doc.root.children[0].style.color,'red');assert.equal(doc.root.children[0].children[0].text,'Hello');
for(const backend of ['astro','vue','svelte','vanilla-js','vanilla-ts']){
  const parsed=parseMarkupNeutral('<label title="A &amp; B">Name <input type="checkbox" checked></label><select><option value="one">One &amp; only</option></select><script>window.injected = "NOT CANVAS"</script>',{backend,filename:'source.html'});
  assert.equal(parsed.root.children[0].type,'label');assert.equal(parsed.root.children[0].source.backend,backend);assert.equal(parsed.root.children[0].attrs.title,'A & B');
  assert.equal(parsed.root.children[1].type,'select');assert.equal(parsed.root.children[1].children[0].text,'One & only');
  assert.ok(!JSON.stringify(parsed.root).includes('NOT CANVAS'),'script bodies are not imported as UI');
  const whitespace=parseMarkupNeutral('<textarea>line one\n  line two</textarea><pre>  code\nnext</pre>',{backend});
  assert.equal(whitespace.root.children[0].text,'line one\n  line two');assert.equal(whitespace.root.children[1].text,'  code\nnext');
}
const conditionalSvelte=parseMarkupNeutral('{#if shown}<div id="visible">Count {count}</div>{:else}<div id="other">Hidden</div>{/if}',{backend:'svelte'});
assert.equal(conditionalSvelte.root.children[0].source.conditional,true);assert.equal(conditionalSvelte.root.children[0].source.dynamicText,true);assert.equal(conditionalSvelte.root.children[0].text,'Count');assert.equal(conditionalSvelte.root.children[1].source.conditional,true);
const egui=importFilesToNeutral([{filename:'src/main.rs',content:'use eframe::egui; fn main() {}'},{filename:'src/view.rs',content:'// ui.label("ignored");\nfn show(ui: &mut egui::Ui) { ui.heading("Panel"); ui.checkbox(&mut enabled, "Enabled"); ui.button("Run"); ui.text_edit_singleline(&mut name); }'}],{backend:'egui',entryFile:'src/main.rs'});
assert.deepEqual(egui.root.children.map(node=>node.type),['heading','checkbox','button','input']);assert.equal(egui.root.children[1].text,'Enabled');assert.equal(egui.root.children[2].source.filename,'src/view.rs');assert.ok(egui.metadata.staticOnly);assert.throws(()=>generateNeutralBackend(egui,'egui'),/static import only/);
const tk=parseTkinterNeutral("import tkinter as tk\nroot=tk.Tk()\nlabel=tk.Label(root, text='Hi')\nlabel.place(x=10,y=20,width=80,height=30)\n");assert.equal(tk.root.children.find(x=>x.name==='label').text,'Hi');assert.equal(tk.root.children.find(x=>x.name==='label').style.left,'10px');
const ng=parseNiceGuiNeutral("from nicegui import ui\nwith ui.column():\n    title = ui.label('Hi')\n");assert.equal(ng.root.children[0].children[0].text,'Hi');
const lv=parseLvglNeutral('lv_obj_t * label = lv_label_create(parent);\nlv_label_set_text(label, "Hi");\nlv_obj_set_pos(label, 4, 5);');assert.equal(lv.root.children[0].text,'Hi');assert.equal(lv.root.children[0].style.top,'5px');
for(const backend of ['astro','react','vue','svelte','vanilla-js','tkinter','nicegui','lvgl','pwtk']){const files=generateNeutralBackend(doc,backend,{componentName:'Demo'});assert.ok(Object.keys(files).length>0,backend);assert.ok(Object.values(files).every(v=>typeof v==='string'));}
assert.equal(importSourceToNeutral({backend:'react',source:'export default()=> <div data-ui-id="x">X</div>',filename:'App.tsx'}).backend,'react');
console.log('roundtrip-neutral-ir.test.mjs passed');
