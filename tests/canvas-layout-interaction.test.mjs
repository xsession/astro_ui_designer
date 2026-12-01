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

// Imported build reports can contain global selectors such as [hidden]. A
// false boolean in the design model is not a present HTML boolean attribute.
const canvasRoot={type:'page',meta:{hidden:false},props:{},style:{base:{}}};
const cssProject={design:{cssRules:[]},workspace:{files:[
  {filename:'src/theme.css',source:':root { --ink: blue; } [hidden] { display: none; } @media (max-width: 700px) { .compact { display: none; } } .normal { display: flex; }'},
  {filename:'index.html',source:'<script>const text = "<style>.normal { display: none; }</style>";</script><style>.normal { color: red; }</style>'},
]}};
assert.notEqual(resolveCanvasStyle(cssProject,canvasRoot).display,'none');
assert.equal(resolveCanvasStyle(cssProject,{...canvasRoot,meta:{hidden:true}}).display,'none');
const ordinary={type:'container',meta:{className:'normal',hidden:false},props:{},style:{base:{}}};
const regular=resolveCanvasStyle(cssProject,ordinary,{ancestors:[canvasRoot]});
assert.equal(regular.display,'flex','rules after a media block remain active');
assert.equal(regular.color,'red','HTML contributes only its style blocks');
const orderedCss={workspace:{files:[
  {filename:'src/z.css',source:'.item { color: red !important; display: flex !important; }'},
  {filename:'src/main.tsx',source:'import "./z.css"; import "./a.css";'},
  {filename:'src/a.css',source:'.item { color: blue; display: grid; background: green; }'},
  {filename:'src/unused.css',source:'.item { background: purple; }'},
]}};
const styled=resolveCanvasStyle(orderedCss,{type:'container',meta:{className:'item'},props:{}});
assert.equal(styled.color,'red','important declarations win over later normal declarations');
assert.equal(styled.display,'flex','important marker is removed before setting inline styles');
assert.equal(styled.background,'green','stylesheets follow module import order and omit unimported CSS');
const directProject={workspace:{files:[{filename:'layout.css',source:'.parent > * { flex: 0 0 auto; } .parent .child { color: red; }'}]}};
const parent={type:'container',meta:{className:'parent'},props:{}},middle={type:'container',meta:{className:'middle'},props:{}},child={type:'container',meta:{className:'child'},props:{}};
assert.equal(resolveCanvasStyle(directProject,middle,{ancestors:[parent]}).flex,'0 0 auto');
const deep=resolveCanvasStyle(directProject,child,{ancestors:[parent,middle]});
assert.equal(deep.flex,undefined,'child combinator does not apply to deeper descendants');
assert.equal(deep.color,'red','descendant selectors still match');
assert.equal(regular['--ink'],undefined,':root applies to the canvas root rather than every node');
assert.equal(resolveCanvasStyle(cssProject,canvasRoot)['--ink'],'blue');
assert.equal(resolveCanvasStyle(cssProject,{...ordinary,meta:{className:'compact'}},{ancestors:[canvasRoot],breakpoint:'base'}).display,undefined);
assert.equal(resolveCanvasStyle(cssProject,{...ordinary,meta:{className:'compact'}},{ancestors:[canvasRoot],breakpoint:'mobile'}).display,'none');
assert.equal(resolveCanvasStyle({design:{cssRules:[{selector:':not(.other)',style:{display:'none'}}]}},ordinary).display,undefined,'unsupported pseudo selectors must not match everything');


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
