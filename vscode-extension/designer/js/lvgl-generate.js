// LVGL 9 C from a neutral UI document: ui.c (build_ui) and ui.h, for the screen of a display.
//
// Each node becomes an lv_*_create call on its parent with a global handle `ui_<name>` (declared in ui.h, so the
// firmware's own code can attach events and change values); absolute geometry becomes lv_obj_set_pos/size, the
// common styles (background, text colour, radius, border, font size, padding, opacity) become local style setters.
// A page whose only child is a sized freeform layer (the glass of a display) puts that layer's children on the
// screen itself and gives the screen its background.

// every handle is ui_<name>: no name can meet a C keyword

function ident(name, used) {
  let base = String(name || 'obj').normalize('NFKD').replace(/[^A-Za-z0-9]+/g, '_').replace(/^_+|_+$/g, '').toLowerCase() || 'obj';
  if (/^\d/.test(base)) base = `n_${base}`;
  let sym = `ui_${base}`, k = 2;
  while (used.has(sym)) sym = `ui_${base}_${k++}`;
  used.add(sym);
  return sym;
}

const cString = (s) => JSON.stringify(String(s ?? '')).replace(/[\u0080-￿]/g, (c) => {
  const bytes = new TextEncoder().encode(c);
  return [...bytes].map((b) => `\\x${b.toString(16).padStart(2, '0')}`).join('') + '""';
});

function px(value) {
  const m = /^\s*(-?\d+(?:\.\d+)?)\s*px\s*$/i.exec(String(value ?? '')) || /^\s*(-?\d+)\s*$/.exec(String(value ?? ''));
  return m ? Math.round(Number(m[1])) : null;
}
function percent(value) {
  const m = /^\s*(\d+(?:\.\d+)?)\s*%\s*$/.exec(String(value ?? ''));
  return m ? Math.round(Number(m[1])) : null;
}
function size(value) {
  const p = px(value);
  if (p !== null) return String(p);
  const q = percent(value);
  return q !== null ? `lv_pct(${q})` : null;
}

const NAMED = { black: '000000', white: 'ffffff', red: 'ff0000', green: '008000', blue: '0000ff', gray: '808080', grey: '808080',
  yellow: 'ffff00', orange: 'ffa500', transparent: null };
export function hexColor(value) {
  const text = String(value ?? '').trim().toLowerCase();
  if (!text || text.startsWith('var(') || text.includes('gradient')) return null;
  if (text in NAMED) return NAMED[text];
  let m = /^#([0-9a-f]{3})$/.exec(text);
  if (m) return m[1].split('').map((c) => c + c).join('');
  m = /^#([0-9a-f]{6})(?:[0-9a-f]{2})?$/.exec(text);
  if (m) return m[1];
  m = /^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/.exec(text);
  if (m) return [m[1], m[2], m[3]].map((n) => Math.min(255, Number(n)).toString(16).padStart(2, '0')).join('');
  return null;
}

function font(value) {
  const p = px(value);
  if (p === null) return null;
  const n = Math.max(8, Math.min(48, Math.round(p / 2) * 2));
  return `&lv_font_montserrat_${n}`;
}

// which LVGL widget a node becomes
const KIND = {
  heading: 'label', text: 'label', label: 'label', badge: 'label', icon: 'label',
  button: 'button', link: 'button',
  checkbox: 'checkbox', radio: 'checkbox',
  input: 'textarea', textarea: 'textarea',
  select: 'dropdown',
  lvSlider: 'slider', lvBar: 'bar', lvArc: 'arc', lvSwitch: 'switch', lvSpinner: 'spinner', lvLed: 'led',
  lvRoller: 'roller', lvDropdown: 'dropdown',
};

function options(text) {
  const lines = String(text ?? '').split('\n').map((line) => line.split('|')[0].trim()).filter(Boolean);
  return lines.join('\n');
}

export function generateLvgl(doc, { title = '' } = {}) {
  const used = new Set();
  const body = [];
  const handles = [];
  const fonts = new Set();
  let top = doc?.root?.children || [];
  const glass = top.length === 1 && px(top[0].style?.width) !== null && px(top[0].style?.height) !== null ? top[0] : null;
  if (glass) {
    body.push('    lv_obj_remove_flag(parent, LV_OBJ_FLAG_SCROLLABLE);   /* the glass of a display: what is past its edge is cut */');
    const bg = hexColor(glass.style?.backgroundColor || glass.style?.background);
    if (bg) body.push(`    lv_obj_set_style_bg_color(parent, lv_color_hex(0x${bg}), 0);`, '    lv_obj_set_style_bg_opa(parent, LV_OPA_COVER, 0);');
    const ink = hexColor(glass.style?.color);
    if (ink) body.push(`    lv_obj_set_style_text_color(parent, lv_color_hex(0x${ink}), 0);`);
    const f = font(glass.style?.fontSize);
    if (f) { body.push(`    lv_obj_set_style_text_font(parent, ${f}, 0);`); fonts.add(f); }
    top = glass.children || [];
  }

  const styles = (sym, style, kind) => {
    const out = [];
    const bg = hexColor(style.backgroundColor || style.background);
    if (bg) out.push(`lv_obj_set_style_bg_color(${sym}, lv_color_hex(0x${bg}), 0);`, `lv_obj_set_style_bg_opa(${sym}, LV_OPA_COVER, 0);`);
    const ink = hexColor(style.color);
    if (ink) out.push(`lv_obj_set_style_text_color(${sym}, lv_color_hex(0x${ink}), 0);`);
    const radius = String(style.borderRadius ?? '').trim() === '50%' ? 'LV_RADIUS_CIRCLE' : px(style.borderRadius);
    if (radius !== null) out.push(`lv_obj_set_style_radius(${sym}, ${radius}, 0);`);
    const border = /(\d+)px\s+\w+\s+(#[0-9a-f]{3,8}|rgba?\([^)]*\)|\w+)/i.exec(String(style.border ?? ''));
    const borderColor = border && hexColor(border[2]);
    if (borderColor) {   /* a border in a theme colour (var(...)) is the web look: LVGL keeps its own */
      out.push(`lv_obj_set_style_border_width(${sym}, ${border[1]}, 0);`);
      out.push(`lv_obj_set_style_border_color(${sym}, lv_color_hex(0x${borderColor}), 0);`);
    }
    const f = font(style.fontSize);
    if (f) { out.push(`lv_obj_set_style_text_font(${sym}, ${f}, 0);`); fonts.add(f); }
    const pad = px(style.padding);
    if (pad !== null && kind !== 'label') out.push(`lv_obj_set_style_pad_all(${sym}, ${pad}, 0);`);
    const opacity = Number(style.opacity);
    if (style.opacity !== undefined && style.opacity !== '' && opacity >= 0 && opacity < 1) out.push(`lv_obj_set_style_opa(${sym}, ${Math.round(opacity * 255)}, 0);`);
    if (/center/.test(String(style.textAlign ?? ''))) out.push(`lv_obj_set_style_text_align(${sym}, LV_TEXT_ALIGN_CENTER, 0);`);
    return out;
  };

  const emit = (node, parent, indent) => {
    const kind = KIND[node.type] || 'obj';
    const props = node.opaque?.props || {};
    const style = node.style || {};
    const sym = ident(node.attrs?.symbol || node.name || node.type, used);
    handles.push(sym);
    const line = (text) => body.push(indent + text);
    body.push(`${indent}/* ${String(node.name || node.type).replace(/\*\//g, '')} */`);
    line(`${sym} = lv_${kind}_create(${parent});`);
    const text = node.text || props.text || props.label || '';
    const value = (key, fallback) => (props[key] === undefined || props[key] === '' ? fallback : Math.round(Number(props[key]) || 0));
    switch (kind) {
      case 'label':
        line(`lv_label_set_text(${sym}, ${cString(text)});`);
        break;
      case 'button':
        if (text) {
          const label = ident(`${sym.slice(3)}_label`, used);
          handles.push(label);
          line(`${label} = lv_label_create(${sym});`);
          line(`lv_label_set_text(${label}, ${cString(text)});`);
          line(`lv_obj_center(${label});`);
        }
        break;
      case 'checkbox':
        line(`lv_checkbox_set_text(${sym}, ${cString(props.label || text || node.name || '')});`);
        if (props.checked) line(`lv_obj_add_state(${sym}, LV_STATE_CHECKED);`);
        break;
      case 'switch':
        if (props.checked) line(`lv_obj_add_state(${sym}, LV_STATE_CHECKED);`);
        break;
      case 'slider': case 'bar':
        line(`lv_${kind}_set_range(${sym}, ${value('min', 0)}, ${value('max', 100)});`);
        line(`lv_${kind}_set_value(${sym}, ${value('value', 0)}, LV_ANIM_OFF);`);
        break;
      case 'arc':
        line(`lv_arc_set_range(${sym}, ${value('min', 0)}, ${value('max', 100)});`);
        line(`lv_arc_set_value(${sym}, ${value('value', 0)});`);
        break;
      case 'spinner':
        line(`lv_spinner_set_anim_params(${sym}, 1000, 60);`);
        break;
      case 'led': {
        const c = hexColor(props.color);
        if (c) line(`lv_led_set_color(${sym}, lv_color_hex(0x${c}));`);
        line(props.on === false ? `lv_led_off(${sym});` : `lv_led_on(${sym});`);
        break;
      }
      case 'roller':
        line(`lv_roller_set_options(${sym}, ${cString(options(props.options))}, LV_ROLLER_MODE_NORMAL);`);
        line(`lv_roller_set_selected(${sym}, ${value('selected', 0)}, LV_ANIM_OFF);`);
        break;
      case 'dropdown':
        line(`lv_dropdown_set_options(${sym}, ${cString(options(props.options))});`);
        line(`lv_dropdown_set_selected(${sym}, ${value('selected', 0)});`);
        break;
      case 'textarea':
        if (props.placeholder) line(`lv_textarea_set_placeholder_text(${sym}, ${cString(props.placeholder)});`);
        if (node.type === 'input') line(`lv_textarea_set_one_line(${sym}, true);`);
        if (props.value) line(`lv_textarea_set_text(${sym}, ${cString(props.value)});`);
        break;
      default:
        break;
    }
    const x = px(style.left), y = px(style.top);
    if (x !== null || y !== null) line(`lv_obj_set_pos(${sym}, ${x ?? 0}, ${y ?? 0});`);
    const w = size(style.width), h = size(style.height);
    if (w !== null && h !== null) line(`lv_obj_set_size(${sym}, ${w}, ${h});`);
    else if (w !== null) line(`lv_obj_set_width(${sym}, ${w});`);
    else if (h !== null) line(`lv_obj_set_height(${sym}, ${h});`);
    for (const s of styles(sym, style, kind)) line(s);
    if (kind === 'obj' && node.type === 'shapeEllipse') line(`lv_obj_set_style_radius(${sym}, LV_RADIUS_CIRCLE, 0);`);
    if (kind === 'obj' && (node.children || []).length) {
      line(`lv_obj_set_style_pad_all(${sym}, 0, 0);`);
      for (const child of node.children) emit(child, sym, indent);
    }
  };
  for (const node of top) emit(node, 'parent', '    ');

  const name = title ? ` of ${String(title).replace(/\u00d7/g, 'x').replace(/[^ -~]/g, '').replace(/\*\//g, '')}` : '';
  const c = [
    `/* The screen${name}: generated by the UI designer from screen.astro-ui.json. Edit the design, not this file; it is`,
    ' * written again at every save. Your own code goes in other .c files of this folder (they are built with it): the',
    ' * ui_* handles below are there for it, and ui_ready() runs once the screen is built. LVGL 9. */',
    '#include <lvgl.h>',
    '#include "ui.h"',
    '',
    ...handles.map((h) => `lv_obj_t * ${h};`),
    '',
    'void build_ui(lv_obj_t * parent) {',
    ...body,
    '}',
    '',
  ];
  const header = [
    '#pragma once',
    '#include "lvgl.h"',
    '',
    `/* The screen${name}, generated by the UI designer. */`,
    'void build_ui(lv_obj_t * parent);',
    '',
    '/* The widgets, for your code (events, values). */',
    ...handles.map((h) => `extern lv_obj_t * ${h};`),
    '',
    '/* Write it in your own .c file to attach events once the screen exists; nothing happens without it. */',
    'void ui_ready(void);',
    '',
  ];
  return { 'ui.c': c.join('\n'), 'ui.h': header.join('\n') };
}
