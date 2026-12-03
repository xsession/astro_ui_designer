import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createSampleProject } from '../standalone/js/model.js';

// The canvas must define the project's design tokens, or every var(--token) style
// silently falls back (white text on a transparent "primary" button).
const app = readFileSync(new URL('../standalone/js/app.js', import.meta.url), 'utf8');
const src = app.match(/function themeTokenVars\(project=state\.project\)\{[^\n]*?\}(?=\nfunction applyThemeVars)/)?.[0];
assert.ok(src, 'themeTokenVars exists');
const themeTokenVars = new Function('state', `${src}; return themeTokenVars;`)({ project: null });
const p = createSampleProject();
const vars = Object.fromEntries(themeTokenVars(p));
assert.equal(vars['--color-primary'], p.theme.themes[p.theme.active].tokens['color-primary']);
assert.ok(Object.keys(vars).every(k => /^--[\w-]+$/.test(k)), 'only valid custom property names');
p.theme.themes[p.theme.active].tokens['--already-prefixed'] = '4px';
p.theme.themes[p.theme.active].tokens['bad name;'] = 'x';
const again = Object.fromEntries(themeTokenVars(p));
assert.equal(again['--already-prefixed'], '4px', 'a leading -- is not doubled');
assert.ok(!Object.keys(again).some(k => k.includes(';')), 'invalid names are skipped');
assert.deepEqual(themeTokenVars({}), []);
for (const call of ["art.innerHTML='';applyThemeVars(art);", "board.className='artboard bp-companion-board';applyThemeVars(board);", 'applyThemeVars(preview);', 'applyThemeVars(rootHost);']) assert.ok(app.includes(call), `tokens applied: ${call}`);
console.log('canvas-theme.test.mjs passed');
