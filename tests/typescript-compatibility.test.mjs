import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { compatibleTypeScript } from '../vscode-extension/lib/typescript-compiler.mjs';
import { instrumentReact } from '../vscode-extension/lib/preview-proxy.mjs';

// TypeScript 7's top-level module exports a version but no compiler AST API.
const incompatible={version:'7.0.2'};
assert.equal(compatibleTypeScript(incompatible),null);
assert.equal(compatibleTypeScript({default:incompatible}),null);
const source='jsxDEV("button", {}, void 0, false, {fileName:"/tmp/App.tsx",lineNumber:1,columnNumber:1}, this)';
assert.equal(instrumentReact(source,'/tmp',incompatible),source,'preview remains usable without instrumentation');

// Exercise the real loader and importer against an isolated version-only package.
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'aud-ts-compat-'));
try {
  const lib=path.join(dir,'vscode-extension','lib'),pkg=path.join(dir,'node_modules','typescript');
  fs.mkdirSync(lib,{recursive:true});fs.mkdirSync(pkg,{recursive:true});
  fs.copyFileSync(new URL('../roundtrip-node.mjs',import.meta.url),path.join(dir,'roundtrip-node.mjs'));
  for(const [subdir,from] of [['standalone/js','../standalone/js/lvgl-patch.mjs'],['vscode-extension/designer/js','../vscode-extension/designer/js/lvgl-patch.mjs']]){fs.mkdirSync(path.join(dir,subdir),{recursive:true});fs.copyFileSync(new URL(from,import.meta.url),path.join(dir,subdir,'lvgl-patch.mjs'));}
  fs.copyFileSync(new URL('../vscode-extension/lib/typescript-compiler.mjs',import.meta.url),path.join(lib,'typescript-compiler.mjs'));
  fs.copyFileSync(new URL('../vscode-extension/lib/roundtrip-node.mjs',import.meta.url),path.join(lib,'roundtrip-node.mjs'));
  for(const name of ['preview-literals.mjs','preview-generated.mjs','safe-path.cjs'])fs.copyFileSync(new URL('../vscode-extension/lib/'+name,import.meta.url),path.join(lib,name));
  fs.writeFileSync(path.join(pkg,'package.json'),JSON.stringify({name:'typescript',version:'7.0.2',type:'module',exports:'./index.js'}));
  fs.writeFileSync(path.join(pkg,'index.js'),'export const version = "7.0.2";');
  const helper=await import(pathToFileURL(path.join(lib,'typescript-compiler.mjs')).href);
  assert.equal(await helper.loadTypeScriptCompiler(),null);
  await assert.rejects(helper.requireTypeScriptCompiler(),/typescript@5\.9\.3/i);
  const runtime=await import(pathToFileURL(path.join(dir,'roundtrip-node.mjs')).href);
  assert.equal((await runtime.parserAvailability()).typescript,false,'health reports the compiler as unavailable');
  const extensionRuntime=await import(pathToFileURL(path.join(lib,'roundtrip-node.mjs')).href);
  assert.equal((await extensionRuntime.parserAvailability()).typescript,false,'extension health reports an incompatible compiler');
  fs.writeFileSync(path.join(dir,'App.tsx'),'const node = <button>Open</button>;');
  fs.writeFileSync(path.join(dir,'index.html'),'<button>Open</button>');
  const preview=await import(pathToFileURL(path.join(lib,'preview-literals.mjs')).href);
  const found=await preview.findPreviewLiterals({root:dir,files:['App.tsx','index.html'],value:'Open'});
  assert.match(found.compilerError,/typescript@5\.9\.3/i);
  assert.equal(found.matches[0].relativePath,'index.html','HTML fallback remains available');
  let hash=0x811c9dc5;for(const c of 'const node = <button>Open</button>;'){hash^=c.charCodeAt(0);hash=Math.imul(hash,0x01000193)>>>0}
  await assert.rejects(preview.planRuntimeExpression({root:dir,relativePath:'App.tsx',baselineFingerprint:hash.toString(16).padStart(8,'0'),line:1,column:14,kind:'text',expected:'Open',nextValue:'Close'}),/typescript@5\.9\.3/i);
  const inspection=await runtime.inspectSourceAst({backend:'react',source:'const node = <button>Open</button>;',relativePath:'App.tsx'});
  assert.equal(Boolean(inspection.astValidated),false);
  assert.match(inspection.diagnostics.join(' '),/typescript@5\.9\.3/i);
  const result=await runtime.buildSyntaxPatchPlan({backend:'react',source:'const node = <button>Open</button>;',relativePath:'App.tsx',sourceIdentity:{symbolPath:'jsx@13'},changes:[{domain:'text',property:'text',value:'Changed'}]});
  assert.equal(result.ok,false,'unvalidated source must not produce a patch');
} finally {fs.rmSync(dir,{recursive:true,force:true});}
console.log('TypeScript compatibility test passed');
