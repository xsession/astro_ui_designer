import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import crypto from 'node:crypto';
import { safeRoot, safeJoin, scanWorkspace, readFile, writeFile, git, gh } from './workspace-tools.mjs';
import { createRoundTripNodeRuntime } from './roundtrip-node.mjs';
import { requestAgentProvider } from './vscode-extension/lib/agent-provider.mjs';
import { workspaceAgentContext } from './vscode-extension/lib/agent-context.mjs';
import { findPreviewLiterals, planPreviewLiteral, planRuntimeExpression } from './vscode-extension/lib/preview-literals.mjs';
import { planGeneratedExpression } from './vscode-extension/lib/preview-generated.mjs';
import { startTkPreview } from './vscode-extension/lib/tk-preview.mjs';
import { startPreviewProxy } from './vscode-extension/lib/preview-proxy.mjs';

const here=path.dirname(fileURLToPath(import.meta.url));
const root=path.join(here,'standalone');
let port=Number(process.env.ASTRO_UI_DESIGNER_PORT||8766);
const host=process.env.ASTRO_UI_DESIGNER_HOST||'127.0.0.1';
let url=`http://${host}:${port}`;
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.mjs':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json; charset=utf-8','.svg':'image/svg+xml','.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg','.webp':'image/webp','.ico':'image/x-icon'};
// Local API protection: only this page (same origin, per-launch token) may call /api/*.
const apiToken=process.env.ASTRO_UI_DESIGNER_TOKEN||crypto.randomBytes(24).toString('hex');
const allowedHosts=new Set([`127.0.0.1:${port}`,`localhost:${port}`,`[::1]:${port}`,`${host}:${port}`]);
function apiRequestProblem(req,{token=apiToken,hosts=allowedHosts}={}){
  const hostHeader=String(req.headers.host||'').toLowerCase();
  if(!hosts.has(hostHeader))return 'Host not allowed';
  const origin=req.headers.origin;
  if(origin&&!hosts.has(String(origin).replace(/^https?:\/\//i,'').toLowerCase()))return 'Cross-origin request blocked';
  const site=req.headers['sec-fetch-site'];
  if(site&&!['same-origin','none'].includes(String(site)))return 'Cross-site request blocked';
  if(req.method==='POST'&&!/^application\/json\b/i.test(String(req.headers['content-type']||'')))return 'JSON body required';
  const given=String(req.headers['x-aud-token']||'');
  if(given.length!==token.length||!crypto.timingSafeEqual(Buffer.from(given),Buffer.from(token)))return 'Missing or invalid API token';
  return '';
}
const securityHeaders={'X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','X-Frame-Options':'SAMEORIGIN','Cross-Origin-Resource-Policy':'same-origin'};
let workspaceRoot=''; let browsedCandidate=''; let browsedPrevious=null; let previewProc=null; let previewPort=4321; let previewUrl=''; let previewProxy=null; let tkPreview=null;
const roundTripRuntime=createRoundTripNodeRuntime();

function resolveStatic(raw){let pathname='/';try{pathname=decodeURIComponent(new URL(raw,url).pathname)}catch{}if(pathname==='/')pathname='/index.html';const fp=path.resolve(root,'.'+pathname);return fp.startsWith(path.resolve(root)+path.sep)||fp===path.resolve(root)?fp:null;}
function json(res,status,data){const body=JSON.stringify(data);res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Content-Length':Buffer.byteLength(body),'Cache-Control':'no-store'});res.end(body)}
function error(res,e,status=400){json(res,status,{error:e?.message||String(e)})}
async function body(req){let raw='';for await(const c of req){raw+=c;if(raw.length>10_000_000)throw new Error('Request too large')}return raw?JSON.parse(raw):{}}
function requireWorkspace(){if(!workspaceRoot)throw new Error('No workspace is open');return workspaceRoot}
function commandExists(cmd){return spawnSync(process.platform==='win32'?'where':'which',[cmd],{stdio:'ignore'}).status===0}
function packageManager(rootPath){if(fs.existsSync(path.join(rootPath,'pnpm-lock.yaml'))&&commandExists('pnpm'))return'pnpm';if(fs.existsSync(path.join(rootPath,'yarn.lock'))&&commandExists('yarn'))return'yarn';return'npm'}
function previewCommand(rootPath){const pm=packageManager(rootPath);if(pm==='npm')return{cmd:'npm',args:['run','dev','--','--host','127.0.0.1','--port',String(previewPort)]};return{cmd:pm,args:['run','dev','--host','127.0.0.1','--port',String(previewPort)]};}
function stopPreview(){const proc=previewProc;previewProc=null;previewUrl='';if(proc){try{if(process.platform!=='win32'&&proc.pid)process.kill(-proc.pid,'SIGTERM');else proc.kill('SIGTERM')}catch{try{proc.kill('SIGTERM')}catch{}}}}
// File watchers can run out of inotify instances (EMFILE/ENOSPC); dev servers then
// crash, sometimes right after printing their URL. Wait briefly after the URL and
// retry once with polling watchers (chokidar / watchpack) when that happens.
const WATCHER_LIMIT=/\b(?:EMFILE|ENOSPC)\b[^\n]*(?:watch|inotify)|too many open files[^\n]*watch|System limit for number of file watchers/i;
function startManagedPreview(rootPath,requestedPort,{polling=false}={}){
  stopPreview();previewPort=requestedPort;const pc=previewCommand(rootPath);
  const env={...process.env,NO_COLOR:'1',...(polling?{CHOKIDAR_USEPOLLING:'1',CHOKIDAR_INTERVAL:'800',WATCHPACK_POLLING:'true'}:{})};
  const proc=spawn(pc.cmd,pc.args,{cwd:rootPath,env,detached:process.platform!=='win32',stdio:['ignore','pipe','pipe']});previewProc=proc;
  return new Promise((resolve,reject)=>{
    let output='',settled=false,found=null,grace=null;
    const finish=(err,value)=>{if(settled)return;settled=true;clearTimeout(timer);clearTimeout(grace);if(err){if(previewProc===proc)stopPreview();reject(err)}else resolve(value)};
    const timer=setTimeout(()=>finish(new Error('Preview did not report a local URL within 60 seconds. Start the server separately and use Connect running preview.')),60000);
    const data=chunk=>{output=(output+String(chunk)).slice(-32000);const clean=output.replace(/\x1b\[[0-9;]*m/g,'');
      if(found||previewProc!==proc)return;
      // The application may start an API server before the frontend. Only an explicit
      // Local / Loopback URL (Vite, Astro, webpack/rspack dev server) identifies it.
      const match=clean.match(/\b(?:Local|Loopback)\s*:\s*(https?:\/\/(?:localhost|127\.0\.0\.1|\[::1\])(?::\d+)?(?:\/[^\s,]*)?)/i);
      if(!match)return;found=new URL(match[1]);previewUrl=found.href;previewPort=Number(found.port||(found.protocol==='https:'?443:80));
      grace=setTimeout(()=>finish(null,{running:true,url:previewUrl,command:[pc.cmd,...pc.args].join(' '),polling}),2500);
    };
    proc.stdout.on('data',data);proc.stderr.on('data',data);
    proc.on('error',err=>finish(new Error(`Could not start preview: ${err.message}`)));
    proc.on('exit',code=>{
      if(previewProc===proc){previewProc=null;previewUrl=''}
      if(!settled&&!polling&&WATCHER_LIMIT.test(output)){settled=true;clearTimeout(timer);clearTimeout(grace);startManagedPreview(rootPath,requestedPort,{polling:true}).then(resolve,reject);return}
      const hint=/Cannot find module|command not found|not recognized|ERR_MODULE_NOT_FOUND|sh: \d*:? ?\S+: not found/i.test(output)?' Install the project dependencies (npm install) and try again.':'';
      finish(new Error(`Preview exited before it was ready (code ${code}).${hint} ${output.slice(-1200)}`));
    });
  });
}
function browseFolderNative(initialPath=''){
  // Scripted runs (tutorial recordings, automation) answer the folder picker without a dialog.
  // A path-delimiter separated list is answered in order; the last answer repeats.
  if(process.env.ASTRO_UI_DESIGNER_PICK_FOLDER){const list=process.env.ASTRO_UI_DESIGNER_PICK_FOLDER.split(path.delimiter).filter(Boolean);browseFolderNative.calls=(browseFolderNative.calls||0)+1;return list[Math.min(list.length,browseFolderNative.calls)-1]||''}
  const initial=String(initialPath||'').trim();
  if(process.platform==='win32'){
    const psInitial=initial?`$d.SelectedPath='${initial.replace(/'/g,"''")}';`:'';const ps=`Add-Type -AssemblyName System.Windows.Forms; $d=New-Object System.Windows.Forms.FolderBrowserDialog; $d.Description='Select project folder to import'; ${psInitial} if($d.ShowDialog() -eq [System.Windows.Forms.DialogResult]::OK){[Console]::Out.Write($d.SelectedPath)}`;
    const r=spawnSync('powershell.exe',['-NoProfile','-STA','-Command',ps],{encoding:'utf8',windowsHide:true});if(r.status===0&&String(r.stdout||'').trim())return String(r.stdout).trim();if(r.status===0)return '';
  }
  if(process.platform==='darwin'&&commandExists('osascript')){const r=spawnSync('osascript',['-e','POSIX path of (choose folder with prompt "Select project folder to import")'],{encoding:'utf8'});if(r.status===0)return String(r.stdout||'').trim().replace(/\/$/,'');}
  if(commandExists('zenity')){const args=['--file-selection','--directory','--title=Select project folder to import'];if(initial)args.push(`--filename=${initial.replace(/\/$/,'')}/`);const r=spawnSync('zenity',args,{encoding:'utf8'});if(r.status===0)return String(r.stdout||'').trim();if(r.status===1)return '';}
  if(commandExists('kdialog')){const r=spawnSync('kdialog',['--getexistingdirectory',initial||process.cwd()],{encoding:'utf8'});if(r.status===0)return String(r.stdout||'').trim();if(r.status===1)return '';}
  throw new Error('Native folder picker is unavailable on this system. Use the browser project import picker instead.');
}

async function handleApi(req,res,pathname){
  const problem=apiRequestProblem(req);if(problem)return json(res,403,{error:problem});
  try{
    if(pathname==='/api/workspace/info')return json(res,200,{available:true,rootPath:workspaceRoot,preview:{running:Boolean(previewProc),url:previewUrl}});
    if(req.method!=='POST')return json(res,405,{error:'POST required'});const data=await body(req);
    if(pathname==='/api/workspace/open'){const requested=safeRoot(data.rootPath);const scan=await scanWorkspace(requested);if(requested===browsedCandidate)browsedPrevious={root:workspaceRoot};workspaceRoot=requested;return json(res,200,scan)}
    if(pathname==='/api/workspace/finish-browse'){if(data.restore&&browsedPrevious)workspaceRoot=browsedPrevious.root;browsedPrevious=null;browsedCandidate='';return json(res,200,{ok:true})}
    if(pathname==='/api/workspace/browse'){const selected=browseFolderNative(data.initialPath||workspaceRoot||'');if(!selected)return json(res,200,{canceled:true});const candidate=safeRoot(selected);const scan=await scanWorkspace(candidate);if(data.staged)browsedCandidate=candidate;else workspaceRoot=candidate;return json(res,200,{...scan,rootPath:candidate,browsed:true})}
    if(pathname==='/api/workspace/read-browsed'){if(!browsedCandidate)throw new Error('No selected folder is awaiting review');const file=safeJoin(browsedCandidate,data.relativePath),st=fs.statSync(file);if(st.size>2_000_000)throw new Error('File exceeds the import size limit');return json(res,200,{relativePath:data.relativePath,content:readFile(browsedCandidate,data.relativePath),bytes:st.size})}
    if(pathname==='/api/agent/context')return json(res,200,await workspaceAgentContext(data,workspaceRoot));
    if(pathname==='/api/agent/chat'||pathname==='/api/agent/models'){
      const controller=new AbortController();
      const cancel=()=>controller.abort();
      res.once('close',cancel);
      try{
        const result=await requestAgentProvider(pathname.slice(5),data,{signal:controller.signal});
        if(!res.destroyed)return json(res,200,result);
      }catch(error){
        if(!res.destroyed)throw error;
      }finally{res.off('close',cancel)}
      return;
    }
    if(pathname==='/api/roundtrip/health')return json(res,200,await roundTripRuntime.handle(pathname,data,workspaceRoot));
    const wr=requireWorkspace();
    if(pathname.startsWith('/api/roundtrip/'))return json(res,200,await roundTripRuntime.handle(pathname,data,wr));
    if(pathname==='/api/workspace/read')return json(res,200,{relativePath:data.relativePath,content:readFile(wr,data.relativePath)});
    if(pathname==='/api/workspace/stat'){const fp=safeJoin(wr,data.relativePath);if(!fs.existsSync(fp))return json(res,200,{relativePath:data.relativePath,exists:false});const st=fs.statSync(fp);return json(res,200,{relativePath:data.relativePath,exists:true,mtimeMs:st.mtimeMs,size:st.size});}
    if(pathname==='/api/workspace/write')return json(res,200,writeFile(wr,data.relativePath,data.content));
    if(pathname==='/api/workspace/rescan')return json(res,200,await scanWorkspace(wr));
    if(pathname==='/api/git/status'){const text=git(wr,['status','--short','--branch']);return json(res,200,{text,lines:text.split(/\r?\n/).filter(Boolean)});}
    if(pathname==='/api/git/diff'){const args=['diff',...(data.staged?['--cached']:[]),'--'];if(data.relativePath)args.push(data.relativePath);return json(res,200,{text:git(wr,args)});}
    if(pathname==='/api/git/branches'){const tryGit=a=>{try{return git(wr,a).trim()}catch{return ''}};const current=tryGit(['rev-parse','--abbrev-ref','HEAD']);const branches=tryGit(['branch','--format=%(refname:short)']).split(/\r?\n/).filter(Boolean);const upstream=tryGit(['rev-parse','--abbrev-ref','--symbolic-full-name','@{u}']);const counts=upstream?tryGit(['rev-list','--left-right','--count',`${upstream}...HEAD`]).split(/\s+/).map(Number):[0,0];const remote=tryGit(['remote','get-url','origin']);const defaultBranch=(tryGit(['symbolic-ref','--short','refs/remotes/origin/HEAD'])||'').replace(/^origin\//,'')||(branches.includes('main')?'main':branches.includes('master')?'master':'');return json(res,200,{current,branches,upstream,behind:counts[0]||0,ahead:counts[1]||0,remote,defaultBranch,hasGh:commandExists('gh')});}
    if(pathname==='/api/git/branch'){const name=String(data.name||'').trim();if(!name)throw new Error('Branch name is required');git(wr,['check-ref-format','--branch',name]);git(wr,['switch','-c',name]);return json(res,200,{ok:true,current:name});}
    if(pathname==='/api/git/switch'){const name=String(data.name||'').trim();const branches=git(wr,['branch','--format=%(refname:short)']).split(/\r?\n/).filter(Boolean);if(!branches.includes(name))throw new Error(`Unknown branch: ${name}`);git(wr,['switch',name]);return json(res,200,{ok:true,current:name});}
    if(pathname==='/api/git/push'){const current=git(wr,['rev-parse','--abbrev-ref','HEAD']).trim();if(current==='HEAD')throw new Error('Cannot push a detached HEAD; create a branch first.');const out=git(wr,['push','-u','origin',current]);return json(res,200,{ok:true,branch:current,text:out});}
    if(pathname==='/api/git/pr'){const title=String(data.title||'').trim();if(!title)throw new Error('Pull request title is required');const current=git(wr,['rev-parse','--abbrev-ref','HEAD']).trim();const base=String(data.base||'').trim();if(base&&base===current)throw new Error('Base and head branch are the same; create a feature branch first.');const args=['pr','create','--title',title,'--body',String(data.body||'').slice(0,60000),'--head',current];if(base)args.push('--base',base);if(data.draft)args.push('--draft');const out=gh(wr,args).trim();return json(res,200,{ok:true,url:(out.match(/https?:\/\/\S+/)||[out])[0]});}
    if(pathname==='/api/git/stage'){git(wr,['add',data.relativePath||'.']);return json(res,200,{ok:true});}
    if(pathname==='/api/git/commit'){if(!String(data.message||'').trim())throw new Error('Commit message is required');const text=git(wr,['commit','-m',String(data.message)]);return json(res,200,{ok:true,text});}
    if(pathname==='/api/preview/literals')return json(res,200,await findPreviewLiterals({...data,root:wr}));
    if(pathname==='/api/preview/generated-plan')return json(res,200,await planGeneratedExpression({...data,root:wr}));
    if(pathname==='/api/preview/runtime-plan')return json(res,200,await planRuntimeExpression({...data,root:wr}));
    if(pathname==='/api/preview/literal-plan')return json(res,200,await planPreviewLiteral({...data,root:wr}));
    if(pathname==='/api/preview/tk-start'){const next=await startTkPreview({root:wr,entry:data.entry});tkPreview?.stop();tkPreview=next;return json(res,200,{url:next.url,token:next.token});}
    if(pathname==='/api/preview/tk-stop'){tkPreview?.stop();tkPreview=null;return json(res,200,{ok:true});}
    if(pathname==='/api/preview/connect'){const next=await startPreviewProxy({target:data.url,workspaceRoot:wr});previewProxy?.stop();previewProxy=next;return json(res,200,{url:previewProxy.url,token:previewProxy.token});}
    if(pathname==='/api/preview/disconnect'){previewProxy?.stop();previewProxy=null;return json(res,200,{ok:true});}
    if(pathname==='/api/preview/start'){
      const requestedPort=Number(data.port||4321);if(!Number.isInteger(requestedPort)||requestedPort<1||requestedPort>65535)throw new Error('Invalid preview port.');
      // Monorepos: the app may live in a subfolder (apps/web); it must stay inside the workspace and have a package.json.
      const appDir=data.cwd?safeJoin(wr,String(data.cwd)):wr;if(!fs.existsSync(path.join(appDir,'package.json')))throw new Error(`No package.json in ${data.cwd||'the workspace'}.`);
      return json(res,200,await startManagedPreview(appDir,requestedPort));
    }
    if(pathname==='/api/preview/stop'){stopPreview();return json(res,200,{running:false});}
    return json(res,404,{error:'Unknown API route'});
  }catch(e){return error(res,e)}
}

const server=http.createServer(async(req,res)=>{
  const parsed=new URL(req.url||'/',url);if(parsed.pathname.startsWith('/api/'))return handleApi(req,res,parsed.pathname);
  if(!allowedHosts.has(String(req.headers.host||'').toLowerCase()))return void res.writeHead(403,securityHeaders).end('Host not allowed');if(process.env.ASTRO_UI_DESIGNER_E2E==='1'&&parsed.pathname==='/__e2e/scenarios.js'){res.writeHead(200,{...securityHeaders,'Content-Type':mime['.js'],'Cache-Control':'no-store'});return void fs.createReadStream(path.join(here,'tests','e2e','scenarios.js')).pipe(res)}const fp=resolveStatic(req.url||'/');if(!fp)return void res.writeHead(403,securityHeaders).end('Forbidden');
  fs.stat(fp,(err,st)=>{if(err||!st.isFile())return void res.writeHead(404,securityHeaders).end('Not found');const headers={...securityHeaders,'Content-Type':mime[path.extname(fp).toLowerCase()]||'application/octet-stream','Cache-Control':'no-store'};if(path.basename(fp)==='index.html'&&path.dirname(fp)===root){const html=fs.readFileSync(fp,'utf8').replace('</head>',`  <meta name="aud-api-token" content="${apiToken}" />\n</head>`);res.writeHead(200,headers);return void res.end(html)}res.writeHead(200,headers);fs.createReadStream(fp).pipe(res);});
});

function openWindow(){if(process.argv.includes('--no-browser'))return;try{if(process.platform==='win32'){spawn('cmd',['/c','start','',url],{detached:true,stdio:'ignore'}).unref();return}if(process.platform==='darwin'){spawn('open',[url],{detached:true,stdio:'ignore'}).unref();return}for(const cmd of ['chromium','chromium-browser','google-chrome','google-chrome-stable'])if(commandExists(cmd)){spawn(cmd,[`--app=${url}`,'--new-window'],{detached:true,stdio:'ignore'}).unref();return}if(commandExists('xdg-open'))spawn('xdg-open',[url],{detached:true,stdio:'ignore'}).unref();}catch(e){console.warn(`Could not open browser automatically: ${e.message}`)}}
server.listen(port,host,()=>{port=server.address().port;url=`http://${host}:${port}`;allowedHosts.clear();for(const name of [`127.0.0.1:${port}`,`localhost:${port}`,`[::1]:${port}`,`${host}:${port}`])allowedHosts.add(name);if(process.env.AUD_ELECTRON_PARENT_PIPE==='1')console.log(`AUD_DESIGNER_READY:${url}`);const version=(()=>{try{return fs.readFileSync(path.join(here,'VERSION'),'utf8').trim()}catch{return'dev'}})();console.log(`Universal UI Designer ${version} is running at ${url}`);console.log('Local workspace API enabled. Press Ctrl+C to stop.');openWindow()});
let shuttingDown=false;
function shutdown(){if(shuttingDown)return;shuttingDown=true;stopPreview();previewProxy?.stop();tkPreview?.stop();roundTripRuntime.dispose();server.close(()=>process.exit(0));setTimeout(()=>process.exit(0),5000).unref()}
for(const sig of ['SIGINT','SIGTERM'])process.on(sig,shutdown);
if(process.env.AUD_ELECTRON_PARENT_PIPE==='1'){process.stdin.resume();process.stdin.on('end',shutdown)}
