import {spawn} from 'node:child_process';
import path from 'node:path';
import fs from 'node:fs';
import {fileURLToPath} from 'node:url';
const here=path.dirname(fileURLToPath(import.meta.url));
export async function startTkPreview({root,entry='main.py'}){
  const base=fs.realpathSync(root);
  if(typeof entry!=='string'||path.isAbsolute(entry)||!entry.endsWith('.py'))throw new Error('Choose a Python entry file in the open workspace.');
  const file=fs.realpathSync(path.resolve(base,entry)),rel=path.relative(base,file);
  if(!rel||rel==='..'||rel.startsWith('..'+path.sep)||path.isAbsolute(rel))throw new Error('Python entry escapes the workspace.');
  const executable=process.env.PYTHON||process.env.PYTHON3||(process.platform==='win32'?'python':'python3');
  const child=spawn(executable,[path.join(here,'tk-preview.py'),file,rel.split(path.sep).join('/')],{cwd:base,env:{...process.env,PYTHONUNBUFFERED:'1'},stdio:['ignore','pipe','pipe']});
  let output='',settled=false;
  const ready=await new Promise((resolve,reject)=>{
    const timer=setTimeout(()=>finish(new Error('Tk preview did not start. Ensure the application enters its Tk event loop and a graphical display is available.')),15000);
    function finish(error,result){if(settled)return;settled=true;clearTimeout(timer);if(error){child.kill('SIGTERM');reject(error)}else resolve(result)}
    const record=data=>{output=(output+data.toString()).slice(-30000);for(const line of output.split(/\r?\n/)){if(!line.startsWith('AUD_TK_PREVIEW:'))continue;try{const result=JSON.parse(line.slice('AUD_TK_PREVIEW:'.length));const url=new URL(result.url);if(url.hostname!=='127.0.0.1'||!result.token)throw new Error('Invalid Tk preview address');finish(null,result);return}catch{}}};
    child.stdout.on('data',record);child.stderr.on('data',data=>{output=(output+data.toString()).slice(-30000)});
    child.once('error',error=>finish(error));child.once('exit',(code)=>finish(new Error(`Tk preview exited before starting (${code}): ${output.slice(-1200)}`)));
  });
  return {...ready,stop(){if(child.exitCode==null&&!child.killed)child.kill('SIGTERM')}};
}
