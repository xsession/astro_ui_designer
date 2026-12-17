const apiToken=()=>globalThis.document?.querySelector?.('meta[name="aud-api-token"]')?.content||'';
async function api(path, body=null, signal){if(window.__ASTRO_UI_VSCODE__?.request)return window.__ASTRO_UI_VSCODE__.request(path,body,signal);const headers={'X-AUD-Token':apiToken()};const init=body==null?{headers,signal}:{method:'POST',headers:{...headers,'Content-Type':'application/json'},body:JSON.stringify(body),signal};const r=await fetch(`/api/${path}`,init);if(!r.ok){const problem=await r.text();let detail;try{detail=JSON.parse(problem).error}catch{}throw new Error(detail||problem||`${r.status} ${r.statusText}`)}return r.json();}
export async function openWorkspace(rootPath){return api('workspace/open',{rootPath});}
export async function pickFolder(initialPath=''){return api('workspace/pick-folder',{initialPath});}
export async function browseWorkspace(initialPath='',{staged=false}={}){return api('workspace/browse',{initialPath,staged});}
export async function readBrowsedWorkspaceFile(relativePath){return api('workspace/read-browsed',{relativePath});}
export async function finishBrowsedWorkspace(restore=false){return api('workspace/finish-browse',{restore});}
export async function rescanWorkspace(){return api('workspace/rescan',{});}
export async function readWorkspaceFile(relativePath){return api('workspace/read',{relativePath});}
export async function writeWorkspaceFile(relativePath,content){return api('workspace/write',{relativePath,content});}
export async function statWorkspaceFile(relativePath){return api('workspace/stat',{relativePath});}
function requestAgent(path, body, signal){
  if(!window.__ASTRO_UI_VSCODE__ && !apiToken())throw new Error('Start Universal UI Designer with the launcher to connect to a model.');
  return api(path,body,signal);
}
export async function agentChat(body,signal){return requestAgent('agent/chat',body,signal);}
export async function agentModels(baseUrl=''){return requestAgent('agent/models',{baseUrl});}
export async function agentContext(workspaceRoot='',skills=[],signal){return requestAgent('agent/context',{workspaceRoot,skills},signal);}
export async function gitStatus(){return api('git/status',{});}
export async function gitDiff(relativePath='',{staged=false}={}){return api('git/diff',{relativePath,staged});}
export async function gitStage(relativePath=''){return api('git/stage',{relativePath});}
export async function gitCommit(message){return api('git/commit',{message});}
export async function gitBranches(){return api('git/branches',{});}
export async function gitCreateBranch(name){return api('git/branch',{name});}
export async function gitSwitchBranch(name){return api('git/switch',{name});}
export async function gitPush(){return api('git/push',{});}
export async function gitCreatePullRequest(options){return api('git/pr',options);}
export async function startTkPreview(entry){return api('preview/tk-start',{entry});}
export async function stopTkPreview(){return api('preview/tk-stop',{});}
export async function startPreview(cwd=''){return api('preview/start',cwd?{cwd}:{});}
export async function findPreviewLiterals(files,value){return api('preview/literals',{files,value});}
export async function planGeneratedExpression(data){return api('preview/generated-plan',data);}
export async function planRuntimeExpression(data){return api('preview/runtime-plan',data);}
export async function planPreviewLiteral(candidate,value,nextValue){return api('preview/literal-plan',{candidate,value,nextValue});}
export async function connectPreview(url){return api('preview/connect',{url});}
export async function disconnectPreview(){return api('preview/disconnect',{});}
export async function stopPreview(){return api('preview/stop',{});}
export async function workspaceInfo(){return api('workspace/info',{});}
export async function isWorkspaceApiAvailable(){try{await workspaceInfo();return true}catch{return false}}
export async function roundTripHealth(){return api('roundtrip/health',{});}
export async function roundTripInspectSource(relativePath,backend='astro'){return api('roundtrip/inspect',{relativePath,backend});}
export async function roundTripPlanSource({relativePath,backend='astro',baselineFingerprint='',sourceIdentity={},nodeId='',changes=[]}={}){return api('roundtrip/plan',{relativePath,backend,baselineFingerprint,sourceIdentity,nodeId,changes});}
export async function roundTripApplySource({relativePath,baselineFingerprint,nextSource,backend='astro'}={}){return api('roundtrip/apply',{relativePath,baselineFingerprint,nextSource,backend});}
export async function roundTripWatchStart(){return api('roundtrip/watch/start',{});}
export async function roundTripWatchPoll(after=0){return api('roundtrip/watch/poll',{after});}
export async function roundTripWatchStop(){return api('roundtrip/watch/stop',{});}
export async function roundTripPreviewStart(backend='astro'){return api('roundtrip/preview/start',{backend});}
export async function roundTripPreviewStop(){return api('roundtrip/preview/stop',{});}
