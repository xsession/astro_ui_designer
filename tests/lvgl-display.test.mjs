// The screen of a display (display-target.js) and the LVGL 9 code written from it (lvgl-generate.js).
import assert from 'node:assert/strict';
import { generateLvgl, hexColor } from '../standalone/js/lvgl-generate.js';
import { generateLvglFromNeutral } from '../standalone/js/roundtrip-neutral-ir.js';

const node = (type, name, style = {}, props = {}, extra = {}) => ({ type, name, style, opaque: { props }, children: [], ...extra });
const glass = node('freeform', 'screen', { width: '240px', height: '320px', backgroundColor: '#101820', color: '#ffffff', fontSize: '14px' });
glass.children = [
  node('text', 'Title', { left: '10px', top: '8px', fontSize: '20px' }, {}, { text: 'Fan × 2' }),
  node('button', 'start', { left: '20px', top: '40px', width: '200px', height: '48px', backgroundColor: '#2196f3', borderRadius: '8px' }, {}, { text: 'Start' }),
  node('lvSlider', 'speed', { left: '30px', top: '110px', width: '180px', height: '12px' }, { min: 10, max: 90, value: 40 }),
  node('lvBar', 'level', { left: '30px', top: '140px', width: '180px', height: '10px' }, { value: 60 }),
  node('lvArc', 'dial', { left: '70px', top: '170px', width: '100px', height: '100px' }, { min: 0, max: 100, value: 30 }),
  node('lvSwitch', 'power', { left: '10px', top: '280px', width: '50px', height: '26px' }, { checked: true }),
  node('lvLed', 'alarm', { left: '80px', top: '283px', width: '20px', height: '20px' }, { on: false, color: '#ff0000' }),
  node('lvRoller', 'mode', { left: '120px', top: '275px', width: '60px', height: '40px' }, { options: 'Low\nHigh', selected: 1 }),
  node('lvDropdown', 'start', { left: '185px', top: '280px', width: '50px', height: '30px' }, { options: 'A\nB' }),
  node('checkbox', 'auto', { left: '10px', top: '250px' }, { label: 'Auto', checked: true }),
];
const doc = { root: { children: [glass] }, metadata: { projectName: 'Fan panel' } };
const { 'ui.c': c, 'ui.h': h } = generateLvgl(doc, { title: 'Fan panel' });

assert.ok(c.isascii?.() ?? /^[\x00-\x7f]*$/.test(c), 'ui.c is ASCII');
assert.match(c, /^#include <lvgl\.h>/m);
assert.match(c, /lv_obj_remove_flag\(parent, LV_OBJ_FLAG_SCROLLABLE\)/, 'the glass does not scroll');
assert.match(c, /lv_obj_set_style_bg_color\(parent, lv_color_hex\(0x101820\), 0\)/, 'the glass colour is the screen colour');
assert.match(c, /lv_label_set_text\(ui_title, "Fan \\xc3\\x97"" 2"\)/, 'non-ASCII text is written as UTF-8 escapes');
assert.match(c, /lv_obj_set_style_text_font\(ui_title, &lv_font_montserrat_20, 0\)/);
assert.match(c, /ui_start = lv_button_create\(parent\);[\s\S]*lv_label_set_text\(ui_start_label, "Start"\)/);
assert.match(c, /lv_obj_set_style_radius\(ui_start, 8, 0\)/);
assert.match(c, /lv_slider_set_range\(ui_speed, 10, 90\);\s+lv_slider_set_value\(ui_speed, 40, LV_ANIM_OFF\)/);
assert.match(c, /lv_bar_set_value\(ui_level, 60, LV_ANIM_OFF\)/);
assert.match(c, /lv_arc_set_value\(ui_dial, 30\)/);
assert.match(c, /ui_power = lv_switch_create\(parent\);\s+lv_obj_add_state\(ui_power, LV_STATE_CHECKED\)/);
assert.match(c, /lv_led_set_color\(ui_alarm, lv_color_hex\(0xff0000\)\);\s+lv_led_off\(ui_alarm\)/);
assert.match(c, /lv_roller_set_options\(ui_mode, "Low\\nHigh", LV_ROLLER_MODE_NORMAL\);\s+lv_roller_set_selected\(ui_mode, 1, LV_ANIM_OFF\)/);
assert.match(c, /ui_start_2 = lv_dropdown_create\(parent\)/, 'two widgets of the same name get their own handles');
assert.match(c, /lv_checkbox_set_text\(ui_auto, "Auto"\);\s+lv_obj_add_state\(ui_auto, LV_STATE_CHECKED\)/);
assert.match(c, /lv_obj_set_pos\(ui_dial, 70, 170\);\s+lv_obj_set_size\(ui_dial, 100, 100\)/);
for (const handle of ['ui_title', 'ui_start', 'ui_start_label', 'ui_speed', 'ui_start_2', 'ui_auto']) {
  assert.match(c, new RegExp(`^lv_obj_t \\* ${handle};$`, 'm'));
  assert.match(h, new RegExp(`^extern lv_obj_t \\* ${handle};$`, 'm'));
}
assert.match(h, /void build_ui\(lv_obj_t \* parent\);/);
assert.match(h, /void ui_ready\(void\);/);

// a theme colour (var(...)) is the web look: LVGL keeps its own
assert.equal(hexColor('var(--color-primary)'), null);
assert.equal(hexColor('#abc'), 'aabbcc');
assert.equal(hexColor('rgb(1, 2, 255)'), '0102ff');
const themed = generateLvgl({ root: { children: [node('button', 'b', { border: '1px solid var(--color-primary)', backgroundColor: 'var(--color-primary)' }, {}, { text: 'x' })] } })['ui.c'];
assert.doesNotMatch(themed, /border_width|bg_color/);

// the round-trip backend writes the same
assert.equal(generateLvglFromNeutral(doc)['ui.c'], generateLvgl(doc, { title: 'Fan panel' })['ui.c']);

// the display target module itself only needs a browser for its widgets' painting; its constants are plain
const target = await import('../standalone/js/display-target.js').catch((error) => ({ error }));
if (!target.error) {
  assert.equal(target.PROFILE, 'embeddyn-display.json');
  assert.equal(target.DESIGN, 'screen.astro-ui.json');
  assert.deepEqual(Object.keys(target.LVGL_COMPONENTS).sort(), ['lvArc', 'lvBar', 'lvDropdown', 'lvLed', 'lvRoller', 'lvSlider', 'lvSpinner', 'lvSwitch']);
  for (const spec of Object.values(target.LVGL_COMPONENTS)) assert.equal(spec.category, 'LVGL');
}

// the pixel view (display-pixels.js): what a panel pixel can show, and how big it is drawn
{
  const px = await import('../standalone/js/display-pixels.js');
  const mono = px.pixelFormat({ mono: true, color: '#7fd4ff' });
  assert.deepEqual([mono.depth, mono.on], [1, [127, 212, 255]]);
  const bytes = new Uint8ClampedArray([255, 255, 255, 255, 0, 0, 0, 255, 130, 130, 130, 255, 120, 120, 120, 255]);
  assert.equal(px.quantize(bytes, mono), 2, 'the two grey pixels are counted');
  assert.deepEqual([...bytes], [127, 212, 255, 255, 6, 8, 10, 255, 127, 212, 255, 255, 6, 8, 10, 255], 'a mono panel has lit and unlit, no grey');
  const colour = px.pixelFormat({ mono: false });
  assert.deepEqual(colour.bits, [5, 6, 5], 'a colour panel is RGB565 unless the profile says otherwise');
  const rgb = new Uint8ClampedArray([255, 255, 255, 255, 3, 3, 3, 255, 100, 100, 100, 255]);
  px.quantize(rgb, colour);
  assert.deepEqual([...rgb], [255, 255, 255, 255, 0, 0, 0, 255, 99, 101, 99, 255]);
  assert.deepEqual(px.channelBits(18), [6, 6, 6]);
  assert.equal(px.pixelFormat({ pixelGap: 0 }).gap, 0);
  assert.equal(px.pixelFormat({ pixelGap: 2 }).gap, 0.5);
  assert.deepEqual(px.cellGeometry(8, 1, 0.15), { cell: 8, gapPx: 1 });
  assert.deepEqual(px.cellGeometry(16, 2, 0.15), { cell: 32, gapPx: 5 });
  assert.deepEqual(px.cellGeometry(2, 1, 0.15), { cell: 2, gapPx: 0 }, 'no gap when a pixel is too small to lose a column');
  assert.equal(px.displayFitZoom(128, 64, 1000, 700), 7, 'a small glass is magnified by a whole number');
  assert.equal(px.displayFitZoom(800, 480, 600, 700), 0.75);
  assert.equal(px.displayFitZoom(8, 8, 4000, 4000), px.MAX_DISPLAY_ZOOM);
  assert.deepEqual([px.displayZoomStep(1, 1), px.displayZoomStep(7.5, 1), px.displayZoomStep(32, 1), px.displayZoomStep(8, -1), px.displayZoomStep(1, -1), px.displayZoomStep(0.5, 1)], [2, 8, 32, 7, 0.75, 0.75]);
  assert.deepEqual(px.parseColor('rgb(1, 2, 3)'), [1, 2, 3]);
}
console.log('lvgl-display.test.mjs passed');
