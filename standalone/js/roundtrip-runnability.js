const BACKENDS=['astro','react','vanilla-js','vanilla-ts','vue','svelte','tkinter','nicegui','lvgl','qml','pwtk'];
const asFiles=files=>Object.fromEntries(Object.entries(files||{}).map(([name,value])=>[String(name).replace(/\\/g,'/'),String(value??'')]));
const has=(files,re)=>Object.keys(files).some(name=>re.test(name));
const source=(files,re)=>Object.entries(files).find(([name])=>re.test(name))?.[1]||'';
const balanced=(text,open,close)=>{let depth=0;for(const ch of String(text)){if(ch===open)depth++;if(ch===close&&--depth<0)return false;}return depth===0;};

export const EXPORT_BACKENDS=[...BACKENDS];

/** Fast, dependency-free checks used by the exporter UI before files are downloaded. */
export function validateGeneratedOutput(backend,files={}){
  const normalized=asFiles(files),diagnostics=[];
  const requireFile=(re,label)=>{if(!has(normalized,re))diagnostics.push(`Missing ${label}.`);};
  const requireText=(re,pattern,label)=>{const value=source(normalized,re);if(value&&!pattern.test(value))diagnostics.push(`${label} is incomplete.`);};
  let entryFile=Object.keys(normalized)[0]||'';
  if(!BACKENDS.includes(backend))diagnostics.push(`Unsupported export backend: ${backend||'unknown'}.`);
  if(backend==='astro'){requireFile(/\.astro$/i,'Astro component');entryFile=Object.keys(normalized).find(x=>/\.astro$/i.test(x))||entryFile;requireText(/\.astro$/i,/^\s*---[\s\S]*?---/,'Astro component frontmatter');}
  else if(backend==='react'){requireFile(/\.(?:tsx|jsx)$/i,'React component');entryFile=Object.keys(normalized).find(x=>/\.(?:tsx|jsx)$/i.test(x))||entryFile;requireText(/\.(?:tsx|jsx)$/i,/export\s+default\s+function|export\s+default\s+\(/,'React component export');}
  else if(['vanilla-js','vanilla-ts'].includes(backend)){requireFile(/^index\.html$/i,'HTML entry file');entryFile='index.html';requireText(/^index\.html$/i,/<!doctype\s+html/i,'HTML entry file');}
  else if(backend==='vue'){requireFile(/\.vue$/i,'Vue single-file component');entryFile=Object.keys(normalized).find(x=>/\.vue$/i.test(x))||entryFile;requireText(/\.vue$/i,/<template>[\s\S]*<\/template>/,'Vue template');}
  else if(backend==='svelte'){requireFile(/\.svelte$/i,'Svelte component');entryFile=Object.keys(normalized).find(x=>/\.svelte$/i.test(x))||entryFile;requireText(/\.svelte$/i,/<\/script>/,'Svelte script block');}
  else if(backend==='tkinter'){requireFile(/(^|\/)main\.py$/i,'Tkinter main.py');entryFile=Object.keys(normalized).find(x=>/(^|\/)main\.py$/i.test(x))||entryFile;requireText(/\.py$/i,/import\s+tkinter\s+as\s+tk/,'Tkinter import');requireText(/\.py$/i,/def\s+build_ui\s*\(/,'Tkinter build_ui entry point');requireText(/\.py$/i,/if\s+__name__\s*==\s*["']__main__["']/,'Tkinter runnable guard');}
  else if(backend==='nicegui'){requireFile(/(^|\/)main\.py$/i,'NiceGUI main.py');entryFile=Object.keys(normalized).find(x=>/(^|\/)main\.py$/i.test(x))||entryFile;requireText(/\.py$/i,/from\s+nicegui\s+import\s+ui/,'NiceGUI import');requireText(/\.py$/i,/ui\.run\s*\(/,'NiceGUI run call');}
  else if(backend==='lvgl'){requireFile(/(^|\/)ui\.c$/i,'LVGL C source');requireFile(/(^|\/)ui\.h$/i,'LVGL header');entryFile=Object.keys(normalized).find(x=>/(^|\/)ui\.c$/i.test(x))||entryFile;requireText(/\.c$/i,/#include\s*<lvgl\.h>/,'LVGL include');requireText(/\.c$/i,/void\s+build_ui\s*\(/,'LVGL build_ui function');}
  else if(backend==='qml'){requireFile(/(^|\/)Main\.qml$/i,'QML entry file');requireFile(/(^|\/)main\.cpp$/i,'QML C++ entry file');requireFile(/CMakeLists\.txt$/i,'QML CMake file');entryFile=Object.keys(normalized).find(x=>/(^|\/)Main\.qml$/i.test(x))||entryFile;for(const name of Object.keys(normalized).filter(x=>/\.qml$/i.test(x)))if(!balanced(normalized[name],'{','}'))diagnostics.push(`${name} has unbalanced braces.`);}
  else if(backend==='pwtk'){requireFile(/(^|\/)main\.py$/i,'pwtk main.py');requireFile(/(^|\/)index\.html$/i,'pwtk web entry');requireFile(/(^|\/)layout\.json$/i,'pwtk layout.json');entryFile=Object.keys(normalized).find(x=>/(^|\/)main\.py$/i.test(x))||entryFile;requireText(/\.py$/i,/from\s+pwtk\s+import/,'pwtk import');requireText(/\.py$/i,/if\s+__name__\s*==\s*["']__main__["']/,'pwtk runnable guard');try{JSON.parse(source(normalized,/(^|\/)layout\.json$/i));}catch{diagnostics.push('pwtk layout.json is not valid JSON.');}}
  return {ok:diagnostics.length===0,backend,entryFile,files:Object.keys(normalized),diagnostics};
}
