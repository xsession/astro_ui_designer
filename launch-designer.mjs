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
// The designer reads and writes files and starts commands, so it only listens on this computer
// unless another address is asked for explicitly.
const LOOPBACK_HOSTS=new Set(['127.0.0.1','localhost','::1','[::1]']);
if(!LOOPBACK_HOSTS.has(host)&&process.env.ASTRO_UI_DESIGNER_ALLOW_REMOTE!=='1'){
  console.error(`Refusing to listen on ${host}: anyone who can reach that address could open this designer session.\nUse 127.0.0.1, or set ASTRO_UI_DESIGNER_ALLOW_REMOTE=1 if the network is trusted. Traffic is not encrypted.`);
  process.exit(1);
}

// Local API protection.
//  - /api/* needs the per-launch token in a header and must come from this page's origin.
//  - The page that carries the token is only served to a browser that opened a launch link.
//    The link is exchanged for a cookie, so another local user or process that only knows the
//    port gets a locked page instead of the token.
const apiToken=process.env.ASTRO_UI_DESIGNER_TOKEN||crypto.randomBytes(24).toString('hex');
// Development only: serve the page to every local client. For single-user machines and tools
// that open the bare address.
const trustLocalClients=process.env.ASTRO_UI_DESIGNER_TRUST_LOCAL_CLIENTS==='1'&&LOOPBACK_HOSTS.has(host);
const LAUNCH_CODE_TTL_MS=120000;
const launchCodes=new Map(); // one-time code -> time it expires
function sameSecret(given,expected){const a=Buffer.from(String(given??'')),b=Buffer.from(String(expected));return a.length===b.length&&crypto.timingSafeEqual(a,b)}
// Cookies are shared by every port of a host, so each instance uses its own cookie name.
function sessionCookieName(){return `aud_session_${port}`}
function hasSession(req){const name=sessionCookieName()+'=';return String(req.headers.cookie||'').split(';').map(c=>c.trim()).some(c=>c.startsWith(name)&&sameSecret(c.slice(name.length),apiToken))}
// The browser is started with a code that works once and soon expires, so the long-lived token
// never appears in a process list.
function createLaunchCode(){const code=crypto.randomBytes(18).toString('hex');launchCodes.set(code,Date.now()+LAUNCH_CODE_TTL_MS);return code}
function redeemLaunchCode(code){const key=String(code),expiry=launchCodes.get(key);if(expiry===undefined)return false;launchCodes.delete(key);return Date.now()<=expiry}
const allowedHosts=new Set([`127.0.0.1:${port}`,`localhost:${port}`,`[::1]:${port}`,`${host}:${port}`]);
function apiRequestProblem(req,{token=apiToken,hosts=allowedHosts}={}){
  const hostHeader=String(req.headers.host||'').toLowerCase();
  if(!hosts.has(hostHeader))return 'Host not allowed';
  const origin=req.headers.origin;
  if(origin&&!hosts.has(String(origin).replace(/^https?:\/\//i,'').toLowerCase()))return 'Cross-origin request blocked';
  const site=req.headers['sec-fetch-site'];
  if(site&&!['same-origin','none'].includes(String(site)))return 'Cross-site request blocked';
  if(req.method==='POST'&&!/^application\/json\b/i.test(String(req.headers['content-type']||'')))return 'JSON body required';
  if(!sameSecret(req.headers['x-aud-token'],token))return 'Missing or invalid API token';
  return '';
}
// A host application on this computer (embeddyn Lab, for one) may show the designer in a frame when it is
// named here: ASTRO_UI_DESIGNER_EMBED_ORIGINS holds its origins, separated by spaces. Only loopback http
// origins are taken; anything else is ignored, so the page stays unframeable from the network.
const embedOrigins=String(process.env.ASTRO_UI_DESIGNER_EMBED_ORIGINS||'').split(/\s+/).filter(o=>/^http:\/\/(127\.0\.0\.1|localhost|\[::1\]):\d{1,5}$/.test(o));
// Scripts only load from this server, so markup that slips into the page cannot run code.
// Styles stay inline-capable (the canvas positions every layer with them); designs may use remote
// images, media and fonts; the live preview frames a dev server on this computer.
const contentSecurityPolicy=["default-src 'self'","script-src 'self'","style-src 'self' 'unsafe-inline' https:","img-src 'self' data: blob: http: https:","media-src 'self' data: blob: http: https:","font-src 'self' data: http: https:","connect-src 'self' data: blob:","frame-src 'self' http://127.0.0.1:* http://localhost:*","object-src 'none'","base-uri 'self'","form-action 'self'",`frame-ancestors ${["'self'",...embedOrigins].join(' ')}`].join('; ');
const securityHeaders={'X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer',...(embedOrigins.length?{}:{'X-Frame-Options':'SAMEORIGIN'}),'Cross-Origin-Resource-Policy':'same-origin','Content-Security-Policy':contentSecurityPolicy};
function lockedPage(res,message=''){
  const body=`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Universal UI Designer - locked</title><style>body{margin:0;min-height:100vh;display:grid;place-items:center;font:15px/1.5 system-ui,sans-serif;background:#12151c;color:#e6e9ef}main{max-width:460px;padding:32px}h1{font-size:20px;margin:0 0 12px}p{margin:0 0 14px;color:#aab2c0}.error{color:#f2a0a6}label{display:block;margin-bottom:6px;font-size:13px}input{width:100%;box-sizing:border-box;padding:9px 10px;border-radius:6px;border:1px solid #3a4252;background:#0c0f14;color:inherit;font:inherit}button{margin-top:12px;padding:9px 16px;border:0;border-radius:6px;background:#4f7cff;color:#fff;font:inherit;cursor:pointer}</style></head><body><main><h1>This designer session is locked</h1><p>The designer can read and change files on this computer, so it only opens for the person who started it.</p><p>Open the link printed in the terminal where the designer was started, or paste the access token from that link below.</p>${message?`<p class="error" role="alert">${message}</p>`:''}<form method="get" action="/"><label for="token">Access token</label><input id="token" name="token" autocomplete="off" spellcheck="false" required autofocus><button type="submit">Open designer</button></form></main></body></html>`;
  res.writeHead(401,{...securityHeaders,'Content-Type':mime['.html'],'Cache-Control':'no-store'});res.end(body);
}
let workspaceRoot=''; let browsedCandidate=''; let browsedPrevious=null; let previewProc=null; let previewPort=4321; let previewUrl=''; let previewProxy=null; let tkPreview=null;
const roundTripRuntime=createRoundTripNodeRuntime();

function resolveStatic(raw){let pathname='/';try{pathname=decodeURIComponent(new URL(raw,url).pathname)}catch{}if(pathname==='/')pathname='/index.html';const fp=path.resolve(root,'.'+pathname);return fp.startsWith(path.resolve(root)+path.sep)||fp===path.resolve(root)?fp:null;}
function json(res,status,data){const body=JSON.stringify(data);res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Content-Length':Buffer.byteLength(body),'Cache-Control':'no-store'});res.end(body)}
function error(res,e,status=400){json(res,status,{error:e?.message||String(e)})}
async function body(req){let raw='';for await(const c of req){raw+=c;if(raw.length>10_000_000)throw new Error('Request too large')}return raw?JSON.parse(raw):{}}
function requireWorkspace(){if(!workspaceRoot)throw new Error('No workspace is open');return workspaceRoot}
// A path from a request, checked to stay inside the workspace and returned relative to it.
function workspaceRelative(rootPath,rel){return path.relative(rootPath,safeJoin(rootPath,String(rel)))||'.'}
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
// Runs a native dialog as a child process, so the server keeps answering while it is open.
function runDialog(command,args){return new Promise(resolve=>{let out='';const child=spawn(command,args,{stdio:['ignore','pipe','ignore'],windowsHide:true});child.stdout.on('data',d=>{out+=d});child.once('error',()=>resolve({status:-1,stdout:''}));child.once('close',status=>resolve({status,stdout:out}))})}
let scriptedFolderAnswers=0;
async function browseFolderNative(initialPath=''){
  // Automated runs (browser tests, tutorial recordings) answer the folder picker without a dialog.
  // A path-delimiter separated list is answered in order; the last answer repeats.
  if(process.env.ASTRO_UI_DESIGNER_E2E==='1'&&process.env.ASTRO_UI_DESIGNER_PICK_FOLDER){const list=process.env.ASTRO_UI_DESIGNER_PICK_FOLDER.split(path.delimiter).filter(Boolean);scriptedFolderAnswers++;return list[Math.min(list.length,scriptedFolderAnswers)-1]||''}
  const initial=String(initialPath||'').trim();
  if(process.platform==='win32'){
    const psInitial=initial?`$d.SelectedPath='${initial.replace(/'/g,"''")}';`:'';const ps=`Add-Type -AssemblyName System.Windows.Forms; $d=New-Object System.Windows.Forms.FolderBrowserDialog; $d.Description='Select project folder to import'; ${psInitial} if($d.ShowDialog() -eq [System.Windows.Forms.DialogResult]::OK){[Console]::Out.Write($d.SelectedPath)}`;
    const r=await runDialog('powershell.exe',['-NoProfile','-STA','-Command',ps]);if(r.status===0)return r.stdout.trim();
  }
  if(process.platform==='darwin'&&commandExists('osascript')){const r=await runDialog('osascript',['-e','POSIX path of (choose folder with prompt "Select project folder to import")']);if(r.status===0)return r.stdout.trim().replace(/\/$/,'');if(r.status===1)return ''}
  if(commandExists('zenity')){const args=['--file-selection','--directory','--title=Select project folder to import'];if(initial)args.push(`--filename=${initial.replace(/\/$/,'')}/`);const r=await runDialog('zenity',args);if(r.status===0)return r.stdout.trim();if(r.status===1)return ''}
  if(commandExists('kdialog')){const r=await runDialog('kdialog',['--getexistingdirectory',initial||process.cwd()]);if(r.status===0)return r.stdout.trim();if(r.status===1)return ''}
  throw new Error('Native folder picker is unavailable on this system. Use the browser project import picker instead.');
}


async function handleApi(req,res,pathname){
  const problem=apiRequestProblem(req);if(problem)return json(res,403,{error:problem});
  try{
    if(pathname==='/api/workspace/info')return json(res,200,{available:true,rootPath:workspaceRoot,preview:{running:Boolean(previewProc),url:previewUrl}});
    if(req.method!=='POST')return json(res,405,{error:'POST required'});const data=await body(req);
    if(pathname==='/api/workspace/open'){const requested=safeRoot(data.rootPath);const scan=await scanWorkspace(requested);if(requested===browsedCandidate)browsedPrevious={root:workspaceRoot};workspaceRoot=requested;return json(res,200,scan)}
    if(pathname==='/api/workspace/finish-browse'){if(data.restore&&browsedPrevious)workspaceRoot=browsedPrevious.root;browsedPrevious=null;browsedCandidate='';return json(res,200,{ok:true})}
    // The folder picker alone, for Browse buttons beside path fields: it opens nothing.
    if(pathname==='/api/workspace/pick-folder'){const selected=await browseFolderNative(data.initialPath||workspaceRoot||'');return json(res,200,selected?{path:selected}:{canceled:true})}
    if(pathname==='/api/workspace/browse'){const selected=await browseFolderNative(data.initialPath||workspaceRoot||'');if(!selected)return json(res,200,{canceled:true});const candidate=safeRoot(selected);const scan=await scanWorkspace(candidate);if(data.staged)browsedCandidate=candidate;else workspaceRoot=candidate;return json(res,200,{...scan,rootPath:candidate,browsed:true})}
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
    if(pathname==='/api/git/status'){const text=await git(wr,['status','--short','--branch']);return json(res,200,{text,lines:text.split(/\r?\n/).filter(Boolean)});}
    if(pathname==='/api/git/diff'){const args=['diff',...(data.staged?['--cached']:[]),'--'];if(data.relativePath)args.push(workspaceRelative(wr,data.relativePath));return json(res,200,{text:await git(wr,args)});}
    if(pathname==='/api/git/branches'){const tryGit=async a=>{try{return (await git(wr,a)).trim()}catch{return ''}};const current=await tryGit(['rev-parse','--abbrev-ref','HEAD']);const branches=(await tryGit(['branch','--format=%(refname:short)'])).split(/\r?\n/).filter(Boolean);const upstream=await tryGit(['rev-parse','--abbrev-ref','--symbolic-full-name','@{u}']);const counts=upstream?(await tryGit(['rev-list','--left-right','--count',`${upstream}...HEAD`])).split(/\s+/).map(Number):[0,0];const remote=await tryGit(['remote','get-url','origin']);const defaultBranch=(await tryGit(['symbolic-ref','--short','refs/remotes/origin/HEAD'])||'').replace(/^origin\//,'')||(branches.includes('main')?'main':branches.includes('master')?'master':'');return json(res,200,{current,branches,upstream,behind:counts[0]||0,ahead:counts[1]||0,remote,defaultBranch,hasGh:commandExists('gh')});}
    if(pathname==='/api/git/branch'){const name=String(data.name||'').trim();if(!name)throw new Error('Branch name is required');await git(wr,['check-ref-format','--branch',name]);await git(wr,['switch','-c',name]);return json(res,200,{ok:true,current:name});}
    if(pathname==='/api/git/switch'){const name=String(data.name||'').trim();const branches=(await git(wr,['branch','--format=%(refname:short)'])).split(/\r?\n/).filter(Boolean);if(!branches.includes(name))throw new Error(`Unknown branch: ${name}`);await git(wr,['switch',name]);return json(res,200,{ok:true,current:name});}
    if(pathname==='/api/git/push'){const current=(await git(wr,['rev-parse','--abbrev-ref','HEAD'])).trim();if(current==='HEAD')throw new Error('Cannot push a detached HEAD; create a branch first.');const out=await git(wr,['push','-u','origin',current]);return json(res,200,{ok:true,branch:current,text:out});}
    if(pathname==='/api/git/pr'){const title=String(data.title||'').trim();if(!title)throw new Error('Pull request title is required');const current=(await git(wr,['rev-parse','--abbrev-ref','HEAD'])).trim();const base=String(data.base||'').trim();if(base&&base===current)throw new Error('Base and head branch are the same; create a feature branch first.');const args=['pr','create','--title',title,'--body',String(data.body||'').slice(0,60000),'--head',current];if(base)args.push('--base',base);if(data.draft)args.push('--draft');const out=(await gh(wr,args)).trim();return json(res,200,{ok:true,url:(out.match(/https?:\/\/\S+/)||[out])[0]});}
    if(pathname==='/api/git/stage'){await git(wr,['add','--',data.relativePath?workspaceRelative(wr,data.relativePath):'.']);return json(res,200,{ok:true});}
    if(pathname==='/api/git/commit'){if(!String(data.message||'').trim())throw new Error('Commit message is required');const text=await git(wr,['commit','-m',String(data.message)]);return json(res,200,{ok:true,text});}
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
  const parsed=new URL(req.url||'/',url);
  if(parsed.pathname.startsWith('/api/'))return handleApi(req,res,parsed.pathname);
  if(!allowedHosts.has(String(req.headers.host||'').toLowerCase()))return void res.writeHead(403,securityHeaders).end('Host not allowed');
  if(process.env.ASTRO_UI_DESIGNER_E2E==='1'&&parsed.pathname==='/__e2e/scenarios.js'){res.writeHead(200,{...securityHeaders,'Content-Type':mime['.js'],'Cache-Control':'no-store'});return void fs.createReadStream(path.join(here,'tests','e2e','scenarios.js')).pipe(res)}
  const fp=resolveStatic(req.url||'/');if(!fp)return void res.writeHead(403,securityHeaders).end('Forbidden');
  const isPage=path.basename(fp)==='index.html'&&path.dirname(fp)===root;
  if(isPage&&!trustLocalClients){
    // A launch link is exchanged for the session cookie, then redirected so the secret leaves the address bar.
    const launch=parsed.searchParams.get('launch'),token=parsed.searchParams.get('token');
    if(launch!==null||token!==null){
      const accepted=launch!==null?redeemLaunchCode(launch):sameSecret(token,apiToken);
      if(!accepted)return lockedPage(res,launch!==null?'That launch link was already used or has expired.':'That access token does not belong to this session.');
      parsed.searchParams.delete('launch');parsed.searchParams.delete('token');const rest=parsed.searchParams.toString();
      res.writeHead(302,{...securityHeaders,'Set-Cookie':`${sessionCookieName()}=${apiToken}; Path=/; HttpOnly; SameSite=Lax`,Location:rest?`/?${rest}`:'/','Cache-Control':'no-store'});return void res.end();
    }
    if(!hasSession(req))return lockedPage(res);
  }
  fs.stat(fp,(err,st)=>{
    if(err||!st.isFile())return void res.writeHead(404,securityHeaders).end('Not found');
    const headers={...securityHeaders,'Content-Type':mime[path.extname(fp).toLowerCase()]||'application/octet-stream','Cache-Control':'no-store'};
    if(isPage){const html=fs.readFileSync(fp,'utf8').replace('</head>',`  <meta name="aud-api-token" content="${apiToken}" />\n  <meta name="aud-version" content="${appVersion}" />\n</head>`);res.writeHead(200,headers);return void res.end(html)}
    res.writeHead(200,headers);fs.createReadStream(fp).pipe(res);
  });
});

const appVersion=(()=>{try{return fs.readFileSync(path.join(here,'VERSION'),'utf8').trim()}catch{return'dev'}})();
function openWindow(){
  if(process.argv.includes('--no-browser'))return;
  const link=trustLocalClients?url:`${url}/?launch=${createLaunchCode()}`;
  try{
    if(process.platform==='win32'){spawn('cmd',['/c','start','',link],{detached:true,stdio:'ignore'}).unref();return}
    if(process.platform==='darwin'){spawn('open',[link],{detached:true,stdio:'ignore'}).unref();return}
    for(const cmd of ['chromium','chromium-browser','google-chrome','google-chrome-stable'])if(commandExists(cmd)){spawn(cmd,[`--app=${link}`,'--new-window'],{detached:true,stdio:'ignore'}).unref();return}
    if(commandExists('xdg-open'))spawn('xdg-open',[link],{detached:true,stdio:'ignore'}).unref();
  }catch(e){console.warn(`Could not open browser automatically: ${e.message}`)}
}
server.listen(port,host,()=>{
  port=server.address().port;url=`http://${host}:${port}`;
  allowedHosts.clear();for(const name of [`127.0.0.1:${port}`,`localhost:${port}`,`[::1]:${port}`,`${host}:${port}`])allowedHosts.add(name);
  const desktopParent=process.env.AUD_ELECTRON_PARENT_PIPE==='1';
  if(desktopParent)console.log(`AUD_DESIGNER_READY:${url}`);
  console.log(`Universal UI Designer ${appVersion} is running at ${url}`);
  // The desktop app passes the token itself; everyone else opens the designer through this link.
  if(!desktopParent&&!trustLocalClients)console.log(`Open ${url}/?token=${apiToken}\nThe link holds the access token for this session. Keep it private.`);
  if(!LOOPBACK_HOSTS.has(host))console.warn(`Warning: listening on ${host}. Traffic, including the access token, is not encrypted.`);
  console.log('Local workspace API enabled. Press Ctrl+C to stop.');
  openWindow();
});
let shuttingDown=false;
function shutdown(){if(shuttingDown)return;shuttingDown=true;stopPreview();previewProxy?.stop();tkPreview?.stop();roundTripRuntime.dispose();server.close(()=>process.exit(0));setTimeout(()=>process.exit(0),5000).unref()}
for(const sig of ['SIGINT','SIGTERM'])process.on(sig,shutdown);
if(process.env.AUD_ELECTRON_PARENT_PIPE==='1'){process.stdin.resume();process.stdin.on('end',shutdown)}
