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
// Workflow rules that a reviewer would otherwise have to check by eye.
const repo=fileURLToPath(new URL('..',import.meta.url)),workflows=path.join(repo,'.github','workflows');
for (const file of fs.readdirSync(workflows)) {
  const text=fs.readFileSync(path.join(workflows,file),'utf8');
  // An action is named by its full commit, so a moved tag cannot change what runs.
  for (const [,action] of text.matchAll(/^\s*(?:-\s+)?uses:\s*(\S+)/gm)) assert.match(action,/^[\w.-]+\/[\w./-]+@[0-9a-f]{40}$/,`${file}: ${action} is pinned to a commit`);
  assert.match(text,/^permissions:\n {2}contents: read$/m,`${file}: the default token is read-only`);
  // Text that a contributor controls reaches a shell only through an environment variable.
  let runIndent=-1;
  for (const line of text.split('\n')) {
    const indent=line.search(/\S/);
    if (/^\s*(?:-\s+)?run:/.test(line)) runIndent=indent; else if (indent>=0&&indent<=runIndent) runIndent=-1;
    if (runIndent>=0) assert.doesNotMatch(line,/\$\{\{\s*(inputs\.|github\.event\.|github\.head_ref|github\.ref_name)/,`${file}: ${line.trim()}`);
  }
  for (const [,checkout] of text.matchAll(/uses: actions\/checkout@[^\n]*\n((?: {8,}[^\n]*\n)*)/g)) assert.match(checkout,/persist-credentials: false/,`${file}: checkout does not leave the token in the working copy`);
}
// Release files are published under the names the build gives them; a space would be rewritten by GitHub.
const builder=fs.readFileSync(path.join(repo,'electron-builder.yml'),'utf8'),artifactName=/^artifactName:\s*(.+)$/m.exec(builder)?.[1]||'';
assert.ok(artifactName&&!/\s/.test(artifactName),'electron-builder.yml sets an artifactName without spaces');
console.log('Release workflow checks passed');
