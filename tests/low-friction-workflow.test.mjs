import assert from 'node:assert/strict';
import fs from 'node:fs';

const app = fs.readFileSync('standalone/js/app.js', 'utf8');
const css = fs.readFileSync('standalone/styles.css', 'utf8');

assert.match(app, /RECOVERY_STORAGE_KEY/);
assert.match(app, /scheduleRecovery\(\).*selectedIds/);
assert.match(app, /function resumeRecovery\(\)/);
assert.match(app, /Resume last session/);
assert.match(app, /view\.resumeRecovery/);
assert.match(app, /COMMAND_RECENTS_STORAGE_KEY/);
assert.match(app, /rememberCommand\(id\)/);
assert.match(app, /ArrowDown/);
assert.match(app, /ArrowUp/);
assert.match(app, /aria-activedescendant/);
assert.match(app, /role="listbox"/);
assert.match(app, /lastAction/);
assert.match(css, /\.command-item\.active/);
assert.match(css, /focus-visible/);

console.log('low-friction-workflow.test.mjs passed');
