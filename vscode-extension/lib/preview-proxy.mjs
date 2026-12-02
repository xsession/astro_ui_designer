import { compatibleTypeScript, loadTypeScriptCompiler } from './typescript-compiler.mjs';
import http from 'node:http';
import https from 'node:https';
import net from 'node:net';
import tls from 'node:tls';
import path from 'node:path';
import crypto from 'node:crypto';
import {eligibleGeneratedSource,instrumentGeneratedTemplates} from './preview-generated.mjs';

// Vite 6's React transform can insert lines before JSX compilation. Resolve
// generated call positions through its inline map instead of trusting jsxDEV's
// intermediate line numbers. Unsupported or multi-source maps use the metadata.
function inlineSourceMap(code){
  const match=code.match(/sourceMappingURL=data:application\/json[^,]*;base64,([^\s]+)/);if(!match)return null;
  try{
    const map=JSON.parse(Buffer.from(match[1],'base64').toString('utf8'));
    if(map.version!==3||!Array.isArray(map.sources)||typeof map.mappings!=='string')return null;
    const chars='ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/',lines=[];let source=0,originalLine=0,originalColumn=0;
    for(const line of map.mappings.split(';')){let column=0;const segments=[];
      for(const segment of line.split(',')){if(!segment)continue;const fields=[];let value=0,shift=0;
        for(const c of segment){const digit=chars.indexOf(c);if(digit<0||shift>30)throw new Error('Bad source map');value+=(digit&31)*2**shift;if(digit&32){shift+=5;continue}fields.push(value&1?-(value>>1):(value>>1));value=0;shift=0}
        if(shift||!fields.length)throw new Error('Bad source map');column+=fields[0];
        if(fields.length>=4){source+=fields[1];originalLine+=fields[2];originalColumn+=fields[3];segments.push({column,source,line:originalLine,columnOriginal:originalColumn})}
      }
      lines.push(segments);
    }
    return (line,column,filename)=>{const candidates=lines[line]||[];let found=null;for(const item of candidates){if(item.column>column)break;found=item}if(!found||found.line<0||found.columnOriginal<0)return null;const original=map.sources[found.source];if(typeof original!=='string'||path.basename(original)!==path.basename(filename))return null;return {line:found.line+1,column:found.columnOriginal+1}};
  }catch{return null}
}
// Vite's development JSX contains original source locations. Add locations only
// to intrinsic DOM elements, leaving component props and application code intact.
export function instrumentReact(code, root, ts){
  ts=compatibleTypeScript(ts);if(!ts||!/\b_?jsxDEV\s*\(/.test(code))return code;
  const file=ts.createSourceFile('preview.js',code,ts.ScriptTarget.Latest,true,ts.ScriptKind.JS), edits=[],trace=inlineSourceMap(code);
  const property=(obj,name)=>obj.properties.find(p=>p.name && (p.name.text===name));
  function visit(n){
    if(ts.isCallExpression(n)&&/^(?:_?jsxDEV)$/.test(n.expression.getText(file))&&n.arguments.length>=5){
      const [tag,props,,,loc]=n.arguments;
      if(ts.isStringLiteral(tag)&&ts.isObjectLiteralExpression(props)&&ts.isObjectLiteralExpression(loc)){
        const f=property(loc,'fileName')?.initializer,l=property(loc,'lineNumber')?.initializer,c=property(loc,'columnNumber')?.initializer;
        if(f&&ts.isStringLiteral(f)&&l&&ts.isNumericLiteral(l)&&c&&ts.isNumericLiteral(c)){
          const rel=path.relative(root,f.text);
          if(rel&&!rel.startsWith('..'+path.sep)&&rel!=='..'&&!path.isAbsolute(rel)){
            const generated=file.getLineAndCharacterOfPosition(n.getStart(file)),original=trace?.(generated.line,generated.character,f.text);
            const value=JSON.stringify(JSON.stringify([rel.split(path.sep).join('/'),original?.line??Number(l.text),original?.column??Number(c.text)]));
            edits.push([props.getStart(file)+1,`"data-aud-source":${value},`]);
          }
        }
      }
    }
    ts.forEachChild(n,visit);
  }
  visit(file);for(const [at,value] of edits.sort((a,b)=>b[0]-a[0]))code=code.slice(0,at)+value+code.slice(at);return code;
}
// Overrides are deliberately bound to a concrete live DOM element. They never
// write source or application state, and are discarded when that element leaves.
export function previewBridge(token){
  let active=false,box,selected=null,selectionId=0;
  const overrides=new Map();
  const send=(type,extra={})=>parent.postMessage({type,token,selectionId,...extra},'*');
  function read(el,kind){return kind==='text'?el.textContent:el.getAttribute('title')}
  function write(el,kind,value){if(kind==='text')el.firstChild.nodeValue=value;else if(value===null)el.removeAttribute('title');else el.setAttribute('title',value)}
  function actualTarget(kind){return kind==='text'?selected:selected?.closest('[title]')}
  function invalid(el,kind){return !el?.isConnected||(kind==='text'&&(el.childNodes.length!==1||el.firstChild?.nodeType!==Node.TEXT_NODE))}
  const observer=new MutationObserver(()=>{
    for(const [el,entry] of overrides){
      if(!el.isConnected){overrides.delete(el);send('aud-preview-override-lost');continue}
      for(const kind of ['text','tooltip']){const item=entry[kind];if(!item)continue;
        if(invalid(el,kind)){delete entry[kind];send('aud-preview-override-lost');continue}
        const value=read(el,kind);if(value!==item.value){item.original=value;write(el,kind,item.value)}
      }
      if(!entry.text&&!entry.tooltip)overrides.delete(el);
    }
  });
  observer.observe(document,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:['title']});
  addEventListener('message',e=>{
    if(e.source!==parent||e.data?.token!==token)return;
    if(e.data.type==='aud-select-mode'){active=!!e.data.active;if(!active&&box)box.style.display='none';return}
    if(e.data.type==='aud-preview-capture'){
      const file=e.data.file,requestId=e.data.requestId;
      if(typeof file!=='string'||file.length>2048){send('aud-preview-capture-result',{requestId,ok:false});return}
      const domMode=e.data.mode==='dom',records=[],seen=new WeakMap();
      for(const el of document.querySelectorAll(domMode?'body *':'[data-aud-source]')){
        let loc;if(!domMode){try{loc=JSON.parse(sourceOf(el))}catch{continue}if(!Array.isArray(loc)||loc.length!==3||loc[0]!==file||!Number.isInteger(loc[1])||!Number.isInteger(loc[2]))continue}
        const children=[...el.childNodes],textIndexes=children.map((child,index)=>child.nodeType===Node.TEXT_NODE?index:-1).filter(index=>index>=0&&String(children[index].nodeValue||'').trim()),elementIndexes=children.map((child,index)=>child.nodeType===1?index:-1).filter(index=>index>=0);
        const textOnly=textIndexes.length>0&&!elementIndexes.length,textBefore=textIndexes.length&&elementIndexes.length&&textIndexes.at(-1)<elementIndexes[0],textAfter=textIndexes.length&&elementIndexes.length&&textIndexes[0]>elementIndexes.at(-1),textPosition=textOnly||textBefore?'before':textAfter?'after':'';
        const directText=textPosition?textIndexes.map(index=>children[index].nodeValue||'').join('').slice(0,1000):null;
        const tag=String(el.tagName||'').toLowerCase(),inputType=String(el.type||'').toLowerCase();
        const captureValue=['input','textarea','select','option'].includes(tag)&&!(tag==='input'&&['password','file','hidden'].includes(inputType));
        const visible=tag==='option'||Boolean(el.getClientRects().length),value=captureValue&&visible&&typeof el.value==='string'?el.value.slice(0,1000):null,checked=tag==='input'&&visible&&['checkbox','radio'].includes(inputType)?Boolean(el.checked):null;
        const style={};for(const key of ['grid-template-columns','grid-template-rows','grid-column','grid-row','flex-basis','width','height','min-width','min-height','max-width','max-height']){const value=el.style?.getPropertyValue(key);if(value&&value.length<=200)style[key]=value}
        let parentElement=el.parentElement;while(parentElement&&!seen.has(parentElement))parentElement=parentElement.parentElement;
        const parentRecord=parentElement?seen.get(parentElement):null,id=records.length+1;
        if(domMode){const display=getComputedStyle(el).display;if(display&&display.length<=200)style.display=display}
        const data={};if(domMode)for(const attr of [...(el.attributes||[])])if(/^data-[\w-]+$/i.test(attr.name)&&!/^data-aud-/i.test(attr.name)&&!/(?:token|secret|password|credential)/i.test(attr.name)&&attr.value.length<=256)data[attr.name]=attr.value;
        records.push({id,parentId:parentRecord?.id||null,line:loc?.[1]||0,column:loc?.[2]||0,parent:!domMode&&parentRecord?{line:parentRecord.line,column:parentRecord.column}:null,tag:domMode?tag:'',domId:domMode?String(el.id||'').slice(0,512):'',classes:domMode?[...el.classList].slice(0,40).map(x=>x.slice(0,128)):null,data,textOnly,textPosition,text:visible?directText:null,value,checked,disabled:typeof el.disabled==='boolean'?el.disabled:null,style});seen.set(el,records.at(-1));
        if(records.length>10000){send('aud-preview-capture-result',{requestId,ok:false,message:'Too many rendered elements to capture safely.'});return}
      }
      send('aud-preview-capture-result',{requestId,ok:true,records});return;
    }
    if((e.data.type==='aud-preview-override'||e.data.type==='aud-preview-reset'||e.data.type==='aud-preview-get-override')&&e.data.selectionId!==selectionId){send('aud-preview-override-result',{ok:false,message:'Selection changed. Select the element again.'});return}
    if(e.data.type==='aud-preview-get-override'){const kind=e.data.kind,el=['text','tooltip'].includes(kind)?actualTarget(kind):null,item=el&&overrides.get(el)?.[kind];send('aud-preview-override-snapshot',{requestId:e.data.requestId,kind,ok:!!item&&el.isConnected,original:item?.original,value:item?.value});return}
    if(e.data.type==='aud-preview-override'){
      const kind=e.data.kind,value=e.data.value;
      if(!['text','tooltip'].includes(kind)||typeof value!=='string'||value.length>10000){send('aud-preview-override-result',{ok:false,message:'Invalid preview value.'});return}
      const el=actualTarget(kind);
      if(invalid(el,kind)){send('aud-preview-override-result',{ok:false,message:'Select an attached text-only element with this value.'});return}
      const entry=overrides.get(el)||{};
      if(!entry[kind])entry[kind]={original:read(el,kind),value};else entry[kind].value=value;
      overrides.set(el,entry);write(el,kind,value);send('aud-preview-override-result',{ok:true,kind,value});return;
    }
    if(e.data.type==='aud-preview-reset'){
      let count=0;
      for(const kind of ['text','tooltip']){const el=actualTarget(kind),entry=overrides.get(el),item=entry?.[kind];if(!item)continue;delete entry[kind];if(!entry.text&&!entry.tooltip)overrides.delete(el);if(el.isConnected&&read(el,kind)===item.value)write(el,kind,item.original);count++}
      send('aud-preview-override-result',{ok:true,reset:true,count,text:(selected?.textContent||'').trim().slice(0,1000),tooltip:(selected?.closest('[title]')?.getAttribute('title')||'').slice(0,1000)});
    }
  });
  function sourceOf(el){const source=el?.getAttribute('data-aud-source')||'';if(!source.startsWith('aud64:'))return source;try{return new TextDecoder().decode(Uint8Array.from(atob(source.slice(6)),c=>c.charCodeAt(0)))}catch{return ''}}
  // Keep a text-only leaf selectable even if a framework rendered it without
  // source metadata. An ancestor's source location would describe a different
  // element, so such leaves remain eligible for preview and literal search only.
  function target(e){if(!(e.target instanceof Element))return null;const el=e.target;if(!el.getAttribute('data-aud-source')&&el.childNodes.length===1&&el.firstChild?.nodeType===Node.TEXT_NODE)return el;return el.closest('[data-aud-source]')||el}
  // Dismissable menus commonly close on mousedown, before click reaches the
  // selection handler. Suppress the whole gesture only in selection mode.
  for(const name of ['pointerdown','mousedown'])addEventListener(name,e=>{if(active){e.preventDefault();e.stopImmediatePropagation()}},true);
  addEventListener('pointermove',e=>{if(!active)return;const el=target(e);if(!el){if(box)box.style.display='none';return}if(!box){box=document.createElement('div');Object.assign(box.style,{position:'fixed',pointerEvents:'none',zIndex:'2147483647',border:'2px solid #5f8cff',background:'rgba(95,140,255,.12)',boxSizing:'border-box'});document.documentElement.appendChild(box)}const r=el.getBoundingClientRect();Object.assign(box.style,{display:'block',left:r.left+'px',top:r.top+'px',width:r.width+'px',height:r.height+'px'})},true);
  addEventListener('click',e=>{if(!active)return;e.preventDefault();e.stopImmediatePropagation();selected=target(e);selectionId++;const domId=String(selected?.id||'').slice(0,512),idCount=domId?[...document.querySelectorAll('[id]')].filter(el=>el.id===domId).length:0;send('aud-preview-select',{selectionId,source:sourceOf(selected),domId,domTag:String(selected?.tagName||'').toLowerCase(),idCount,text:(selected?.textContent||'').trim().slice(0,1000),tooltip:(selected?.closest('[title]')?.getAttribute('title')||'').slice(0,1000),textOnly:!!selected&&selected.childNodes.length===1&&selected.firstChild?.nodeType===Node.TEXT_NODE,rawText:selected?.childNodes.length===1&&selected.firstChild?.nodeType===Node.TEXT_NODE?selected.firstChild.nodeValue:'',tooltipSource:sourceOf(selected?.closest('[title]')),locale:document.documentElement.lang||''})},true);
  send('aud-preview-ready');
}
function bridge(token){return `(${previewBridge.toString()})(${JSON.stringify(token)});`}

export async function startPreviewProxy({target,workspaceRoot}){
  const upstream=new URL(target);
  if(!['http:','https:'].includes(upstream.protocol)||!['localhost','127.0.0.1','[::1]'].includes(upstream.hostname)||upstream.username||upstream.password)throw new Error('Preview must use a local HTTP or HTTPS URL without credentials.');
  const ts=await loadTypeScriptCompiler();
  const token=crypto.randomBytes(24).toString('hex'), sockets=new Set();
  const server=http.createServer((req,res)=>{
    const expected=`127.0.0.1:${server.address().port}`;
    if(req.headers.host!==expected||req.headers['sec-fetch-site']==='cross-site'){res.writeHead(403).end('Forbidden');return}
    if(req.url==='/__aud_selector.js'){res.writeHead(200,{'Content-Type':'text/javascript; charset=utf-8','Cache-Control':'no-store'});res.end(bridge(token));return}
    const headers={...req.headers,host:upstream.host,'accept-encoding':'identity'};delete headers['if-none-match'];delete headers['if-modified-since'];
    // Preserve the target's same-origin checks when forwarding requests made by
    // the proxied page. Never rewrite a foreign origin into a trusted one.
    const proxyOrigin=`http://${expected}`;
    if(headers.origin===proxyOrigin)headers.origin=upstream.origin;
    if(headers.referer){try{const ref=new URL(headers.referer);if(ref.origin===proxyOrigin)headers.referer=upstream.origin+ref.pathname+ref.search+ref.hash}catch{}}

    const request=(upstream.protocol==='https:'?https:http).request({hostname:upstream.hostname.replace(/^\[|\]$/g,''),port:upstream.port||undefined,method:req.method,path:req.url,headers},response=>{
      const type=String(response.headers['content-type']||'');const transform=/text\/html|(?:javascript|ecmascript)/i.test(type)&&!response.headers['content-encoding'];
      const out={...response.headers};delete out['x-frame-options'];delete out['content-security-policy'];delete out['content-security-policy-report-only'];
      if(!transform){res.writeHead(response.statusCode,out);response.pipe(res);return}
      const chunks=[];let size=0;response.on('data',c=>{chunks.push(c);size+=c.length});response.on('end',()=>{let content=Buffer.concat(chunks).toString('utf8');if(size<8_000_000){if(/text\/html/i.test(type))content=/<\/head\s*>/i.test(content)?content.replace(/<\/head\s*>/i,'<script src="/__aud_selector.js"></script></head>'):'<script src="/__aud_selector.js"></script>'+content;else{const candidate=ts&&content.includes('innerHTML')&&content.includes('${')?eligibleGeneratedSource(workspaceRoot,req.url,content):null;if(candidate)content=instrumentGeneratedTemplates(content,candidate.relative,ts);else content=instrumentReact(content,workspaceRoot,ts)}}delete out['content-length'];delete out.etag;out['cache-control']='no-store';res.writeHead(response.statusCode,out);res.end(content)});
    });request.on('error',()=>{if(!res.headersSent)res.writeHead(502);res.end('Preview unavailable')});req.pipe(request);
  });
  server.on('connection',socket=>{sockets.add(socket);socket.on('close',()=>sockets.delete(socket))});
  server.on('upgrade',(req,socket,head)=>{if(req.headers.host!==`127.0.0.1:${server.address().port}`){socket.destroy();return}const opts={host:upstream.hostname.replace(/^\[|\]$/g,''),port:Number(upstream.port||(upstream.protocol==='https:'?443:80))};const peer=upstream.protocol==='https:'?tls.connect(opts):net.connect(opts);peer.on('error',()=>socket.destroy());socket.on('error',()=>peer.destroy());peer.on('connect',()=>{const lines=[`${req.method} ${req.url} HTTP/${req.httpVersion}`];for(let i=0;i<req.rawHeaders.length;i+=2)lines.push(`${req.rawHeaders[i]}: ${req.rawHeaders[i].toLowerCase()==='host'?upstream.host:req.rawHeaders[i+1]}`);peer.write(lines.join('\r\n')+'\r\n\r\n');if(head.length)peer.write(head);socket.pipe(peer).pipe(socket)});});
  await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve)});
  return {url:`http://127.0.0.1:${server.address().port}${upstream.pathname}${upstream.search}`,token,stop(){for(const socket of sockets)socket.destroy();server.close()}};
}
