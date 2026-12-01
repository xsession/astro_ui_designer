import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { verifyReleaseVersion } from '../scripts/verify_release_version.mjs';
import { checkReleaseAssets } from '../scripts/check_release_assets.mjs';

const versions = { project: '1.0.0', extension: '1.0.0', versionFile: '1.0.0' };
assert.deepEqual(verifyReleaseVersion('v1.0.0', versions), { tag: 'v1.0.0', version: '1.0.0', prerelease: false });
assert.equal(verifyReleaseVersion('v1.0.0-rc.1', { project: '1.0.0-rc.1', extension: '1.0.0-rc.1', versionFile: '1.0.0-rc.1' }).prerelease, true);
for (const tag of ['1.0.0', 'v01.0.0', 'v1.0.0;echo bad', 'v1.0.0\nother']) assert.throws(() => verifyReleaseVersion(tag, versions));
assert.throws(() => verifyReleaseVersion('v1.0.0', { ...versions, extension: '2.0.0' }), /vscode-extension/);
for (const [platform, files] of Object.entries({ linux: ['app.AppImage', 'app.deb'], windows: ['app.exe'], macos: ['app.dmg', 'app.zip'], vscode: ['app.vsix'] })) assert.equal(checkReleaseAssets(platform, files), true);
assert.throws(() => checkReleaseAssets('linux', ['app.deb']), /AppImage/);
assert.throws(() => checkReleaseAssets('macos', ['app.dmg']), /zip/);
assert.throws(() => checkReleaseAssets('unknown', []), /Unknown/);
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'aud-release-'));
try {
  const output=path.join(dir,'output');const script=fileURLToPath(new URL('../scripts/verify_release_version.mjs',import.meta.url));
  const version=JSON.parse(fs.readFileSync(new URL('../package.json',import.meta.url),'utf8')).version;
  const result=spawnSync(process.execPath,[script],{env:{...process.env,RELEASE_TAG:'v'+version,GITHUB_OUTPUT:output},encoding:'utf8'});
  assert.equal(result.status,0,result.stderr);assert.equal(fs.readFileSync(output,'utf8'),`tag=v${version}\nversion=${version}\nprerelease=${version.includes('-')}\n`);
  const bad=spawnSync(process.execPath,[script],{env:{...process.env,RELEASE_TAG:version==='0.0.0'?'v9.9.9':'v0.0.0',GITHUB_OUTPUT:output},encoding:'utf8'});
  assert.notEqual(bad.status,0);assert.match(bad.stderr,/tag requires/);
} finally {fs.rmSync(dir,{recursive:true,force:true});}
console.log('Release workflow checks passed');
