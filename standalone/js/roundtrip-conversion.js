import { createProject, createNode, makeId, walk } from './model.js';
import { createNeutralDocument, createNeutralNode, walkNeutral } from './roundtrip-neutral-ir.js';
import { ensureRoundTripProject, upsertSourceIdentity, sourceFingerprint } from './roundtrip-engine.js';
import { isWebSourceBackend, safeWebSourceTag } from './web-source.js';

const clone=v=>v==null?v:JSON.parse(JSON.stringify(v));
function nodeType(n){
  if(n.type==='root')return 'page';if(n.type==='label')return 'label';if(n.type==='link')return 'link';if(n.type==='select')return 'select';if(n.type==='heading')return 'heading';if(n.type==='text')return 'text';if(n.type==='button')return 'button';if(n.type==='input')return /textarea/i.test(n.tag)?'textarea':'input';if(n.type==='checkbox')return 'checkbox';if(n.type==='radio')return 'radio';if(n.type==='image')return 'image';if(n.type==='form')return 'form';if(n.type==='section')return 'section';if(n.type==='header')return 'header';if(n.type==='nav')return 'nav';if(n.type==='main')return 'main';if(n.type==='footer')return 'footer';if(n.type==='container'&&['row','column','grid','stack'].includes(n.layout?.kind))return n.layout.kind;if(n.type==='container')return /grid/i.test(n.tag)?'grid':/row/i.test(n.tag)?'row':/column/i.test(n.tag)?'column':'container';if(n.type==='component')return 'group';return (n.children||[]).length?'group':'text';
}
function propsFor(n,type){
  const attrs=n.attrs||{},p={};
  const literal=value=>value!=null&&['string','number','boolean'].includes(typeof value)?value:undefined;
  const str=(value,fallback='')=>literal(value)==null?fallback:String(value);
  const has=key=>Object.prototype.hasOwnProperty.call(attrs,key)&&literal(attrs[key])!=null&&attrs[key]!==false&&attrs[key]!=='false';
  if(type==='heading'){p.text=n.text||(isWebSourceBackend(n.source?.backend)?'':n.name||'Heading');p.level=String(/^h([1-6])$/i.exec(n.tag||'')?.[1]||'2')}
  else if(['text','button','label','link'].includes(type))p.text=n.text||'';
  else if(type==='image'){p.src=str(attrs.src);p.alt=str(attrs.alt)}
  else if(type==='input'){p.placeholder=str(literal(attrs.placeholder)??literal(attrs.placeholderText));p.name=str(attrs.name);p.inputType=str(attrs.type,'text')}
  else if(type==='textarea'){p.placeholder=str(literal(attrs.placeholder)??literal(attrs.placeholderText));p.name=str(attrs.name);if(isWebSourceBackend(n.source?.backend)&&n.text)p.value=n.text}
  else if(type==='checkbox'||type==='radio'){p.text=n.text||str(attrs.text)||n.name||'';p.checked=has('checked')}
  if(String(n.tag||'').toLowerCase()==='option'&&literal(attrs.value)!=null)p.value=str(attrs.value);
  if(type==='button'){p.buttonType=str(attrs.type,'button');p.disabled=has('disabled')}
  if(['input','textarea','select'].includes(type)){
    p.required=has('required');p.disabled=has('disabled');
    if(type==='input'&&Object.prototype.hasOwnProperty.call(attrs,'checked'))p.checked=has('checked');
    for(const k of ['value','min','max','pattern','autocomplete'])if(literal(attrs[k])!=null)p[k]=String(attrs[k]);
    const min=literal(attrs.minlength)??literal(attrs.minLength),max=literal(attrs.maxlength)??literal(attrs.maxLength);
    if(min!=null)p.minLength=String(min);if(max!=null)p.maxLength=String(max);
  }
  if(type==='textarea'&&literal(attrs.rows)!=null)p.rows=String(attrs.rows);
  if(type==='label'&&(literal(attrs.for)??literal(attrs.htmlFor))!=null)p.htmlFor=str(literal(attrs.for)??literal(attrs.htmlFor));
  if(literal(attrs.target)!=null)p.target=str(attrs.target);
  if(literal(attrs.href)!=null)p.href=str(attrs.href);
  if(literal(attrs['aria-label'])!=null)p.ariaLabel=str(attrs['aria-label']);
  return p;
}

function metaFor(n){const rawCls=typeof n.attrs?.class==='string'?n.attrs.class:typeof n.attrs?.className==='string'?n.attrs.className:'';const uiId=String(n.attrs?.['data-ui-id']||n.source?.nodeId||'').replace(/[^A-Za-z0-9_-]/g,'-');const cls=rawCls.split(/\s+/).filter(c=>c&&!(uiId&&c===`ui-${uiId}`)).join(' '),conditional=Boolean(n.source?.conditional||['v-if','v-else-if','v-else'].some(key=>Object.hasOwn(n.attrs||{},key)));return {domId:typeof n.attrs?.id==='string'?n.attrs.id:'',className:cls,sourceInitialClassName:cls,title:typeof n.attrs?.title==='string'?n.attrs.title:'',ariaLabel:typeof n.attrs?.['aria-label']==='string'?n.attrs['aria-label']:'',role:typeof n.attrs?.role==='string'?n.attrs.role:'',sourceOwnership:'hybrid',hidden:Boolean(conditional&&/(?:backdrop|overlay|modal|dialog|banner|loading|popover|menu)/i.test(rawCls)),sourceConditional:conditional,sourceCondition:String(n.source?.condition||''),sourceProp:String(n.source?.viaProp||''),sourceComponent:String(n.source?.component||''),sourceDynamicText:Boolean(n.source?.dynamicText),sourceOptionLabel:typeof n.attrs?.label==='string'?n.attrs.label:'',sourceDataAttrs:Object.fromEntries(Object.entries(n.attrs||{}).filter(([key,value])=>/^data-[\w-]+$/i.test(key)&&!/(?:token|secret|password|credential)/i.test(key)&&['string','number'].includes(typeof value)&&String(value).length<=256).map(([key,value])=>[key,String(value)])),sourceTag:safeWebSourceTag(n.source?.backend,n.tag),sourceBackend:n.source?.backend||'',sourceExplicitStyle:clone(n.style||{}),sourceSymbol:n.source?.symbolPath||'',sourceSelector:n.source?.selector||'',sourceNodeId:n.source?.nodeId||'',qmlType:n.attrs?.qmlType||'',qmlId:n.attrs?.qmlId||'',qmlProperties:clone(n.opaque?.qmlProperties||[]),qmlEvents:clone(n.events||{})};}

export function neutralToDesignerProject(doc,{name='Imported UI',route='/',sourceFiles=[]}={}){
  const project=createProject();project.name=name;project.pages=[];const nodeSources=[];const convert=n=>{let type=nodeType(n),node;try{node=createNode(type,{name:n.name||n.tag||type,props:propsFor(n,type),style:{base:clone(n.style||{})},meta:metaFor(n)})}catch{type=(n.children||[]).length?'group':'text';node=createNode(type,{name:n.name||type,props:type==='text'?{text:n.text||n.name||''}:{},style:{base:clone(n.style||{})},meta:metaFor(n)})}{node.meta.sourceInitialStyle=clone(node.style?.base||{});node.meta.sourceInitialProps=clone(node.props||{})}nodeSources.push([node,n]);for(const c of n.children||[])node.children.push(convert(c));return node;};
  const body=doc.root?.documentBody,bodyMeta=body&&isWebSourceBackend(body.source?.backend)?{...metaFor(body),sourceTag:'',sourceCanvasTag:'body'}:{};const root=createNode('page',{name:`${name}Page`,props:{title:name,description:`Imported from ${doc.backend||'source'}`},...(body?{style:{base:clone(body.style||{})},meta:bodyMeta}:{})});if(body){root.meta.sourceInitialStyle=clone(root.style?.base||{});root.meta.sourceInitialProps=clone(root.props||{})}for(const c of doc.root?.children||[])root.children.push(convert(c));const page={id:makeId('page-doc'),route,filename:route==='/'?'index.astro':`${String(route).replace(/^\/+|\/+$/g,'')}/index.astro`,name,seo:{title:name,description:`Imported from ${doc.backend||'source'}`,canonical:'',ogImage:''},root};project.pages.push(page);project.workspace.files=(sourceFiles||[]).map(f=>({filename:f.filename,source:String(f.source??f.content??''),content:String(f.content??f.source??''),modified:false}));const rt=ensureRoundTripProject(project);rt.backend=doc.backend||'astro';
  const sourceByFile=new Map(project.workspace.files.map(f=>[f.filename,String(f.source||f.content||'')]));for(const [node,sourceNode] of nodeSources){const relativeFilePath=sourceNode.source?.filename||doc.filename||'';upsertSourceIdentity(project,node.id,{relativeFilePath,nodePath:sourceNode.source?.nodeId||node.id,selectorPath:sourceNode.source?.selector||null,symbolPath:sourceNode.source?.symbolPath||sourceNode.name||null,confidence:sourceNode.source?.nodeId||sourceNode.source?.symbolPath?1:.75,sourceFingerprint:sourceFingerprint(sourceByFile.get(relativeFilePath)||'')});}
  return project;
}

function designerNodeToNeutral(node,filename=''){
  const style=clone(node.style?.base||{}),attrs={};if(node.meta?.domId)attrs.id=node.meta.domId;if(node.meta?.className)attrs.class=node.meta.className;if(node.meta?.ariaLabel)attrs['aria-label']=node.meta.ariaLabel;if(node.meta?.qmlType)attrs.qmlType=node.meta.qmlType;if(node.meta?.qmlId)attrs.qmlId=node.meta.qmlId;const tagMap={heading:`h${node.props?.level||2}`,text:'span',button:'button',input:'input',textarea:'textarea',image:'img',form:'form',section:'section',header:'header',nav:'nav',main:'main',footer:'footer',container:'div',row:'div',column:'div',grid:'div',group:'div',card:'div',link:'a'};const tag=safeWebSourceTag(node.meta?.sourceBackend,node.meta?.sourceTag)||tagMap[node.type]||'div';if(node.props?.href)attrs.href=node.props.href;if(node.props?.src)attrs.src=node.props.src;if(node.props?.alt)attrs.alt=node.props.alt;if(node.props?.placeholder)attrs.placeholder=node.props.placeholder;if(node.props?.name)attrs.name=node.props.name;if(node.props?.inputType)attrs.type=node.props.inputType;attrs['data-ui-id']=node.id;const text=node.props?.text||'';return createNeutralNode({type:node.type==='heading'?'heading':node.type==='text'?'text':node.type==='button'?'button':node.type==='input'||node.type==='textarea'?'input':node.type==='image'?'image':node.type==='form'?'form':node.type,tag,name:node.name,text,attrs,style,events:clone(node.meta?.qmlEvents||{}),opaque:{qmlProperties:clone(node.meta?.qmlProperties||[]),props:clone(node.props||{})},source:{filename,nodeId:node.id,selector:node.meta?.className?`.${String(node.meta.className).split(/\s+/)[0]}`:null,symbolPath:node.meta?.sourceSymbol||null},children:(node.children||[]).map(c=>designerNodeToNeutral(c,filename))});
}
export function designerProjectToNeutral(project,{pageId=null}={}){const page=pageId?(project.pages||[]).find(p=>p.id===pageId):(project.pages||[])[0];if(!page)return createNeutralDocument({backend:'astro'});const root=createNeutralNode({type:'root',tag:'root',name:page.name||'Page',children:(page.root?.children||[]).map(n=>designerNodeToNeutral(n,page.filename||'index.astro'))});return createNeutralDocument({backend:project.workspace?.roundTrip?.backend||'astro',filename:page.filename||'index.astro',root,metadata:{projectName:project.name,pageId:page.id}});}

export function replaceDesignerProjectContents(target,source){for(const key of Object.keys(target))delete target[key];Object.assign(target,clone(source));return target;}
