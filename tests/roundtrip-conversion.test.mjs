import assert from 'node:assert/strict';
import { parseMarkupNeutral, createNeutralNode, createNeutralDocument } from '../standalone/js/roundtrip-neutral-ir.js';
import { neutralToDesignerProject,designerProjectToNeutral } from '../standalone/js/roundtrip-conversion.js';
const doc=parseMarkupNeutral('<section data-ui-id="s"><h1>Hello</h1><button>Go</button></section>',{backend:'react',filename:'App.tsx'});const project=neutralToDesignerProject(doc,{name:'Imported',sourceFiles:[{filename:'App.tsx',content:'<section data-ui-id="s"><h1>Hello</h1></section>'}]});assert.equal(project.pages.length,1);assert.ok(project.pages[0].root.children.length);assert.equal(project.workspace.roundTrip.backend,'react');const back=designerProjectToNeutral(project);assert.ok(back.root.children.length);console.log('roundtrip-conversion.test.mjs passed');
const duplicate = parseMarkupNeutral('<button class="first">One</button><button class="second">Two</button>', { backend:'react', filename:'App.tsx' });
const converted = neutralToDesignerProject(duplicate, { sourceFiles:[{ filename:'App.tsx', content:'<button class="first">One</button><button class="second">Two</button>' }] });
const [first, second] = converted.pages[0].root.children;
const mappings = converted.workspace.roundTrip.mappings;
assert.equal(mappings.find(m => m.nodeId === first.id).selectorPath, '.first');
assert.equal(mappings.find(m => m.nodeId === second.id).selectorPath, '.second');

// Tkinter's default designer styles are not source edits, but user changes are.
const {parseTkinterNeutral}=await import('../standalone/js/roundtrip-neutral-ir.js');
const {changesFromDesignAgainstInspection}=await import('../standalone/js/roundtrip-engine.js');
const tkSource=`import tkinter as tk\nroot = tk.Tk()\ncount = tk.IntVar(value=0)\nheading = tk.Label(root, text='Ready')\n`;
const tkDoc=parseTkinterNeutral(tkSource,{filename:'main.py'});
const tkProject=neutralToDesignerProject(tkDoc,{sourceFiles:[{filename:'main.py',content:tkSource}]});
const tkHeading=tkProject.pages[0].root.children.find(n=>n.meta?.sourceSymbol==='heading');
assert.ok(tkHeading);assert.ok(!tkProject.pages[0].root.children.some(n=>n.meta?.sourceSymbol==='count'));
const tkInspection={nodes:[{symbolPath:'heading',text:'Ready',style:{}}]};
tkHeading.props.text='Updated';
assert.deepEqual(changesFromDesignAgainstInspection(tkProject,tkHeading.id,tkInspection).map(x=>x.domain),['text']);
tkHeading.style.base.color='#123456';
assert.ok(changesFromDesignAgainstInspection(tkProject,tkHeading.id,tkInspection).some(x=>x.property==='color'));

// Expressions are unknown at import time; never render them as object strings
// or treat them as truthy disabled flags.
const reactDoc=createNeutralDocument({backend:'react',filename:'App.tsx',root:createNeutralNode({type:'root',children:[
  {type:'input',tag:'input',attrs:{value:{expression:'state.value'},placeholder:{expression:'hint'},disabled:{expression:'busy'}},source:{backend:'react',filename:'App.tsx',symbolPath:'jsx@1'}},
  {type:'button',tag:'button',text:'Open',attrs:{disabled:false},source:{backend:'react',filename:'App.tsx',symbolPath:'jsx@2'}},
  {type:'container',tag:'div',attrs:{className:'ux-view-popover'},source:{backend:'react',filename:'App.tsx',symbolPath:'jsx@3',conditional:true}},
  {type:'container',tag:'div',attrs:{className:'ux-view-popover'},source:{backend:'react',filename:'App.tsx',symbolPath:'jsx@4',conditional:false}},
  {type:'heading',tag:'h2',name:'h2',source:{backend:'react',filename:'App.tsx',symbolPath:'jsx@5'}},
]})});
const reactNodes=neutralToDesignerProject(reactDoc).pages[0].root.children;
assert.equal(reactNodes[0].props.value,'');assert.equal(reactNodes[0].props.placeholder,'');assert.equal(reactNodes[0].props.disabled,false);
assert.equal(reactNodes[0].meta.sourceTag,'input');assert.equal(reactNodes[1].props.disabled,false);
assert.equal(reactNodes[2].meta.hidden,true);assert.equal(reactNodes[3].meta.hidden,false);
assert.equal(reactNodes[4].props.text,'','unknown dynamic heading text is not replaced with its tag name');
