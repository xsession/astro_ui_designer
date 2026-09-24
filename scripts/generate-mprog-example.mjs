import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { importDrawioText, exportDrawio } from '../standalone/js/drawio-io.js';
import { createNode, makeId, walk } from '../standalone/js/model.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(here, '..');
const exampleDir = path.join(rootDir, 'examples', 'mprog-firmware-collector');
const drawioPath = path.join(exampleDir, 'reference', 'design.drawio');
const outProject = path.join(exampleDir, 'designer-project.json');

const source = fs.readFileSync(drawioPath, 'utf8');
const imported = await importDrawioText(source, { projectName: 'MProg Firmware Collector' });
const sourcePage = imported.pages.find(p => p.name === 'GUI_design') || imported.pages[0];
const importedCanvas = sourcePage.root.children?.[0];
const frame = importedCanvas?.children?.find(n => n.meta?.drawio?.cellId === '2');
if (!frame) throw new Error('The GUI_design diagram does not contain the expected application frame (mxCell 2).');

const copy = v => JSON.parse(JSON.stringify(v));
const project = copy(imported);
project.id = 'project-mprog-firmware-collector';
project.name = 'mprog-firmware-collector';
project.pages = [copy(sourcePage)];
const page = project.pages[0];
page.id = 'page-mprog-firmware-collector';
page.name = 'MProg Firmware Collector';
page.route = '/';
page.filename = 'index.astro';
page.seo = {
  title: 'MProg - Firmware Collector',
  description: 'Operator workflow for selecting firmware packages and following programming instructions.',
  canonical: '',
  ogImage: '',
};
page.root.id = 'mprog-page-root';
page.root.name = 'MProgFirmwareCollectorPage';
page.root.props = { ...(page.root.props || {}), title: 'MProg - Firmware Collector', description: page.seo.description };
page.root.style ||= { base: {} };
page.root.style.base = {
  ...(page.root.style.base || {}),
  margin: '0',
  minHeight: '100vh',
  padding: '24px',
  display: 'flex',
  justifyContent: 'center',
  alignItems: 'flex-start',
  background: '#d8dde3',
  color: '#1d252d',
  fontFamily: 'Inter, Segoe UI, Arial, sans-serif',
};

const designCanvas = createNode('freeform', {
  id: 'mprog-design-canvas',
  name: 'MProg 640x730 reference frame',
  style: { base: {
    position: 'relative', width: '640px', minHeight: '730px', height: '730px', overflow: 'visible',
    background: '#eef1f4', border: '1px solid #7a858f', boxShadow: '0 18px 55px rgba(20,28,36,.22)'
  } },
  meta: { sourceOwnership: 'designer', drawioCanvas: true, drawioPageId: page.id, title: 'Derived from design.drawio GUI_design frame' },
});
const mainFrame = copy(frame);
mainFrame.id = 'mprog-window';
mainFrame.name = 'MProg Window';
mainFrame.style.base = { ...(mainFrame.style?.base || {}), position: 'absolute', left: '0px', top: '0px', width: '640px', height: '730px', background: '#f5f7f9', border: '1px solid #7e8994', overflow: 'hidden' };
designCanvas.children = [mainFrame];
page.root.children = [designCanvas];

function byCell(id) {
  let found = null;
  walk(mainFrame, n => { if (n.meta?.drawio?.cellId === String(id)) found = n; });
  return found;
}
function stableize(node, parentKey='mprog') {
  const cell = node.meta?.drawio?.cellId;
  node.id = cell ? `${parentKey}-cell-${String(cell).replace(/[^A-Za-z0-9_-]/g,'_')}` : `${parentKey}-${String(node.name||node.type).toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'') || node.type}`;
  let i=0;
  for (const child of node.children || []) stableize(child, `${node.id}-${++i}`);
}
stableize(mainFrame, 'mprog');
mainFrame.id = 'mprog-window';

function semanticize(cellId, type, props={}, patchStyle={}, patchMeta={}) {
  const n = byCell(cellId); if (!n) throw new Error(`Missing mxCell ${cellId}`);
  n.type = type;
  n.props = { ...(n.props || {}), ...props };
  n.style ||= { base: {} };
  n.style.base = { ...(n.style.base || {}), ...patchStyle };
  n.meta = { ...(n.meta || {}), ...patchMeta };
  n.children = [];
  return n;
}

const windowBody = byCell('3');
windowBody.name = 'Application Surface';
windowBody.style.base = { ...(windowBody.style.base || {}), background:'#f8fafc', border:'1px solid #77838e', boxShadow:'none' };
const chrome = byCell('4');
chrome.name = 'Native Window Chrome';
chrome.style.base = { ...(chrome.style.base || {}), background:'#edf1f4', border:'none', borderBottom:'1px solid #a8b1ba' };
const maxFrame = byCell('5'); if (maxFrame) { maxFrame.name='Maximize'; maxFrame.style.base={...(maxFrame.style.base||{}),background:'transparent',border:'none'}; }
const minButton = semanticize('6','button',{text:'—',buttonType:'button'},{background:'transparent',color:'#39444d',border:'none',padding:'0',fontSize:'14px',fontWeight:'500',borderRadius:'0'}, {title:'Minimize window'});
const maximizeGlyph = byCell('7'); if(maximizeGlyph){maximizeGlyph.name='Maximize glyph';maximizeGlyph.style.base={...(maximizeGlyph.style.base||{}),background:'transparent',border:'1px solid #59636d',pointerEvents:'none'};}
const closeButton = semanticize('8','button',{text:'×',buttonType:'button'},{background:'transparent',color:'#39444d',border:'none',padding:'0',fontSize:'18px',fontWeight:'500',borderRadius:'0'}, {title:'Close window'});
const title = semanticize('9','heading',{text:'MProg - Firmware Collector',level:'1'},{background:'#253b4d',color:'#f7fafc',border:'none',fontSize:'20px',fontWeight:'650',lineHeight:'50px',padding:'0 18px',textAlign:'left'}, {ariaLabel:'MProg - Firmware Collector'});

const menuSpecs = [
  ['12','File','file-menu'],['14','Recents','recents-menu'],['16','Settings','settings-menu'],['15','Help','help-menu']
];
for (const [cell,label,target] of menuSpecs) {
  const n=semanticize(cell,'button',{text:label,buttonType:'button'},{background:'#eef2f5',color:'#26313b',border:'none',borderRight:'1px solid #c9d0d6',borderBottom:'1px solid #b8c1c9',padding:'0',fontWeight:'600',borderRadius:'0'},{title:`Open ${label} menu`});
  n.id=`mprog-menu-${label.toLowerCase()}`;
  n.actions=[{id:`act-${target}`,event:'click',type:'show',target,value:'',condition:''}];
}
const menuFill=byCell('17'); if(menuFill){menuFill.name='Menu Bar Fill';menuFill.style.base={...(menuFill.style.base||{}),background:'#eef2f5',border:'none',borderBottom:'1px solid #b8c1c9'};}

const search = semanticize('O54JApCQugDVZnWspOZX-108','input',{inputType:'search',name:'firmwareSearch',placeholder:'Search by EB / EL number',value:'',autocomplete:'off'},{background:'#fff',color:'#1e2933',border:'1px solid #9ba7b1',borderRadius:'4px',padding:'0 10px',fontSize:'13px',boxShadow:'inset 0 1px 2px rgba(0,0,0,.04)'},{domId:'firmware-search',ariaLabel:'Search firmware by EB or EL number'});
search.id='mprog-search';search.bindings={value:'state.searchTerm'};
const results = byCell('O54JApCQugDVZnWspOZX-112');
results.id='mprog-results';results.name='Search Results';
results.style.base={...(results.style.base||{}),background:'#fff',border:'1px solid #b4bdc6',borderRadius:'4px',padding:'9px 11px',boxShadow:'none',overflow:'hidden'};
results.children=[];
const resultsText=createNode('text',{id:'mprog-results-text',name:'Results summary',props:{text:'Results\nNo firmware selected'},style:{base:{margin:'0',fontSize:'12px',lineHeight:'1.45',color:'#43505b',whiteSpace:'pre-wrap'}},bindings:{text:'state.resultSummary'}});
results.children.push(resultsText);

const stepText=semanticize('103','text',{text:'1 / 5\nActual / total step'},{display:'flex',alignItems:'center',justifyContent:'center',textAlign:'center',fontSize:'14px',fontWeight:'650',lineHeight:'1.35',color:'#34404a',background:'transparent',border:'none'},{domId:'step-counter'});
stepText.id='mprog-step-text';stepText.bindings={text:'state.stepLabel'};
const nextButton=semanticize('97','button',{text:'Next Step',buttonType:'button'},{background:'#2d6f9f',color:'#fff',border:'1px solid #215879',borderRadius:'8px',fontWeight:'700',fontSize:'14px',padding:'0',boxShadow:'0 3px 9px rgba(28,76,109,.2)'},{domId:'next-step',ariaLabel:'Advance to the next programming step'});
nextButton.id='mprog-next-step';nextButton.actions=[
  {id:'act-next-step-label',event:'click',type:'setText',target:stepText.id,value:'2 / 5\nActual / total step',condition:''},
  {id:'act-next-instruction',event:'click',type:'setText',target:'mprog-instruction-text',value:'Connect the selected programmer and verify target power before continuing.',condition:''},
  {id:'act-next-state',event:'click',type:'setState',target:'',value:'stepLabel=2 / 5',condition:''},
];

const imagePanel=byCell('99');imagePanel.id='mprog-instruction-image-panel';imagePanel.name='Instruction Image Panel';imagePanel.style.base={...(imagePanel.style.base||{}),background:'#e8edf1',border:'1px solid #aeb8c1',borderRadius:'4px',boxShadow:'none'};
const imageLabel=semanticize('100','text',{text:'Instruction image'},{fontSize:'12px',fontWeight:'600',color:'#6c7882',display:'flex',alignItems:'center',justifyContent:'center',textAlign:'center',background:'transparent',border:'none'},{ariaLabel:'Instruction image placeholder'});
const instructionPanel=byCell('101');instructionPanel.id='mprog-instruction-panel';instructionPanel.name='Operator Instruction Panel';instructionPanel.style.base={...(instructionPanel.style.base||{}),background:'#fff',border:'1px solid #aeb8c1',borderRadius:'4px',boxShadow:'none',padding:'0'};
const instructionText=semanticize('102','text',{text:'Instructions for the operator'},{fontSize:'14px',fontWeight:'600',lineHeight:'1.5',color:'#34404a',display:'flex',alignItems:'center',justifyContent:'center',textAlign:'center',background:'transparent',border:'none',padding:'8px'},{domId:'operator-instruction'});
instructionText.id='mprog-instruction-text';instructionText.bindings={text:'state.instruction'};

function menuCard(id, left, top, width, children, titleText) {
  const card=createNode('card',{id,name:titleText,style:{base:{position:'absolute',left:`${left}px`,top:`${top}px`,width:`${width}px`,padding:'4px',display:'flex',flexDirection:'column',gap:'2px',background:'#fff',border:'1px solid #808b95',borderRadius:'3px',boxShadow:'0 8px 22px rgba(24,32,40,.22)',zIndex:'60'}},meta:{hidden:true,sourceOwnership:'designer',title:titleText}});
  card.children=children;
  return card;
}
function menuButton(id,text,actions=[]) {return createNode('button',{id,name:text,props:{text,buttonType:'button'},style:{base:{width:'100%',height:'24px',padding:'0 8px',justifyContent:'flex-start',background:'transparent',color:'#26323c',border:'none',borderRadius:'2px',fontWeight:'500'}},actions});}
const fileMenu=menuCard('file-menu',4,110,118,[menuButton('file-save','Save',[{id:'file-save-emit',event:'click',type:'emit',value:'save',target:'',condition:''}]),menuButton('file-exit','Exit',[{id:'file-exit-state',event:'click',type:'setState',value:'appClosed=true',target:'',condition:''},{id:'file-exit-hide',event:'click',type:'hide',target:'mprog-window',value:'',condition:''}])],'File menu');
const recentsMenu=menuCard('recents-menu',82,110,180,['EB-20481 · R3 winter','EL-18302 · R2 service','EB-20115 · R3 test','…','EL-17490 · R1 archive'].map((t,i)=>menuButton(`recent-${i+1}`,t,[{id:`recent-${i+1}-set`,event:'click',type:'setText',target:'mprog-results-text',value:`Results\n${t}`,condition:''}])),'Recent selections');
const settingsMenu=menuCard('settings-menu',162,110,155,[menuButton('theme-dark','Dark',[{id:'theme-dark-state',event:'click',type:'setState',value:'theme=dark',target:'',condition:''}]),menuButton('theme-light','Light',[{id:'theme-light-state',event:'click',type:'setState',value:'theme=light',target:'',condition:''}]),menuButton('manual-selector','Manual selector',[{id:'manual-selector-show',event:'click',type:'show',target:'manual-selector-modal',value:'',condition:''}])],'Settings menu');
const helpMenu=menuCard('help-menu',242,110,150,[menuButton('help-tutorial','Tutorial',[{id:'help-tutorial-text',event:'click',type:'setText',target:'mprog-instruction-text',value:'Tutorial: search for a firmware package, verify the release selector, then follow each programming step.',condition:''}]),menuButton('help-about','About MProg',[{id:'help-about-text',event:'click',type:'setText',target:'mprog-instruction-text',value:'MProg Firmware Collector — operator-oriented firmware selection and programming workflow.',condition:''}])],'Help menu');

const modal=createNode('card',{id:'manual-selector-modal',name:'Manual firmware selector',style:{base:{position:'absolute',left:'170px',top:'215px',width:'300px',height:'285px',padding:'14px',display:'flex',flexDirection:'column',gap:'9px',background:'#f8fafc',border:'1px solid #6f7b85',borderRadius:'6px',boxShadow:'0 18px 46px rgba(18,28,38,.3)',zIndex:'80'}},meta:{hidden:true,sourceOwnership:'designer',title:'Manual firmware selector'}});
modal.children.push(
  createNode('heading',{id:'selector-title',props:{text:'Firmware selector',level:'2'},style:{base:{margin:'0',fontSize:'17px',lineHeight:'1.2',color:'#27333d'}}}),
  ...[['Release','R3-winter'],['Product type','Anyscan'],['Modality','CT'],['Subsystem','Robocart'],['Component','MCO Servo 1']].flatMap(([label,value],i)=>[
    createNode('label',{id:`selector-label-${i}`,props:{text:label},style:{base:{fontSize:'11px',margin:'0',fontWeight:'700',color:'#66727d'}}}),
    createNode('input',{id:`selector-field-${i}`,props:{inputType:'text',name:label.toLowerCase().replace(/\s+/g,'_'),value,placeholder:value},style:{base:{height:'26px',padding:'3px 7px',background:'#fff',border:'1px solid #aab4bd',borderRadius:'3px',color:'#27333d'}}})
  ]),
  createNode('row',{id:'selector-actions',style:{base:{display:'flex',gap:'7px',justifyContent:'flex-end'}},children:[
    createNode('button',{id:'selector-cancel',props:{text:'Cancel'},style:{base:{height:'27px',padding:'0 10px',background:'#eef2f5',color:'#34414b',border:'1px solid #a8b2bb'}},actions:[{id:'selector-cancel-hide',event:'click',type:'hide',target:'manual-selector-modal',value:'',condition:''}]}),
    createNode('button',{id:'selector-apply',props:{text:'Apply'},style:{base:{height:'27px',padding:'0 10px',background:'#2d6f9f',color:'#fff',border:'1px solid #215879'}},actions:[{id:'selector-apply-result',event:'click',type:'setText',target:'mprog-results-text',value:'Results\nR3-winter · Anyscan · CT · Robocart · MCO Servo 1',condition:''},{id:'selector-apply-hide',event:'click',type:'hide',target:'manual-selector-modal',value:'',condition:''}]})
  ]})
);

mainFrame.children.push(fileMenu,recentsMenu,settingsMenu,helpMenu,modal);

project.variables = [
  {id:'state-search',name:'searchTerm',type:'string',initial:''},
  {id:'state-results',name:'resultSummary',type:'string',initial:'Results\nNo firmware selected'},
  {id:'state-step',name:'stepLabel',type:'string',initial:'1 / 5\nActual / total step'},
  {id:'state-instruction',name:'instruction',type:'string',initial:'Instructions for the operator'},
  {id:'state-theme',name:'theme',type:'string',initial:'light'},
  {id:'state-closed',name:'appClosed',type:'boolean',initial:false},
];
project.design ||= {}; project.design.flows=[{id:'flow-operator',name:'Firmware programming workflow',startPageId:page.id}];
project.simulation ||= {}; project.simulation.settings={...(project.simulation.settings||{}),scope:'page',viewport:'desktop',showHotspots:true,showState:true,reducedMotion:false,autoDelays:true};
project.design.interchange ||= {};
project.design.interchange.drawio={version:1,pages:[{pageId:page.id,diagramId:'GUI_design',name:'GUI_design'}],edges:[]};
project.design.interchange.sourceReference={format:'drawio',file:'reference/design.drawio',diagram:'GUI_design',frameCellId:'2',originalSize:{width:640,height:730},notes:'The application frame and labels are derived directly from the uploaded design.drawio. The original multi-page file remains bundled verbatim as reference.'};
project.editor ||= {}; project.editor.sourceOwnershipDefault='designer';
project.settings.language='en';
project.settings.breakpoints=[{id:'base',label:'Desktop',width:960},{id:'compact',label:'Compact',width:720},{id:'mobile',label:'Mobile',width:420}];
project.theme={active:'default',themes:{default:{label:'MProg Light',tokens:{'color-bg':'#d8dde3','color-surface':'#f8fafc','color-text':'#1d252d','color-muted':'#e8edf1','color-primary':'#2d6f9f','color-border':'#aeb8c1','radius-sm':'4px','radius-md':'6px','shadow-sm':'0 4px 14px rgba(20,28,36,.12)'}}}};

const projectText = JSON.stringify(project,null,2)+'\n';
fs.writeFileSync(outProject, projectText);
fs.writeFileSync(path.join(exampleDir,'mprog-firmware-collector.astro-ui.json'), projectText);
for (const bundled of [
  path.join(rootDir,'standalone','examples','mprog-firmware-collector.json'),
  path.join(rootDir,'vscode-extension','designer','examples','mprog-firmware-collector.json'),
]) {
  fs.mkdirSync(path.dirname(bundled),{recursive:true});
  fs.writeFileSync(bundled, projectText);
}
const generatedDir=path.join(exampleDir,'generated');
fs.mkdirSync(generatedDir,{recursive:true});
fs.writeFileSync(path.join(generatedDir,'mprog-firmware-collector.drawio'), exportDrawio(project,{modified:'2026-09-09T00:00:00.000Z'}));
console.log(`Wrote ${path.relative(rootDir,outProject)} with ${project.pages.length} page and ${mainFrame.children.length} top-level frame children.`);
