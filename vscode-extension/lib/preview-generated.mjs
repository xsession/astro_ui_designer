import fs from 'node:fs';
import path from 'node:path';

export function sourceHash(s){let h=0x811c9dc5;for(let i=0;i<s.length;i++){h^=s.charCodeAt(i);h=Math.imul(h,0x01000193)>>>0}return h.toString(16).padStart(8,'0')}
function safeFile(root,relative){
  if(typeof relative!=='string'||path.isAbsolute(relative)||!/\.js$/i.test(relative)||/(?:^|\/)generated\//i.test(relative))throw new Error('Generated edit requires an editable JavaScript source file.');
  const base=fs.realpathSync(root),file=fs.realpathSync(path.resolve(base,relative)),rel=path.relative(base,file);
  if(!rel||rel==='..'||rel.startsWith('..'+path.sep)||path.isAbsolute(rel))throw new Error('Path escapes workspace.');
  const stat=fs.statSync(file);if(!stat.isFile()||stat.size>2_000_000)throw new Error('JavaScript source is unavailable or too large.');
  const tsSource=path.join(path.dirname(file),'ts',path.basename(file).replace(/\.js$/i,'.ts'));
  if(fs.existsSync(tsSource))throw new Error('This JavaScript is generated from TypeScript; edit its source instead.');
  return file;
}
function inInnerHtmlAssignment(ts,node){
  for(let parent=node.parent;parent;parent=parent.parent){
    if(ts.isBinaryExpression(parent)&&parent.operatorToken.kind===ts.SyntaxKind.EqualsToken&&ts.isPropertyAccessExpression(parent.left)&&parent.left.name.text==='innerHTML'&&parent.right.pos<=node.pos&&parent.right.end>=node.end)return true;
    if(ts.isSourceFile(parent)||ts.isBlock(parent))return false;
  }
  return false;
}
export function findGeneratedExpressions(source,filename,ts){
  const sf=ts.createSourceFile(filename,source,ts.ScriptTarget.Latest,true,ts.ScriptKind.JS),items=[];
  if(sf.parseDiagnostics.length)return items;
  function visit(node){
    if(ts.isTemplateExpression(node)&&inInnerHtmlAssignment(ts,node)){
      let previous=node.head;
      for(const span of node.templateSpans){
        const before=previous.getText(sf),after=span.literal.getText(sf);
        const tag=before.match(/<([a-z][\w:-]*)\b(?:[^>"'`]|"[^"]*"|'[^']*')*>\s*\$\{$/i);
        if(tag&&new RegExp(`^}\\s*</${tag[1]}\\s*>`,'i').test(after)){
          const prefixEnd=previous.end-2,tagEnd=source.lastIndexOf('>',prefixEnd-1);
          const tagStart=source.lastIndexOf('<',tagEnd),start=span.expression.getStart(sf),end=span.expression.end;
          if(tagStart>=previous.getStart(sf)&&tagEnd>=tagStart&&!/\/\s*>$/.test(source.slice(tagStart,tagEnd+1))&&!/\bdata-aud-source\s*=/i.test(source.slice(tagStart,tagEnd+1))&&!/^(?:area|base|br|col|embed|hr|img|input|link|meta|param|source|track|wbr)$/i.test(tag[1])){const pos=sf.getLineAndCharacterOfPosition(start);items.push({start,end,line:pos.line+1,column:pos.character+1,insert:tagEnd,tag:tag[1].toLowerCase()})}
        }
        previous=span.literal;
      }
    }
    ts.forEachChild(node,visit);
  }
  visit(sf);return items;
}
// Source ranges of static HTML chunks in innerHTML template literals.
export function generatedHtmlChunks(source,filename,ts){
  const sf=ts.createSourceFile(filename,source,ts.ScriptTarget.Latest,true,ts.ScriptKind.JS),chunks=[];
  if(sf.parseDiagnostics.length)return chunks;
  function visit(node){
    if(ts.isNoSubstitutionTemplateLiteral(node)&&inInnerHtmlAssignment(ts,node))chunks.push({start:node.getStart(sf)+1,end:node.end-1});
    else if(ts.isTemplateExpression(node)&&inInnerHtmlAssignment(ts,node)){
      chunks.push({start:node.head.getStart(sf)+1,end:node.head.end-2});
      for(const span of node.templateSpans){const part=span.literal;chunks.push({start:part.getStart(sf)+1,end:part.end-(ts.isTemplateTail(part)?1:2)})}
    }
    ts.forEachChild(node,visit);
  }
  visit(sf);return chunks.filter(x=>x.end>=x.start);
}
export function instrumentGeneratedTemplates(source,relative,ts){
  if(!ts||!source.includes('innerHTML')||!source.includes('${'))return source;
  const items=findGeneratedExpressions(source,relative,ts),hash=sourceHash(source),edits=[];
  for(const item of items){const encoded=Buffer.from(JSON.stringify([relative,item.line,item.column,hash,'js-template']),'utf8').toString('base64');edits.push([item.insert,` data-aud-source="aud64:${encoded}"`])}
  for(const [at,value] of edits.sort((a,b)=>b[0]-a[0]))source=source.slice(0,at)+value+source.slice(at);return source;
}
export function eligibleGeneratedSource(root,requestPath,content){
  let decoded;try{decoded=decodeURIComponent(new URL(requestPath,'http://localhost').pathname)}catch{return null}
  if(!decoded.endsWith('.js')||decoded.includes('\0'))return null;
  const pathname=decoded.replace(/^\/+/,''),candidates=[pathname,'web/'+pathname];
  if(pathname.startsWith('static/'))candidates.push(pathname.slice('static/'.length));
  for(const relative of candidates){try{const file=safeFile(root,relative),source=fs.readFileSync(file,'utf8');if(source===content&&!/@generated|do not edit/i.test(source.slice(0,2000)))return {relative,source}}catch{}}
  return null;
}
export async function planGeneratedExpression({root,relativePath,baselineFingerprint,line,column,expected,nextValue,locale=''}){
  if(!Number.isInteger(line)||line<1||!Number.isInteger(column)||column<1||typeof expected!=='string'||typeof nextValue!=='string'||expected===nextValue||expected.length>10000||nextValue.length>10000||typeof locale!=='string'||locale.length>100)throw new Error('Invalid generated UI edit.');
  const file=safeFile(root,relativePath),source=fs.readFileSync(file,'utf8');
  if(!baselineFingerprint||sourceHash(source)!==baselineFingerprint)throw new Error('JavaScript changed since the preview loaded. Reload the preview.');
  let ts;try{ts=await import('typescript')}catch{throw new Error('Install TypeScript to inspect generated UI expressions.')}
  const items=findGeneratedExpressions(source,relativePath,ts).filter(x=>x.line===line&&x.column===column);
  if(items.length!==1)throw new Error('Generated UI expression is no longer unique.');
  const item=items[0],expression=source.slice(item.start,item.end),escape=s=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;');
  const originalEscaped=escape(expected),replacement=escape(nextValue),localeGuard=locale?` && typeof document !== "undefined" && document.documentElement.lang === ${JSON.stringify(locale)}`:'';
  const wrapped=`((__audValue) => ((typeof __audValue === "string" || typeof __audValue === "number") && (String(__audValue) === ${JSON.stringify(expected)} || String(__audValue) === ${JSON.stringify(originalEscaped)})${localeGuard}) ? ${JSON.stringify(replacement)} : __audValue)(${expression})`;
  const nextSource=source.slice(0,item.start)+wrapped+source.slice(item.end),parsed=ts.createSourceFile(relativePath,nextSource,ts.ScriptTarget.Latest,true,ts.ScriptKind.JS);
  if(parsed.parseDiagnostics.length)throw new Error('Replacement would produce invalid JavaScript.');
  const anchor=`${relativePath}:${line}:${column}`;
  return {backend:'vanilla-js',kind:'syntax',relativePath,existingSource:source,nextSource,baselineFingerprint,changes:[{id:'generated-expression',domain:'text',property:'generated text',previousValue:expected,value:nextValue}],confidence:1,resolution:{strategy:'ast-exact-symbol',requestedTarget:anchor,matchedTarget:anchor},warnings:['Presentation edit is restricted to the observed value and document language. The original expression still runs and application data is unchanged; matching instances may also change.'],diagnostics:[],astAnchor:{exact:true,parser:'typescript',start:item.start,end:item.end}};
}
