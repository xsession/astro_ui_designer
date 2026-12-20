import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import {
  createNeutralDocument, createNeutralNode, generateNeutralBackend, importFilesToNeutral,
} from '../standalone/js/roundtrip-neutral-ir.js';
import { EXPORT_BACKENDS, validateGeneratedOutput } from '../standalone/js/roundtrip-runnability.js';

const fixture=createNeutralDocument({backend:'pwtk',filename:'fixture',root:createNeutralNode({type:'root',tag:'root',name:'Fixture',children:[
  createNeutralNode({type:'text',tag:'h1',name:'Duplicate title',text:'Run me',style:{left:'12px',top:'10px',width:'180px',height:'36px'}}),
  createNeutralNode({type:'button',tag:'button',name:'Duplicate title',text:'Continue',style:{left:'12px',top:'56px',width:'120px',height:'34px'}}),
  createNeutralNode({type:'input',tag:'input',name:'User name',style:{left:'12px',top:'98px',width:'190px',height:'32px'}}),
  createNeutralNode({type:'container',tag:'section',name:'Panel',children:[createNeutralNode({type:'text',tag:'p',name:'Nested text',text:'Nested content'})]}),
]})});

const filesAsRows=files=>Object.entries(files).map(([filename,content])=>({filename,content}));
const temp=fs.mkdtempSync(path.join(os.tmpdir(),'astro-ui-export-'));
const run=(cmd,args,cwd,extra={})=>spawnSync(cmd,args,{cwd,encoding:'utf8',timeout:5000,...extra});
const writeFiles=(dir,files)=>{for(const [filename,content] of Object.entries(files)){const target=path.join(dir,filename);fs.mkdirSync(path.dirname(target),{recursive:true});fs.writeFileSync(target,content);}};

function pythonSyntax(files,backend){const dir=path.join(temp,backend,'syntax');fs.mkdirSync(dir,{recursive:true});writeFiles(dir,files);for(const filename of Object.keys(files).filter(x=>/\.py$/i.test(x))){const result=run('python3',['-m','py_compile',filename],dir);assert.equal(result.status,0,`${backend} ${filename} failed py_compile:\n${result.stderr}`);}}
function runTkinter(files){const dir=path.join(temp,'tkinter','launch');fs.mkdirSync(dir,{recursive:true});writeFiles(dir,files);fs.writeFileSync(path.join(dir,'tkinter.py'),`class _Widget:\n    def __init__(self, master=None, **kwargs): self.master=master; self.kwargs=kwargs\n    def pack(self, **kwargs): return self\n    def place(self, **kwargs): return self\n    def grid(self, **kwargs): return self\n    def config(self, **kwargs): self.kwargs.update(kwargs)\n    configure=config\nclass Tk(_Widget):\n    def title(self, value): self.window_title=value\n    def mainloop(self): return None\nclass Toplevel(Tk): pass\nclass Frame(_Widget): pass\nclass Label(_Widget): pass\nclass Button(_Widget): pass\nclass Entry(_Widget): pass\n`);const result=run('python3',['main.py'],dir,{env:{...process.env,PYTHONPATH:dir}});assert.equal(result.status,0,`Tkinter launch failed:\n${result.stderr}`);}
function runNiceGui(files){const dir=path.join(temp,'nicegui','launch');fs.mkdirSync(path.join(dir,'nicegui'),{recursive:true});writeFiles(dir,files);fs.writeFileSync(path.join(dir,'nicegui','__init__.py'),`class _Context:\n    def __enter__(self): return self\n    def __exit__(self, *args): return False\nclass _UI:\n    def __getattr__(self, name):\n        if name in {'column','row','card','grid','tabs','tab_panels'}: return lambda *args, **kwargs: _Context()\n        if name == 'run': return lambda *args, **kwargs: None\n        return lambda *args, **kwargs: _Context()\nui = _UI()\n`);const result=run('python3',['main.py'],dir,{env:{...process.env,PYTHONPATH:dir}});assert.equal(result.status,0,`NiceGUI launch failed:\n${result.stderr}`);}
function runPwtk(files){const dir=path.join(temp,'pwtk','launch');fs.mkdirSync(path.join(dir,'pwtk'),{recursive:true});writeFiles(dir,files);fs.writeFileSync(path.join(dir,'pwtk','__init__.py'),`def on(*args, **kwargs):\n    return lambda fn: fn\nclass App:\n    def __init__(self): pass\n    def set_block_container(self, value): self.block_container=value\n    def run(self): return None\n`);const result=run('python3',['main.py'],dir,{env:{...process.env,PYTHONPATH:dir}});assert.equal(result.status,0,`pwtk launch failed:\n${result.stderr}`);}

for(const backend of EXPORT_BACKENDS){
  const files=generateNeutralBackend(fixture,backend,{componentName:'RunFixture'});
  const validation=validateGeneratedOutput(backend,files);
  assert.equal(validation.ok,true,`${backend} generated output rejected: ${validation.diagnostics.join('; ')}`);
  assert.ok(Object.keys(files).length>0,`${backend} generated no files`);
  const imported=importFilesToNeutral(filesAsRows(files),{backend,entryFile:validation.entryFile});
  assert.equal(imported.version,2,`${backend} import did not return neutral IR v2`);
  assert.ok(Array.isArray(imported.root?.children),`${backend} import has no neutral root`);
  assert.deepEqual(imported.diagnostics||[],[],`${backend} import diagnostics: ${(imported.diagnostics||[]).join('; ')}`);
  if(['astro','react','vue','svelte','vanilla-js','vanilla-ts'].includes(backend)){
    assert.ok(imported.root.children.length>0,`${backend} import lost all markup nodes`);
    assert.match(Object.values(files).join('\n'),/[<>{}]/,`${backend} output is unexpectedly empty`);
  }
  if(['tkinter','nicegui','pwtk'].includes(backend))pythonSyntax(files,backend);
  if(backend==='tkinter')runTkinter(files);
  if(backend==='nicegui')runNiceGui(files);
  if(backend==='pwtk')runPwtk(files);
  if(backend==='lvgl'){
    const c=files['ui.c'];assert.match(c,/^#include\s+<lvgl\.h>/m);assert.match(c,/void\s+build_ui\s*\(/);assert.match(c,/lv_button_create|lv_label_create/);
    const include=path.join(temp,'lvgl','include');fs.mkdirSync(include,{recursive:true});fs.writeFileSync(path.join(include,'lvgl.h'),`#pragma once\ntypedef struct lv_obj_t lv_obj_t;\nstruct lv_obj_t { int unused; };\nlv_obj_t * lv_label_create(lv_obj_t *);\nlv_obj_t * lv_button_create(lv_obj_t *);\nlv_obj_t * lv_obj_create(lv_obj_t *);\nvoid lv_label_set_text(lv_obj_t *, const char *);\nvoid lv_obj_set_pos(lv_obj_t *, int, int);\nvoid lv_obj_set_size(lv_obj_t *, int, int);\nvoid lv_obj_center(lv_obj_t *);\nlv_obj_t * lv_textarea_create(lv_obj_t *);\nvoid lv_textarea_set_one_line(lv_obj_t *, int);\nvoid lv_obj_set_style_pad_all(lv_obj_t *, int, int);\n#define true 1\n`);const dir=path.join(temp,'lvgl','compile');fs.mkdirSync(dir,{recursive:true});writeFiles(dir,files);const result=run('cc',['-std=c11','-Wall','-Werror','-fsyntax-only','-I',include,'ui.c'],dir);assert.equal(result.status,0,`LVGL C syntax failed:\n${result.stderr}`);
  }
  if(backend==='qml'){assert.match(files['Main.qml'],/^import QtQuick/m);assert.match(files['main.cpp'],/QQmlApplicationEngine/);assert.match(files['CMakeLists.txt'],/find_package\(Qt6/);}
}

// A deliberately malformed export must be rejected before download.
assert.equal(validateGeneratedOutput('tkinter',{'main.py':'print(1)'}).ok,false);
assert.ok(validateGeneratedOutput('tkinter',{'main.py':'print(1)'}).diagnostics.length>=2);
fs.rmSync(temp,{recursive:true,force:true});
console.log(`export-import-runnability.test.mjs passed (${EXPORT_BACKENDS.length} backends, launch + import checks)`);
