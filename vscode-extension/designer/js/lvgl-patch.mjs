// Literal-only edits: reject ambiguous setters and preserve the other coordinate.
export function patchLvglLiterals(source,symbol,changes){
  source=String(source);if(!/^[A-Za-z_]\w*$/.test(symbol||''))return {ok:false,source,reason:'symbol-missing'};
  const masked=source.replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'/g,m=>m.replace(/[^\r\n]/g,' '));
  const unique=(re)=>{const matches=[...masked.matchAll(re)];return matches.length===1?matches[0]:null};
  const creators=[...masked.matchAll(new RegExp(`\\b${symbol}\\s*=\\s*lv_\\w+_create\\s*\\(`,'g'))];
  if(creators.length!==1)return {ok:false,source,reason:'ambiguous-symbol'};
  const edits=[],style={};let textChange;
  for(const change of changes||[]){if(change.domain==='text'||change.property==='text'){if(textChange)return {ok:false,source,reason:'ambiguous-change'};textChange=change}else if(change.domain==='style'&&['left','top','width','height'].includes(change.property))style[change.property]=change.value;else return {ok:false,source,reason:'unsupported-change'}}
  if(textChange){const m=unique(new RegExp(`\\blv_(?:label|checkbox)_set_text\\s*\\(\\s*${symbol}\\s*,`,'g'));if(!m)return {ok:false,source,reason:'ambiguous-text-setter'};const at=m.index+m[0].length,literal=/^\s*"(?:\\.|[^"\\])*"/.exec(source.slice(at));if(!literal)return {ok:false,source,reason:'nonliteral-text'};const offset=literal[0].indexOf('"');edits.push({start:at+offset,end:at+literal[0].length,value:JSON.stringify(String(textChange.value))})}
  for(const [setter,first,second] of [['pos','left','top'],['size','width','height']]){
    if(!(first in style)&&!(second in style))continue;
    const re=new RegExp(`\\blv_obj_set_${setter}\\s*\\(\\s*${symbol}\\s*,\\s*(-?\\d+)\\s*,\\s*(-?\\d+)\\s*\\)`,'g'),m=unique(re);
    if(!m)return {ok:false,source,reason:'ambiguous-geometry-setter'};
    const valid=v=>/^-?\d+(?:px)?$/.test(String(v).trim());if((first in style&&!valid(style[first]))||(second in style&&!valid(style[second])))return {ok:false,source,reason:'nonliteral-geometry'};
    const v1=first in style?parseInt(style[first],10):Number(m[1]),v2=second in style?parseInt(style[second],10):Number(m[2]);
    const replacement=m[0].replace(/(-?\d+)\s*,\s*(-?\d+)\s*\)$/,`${v1}, ${v2})`);edits.push({start:m.index,end:m.index+m[0].length,value:replacement});
  }
  if(!edits.length)return {ok:false,source,reason:'no-changes'};
  let out=source;for(const edit of edits.sort((a,b)=>b.start-a.start))out=out.slice(0,edit.start)+edit.value+out.slice(edit.end);
  return {ok:true,source:out,reason:'ok'};
}
