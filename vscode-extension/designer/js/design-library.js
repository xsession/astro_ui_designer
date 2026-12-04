// Offline design library: deterministic palettes, style recipes and inline SVG assets.
// The catalog is intentionally dependency-free so the standalone editor and the
// VS Code webview can share the exact same data and behavior.

const PALETTE_SEEDS = [
  ['Aurora', ['#07111f', '#12345b', '#1d6fa5', '#52c7b8', '#d9f99d']],
  ['Ocean', ['#082f49', '#075985', '#0284c7', '#38bdf8', '#e0f2fe']],
  ['Forest', ['#102a1f', '#14532d', '#15803d', '#84cc16', '#ecfccb']],
  ['Meadow', ['#1f2937', '#365314', '#65a30d', '#bef264', '#f7fee7']],
  ['Sunset', ['#431407', '#9a3412', '#ea580c', '#fb923c', '#ffedd5']],
  ['Ember', ['#450a0a', '#991b1b', '#dc2626', '#fb7185', '#fff1f2']],
  ['Berry', ['#2e1065', '#6b21a8', '#a21caf', '#e879f9', '#fdf4ff']],
  ['Lavender', ['#312e81', '#4338ca', '#6366f1', '#a5b4fc', '#eef2ff']],
  ['Rose', ['#500724', '#9f1239', '#e11d48', '#fb7185', '#fff1f2']],
  ['Citrus', ['#365314', '#4d7c0f', '#a3e635', '#facc15', '#fefce8']],
  ['Sand', ['#292524', '#57534e', '#a8a29e', '#f59e0b', '#fffbeb']],
  ['Slate', ['#0f172a', '#334155', '#64748b', '#cbd5e1', '#f8fafc']],
  ['Graphite', ['#111827', '#1f2937', '#374151', '#9ca3af', '#f3f4f6']],
  ['Cloud', ['#1e293b', '#475569', '#94a3b8', '#e2e8f0', '#ffffff']],
  ['Mono', ['#000000', '#262626', '#525252', '#a3a3a3', '#fafafa']],
  ['Neon', ['#111827', '#312e81', '#7c3aed', '#22d3ee', '#f0fdf4']],
  ['Retro', ['#3b1d2a', '#7c2d12', '#ca8a04', '#facc15', '#fef3c7']],
  ['Arctic', ['#082f49', '#155e75', '#0891b2', '#67e8f9', '#ecfeff']],
].map(([name, colors], index) => ({
  id: `palette-${String(index + 1).padStart(2, '0')}`,
  name,
  category: index < 5 ? 'Nature' : index < 10 ? 'Expressive' : index < 15 ? 'Neutral' : 'Special',
  colors,
  tokens: { canvas: colors[4], surface: colors[4], ink: colors[0], primary: colors[2], accent: colors[3], border: colors[1] },
}));

const STYLE_SEEDS = [
  ['Clean SaaS', { radius: '10px', shadow: '0 8px 28px rgba(15,23,42,.12)', spacing: '8px', font: 'Inter, system-ui, sans-serif' }],
  ['Dense IDE', { radius: '3px', shadow: '0 2px 10px rgba(0,0,0,.28)', spacing: '4px', font: 'Inter, Segoe UI, sans-serif' }],
  ['Editorial', { radius: '0px', shadow: 'none', spacing: '12px', font: 'Georgia, serif' }],
  ['Soft Glass', { radius: '16px', shadow: '0 16px 40px rgba(15,23,42,.16)', spacing: '10px', font: 'Inter, system-ui, sans-serif' }],
  ['Neo Brutal', { radius: '0px', shadow: '5px 5px 0 #111827', spacing: '8px', font: 'Arial Black, sans-serif' }],
  ['Material', { radius: '4px', shadow: '0 3px 8px rgba(0,0,0,.2)', spacing: '8px', font: 'Roboto, system-ui, sans-serif' }],
  ['Minimal', { radius: '2px', shadow: 'none', spacing: '6px', font: 'system-ui, sans-serif' }],
  ['Dashboard', { radius: '6px', shadow: '0 4px 18px rgba(15,23,42,.1)', spacing: '6px', font: 'Inter, system-ui, sans-serif' }],
  ['Playful', { radius: '20px', shadow: '0 10px 0 rgba(124,58,237,.22)', spacing: '12px', font: 'Nunito, system-ui, sans-serif' }],
  ['Terminal', { radius: '2px', shadow: '0 0 0 1px #334155', spacing: '4px', font: 'ui-monospace, monospace' }],
  ['Luxury', { radius: '1px', shadow: '0 14px 34px rgba(0,0,0,.22)', spacing: '16px', font: 'Cormorant Garamond, serif' }],
  ['Organic', { radius: '24px 8px 24px 8px', shadow: '0 8px 26px rgba(22,101,52,.16)', spacing: '12px', font: 'Avenir, system-ui, sans-serif' }],
  ['Retro Wave', { radius: '8px', shadow: '4px 4px 0 #f472b6', spacing: '10px', font: 'Space Grotesk, sans-serif' }],
  ['Blueprint', { radius: '1px', shadow: '0 0 0 1px #38bdf8', spacing: '6px', font: 'ui-monospace, monospace' }],
  ['High Contrast', { radius: '0px', shadow: '0 0 0 2px currentColor', spacing: '8px', font: 'Arial, sans-serif' }],
  ['Quiet Luxury', { radius: '3px', shadow: '0 12px 35px rgba(41,37,36,.12)', spacing: '14px', font: 'DM Sans, system-ui, sans-serif' }],
  ['Techno', { radius: '4px', shadow: '0 0 18px rgba(34,211,238,.22)', spacing: '6px', font: 'Rajdhani, sans-serif' }],
  ['Paper', { radius: '2px', shadow: '0 2px 4px rgba(41,37,36,.12)', spacing: '10px', font: 'system-ui, sans-serif' }],
  ['Monochrome', { radius: '0px', shadow: '0 1px 0 #a3a3a3', spacing: '8px', font: 'Helvetica Neue, sans-serif' }],
  ['Accessible', { radius: '6px', shadow: '0 0 0 2px #0f172a', spacing: '10px', font: 'Atkinson Hyperlegible, system-ui, sans-serif' }],
  ['Glass Dark', { radius: '14px', shadow: '0 12px 32px rgba(0,0,0,.34)', spacing: '10px', font: 'Inter, system-ui, sans-serif' }],
  ['Studio', { radius: '8px', shadow: '0 6px 20px rgba(30,41,59,.18)', spacing: '8px', font: 'Inter, system-ui, sans-serif' }],
  ['Compact Mobile', { radius: '8px', shadow: '0 3px 12px rgba(15,23,42,.14)', spacing: '5px', font: 'system-ui, sans-serif' }],
  ['Signal', { radius: '3px', shadow: '0 0 0 1px #f97316', spacing: '6px', font: 'IBM Plex Sans, sans-serif' }],
].map(([name, recipe], index) => ({ id: `style-${String(index + 1).padStart(2, '0')}`, name, category: index < 8 ? 'Product' : index < 16 ? 'Editorial' : 'Special', recipe }));

const ASSET_NAMES = [
  'Arrow Up', 'Arrow Down', 'Arrow Left', 'Arrow Right', 'Chevron Up', 'Chevron Down', 'Chevron Left', 'Chevron Right',
  'Plus', 'Minus', 'Check', 'Close', 'Search', 'Settings', 'Menu', 'More', 'Home', 'User', 'Heart', 'Star', 'Bell',
  'Calendar', 'Clock', 'Mail', 'Download', 'Upload', 'External Link', 'Link', 'Lock', 'Unlock', 'Play', 'Pause', 'Stop',
  'Refresh', 'Filter', 'Grid', 'List', 'Eye', 'Eye Off', 'Edit', 'Trash', 'Copy', 'Code', 'Terminal', 'Folder', 'File',
  'Image', 'Video', 'Map Pin', 'Bolt', 'Database', 'Sparkle',
];
const ASSET_PATHS = [
  'M12 3v18M3 12h18', 'M12 21V3m0 0L5 10m7-7 7 7', 'M19 12H5m0 0 7-7M5 12l7 7', 'M5 12h14m0 0-7-7m7 7-7 7',
  'm6 9 6-6 6 6', 'm6 15 6 6 6-6', 'm15 6-6 6 6 6', 'm9 6 6 6-6 6', 'M12 5v14M5 12h14', 'M5 12h14',
  'm5 12 4 4L19 6', 'M6 6l12 12M18 6 6 18', 'm21 21-4.3-4.3m2.3-5.2a7.5 7.5 0 1 1-15 0 7.5 7.5 0 0 1 15 0',
  'M12 2v20M2 12h20M4.9 4.9l14.2 14.2M19.1 4.9 4.9 19.1', 'M4 6h16M4 12h16M4 18h16', 'M12 6h.01M12 12h.01M12 18h.01',
  'm3 11 9-8 9 8v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1z', 'M20 21a8 8 0 0 0-16 0M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8',
  'm12 3 2.8 5.7 6.2.9-4.5 4.4 1 6.2-5.5-3-5.5 3 1-6.2L2 9.6l6.2-.9z', 'M18 8a6 6 0 1 1-12 0c0 7 6 7 6 13 0-6 6-6 6-13',
  'M4 4h16v16H4z', 'M12 7v5l3 2', 'M4 5h16v14H4zM8 3v4m8-4v4', 'M4 5h16v14H4zM4 9h16',
  'M4 4h16v16H4zM8 8h8v8H8z', 'M12 3v12m0 0-5-5m5 5 5-5M5 21h14', 'M12 21V9m0 0-5 5m5-5 5 5M5 3h14',
  'M13 5H6a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-7z', 'M10 13a5 5 0 0 0 7.5.5l2-2a5 5 0 0 0-7.1-7.1l-1.1 1.1M14 11a5 5 0 0 0-7.5-.5l-2 2a5 5 0 0 0 7.1 7.1l1.1-1.1',
  'M8 2h8v4H8zM5 6h14v14H5z', 'M9 11V7a3 3 0 0 1 6 0v4M6 11h12v9H6z', 'M18 11V7a3 3 0 0 0-6-0v4M6 11h12v9H6z',
  'M5 12h14M12 5v14M5 5l14 14M19 5 5 19', 'M6 4h12v16H6zM9 8h6v8H9z', 'M7 5h10v14H7zM9 9h6v6H9z',
  'M4 4h16v16H4zM8 8h8v8H8z', 'M12 5v14M5 12h14', 'M12 3a9 9 0 1 0 9 9', 'M3 12a9 9 0 1 0 18 0',
  'M4 5h16M4 12h16M4 19h16', 'M4 5h16v14H4zM8 9h8v6H8z', 'M5 19 19 5M5 5l14 14', 'M4 4h16v16H4z',
  'M4 4h16v16H4zM8 8h8v8H8z', 'M5 5h14v14H5zM9 9h6v6H9z', 'M3 3h18v18H3z', 'M4 4h16v16H4z',
  'M12 3a9 9 0 1 0 9 9M12 7v5l3 2', 'M4 4h16v16H4zM7 7h10v10H7z', 'M12 2l3 7h7l-5.5 4.3 2 7-6.5-4-6.5 4 2-7L2 9h7z',
  'M4 4h16v16H4zM6 15l4-4 3 3 3-4 2 2', 'M4 4h16v16H4zM8 8h8v8H8z', 'M12 2l2.5 7.5H22l-6 4.3 2.3 7.2-6.3-4.4-6.3 4.4L8 13.8 2 9.5h7.5z',
];
export const BUILTIN_PALETTES = Object.freeze(PALETTE_SEEDS);
export const BUILTIN_STYLES = Object.freeze(STYLE_SEEDS);
export const BUILTIN_ASSETS = Object.freeze(ASSET_NAMES.map((name, index) => ({
  id: `asset-${String(index + 1).padStart(2, '0')}`,
  name,
  category: index < 16 ? 'Navigation' : index < 32 ? 'Actions' : index < 44 ? 'Editor' : 'Content',
  type: 'svg',
  viewBox: '0 0 24 24',
  svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${ASSET_PATHS[index] || ASSET_PATHS[index % ASSET_PATHS.length]}"/></svg>`,
})));

function clone(value) { return value == null ? value : JSON.parse(JSON.stringify(value)); }
function listFor(project, kind) {
  const key = kind === 'palette' ? 'palettes' : kind === 'style' ? 'styles' : 'assets';
  return [...(kind === 'palette' ? BUILTIN_PALETTES : kind === 'style' ? BUILTIN_STYLES : BUILTIN_ASSETS), ...(project.designCatalog?.custom?.[key] || [])];
}
export function ensureDesignLibrary(project) {
  project.designCatalog ??= {};
  project.designCatalog.version ??= 1;
  project.designCatalog.favorites ??= [];
  project.designCatalog.recent ??= [];
  project.designCatalog.custom ??= { palettes: [], styles: [], assets: [] };
  for (const key of ['palettes', 'styles', 'assets']) project.designCatalog.custom[key] ??= [];
  return project.designCatalog;
}
export function libraryEntries(project, kind, query = '') {
  ensureDesignLibrary(project); const q = String(query || '').trim().toLowerCase();
  return listFor(project, kind).filter(x => !q || `${x.name} ${x.category || ''} ${x.id}`.toLowerCase().includes(q));
}
export function libraryCategories(project, kind) {
  return [...new Set(libraryEntries(project, kind).map(x => x.category).filter(Boolean))].sort((a, b) => a.localeCompare(b));
}
export function libraryBrowserEntries(project, kind, { query = '', scope = 'all', category = '', sort = 'name' } = {}) {
  ensureDesignLibrary(project);
  const recent = new Map(project.designCatalog.recent.map((id, index) => [id, index]));
  let entries = libraryEntries(project, kind, query).filter(x => !category || x.category === category);
  if (scope === 'favorites') entries = entries.filter(x => isLibraryFavorite(project, x.id));
  if (scope === 'recent') entries = entries.filter(x => recent.has(x.id));
  return entries.sort((a, b) => {
    if (sort === 'recent') return (recent.get(a.id) ?? Number.MAX_SAFE_INTEGER) - (recent.get(b.id) ?? Number.MAX_SAFE_INTEGER);
    if (sort === 'category') return `${a.category || ''} ${a.name}`.localeCompare(`${b.category || ''} ${b.name}`);
    return String(a.name || '').localeCompare(String(b.name || ''));
  });
}
export function libraryCounts(project) { return { palettes: listFor(project, 'palette').length, styles: listFor(project, 'style').length, assets: listFor(project, 'asset').length }; }
export function isLibraryFavorite(project, id) { ensureDesignLibrary(project); return project.designCatalog.favorites.includes(id); }
export function toggleLibraryFavorite(project, id) { ensureDesignLibrary(project); const f = project.designCatalog.favorites, i = f.indexOf(id); if (i < 0) f.unshift(id); else f.splice(i, 1); return f.includes(id); }
export function markLibraryRecent(project, id) { ensureDesignLibrary(project); project.designCatalog.recent = [id, ...project.designCatalog.recent.filter(x => x !== id)].slice(0, 24); }
export function findLibraryEntry(project, kind, id) { return listFor(project, kind).find(x => x.id === id) || null; }
export function applyPaletteToProject(project, palette) {
  const p = typeof palette === 'string' ? findLibraryEntry(project, 'palette', palette) : palette; if (!p) return false;
  project.theme ??= { active: 'default', themes: {} }; project.theme.active ??= 'default'; project.theme.themes ??= {};
  project.theme.themes[project.theme.active] ??= { label: 'Default', tokens: {} };
  const tokens = project.theme.themes[project.theme.active].tokens ??= {};
  Object.assign(tokens, clone(p.tokens || {}));
  // Components use the --color-* tokens: map the palette roles onto them so applying a theme recolours the design.
  for (const [role, token] of Object.entries(PALETTE_ROLES)) if (p.tokens?.[role]) tokens[token] = p.tokens[role];
  markLibraryRecent(project, p.id); return true;
}
const PALETTE_ROLES = { canvas: 'color-bg', surface: 'color-surface', ink: 'color-text', primary: 'color-primary', accent: 'color-accent', muted: 'color-muted', border: 'color-border' };
export function applyStyleToNode(node, style) {
  const s = typeof style === 'string' ? null : style; if (!s || !node) return false;
  node.style ??= { base: {} }; node.style.base ??= {};
  const r = s.recipe || {}; Object.assign(node.style.base, { borderRadius: r.radius, boxShadow: r.shadow, '--library-spacing': r.spacing, fontFamily: r.font });
  node.design ??= {}; node.design.libraryRef = s.id; return true;
}
export function addLibraryAssetToProject(project, asset) {
  const a = typeof asset === 'string' ? findLibraryEntry(project, 'asset', asset) : asset; if (!a) return null;
  project.assets ??= []; const id = `project-${a.id}`; const existing = project.assets.find(x => x.libraryId === a.id); if (existing) return existing;
  const out = { id, libraryId: a.id, name: a.name, filename: `${a.id}.svg`, mime: 'image/svg+xml', size: a.svg.length, text: a.svg, dataUrl: `data:image/svg+xml,${encodeURIComponent(a.svg)}` }; project.assets.push(out); markLibraryRecent(project, a.id); return out;
}
export function exportDesignLibrary(project) { ensureDesignLibrary(project); return JSON.stringify({ version: 1, custom: clone(project.designCatalog.custom), favorites: clone(project.designCatalog.favorites), recent: clone(project.designCatalog.recent) }, null, 2); }
export function importDesignLibrary(project, payload) { const data = typeof payload === 'string' ? JSON.parse(payload) : payload; if (!data || typeof data !== 'object') throw new Error('Invalid design library JSON.'); const c = data.custom || data; ensureDesignLibrary(project); for (const key of ['palettes', 'styles', 'assets']) if (Array.isArray(c[key])) project.designCatalog.custom[key].push(...c[key].filter(x => x?.id && !listFor(project, key === 'palettes' ? 'palette' : key === 'styles' ? 'style' : 'asset').some(y => y.id === x.id))); project.designCatalog.favorites = [...new Set([...(data.favorites || []), ...project.designCatalog.favorites])]; return libraryCounts(project); }
