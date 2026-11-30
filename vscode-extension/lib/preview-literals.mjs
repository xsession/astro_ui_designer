import fs from 'node:fs';
import path from 'node:path';

function fingerprint(content){let h=0x811c9dc5;for(let i=0;i<content.length;i++){h^=content.charCodeAt(i);h=Math.imul(h,0x01000193)>>>0}return h.toString(16).padStart(8,'0')}
function sourceFile(root,relativePath){
  if(typeof relativePath!=='string'||!relativePath||path.isAbsolute(relativePath)||!/[.](?:tsx?|jsx?)$/i.test(relativePath))throw new Error('Invalid source path.');
  const base=fs.realpathSync(root),file=fs.realpathSync(path.resolve(base,relativePath)),rel=path.relative(base,file);
  if(!rel||rel==='..'||rel.startsWith('..'+path.sep)||path.isAbsolute(rel))throw new Error('Path escapes workspace.');
  const stat=fs.statSync(file);if(!stat.isFile()||stat.size>2_000_000)throw new Error('Source file is unavailable or too large.');return file;
}
async function compiler(){try{return await import('typescript')}catch{throw new Error('Install the optional TypeScript dependency to search React source literals.')}}
function findInSource(ts,source,filename,value){
  const sf=ts.createSourceFile(filename,source,ts.ScriptTarget.Latest,true,/\.[jt]sx$/i.test(filename)?ts.ScriptKind.TSX:ts.ScriptKind.TS);
  if(sf.parseDiagnostics.length) return [];
  const out=[];
  function walk(n){
    if(ts.isStringLiteral(n)&&n.text===value){
      const p=n.parent;
      // Only value positions, never imports, object keys, or arbitrary expressions.
      const jsx=ts.isJsxAttribute(p)&&p.initializer===n;
      const prop=ts.isPropertyAssignment(p)&&p.initializer===n;
      const variable=ts.isVariableDeclaration(p)&&p.initializer===n;
      if(jsx||prop||variable){const start=n.getStart(sf),lc=sf.getLineAndCharacterOfPosition(start),line=lc.line+1,lines=source.split(/\r?\n/);out.push({start,end:n.end,line,column:lc.character+1,kind:jsx?'jsx-attribute':prop?'object-property':'variable',context:lines[lc.line]?.trim().slice(0,220)||''})}
    }
    ts.forEachChild(n,walk);
  }
  walk(sf);return out;
}
export async function findPreviewLiterals({root,files,value}){
  if(typeof value!=='string'||!value.trim()||value.length>1000)throw new Error('Select an element with displayed text or a tooltip.');
  if(!Array.isArray(files)||files.length>5000)throw new Error('Invalid source file list.');
  const ts=await compiler(),matches=[];let skipped=0;
  for(const filename of [...new Set(files)]){
    if(typeof filename!=='string'||!/[.](?:tsx?|jsx?)$/i.test(filename))continue;
    try{const source=fs.readFileSync(sourceFile(root,filename),'utf8');if(!source.includes(value))continue;for(const item of findInSource(ts,source,filename,value))matches.push({...item,relativePath:filename,fingerprint:fingerprint(source)});}
    catch{skipped++}
  }
  return {matches:matches.slice(0,200),truncated:matches.length>200,skipped};
}
export async function planPreviewLiteral({root,candidate,value,nextValue}){
  if(typeof value!=='string'||!value||typeof nextValue!=='string'||nextValue.length>10000||value===nextValue)throw new Error('Enter a different replacement value.');
  const file=sourceFile(root,candidate?.relativePath),source=fs.readFileSync(file,'utf8');
  if(fingerprint(source)!==candidate.fingerprint)throw new Error('Source changed since the candidate search. Search again.');
  const ts=await compiler(),item=findInSource(ts,source,candidate.relativePath,value).find(x=>x.start===candidate.start&&x.end===candidate.end&&x.kind===candidate.kind);
  if(!item)throw new Error('The selected source literal no longer matches. Search again.');
  const replacement=item.kind==='jsx-attribute'?`"${nextValue.replaceAll('&','&amp;').replaceAll('"','&quot;').replaceAll('<','&lt;').replaceAll('>','&gt;')}"`:JSON.stringify(nextValue);
  const nextSource=source.slice(0,item.start)+replacement+source.slice(item.end),check=ts.createSourceFile(candidate.relativePath,nextSource,ts.ScriptTarget.Latest,true,/\.[jt]sx$/i.test(candidate.relativePath)?ts.ScriptKind.TSX:ts.ScriptKind.TS);
  if(check.parseDiagnostics.length)throw new Error('Replacement would produce invalid source.');
  const anchor=`${candidate.relativePath}:${item.line}:${item.column}`;
  return {backend:'react',kind:'syntax',relativePath:candidate.relativePath,existingSource:source,nextSource,baselineFingerprint:candidate.fingerprint,changes:[{id:'literal',domain:'text',property:item.kind,previousValue:value,value:nextValue}],confidence:1,resolution:{strategy:'ast-exact-symbol',requestedTarget:anchor,matchedTarget:anchor},warnings:['A matching source literal was selected manually. Review whether this value is used elsewhere.'],diagnostics:[],astAnchor:{exact:true,parser:'typescript',start:item.start,end:item.end}};
}
