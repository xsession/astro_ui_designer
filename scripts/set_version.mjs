// Sets the release version everywhere it is stored:
//   VERSION, package.json, vscode-extension/package.json and package-lock.json.
// The designer itself holds no version; the host reads VERSION and writes it into the page.
//
//   node scripts/set_version.mjs 1.2.3
//   node scripts/set_version.mjs --check     exit 1 when the fields disagree
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SEMVER = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?$/;
const MANIFESTS = ['package.json', 'vscode-extension/package.json'];
const LOCKFILE = 'package-lock.json';

export function readVersions(base = root) {
  const versions = { VERSION: fs.readFileSync(path.join(base, 'VERSION'), 'utf8').trim() };
  for (const file of MANIFESTS) versions[file] = JSON.parse(fs.readFileSync(path.join(base, file), 'utf8')).version;
  // The lockfile repeats the root version twice; report it once, and only when both agree.
  const lockPath = path.join(base, LOCKFILE);
  if (fs.existsSync(lockPath)) {
    const lock = JSON.parse(fs.readFileSync(lockPath, 'utf8')), inner = lock.packages?.['']?.version;
    versions[LOCKFILE] = lock.version === inner ? lock.version : `${lock.version} and ${inner}`;
  }
  return versions;
}

export function setVersion(version, base = root) {
  if (!SEMVER.test(String(version))) throw new Error(`"${version}" is not a version like 1.2.3 or 1.2.3-rc.1.`);
  fs.writeFileSync(path.join(base, 'VERSION'), `${version}\n`);
  for (const file of MANIFESTS) {
    const full = path.join(base, file), text = fs.readFileSync(full, 'utf8');
    // Replace only the top-level field, so the rest of the file keeps its formatting.
    const next = text.replace(/^(\s{2}"version":\s*")[^"]*(")/m, `$1${version}$2`);
    if (next === text && JSON.parse(text).version !== version) throw new Error(`${file} has no top-level "version" field to update.`);
    fs.writeFileSync(full, next);
  }
  const lockPath = path.join(base, LOCKFILE);
  if (fs.existsSync(lockPath)) {
    // npm writes the lockfile as two-space JSON with a final newline, so this keeps its formatting.
    const lock = JSON.parse(fs.readFileSync(lockPath, 'utf8'));
    lock.version = version;
    if (lock.packages?.['']) lock.packages[''].version = version;
    fs.writeFileSync(lockPath, `${JSON.stringify(lock, null, 2)}\n`);
  }
  return readVersions(base);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const argument = process.argv[2];
  try {
    if (!argument || argument === '--check') {
      const versions = readVersions();
      for (const [file, value] of Object.entries(versions)) console.log(`${file}: ${value}`);
      if (new Set(Object.values(versions)).size > 1) { console.error('The version fields disagree. Run: npm run version:set -- <version>'); process.exitCode = 1; }
    } else {
      setVersion(argument.replace(/^v/, ''));
      console.log(`Version set to ${argument.replace(/^v/, '')} in VERSION, ${MANIFESTS.join(', ')} and ${LOCKFILE}.`);
    }
  } catch (error) { console.error(error.message); process.exitCode = 1; }
}
