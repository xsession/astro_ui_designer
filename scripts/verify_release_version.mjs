import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export function verifyReleaseVersion(tag, { project, extension, versionFile }) {
  const match = /^v(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-([0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*))?$/.exec(String(tag || ''));
  if (!match) throw new Error('Release tag must be vMAJOR.MINOR.PATCH with an optional prerelease suffix.');
  const version = tag.slice(1);
  for (const [name, value] of Object.entries({ 'package.json': project, 'vscode-extension/package.json': extension, VERSION: versionFile })) {
    if (value !== version) throw new Error(`${name} is ${JSON.stringify(value)}, but the tag requires ${version}.`);
  }
  return { tag, version, prerelease: Boolean(match[4]) };
}

const here = path.dirname(fileURLToPath(import.meta.url));
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const root = path.resolve(here, '..');
    const readJson = file => JSON.parse(fs.readFileSync(path.join(root, file), 'utf8'));
    const result = verifyReleaseVersion(process.env.RELEASE_TAG || process.argv[2], {
      project: readJson('package.json').version,
      extension: readJson('vscode-extension/package.json').version,
      versionFile: fs.readFileSync(path.join(root, 'VERSION'), 'utf8').trim(),
    });
    if (process.env.GITHUB_OUTPUT) fs.appendFileSync(process.env.GITHUB_OUTPUT, `tag=${result.tag}\nversion=${result.version}\nprerelease=${result.prerelease}\n`);
    console.log(`Release ${result.tag} matches all version fields.`);
  } catch (error) { console.error(error.message); process.exitCode = 1; }
}
