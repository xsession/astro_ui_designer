import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { scanWorkspace, safeRoot, safeJoin, readFile, writeFile } from '../workspace-tools.mjs';
import { createRequire } from 'node:module';
const extensionWorkspace=createRequire(import.meta.url)('../vscode-extension/lib/workspace.js');

const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'astro-designer-workspace-'));
try{
  fs.mkdirSync(path.join(tmp,'src/pages'),{recursive:true});
  fs.mkdirSync(path.join(tmp,'src/components'),{recursive:true});
  fs.writeFileSync(path.join(tmp,'package.json'),JSON.stringify({name:'fixture',scripts:{dev:'astro dev'}}));
  fs.writeFileSync(path.join(tmp,'Cargo.toml'),'[dependencies]\neframe = "0.37"');
  fs.writeFileSync(path.join(tmp,'src/main.rs'),'fn main() {}');
  fs.writeFileSync(path.join(tmp,'src/pages/index.astro'),'<main data-ui-id="root">Home</main>');
  fs.writeFileSync(path.join(tmp,'src/components/Card.astro'),`---\ninterface Props { title: string; active?: boolean; }\n---\n<article data-ui-id="card"><slot /></article>`);
  fs.writeFileSync(path.join(tmp,'src/components/ReactCard.tsx'),`interface Props { title: string; count?: number; children?: any }
export default function ReactCard(props: Props){ return <article>{props.title}{props.children}</article> }`);
  fs.writeFileSync(path.join(tmp,'src/components/VueCard.vue'),`<script setup lang="ts">const props=defineProps<{ title: string; active?: boolean }>()</script><template><article><slot /></article></template>`);
  fs.writeFileSync(path.join(tmp,'src/components/SvelteCard.svelte'),`<script lang="ts">export let title: string; export let count: number = 0;</script><article><slot /></article>`);
  for(const name of ['build','release','coverage','.next','.venv','externals','vendor','third_party']){fs.mkdirSync(path.join(tmp,name),{recursive:true});fs.writeFileSync(path.join(tmp,name,'generated.html'),'<style>[hidden]{display:none}</style>');}
  fs.mkdirSync(path.join(tmp,'android','app','src','main','assets','public','assets'),{recursive:true});fs.writeFileSync(path.join(tmp,'android','app','src','main','assets','public','assets','generated.css'),'body{display:none}');
  fs.mkdirSync(path.join(tmp,'android','build','reports'),{recursive:true});fs.writeFileSync(path.join(tmp,'android','build','reports','generated.html'),'report');
  const root=safeRoot(tmp); const scan=await scanWorkspace(root);
  for(const file of scan.files)assert.ok(!/(^|\/)(?:build|release|coverage|\.next|\.venv|externals|vendor|third_party)\//.test(file),`generated path was scanned: ${file}`);
  assert.ok(!scan.files.some(file=>file.startsWith('android/app/src/main/assets/public/')));
  assert.ok(!extensionWorkspace.scanWorkspace(root).files.some(file=>file.relativePath.startsWith('android/app/src/main/assets/public/')));
  for(const file of extensionWorkspace.scanWorkspace(root).files)assert.ok(!/(^|\/)(?:build|release|coverage|\.next|\.venv|externals|vendor|third_party)\//.test(file.relativePath),`extension scanned generated path: ${file.relativePath}`);
  assert.ok((await scanWorkspace(path.join(root,'externals'))).files.includes('generated.html'),'a dependency remains importable when opened directly');
  assert.ok(extensionWorkspace.scanWorkspace(path.join(root,'externals')).files.some(file=>file.relativePath==='generated.html'));
  assert.ok(scan.files.includes('src/pages/index.astro'));
  assert.ok(scan.files.includes('Cargo.toml')&&scan.files.includes('src/main.rs'),'Rust manifest and source are scanned');
  assert.ok(extensionWorkspace.scanWorkspace(root).files.some(file=>file.relativePath==='src/main.rs'));
  const card=scan.astro.find(x=>x.relativePath==='src/components/Card.astro');
  assert.equal(card.kind,'component'); assert.deepEqual(card.props.map(x=>x.name),['title','active']); assert.deepEqual(card.slots,['default']); assert.deepEqual(card.uiIds,['card']);
  const react=scan.components.find(x=>x.relativePath==='src/components/ReactCard.tsx');assert.equal(react.framework,'react');assert.deepEqual(react.props.map(x=>x.name),['title','count','children']);assert.deepEqual(react.slots,['default']);
  const vue=scan.components.find(x=>x.relativePath==='src/components/VueCard.vue');assert.equal(vue.framework,'vue');assert.deepEqual(vue.props.map(x=>x.name),['title','active']);assert.deepEqual(vue.slots,['default']);
  const svelte=scan.components.find(x=>x.relativePath==='src/components/SvelteCard.svelte');assert.equal(svelte.framework,'svelte');assert.deepEqual(svelte.props.map(x=>x.name),['title','count']);assert.deepEqual(svelte.slots,['default']);
  assert.throws(()=>safeJoin(root,'../escape.txt'));
  writeFile(root,'src/pages/about.astro','<main>About</main>');
  assert.equal(readFile(root,'src/pages/about.astro'),'<main>About</main>');
} finally { fs.rmSync(tmp,{recursive:true,force:true}); }
console.log('workspace-tools.test: OK');
