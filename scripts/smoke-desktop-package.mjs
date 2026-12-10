import { spawnSync } from 'node:child_process';
import path from 'node:path';
import fs from 'node:fs';

const output = path.resolve(process.argv[2] || 'release');
// Must match productName in electron-builder.yml: it names the Windows and macOS executables.
const productName = 'Universal UI Designer';
const macOutput = fs.existsSync(path.join(output, 'mac-arm64')) ? 'mac-arm64' : 'mac';
const executable = process.platform === 'win32'
  ? path.join(output, 'win-unpacked', `${productName}.exe`)
  : process.platform === 'darwin'
    ? path.join(output, macOutput, `${productName}.app`, 'Contents', 'MacOS', productName)
    : path.join(output, 'linux-unpacked', 'astro-ui-designer');
const result = spawnSync(executable, ['--smoke-test', ...(process.platform === 'linux' ? ['--no-sandbox'] : [])], {
  encoding: 'utf8', timeout: 45000, windowsHide: true,
});
if (result.stdout) process.stdout.write(result.stdout);
if (result.stderr) process.stderr.write(result.stderr);
if (result.error) throw result.error;
if (result.status !== 0 || !result.stdout.includes('Electron smoke test passed')) {
  throw new Error(`Packaged desktop smoke test failed (exit ${result.status}, signal ${result.signal}).`);
}
