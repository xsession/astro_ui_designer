import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { layoutMode, preservesFlow, flowDropIndex, reorderFlowChildren } from '../standalone/js/layout-interaction.js';
import { ensureCanvasCssProject, parseCssRules, resolveCanvasStyle, styleRuleSpecificity } from '../standalone/js/canvas-css.js';
import { COMPONENTS } from '../standalone/js/registry.js';
import { createNode } from '../standalone/js/model.js';

const here=path.dirname(fileURLToPath(import.meta.url));
const root=path.resolve(here,'..');
const app=fs.readFileSync(path.join(root,'standalone/js/app.js'),'utf8');

assert.equal(layoutMode({display:'grid'},'grid'),'grid');
assert.equal(layoutMode({display:'inline-flex'},'row'),'flex');
assert.equal(layoutMode({display:'block'},'freeform'),'freeform');
assert.equal(preservesFlow({display:'grid'},'grid',{}),true);
assert.equal(preservesFlow({display:'flex'},'row',{position:'absolute'}),false);

const flowItems=[
  {id:'a',left:0,top:0,width:100,height:40},
  {id:'b',left:120,top:0,width:100,height:40},
  {id:'c',left:240,top:0,width:100,height:40},
];
assert.equal(flowDropIndex(flowItems,['b'],{x:305,y:20},{mode:'flex',style:{flexDirection:'row'}}),2);
assert.deepEqual(reorderFlowChildren(flowItems,['b'],2).map(x=>x.id),['a','c','b']);
const gridItems=[
  {id:'a',left:0,top:0,width:100,height:50},
  {id:'b',left:120,top:0,width:100,height:50},
  {id:'c',left:0,top:70,width:100,height:50},
  {id:'d',left:120,top:70,width:100,height:50},
];
assert.equal(flowDropIndex(gridItems,['a'],{x:160,y:100},{mode:'grid',style:{}}),2);

const project={design:{cssRules:[
  {selector:'.card',style:{display:'grid',gap:'12px',color:'#123456'}},
  {selector:'.grid .card',style:{gridTemplateColumns:'1fr 2fr'}},
]},workspace:{files:[{filename:'src/styles/global.css',source:'.card > .title { font-weight: 700; }'}]}};
ensureCanvasCssProject(project);
const grid={type:'grid',meta:{className:'grid'},props:{},style:{base:{}}};
const card={type:'card',meta:{className:'card'},props:{},style:{base:{display:'grid',gap:'12px'}}};
assert.equal(resolveCanvasStyle(project,card,{ancestors:[grid],breakpoint:'base'}).gridTemplateColumns,'1fr 2fr');
assert.equal(resolveCanvasStyle(project,card,{ancestors:[grid],breakpoint:'base'}).color,'#123456');
project.design.cssRules.push({selector:'.card:hover',style:{color:'hotpink'}});
assert.equal(resolveCanvasStyle(project,card,{breakpoint:'base'}).color,'#123456');
assert.equal(resolveCanvasStyle(project,card,{breakpoint:'base',pseudo:'hover'}).color,'hotpink');
assert.equal(parseCssRules('.title { font-weight: 700; }')[0].style.fontWeight,'700');
const title={type:'text',meta:{className:'title'},props:{},style:{base:{}}};
assert.equal(resolveCanvasStyle(project,title,{ancestors:[card]}).fontWeight,'700');
project.workspace.files[0].source='.card > .title { font-weight: 400; }';
assert.equal(resolveCanvasStyle(project,title,{ancestors:[card]}).fontWeight,'400','stylesheet changes invalidate cached rules');
assert.ok(styleRuleSpecificity('.grid .card')>styleRuleSpecificity('.card'));

for (const [type,spec] of Object.entries(COMPONENTS)) {
  if (type === 'page' || spec.paletteHidden) continue;
  const node=createNode(type);
  assert.ok(node.id && node.type===type && node.style?.base,`palette block ${type} must be constructible`);
  if (spec.acceptsChildren) assert.ok(Array.isArray(node.children),`container block ${type} must expose children`);
}

assert.match(app,/function beginFlowReorderDrag\(/);
assert.match(app,/preservesFlow\(flowDragParentStyle\(parent\)/);
assert.match(app,/reorderFlowChildren\(parent\.children/);
assert.match(app,/function canvasStyle\(n,ancestors=\[\],project=state\.project\)/);
assert.match(app,/resolveCanvasStyle\(project,n/);
assert.match(app,/el\.dataset\.uiType=n\.type/);
console.log('canvas-layout-interaction.test.mjs passed');
