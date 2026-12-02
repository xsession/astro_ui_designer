import { createNode } from './model.js';
import { safeWebSourceTag } from './web-source.js';

const scopedInstancesCache=new WeakMap();
export function runtimeInstancesForScope(entry,scope) {
  if(!entry?.instances?.length)return null;
  if(scope==null)return entry.instances;
  let index=scopedInstancesCache.get(entry);
  if(!index){index=new Map();for(const instance of entry.instances)for(const ancestor of instance.ancestors){const list=index.get(ancestor)||[];list.push(instance);index.set(ancestor,list)}scopedInstancesCache.set(entry,index)}
  return index.get(scope)||[];
}

// Build a temporary projection from a real React render. The source model is
// never mutated: repeated DOM instances still point to their shared JSX node.
export function projectRuntimeCanvas({root,mappings,inspection,relativePath,records}) {
  const nodes=[];const visit=node=>{nodes.push(node);for(const child of node.children||[])visit(child)};visit(root);
  const bySymbol=new Map((inspection.nodes||[]).filter(n=>Number.isInteger(n.line)&&Number.isInteger(n.column)).map(n=>[n.symbolPath,`${n.line}:${n.column}`]));
  const observed=new Map(),recordsById=new Map();
  for(const [index,entry] of (records||[]).entries()){
    if(!Number.isInteger(entry.line)||!Number.isInteger(entry.column))continue;
    const record={...entry,id:Number.isSafeInteger(entry.id)&&entry.id>0?entry.id:index+1};
    const key=`${record.line}:${record.column}`,list=observed.get(key)||[];list.push(record);observed.set(key,list);recordsById.set(record.id,record);
  }
  const allowed=new Set(['display','grid-template-columns','grid-template-rows','grid-column','grid-row','flex-basis','width','height','min-width','min-height','max-width','max-height']);
  const normalize=record=>{
    const ancestors=[],seen=new Set([record.id]);let parent=recordsById.get(record.parentId);
    while(parent&&!seen.has(parent.id)&&ancestors.length<200){ancestors.push(parent.id);seen.add(parent.id);parent=recordsById.get(parent.parentId)}
    const style=Object.fromEntries(Object.entries(record.style&&typeof record.style==='object'?record.style:{}).filter(([key,value])=>allowed.has(key)&&typeof value==='string'&&value.length<=200));
    const classes=Array.isArray(record.classes)?record.classes.filter(value=>typeof value==='string'&&value.length<=128&&!/[\s\0]/.test(value)&&!['designer-node','selected','freeform-layer'].includes(value)).slice(0,40):null;
    return {id:record.id,ancestors,classes,forceText:record.forceText===true,textOnly:record.textOnly===true,textPosition:record.textPosition==='after'?'after':'before',text:typeof record.text==='string'?record.text:null,value:typeof record.value==='string'?record.value:null,checked:typeof record.checked==='boolean'?record.checked:null,disabled:typeof record.disabled==='boolean'?record.disabled:null,style};
  };
  const byId=new Map((mappings||[]).filter(m=>m.relativeFilePath===relativePath&&m.sourceFingerprint===inspection.fingerprint).map(m=>[m.nodeId,m]));
  const keyed=new Map();for(const node of nodes){const mapping=byId.get(node.id),key=mapping&&bySymbol.get(mapping.symbolPath);if(!key)continue;const list=keyed.get(key)||[];list.push(node);keyed.set(key,list)}
  const result=new Map();let matched=0,repeated=0;
  for(const node of nodes){const mapping=byId.get(node.id),key=mapping&&bySymbol.get(mapping.symbolPath);if(!key)continue;const found=observed.get(key)||[];
    if(found.length)matched++;if(found.length>1)repeated++;
    const sample={};if(node.meta?.sourceConditional)sample.hidden=!found.length;
    if(found.length){sample.instances=found.map(normalize);const first=sample.instances[0];
      if(typeof first.text==='string'&&(!node.props?.text||node.meta?.sourceDynamicText||first.forceText)){sample.text=first.text;sample.textPosition=first.textPosition;sample.forceText=first.forceText}
      if(typeof first.value==='string')sample.value=first.value;if(typeof first.checked==='boolean')sample.checked=first.checked;
      if(typeof first.disabled==='boolean')sample.disabled=first.disabled;
      if(Object.keys(first.style).length)sample.style=first.style;
    }
    if(Object.keys(sample).length)result.set(node.id,sample);
  }
  if(!matched)throw new Error('This component is not present in the running view, or its source mapping is stale. Open it in the application and reimport if needed.');
  // Attach a locally declared helper to its observed parent only when every
  // instance has the same unambiguous source parent.
  for(const node of root.children||[]){
    const mapping=byId.get(node.id),key=mapping&&bySymbol.get(mapping.symbolPath),instances=key&&observed.get(key);
    if(!key||!/^[a-z]/.test(node.meta?.sourceTag||''))continue;
    if(!instances?.length){result.set(node.id,{...(result.get(node.id)||{}),hidden:true});continue}
    const parents=new Set(instances.map(instance=>instance.parent?`${instance.parent.line}:${instance.parent.column}`:''));
    if(parents.size!==1)continue;
    const parentKey=[...parents][0],targets=parentKey&&keyed.get(parentKey),parentInstances=parentKey&&observed.get(parentKey);
    if(targets?.length!==1||parentInstances?.length!==1||targets[0]===node)continue;
    let contained=false;const check=n=>{if(n===targets[0])contained=true;for(const c of n.children||[])check(c)};check(node);
    if(!contained)result.set(node.id,{...(result.get(node.id)||{}),parent:targets[0].id});
  }
  return {nodes:result,matched,repeated};
}

// Non-React frameworks do not expose JSX locations. Project only elements
// whose ID or complete static class signature identifies one imported source
// node; ambiguous matches are omitted and never become source edits.
export function projectDomCanvas({root,mappings,relativePath,fingerprint,records}) {
  const nodes=[];const walk=n=>{nodes.push(n);for(const child of n.children||[])walk(child)};walk(root);
  const mappingById=new Map((mappings||[]).filter(m=>m.relativeFilePath===relativePath&&m.sourceFingerprint===fingerprint).map(m=>[m.nodeId,m]));
  const candidates=[],signatures=new Map();
  for(const node of nodes){
    if(!mappingById.has(node.id))continue;const tag=String(node.meta?.sourceTag||'').toLowerCase(),domId=String(node.meta?.domId||''),classes=String(node.meta?.className||'').split(/\s+/).filter(Boolean).sort(),data=Object.entries(node.meta?.sourceDataAttrs||{});
    if(!tag||(!domId&&!classes.length&&!data.length))continue;
    const keys=[...(domId?[`id:${domId}`]:[]),...data.map(([name,value])=>`data:${tag}:${name}=${value}`),...(classes.length?[`class:${tag}:${classes.join(' ')}`]:[])];
    const item={node,tag,domId,classes,data,keys};candidates.push(item);for(const key of keys)signatures.set(key,(signatures.get(key)||0)+1);
  }
  const unique=candidates.filter(item=>item.keys.some(key=>signatures.get(key)===1)),idCounts=new Map();
  for(const record of records||[])if(record.domId)idCounts.set(record.domId,(idCounts.get(record.domId)||0)+1);
  const matches=new Map();
  for(const record of records||[]){
    const tag=String(record.tag||'').toLowerCase(),classes=new Set(Array.isArray(record.classes)?record.classes:[]);
    const idMatches=record.domId&&idCounts.get(record.domId)===1?unique.filter(item=>item.domId===record.domId&&item.tag===tag&&signatures.get(`id:${item.domId}`)===1):[];
    const dataMatches=unique.filter(item=>item.tag===tag&&item.data.some(([name,value])=>signatures.get(`data:${tag}:${name}=${value}`)===1&&record.data?.[name]===value));
    const options=idMatches.length?idMatches:dataMatches.length?dataMatches:unique.filter(item=>!item.domId&&item.tag===tag&&item.classes.length&&signatures.get(`class:${tag}:${item.classes.join(' ')}`)===1&&item.classes.every(cls=>classes.has(cls)));
    if(options.length===1)matches.set(record.id,options[0]);
  }
  const items=unique.map((item,index)=>({...item,line:index+1,symbol:`dom@${index+1}`})),byNode=new Map(items.map(item=>[item.node.id,item]));
  const original=new Map((records||[]).map(record=>[record.id,record]));
  const converted=[];
  for(const record of records||[]){const candidate=matches.get(record.id),item=candidate&&byNode.get(candidate.node.id);if(!item)continue;
    let parent=original.get(record.parentId),guard=0;while(parent&&!matches.has(parent.id)&&guard++<200)parent=original.get(parent.parentId);
    const parentItem=parent&&byNode.get(matches.get(parent.id)?.node.id);
    converted.push({...record,forceText:true,line:item.line,column:1,parentId:parentItem?parent.id:null,parent:parentItem?{line:parentItem.line,column:1}:null});
  }
  const inspection={fingerprint,nodes:items.map(item=>({symbolPath:item.symbol,line:item.line,column:1}))};
  const synthetic=items.map(item=>({...mappingById.get(item.node.id),symbolPath:item.symbol}));
  const projection=projectRuntimeCanvas({root,mappings:synthetic,inspection,relativePath,records:converted});
  const childrenByParent=new Map();for(const record of records||[]){const list=childrenByParent.get(record.parentId)||[];list.push(record);childrenByParent.set(record.parentId,list)}
  let generatedCount=0;
  const makeRuntime=(record,backend,depth=0)=>{
    const tag=safeWebSourceTag(backend,record.tag);if(!tag||depth>30||generatedCount>=2000||record.style?.display==='none')return null;
    generatedCount++;const descendants=(childrenByParent.get(record.id)||[]).map(child=>makeRuntime(child,backend,depth+1)).filter(Boolean);
    const type=tag==='button'?'button':tag==='select'?'select':tag==='textarea'?'textarea':tag==='input'?'input':tag==='img'?'image':/^h[1-6]$/.test(tag)?'heading':descendants.length?'group':'text';
    const props=['button','heading','text'].includes(type)?{text:record.text||''}:type==='input'||type==='textarea'?{value:record.value||''}:{};
    if(type==='input'&&typeof record.checked==='boolean')props.checked=record.checked;
    if(tag==='option'&&typeof record.value==='string')props.value=record.value;
    const node=createNode(type,{name:`Live ${tag}`,props,style:{base:record.style||{}},meta:{runtimeOnly:true,sourceBackend:backend,sourceTag:tag,className:Array.isArray(record.classes)?record.classes.filter(x=>typeof x==='string'&&!/[\s\0]/.test(x)&&!['designer-node','selected','freeform-layer'].includes(x)).join(' '):''}});
    node.id=`runtime-${record.id}`;node.meta.sourceInitialStyle={...(node.style?.base||{})};node.meta.sourceExplicitStyle={...(record.style||{})};node.children=descendants;return node;
  };
  for(const record of records||[]){const candidate=matches.get(record.id);if(!candidate||candidate.node.children?.length)continue;const dynamic=(childrenByParent.get(record.id)||[]).filter(child=>!matches.has(child.id)).map(child=>makeRuntime(child,candidate.node.meta.sourceBackend)).filter(Boolean);if(!dynamic.length)continue;
    const sample=projection.nodes.get(candidate.node.id)||{};sample.generated||=[];sample.generated.push({parentId:record.id,children:dynamic});projection.nodes.set(candidate.node.id,sample);
  }
  projection.generated=generatedCount;return projection;
}
