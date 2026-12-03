// Learned plugins are data, never executable code or user-supplied regexes.
import { createNeutralDocument, createNeutralNode } from './roundtrip-neutral-ir.js';
import { registerRoundTripAdapter, getRoundTripAdapter, unregisterRoundTripAdapter } from './roundtrip-adapter-sdk.js';
import { validateTrainedPlugin, trainedAdapter } from './framework-trainer.js';

export const LEARNED_PLUGIN_STORAGE = 'astro-ui-designer.learned-frameworks.v1';
const IDENT = /^[A-Za-z_]\w*$/;
const MODULE = /^[A-Za-z_]\w*(?:\.[A-Za-z_]\w*)*$/;
const TYPES = new Set(['container','text','button','input','checkbox','radio','image']);
const fileName = f => String(f.filename || f.path || f.relativePath || '');
const fileSource = f => String(f.content ?? f.source ?? '');
function importsFor(source, module) {
  const aliases = new Set(), direct = new Set();
  for (const line of String(source).split(/\r?\n/)) {
    const imp = line.match(/^\s*import\s+([\w.]+)(?:\s+as\s+(\w+))?\s*(?:#.*)?$/);
    if (imp && (imp[1] === module || imp[1].startsWith(module + '.'))) aliases.add(imp[2] || imp[1].split('.')[0]);
    const from = line.match(/^\s*from\s+([\w.]+)\s+import\s+([\w.,\s]+?)(?:\s*#.*)?$/);
    if (from && (from[1] === module || from[1].startsWith(module + '.'))) {
      for (const part of from[2].split(',')) { const bits=part.trim().split(/\s+as\s+/); if(IDENT.test(bits[0]||'') && IDENT.test(bits.at(-1)||'')) { if (/^[A-Z]/.test(bits[0]) && !/^(?:QtWidgets|QtCore|QtGui)$/.test(bits[0])) direct.add(bits.at(-1)); else aliases.add(bits.at(-1)); } }
    }
  }
  return {aliases, direct};
}
function classify(name) {
  if (/check/i.test(name)) return 'checkbox';
  if (/radio/i.test(name)) return 'radio';
  if (/button/i.test(name)) return 'button';
  if (/entry|lineedit|input|spin|combo|textedit/i.test(name)) return 'input';
  if (/label|text|caption/i.test(name)) return 'text';
  if (/image|picture/i.test(name)) return 'image';
  return 'container';
}
function statements(source) {
  const out=[]; let lineNo=0;
  for(const line of String(source).split(/\r?\n/)) {
    lineNo++;
    const m=line.match(/^\s*((?:self\.)?[A-Za-z_]\w*)\s*=\s*([A-Za-z_]\w*(?:\.[A-Za-z_]\w*)*)\s*\((.*)$/);
    if(m)out.push({symbol:m[1],call:m[2],args:m[3],line:lineNo});
  }
  return out;
}
function isConstructor(call, imports) {
  const parts=call.split('.'), name=parts.at(-1);
  return /^[A-Z]/.test(name) && ((parts.length>1&&imports.aliases.has(parts[0])) || (parts.length===1&&imports.direct.has(name)));
}
function stringLiteral(args) {
  const match=String(args).match(/(?:\b(?:text|title|label)\s*=\s*)?(["'])([^"'\\\r\n]*(?:\\.[^"'\\\r\n]*)*)\1/);
  return match ? match[2].replace(/\\([\\"'])/g,'$1').replace(/\\n/g,'\n') : '';
}
export function validateLearnedPlugin(spec) {
  if(spec&&spec.version===2) return validateTrainedPlugin(spec);
  if(!spec || typeof spec!=='object' || spec.version!==1 || spec.language!=='python') throw new Error('Unsupported learned plugin format.');
  if(!/^learned\.[a-z0-9][a-z0-9-]{0,62}$/.test(spec.id||'')) throw new Error('Invalid learned plugin id.');
  if(typeof spec.label!=='string'||!spec.label.trim()||spec.label.length>120) throw new Error('A framework label is required.');
  if(typeof spec.module!=='string'||spec.module.length>160||!MODULE.test(spec.module)) throw new Error('Enter a Python import module such as pyqtgraph or PyQt5.');
  if(!Array.isArray(spec.classes)||!spec.classes.length||spec.classes.length>300) throw new Error('The plugin needs between 1 and 300 observed widget classes.');
  if(!Array.isArray(spec.methods)||spec.methods.length>300) throw new Error('Invalid learned methods.');
  for(const entry of [...spec.classes,...spec.methods]) if(!entry||!IDENT.test(entry.name||'')||entry.name.length>100||!TYPES.has(entry.type)) throw new Error('Invalid learned widget rule.');
  return {version:1,id:spec.id,label:spec.label.trim(),language:'python',module:spec.module,classes:spec.classes.map(x=>({name:x.name,type:x.type})),methods:spec.methods.map(x=>({name:x.name,type:x.type}))};
}
export function learnFrameworkPlugin(files,{module,label}={}) {
  module=String(module||'').trim();label=String(label||module).trim();
  if(!MODULE.test(module))throw new Error('Enter a Python import module, for example pyqtgraph or PyQt5.');
  const constructors=new Map(),methods=new Map();let matchedFiles=0;
  for(const file of (files||[]).slice(0,200)) {
    if(!/\.py$/i.test(fileName(file)))continue;
    const source=fileSource(file);if(source.length>2_000_000)continue;
    const imports=importsFor(source,module);if(!imports.aliases.size&&!imports.direct.size)continue;
    matchedFiles++;const symbols=new Set();
    for(const stmt of statements(source)) {
      if(isConstructor(stmt.call,imports)){const name=stmt.call.split('.').at(-1);constructors.set(name,{name,type:classify(name)});symbols.add(stmt.symbol);}
      else {const dot=stmt.call.lastIndexOf('.'),parent=stmt.call.slice(0,dot),name=stmt.call.slice(dot+1);if(dot>0&&symbols.has(parent)&&/^add[A-Z_]/.test(name)){methods.set(name,{name,type:classify(name)});symbols.add(stmt.symbol);}}
    }
  }
  if(!matchedFiles)throw new Error(`No Python files import ${module}.`);
  if(!constructors.size)throw new Error('No assigned widget constructors were found. Try a module or example with explicit widget assignments.');
  const slug=module.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,63);
  const plugin=validateLearnedPlugin({version:1,id:`learned.${slug}`,label,language:'python',module,classes:[...constructors.values()].slice(0,300),methods:[...methods.values()].slice(0,300)});
  return {plugin,report:{matchedFiles,classes:plugin.classes.length,methods:plugin.methods.length,warnings:['Only assigned Python widget constructors, simple parent links, literal text and observed add-methods are imported. Runtime behavior, complex layouts and source write-back require a dedicated adapter.']}};
}
export function importLearnedPython(files,spec,entryFile='') {
  spec=validateLearnedPlugin(spec);
  const matches=(files||[]).filter(f=>/\.py$/i.test(fileName(f)) && (importsFor(fileSource(f),spec.module).aliases.size||importsFor(fileSource(f),spec.module).direct.size));
  const file=entryFile?matches.find(f=>fileName(f)===entryFile):matches[0];
  const root=createNeutralNode({type:'root',tag:'root',name:'Root'}),diagnostics=[];
  if(!file)throw new Error(entryFile?`The selected entry file does not import ${spec.module}.`:`No source file imports ${spec.module}.`);
  const filename=fileName(file),source=fileSource(file),imports=importsFor(source,spec.module),classes=new Map(spec.classes.map(x=>[x.name,x])),methods=new Map(spec.methods.map(x=>[x.name,x])),nodes=new Map(),pending=[];
  for(const stmt of statements(source)) {
    const parts=stmt.call.split('.'),name=parts.at(-1);let rule,parent='';
    if(isConstructor(stmt.call,imports)) {rule=classes.get(name);const arg=stmt.args.match(/^\s*((?:self\.)?[A-Za-z_]\w*)\s*[,)]/);if(arg)parent=arg[1];}
    else if(parts.length>1) {parent=parts.slice(0,-1).join('.');if(nodes.has(parent))rule=methods.get(name);}
    if(!rule)continue;
    const text=stringLiteral(stmt.args);const node=createNeutralNode({type:rule.type,tag:name,name:stmt.symbol,text,source:{filename,line:stmt.line,symbolPath:stmt.symbol,backend:spec.id}});
    if(rule.type==='container'&&text)node.children.push(createNeutralNode({type:'text',tag:'label',name:`${stmt.symbol} title`,text,source:{filename,line:stmt.line,backend:spec.id}}));
    const owner=nodes.get(parent)||null;nodes.set(stmt.symbol,node);pending.push({node,owner});
  }
  for(const {node,owner} of pending){if(owner)owner.children.push(node);else root.children.push(node);}
  for(const line of source.split(/\r?\n/)){const m=line.match(/^\s*((?:self\.)?[A-Za-z_]\w*)\.set(?:Text|WindowTitle)\s*\((.*)$/);if(m&&nodes.has(m[1]))nodes.get(m[1]).text=stringLiteral(m[2]);}
  diagnostics.push('Learned import is a static approximation; callbacks, dynamic layouts, preview, and source write-back are not implemented.');
  return createNeutralDocument({backend:spec.id,filename,root,diagnostics,metadata:{learned:true,module:spec.module}});
}
export function activateLearnedPlugin(input) {
  const spec=validateLearnedPlugin(input),existing=getRoundTripAdapter(spec.id);
  if(existing&&!existing.metadata?.learned)throw new Error('A built-in adapter already uses this id.');
  if(spec.version===2) return registerRoundTripAdapter(trainedAdapter(spec),{replace:Boolean(existing)});
  return registerRoundTripAdapter({id:spec.id,label:spec.label,family:'python',extensions:['.py'],priority:10,metadata:{learned:true,module:spec.module},capabilities:{supported:['Static Python widget assignments and literal text'],partial:['Simple parent links and observed add-methods'],unsupported:['Runtime behavior','Live preview','Source write-back']},detect:files=>(files||[]).some(f=>/\.py$/i.test(fileName(f))&&(importsFor(fileSource(f),spec.module).aliases.size||importsFor(fileSource(f),spec.module).direct.size))?0.9:0,importNeutral:({files,entryFile})=>importLearnedPython(files,spec,entryFile)}, {replace:Boolean(existing)});
}
export function readLearnedPlugins(storage=globalThis.localStorage) {
  try {const value=JSON.parse(storage?.getItem(LEARNED_PLUGIN_STORAGE)||'[]');if(!Array.isArray(value))return [];return value.slice(0,100).flatMap(item=>{try{return [validateLearnedPlugin(item)]}catch{return []}});}catch{return []}
}
export function saveLearnedPlugin(spec,storage=globalThis.localStorage) {
  const valid=validateLearnedPlugin(spec);if(!storage)throw new Error('Plugin storage is unavailable.');
  const existing=getRoundTripAdapter(valid.id);if(existing&&!existing.metadata?.learned)throw new Error('An existing adapter uses this id.');
  const list=readLearnedPlugins(storage).filter(item=>item.id!==valid.id);if(list.length>=100)throw new Error('Plugin storage is full.');list.push(valid);storage.setItem(LEARNED_PLUGIN_STORAGE,JSON.stringify(list));activateLearnedPlugin(valid);return valid;
}
export function removeLearnedPlugin(id,storage=globalThis.localStorage) {const list=readLearnedPlugins(storage).filter(x=>x.id!==id);storage.setItem(LEARNED_PLUGIN_STORAGE,JSON.stringify(list));if(getRoundTripAdapter(id)?.metadata?.learned)unregisterRoundTripAdapter(id);}
export function restoreLearnedPlugins(storage=globalThis.localStorage) {const loaded=[];for(const spec of readLearnedPlugins(storage)){try{activateLearnedPlugin(spec);loaded.push(spec)}catch{}}return loaded;}
