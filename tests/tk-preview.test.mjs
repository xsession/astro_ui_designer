import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {startTkPreview} from '../vscode-extension/lib/tk-preview.mjs';

if(process.platform!=='win32'&&process.platform!=='darwin'&&!process.env.DISPLAY){console.log('Tk preview tests skipped: no graphical display');process.exit(0)}
const root=fs.mkdtempSync(path.join(os.tmpdir(),'aud-tk-preview-'));
const source=`import tkinter as tk\nfrom tkinter import messagebox, filedialog, simpledialog\n_original_toplevel=tk.Toplevel.__init__\ndef _quiet_toplevel(self,*args,**kwargs):\n    _original_toplevel(self,*args,**kwargs)\n    try: self.attributes('-alpha',0.0)\n    except tk.TclError: pass\ntk.Toplevel.__init__=_quiet_toplevel\nroot=tk.Tk()\nroot.withdraw()\nlabel=tk.Label(root,text='Ready')\nlabel.pack()\ncount=tk.IntVar(value=0)\nbutton=tk.Button(root,text='Increment',command=lambda:count.set(count.get()+1))\nbutton.pack()\nstatus=tk.Label(root,textvariable=count)\nstatus.pack()\nname=tk.StringVar(value='Before')\nentry=tk.Entry(root,textvariable=name)\nentry.pack()\nmirror=tk.Label(root,textvariable=name)\nmirror.pack()\nchosen=tk.StringVar(value='')\npath_label=tk.Label(root,textvariable=chosen)\npath_label.pack()\nframe=tk.Frame(root)\nframe.pack()\ngrid_label=tk.Label(frame,text='Grid')\ngrid_label.grid(row=2,column=3,columnspan=2)\nmenu=tk.Menu(root)\nfile_menu=tk.Menu(menu,tearoff=False)\nfile_menu.add_command(label='Increment',command=lambda:count.set(count.get()+1))\nfile_menu.add_command(label='Notice',command=lambda:messagebox.showinfo('Notice','Message body'))\nfile_menu.add_command(label='Choose',command=lambda:chosen.set(filedialog.askopenfilename(title='Choose file')))\nmenu_flag=tk.BooleanVar(value=False)\nfile_menu.add_checkbutton(label='Enabled',variable=menu_flag)\nclosed=tk.IntVar(value=0)\nclosed_label=tk.Label(root,textvariable=closed)\nclosed_label.pack()\ndef show_about():\n    dialog=tk.Toplevel(root)\n    dialog.title('Custom dialog')\n    dialog.protocol('WM_DELETE_WINDOW',lambda:(closed.set(closed.get()+1),dialog.destroy()))\nfile_menu.add_command(label='About',command=show_about)\nfile_menu.add_command(label='Question',command=lambda:chosen.set(simpledialog.askstring('Question','Enter a value',parent=root)))\nmenu.add_cascade(label='File',menu=file_menu)\nroot.config(menu=menu)\nroot.mainloop()\n`;
fs.writeFileSync(path.join(root,'main.py'),source);
let preview;
try{
  await assert.rejects(()=>startTkPreview({root,entry:'../outside.py'}));
  try{preview=await startTkPreview({root,entry:'main.py'})}catch(error){if(/no display name|couldn't connect to display/i.test(error.message)){console.log('Tk preview tests skipped: display is unavailable');process.exitCode=0}else throw error}
  if(preview){
    const request=(data,token=preview.token,extra={})=>fetch(preview.url,{method:'POST',headers:{'Content-Type':'application/json','X-AUD-TK-Token':token,...extra},body:JSON.stringify(data)});
    assert.equal((await request({action:'snapshot'},'wrong')).status,403);
    assert.equal((await request({action:'snapshot'},preview.token,{origin:'https://example.test'})).status,403);
    let state=await(await request({action:'snapshot'})).json();const bySymbol=name=>state.root.children.find(x=>x.symbol===name);
    assert.equal(bySymbol('label').text,'Ready');assert.equal(state.menus[0].label,'File');
    assert.equal((await request({action:'set-text',id:bySymbol('label').id,symbol:'wrong',value:'No'})).status,400);
    assert.equal((await request({action:'set-text',id:bySymbol('label').id,symbol:'label',value:'Live'})).status,200);
    assert.equal((await request({action:'invoke',id:bySymbol('button').id})).status,200);
    assert.equal((await request({action:'input',id:bySymbol('entry').id,value:'After'})).status,200);
    state=await(await request({action:'snapshot'})).json();assert.equal(bySymbol('label').text,'Live');assert.equal(bySymbol('status').text,'1');assert.equal(bySymbol('mirror').text,'After');
    const command=state.menus[0].children[0];assert.equal((await request({action:'menu',id:command.menu,index:command.index})).status,200);
    state=await(await request({action:'snapshot'})).json();assert.equal(bySymbol('status').text,'2');
    const toggle=state.menus[0].children[3];assert.equal(toggle.checked,false);assert.equal((await request({action:'menu',id:toggle.menu,index:toggle.index})).status,200);state=await(await request({action:'snapshot'})).json();assert.equal(state.menus[0].children[3].checked,true);
    const grid=bySymbol('frame').children.find(x=>x.symbol==='grid_label');assert.equal(grid.row,2);assert.equal(grid.column,3);assert.equal(grid.columnspan,2);
    async function waitDialog(title){for(let i=0;i<80;i++){const snapshot=await(await request({action:'snapshot'})).json();const dialog=snapshot.dialogs.find(x=>x.title===title);if(dialog)return dialog;await new Promise(r=>setTimeout(r,50))}throw Error(`Dialog ${title} did not open`)}
    function flatten(node){return [node,...(node.children||[]).flatMap(flatten)]}
    let pending=request({action:'menu',id:state.menus[0].children[1].menu,index:state.menus[0].children[1].index});
    let dialog=await waitDialog('Notice');let ok=flatten(dialog).find(x=>x.kind==='Button'&&x.text==='Ok');assert.ok(ok);assert.equal((await request({action:'invoke',id:ok.id})).status,200);assert.equal((await pending).status,200);
    pending=request({action:'menu',id:state.menus[0].children[2].menu,index:state.menus[0].children[2].index});
    dialog=await waitDialog('Choose file');const field=flatten(dialog).find(x=>x.kind==='Entry'),open=flatten(dialog).find(x=>x.kind==='Button'&&x.text==='Open');assert.ok(field&&open);
    assert.equal((await request({action:'input',id:field.id,value:path.join(root,'main.py')})).status,200);assert.equal((await request({action:'invoke',id:open.id})).status,200);assert.equal((await pending).status,200);
    state=await(await request({action:'snapshot'})).json();assert.equal(bySymbol('path_label').text,path.join(root,'main.py'));
    const about=state.menus[0].children.find(x=>x.label==='About');assert.equal((await request({action:'menu',id:about.menu,index:about.index})).status,200);dialog=await waitDialog('Custom dialog');
    assert.equal((await request({action:'close',id:dialog.id})).status,200);state=await(await request({action:'snapshot'})).json();assert.equal(bySymbol('closed_label').text,'1');
    const question=state.menus[0].children.find(x=>x.label==='Question');pending=request({action:'menu',id:question.menu,index:question.index});dialog=await waitDialog('Question');
    const questionEntry=flatten(dialog).find(x=>x.kind==='Entry'),questionOk=flatten(dialog).find(x=>x.kind==='Button'&&x.text==='OK');assert.ok(questionEntry&&questionOk);
    assert.equal((await request({action:'input',id:questionEntry.id,value:'Answer'})).status,200);assert.equal((await request({action:'invoke',id:questionOk.id})).status,200);assert.equal((await pending).status,200);
    state=await(await request({action:'snapshot'})).json();assert.equal(bySymbol('path_label').text,'Answer');assert.equal(fs.readFileSync(path.join(root,'main.py'),'utf8'),source);
    console.log('Tk preview tests passed');
  }
}finally{
  if(preview){preview.stop();let stopped=false;for(let i=0;i<30;i++){try{await fetch(preview.url,{signal:AbortSignal.timeout(200)})}catch{stopped=true;break}await new Promise(r=>setTimeout(r,50))}assert.ok(stopped,'stopping the preview terminates its server')}
  fs.rmSync(root,{recursive:true,force:true});
}
