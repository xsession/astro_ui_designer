import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const repo=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const temp=fs.mkdtempSync(path.join(os.tmpdir(),'aud-managed-preview-'));
fs.writeFileSync(path.join(temp,'package.json'),JSON.stringify({scripts:{dev:'node dev.mjs'}}));
fs.writeFileSync(path.join(temp,'dev.mjs'),`import http from 'node:http';\nconsole.log('API listening on http://127.0.0.1:1421');\nconst server=http.createServer((req,res)=>res.end('frontend'));\nserver.listen(0,'127.0.0.1',()=>setTimeout(()=>console.log('  ➜  Local: http://127.0.0.1:'+server.address().port+'/'),200));\n`);
const token='managed-preview-test-token';
const child=spawn(process.execPath,[path.join(repo,'launch-designer.mjs'),'--no-browser'],{cwd:repo,env:{...process.env,ASTRO_UI_DESIGNER_PORT:'0',ASTRO_UI_DESIGNER_TOKEN:token},stdio:['ignore','pipe','pipe']});
let log='';child.stdout.on('data',d=>log+=d);child.stderr.on('data',d=>log+=d);
const wait=async(test)=>{for(let i=0;i<200;i++){const value=await test();if(value)return value;await new Promise(r=>setTimeout(r,50))}throw Error(`Timed out: ${log}`)};
try{
  const base=await wait(()=>/running at (http:\/\/127\.0\.0\.1:\d+)/.exec(log)?.[1]);
  const post=async(route,data={})=>{const response=await fetch(base+'/api/'+route,{method:'POST',headers:{'content-type':'application/json','x-aud-token':token},body:JSON.stringify(data)});const result=await response.json();assert.equal(response.status,200,JSON.stringify(result));return result};
  await post('workspace/open',{rootPath:temp});
  const started=await post('preview/start');
  assert.notEqual(new URL(started.url).port,'1421','the backend URL is not the frontend');
  assert.notEqual(new URL(started.url).port,'4321','the reported frontend port is used');
  assert.equal(await (await fetch(started.url)).text(),'frontend');
  const info=await (await fetch(base+'/api/workspace/info',{headers:{'x-aud-token':token}})).json();assert.equal(info.preview.url,started.url);
  await post('preview/stop');
  await wait(async()=>{try{await fetch(started.url,{signal:AbortSignal.timeout(200)});return false}catch{return true}});
  console.log('Managed preview tests passed');
}finally{child.kill('SIGTERM');await new Promise(resolve=>{if(child.exitCode!==null)resolve();else child.once('exit',resolve)});fs.rmSync(temp,{recursive:true,force:true})}
