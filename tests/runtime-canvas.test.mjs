import assert from 'node:assert/strict';
import {projectRuntimeCanvas,projectDomCanvas,runtimeInstancesForScope} from '../standalone/js/runtime-canvas.js';
const root={id:'root',children:[
  {id:'visible',meta:{sourceConditional:true},props:{}},
  {id:'hidden',meta:{sourceConditional:true},props:{}},
  {id:'value',meta:{},props:{text:''}},
  {id:'edited',meta:{},props:{text:'Author edit'}},
  {id:'repeated',meta:{sourceConditional:true},props:{}},
]};
const mappings=root.children.map((n,i)=>({nodeId:n.id,relativeFilePath:'src/App.tsx',sourceFingerprint:'hash',symbolPath:`jsx@${i}`}));
const inspection={fingerprint:'hash',nodes:root.children.map((n,i)=>({symbolPath:`jsx@${i}`,line:i+1,column:2}))};
const records=[{line:1,column:2,disabled:true,style:{'grid-template-columns':'1fr 300px',color:'red'}},{line:3,column:2,textOnly:true,text:'42'}, {line:4,column:2,textOnly:true,text:'runtime'}, {line:5,column:2},{line:5,column:2}];
const capture=projectRuntimeCanvas({root,mappings,inspection,relativePath:'src/App.tsx',records});
assert.equal(capture.nodes.get('visible').hidden,false);assert.equal(capture.nodes.get('visible').disabled,true);assert.deepEqual(capture.nodes.get('visible').style,{'grid-template-columns':'1fr 300px'});
assert.deepEqual(capture.nodes.get('hidden'),{hidden:true});
assert.equal(capture.nodes.get('value').text,'42');
assert.equal(capture.nodes.get('edited').text,undefined,'source edits are not replaced with captured values');
assert.equal(capture.nodes.get('repeated').instances.length,2,'each rendered instance is retained');
assert.equal(capture.repeated,1);
assert.throws(()=>projectRuntimeCanvas({root,mappings,inspection:{...inspection,fingerprint:'changed'},relativePath:'src/App.tsx',records}),/stale/);
assert.throws(()=>projectRuntimeCanvas({root,mappings,inspection,relativePath:'src/App.tsx',records:[]}),/not present/);
const layout={id:'root',children:[{id:'helper',meta:{sourceTag:'section'},props:{},children:[]},{id:'main',meta:{sourceTag:'div'},props:{},children:[{id:'slot',meta:{sourceTag:'div'},props:{}}]}]};
const layoutMappings=['helper','main','slot'].map((nodeId,i)=>({nodeId,relativeFilePath:'x.tsx',sourceFingerprint:'fp',symbolPath:`s${i}`}));
const layoutInspection={fingerprint:'fp',nodes:layoutMappings.map((m,i)=>({symbolPath:m.symbolPath,line:i+1,column:1}))};
const projected=projectRuntimeCanvas({root:layout,mappings:layoutMappings,inspection:layoutInspection,relativePath:'x.tsx',records:[{line:1,column:1,parent:{line:3,column:1}},{line:2,column:1},{line:3,column:1}]});
assert.equal(projected.nodes.get('helper').parent,'slot','a uniquely rendered helper is placed under its observed parent');
assert.equal(layout.children[0].id,'helper','projection does not modify the source tree');
const absent=projectRuntimeCanvas({root:layout,mappings:layoutMappings,inspection:layoutInspection,relativePath:'x.tsx',records:[{line:2,column:1},{line:3,column:1}]});
assert.equal(absent.nodes.get('helper').hidden,true,'unrendered helper roots are hidden');
const repeatedRoot={id:'root',children:[{id:'row',meta:{sourceTag:'div'},props:{},children:[{id:'label',meta:{sourceTag:'span'},props:{text:''}}]}]};
const repeatedMappings=['row','label'].map((nodeId,i)=>({nodeId,relativeFilePath:'x.tsx',sourceFingerprint:'fp',symbolPath:`r${i}`}));
const repeatedInspection={fingerprint:'fp',nodes:repeatedMappings.map((m,i)=>({symbolPath:m.symbolPath,line:i+1,column:1}))};
const rows=projectRuntimeCanvas({root:repeatedRoot,mappings:repeatedMappings,inspection:repeatedInspection,relativePath:'x.tsx',records:[{id:1,line:1,column:1},{id:2,parentId:1,line:2,column:1,textOnly:true,text:'first'},{id:3,line:1,column:1},{id:4,parentId:3,line:2,column:1,textOnly:true,text:'second'}]});
assert.deepEqual(rows.nodes.get('label').instances.map(x=>[x.text,x.ancestors]),[['first',[1]],['second',[3]]],'child data remains associated with its rendered parent');
assert.deepEqual(runtimeInstancesForScope(rows.nodes.get('label'),1).map(x=>x.text),['first']);
assert.deepEqual(runtimeInstancesForScope(rows.nodes.get('label'),3).map(x=>x.text),['second']);
assert.deepEqual(runtimeInstancesForScope(rows.nodes.get('label'),99),[]);
const webRoot={id:'root',children:[{id:'heading',meta:{sourceTag:'h1',domId:'headline'},props:{text:''}},{id:'row',meta:{sourceTag:'span',className:'row label'},props:{text:''}},{id:'amb1',meta:{sourceTag:'b',className:'common'},props:{}},{id:'amb2',meta:{sourceTag:'b',className:'common'},props:{}}]};
const webMappings=webRoot.children.map(n=>({nodeId:n.id,relativeFilePath:'src/App.vue',sourceFingerprint:'fp',symbolPath:n.id}));
const webRecords=[{id:1,tag:'h1',domId:'headline',classes:[],text:'Live title',textOnly:true,style:{display:'block'}},{id:2,tag:'span',domId:'',classes:['row','label'],text:'first',textOnly:true},{id:3,tag:'span',domId:'',classes:['row','label','active'],text:'second',textOnly:true},{id:4,tag:'b',domId:'',classes:['common'],text:'ambiguous',textOnly:true}];
const web=projectDomCanvas({root:webRoot,mappings:webMappings,relativePath:'src/App.vue',fingerprint:'fp',records:webRecords});
assert.equal(web.nodes.get('heading').text,'Live title');assert.equal(web.nodes.get('heading').style.display,'block');assert.deepEqual(web.nodes.get('row').instances.map(x=>x.text),['first','second']);assert.equal(web.nodes.has('amb1'),false,'ambiguous static signatures are not mapped');
assert.equal(web.nodes.get('heading').instances[0].forceText,true,'a DOM-mapped value can reflect runtime text even when the source has a literal');
assert.throws(()=>projectDomCanvas({root:webRoot,mappings:webMappings,relativePath:'src/App.vue',fingerprint:'changed',records:webRecords}),/stale/);
const tabRoot={id:'root',children:[{id:'tabA',meta:{sourceTag:'div',className:'tab',sourceDataAttrs:{'data-panel':'a'}},props:{}},{id:'tabB',meta:{sourceTag:'div',className:'tab',sourceDataAttrs:{'data-panel':'b'}},props:{}}]};
const tabMappings=tabRoot.children.map(n=>({nodeId:n.id,relativeFilePath:'index.html',sourceFingerprint:'fp',symbolPath:n.id}));
const tabs=projectDomCanvas({root:tabRoot,mappings:tabMappings,relativePath:'index.html',fingerprint:'fp',records:[{id:1,tag:'div',classes:['tab','active'],data:{'data-panel':'a'},style:{display:'block'}},{id:2,tag:'div',classes:['tab'],data:{'data-panel':'b'},style:{display:'none'}}]});
assert.equal(tabs.nodes.get('tabA').style.display,'block');assert.equal(tabs.nodes.get('tabB').style.display,'none','unique data attributes disambiguate conditional panels');
const dynamicRoot={id:'root',children:[{id:'list',meta:{sourceTag:'div',domId:'list',sourceBackend:'vanilla-js'},props:{},children:[]}]};
const dynamic=projectDomCanvas({root:dynamicRoot,mappings:[{nodeId:'list',relativeFilePath:'index.html',sourceFingerprint:'fp',symbolPath:'list'}],relativePath:'index.html',fingerprint:'fp',records:[{id:1,tag:'div',domId:'list'},{id:2,parentId:1,tag:'div',classes:['category'],text:'Motors'},{id:3,parentId:1,tag:'script',text:'unsafe'}]});
const generated=dynamic.nodes.get('list').generated[0];
assert.equal(generated.parentId,1);assert.equal(generated.children.length,1);assert.equal(generated.children[0].props.text,'Motors');assert.equal(generated.children[0].meta.runtimeOnly,true);
assert.deepEqual(dynamicRoot.children[0].children,[],'runtime-only elements do not mutate the source model');
console.log('runtime-canvas.test.mjs passed');
