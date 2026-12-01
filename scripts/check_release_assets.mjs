import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const required = {
  linux: [/\.AppImage$/i, /\.deb$/i],
  windows: [/\.exe$/i],
  macos: [/\.dmg$/i, /\.zip$/i],
  vscode: [/\.vsix$/i],
};
export function checkReleaseAssets(platform, files) {
  const patterns = required[platform];
  if (!patterns) throw new Error(`Unknown release platform: ${platform}`);
  const missing = patterns.filter(pattern => !files.some(file => pattern.test(file)));
  if (missing.length) throw new Error(`Missing ${platform} release artifacts: ${missing.join(', ')}`);
  return true;
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const [platform, directory] = process.argv.slice(2);
    checkReleaseAssets(platform, fs.readdirSync(directory).filter(name => fs.statSync(path.join(directory, name)).isFile()));
    console.log(`${platform} release artifacts are present.`);
  } catch (error) { console.error(error.message); process.exitCode = 1; }
}
