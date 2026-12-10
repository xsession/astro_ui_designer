import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const entry=path.join(root,'scripts','start_designer.mjs');
const help=spawnSync(process.execPath,[entry,'--help'],{cwd:root,encoding:'utf8'});
assert.equal(help.status,0);assert.match(help.stdout,/--desktop/);assert.match(help.stdout,/--browser/);
const starterEnv={...process.env,ASTRO_UI_DESIGNER_PORT:'0'};for(const name of ['ASTRO_UI_DESIGNER_TOKEN','ASTRO_UI_DESIGNER_TRUST_LOCAL_CLIENTS'])delete starterEnv[name];
const child=spawn(process.execPath,[entry,'--browser','--no-browser'],{cwd:root,env:starterEnv,stdio:['ignore','pipe','pipe']});
try {
  // The starter prints the address and, for the person at the terminal, the link that opens the session.
  const [address,link]=await new Promise((resolve,reject)=>{
    let output='';const timer=setTimeout(()=>reject(new Error('Starter did not launch the host')),15000);
    child.stdout.on('data',data=>{output+=data;const match=output.match(/running at (http:\/\/127\.0\.0\.1:\d+)[\s\S]*?Open (http:\/\/127\.0\.0\.1:\d+\/\?token=[a-f0-9]+)/);if(match){clearTimeout(timer);resolve([match[1],match[2]])}});
    child.once('error',reject);child.once('exit',code=>{clearTimeout(timer);reject(new Error(`Starter exited early (${code})`))});
  });
  const bare=await fetch(address);assert.equal(bare.status,401,'the bare address is locked');assert.doesNotMatch(await bare.text(),/aud-api-token/);
  assert.ok(link.startsWith(address));const exchange=await fetch(link,{redirect:'manual'});assert.equal(exchange.status,302);
  const response=await fetch(address,{headers:{Cookie:exchange.headers.get('set-cookie').split(';')[0]}});assert.equal(response.status,200);assert.match(await response.text(),/aud-api-token/);
  console.log('Starter script test passed');
} finally {if(child.exitCode===null&&child.signalCode===null){const exited=once(child,'exit');child.kill('SIGTERM');await exited;}}

// Electron starters: help works without installing anything; both forward to --desktop and handle --install.
import { readFileSync } from 'node:fs';
const sh=readFileSync(path.join(root,'start_electron.sh'),'utf8'),bat=readFileSync(path.join(root,'start_electron.bat'),'utf8');
if(process.platform!=='win32'){const h=spawnSync('sh',[path.join(root,'start_electron.sh'),'--help'],{cwd:root,encoding:'utf8'});assert.equal(h.status,0,h.stderr);assert.match(h.stdout,/desktop app \(Electron\)/);assert.match(h.stdout,/--install/);assert.doesNotMatch(h.stdout,/^#/m)}
for(const [name,text] of [['start_electron.sh',sh],['start_electron.bat',bat]]){
  assert.match(text,/start_designer\.mjs"? --desktop/,`${name} starts the desktop mode`);
  assert.match(text,/--install/,`${name} supports --install`);
  assert.match(text,/node_modules[\\/]electron[\\/]cli\.js/,`${name} installs Electron when missing`);
  assert.match(text,/path\.txt/,`${name} repairs an interrupted Electron download`);
  assert.match(text,/22/,`${name} checks the Node.js version`);
}
assert.match(sh,/apparmor_restrict_unprivileged_userns/,'Linux sandbox preflight');
assert.match(sh,/fuseblk\|ntfs/,'no setuid advice on drives that cannot hold it');
console.log('Electron starter script checks passed');
