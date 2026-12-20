import assert from 'node:assert/strict';
import {importFilesToNeutral,parseLvglNeutral,generateLvglFromNeutral} from '../standalone/js/roundtrip-neutral-ir.js';
import {patchLvglLiterals} from '../standalone/js/lvgl-patch.mjs';
import {reviewRoundTripPatch} from '../standalone/js/roundtrip-engine.js';
const source=`// lv_obj_t * ignored = lv_label_create(NULL);
lv_obj_t * screen = lv_obj_create(NULL);
lv_obj_set_size(screen, 480, 272);
lv_obj_set_style_bg_color(screen, lv_color_hex(0x0F172A), LV_PART_MAIN);
lv_obj_t * button = lv_button_create(screen);
lv_obj_set_pos(button, 20, 30);
lv_obj_set_size(button, 120, 48);
lv_obj_t * label = lv_label_create(button);
lv_label_set_text(label, "Start");
lv_obj_t * sw = lv_switch_create(screen);
lv_obj_set_x(sw, 160); lv_obj_set_y(sw, 30);
lv_obj_add_state(sw, LV_STATE_CHECKED);`;
const doc=parseLvglNeutral(source,{filename:'src/ui.c'}),screen=doc.root.children[0],button=screen.children[0],label=button.children[0];
assert.equal(doc.root.children.length,1);assert.equal(screen.style.backgroundColor,'#0f172a');assert.equal(screen.style.position,'relative');assert.equal(button.type,'button');assert.equal(label.text,'Start');assert.equal(screen.children[1].attrs.checked,true);assert.equal(screen.children[1].style.left,'160px');
const multi=importFilesToNeutral([{filename:'main.c',content:'int main(void) { return 0; }'},{filename:'src/ui.c',content:source},{filename:'src/other.c',content:'lv_obj_t * other = lv_label_create(NULL); lv_label_set_text(other, "Other");'}],{backend:'lvgl',entryFile:'main.c'});
assert.equal(multi.root.children.length,2);assert.equal(multi.root.children[1].source.filename,'src/other.c');
let result=patchLvglLiterals(source,'button',[{domain:'style',property:'left',value:'7px'}]);assert.equal(result.ok,true);assert.match(result.source,/lv_obj_set_pos\(button, 7, 30\)/);
result=patchLvglLiterals(source,'button',[{domain:'style',property:'height',value:'0px'}]);assert.equal(result.ok,true);assert.match(result.source,/lv_obj_set_size\(button, 120, 0\)/);
result=patchLvglLiterals(source,'label',[{domain:'text',property:'text',value:'Go'}]);assert.equal(result.ok,true);assert.match(result.source,/lv_label_set_text\(label, "Go"\)/);
assert.equal(patchLvglLiterals(source+'\nlv_obj_set_pos(button, 5, 6);','button',[{domain:'style',property:'left',value:1}]).ok,false,'multiple setters are ambiguous');
assert.equal(patchLvglLiterals(source,'button',[{domain:'style',property:'left',value:'2'},{domain:'style',property:'color',value:'red'}]).ok,false,'do not silently apply only part of an edit');
const generated=generateLvglFromNeutral({root:{children:[{type:'button',name:'action',text:'Press',children:[]}]}})['ui.c'];assert.match(generated,/ui_action_label = lv_label_create\(ui_action\)/);assert.match(generated,/lv_label_set_text\(ui_action_label, "Press"\)/);assert.doesNotMatch(generated,/lv_label_set_text\(ui_action, /);assert.match(generateLvglFromNeutral({root:{children:[{type:'button',name:'action',text:'Press',children:[]}]}})['ui.h'],/extern lv_obj_t \* ui_action;/);
// When the optional native parser is installed, both hosts must validate and
// produce the same reviewed patch (including tree-sitter's hasError getter).
for(const modulePath of ['../roundtrip-node.mjs','../vscode-extension/lib/roundtrip-node.mjs']){
  const host=await import(modulePath),health=await host.parserAvailability();
  if(health['tree-sitter']&&health['tree-sitter-c']){
    const inspected=await host.inspectSourceAst({backend:'lvgl',source,relativePath:'src/ui.c'});assert.equal(inspected.astValidated,true,`${modulePath}: ${(inspected.diagnostics||[]).join('; ')}`);
    const planned=await host.buildSyntaxPatchPlan({backend:'lvgl',source,relativePath:'src/ui.c',sourceIdentity:{symbolPath:'label',nodePath:'visual-node-1'},changes:[{domain:'text',property:'text',value:'Launch'}]});assert.equal(planned.ok,true);assert.match(planned.plan.nextSource,/lv_label_set_text\(label, "Launch"\)/);assert.equal(reviewRoundTripPatch(planned.plan).status,'safe');
  }
}
console.log('lvgl-import.test.mjs passed');
