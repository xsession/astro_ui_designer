import assert from 'node:assert/strict';
import { installRoundTripAppBridge, unwrapNeutralWebDocument, unwrapNeutralPage, resolveReactVisualEntry } from '../standalone/js/roundtrip-app-bridge.js';
import { parseMarkupNeutral } from '../standalone/js/roundtrip-neutral-ir.js';
import { createSampleProject, allNodes } from '../standalone/js/model.js';
import { generateAstroProject } from '../standalone/js/astro-exporter.js';
import { inspectSourceAst, parserAvailability } from '../roundtrip-node.mjs';
const project={pages:[],components:[],workspace:{rootPath:'',files:[],sourceMappings:[]}};const api=installRoundTripAppBridge({getProject:()=>project,getSelected:()=>null});assert.equal(typeof api.summary,'function');const summary=await api.summary();assert.equal(summary.dirtyState,'clean');assert.ok((await api.adapters()).some(x=>x.id==='astro'));assert.ok((await api.adapters()).some(x=>x.id==='qml'));const analysis=await api.analyzeFiles([{filename:'Main.qml',content:'import QtQuick\nItem { id: root; width: 100; height: 80 }'}]);assert.equal(analysis.backend,'qml');const imported=await api.importFiles([{filename:'Main.qml',content:'import QtQuick\nItem {\n  id: root\n  width: 100\n  height: 80\n}'}],{backend:'qml',name:'QML Test'});assert.equal(imported.backend,'qml');assert.equal(project.workspace.roundTrip.backend,'qml');assert.equal(project.pages.length,1);const verified=await api.verifyExport('tkinter');assert.equal(verified.ok,true);assert.equal(verified.import.ok,true);assert.ok(Number.isInteger(verified.import.nodes));await api.dispose();console.log('roundtrip-app-bridge.test.mjs passed');
const htmlRoot=parseMarkupNeutral('<html><head><title>Page title</title></head><body><main><h1>Page</h1></main></body></html>',{backend:'vanilla-js'}).root;
assert.equal(unwrapNeutralWebDocument(htmlRoot,'vanilla-js').children[0].tag,'main','HTML body is unwrapped while main is preserved');
assert.equal(unwrapNeutralWebDocument(htmlRoot,'vanilla-js').documentBody.tag,'body','body attributes and styles remain available to the canvas root');
const vueRoot=parseMarkupNeutral('<template><main>Vue content</main></template>',{backend:'vue'}).root;
assert.equal(unwrapNeutralWebDocument(vueRoot,'vue').children[0].tag,'main','Vue template wrapper is removed');
const astroRoot=parseMarkupNeutral('<main class="app"><h1>Astro</h1></main>',{backend:'astro'}).root;
assert.equal(unwrapNeutralPage(astroRoot).children[0].tag,'main','source Astro main retains its layout wrapper');
const entryDocs=[{filename:'apps/web/src/main.tsx',document:{root:{children:[{tag:'StrictMode',children:[{tag:'OpenHdlDesignerApp',children:[]}]}]}}},{filename:'apps/web/src/components/OpenHdlDesignerApp.tsx',document:{root:{children:[]}}}];
const entryFiles=[{filename:'apps/web/src/main.tsx',content:'import OpenHdlDesignerApp from "./components/OpenHdlDesignerApp"; createRoot(root).render(<OpenHdlDesignerApp />);'}];
assert.equal(resolveReactVisualEntry(entryDocs,entryFiles,entryDocs[0].filename),entryDocs[1],'React bootstrap selects its imported application component');
assert.equal(resolveReactVisualEntry(entryDocs,[],entryDocs[0].filename),entryDocs[0],'an unresolved wrapper is not guessed');
const componentEntry={filename:'src/App.tsx',document:{root:{children:[{tag:'OpenHdlDesignerApp',children:[]}]}}};
assert.equal(resolveReactVisualEntry([componentEntry,entryDocs[1]],[{filename:'src/App.tsx',content:'import OpenHdlDesignerApp from "./components/OpenHdlDesignerApp";'}],componentEntry.filename),componentEntry,'a real component is not treated as a bootstrap');

const localProject=createSampleProject();
const generated=generateAstroProject(localProject);
localProject.workspace.files=Object.entries(generated).map(([filename,content])=>({filename,source:content,content}));
const localApi=installRoundTripAppBridge({getProject:()=>localProject,getSelected:()=>null,markDirty(){},render(){}});
const homeSource=localProject.workspace.files.find(file=>file.filename==='src/pages/index.astro');
homeSource.source=homeSource.content=homeSource.content.replace('Build responsive Astro interfaces visually.','Updated from Code mode');
const refreshed=await localApi.refreshWorkspaceNow();
assert.equal(refreshed.mode,'local-source');
assert.ok(allNodes(localProject.pages[0].root).some(node=>node.props?.text==='Updated from Code mode'));
assert.ok(localProject.pages[0].root.children.some(node=>node.type==='header'));
assert.equal(localProject.pages[1].root.children[0].type,'section');
await localApi.dispose();
console.log('roundtrip-app-bridge local source refresh passed');

const sourceProject=createSampleProject();
sourceProject.workspace.rootPath='/tmp/source-backed-project';
sourceProject.workspace.roundTrip={conversion:{lastImport:{source:'source'}}};
const sourceApi=installRoundTripAppBridge({getProject:()=>sourceProject,getSelected:()=>null,markDirty(){},render(){}});
await assert.rejects(sourceApi.exportToWorkspace(),/reviewed node patches/);
await assert.rejects(sourceApi.setLiveLoop({enabled:true,mode:'bidirectional-auto'}),/reviewed node patches/);
await sourceApi.dispose();

if((await parserAvailability()).typescript){
  const files=[
    {filename:'src/App.tsx',content:'export default function App(){return <main><button title="Open">Open</button></main>}'},
    {filename:'src/pages/settings.tsx',content:'export default function Settings(){return <section><h1>Settings</h1></section>}'},
    {filename:'src/components/Menu.tsx',content:'export default function Menu(){return <nav><button>Close</button></nav>}'},
  ];
  let failRead=false;
  globalThis.window={setInterval,clearInterval,addEventListener(){},__ASTRO_UI_VSCODE__:{request:async(route,body)=>{
    if(route==='workspace/read'){if(failRead)throw new Error('Read failed');const file=files.find(item=>item.filename===body.relativePath);if(!file)throw new Error('Missing fixture');return {content:file.content}}
    if(route==='roundtrip/inspect'){
      const file=files.find(item=>item.filename===body.relativePath);
      if(!file)throw new Error('Missing fixture');
      return inspectSourceAst({backend:body.backend,source:file.content,relativePath:file.filename});
    }
    throw new Error(`Unexpected route ${route}`);
  }}};
  const reactProject=createSampleProject();
  const reactApi=installRoundTripAppBridge({getProject:()=>reactProject,getSelected:()=>null,markDirty(){},render(){}});
  const result=await reactApi.importFiles(files,{backend:'react',entryFile:'src/App.tsx',name:'App',rootPath:'/mock'});
  assert.equal(result.pages,2);
  assert.ok(reactProject.pages.some(page=>page.route==='/settings'));
  const button=allNodes(reactProject.pages[0].root).find(node=>node.type==='button');
  assert.equal(button.props.text,'Open');
  assert.equal(button.meta.title,'Open');
  button.props.text='Unsaved design';await assert.rejects(reactApi.refreshWorkspaceNow(),/unapplied changes/);assert.equal(button.props.text,'Unsaved design');button.props.text='Open';
  assert.match(reactProject.workspace.roundTrip.mappings.find(mapping=>mapping.nodeId===button.id).symbolPath,/^jsx@/);
  // Self-healing re-anchor: an external source edit must sync to the canvas without a manual reimport.
  const appFile=files.find(f=>f.filename==='src/App.tsx');
  const mapBefore=reactProject.workspace.roundTrip.mappings.find(mapping=>mapping.nodeId===button.id);
  const spBefore=mapBefore.symbolPath;
  appFile.content='export default function App(){return <main><div>Injected</div><button title="Open">Renamed</button></main>}';
  const healed=await reactApi.refreshWorkspaceNow();
  assert.equal(healed.ok,true);
  assert.ok(healed.updatedNodeIds.includes(button.id));
  assert.equal(allNodes(reactProject.pages[0].root).find(node=>node.id===button.id).props.text,'Renamed');
  const mapAfter=reactProject.workspace.roundTrip.mappings.find(mapping=>mapping.nodeId===button.id);
  assert.ok(mapAfter&&mapAfter.symbolPath!==spBefore,'stale JSX offset must be re-anchored');
  // Deletion: removing the element from source drops its mapping but keeps the designer node.
  appFile.content='export default function App(){return <main><div>Injected</div></main>}';
  await reactApi.refreshWorkspaceNow();
  assert.ok(!reactProject.workspace.roundTrip.mappings.some(mapping=>mapping.nodeId===button.id),'deleted element must lose its mapping');
  assert.ok(allNodes(reactProject.pages[0].root).some(node=>node.id===button.id),'designer node is preserved as an unmapped design element');
  reactProject.workspace.roundTrip.sourceDirtyFiles=['src/App.tsx'];failRead=true;const partial=await reactApi.refreshWorkspaceNow();assert.equal(partial.ok,false);assert.ok(partial.failures.some(item=>item.filename==='src/App.tsx'));assert.ok(reactProject.workspace.roundTrip.sourceDirtyFiles.includes('src/App.tsx'),'failed files remain marked dirty');failRead=false;
  reactProject.workspace.roundTrip.designDirty=true;await assert.rejects(reactApi.refreshWorkspaceNow(),/unapplied changes/);assert.equal(reactProject.workspace.roundTrip.designDirty,true,'refresh never clears unapplied design edits');
  await reactApi.dispose();
  delete globalThis.window;
}
