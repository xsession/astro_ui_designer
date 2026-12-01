import assert from 'node:assert/strict';
import {projectRuntimeCanvas} from '../standalone/js/runtime-canvas.js';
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
assert.deepEqual(capture.nodes.get('visible'),{hidden:false,disabled:true,style:{'grid-template-columns':'1fr 300px'}});
assert.deepEqual(capture.nodes.get('hidden'),{hidden:true});
assert.deepEqual(capture.nodes.get('value'),{text:'42'});
assert.equal(capture.nodes.has('edited'),false,'source edits are not replaced with captured values');
assert.equal(capture.nodes.has('repeated'),false,'repeated templates cannot be represented as one instance');
assert.equal(capture.ambiguous,1);
assert.throws(()=>projectRuntimeCanvas({root,mappings,inspection:{...inspection,fingerprint:'changed'},relativePath:'src/App.tsx',records}),/stale/);
assert.throws(()=>projectRuntimeCanvas({root,mappings,inspection,relativePath:'src/App.tsx',records:[]}),/not present/);
console.log('runtime-canvas.test.mjs passed');
