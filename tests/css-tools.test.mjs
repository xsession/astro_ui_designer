import assert from 'node:assert/strict';
import fs from 'node:fs';
import { applyCssPreset, cssPresetDeclarations, CSS_QUICK_PRESETS, filterCss, transformCss } from '../standalone/js/css-tools.js';

assert.equal(filterCss({brightness:102,contrast:104,saturate:110}), 'brightness(102%) contrast(104%) saturate(110%)');
assert.equal(transformCss({y:-2,scaleX:1.01,scaleY:1.01}), 'translate(0px, -2px) scale(1.01, 1.01)');
assert.ok(CSS_QUICK_PRESETS.flexRow && CSS_QUICK_PRESETS.gridCards && CSS_QUICK_PRESETS.surface && CSS_QUICK_PRESETS.lift && CSS_QUICK_PRESETS.softFilter);
const style={color:'#111'};
assert.deepEqual(cssPresetDeclarations('gridCards'), {display:'grid',gridTemplateColumns:'repeat(3, minmax(0, 1fr))',gap:'16px'});
assert.equal(applyCssPreset(style,'flexRow'),style);
assert.equal(style.display,'flex');
assert.equal(style.flexDirection,'row');
assert.equal(style.gap,'12px');
assert.equal(style.color,'#111');
const workbenches=fs.readFileSync('standalone/js/functional-workbenches.js','utf8');
for(const control of ['data-css-flex','data-css-grid','data-css-surface','data-css-lift','data-css-filter'])assert.match(workbenches,new RegExp(control));
console.log('css-tools.test.mjs passed');
