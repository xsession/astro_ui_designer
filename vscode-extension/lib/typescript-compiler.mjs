// The React and preview adapters use the TypeScript 5 compiler AST API.
// TypeScript 7's top-level package exports version metadata, not this API.
export function compatibleTypeScript(module) {
  for (const candidate of [module?.default, module]) {
    if (candidate && typeof candidate.createSourceFile === 'function' &&
        typeof candidate.forEachChild === 'function' && candidate.ScriptKind && candidate.ScriptTarget) return candidate;
  }
  return null;
}

export async function loadTypeScriptCompiler() {
  try { return compatibleTypeScript(await import('typescript')); } catch { return null; }
}

export async function requireTypeScriptCompiler() {
  const compiler = await loadTypeScriptCompiler();
  if (!compiler) throw new Error('A compatible TypeScript 5.9 compiler is required. Install typescript@5.9.3.');
  return compiler;
}
