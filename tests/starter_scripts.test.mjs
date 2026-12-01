import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const entry=path.join(root,'scripts','start_designer.mjs');
const help=spawnSync(process.execPath,[entry,'--help'],{cwd:root,encoding:'utf8'});
assert.equal(help.status,0);assert.match(help.stdout,/--desktop/);assert.match(help.stdout,/--browser/);
const child=spawn(process.execPath,[entry,'--browser','--no-browser'],{cwd:root,env:{...process.env,ASTRO_UI_DESIGNER_PORT:'0'},stdio:['ignore','pipe','pipe']});
try {
  const address=await new Promise((resolve,reject)=>{
    let output='';const timer=setTimeout(()=>reject(new Error('Starter did not launch the host')),15000);
    child.stdout.on('data',data=>{output+=data;const match=output.match(/running at (http:\/\/127\.0\.0\.1:\d+)/);if(match){clearTimeout(timer);resolve(match[1])}});
    child.once('error',reject);child.once('exit',code=>{clearTimeout(timer);reject(new Error(`Starter exited early (${code})`))});
  });
  const response=await fetch(address);assert.equal(response.status,200);assert.match(await response.text(),/aud-api-token/);
  console.log('Starter script test passed');
} finally {if(child.exitCode===null&&child.signalCode===null){const exited=once(child,'exit');child.kill('SIGTERM');await exited;}}
