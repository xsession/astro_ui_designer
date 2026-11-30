import assert from 'node:assert/strict';
import http from 'node:http';
import {startPreviewProxy, instrumentReact} from '../vscode-extension/lib/preview-proxy.mjs';
let ts;try{ts=await import('typescript')}catch{}

const root='/tmp/aud-proxy-project';
const code=`jsxDEV("button", {children: "Hello"}, void 0, false, {fileName: "/tmp/aud-proxy-project/src/App.tsx", lineNumber: 9, columnNumber: 3}, this); jsxDEV(Component, {}, void 0, false, {fileName: "/tmp/aud-proxy-project/src/App.tsx", lineNumber: 10, columnNumber: 1}, this); jsxDEV("div", {}, void 0, false, {fileName: "/tmp/outside.tsx", lineNumber: 1, columnNumber: 1}, this);`;
if(ts){const transformed=instrumentReact(code,root,ts);
assert.match(transformed,/data-aud-source/);
assert.equal((transformed.match(/data-aud-source/g)||[]).length,1);
assert.match(transformed,/src\/App\.tsx/);}
assert.equal(instrumentReact(code,root,null),code);
await assert.rejects(()=>startPreviewProxy({target:'http://example.com',workspaceRoot:root}),/local HTTP/);
await assert.rejects(()=>startPreviewProxy({target:'http://user@localhost:3',workspaceRoot:root}),/credentials/);
const upstream=http.createServer((req,res)=>{
  if(req.url==='/src/App.tsx'){res.writeHead(200,{'content-type':'text/javascript'});return res.end(code)}
  res.writeHead(200,{'content-type':'text/html'});res.end('<html><head></head><body>Chrono</body></html>');
});
await new Promise(resolve=>upstream.listen(0,'127.0.0.1',resolve));
const proxy=await startPreviewProxy({target:`http://127.0.0.1:${upstream.address().port}/`,workspaceRoot:root});
try{
  const html=await (await fetch(proxy.url)).text();assert.match(html,/__aud_selector\.js/);
  const js=await (await fetch(new URL('/src/App.tsx',proxy.url))).text();if(ts)assert.match(js,/data-aud-source/);else assert.equal(js,code);
  const bridge=await (await fetch(new URL('/__aud_selector.js',proxy.url))).text();assert.ok(bridge.includes(proxy.token));
  const blocked=await fetch(proxy.url,{headers:{'sec-fetch-site':'cross-site'}});assert.equal(blocked.status,403);
}finally{proxy.stop();await new Promise(resolve=>upstream.close(resolve))}
console.log('Preview proxy tests passed');
