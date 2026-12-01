import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {startTkPreview} from '../vscode-extension/lib/tk-preview.mjs';
if(process.platform!=='win32'&&process.platform!=='darwin'&&!process.env.DISPLAY){console.log('Tk canvas preview test skipped: no graphical display');process.exit(0)}
const root=fs.mkdtempSync(path.join(os.tmpdir(),'aud-tk-canvas-'));
const source="import tkinter as tk\nroot=tk.Tk()\nroot.title('Canvas and native controls')\ncanvas=tk.Canvas(root,width=420,height=180,bg='white')\ncanvas.pack()\ncanvas.create_rectangle(20,20,180,110,fill='#3874b9',outline='#17365e',width=3)\ncanvas.create_oval(230,20,360,120,fill='#f4bc4c',outline='#a76419')\ncaption=canvas.create_text(210,150,text='Click to update the drawing',fill='#24364a')\ndef clicked(event):\n    canvas.itemconfigure(caption,text='Canvas callback fired')\ncanvas.bind('<Button-1>',clicked)\nscale=tk.Scale(root,from_=0,to=100,orient='horizontal',label='Level')\nscale.pack()\nitems=tk.Listbox(root,height=3)\nfor v in ['Motor','Sensor','Controller']: items.insert('end',v)\nitems.pack()\nstatus=tk.Label(root,text='Select a component')\nstatus.pack()\nitems.bind('<<ListboxSelect>>',lambda e: status.configure(text=items.get(items.curselection()[0])))\nroot.mainloop()\n";
fs.writeFileSync(path.join(root,'main.py'),source);
let p;
try{p=await startTkPreview({root,entry:'main.py'})}catch(error){fs.rmSync(root,{recursive:true,force:true});if(/no display name|couldn't connect to display/i.test(error.message)){console.log('Tk canvas preview test skipped: display is unavailable');process.exit(0)}throw error}
const req=async data=>{const r=await fetch(p.url,{method:'POST',headers:{'Content-Type':'application/json','X-AUD-TK-Token':p.token},body:JSON.stringify(data)});const o=await r.json();if(!r.ok)throw Error(JSON.stringify(o));return o};
try {
 let s=await req({action:'snapshot'});const find=n=>s.root.children.find(x=>x.symbol===n);assert.equal(find('canvas').drawing.length,3);assert.equal(find('items').options[1],'Sensor');
 await req({action:'canvas-click',id:find('canvas').id,x:60,y:50});await req({action:'scale',id:find('scale').id,value:73});await req({action:'list-select',id:find('items').id,index:1});s=await req({action:'snapshot'});assert.equal(find('canvas').drawing[2].text,'Canvas callback fired');assert.equal(Number(find('scale').value),73);assert.equal(find('status').text,'Sensor');
 await req({action:'canvas-item',id:find('canvas').id,symbol:'canvas',item:find('canvas').drawing[2].id,option:'text',value:'Edited live on the canvas'});s=await req({action:'snapshot'});assert.equal(find('canvas').drawing[2].text,'Edited live on the canvas');
 console.log('PASS: canvas snapshot, canvas callback and runtime item edit, scale and listbox callback');
} finally {p.stop();fs.rmSync(root,{recursive:true,force:true})}
