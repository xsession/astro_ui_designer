import {
  ensureRoundTripProject,buildRoundTripGraph,applyRoundTripWatcherEvents,reconcileDesignFromAst,changesFromDesignAgainstInspection,
  buildRoundTripPatchPlan,filterRoundTripPatchPlan,checkpointRoundTripSource,recordRoundTripAudit,clearRoundTripSourceDirty,setRoundTripDesignDirty,
  summarizeRoundTripWorkspace,listRoundTripHistory,buildRoundTripRollbackPlan,sourceFingerprint,normalizeSourcePath,upsertSourceIdentity,createSourceIdentity,
  ensureLiveLoop,liveLoopDecision,planWorkspaceExport
} from './roundtrip-engine.js';
import { readWorkspaceFile,writeWorkspaceFile,statWorkspaceFile,roundTripInspectSource,roundTripPlanSource,roundTripApplySource,roundTripWatchStart,roundTripWatchPoll,roundTripWatchStop,roundTripHealth } from './workspace-client.js';
import { openRoundTripReviewDialog,openRoundTripStudio } from './roundtrip-ui.js';
import { importFilesToNeutral,generateNeutralBackend,createNeutralDocument,createNeutralNode } from './roundtrip-neutral-ir.js';
import { generateAstroProject } from './astro-exporter.js';
import { validateGeneratedOutput } from './roundtrip-runnability.js';
import { neutralToDesignerProject,designerProjectToNeutral,replaceDesignerProjectContents } from './roundtrip-conversion.js';
import { findProjectNode, allNodes, routeToFilename, createNode } from './model.js';
import { COMPONENTS } from './registry.js';
import { roundTripAdapterManifest,resolveRoundTripAdapter,getRoundTripAdapter,importWithRoundTripAdapter,roundTripAdapterIds,scoreRoundTripAdapter } from './roundtrip-adapter-sdk.js';
import { findGuiEntries } from './entry-finder.js';
import { restoreLearnedPlugins } from './framework-learning.js';
import './roundtrip-builtins.js';
restoreLearnedPlugins();

function hashDesign(project){const slim={pages:(project.pages||[]).map(p=>({id:p.id,route:p.route,root:p.root})),components:project.components||[],theme:project.theme,composition:project.composition};let s='';try{s=JSON.stringify(slim)}catch{s=String(Date.now())}let h=2166136261;for(let i=0;i<s.length;i++){h^=s.charCodeAt(i);h=Math.imul(h,16777619)>>>0}return h.toString(16)}
function fileText(file){return String(file?.source??file?.content??'')}
function updateWorkspaceSnapshot(project,relativePath,source){project.workspace??={};project.workspace.files??=[];let f=project.workspace.files.find(x=>(x.filename||x.relativePath)===relativePath);if(!f){f={id:`rt-file-${Date.now().toString(36)}`,filename:relativePath};project.workspace.files.push(f)}f.filename=relativePath;f.source=source;f.content=source;f.modified=false;f.fingerprint=sourceFingerprint(source);return f}
function deriveMapping(project,node){const rt=ensureRoundTripProject(project);let m=rt.mappings.find(x=>x.nodeId===node?.id);if(m)return m;const legacy=(project.workspace?.sourceMappings||[]).find(x=>x.nodeId===node?.id);if(!legacy)return null;const file=(project.workspace?.files||[]).find(x=>(x.filename||x.relativePath)===legacy.filename),selector=node.meta?.className?`.${String(node.meta.className).trim().split(/\s+/)[0]}`:null;m=upsertSourceIdentity(project,node.id,createSourceIdentity({relativeFilePath:legacy.filename,nodePath:node.id,selectorPath:selector,symbolPath:node.meta?.sourceSymbol||node.name||null,confidence:1,sourceFingerprint:sourceFingerprint(fileText(file))}));return m}
function findInspectionNode(inspection,mapping){return (inspection?.nodes||[]).find(n=>(mapping.nodePath&&n.dataUiId===mapping.nodePath)||(mapping.symbolPath&&n.symbolPath===mapping.symbolPath)||(mapping.selectorPath&&n.selectorPath===mapping.selectorPath))||null}
function normalizeImportFiles(files=[]){return (files||[]).map(f=>({filename:String(f.filename||f.relativePath||f.path||'').replace(/\\+/g,'/').replace(/^\.\//,''),content:String(f.content??f.source??'')})).filter(f=>f.filename)}
// The adapter that can import a GUI entry candidate: its framework's built-in adapter, else any adapter (trained plugins included) that claims the entry or UI file.
function adapterForEntry(candidate,normalized){if(!candidate)return null;if(candidate.adapter){const a=getRoundTripAdapter(candidate.adapter);if(a)return a}const probe=[candidate.uiFile,candidate.file].filter(Boolean).map(n=>normalized.find(f=>f.filename===n)).filter(Boolean);if(!probe.length)return null;let best=null,score=0;for(const id of roundTripAdapterIds()){const a=getRoundTripAdapter(id),v=scoreRoundTripAdapter(a,probe);if(v>score||(v===score&&best&&a.priority>best.priority)){best=a;score=v}}return score>=0.5?best:null}
function analyzeFileSet(files=[],{preferred='',projectPath='',entryFile=''}={}){const normalized=normalizeImportFiles(files),entries=findGuiEntries(normalized),describe=c=>{const a=adapterForEntry(c,normalized);return {file:c.file,uiFile:c.uiFile,framework:c.framework,label:c.label,score:c.score,reasons:c.reasons,runtimeRendered:Boolean(c.runtimeRendered),adapter:a?.id||'',adapterLabel:a?.label||''}},entryCandidates=entries.candidates.slice(0,8).map(describe);
  let adapter=preferred?getRoundTripAdapter(preferred):null,chosen=null;
  if(adapter)chosen=entryCandidates.find(c=>c.adapter===adapter.id)||null;
  else{chosen=entryCandidates.find(c=>c.adapter)||null;adapter=chosen?getRoundTripAdapter(chosen.adapter):null}
  if(!adapter)adapter=resolveRoundTripAdapter(normalized,preferred);
  if(!adapter){const best=entryCandidates[0];return {ok:false,backend:'',label:'Unknown',entryFile:'',files:normalized.length,graph:null,entryCandidates,suggestTraining:best?{framework:best.framework,label:best.label,file:best.file,uiFile:best.uiFile}:null,message:best?`This looks like a ${best.label} project (entry point ${best.file||'not found'}: ${best.reasons.join('; ')}). No installed plugin can import ${best.label} yet.`:'No installed round-trip adapter recognized this project.'}}
  const accepts=name=>{const f=name&&normalized.find(x=>x.filename===name);return Boolean(f)&&scoreRoundTripAdapter(adapter,[f])>0};
  const fromEntry=chosen?(adapter.metadata?.learned||['qml','vanilla-js','vanilla-ts'].includes(adapter.id)?[chosen.uiFile,chosen.file]:[chosen.file,chosen.uiFile]).find(accepts)||'':'';
  const detectedEntry=entryFile||fromEntry||(adapter.metadata?.learned?normalized.find(f=>/(?:^|\/)(?:main|app)\.py$/i.test(f.filename)&&adapter.detect([f]))?.filename||normalized.find(f=>adapter.detect([f]))?.filename:'');
  const graph=buildRoundTripGraph(normalized,{backend:adapter.id,projectPath,entryFile:detectedEntry});
  return {ok:true,backend:adapter.id,label:adapter.label,family:adapter.family,entryFile:graph.entryFile,entrySource:entryFile?'chosen':fromEntry?'detected':'fallback',runtimeRendered:Boolean(chosen?.runtimeRendered),entryReasons:fromEntry&&chosen?chosen.reasons:[],framework:chosen?.label||'',entryCandidates,files:normalized.length,reachableFiles:graph.reachableFiles.length,graph,capabilities:adapter.capabilities}}
async function loadWorkspaceFiles(project,graph,{allForImport=true}={}){
  const rows=project.workspace?.files||[],wanted=new Set(graph?.reachableFiles||[]);
  for(const f of rows){
    const name=String(f.filename||f.relativePath||f.path||'');
    if(!name)continue;
    if(allForImport||graph?.backend==='pwtk'&&/(^|\/)layout\.json$/i.test(name)||graph?.backend==='qml'&&/\.qml$/i.test(name))wanted.add(name);
  }
  const files=[],skipped=[];let bytes=0;
  for(const relativePath of wanted){
    const f=rows.find(x=>(x.filename||x.relativePath||x.path)===relativePath);
    let source=fileText(f);
    if(!source){
      try{
        let stat;try{stat=await statWorkspaceFile(relativePath)}catch{}
        if(stat?.size>2_000_000){skipped.push(relativePath);continue}
        source=(await readWorkspaceFile(relativePath)).content;
      }catch(error){skipped.push(relativePath);continue}
    }
    if(source.length>2_000_000||bytes+source.length>24_000_000){skipped.push(relativePath);continue}
    bytes+=source.length;
    updateWorkspaceSnapshot(project,relativePath,source);
    files.push({filename:relativePath,content:source});
  }
  files.skipped=skipped;
  return files;
}


function pageForSourceFile(project,filename=''){
  const path=normalizeSourcePath(filename);
  if(!path)return null;
  return (project.pages||[]).find(page=>{
    const pageFile=normalizeSourcePath(page.filename||'');
    const routeFile=normalizeSourcePath(routeToFilename(page.route||'/'));
    // Page filenames in saved projects are often route-relative (e.g.
    // `contact.astro`), while generated workspace files are rooted at
    // `src/pages` (e.g. `src/pages/contact/index.astro`).  Match only
    // complete candidate paths so `/contact/index.astro` cannot be mistaken
    // for the home page's `/index.astro`.
    const candidates=new Set([
      pageFile,
      routeFile,
      pageFile?`src/pages/${pageFile}`:'',
      routeFile?`src/pages/${routeFile}`:''
    ].filter(Boolean));
    return candidates.has(path)||[...candidates].some(candidate=>candidate.includes('/')&&path.endsWith(`/${candidate}`));
  })||null;
}
function sourceNodeId(node){return String(node?.meta?.sourceNodeId||node?.meta?.domId||'').trim();}
function findBySourceId(node,id){if(!node||!id)return null;if(sourceNodeId(node)===id)return node;for(const c of node.children||[]){const hit=findBySourceId(c,id);if(hit)return hit}return null}
const LAYOUT_WRAPPER=/^[A-Z][A-Za-z0-9]*(Layout|Shell|Page|Frame|Wrapper)$/;
function isImportArtifact(node){const name=String(node?.name||'').toLowerCase();if(['script','style','head','meta','link','title','frontmatter'].includes(name))return true;const text=String(node?.props?.text||'').trim();return node?.type==='text'&&(!name||name==='text')&&(/^---[\s\S]*---$/.test(text)||/^import\s.+from\s/m.test(text))}
export function unwrapImportedChildren(root,backend='',pageRootId=''){
  const anchored=findBySourceId(root,String(pageRootId||''));
  if(anchored&&anchored!==root)return [...(anchored.children||[])];
  let children=[...(root?.children||[])];
  if(backend==='astro'){
    const html=children.find(node=>String(node.name||'').toLowerCase()==='html');
    const body=html?.children?.find(node=>String(node.name||'').toLowerCase()==='body');
    if(body)children=[...(body.children||[])];
    for(let guard=0;guard<4;guard++){const real=children.filter(n=>!isImportArtifact(n));const wrapper=real.length===1&&LAYOUT_WRAPPER.test(String(real[0].name||''))?real[0]:null;if(!wrapper)break;children=[...(wrapper.children||[])]}
    children=children.filter(n=>!isImportArtifact(n));
    if(children.length===1&&String(children[0].name||'').toLowerCase()==='main'&&!sourceNodeId(children[0]))children=[...(children[0].children||[])];
  }
  return children;
}
/** Route for an Astro page file: src/pages/index.astro → /, about.astro → /about, blog/index.astro → /blog. */
export function astroRouteForFile(filename=''){const rel=String(filename).replace(/\\/g,'/').replace(/^.*?src\/pages\//,'').replace(/\.(astro|md|mdx|html)$/i,'');const parts=rel.split('/').filter(Boolean);if(parts[parts.length-1]==='index')parts.pop();return '/'+parts.join('/')}
export function astroPageFiles(files=[]){return files.map(f=>f.filename||f.relativePath||'').filter(f=>/(^|\/)src\/pages\/.+\.astro$/i.test(f)).sort((a,b)=>astroRouteForFile(a).length-astroRouteForFile(b).length||a.localeCompare(b))}
/** Strip the document shell around page content in a neutral (source-level) tree. */
export function unwrapNeutralPage(root){let node=root;for(let guard=0;guard<6;guard++){const kids=(node.children||[]).filter(c=>!['script','style','head','meta','link','title'].includes(String(c.tag||'').toLowerCase())&&!(c.type==='text'&&/^\s*(---|import\s)/.test(String(c.text||''))));const html=kids.find(c=>String(c.tag||'').toLowerCase()==='html');if(html){node=html.children?.find(c=>String(c.tag||'').toLowerCase()==='body')||html;continue}if(kids.length===1&&(kids[0].type==='component'||/^[A-Z]/.test(String(kids[0].tag||'')))&&LAYOUT_WRAPPER.test(String(kids[0].tag||kids[0].name||''))){node=kids[0];continue}if(kids.length===1&&String(kids[0].tag||'').toLowerCase()==='main'&&kids[0].attrs?.['data-ui-id']){return {...root,children:kids[0].children||[],pageSourceId:kids[0].attrs['data-ui-id']}}return {...root,children:kids}}return root}
export function unwrapNeutralWebDocument(root,backend=''){
  const children=(root?.children||[]).filter(node=>!['script','style','head','meta','link','title'].includes(String(node.tag||'').toLowerCase()));
  const html=children.find(node=>String(node.tag||'').toLowerCase()==='html');
  if(html){const body=(html.children||[]).find(node=>String(node.tag||'').toLowerCase()==='body');return {...root,documentBody:body||null,children:body?.children||[]}}
  if(backend==='vue'&&children.length===1&&String(children[0].tag||'').toLowerCase()==='template')return {...root,children:children[0].children||[]};
  return {...root,children};
}
const COMPONENT_EXT=['', '.tsx', '.jsx', '.ts', '.js', '/index.tsx', '/index.jsx', '/index.ts', '/index.js'];
/** Imported component symbols of a JSX file → the workspace file that defines them (default, named and React.lazy imports). */
export function reactImportMap(filename,source,known){
  const out={},dir=String(filename).split('/').slice(0,-1).join('/'),src=String(source||'');
  const resolve=spec=>{
    let base;
    if(spec.startsWith('.')){try{base=decodeURIComponent(new URL(spec,`https://workspace.invalid/${filename}`).pathname).replace(/^\//,'')}catch{return ''}}
    else if(/^[@~]\//.test(spec)){const at=filename.lastIndexOf('/src/');base=`${at>=0?filename.slice(0,at+5):'src/'}${spec.slice(2)}`}
    else return '';
    return COMPONENT_EXT.map(e=>base+e).find(f=>known.has(f))||'';
  };
  for(const m of src.matchAll(/\bimport\s+(?:type\s+)?([A-Za-z_$][\w$]*)?\s*,?\s*(?:\{([^}]*)\})?\s*from\s*["']([^"']+)["']/g)){
    if(/^\s*import\s+type\b/.test(m[0]))continue;
    const file=resolve(m[3]);if(!file)continue;
    if(m[1])out[m[1]]=file;
    for(const part of String(m[2]||'').split(',')){const nm=/^\s*(?:type\s+)?([\w$]+)(?:\s+as\s+([\w$]+))?\s*$/.exec(part);if(nm&&!/^type\s/.test(part.trim()))out[nm[2]||nm[1]]=file}
  }
  for(const m of src.matchAll(/\b(?:const|let)\s+([A-Za-z_$][\w$]*)\s*=\s*(?:React\.)?lazy\(\s*(?:async\s*)?\(\)\s*=>\s*import\(\s*["']([^"']+)["']\s*\)/g)){const file=resolve(m[2]);if(file)out[m[1]]=file}
  void dir;
  return out;
}
function walkDesigner(node,fn){if(!node)return;fn(node);for(const c of node.children||[])walkDesigner(c,fn)}
/**
 * After a React import: show each imported component where it is used. Usages of a
 * component imported from the workspace become component instances of it; component
 * roots lose their page styling (100vh, page background) so they fit where they are used.
 * Returns the number of linked usages.
 */
export function linkReactComponents(project,files,entryFilename){
  const known=new Set(files.map(f=>f.filename)),byFile=new Map((project.components||[]).map(c=>[c.filename,c]));
  for(const c of project.components||[])if(c.root?.type==='page'){c.root.type='container';c.root.name=String(c.filename||c.name).split('/').pop().replace(/\.[jt]sx?$/,'');c.root.style={...(c.root.style||{}),base:{}}}
  const roots=[...(project.pages||[]).map((pg,i)=>({root:pg.root,file:i===0?entryFilename:pg.filename||entryFilename})),...(project.components||[]).map(c=>({root:c.root,file:c.filename}))];
  let linked=0;
  for(const {root,file} of roots){
    const source=files.find(f=>f.filename===file)?.content||files.find(f=>f.filename===file)?.source||'';
    const map=reactImportMap(file,source,known);
    walkDesigner(root,node=>{
      const tag=node.meta?.sourceComponent;
      if(!tag||node.type==='componentInstance')return;
      const def=byFile.get(map[tag]);
      if(!def||def.root===root||(node.children||[]).length)return; // children passed to a component stay visible as they are
      node.type='componentInstance';node.name=tag;node.props={...(node.props||{}),definitionId:def.id,propValues:{}};node.children=[];linked++;
    });
  }
  return linked;
}
/**
 * Sibling screens chosen by one variable (`route === "quote" && …`): the first is shown,
 * the others are hidden layers named after their condition; loading fallbacks are hidden.
 */
export function organizeConditionalScreens(project){
  const found=[];
  for(const page of project.pages||[])walkDesigner(page.root,node=>{
    for(const k of node.children||[])if(k.meta?.sourceProp==='fallback'){k.meta.hidden=true;k.name=`Loading fallback${k.name?` · ${k.name}`:''}`}
    const groups=new Map();
    for(const k of node.children||[]){
      const cond=String(k.meta?.sourceCondition||'');
      const vals=[...cond.matchAll(/([A-Za-z_$][\w$.]*)\s*===?\s*["'`]([^"'`]+)["'`]/g)];
      if(!vals.length||!vals.every(v=>v[1]===vals[0][1]))continue;
      const g=groups.get(vals[0][1])||[];g.push({node:k,values:vals.map(v=>v[2])});groups.set(vals[0][1],g);
    }
    for(const [variable,list] of groups){
      if(list.length<2)continue;
      list.forEach((item,i)=>{item.node.name=`${variable.split('.').pop()} = ${item.values.join(' | ')}`;item.node.meta.hidden=i>0});
      found.push({variable:variable.split('.').pop(),values:list.map(x=>x.values.join(' | '))});
    }
  });
  return found;
}
export function resolveReactVisualEntry(docs,files,entry){
  const initial=docs.find(doc=>doc.filename===entry);if(!initial)return null;
  const source=files.find(file=>file.filename===entry)?.content||'';
  if(!/(?:^|\/)(?:main|index)\.[jt]sx$/i.test(entry)||!/\b(?:createRoot|hydrateRoot|ReactDOM\.render)\s*\(/.test(String(source)))return initial;
  let children=initial.document?.root?.children||[];
  while(children.length===1&&/^(?:React\.)?(?:StrictMode|Fragment)$/.test(String(children[0].tag||'')))children=children[0].children||[];
  if(children.length!==1||!/^[A-Z][\w$]*$/.test(String(children[0].tag||'')))return initial;
  const symbol=children[0].tag;
  const imports=/\bimport\s+([A-Za-z_$][\w$]*)\s+from\s*["'](\.[^"']+)["']/g;
  const spec=[...String(source).matchAll(imports)].find(match=>match[1]===symbol)?.[2];if(!spec)return initial;
  let resolved;try{resolved=decodeURIComponent(new URL(spec,`https://workspace.invalid/${entry}`).pathname).replace(/^\//,'')}catch{return initial}
  return docs.find(doc=>[resolved,`${resolved}.tsx`,`${resolved}.jsx`,`${resolved}/index.tsx`,`${resolved}/index.jsx`].includes(doc.filename))||initial;
}
/** A designer project embedded by this tool's own exporter, if present and valid. */
export function embeddedDesignerProject(files=[]){const f=files.find(x=>/(^|\/)designer-project\.json$/i.test(x.filename||x.relativePath||''));if(!f)return null;try{const v=JSON.parse(String(f.source??f.content??''));return Array.isArray(v?.pages)&&v.pages.length&&v.pages.every(pg=>pg?.root?.type==='page')?v:null}catch{return null}}
const TYPE_TAGS={page:'main',section:'section',container:'div',row:'div',column:'div',grid:'div',stack:'div',card:'article',group:'div',freeform:'div',header:'header',footer:'footer',nav:'nav',heading:'h',text:'p',button:'button',link:'a',image:'img',form:'form',label:'label',input:'input',textarea:'textarea',select:'select',checkbox:'input',radio:'input',spacer:'div',badge:'span',divider:'hr',video:'video',audio:'audio',iframe:'iframe',canvas:'canvas',list:'ul',listItem:'li'};
const HTML_TAG=/^(a|abbr|article|aside|audio|b|blockquote|br|button|canvas|code|dd|div|dl|dt|em|fieldset|figure|footer|form|h[1-6]|header|hr|i|iframe|img|input|label|legend|li|main|nav|ol|option|p|pre|section|select|small|span|strong|sub|sup|table|tbody|td|textarea|th|thead|tr|ul|video|svg|path)$/i;
function tagOfType(type){return TYPE_TAGS[type]||''}
function sameElement(current,incoming){const tag=String(incoming?.name||'').toLowerCase(),want=tagOfType(current?.type);if(!tag||!HTML_TAG.test(tag))return current?.type===incoming?.type;if(want==='h')return /^h[1-6]$/.test(tag);return !want||want===tag||current?.type===incoming?.type}
function parserDefaults(type,bp='base'){try{return createNode(type).style?.[bp]||{}}catch{return {}}}
/** Merge source-derived values onto an existing designer node without letting parser defaults or tag names overwrite designer intent. */
export function mergeImportedNode(current,incoming){
  const keepType=sameElement(current,incoming);
  const name=String(incoming?.name||'');const keepName=!name||HTML_TAG.test(name)||name===incoming?.type;
  const defaults=parserDefaults(incoming?.type),incomingBase=incoming?.style?.base||{},style={...(current.style||{})};
  const explicit=Object.fromEntries(Object.entries(incomingBase).filter(([k,v])=>String(defaults[k]??'')!==String(v??'')));
  if(Object.keys(explicit).length)style.base={...(current.style?.base||{}),...explicit};
  for(const [bp,v] of Object.entries(incoming?.style||{})){if(bp==='base'||!v)continue;const d=parserDefaults(incoming?.type,bp),own=Object.fromEntries(Object.entries(v).filter(([k,val])=>String(d[k]??'')!==String(val??'')));if(Object.keys(own).length)style[bp]={...(style[bp]||{}),...own}}
  const props={...(current.props||{})};for(const [k,v] of Object.entries(incoming?.props||{})){if(v===''&&!(k in props))continue;props[k]=v}
  return {type:keepType?current.type:incoming.type,name:keepName?current.name:name,style,props};
}
function mergeLocalSourceIntoPage(project,page,doc,{relativePath='',backend='astro',source=''}={}){
  if(!page?.root)return [];
  const existingById=new Map();for(const owner of [...(project.pages||[]),...(project.components||[])])for(const node of allNodes(owner.root)){existingById.set(String(node.id),node);const id=sourceNodeId(node);if(id)existingById.set(id,node);}
  const updated=[];
  const merge=(incoming,oldSibling=null)=>{
    const sourceId=String(incoming?.meta?.sourceNodeId||'').trim();
    let current=sourceId?existingById.get(sourceId):null;
    if(!current&&oldSibling&&oldSibling.type===incoming.type)current=oldSibling;
    if(!current){updated.push(incoming.id);return incoming;}
    const preserved={design:current.design,actions:current.actions,bindings:current.bindings,timeline:current.timeline,visibilityCondition:current.visibilityCondition,dataContext:current.dataContext,variant:current.variant,componentState:current.componentState,states:current.states,containerRules:current.containerRules};
    const oldChildren=current.children||[];
    const kept=mergeImportedNode(current,incoming);Object.assign(current,incoming,{id:current.id,...preserved,...kept,meta:{...current.meta,...(incoming.meta||{}),sourceNodeId:sourceId||current.meta?.sourceNodeId||''}});
    current.children=(incoming.children||[]).map((child,index)=>merge(child,oldChildren[index]||null));
    updated.push(current.id);return current;
  };
  let incomingChildren=unwrapImportedChildren(doc?.root,backend,String(page.root.id));
  if(incomingChildren.length===1&&sourceNodeId(incomingChildren[0])===String(page.root.id))incomingChildren=[...(incomingChildren[0].children||[])];
  const oldChildren=page.root.children||[];
  page.root.children=incomingChildren.map((node,index)=>merge(node,oldChildren[index]||null));
  const currentSource=source||fileText(project.workspace?.files?.find(f=>(f.filename||f.relativePath)===relativePath));
  for(const node of allNodes(page.root)){const id=sourceNodeId(node);if(id)upsertSourceIdentity(project,node.id,{relativeFilePath:normalizeSourcePath(relativePath),nodePath:id,selectorPath:node.meta?.sourceSelector||null,symbolPath:node.meta?.sourceSymbol||null,confidence:1,sourceFingerprint:sourceFingerprint(currentSource)});}
  return [...new Set(updated)];
}
async function refreshLocalWorkspace(project,rt,files){
  const updated=[];for(const file of files){if(!/\.(?:astro|html?|vue|svelte|jsx?|tsx?)$/i.test(file.filename))continue;const page=pageForSourceFile(project,file.filename);if(!page)continue;const doc=importFilesToNeutral([{filename:file.filename,content:file.content}],{backend:rt.backend,entryFile:file.filename});const imported=neutralToDesignerProject(doc,{name:project.name||'Imported UI',route:page.route||'/',sourceFiles:[file]});const fileUpdated=mergeLocalSourceIntoPage(project,page,{root:imported.pages?.[0]?.root},{relativePath:file.filename,backend:rt.backend,source:file.content});updated.push(...fileUpdated);updateWorkspaceSnapshot(project,file.filename,file.content);rt.astIndex[file.filename]={parser:'local-neutral',backend:rt.backend,sourceFingerprint:sourceFingerprint(file.content),updatedAt:new Date().toISOString(),nodes:[...new Set(fileUpdated)]};}return [...new Set(updated)];}

export function installRoundTripAppBridge(ctx={}){
  if(typeof window!=='undefined'&&window.__ASTRO_UI_ROUNDTRIP_BRIDGE__)return window.__ASTRO_UI_ROUNDTRIP_BRIDGE__;
  let watchToken=0,watchRoot='',watchStarted=false,polling=false,suppressDesign=false,lastDesignHash='',disposed=false,lastHealth=null,exportTimerDue=0;
  const project=()=>ctx.getProject?.();const selected=()=>ctx.getSelected?.();
  function touch({render=true}={}){ctx.markDirty?.();if(render)ctx.render?.()}
  async function ensureWatch(){const p=project();if(!p?.workspace?.rootPath)return false;const root=p.workspace.rootPath;if(watchStarted&&watchRoot===root)return true;try{const r=await roundTripWatchStart();watchStarted=true;watchRoot=root;watchToken=Number(r.token||0);const rt=ensureRoundTripProject(p);rt.watcher.running=true;rt.watcher.token=String(watchToken);return true}catch{return false}}
  async function inspectFile(relativePath,backend=null){const p=project(),rt=ensureRoundTripProject(p);const inspection=await roundTripInspectSource(relativePath,backend||rt.backend);rt.astIndex[relativePath]=inspection;return inspection}
  function findDesignerNode(project,id){let found=null;const visit=n=>{if(!n||found)return;if(n.id===id){found=n;return}for(const c of n.children||[])visit(c)};for(const p of project.pages||[])visit(p.root);for(const c of project.components||[])visit(c.root);return found}
  function candidateTags(node){const tags=new Set();if(node?.name)tags.add(String(node.name));const t=String(node?.type||'');if(t==='heading'){for(let i=1;i<=6;i++)tags.add(`h${i}`)}else if(TYPE_TAGS[t]&&HTML_TAG.test(TYPE_TAGS[t]))tags.add(TYPE_TAGS[t]);return [...tags]}
  /** LCS of two sequences under a match predicate; greedy fallback for very large files.
   *  On ties the NEW element is skipped, so mapped designer nodes are preferred over source insertions. */
  function lcsPairs(n,m,match){if(!n||!m)return[];if(n*m>4_000_000){const out=[];let j=0;for(let i=0;i<n;i++){for(let k=j;k<m;k++){if(match(i,k)){out.push([i,k]);j=k+1;break}}}return out}
    const dp=Array.from({length:n+1},()=>new Uint32Array(m+1));
    for(let i=n-1;i>=0;i--)for(let j=m-1;j>=0;j--)dp[i][j]=match(i,j)?dp[i+1][j+1]+1:Math.max(dp[i+1][j],dp[i][j+1]);
    const out=[];let i=0,j=0;while(i<n&&j<m){if(match(i,j)){out.push([i,j]);i++;j++}else if(dp[i+1][j]>dp[i][j+1])i++;else j++}return out}
  /** Two-stage re-anchor alignment: stage 1 matches tag+text (so deleting one of two same-tag
   *  siblings drops the right mapping); stage 2 falls back to tag-only for nodes whose text changed. */
  function alignReanchor(oldTags,oldTexts,newTags,newTexts){
    const n=oldTags.length,m=newTags.length;if(!n||!m)return[];
    const exact=(i,j)=>Boolean(oldTags[i]&&oldTags[i].includes(newTags[j])&&String(oldTexts[i]??'')===String(newTexts[j]??''));
    const pairs=lcsPairs(n,m,exact);
    const usedNew=new Set(pairs.map(([,j])=>j)),keptOld=new Set(pairs.map(([i])=>i));
    let j=0;
    for(let i=0;i<n;i++){
      if(keptOld.has(i)||!oldTags[i])continue;
      while(j<m&&(usedNew.has(j)||!oldTags[i].includes(newTags[j])))j++;
      if(j<m){pairs.push([i,j]);usedNew.add(j);keptOld.add(i)}
    }
    return pairs.sort((a,b)=>a[0]-b[0])
  }
  /** Re-anchor stale JSX offset mappings after the file changed on disk.
   *  Aligns designer nodes to the new AST in document order (two-stage LCS: tag+text, then tag),
   *  so text/attribute edits, insertions and deletions above a node do not break live sync;
   *  deleted elements drop their mapping instead of stealing a sibling's position. */
  async function reanchorReactMappings(project,filename,inspection){
    const rt=ensureRoundTripProject(project),fp=String(inspection?.fingerprint||'');
    if(!inspection?.astValidated||!Array.isArray(inspection.nodes))throw new Error((inspection?.diagnostics||['source could not be re-parsed']).join('; '));
    const fresh=inspection.nodes;
    const old=(rt.mappings||[]).filter(m=>m.relativeFilePath===filename&&String(m.symbolPath||'').startsWith('jsx@'))
      .map(m=>({mapping:m,offset:Number(String(m.symbolPath).slice(4))||0,node:findDesignerNode(project,m.nodeId)}))
      .sort((a,b)=>a.offset-b.offset);
    const oldTags=old.map(e=>e.node?candidateTags(e.node):null);
    const oldTexts=old.map(e=>String(e.node?.props?.text??''));
    const newTags=fresh.map(n=>String(n.tag||''));
    const newTexts=fresh.map(n=>String(n.text??''));
    const pairs=alignReanchor(oldTags,oldTexts,newTags,newTexts);
    const kept=new Set(pairs.map(([i])=>i));let reanchored=0;const dropped=[];
    for(const [i,j] of pairs){old[i].mapping.symbolPath=fresh[j].symbolPath;old[i].mapping.sourceFingerprint=fp;old[i].mapping.confidence=Math.max(Number(old[i].mapping.confidence||0),Number(fresh[j].confidence||.9));old[i].mapping.updatedAt=new Date().toISOString();reanchored++}
    for(let i=0;i<old.length;i++){if(kept.has(i))continue;rt.mappings=(rt.mappings||[]).filter(m=>m!==old[i].mapping);dropped.push(old[i].mapping.nodeId)}
    return {reanchored,dropped}
  }
  async function ensureFreshReactMappings(project,filename,inspection){
    const mappings=ensureRoundTripProject(project).mappings||[],fp=String(inspection?.fingerprint||'');
    if(!mappings.some(mapping=>mapping.relativeFilePath===filename&&String(mapping.symbolPath||'').startsWith('jsx@')&&mapping.sourceFingerprint!==fp))return null;
    try{const result=await reanchorReactMappings(project,filename,inspection);recordRoundTripAudit(project,'react-reanchor',{relativePath:filename,...result});return result}catch(error){throw new Error(`${filename} changed on disk and its JSX mappings could not be rebuilt: ${error.message}`)}
  }
  async function refreshChanged(relativePath){const p=project(),rt=ensureRoundTripProject(p);if(String(rt.backend).startsWith('learned.'))throw new Error('Reimport the project to refresh a learned framework.');const read=await readWorkspaceFile(relativePath),source=String(read.content||'');updateWorkspaceSnapshot(p,relativePath,source);const inspection=await inspectFile(relativePath,rt.backend);await ensureFreshReactMappings(p,relativePath,inspection);suppressDesign=true;try{const result=reconcileDesignFromAst(p,{relativePath,inspection,source});rt.liveLoop.lastImportAt=new Date().toISOString();rt.liveLoop.lastError='';return result}finally{suppressDesign=false;lastDesignHash=hashDesign(p)}}
  async function refreshWorkspaceNow(){
    const p=project(),rt=ensureRoundTripProject(p);
    if(String(rt.backend).startsWith('learned.'))throw new Error('Reimport the project to refresh a learned framework.');
    if(!p?.workspace?.rootPath&&!p?.workspace?.files?.length)throw new Error('Open or import a source workspace first.');
    if(rt.designDirty||(lastDesignHash&&lastDesignHash!==hashDesign(p)))throw new Error('The design has unapplied changes. Apply or undo them before importing source.');
    if(!p.workspace?.rootPath&&rt.backend&&!['astro','react','vanilla-js','vanilla-ts','vue','svelte'].includes(rt.backend))throw new Error('Reimport this source snapshot to refresh the canvas.');
    const graph=rt.lastGraph||buildRoundTripGraph(p.workspace?.files||[],{backend:rt.backend,projectPath:p.workspace?.rootPath||''});
    const files=await loadWorkspaceFiles(p,graph,{allForImport:true}),updated=[],successful=[],failures=[];
    if(p.workspace?.rootPath){
      for(const file of files){
        try{file.content=String((await readWorkspaceFile(file.filename)).content||'');updateWorkspaceSnapshot(p,file.filename,file.content)}catch(error){const message=error.message||String(error);failures.push({filename:file.filename,message});recordRoundTripAudit(p,'source-read-error',{relativePath:file.filename,message});continue}
        try{const inspection=await inspectFile(file.filename,rt.backend);await ensureFreshReactMappings(p,file.filename,inspection);suppressDesign=true;const result=reconcileDesignFromAst(p,{relativePath:file.filename,inspection,source:String(file.content||'')});updated.push(...(result.updatedNodeIds||[]));successful.push(file.filename)}catch(error){const message=error.message||String(error);failures.push({filename:file.filename,message});recordRoundTripAudit(p,'source-refresh-error',{relativePath:file.filename,message})}finally{suppressDesign=false}
      }
    }else{updated.push(...await refreshLocalWorkspace(p,rt,files));successful.push(...files.map(file=>file.filename))}
    if(successful.length)clearRoundTripSourceDirty(p,successful);
    rt.liveLoop.lastImportAt=new Date().toISOString();rt.liveLoop.lastError=failures.length?`${failures.length} source file(s) could not be refreshed.`:'';
    if(!failures.length)setRoundTripDesignDirty(p,false);
    lastDesignHash=hashDesign(p);recordRoundTripAudit(p,'manual-source-refresh',{files:files.length,updatedNodeIds:updated,failures,mode:p.workspace?.rootPath?'workspace-api':'local-source'});touch();
    return {ok:!failures.length,files:files.length,updatedNodeIds:[...new Set(updated)],failures,message:rt.liveLoop.lastError,mode:p.workspace?.rootPath?'workspace-api':'local-source'}
  }
  function generatedWorkspaceFiles(p,backend){if(backend==='astro')return generateAstroProject(p);const doc=designerProjectToNeutral(p);return generateNeutralBackend(doc,backend,{componentName:'ImportedUI'});}
  // The watcher also reports the files the designer itself just wrote: those are not changes made outside it.
const ownWrites=new Map();const ownPath=x=>String(x||'').replace(/\\/g,'/').replace(/^\.?\/+/,'');
function noteOwnWrite(name){ownWrites.set(ownPath(name),Date.now())}
function isOwnWrite(name){const at=ownWrites.get(ownPath(name));return Boolean(at&&Date.now()-at<5000)}
async function exportToWorkspace({backend=null,force=false,reason='manual'}={}){const p=project(),rt=ensureRoundTripProject(p),target=backend||rt.backend||'astro';if(!p)throw new Error('Project is unavailable.');if(p?.workspace?.renderedImport)throw new Error('This project is a capture of a running app (Import Rendered UI). Writing it back as a generated project would replace the real files. Use Sync → Write Design Changes to Source, which patches only the edited CSS rules and texts after review.');if(p.workspace?.rootPath&&rt.conversion?.lastImport?.source==='source')throw new Error('Source-backed projects require reviewed node patches. Use Round-trip Studio to review and apply each mapped edit.');if(String(target).startsWith('learned.'))throw new Error('Learned plugins cannot generate or write source.');const generated=generatedWorkspaceFiles(p,target),rows=[];for(const name of Object.keys(generated)){const local=p.workspace?.files?.find(f=>(f.filename||f.relativePath)===name);let source=fileText(local);if(p.workspace?.rootPath){try{source=String((await readWorkspaceFile(name)).content||'')}catch{source=fileText(local)}}rows.push({filename:name,source,content:source,fingerprint:local?.fingerprint||''});}const plan=planWorkspaceExport({currentFiles:rows,generatedFiles:generated,sourceDirtyFiles:rt.sourceDirtyFiles,force});if(!plan.ok){rt.liveLoop.lastError=`${plan.conflicts.length} source conflict(s) need review.`;recordRoundTripAudit(p,'design-to-source-conflict',{backend:target,reason,conflicts:plan.conflicts});touch({render:false});return {ok:false,backend:target,plan,message:rt.liveLoop.lastError}};for(const item of plan.writes){if(p.workspace?.rootPath){noteOwnWrite(item.filename);await writeWorkspaceFile(item.filename,item.source);}updateWorkspaceSnapshot(p,item.filename,item.source);}clearRoundTripSourceDirty(p,plan.writes.map(x=>x.filename));setRoundTripDesignDirty(p,false);rt.liveLoop.lastExportAt=new Date().toISOString();rt.liveLoop.lastError='';rt.conversion.lastExport={at:rt.liveLoop.lastExportAt,backend:target,files:Object.keys(generated),reason};recordRoundTripAudit(p,'design-to-source',{backend:target,reason,writes:plan.writes.map(x=>x.filename),unchanged:plan.unchanged});lastDesignHash=hashDesign(p);touch();return {ok:true,backend:target,plan,files:generated}}
  async function pollWatcher(){if(polling||disposed)return;polling=true;try{const p=project();if(!p)return;const rt=ensureRoundTripProject(p),currentHash=hashDesign(p);let designChanged=false;if(!lastDesignHash)lastDesignHash=currentHash;else if(!suppressDesign&&currentHash!==lastDesignHash){designChanged=true;setRoundTripDesignDirty(p,true);lastDesignHash=currentHash;const decision=liveLoopDecision(p,{designChanged:true});if(decision.action==='export')exportTimerDue=decision.dueAt;touch({render:false})}if(!(await ensureWatch())){if(exportTimerDue&&Date.now()>=exportTimerDue&&rt.liveLoop.enabled&&['design-to-source','bidirectional-auto'].includes(rt.liveLoop.mode)){exportTimerDue=0;await exportToWorkspace({reason:'live-loop'})}return}const result=await roundTripWatchPoll(watchToken);result.events=(result.events||[]).filter(e=>!isOwnWrite(typeof e==='string'?e:e.relativePath||e.filename||e.path));watchToken=Number(result.token||watchToken);rt.watcher.running=Boolean(result.running);rt.watcher.token=String(watchToken);const graph=buildRoundTripGraph(p.workspace?.files||[],{backend:rt.backend,projectPath:p.workspace?.rootPath||'',entryFile:rt.lastGraph?.entryFile||''});rt.lastGraph=graph;const applied=applyRoundTripWatcherEvents(p,graph,result.events||[]);if(applied.changedFiles.length){const sourceConflict=rt.designDirty&&applied.changedFiles.length>0;const decision=liveLoopDecision(p,{sourceChanged:true,designChanged:sourceConflict});if(decision.action==='conflict'){rt.liveLoop.lastError='Source and design changed together; live loop paused for review.';recordRoundTripAudit(p,'live-loop-conflict',{files:applied.changedFiles});}else{const refreshFiles=rt.liveLoop.enabled?(['source-to-design','bidirectional-auto'].includes(rt.liveLoop.mode)?applied.changedFiles:[]):applied.autoRefresh;for(const file of refreshFiles){try{await refreshChanged(file)}catch(error){recordRoundTripAudit(p,'source-refresh-error',{relativePath:file,message:error.message})}}}}if(exportTimerDue&&Date.now()>=exportTimerDue&&rt.liveLoop.enabled&&['design-to-source','bidirectional-auto'].includes(rt.liveLoop.mode)&&!rt.sourceDirtyFiles.length){exportTimerDue=0;await exportToWorkspace({reason:'live-loop'})}if(applied.changedFiles.length||designChanged)touch()}catch(error){ctx.log?.(`Round-trip watcher: ${error.message}`)}finally{polling=false}}
  const timer=typeof window!=='undefined'?window.setInterval(pollWatcher,1100):0;

  async function planSelected(){const p=project(),node=selected();if(!p||!node)throw new Error('Select a visual node first.');const rt=ensureRoundTripProject(p);if(String(rt.backend).startsWith('learned.'))throw new Error('Learned plugins support static import only; source write-back is not available.');const mapping=deriveMapping(p,node);if(!mapping)throw new Error('The selected node has no source mapping. Open or import a source-backed workspace first.');const read=await readWorkspaceFile(mapping.relativeFilePath),source=String(read.content||''),inspection=await inspectFile(mapping.relativeFilePath,rt.backend),sourceNode=findInspectionNode(inspection,mapping),allChanges=changesFromDesignAgainstInspection(p,node.id,inspection);if(!allChanges.length)throw new Error('No visual changes differ from the mapped source node.');
    // Plain HTML keeps its styles in linked stylesheets: when the markup file has no rule for the element's selector, its style edits are planned against the stylesheet that has one (markup edits first, one file per review).
    let changes=allChanges;const selector=mapping.selectorPath||sourceNode?.selectorPath||'',styleEdits=allChanges.filter(c=>c.domain==='style'),markupEdits=allChanges.filter(c=>c.domain!=='style'),ownRule=(inspection.styleRules||[]).some(r=>String(r.selector||'').split(',').map(x=>x.trim()).includes(selector));
    if(styleEdits.length&&!ownRule&&selector){if(markupEdits.length)changes=markupEdits;else{const sheets=(p.workspace?.files||[]).map(f=>f.filename||f.relativePath).filter(f=>/\.(?:css|scss|sass|less)$/i.test(String(f||'')));for(const sheet of sheets){let sheetInspection;try{sheetInspection=await inspectFile(sheet,rt.backend)}catch{continue}const rule=(sheetInspection.styleRules||[]).find(r=>String(r.selector||'').split(',').map(x=>x.trim()).includes(selector));if(!rule)continue;const sheetSource=String((await readWorkspaceFile(sheet)).content||''),edits=styleEdits.map(c=>({...c,previousValue:rule.style?.[c.property]??rule.style?.[c.property.replace(/[A-Z]/g,m=>`-${m.toLowerCase()}`)]??null})).filter(c=>String(c.previousValue??'')!==String(c.value??''));if(!edits.length)throw new Error('No visual changes differ from the mapped source node.');const sheetResult=await roundTripPlanSource({relativePath:sheet,backend:rt.backend,baselineFingerprint:sourceFingerprint(sheetSource),sourceIdentity:{...mapping,relativeFilePath:sheet,selectorPath:selector},nodeId:mapping.nodePath||node.id,changes:edits});if(!sheetResult?.ok)throw new Error(sheetResult?.message||'The stylesheet patch could not be safely planned.');rt.lastPatchPlan=sheetResult.plan;return sheetResult.plan}}}
    let result=null;try{result=await roundTripPlanSource({relativePath:mapping.relativeFilePath,backend:rt.backend,baselineFingerprint:sourceFingerprint(source),sourceIdentity:mapping,nodeId:mapping.nodePath||node.id,changes})}catch(error){recordRoundTripAudit(p,'syntax-plan-fallback',{relativePath:mapping.relativeFilePath,nodeId:node.id,message:error.message})}if(result&&!result.ok)throw new Error(result.message||'The source patch could not be safely planned.');if(!result)result=buildRoundTripPatchPlan({backend:rt.backend,files:[{filename:mapping.relativeFilePath,content:source}],sourceIdentity:mapping,nodeId:mapping.nodePath||node.id,changes,astAnchor:sourceNode?{exact:Boolean(inspection.astValidated),parser:inspection.parser,start:sourceNode.start,end:sourceNode.end}:null});if(!result.ok)throw new Error(result.message||result.diagnostics?.join('; ')||'Could not build a safe patch.');rt.lastPatchPlan=result.plan;return result.plan}
  async function applyPlan(plan){const p=project(),rt=ensureRoundTripProject(p),current=(await readWorkspaceFile(plan.relativePath)).content;checkpointRoundTripSource(p,{nodeId:plan.nodeId,relativePath:plan.relativePath,source:current,reason:'before-apply',plan});const result=await roundTripApplySource({relativePath:plan.relativePath,baselineFingerprint:plan.baselineFingerprint,nextSource:plan.nextSource});updateWorkspaceSnapshot(p,plan.relativePath,plan.nextSource);const appliedMapping=rt.mappings.find(mapping=>mapping.nodeId===plan.nodeId);if(appliedMapping&&String(appliedMapping.symbolPath||'').startsWith('jsx@'))appliedMapping.sourceFingerprint=sourceFingerprint(plan.nextSource);clearRoundTripSourceDirty(p,[plan.relativePath]);setRoundTripDesignDirty(p,false);recordRoundTripAudit(p,'design-to-source',{relativePath:plan.relativePath,nodeId:plan.nodeId,backend:plan.backend,changes:plan.changes,parser:plan.astAnchor?.parser||'portable'});rt.lastReview={at:new Date().toISOString(),status:'applied',relativePath:plan.relativePath,nodeId:plan.nodeId};lastDesignHash=hashDesign(p);touch();return {ok:true,...result}}
  async function replanSelected(base,ids){const changes=(base.changes||[]).filter(c=>new Set(ids||[]).has(c.id));if(!changes.length)return {ok:false,message:'Select at least one change.'};try{const result=await roundTripPlanSource({relativePath:base.relativePath,backend:base.backend,baselineFingerprint:base.baselineFingerprint,sourceIdentity:base.sourceIdentity,nodeId:base.nodeId,changes});if(result?.ok)return result}catch{}return filterRoundTripPatchPlan(base,ids)}
  async function reviewSelected(){const plan=await planSelected();return openRoundTripReviewDialog({plan,onApply:applyPlan,onReplan:replanSelected,title:'Visual → source review'})}
  async function rollback(checkpointId){const p=project(),history=listRoundTripHistory(p),cp=history.find(x=>x.id===checkpointId);if(!cp)throw new Error('Checkpoint not found.');const current=(await readWorkspaceFile(cp.relativePath)).content,result=buildRoundTripRollbackPlan(p,checkpointId,current);if(!result.ok)throw new Error(result.message);return openRoundTripReviewDialog({plan:result.plan,onApply:async plan=>{checkpointRoundTripSource(p,{nodeId:cp.nodeId,relativePath:cp.relativePath,source:current,reason:'before-rollback',plan});const write=await roundTripApplySource({relativePath:cp.relativePath,baselineFingerprint:plan.baselineFingerprint,nextSource:plan.nextSource});updateWorkspaceSnapshot(p,cp.relativePath,plan.nextSource);recordRoundTripAudit(p,'rollback',{checkpointId,relativePath:cp.relativePath});touch();return {ok:true,...write}},title:'Rollback source checkpoint'})}
  async function analyzeFiles(files,options={}){return analyzeFileSet(files,options)}
  async function detectWorkspace(preferred=''){const p=project();if(!p)throw new Error('Project is unavailable.');const seed={backend:preferred||'',reachableFiles:(p.workspace?.files||[]).map(f=>f.filename||f.relativePath||f.path).filter(Boolean)},files=await loadWorkspaceFiles(p,seed,{allForImport:true}),analysis=analyzeFileSet(files,{preferred,projectPath:p.workspace?.rootPath||''});analysis.skippedFiles=files.skipped||[];if(!analysis.ok)throw new Error(analysis.message);const rt=ensureRoundTripProject(p);rt.backend=analysis.backend;rt.lastGraph=analysis.graph;for(const f of files)updateWorkspaceSnapshot(p,f.filename,f.content);recordRoundTripAudit(p,'workspace-detected',{backend:analysis.backend,entryFile:analysis.entryFile,files:files.length});touch({render:false});return analysis}
  function preserveEditorPreferences(from,to){to.editor??={};if(from?.editor?.dockLayout)to.editor.dockLayout=JSON.parse(JSON.stringify(from.editor.dockLayout));if(from?.editor?.hotkeys)to.editor.hotkeys=JSON.parse(JSON.stringify(from.editor.hotkeys));return to}
  async function importReactProject(files,analysis,name,rootPath){
    const entry=analysis.entryFile, docs=[];
    const sources=analysis.graph.reachableFiles.filter(file=>/\.(?:jsx|tsx)$/i.test(file));
    for(const file of files){
      if(/^(?:src\/)?(?:pages\/.+|app\/.+\/page)\.(?:jsx|tsx)$/i.test(file.filename)&&!sources.includes(file.filename))sources.push(file.filename);
    }
    if(!sources.includes(entry))sources.unshift(entry);
    for(const filename of sources){
      const inspection=await roundTripInspectSource(filename,'react');
      if(!inspection.astValidated||!Array.isArray(inspection.tree))throw new Error(`Cannot safely parse ${filename}: ${(inspection.diagnostics||[]).join('; ')||'TypeScript compiler is unavailable.'}`);
      if(!inspection.tree.length)continue;
      const convert=n=>createNeutralNode({
        type:/^[A-Z]/.test(n.tag)?'component':/^h[1-6]$/i.test(n.tag)?'heading':/^(?:p|span)$/i.test(n.tag)?'text':/^label$/i.test(n.tag)?'label':/^a$/i.test(n.tag)?'link':/^select$/i.test(n.tag)?'select':/^button$/i.test(n.tag)?'button':/^(?:input|textarea|select)$/i.test(n.tag)?'input':/^img$/i.test(n.tag)?'image':/^(?:section|nav|header|main|footer|form)$/i.test(n.tag)?n.tag.toLowerCase():/^[A-Z]/.test(n.tag)?'component':'element',
        tag:n.tag,name:typeof n.attributes?.id==='string'?n.attributes.id:n.tag,text:n.text||'',attrs:n.attributes,
        source:{filename,backend:'react',symbolPath:n.symbolPath,selector:n.selectorPath,nodeId:n.dataUiId,conditional:Boolean(n.conditional),condition:n.condition||'',viaProp:n.viaProp||'',dynamicText:Boolean(n.dynamicText),component:/^[A-Z]/.test(n.tag)?n.tag:''},children:n.children.map(convert)
      });
      const root=createNeutralNode({type:'root',tag:'root',name:'Root',children:inspection.tree.map(convert)});
      docs.push({filename,document:createNeutralDocument({backend:'react',filename,root})});
    }
    const main=resolveReactVisualEntry(docs,files,entry);
    if(!main)throw new Error(`No JSX elements were found in ${entry}.`);
    const imported=neutralToDesignerProject(main.document,{name,sourceFiles:files});
    if(imported.pages?.[0])imported.pages[0].filename=entry;
    for(const item of docs){
      if(item===main)continue;
      const component=neutralToDesignerProject(item.document,{name:item.filename,sourceFiles:files.filter(file=>file.filename===item.filename)});
      const page=component.pages[0];
      const routeFile=item.filename.match(/^(?:src\/)?(?:pages\/(.+)|app\/(.+)\/page)\.(?:jsx|tsx)$/i);
      const routePart=routeFile&&(routeFile[1]||routeFile[2]).replace(/(?:^|\/)index$/i,'').replace(/^\/+|\/+$/g,'');
      const route=routeFile?(routePart?`/${routePart}`:'/'):'';
      if(route&&!imported.pages.some(existing=>existing.route===route)){
        page.route=route;page.filename=item.filename;imported.pages.push(page);
      }else{
        imported.components.push({id:page.id,name:item.filename,filename:item.filename,description:'Imported JSX component',props:[],variants:[],stories:[],root:page.root});
      }
      imported.workspace.roundTrip.mappings.push(...component.workspace.roundTrip.mappings);
    }
    const linked=linkReactComponents(imported,files,main.filename);
    const routes=organizeConditionalScreens(imported);
    return {project:imported,files:docs.length,document:main.document,linked,routes};
  }
  async function importFiles(files,{backend='',entryFile='',name='Imported UI',rootPath=''}={}){const p=project();if(!p)throw new Error('Project is unavailable.');const skippedFiles=files.skipped||[],normalized=normalizeImportFiles(files),analysis=analyzeFileSet(normalized,{preferred:backend,projectPath:rootPath,entryFile});if(!analysis.ok)throw new Error(analysis.message);let doc=analysis.backend==='react'&&rootPath?null:await importWithRoundTripAdapter(analysis.backend,{files:normalized,entryFile:entryFile||analysis.entryFile});let imported,importMode='source',pagesImported=1;
      const embedded=analysis.backend==='astro'?embeddedDesignerProject(normalized):null;
      if(embedded){imported=JSON.parse(JSON.stringify(embedded));imported.workspace={...(imported.workspace||{}),files:normalized.map(f=>({filename:f.filename,source:String(f.source??f.content??''),content:String(f.content??f.source??'')}))};for(const page of imported.pages){const file=normalized.find(f=>astroRouteForFile(f.filename)===(page.route||'/')&&/src\/pages\//.test(f.filename));if(!file)continue;try{const pdoc=importFilesToNeutral([file],{backend:'astro',entryFile:file.filename});const pseudo={root:{children:[neutralToDesignerProject({...pdoc,root:unwrapNeutralPage(pdoc.root)},{name:page.name}).pages[0].root]}};mergeLocalSourceIntoPage(imported,page,{root:{children:pseudo.root.children[0].children}},{relativePath:file.filename,backend:'astro'})}catch(e){(doc.diagnostics??=[]).push({level:'warning',message:`${file.filename}: ${e.message}`})}}importMode='designer-project';pagesImported=imported.pages.length}
      else if(analysis.backend==='react'&&rootPath){const parsed=await importReactProject(normalized,analysis,name,rootPath);imported=parsed.project;doc=parsed.document;pagesImported=imported.pages.length;importMode='source';doc.diagnostics.push(`Imported JSX from ${parsed.files} source files${parsed.linked?`; ${parsed.linked} component usages show the imported component`:''}. Dynamic expressions and event handlers remain in source. Conditional menus, dialogs, loading views, and banners are hidden in the static canvas; use Layers to reveal them or Live Preview for the running application.`);for(const r of parsed.routes||[])doc.diagnostics.push(`Screens chosen by ${r.variable}: ${r.values.join(', ')}. Showing “${r.values[0]}”; the others are hidden layers named “${r.variable} = …” (show one in Layers to edit it).`)}
      else{const pageFiles=analysis.backend==='astro'?astroPageFiles(normalized):[];if(pageFiles.length>1){let base=null;for(const file of pageFiles){const pdoc=importFilesToNeutral(normalized,{backend:'astro',entryFile:file});const route=astroRouteForFile(file),label=route==='/'?(name||'Home'):route.split('/').filter(Boolean).pop().replace(/[-_]/g,' ').replace(/^./,c=>c.toUpperCase());const one=neutralToDesignerProject({...pdoc,root:unwrapNeutralPage(pdoc.root)},{name:label,route,sourceFiles:normalized});if(!base)base=one;else base.pages.push(...one.pages)}base.name=name||base.name;imported=base;pagesImported=pageFiles.length}else imported=neutralToDesignerProject(analysis.backend==='astro'?{...doc,root:unwrapNeutralPage(doc.root)}:['vue','svelte','vanilla-js','vanilla-ts'].includes(analysis.backend)?{...doc,root:unwrapNeutralWebDocument(doc.root,analysis.backend)}:doc,{name:name||'Imported UI',sourceFiles:normalized})}preserveEditorPreferences(p,imported);imported.workspace.rootPath=rootPath||'';const irt=ensureRoundTripProject(imported);irt.backend=analysis.backend;irt.lastGraph=buildRoundTripGraph(normalized,{backend:analysis.backend,projectPath:rootPath||'',entryFile:entryFile||analysis.entryFile});irt.conversion.lastImport={at:new Date().toISOString(),backend:analysis.backend,files:normalized.length,mode:rootPath?'live-workspace':'snapshot',source:importMode,pages:pagesImported};irt.designDirty=false;irt.sourceDirtyFiles=[];suppressDesign=true;try{replaceDesignerProjectContents(p,imported);ctx.onProjectReplaced?.(p)}finally{suppressDesign=false;lastDesignHash=hashDesign(p)}recordRoundTripAudit(p,'project-import',{backend:analysis.backend,entryFile:analysis.entryFile,files:normalized.length,mode:rootPath?'live-workspace':'snapshot'});touch();lastDesignHash=hashDesign(p);setRoundTripDesignDirty(p,false);return {ok:true,backend:analysis.backend,label:analysis.label,entryFile:analysis.entryFile,files:normalized.length,pages:pagesImported,source:importMode,nodes:doc.root?.children?.length||0,skippedFiles,diagnostics:[...(doc.diagnostics||[]),...(skippedFiles.length?[`Skipped ${skippedFiles.length} oversized or unreadable files.`]:[])],mode:rootPath?'live-workspace':'snapshot'}}
  async function importWorkspace(options={}){const p=project();let analysis;try{analysis=await detectWorkspace(options.backend||'')}catch(error){let raw='';try{raw=(await readWorkspaceFile('designer-project.json')).content||''}catch{throw error}const embedded=embeddedDesignerProject([{filename:'designer-project.json',content:raw}]);if(!embedded)throw error;const imported=JSON.parse(JSON.stringify(embedded));imported.workspace={...(imported.workspace||{}),rootPath:p.workspace?.rootPath||'',files:[]};suppressDesign=true;try{replaceDesignerProjectContents(p,imported);ctx.onProjectReplaced?.(p)}finally{suppressDesign=false}lastDesignHash='';setRoundTripDesignDirty(p,false);touch();return {ok:true,backend:'designer',label:'Designer project',entryFile:'designer-project.json',files:1,pages:imported.pages.length,source:'designer-project',nodes:0,diagnostics:[],mode:'live-workspace'}}const files=await loadWorkspaceFiles(p,analysis.graph,{allForImport:true});return importFiles(files,{backend:analysis.backend,entryFile:options.entryFile||analysis.entryFile,name:options.name||p.name||'Imported UI',rootPath:p.workspace?.rootPath||''})}
  async function exportBackend(backend){if(String(backend).startsWith('learned.'))throw new Error('Learned plugins cannot generate source.');const p=project(),doc=designerProjectToNeutral(p),files=generateNeutralBackend(doc,backend,{componentName:'ImportedUI'}),validation=validateGeneratedOutput(backend,files),rt=ensureRoundTripProject(p);rt.conversion.lastExport={at:new Date().toISOString(),backend,files:Object.keys(files),validation};recordRoundTripAudit(p,'cross-framework-export',{backend,files:Object.keys(files),validation});touch({render:false});return {ok:validation.ok,backend,files,validation}}
  async function verifyExport(backend){if(String(backend).startsWith('learned.'))throw new Error('Learned plugins cannot generate source.');const p=project(),doc=designerProjectToNeutral(p),files=generateNeutralBackend(doc,backend,{componentName:'ImportedUI'}),validation=validateGeneratedOutput(backend,files),rows=Object.entries(files).map(([filename,content])=>({filename,content})),imported=importFilesToNeutral(normalizeImportFiles(rows),{backend,entryFile:validation.entryFile}),diagnostics=imported.diagnostics||[];return {ok:validation.ok&&!diagnostics.length,backend,validation,import:{ok:!diagnostics.length,nodes:imported.root?.children?.length||0,diagnostics}}}
  async function setLiveLoop({enabled=null,mode=null,debounceMs=null,conflictPolicy=null}={}){const p=project(),rt=ensureRoundTripProject(p),nextMode=mode??rt.liveLoop.mode,nextEnabled=enabled??rt.liveLoop.enabled;if(nextEnabled&&p?.workspace?.renderedImport)throw new Error('Live Loop is not available for a captured running app: there is no source mapping to keep in sync. Use Sync → Start Writing Design Changes Automatically, which writes each edit to the CSS rule or text behind it.');if(String(rt.backend).startsWith('learned.')&&nextEnabled)throw new Error('Learned plugins do not support live synchronization or source writes.');if(p.workspace?.rootPath&&rt.conversion?.lastImport?.source==='source'&&nextEnabled&&['design-to-source','bidirectional-auto'].includes(nextMode))throw new Error('Source-backed projects use reviewed node patches. Automatic bulk export is unavailable.');const loop=ensureLiveLoop(p);if(enabled!=null)loop.enabled=Boolean(enabled);if(mode!=null)loop.mode=String(mode);if(debounceMs!=null)loop.debounceMs=Math.max(250,Math.min(5000,Number(debounceMs)||750));if(conflictPolicy!=null)loop.conflictPolicy=String(conflictPolicy);loop.lastError='';if(loop.enabled)await ensureWatch();touch({render:false});return {...loop}}
  async function syncNow(direction='auto',options={}){const p=project(),rt=ensureRoundTripProject(p),chosen=direction==='auto'?(rt.sourceDirtyFiles.length?'source-to-design':rt.designDirty?'design-to-source':'source-to-design'):direction;if(chosen==='source-to-design')return refreshWorkspaceNow();if(chosen==='design-to-source')return exportToWorkspace(options);return {ok:true,action:'noop',dirtyState:summarizeRoundTripWorkspace(p).dirtyState}}
  async function summary(){const p=project(),base=summarizeRoundTripWorkspace(p),rt=ensureRoundTripProject(p);if(!lastHealth)roundTripHealth().then(x=>lastHealth=x).catch(()=>{});return {...base,liveLoop:{...rt.liveLoop},watcher:{...rt.watcher},astFiles:Object.keys(rt.astIndex||{}).length,historyCount:rt.history.length,parserHealth:lastHealth}}
  const api={noteOwnWrite,summary,history:async()=>listRoundTripHistory(project()),adapters:async()=>roundTripAdapterManifest(),analyzeFiles,detectWorkspace,importFiles,planSelected,reviewSelected,applyPlan,rollback,importWorkspace,exportBackend,verifyExport,inspectFile,refreshWorkspaceNow,exportToWorkspace,syncNow,setLiveLoop,health:async()=>lastHealth=await roundTripHealth(),openStudio:()=>openRoundTripStudio({api}),dispose:async()=>{disposed=true;if(timer)clearInterval(timer);if(watchStarted){watchStarted=false;try{await roundTripWatchStop()}catch{}}}};
  if(typeof window!=='undefined'){window.__ASTRO_UI_ROUNDTRIP_BRIDGE__=api;window.AstroUIDesignerRoundTrip=api;window.addEventListener('beforeunload',()=>api.dispose(),{once:true});setTimeout(pollWatcher,500)}return api;
}
