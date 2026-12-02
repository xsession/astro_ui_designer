import assert from 'node:assert/strict';
import {previewBridge} from '../vscode-extension/lib/preview-proxy.mjs';
const handlers={},messages=[];let observer;
globalThis.addEventListener=(name,fn)=>{(handlers[name]??=[]).push(fn)};
globalThis.parent={postMessage:msg=>messages.push(msg)};
globalThis.Node={TEXT_NODE:3};
globalThis.document={documentElement:{lang:'en'}};
globalThis.MutationObserver=class{constructor(fn){this.fn=fn;observer=this}observe(){} trigger(){this.fn()}};
globalThis.Element=class{
  constructor(text,title=''){this.childNodes=[{nodeType:3,nodeValue:text}];this.firstChild=this.childNodes[0];this.isConnected=true;this.title=title}
  get textContent(){return this.firstChild.nodeValue}
  closest(selector){return selector==='[data-aud-source]'?this:selector==='[title]'&&this.title!==null?this:null}
  getAttribute(name){return name==='title'?this.title:'["src/App.tsx",1,1]'}
  setAttribute(name,value){if(name==='title')this.title=value}
  removeAttribute(name){if(name==='title')this.title=null}
};
const send=data=>handlers.message.forEach(fn=>fn({source:parent,data:{token:'secret',...data}}));
previewBridge('secret');
const element=new Element('runtime','original tooltip');
element.style={getPropertyValue:key=>key==='grid-template-columns'?'1fr 320px':''};element.disabled=true;element.getClientRects=()=>[{}];
document.querySelectorAll=()=>[element];
send({type:'aud-preview-capture',requestId:'capture',file:'src/App.tsx'});
const captured=messages.findLast(m=>m.type==='aud-preview-capture-result');assert.equal(captured.ok,true);assert.equal(captured.records[0].text,'runtime');assert.equal(captured.records[0].disabled,true);assert.equal(captured.records[0].style['grid-template-columns'],'1fr 320px');
const control=new Element('');control.tagName='TEXTAREA';control.value='Draft message';control.getClientRects=()=>[{}];
const password=new Element('');password.tagName='INPUT';password.type='password';password.value='secret';password.getClientRects=()=>[{}];
document.querySelectorAll=()=>[control,password];send({type:'aud-preview-capture',requestId:'controls',file:'src/App.tsx'});
const controls=messages.findLast(m=>m.type==='aud-preview-capture-result');assert.equal(controls.records[0].value,'Draft message');assert.equal(controls.records[1].value,null,'password values are excluded from captures');
send({type:'aud-select-mode',active:true});
let prevented=0,stopped=0;
for(const kind of ['pointerdown','mousedown'])handlers[kind][0]({preventDefault(){prevented++},stopImmediatePropagation(){stopped++}});
assert.equal(prevented,2,'selection gestures do not dismiss menus before click');assert.equal(stopped,2);
handlers.click[0]({target:element,preventDefault(){},stopImmediatePropagation(){}});
const selected=messages.findLast(m=>m.type==='aud-preview-select');assert.equal(selected.text,'runtime');assert.equal(selected.textOnly,true);
send({type:'aud-preview-override',selectionId:selected.selectionId,kind:'text',value:'temporary'});
assert.equal(element.textContent,'temporary');
element.firstChild.nodeValue='new runtime value';observer.trigger();assert.equal(element.textContent,'temporary');
send({type:'aud-preview-get-override',selectionId:selected.selectionId,kind:'text',requestId:'save'});const snapshot=messages.findLast(m=>m.type==='aud-preview-override-snapshot');assert.equal(snapshot.original,'new runtime value');assert.equal(snapshot.value,'temporary');
send({type:'aud-preview-override',selectionId:selected.selectionId,kind:'tooltip',value:'temporary tooltip'});assert.equal(element.title,'temporary tooltip');
send({type:'aud-preview-reset',selectionId:selected.selectionId});assert.equal(element.textContent,'new runtime value');assert.equal(element.title,'original tooltip');
send({type:'aud-preview-override',selectionId:selected.selectionId+1,kind:'text',value:'wrong'});assert.equal(element.textContent,'new runtime value');
send({type:'aud-preview-override',selectionId:selected.selectionId,kind:'text',value:'temporary'});element.isConnected=false;observer.trigger();assert.ok(messages.some(m=>m.type==='aud-preview-override-lost'));
const leaf=new Element('generated','tip');
const originalGet=leaf.getAttribute.bind(leaf);
leaf.getAttribute=name=>name==='data-aud-source'?'':originalGet(name);
const ancestor=new Element('ancestor');
leaf.closest=selector=>selector==='[data-aud-source]'?ancestor:selector==='[title]'?leaf:null;
handlers.click[0]({target:leaf,preventDefault(){},stopImmediatePropagation(){}});
const generated=messages.findLast(m=>m.type==='aud-preview-select');assert.equal(generated.text,'generated');assert.equal(generated.source,'','an unmapped leaf must not inherit its ancestor source');
send({type:'aud-preview-override',selectionId:generated.selectionId,kind:'text',value:'generated edit'});assert.equal(leaf.textContent,'generated edit');assert.equal(ancestor.textContent,'ancestor');
send({type:'aud-select-mode',active:false});handlers.mousedown[0]({preventDefault(){throw Error('normal interaction must remain enabled')},stopImmediatePropagation(){throw Error('normal interaction must remain enabled')}});
console.log('Preview override tests passed');
