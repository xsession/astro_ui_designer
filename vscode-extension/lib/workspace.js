const fs=require('fs'),path=require('path'),cp=require('child_process');
const safePath=require('./safe-path.cjs');
// Keep in sync with standalone/js/entry-finder.js (checked by tests/entry-finder.test.mjs).
const IMPORT_SOURCE_EXT=/\.(astro|tsx?|jsx?|mjs|cjs|vue|svelte|html?|css|scss|sass|less|json|pyi?|rs|c|h|cc|cpp|hpp|ino|qml|qmltypes|qmlproject|qrc|dart|kt|kts|swift|java|cs|fs|vb|xaml|axaml|ui|fxml|glade|blp|slint|go|lua|m|mm|xml|csproj|fsproj|vbproj|gradle|nim|zig|toml)$/i;
const IMPORT_SOURCE_NAMES=["CMakeLists.txt","Cargo.toml","qmldir","qtquickcontrols2.conf","pubspec.yaml","pyproject.toml","setup.cfg","requirements.txt","go.mod","meson.build","Package.swift","build.gradle","build.gradle.kts","settings.gradle","settings.gradle.kts","AndroidManifest.xml","Podfile","project.godot"];
const IMPORT_IGNORE_DIRS=["node_modules",".git","dist","build","release",".astro",".svelte-kit",".next",".nuxt","coverage","target","vendor","externals","external","third_party","third-party",".venv","venv","__pycache__",".gradle",".dart_tool",".pub-cache","Pods","DerivedData",".build",".idea",".vs","bin","obj","out",".cache",".vercel",".netlify",".tox",".mypy_cache",".pytest_cache","site-packages","ephemeral","generated"];
function safeRoot(root){const p=path.resolve(String(root||''));if(!p||!fs.existsSync(p)||!fs.statSync(p).isDirectory())throw new Error('Workspace root does not exist');return p}
function safeJoin(root,rel){const r=safeRoot(root),p=path.resolve(r,String(rel||''));if(p!==r&&!p.startsWith(r+path.sep))throw new Error('Path escapes workspace');return safePath.assertInsideRoot(r,p)}
function readFile(root,rel){return fs.readFileSync(safeJoin(root,rel),'utf8')}
function writeFile(root,rel,content){const p=safeJoin(root,rel);fs.mkdirSync(path.dirname(p),{recursive:true});return {relativePath:rel,bytes:safePath.writeFileAtomic(p,content)}}
function scanWorkspace(root){root=safeRoot(root);const files=[];function rec(dir){for(const e of fs.readdirSync(dir,{withFileTypes:true})){if(IMPORT_IGNORE_DIRS.includes(e.name))continue;const p=path.join(dir,e.name);if(e.isDirectory()&&path.relative(root,p).split(path.sep).join('/')==='android/app/src/main/assets/public')continue;if(e.isDirectory())rec(p);else if((/\.mdx?$/i.test(e.name)||IMPORT_SOURCE_EXT.test(e.name)||IMPORT_SOURCE_NAMES.includes(e.name)))files.push({relativePath:path.relative(root,p).split(path.sep).join('/'),size:fs.statSync(p).size})}}rec(root);return {rootPath:root,files}}
function git(root,args){return cp.spawnSync('git',args,{cwd:safeRoot(root),encoding:'utf8'}).stdout||''}
function findDesignerProject(root){for(const n of ['designer-project.json','.astro-ui.json']){const p=path.join(root,n);if(fs.existsSync(p))return p}return null}
function isAstroWorkspace(root){return fs.existsSync(path.join(root,'astro.config.mjs'))||fs.existsSync(path.join(root,'src'))}
module.exports={safeRoot,safeJoin,readFile,writeFile,scanWorkspace,git,findDesignerProject,isAstroWorkspace};
