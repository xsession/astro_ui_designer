// Conservative static import for common immediate-mode egui calls. This does
// not run Rust, infer arbitrary control flow, or claim source write-back.
function rustString(value){const s=String(value||'').trim();const raw=/^r(#+)?"([\s\S]*)"\1$/.exec(s);if(raw)return raw[2];if(/^"(?:[^"\\]|\\.)*"$/.test(s)){try{return JSON.parse(s)}catch{}}return null}
function argsAt(source,open){let quote='',escape=false,depth=0,part='',args=[];for(let i=open+1;i<source.length;i++){const ch=source[i];if(quote){part+=ch;if(escape)escape=false;else if(ch==='\\')escape=true;else if(ch===quote)quote='';continue}if(ch==='"'||ch==="'"){quote=ch;part+=ch;continue}if('([{'.includes(ch)){depth++;part+=ch;continue}if(')]}'.includes(ch)){if(ch===')'&&depth===0){args.push(part.trim());return args}depth--;part+=ch;continue}if(ch===','&&depth===0){args.push(part.trim());part=''}else part+=ch}return []}
function codeMask(source){let out='',i=0;while(i<source.length){const start=i;if(source.startsWith('//',i)){i=source.indexOf('\n',i);if(i<0)i=source.length}else if(source.startsWith('/*',i)){let depth=1;i+=2;while(i<source.length&&depth){if(source.startsWith('/*',i)){depth++;i+=2}else if(source.startsWith('*/',i)){depth--;i+=2}else i++}}else{const raw=/^r(#+)?"/.exec(source.slice(i));if(raw){const end='"'+(raw[1]||'');i+=raw[0].length;const at=source.indexOf(end,i);i=at<0?source.length:at+end.length}else if(source[i]==='"'){i++;while(i<source.length){if(source[i]==='\\'){i+=2;continue}if(source[i++]==='"')break}}else{out+=source[i++];continue}}out+=source.slice(start,i).replace(/[^\r\n]/g,' ')}return out}
export function parseEguiNeutral(source,{filename='src/main.rs'}={}){
  const text=String(source),root={type:'root',tag:'root',name:'egui',children:[],source:{backend:'egui',filename}},diagnostics=['Static egui import: Rust callbacks, state, native preview, and source write-back are not reconstructed.'];
  const re=/\b(?:ui|\w+_ui)\s*\.\s*(heading|label|small|button|checkbox|text_edit_singleline|text_edit_multiline|separator)\s*\(/g,masked=codeMask(text);let match;
  while((match=re.exec(masked))){const kind=match[1],args=argsAt(text,re.lastIndex-1),label=rustString(args[kind==='checkbox'?1:0]),type=kind==='heading'?'heading':kind==='button'?'button':kind==='checkbox'?'checkbox':kind.startsWith('text_edit')?'input':kind==='separator'?'element':'text';
    if(!args.length)continue;const line=text.slice(0,match.index).split('\n').length;
    root.children.push({type,tag:`egui.${kind}`,name:kind,text:label??'',attrs:{rustCall:kind,dynamicLabel:label===null&&['heading','label','small','button','checkbox'].includes(kind)},style:{},events:{},layout:{},source:{backend:'egui',filename,symbolPath:`rust@${match.index}`,line},children:[]});
  }
  if(!root.children.length)diagnostics.push('No supported egui UI calls were found in the selected Rust entry.');
  return {version:2,backend:'egui',filename,root,diagnostics,metadata:{staticOnly:true}};
}
