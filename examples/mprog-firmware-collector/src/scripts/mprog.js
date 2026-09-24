const firmwareCatalog = [
  {eb:'EB-20481',el:'EL-88102',release:'R3-winter',product:'Anyscan',modality:'CT',subsystem:'Robocart',component:'MCO Servo 1',steps:[
    ['Verify package','Confirm the selected release, product, modality, subsystem and component before touching the target hardware.'],
    ['Connect programmer','Connect the selected programmer and verify target power before continuing.'],
    ['Identify target','Read the MCU/FPGA identifier and confirm that it matches the package metadata.'],
    ['Program firmware','Write the validated firmware image. Do not disconnect the target while programming is active.'],
    ['Verify result','Run read-back / verification and record the programming result.'],
  ]},
  {eb:'EB-20115',el:'EL-87318',release:'R3-test',product:'Nanoscan',modality:'PET',subsystem:'Bed',component:'Controller',steps:[
    ['Prepare device','Place the device in service mode and confirm the target serial number.'],['Connect programmer','Attach the service programmer to the controller header.'],['Load package','Load the R3-test package selected from the repository.'],['Program','Flash the controller and wait for completion.'],['Validate','Power-cycle and run the post-programming self-test.']
  ]},
  {eb:'EB-19871',el:'EL-84001',release:'R2-service',product:'Anyscan',modality:'MRI',subsystem:'Robocart',component:'Safety IO',steps:[
    ['Check service bulletin','Review the release notes before programming.'],['Isolate power','Follow the service isolation procedure.'],['Connect programmer','Attach the approved interface.'],['Program','Write and verify the image.'],['Restore','Remove service hardware and restore normal operation.']
  ]}
];
const recent = ['EB-20481','EL-88102','EB-20115','EL-87318','EB-19871'];
const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
let selected = firmwareCatalog[0];
let step = 0;
let menu = '';

function closeMenus(){ menu=''; $$('[data-menu]').forEach(el=>el.hidden=true); $$('.menu-trigger').forEach(b=>b.setAttribute('aria-expanded','false')); }
function openMenu(name,button){ const same=menu===name; closeMenus(); if(same)return; menu=name; const p=document.querySelector(`.menu-popup[data-menu="${name}"]`); if(p){p.hidden=false;button.setAttribute('aria-expanded','true')}}
function selectFirmware(item){ selected=item; step=0; $('#firmware-search').value=item.eb; renderResults([item]); renderStep(); closeMenus(); }
function renderResults(items){ const host=$('#results'); host.innerHTML='<strong>Results</strong>'; if(!items.length){host.insertAdjacentHTML('beforeend','<div>No matching firmware</div>');return;} for(const item of items){const b=document.createElement('button');b.className='result-row';b.textContent=`${item.eb} / ${item.el} · ${item.release}`;b.onclick=()=>selectFirmware(item);host.appendChild(b);} }
function renderStep(){ const total=selected.steps.length; step=Math.max(0,Math.min(step,total-1)); const [title,text]=selected.steps[step]; $('#step-number').textContent=`${step+1} / ${total}`; $('#step-name').textContent=title; $('#instruction').textContent=text; $('#instruction-meta').textContent=`${selected.release} · ${selected.product} · ${selected.modality} · ${selected.subsystem} · ${selected.component}`; $('#next-step').textContent=step===total-1?'Finish':'Next Step'; }
function toast(text){const t=$('#toast');t.textContent=text;t.hidden=false;clearTimeout(t._timer);t._timer=setTimeout(()=>t.hidden=true,1800)}
function saveState(){ const payload={selected,step,theme:document.body.dataset.theme||'light',savedAt:new Date().toISOString()}; const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(payload,null,2)],{type:'application/json'}));a.download='mprog-session.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);toast('Session saved'); }
function openSelector(){ const fields={release:selected.release,product:selected.product,modality:selected.modality,subsystem:selected.subsystem,component:selected.component}; for(const [k,v] of Object.entries(fields)){const el=document.querySelector(`[name="${k}"]`);if(el)el.value=v;} $('#selector-backdrop').hidden=false; closeMenus(); }
function applySelector(){ const next={...selected}; for(const key of ['release','product','modality','subsystem','component'])next[key]=document.querySelector(`[name="${key}"]`).value; selected=next; $('#selector-backdrop').hidden=true; renderResults([selected]); renderStep(); toast('Manual selection applied'); }

$$('.menu-trigger').forEach(b=>b.addEventListener('click',e=>{e.stopPropagation();openMenu(b.dataset.openMenu,b)}));
document.addEventListener('click',e=>{if(!e.target.closest('.mprog-menubar'))closeMenus()});
$('#firmware-search').addEventListener('input',e=>{const q=e.target.value.trim().toLowerCase();renderResults(firmwareCatalog.filter(x=>!q||`${x.eb} ${x.el} ${x.release} ${x.product} ${x.modality} ${x.subsystem} ${x.component}`.toLowerCase().includes(q)).slice(0,4));});
$('#next-step').addEventListener('click',()=>{if(step<selected.steps.length-1){step++;renderStep()}else toast('Programming workflow complete')});
$('[data-action="save"]').onclick=saveState;
$('[data-action="exit"]').onclick=()=>{closeMenus();$('#closed-screen').hidden=false};
$('#reopen-app').onclick=()=>$('#closed-screen').hidden=true;
$$('[data-recent]').forEach((b,i)=>b.onclick=()=>{const q=recent[i]||'';const item=firmwareCatalog.find(x=>x.eb===q||x.el===q);if(item)selectFirmware(item);else{$('#firmware-search').value=q;renderResults([]);closeMenus()}});
$('[data-theme="dark"]').onclick=()=>{document.body.dataset.theme='dark';closeMenus();toast('Dark theme enabled')};
$('[data-theme="light"]').onclick=()=>{document.body.dataset.theme='light';closeMenus();toast('Light theme enabled')};
$('[data-action="selector"]').onclick=openSelector;
$('#selector-close').onclick=()=>$('#selector-backdrop').hidden=true;
$('#selector-cancel').onclick=()=>$('#selector-backdrop').hidden=true;
$('#selector-apply').onclick=applySelector;
$('[data-action="tutorial"]').onclick=()=>{closeMenus();$('#instruction').textContent='Search by EB/EL number, select a firmware package, verify the manual selector if needed, then follow each numbered step.';$('#instruction-meta').textContent='Tutorial'};
$('[data-action="about"]').onclick=()=>{closeMenus();$('#instruction').textContent='MProg Firmware Collector is an operator-oriented firmware selection and programming workflow derived from the supplied design.drawio.';$('#instruction-meta').textContent='About MProg'};
renderResults([selected]);renderStep();
