import http from 'node:http';
import https from 'node:https';
import net from 'node:net';
import tls from 'node:tls';
import path from 'node:path';
import crypto from 'node:crypto';

// Vite's development JSX contains original source locations. Add locations only
// to intrinsic DOM elements, leaving component props and application code intact.
export function instrumentReact(code, root, ts){
  if(!ts)return code;
  const file=ts.createSourceFile('preview.js',code,ts.ScriptTarget.Latest,true,ts.ScriptKind.JS), edits=[];
  const property=(obj,name)=>obj.properties.find(p=>p.name && (p.name.text===name));
  function visit(n){
    if(ts.isCallExpression(n)&&/^(?:_?jsxDEV)$/.test(n.expression.getText(file))&&n.arguments.length>=5){
      const [tag,props,,,loc]=n.arguments;
      if(ts.isStringLiteral(tag)&&ts.isObjectLiteralExpression(props)&&ts.isObjectLiteralExpression(loc)){
        const f=property(loc,'fileName')?.initializer,l=property(loc,'lineNumber')?.initializer,c=property(loc,'columnNumber')?.initializer;
        if(f&&ts.isStringLiteral(f)&&l&&ts.isNumericLiteral(l)&&c&&ts.isNumericLiteral(c)){
          const rel=path.relative(root,f.text);
          if(rel&&!rel.startsWith('..'+path.sep)&&rel!=='..'&&!path.isAbsolute(rel)){
            const value=JSON.stringify(JSON.stringify([rel.split(path.sep).join('/'),Number(l.text),Number(c.text)]));
            edits.push([props.getStart(file)+1,`"data-aud-source":${value},`]);
          }
        }
      }
    }
    ts.forEachChild(n,visit);
  }
  visit(file);for(const [at,value] of edits.sort((a,b)=>b[0]-a[0]))code=code.slice(0,at)+value+code.slice(at);return code;
}
function bridge(token){return `(()=>{const token=${JSON.stringify(token)};let active=false,box;addEventListener('message',e=>{if(e.source!==parent||e.data?.type!=='aud-select-mode'||e.data.token!==token)return;active=!!e.data.active;if(!active&&box)box.style.display='none'});function target(e){return e.target instanceof Element?e.target.closest('[data-aud-source]'):null}addEventListener('pointermove',e=>{if(!active)return;const el=target(e);if(!el){if(box)box.style.display='none';return}if(!box){box=document.createElement('div');Object.assign(box.style,{position:'fixed',pointerEvents:'none',zIndex:'2147483647',border:'2px solid #5f8cff',background:'rgba(95,140,255,.12)',boxSizing:'border-box'});document.documentElement.appendChild(box)}const r=el.getBoundingClientRect();Object.assign(box.style,{display:'block',left:r.left+'px',top:r.top+'px',width:r.width+'px',height:r.height+'px'})},true);addEventListener('click',e=>{if(!active)return;e.preventDefault();e.stopImmediatePropagation();const el=target(e);parent.postMessage({type:'aud-preview-select',token,source:el?.getAttribute('data-aud-source')||'',text:(el?.textContent||'').trim().slice(0,1000),tooltip:(el?.closest('[title]')?.getAttribute('title')||'').slice(0,1000)},'*')},true);parent.postMessage({type:'aud-preview-ready',token},'*')})();`}
export async function startPreviewProxy({target,workspaceRoot}){
  const upstream=new URL(target);
  if(!['http:','https:'].includes(upstream.protocol)||!['localhost','127.0.0.1','[::1]'].includes(upstream.hostname)||upstream.username||upstream.password)throw new Error('Preview must use a local HTTP or HTTPS URL without credentials.');
  let ts=null;try{ts=await import('typescript')}catch{}
  const token=crypto.randomBytes(24).toString('hex'), sockets=new Set();
  const server=http.createServer((req,res)=>{
    const expected=`127.0.0.1:${server.address().port}`;
    if(req.headers.host!==expected||req.headers['sec-fetch-site']==='cross-site'){res.writeHead(403).end('Forbidden');return}
    if(req.url==='/__aud_selector.js'){res.writeHead(200,{'Content-Type':'text/javascript; charset=utf-8','Cache-Control':'no-store'});res.end(bridge(token));return}
    const headers={...req.headers,host:upstream.host,'accept-encoding':'identity'};delete headers['if-none-match'];delete headers['if-modified-since'];
    const request=(upstream.protocol==='https:'?https:http).request({hostname:upstream.hostname.replace(/^\[|\]$/g,''),port:upstream.port||undefined,method:req.method,path:req.url,headers},response=>{
      const type=String(response.headers['content-type']||'');const transform=/text\/html|(?:javascript|ecmascript)/i.test(type)&&!response.headers['content-encoding'];
      const out={...response.headers};delete out['x-frame-options'];delete out['content-security-policy'];delete out['content-security-policy-report-only'];
      if(!transform){res.writeHead(response.statusCode,out);response.pipe(res);return}
      const chunks=[];let size=0;response.on('data',c=>{chunks.push(c);size+=c.length});response.on('end',()=>{let content=Buffer.concat(chunks).toString('utf8');if(size<8_000_000){if(/text\/html/i.test(type))content=content.replace(/<\/head\s*>/i,'<script src="/__aud_selector.js"></script></head>');else content=instrumentReact(content,workspaceRoot,ts)}delete out['content-length'];delete out.etag;out['cache-control']='no-store';res.writeHead(response.statusCode,out);res.end(content)});
    });request.on('error',()=>{if(!res.headersSent)res.writeHead(502);res.end('Preview unavailable')});req.pipe(request);
  });
  server.on('connection',socket=>{sockets.add(socket);socket.on('close',()=>sockets.delete(socket))});
  server.on('upgrade',(req,socket,head)=>{if(req.headers.host!==`127.0.0.1:${server.address().port}`){socket.destroy();return}const opts={host:upstream.hostname.replace(/^\[|\]$/g,''),port:Number(upstream.port||(upstream.protocol==='https:'?443:80))};const peer=upstream.protocol==='https:'?tls.connect(opts):net.connect(opts);peer.on('error',()=>socket.destroy());socket.on('error',()=>peer.destroy());peer.on('connect',()=>{const lines=[`${req.method} ${req.url} HTTP/${req.httpVersion}`];for(let i=0;i<req.rawHeaders.length;i+=2)lines.push(`${req.rawHeaders[i]}: ${req.rawHeaders[i].toLowerCase()==='host'?upstream.host:req.rawHeaders[i+1]}`);peer.write(lines.join('\r\n')+'\r\n\r\n');if(head.length)peer.write(head);socket.pipe(peer).pipe(socket)});});
  await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve)});
  return {url:`http://127.0.0.1:${server.address().port}${upstream.pathname}${upstream.search}`,token,stop(){for(const socket of sockets)socket.destroy();server.close()}};
}
