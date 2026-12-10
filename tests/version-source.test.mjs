// One version, one place: VERSION. The manifests repeat it and `npm run version:set` keeps them in step.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { readVersions, setVersion } from '../scripts/set_version.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const versions = readVersions();
assert.equal(new Set(Object.values(versions)).size, 1, `version fields disagree: ${JSON.stringify(versions)}`);

// The script changes the version and nothing else.
const scratch = fs.mkdtempSync(path.join(os.tmpdir(), 'aud-version-'));
try {
  fs.mkdirSync(path.join(scratch, 'vscode-extension'));
  for (const file of ['VERSION', 'package.json', 'vscode-extension/package.json', 'package-lock.json']) fs.copyFileSync(path.join(root, file), path.join(scratch, file));
  assert.deepEqual(Object.values(setVersion('9.8.7-rc.1', scratch)), ['9.8.7-rc.1', '9.8.7-rc.1', '9.8.7-rc.1', '9.8.7-rc.1']);
  {
    const before = JSON.parse(fs.readFileSync(path.join(root, 'package-lock.json'), 'utf8')), after = JSON.parse(fs.readFileSync(path.join(scratch, 'package-lock.json'), 'utf8'));
    after.version = before.version; after.packages[''].version = before.packages[''].version;
    assert.deepEqual(after, before, 'package-lock.json: only the version changed');
  }
  for (const file of ['package.json', 'vscode-extension/package.json']) {
    const before = JSON.parse(fs.readFileSync(path.join(root, file), 'utf8')), after = JSON.parse(fs.readFileSync(path.join(scratch, file), 'utf8'));
    assert.deepEqual({ ...after, version: before.version }, before, `${file}: only the version changed`);
  }
  for (const bad of ['1.2', 'v1.2.3', '1.2.3.4', '', 'latest']) assert.throws(() => setVersion(bad, scratch), /is not a version/, bad);
} finally { fs.rmSync(scratch, { recursive: true, force: true }); }

// Dependencies are exact, so two installs of the same commit get the same direct dependencies.
const manifest = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
for (const group of ['dependencies', 'devDependencies', 'optionalDependencies']) {
  for (const [name, range] of Object.entries(manifest[group] || {})) assert.match(range, /^\d+\.\d+\.\d+(-[\w.]+)?$/, `${name} is pinned to an exact version (found "${range}")`);
}
// The lockfile is committed and CI installs from it, so it has to describe the same dependencies as package.json.
const lockRoot = JSON.parse(fs.readFileSync(path.join(root, 'package-lock.json'), 'utf8')).packages[''];
for (const group of ['dependencies', 'devDependencies', 'optionalDependencies']) assert.deepEqual(lockRoot[group] || {}, manifest[group] || {}, `package-lock.json lists the same ${group} as package.json; run npm install --package-lock-only`);
for (const field of ['license', 'repository', 'author', 'engines', 'homepage', 'bugs']) assert.ok(manifest[field], `package.json has "${field}"`);
console.log('version-source.test.mjs passed');
