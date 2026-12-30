import { PARKING } from './parking';
import type { Ctx } from '../../core/types'; import type { ModelHandle } from '../../gfx/scene'; import { MF, type MatDef } from '../../gfx/materials'; import { loadGBin, tryJSON, type GBin } from '../../core/gbin'; import { firstPacks, litePlants, packWith, quietly } from '../../core/firstpack'; import { CLOTH, clothDef, type ClothDef } from './cloth'; import { NIGHTLIT, TALL } from './poles';
/** Model library of street furniture and vegetation: manifest entry + GPU handles per id. Packs are loaded on demand. */
export interface Variant { h: ModelHandle; /** movable or switchable parts (signal lenses): own instances */ nodes: { name: string; h: ModelHandle; t: number[] }[] }
export interface PropDef { id: string; kind: 'prop' | 'tree'; m: any; variants: Variant[]; ready: boolean; /** metres */ size: number[]; radius: number; /** its flag, drawn by cloth.ts */ cloth?: ClothDef | null }
export const VEG = new Set(['ficus', 'ficus_topiary', 'molle_costeno', 'tipa', 'jacaranda', 'ponciana', 'palm_phoenix', 'palm_washingtonia', 'palm_royal', 'araucaria', 'eucalyptus', 'cypress', 'olive', 'ceibo', 'grevillea', 'tecoma', 'bougainvillea', 'hibiscus', 'geranium_bed', 'alternanthera', 'salvia_red', 'hedge', 'agave', 'banana', 'papyrus', 'shrub_a', 'shrub_b', 'young_tree', 'ivy_wall', 'iceplant_mat', 'reed_cliff', 'grass_clump_a', 'grass_clump_b', 'grass_clump_c', 'grass_blade_patch', 'flower_patch_a', 'flower_patch_b', 'weeds', 'fallen_leaves', 'potted_a', 'potted_b', 'potted_c', 'potted_d']);
/** tall enough to matter on the skyline: always resident for the whole district */
export const TREES = new Set(['ficus', 'molle_costeno', 'tipa', 'jacaranda', 'ponciana', 'palm_phoenix', 'palm_washingtonia', 'palm_royal', 'araucaria', 'eucalyptus', 'cypress', 'olive', 'ceibo', 'grevillea', 'tecoma', 'young_tree', 'banana']);
/** luminance of glowing parts: the packs store relative values, the renderer wants nits */
const GLOW: [RegExp, number][] = [[/em_(red|green|amber|walk|dont)$/, 1000], [/em_led/, 500], [/em_(screen|display|ads|sign)/, 230], [/em_flame/, 800], [/em_/, 900]];
export class PropLib {
  man = new Map<string, any>(); defs = new Map<string, PropDef>(); private static readonly packs = new Map<string, ReturnType<typeof loadGBin>>(); ok = false; vegMan: any = null; /** farthest distance of tree meshes (scale 1); pictures take over there */ meshDist = 230; /** farthest distance of lamp posts, poles and masts; strokes take over there (lines.ts) */ tallDist = 300;
  constructor(private ctx: Ctx) { }
  async load() { void firstPacks(); const [a, b, v] = await Promise.all([tryJSON<any>('models/props_ph/manifest.json'), tryJSON<any>('models/props_custom/manifest.json'), tryJSON<any>('models/veg/manifest.json')]); for (const m of [a, b]) for (const e of (Array.isArray(m) ? m : m?.models ?? [])) this.man.set(e.id, e); this.vegMan = v; for (const e of (Array.isArray(v) ? v : v?.species ?? v?.models ?? [])) this.man.set('veg:' + e.id, e); this.ok = true; }
  has(id: string) { return VEG.has(id) || this.man.has(id); }
  def(id: string): PropDef | null { let d = this.defs.get(id); if (d) return d; const tree = VEG.has(id), m = tree ? this.man.get('veg:' + id) ?? { id } : this.man.get(id); if (!m) return null; d = { id, kind: tree ? 'tree' : 'prop', m, variants: [], ready: false, size: m.size ?? [1, 1, 1], radius: m.size ? Math.hypot(m.size[0], m.size[2]) / 2 : .5 }; this.defs.set(id, d); return d; }
  /** makes sure the models of these ids are on the GPU */
  async need(ids: string[]) { await Promise.all(ids.map(id => this.model(id).catch(e => console.warn('[world] model', id, e?.message ?? e)))); }
  /** While one is playing, new shapes are put in a few per picture (6 ms, then a breath): packs that arrive together would otherwise stop the picture. Before that at once, nobody is watching yet. */
  private static line: Promise<unknown> = Promise.resolve(); private static spent = 0;
  private pace<T>(put: () => T): Promise<T> {
    if (!(this.ctx as any).opened) return Promise.resolve(put());
    const r = PropLib.line.then(() => { const t = performance.now(); try { return put(); } finally { PropLib.spent += performance.now() - t; } });
    const rest = () => { if (PropLib.spent < 6) return; PropLib.spent = 0; return new Promise<void>(r => setTimeout(r, 16)); }; PropLib.line = r.then(rest, rest); return r;
  }
  private async model(id: string) {
    const d = this.def(id); if (!d || d.ready) return;
    if (d.kind === 'tree') { const lite = await litePlants(this.ctx).then(l => l.includes(id)), g = await this.pack(`models/${lite ? 'first/' : ''}veg/${id}.gmdl`).catch(e => { if (!lite) throw e; return this.pack(`models/veg/${id}.gmdl`); }); await this.pace(() => { if (d.ready) return; this.plant(g, id, d); if (g.meta.lite) this.fuller(id, d); d.ready = d.variants.length > 0; }); }
    else { const g = await this.part(d.m.pack, d.m.model); await this.pace(() => { if (!d.ready) this.furniture(g, id, d); }); }
    if (!d.ready && id !== PARKING) console.warn('[world] model without geometry', id);
  }
  private furniture(g: GBin, id: string, d: PropDef) {
    const S = this.ctx.gfx.scene, mm = g.meta.models.find((m: any) => m.name === d.m.model); if (!mm) throw new Error('no model ' + d.m.model); if (CLOTH[id]) d.cloth = clothDef(g, mm, id); // Never fall back to a fused model with its arm permanently across a lane.
      // The packed node table also works with older manifests lacking nodes.
      if (id===PARKING && !mm.nodes?.some((n: any) => n.name==='arm')) return;
      const per = id===PARKING || !!d.m.nodes?.length && (/^(traffic_light|ped_signal|windsock)/.test(id) || !!d.cloth); const L = d.m.lods ?? mm.lods, sz = Math.hypot(...(d.size as [number, number, number])), night = NIGHTLIT.test(id);
      const tall = TALL.test(id), dist = () => L.map((l: any, i: number) => tall ? i === L.length - 1 ? this.tallDist : Math.min(this.tallDist, l.maxDist ?? 60) : i === L.length - 1 ? Math.max((L[i - 1]?.maxDist ?? 10) * 1.6, sz < 1.3 ? sz * 75 : sz * 105) : l.maxDist ?? 20 * (i + 1)); const h = S.loadPack(g, { prefix: per ? 'n:' : 'p:', perNode: per, dist, only: new Set([d.m.model]), matPatch: (m: MatDef) => { if (/em_/.test(m.name) && m.emissive) for (const [r, k] of GLOW) if (r.test(m.name.replace(/#\d+$/, ''))) { m.emissive = m.emissive.map(v => v * k); break; } if (/\bem_|^em_/.test(m.name) && night && !/em_(display|screen|beacon)/.test(m.name)) m.flags = (m.flags ?? 0) | MF.NIGHT; } });
      if (id===PARKING && (!h[d.m.model+'/root'] || !h[d.m.model+'/arm'])) return;
      if (per) { const keys = Object.keys(h).filter(k => k.startsWith(d.m.model + '/')); const root = keys.find(k => /\/root$/.test(k)) ?? keys[0]; d.variants.push({ h: h[root], nodes: keys.filter(k => k !== root && !(d.cloth && k.endsWith('/' + CLOTH[id].node))).map(k => { const n = h[k].meta?.node; return { name: k.split('/').pop()!, h: h[k], t: n?.t ?? [0, 0, 0] }; }) }); } else { const k = Object.keys(h)[0]; if (k) d.variants.push({ h: h[k], nodes: [] }); }
    d.ready = d.variants.length > 0;
  }
  private shape(g: GBin, id: string, d: PropDef, only?: Set<string>) {
    const S = this.ctx.gfx.scene, big = TREES.has(id); return S.loadPack(g, { prefix: 'v:', only, dist: (m: any) => { const L = m.lods, sz = Math.hypot(m.bounds.max[0] - m.bounds.min[0], m.bounds.max[1] - m.bounds.min[1]); if (d.m.impostor) { const e = Math.min(this.meshDist, L[Math.min(2, L.length - 1)].maxDist); return L.map((l: any, i: number) => i > 1 ? e : Math.min(e, l.maxDist)); } if (id === 'iceplant_mat') return L.map((l: any, i: number) => i === L.length - 1 ? 74 : l.maxDist); /* farther away the cliff itself is green (tone.wgsl) */ return L.map((l: any, i: number) => l.maxDist ?? (i === L.length - 1 ? (big ? 1400 : Math.max(60, sz * 55)) : big ? [24, 60, 130, 1400][i] : [9, 26, 60, 140][i] * Math.max(.7, Math.min(2.2, sz / 2)))); }, matPatch: (m: any) => { if (m.veg === 'bark' && m.shading === 'foliage') m.transmission = 0; } });
  }
  private plant(g: GBin, id: string, d: PropDef) {
    const h = this.shape(g, id, d), names = g.meta.models.map((m: any) => m.name).filter((n: string) => h[n]); for (const n of names) { const mm = g.meta.models.find((m: any) => m.name === n); d.variants.push({ h: h[n], nodes: [] }); if (!d.m.meta) { d.m = { ...d.m, meta: mm.meta }; d.size = mm.bounds.max.map((v: number, a: number) => v - mm.bounds.min[a]); d.radius = mm.meta?.crownRadius ?? d.size[0] / 2; } }
  }
  /** The nearest shape of a plant that stands too far from the first street to show it follows once one is playing. */
  private fuller(id: string, d: PropDef) {
    // the ones a few steps away before the far city, the others after it
    void firstPacks().then(f => quietly(this.ctx, f.plants.indexOf(id) < 10 ? 15 : 25, id, async () => { const g = await this.pack(`models/veg/${id}.gmdl`); for (const m of g.meta.models) { if (!d.variants.some(v => v.h.lite)) return; await this.pace(() => this.shape(g, id, d, new Set([m.name]))); } })).catch(e => console.error('[world] plant', id, e));
  }
  /** the pack with this model: the small one of the first street if it has it and the whole pack is not there anyway */
  private async part(p: string, model: string) { if (PropLib.packs.has(p)) return this.pack(p); const f = await packWith(p, [model]); return f === p || PropLib.packs.has(p) ? this.pack(p) : this.pack(f).catch(() => this.pack(p)); }
  // Furniture, yards and traffic use independent GPU bindings but can
  // decode one immutable model pack. Evict failures so a retry can succeed.
  private pack(p: string) {
    const pending = PropLib.packs.get(p);
    if (pending) return pending;
    const request = loadGBin(p, 30);
    PropLib.packs.set(p, request);
    const evict = () => { if (PropLib.packs.get(p) === request) PropLib.packs.delete(p); };
    void request.then(() => setTimeout(evict, 20000), evict);
    return request;
  }
}
