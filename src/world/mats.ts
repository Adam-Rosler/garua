/** Material ids by name, usable on the main thread and inside workers (after shareMats). */
let T: { ids: Record<string, number>; cls: string[]; metres: number[] } = (globalThis as any).__GMATS ?? { ids: {}, cls: [], metres: [] };
export function setMatTable(t: typeof T) { T = t; (globalThis as any).__GMATS = t; }
/** world material id by name (docs/specs/textures.md names, or any name defined with gfx.mats.define) */
export function mat(name: string): number { const i = T.ids[name]; if (i === undefined) { if (!warned.has(name)) { warned.add(name); console.warn('[mat] missing', name); } return 0; } return i; } const warned = new Set<string>();
export const hasMat = (name: string) => T.ids[name] !== undefined; export const matClass = (id: number) => (T.cls[id] ?? 'opaque') as 'opaque' | 'masked' | 'foliage' | 'glass' | 'decal';
/** call after defining new shared materials so workers can refer to them */
export async function shareMats(ctx: { gfx: any; jobs: any }) { const M = ctx.gfx.mats; const t = { ids: {} as Record<string, number>, cls: [] as string[], metres: [] as number[] }; M.defs.forEach((d: any, i: number) => { t.ids[d.name] = i; t.cls[i] = M.cls(i); t.metres[i] = d.metres ?? 1; }); setMatTable(t); await ctx.jobs.broadcast('mats.set', t); }
