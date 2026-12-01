// Build a temporary design-canvas projection from a real React render. The
// source model is never mutated: captures cannot become accidental source edits.
export function projectRuntimeCanvas({root,mappings,inspection,relativePath,records}) {
  const nodes=[];const visit=node=>{nodes.push(node);for(const child of node.children||[])visit(child)};visit(root);
  const bySymbol=new Map((inspection.nodes||[]).filter(n=>Number.isInteger(n.line)&&Number.isInteger(n.column)).map(n=>[n.symbolPath,`${n.line}:${n.column}`]));
  const observed=new Map();for(const record of records||[]){if(!Number.isInteger(record.line)||!Number.isInteger(record.column))continue;const key=`${record.line}:${record.column}`;const list=observed.get(key)||[];list.push(record);observed.set(key,list)}
  const byId=new Map((mappings||[]).filter(m=>m.relativeFilePath===relativePath&&m.sourceFingerprint===inspection.fingerprint).map(m=>[m.nodeId,m]));
  const result=new Map();let matched=0,ambiguous=0;
  for(const node of nodes){const mapping=byId.get(node.id),key=mapping&&bySymbol.get(mapping.symbolPath);if(!key)continue;const found=observed.get(key)||[];
    if(found.length>1){ambiguous++;continue} // a repeated JSX template has no unique design instance
    if(found.length)matched++;
    const sample={};if(node.meta?.sourceConditional)sample.hidden=!found.length;
    if(found.length===1&&found[0].textOnly&&typeof found[0].text==='string'&&!node.props?.text)sample.text=found[0].text;
    if(found.length===1&&typeof found[0].disabled==='boolean')sample.disabled=found[0].disabled;
    if(found.length===1&&found[0].style&&typeof found[0].style==='object'){
      const allowed=new Set(['grid-template-columns','grid-template-rows','grid-column','grid-row','flex-basis','width','height','min-width','min-height','max-width','max-height']);
      const style=Object.fromEntries(Object.entries(found[0].style).filter(([key,value])=>allowed.has(key)&&typeof value==='string'&&value.length<=200));
      if(Object.keys(style).length)sample.style=style;
    }
    if(Object.keys(sample).length)result.set(node.id,sample);
  }
  if(!matched)throw new Error('This component is not present in the running view, or its source mapping is stale. Open it in the application and reimport if needed.');
  return {nodes:result,matched,ambiguous};
}
