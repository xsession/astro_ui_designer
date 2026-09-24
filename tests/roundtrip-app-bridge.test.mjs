import assert from 'node:assert/strict';
import { installRoundTripAppBridge } from '../standalone/js/roundtrip-app-bridge.js';
import { createSampleProject, allNodes } from '../standalone/js/model.js';
import { generateAstroProject } from '../standalone/js/astro-exporter.js';
const project={pages:[],components:[],workspace:{rootPath:'',files:[],sourceMappings:[]}};const api=installRoundTripAppBridge({getProject:()=>project,getSelected:()=>null});assert.equal(typeof api.summary,'function');const summary=await api.summary();assert.equal(summary.dirtyState,'clean');assert.ok((await api.adapters()).some(x=>x.id==='astro'));assert.ok((await api.adapters()).some(x=>x.id==='qml'));const analysis=await api.analyzeFiles([{filename:'Main.qml',content:'import QtQuick\nItem { id: root; width: 100; height: 80 }'}]);assert.equal(analysis.backend,'qml');const imported=await api.importFiles([{filename:'Main.qml',content:'import QtQuick\nItem {\n  id: root\n  width: 100\n  height: 80\n}'}],{backend:'qml',name:'QML Test'});assert.equal(imported.backend,'qml');assert.equal(project.workspace.roundTrip.backend,'qml');assert.equal(project.pages.length,1);const verified=await api.verifyExport('tkinter');assert.equal(verified.ok,true);assert.equal(verified.import.ok,true);assert.ok(Number.isInteger(verified.import.nodes));await api.dispose();console.log('roundtrip-app-bridge.test.mjs passed');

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
