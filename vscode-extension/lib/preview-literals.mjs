import { requireTypeScriptCompiler } from './typescript-compiler.mjs';
import fs from 'node:fs';
import path from 'node:path';
import {generatedHtmlChunks,eligibleGeneratedSource} from './preview-generated.mjs';

function fingerprint(content){let h=0x811c9dc5;for(let i=0;i<content.length;i++){h^=content.charCodeAt(i);h=Math.imul(h,0x01000193)>>>0}return h.toString(16).padStart(8,'0')}
function sourceFile(root,relativePath){
  if(typeof relativePath!=='string'||!relativePath||path.isAbsolute(relativePath)||!/[.](?:tsx?|jsx?|json|html?)$/i.test(relativePath))throw new Error('Invalid source path.');
  const base=fs.realpathSync(root),file=fs.realpathSync(path.resolve(base,relativePath)),rel=path.relative(base,file);
  if(!rel||rel==='..'||rel.startsWith('..'+path.sep)||path.isAbsolute(rel))throw new Error('Path escapes workspace.');
  const stat=fs.statSync(file);if(!stat.isFile()||stat.size>2_000_000)throw new Error('Source file is unavailable or too large.');return file;
}
async function compiler(){return requireTypeScriptCompiler()}
function findInSource(ts,source,filename,value){
  const isJson=/\.json$/i.test(filename);
  if(isJson){try{JSON.parse(source)}catch{return []}}
  const sf=ts.createSourceFile(filename,source,ts.ScriptTarget.Latest,true,isJson?ts.ScriptKind.JSON:/\.[jt]sx$/i.test(filename)?ts.ScriptKind.TSX:ts.ScriptKind.TS);
  if(sf.parseDiagnostics.length) return [];
  const out=[];
  function walk(n){
    if(ts.isStringLiteral(n)&&n.text===value){
      const p=n.parent;
      // Only value positions, never imports, object keys, or arbitrary expressions.
      const jsx=ts.isJsxAttribute(p)&&p.initializer===n;
      const prop=ts.isPropertyAssignment(p)&&p.initializer===n;
      const variable=ts.isVariableDeclaration(p)&&p.initializer===n;
      const conditional=ts.isConditionalExpression(p)&&(p.whenTrue===n||p.whenFalse===n);
      const fallback=ts.isBinaryExpression(p)&&p.right===n&&[ts.SyntaxKind.QuestionQuestionToken,ts.SyntaxKind.BarBarToken].includes(p.operatorToken.kind);
      const jsxExpression=ts.isJsxExpression(p)&&p.expression===n;
      if(jsx||prop||variable||conditional||fallback||jsxExpression){const start=n.getStart(sf),lc=sf.getLineAndCharacterOfPosition(start),line=lc.line+1,lines=source.split(/\r?\n/);out.push({start,end:n.end,line,column:lc.character+1,kind:isJson?'json-value':jsx?'jsx-attribute':prop?'object-property':conditional?'conditional-branch':fallback?'fallback':jsxExpression?'jsx-expression':'variable',context:lines[lc.line]?.trim().slice(0,220)||''})}
    }
    ts.forEachChild(n,walk);
  }
  walk(sf);
  if(/\.js$/i.test(filename))for(const chunk of generatedHtmlChunks(source,filename,ts)){
    const part=source.slice(chunk.start,chunk.end);if(!part.includes(value)&&!part.includes('&'))continue;
    for(const found of findHtmlLiterals(part,value)){
      const start=chunk.start+found.start,end=chunk.start+found.end,raw=source.slice(start,end);
      if(raw.includes('\\'))continue;
      const pos=sf.getLineAndCharacterOfPosition(start),lineEnd=source.indexOf('\n',end);
      out.push({...found,start,end,line:pos.line+1,column:pos.character+1,kind:found.kind==='html-text'?'template-html-text':'template-html-attribute',context:source.slice(source.lastIndexOf('\n',start-1)+1,lineEnd<0?source.length:lineEnd).trim().slice(0,220)});
    }
  }
  return out;
}

// Conservative HTML candidates: only complete text-only elements outside raw
// script/style content and comments. Never rewrite a parent with child markup.
function findHtmlLiterals(source,value){
  const masked=source.replace(/<!--[\s\S]*?(?:-->|$)|<(script|style|textarea)\b[^>]*>[\s\S]*?(?:<\/\1\s*>|$)/gi,m=>m.replace(/[^\r\n]/g,' '));
  const decode=s=>s.replace(/&(?:amp|lt|gt|quot|apos|nbsp|#39|#\d+|#x[0-9a-f]+);/gi,m=>{const key=m.slice(1,-1).toLowerCase(),named={amp:'&',lt:'<',gt:'>',quot:'"',apos:"'",nbsp:'\u00a0','#39':"'"};if(named[key])return named[key];const n=key.startsWith('#x')?parseInt(key.slice(2),16):parseInt(key.slice(1),10);return Number.isFinite(n)&&n<=0x10ffff?String.fromCodePoint(n):m});
  const results=[],re=/<([a-z][\w:-]*)\b(?:[^>"']|"[^"]*"|'[^']*')*>([^<>]*)<\/\1\s*>/gi;let m;
  while((m=re.exec(masked))){const inner=m[2],trimmed=inner.trim();if(!trimmed||decode(trimmed)!==value)continue;const start=m.index+m[0].lastIndexOf('</')-inner.length+inner.indexOf(trimmed),end=start+trimmed.length,before=source.slice(0,start),line=before.split('\n').length,column=start-before.lastIndexOf('\n'),context=source.slice(source.lastIndexOf('\n',start-1)+1,source.indexOf('\n',end)<0?source.length:source.indexOf('\n',end)).trim().slice(0,220);results.push({start,end,line,column,kind:'html-text',context})}
  const tags=/<[a-z][\w:-]*\b(?:[^>"']|"[^"]*"|'[^']*')*>/gi;let tag;
  while((tag=tags.exec(masked))){
    const text=tag[0],head=/^<[a-z][\w:-]*/i.exec(text);let i=head[0].length;const titles=[];
    while(i<text.length){while(i<text.length&&/[\s/]/.test(text[i]))i++;if(i>=text.length||text[i]==='>')break;const start=i;while(i<text.length&&!/[\s=/>]/.test(text[i]))i++;const name=text.slice(start,i).toLowerCase();if(i===start){i++;continue}while(/\s/.test(text[i]||''))i++;if(text[i]!=='=')continue;i++;while(/\s/.test(text[i]||''))i++;const quote=text[i];if(quote==='"'||quote==="'"){i++;const from=i;while(i<text.length&&text[i]!==quote)i++;const to=i;if(name==='title')titles.push({from,to,quote});if(i<text.length)i++}else{while(i<text.length&&!/[\s>]/.test(text[i]))i++}
    }
    if(titles.length!==1)continue;const item=titles[0];if(decode(text.slice(item.from,item.to))!==value)continue;const start=tag.index+item.from,end=tag.index+item.to,before=source.slice(0,start),line=before.split('\n').length,column=start-before.lastIndexOf('\n'),lineEnd=source.indexOf('\n',end),context=source.slice(source.lastIndexOf('\n',start-1)+1,lineEnd<0?source.length:lineEnd).trim().slice(0,220);results.push({start,end,line,column,kind:'html-attribute',quote:item.quote,context});
  }
  return results;
}
export async function findPreviewLiterals({root,files,value}){
  if(typeof value!=='string'||!value.trim()||value.length>1000)throw new Error('Select an element with displayed text or a tooltip.');
  if(!Array.isArray(files)||files.length>5000)throw new Error('Invalid source file list.');
  let ts=null,compilerError='';try{ts=await compiler()}catch(error){compilerError=error.message}const matches=[];let skipped=0;
  for(const filename of [...new Set(files)]){
    if(typeof filename!=='string'||!/[.](?:tsx?|jsx?|json|html?)$/i.test(filename))continue;
    try{if(!ts&&!/\.html?$/i.test(filename)){skipped++;continue}const source=fs.readFileSync(sourceFile(root,filename),'utf8');if(!source.includes(value)&&!source.includes('\\')&&!source.includes('&'))continue;const candidates=/\.html?$/i.test(filename)?findHtmlLiterals(source,value):findInSource(ts,source,filename,value);for(const item of candidates){if(item.kind.startsWith('template-html-')&&!eligibleGeneratedSource(root,'/'+filename,source))continue;matches.push({...item,relativePath:filename,fingerprint:fingerprint(source)})}}
    catch{skipped++}
  }
  return {matches:matches.slice(0,200),truncated:matches.length>200,skipped,compilerError:!ts&&files.some(f=>typeof f==='string'&&/\.(?:tsx?|jsx?|json)$/i.test(f))?compilerError:''};
}
export async function planPreviewLiteral({root,candidate,value,nextValue}){
  if(typeof value!=='string'||!value||typeof nextValue!=='string'||nextValue.length>10000||value===nextValue)throw new Error('Enter a different replacement value.');
  const file=sourceFile(root,candidate?.relativePath),source=fs.readFileSync(file,'utf8');
  if(fingerprint(source)!==candidate.fingerprint)throw new Error('Source changed since the candidate search. Search again.');
  const isHtml=/\.html?$/i.test(candidate.relativePath),ts=isHtml?null:await compiler(),candidates=isHtml?findHtmlLiterals(source,value):findInSource(ts,source,candidate.relativePath,value),item=candidates.find(x=>x.start===candidate.start&&x.end===candidate.end&&x.kind===candidate.kind);
  if(!item)throw new Error('The selected source literal no longer matches. Search again.');
  if(item.kind.startsWith('template-html-')&&!eligibleGeneratedSource(root,'/'+candidate.relativePath,source))throw new Error('Generated JavaScript requires editing its original source.');
  const escaped=nextValue.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
  let replacement=(item.kind==='html-text'||item.kind==='template-html-text')?escaped:(item.kind==='html-attribute'||item.kind==='template-html-attribute')?(item.quote==='"'?escaped.replaceAll('"','&quot;'):escaped.replaceAll("'",'&#39;')):item.kind==='jsx-attribute'?`"${nextValue.replaceAll('&','&amp;').replaceAll('"','&quot;').replaceAll('<','&lt;').replaceAll('>','&gt;')}"`:JSON.stringify(nextValue);
  if(item.kind.startsWith('template-html-'))replacement=replacement.replaceAll('\\','\\\\').replaceAll('`','\\`').replaceAll('${','\\${');
  const nextSource=source.slice(0,item.start)+replacement+source.slice(item.end);
  if(item.kind==='json-value'){try{JSON.parse(nextSource)}catch{throw new Error('Replacement would produce invalid JSON.')}}
  if(!isHtml){const check=ts.createSourceFile(candidate.relativePath,nextSource,ts.ScriptTarget.Latest,true,item.kind==='json-value'?ts.ScriptKind.JSON:/\.[jt]sx$/i.test(candidate.relativePath)?ts.ScriptKind.TSX:ts.ScriptKind.TS);if(check.parseDiagnostics.length)throw new Error('Replacement would produce invalid source.');}
  const anchor=`${candidate.relativePath}:${item.line}:${item.column}`;
  return {backend:isHtml?'vanilla-js':'react',kind:'syntax',relativePath:candidate.relativePath,existingSource:source,nextSource,baselineFingerprint:candidate.fingerprint,changes:[{id:'literal',domain:'text',property:item.kind,previousValue:value,value:nextValue}],confidence:1,resolution:{strategy:'ast-exact-symbol',requestedTarget:anchor,matchedTarget:anchor},warnings:['A matching source literal was selected manually. Review whether this value is used elsewhere.'],diagnostics:[],astAnchor:{exact:true,parser:isHtml?'html-literal':'typescript',start:item.start,end:item.end}};
}

// Persist a presentation-only edit at the exact JSX expression that rendered it.
// The original expression still runs exactly once; other values/locales pass through.
export async function planRuntimeExpression({root,relativePath,baselineFingerprint,line,column,kind,expected,nextValue,locale=''}){
  if(!/\.[jt]sx$/i.test(String(relativePath||'')))throw new Error('Persistent runtime edits require a JSX or TSX source file.');
  if(!['text','tooltip'].includes(kind)||typeof expected!=='string'||typeof nextValue!=='string'||expected===nextValue||expected.length>10000||nextValue.length>10000||typeof locale!=='string'||locale.length>100)throw new Error('Invalid runtime edit.');
  if(!Number.isInteger(line)||line<1||!Number.isInteger(column)||column<1)throw new Error('Invalid source location.');
  const file=sourceFile(root,relativePath),source=fs.readFileSync(file,'utf8');
  if(!baselineFingerprint||fingerprint(source)!==baselineFingerprint)throw new Error('Source changed since import. Reimport the project.');
  const ts=await compiler(),sf=ts.createSourceFile(relativePath,source,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);
  if(sf.parseDiagnostics.length)throw new Error('The JSX source contains syntax errors.');
  const matches=[];
  function visit(n){
    if(ts.isJsxOpeningElement(n)||ts.isJsxSelfClosingElement(n)){
      const pos=sf.getLineAndCharacterOfPosition(n.getStart(sf));if(pos.line+1===line&&pos.character+1===column)matches.push(n);
    }
    ts.forEachChild(n,visit);
  }
  visit(sf);if(matches.length!==1)throw new Error('The rendered element no longer has a unique JSX source location.');
  const opening=matches[0];let jsx;
  if(kind==='tooltip'){
    const attrs=opening.attributes.properties.filter(a=>ts.isJsxAttribute(a)&&a.name.getText(sf)==='title');
    if(attrs.length===1&&attrs[0].initializer&&ts.isJsxExpression(attrs[0].initializer))jsx=attrs[0].initializer;
  }else if(ts.isJsxOpeningElement(opening)&&ts.isJsxElement(opening.parent)){
    const children=opening.parent.children.filter(c=>!ts.isJsxText(c)||c.text.trim());
    if(children.length===1&&ts.isJsxExpression(children[0]))jsx=children[0];
  }
  if(!jsx?.expression||jsx.dotDotDotToken)throw new Error('This element needs one dynamic JSX expression. Use a source literal edit for static text, or edit the source directly.');
  const expression=jsx.expression.getText(sf),start=jsx.expression.getStart(sf),end=jsx.expression.end;
  const localeGuard=locale?` && typeof document !== "undefined" && document.documentElement.lang === ${JSON.stringify(locale)}`:'';
  const wrapped=`((__audValue) => (__audValue != null && (typeof __audValue === "string" || typeof __audValue === "number") && String(__audValue) === ${JSON.stringify(expected)}${localeGuard}) ? ${JSON.stringify(nextValue)} : __audValue)(${expression})`;
  const nextSource=source.slice(0,start)+wrapped+source.slice(end),check=ts.createSourceFile(relativePath,nextSource,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);
  if(check.parseDiagnostics.length)throw new Error('The edit would produce invalid JSX.');
  const anchor=`${relativePath}:${line}:${column}`,scope=locale?`only when document language is ${locale}`:'for any document language';
  return {backend:'react',kind:'syntax',relativePath,existingSource:source,nextSource,baselineFingerprint,changes:[{id:'runtime-expression',domain:'text',property:kind,previousValue:expected,value:nextValue}],confidence:1,resolution:{strategy:'ast-exact-symbol',requestedTarget:anchor,matchedTarget:anchor},warnings:[`Presentation edit applies when the computed value equals the observed value, ${scope}. The original expression still runs; application data is unchanged. Shared component instances with the same value are also affected.`],diagnostics:[],astAnchor:{exact:true,parser:'typescript',start,end}};
}
