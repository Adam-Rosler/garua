// Collision shapes of the catalogue props (public/models/props_*/manifest.json), made from their real geometry by tools/phys/colliders.mjs: drums roll, chairs have legs, bottles are round.
import { loadGBin, type GBin } from '../core/gbin';
import type { PartX, ShapeX } from './shapes';

/** a manifest record (or anything with its `pack` and `model`), or just the id */
export type PropKey = string | { id?: string; pack?: string; model?: string; min?: ArrayLike<number>; max?: ArrayLike<number> };
type Ref = { type: 'ref'; ptr: number };
/** old → new size of a model that was replaced after its shape was made: p' = (p - a) * s + b per axis */ type Fit = { a: number[]; s: number[]; b: number[] };
export type PropShape = Extract<ShapeX, { type: 'ref' }> & { /** rolls: gets a little more spin damping by default */ round?: boolean; parts: number; /** weight of the displaced water against its own, where neither the material nor the size of the model tells it */ float?: number };
/** Weight of the displaced water against its own weight where neither the material nor the size of the model tells how a thing floats (first match counts): full bags are drawn plumper than they weigh, tyres and cones are heavier than water, racks and pots are closed boxes only for collisions, foam floats high, hulls are hollow, fruit lies just under the surface. */
const FLOAT: [RegExp, number][] = [
  [/cement|soil_bag|sandbag|planter|plant_|mirror|umbrella_patio|car_covered|punching|armor|water_cooler|whiteboard/, .8], [/(^|:)tire(_stack)?$|traffic_cone/, .87],
  [/rack_steel|blinds|stove|generator|range_hood|mailbox|trash_can|pot_brass|jug_metal|goblet|cat_bowl|vase_brass|pencil_cup|spectacles|magnifier|can_rusted|clock_alarm|bunsen|table_industrial|microwave|printer|pc_tower|laptop|walkman|hand_dryer|router|cassette|intercom|pos_terminal|exit_sign|ceiling_panel|emoliente_cup/, .4],
  [/lifebuoy|life_jacket|surfboard(_[bc])?$/, 9], [/rowboat|fishing_boat|barrel_win|barrel_wood|tub_wood|barrier_water|tote_lidded/, 5], [/trash_bag|mannequin|gas_cylinder_b|thermos_b/, 2.6], [/fridge/, 2.2], [/tv_crt/, 1.5], [/trunk_/, 1.2],
  [/apple|(^|:|_)pears?(_|$)|lemon|(^|:|_)limes?(_|$)|banana|avocado|kiwi|onion|pomegranate|lychee|potato|ginger/, 1.07], [/crate_plastic|frisbee|(^|:)rug/, 1.12], [/crate_|pallet|ottoman/, 1.9], [/(^|:)bun_|croissant|bread|cake|(^|:)churro$/, 3],
];
const Q: Record<number, [number, number, number, number]> = { 0: [0, 0, -Math.SQRT1_2, Math.SQRT1_2], 2: [Math.SQRT1_2, 0, 0, Math.SQRT1_2] }; // cylinder axis Y → X, Z
const rolls = (p: PartX[]) => p.length === 1 && (p[0].shape.type === 'cylinder' || p[0].shape.type === 'sphere');

export class PropShapes {
  private at = new Map<string, number>(); private g: GBin | null = null; private done = new Map<string, PropShape>();
  private fits = new Map<number, Fit | null | 0>(); /** props whose shape was stretched to the new size of their model, and props that are another thing now (manifest collider is used): run tools/phys/colliders.mjs */ readonly changed: string[] = [];
  constructor(private make: (s: ShapeX) => Ref) { }
  async load() { try { this.use(await loadGBin('data/phys/props.gbin', 4)); } catch (e: any) { console.warn('[physics] no prop shapes, manifest colliders are used', e?.message ?? e); } }
  use(g: GBin) { this.g = g; const { ids, keys } = g.meta; for (let i = 0; i < ids.length; i++) { this.at.set(ids[i], i); this.at.set(keys[i], i); } }
  get size() { return this.g ? this.g.meta.ids.length as number : 0; } get built() { return this.done.size; }
  private index(k: PropKey): number { if (typeof k !== 'string') { if (k.pack && k.model) { const i = this.at.get(k.pack.replace(/^models\//, '').replace(/\.gmdl$/, '') + '#' + k.model); if (i !== undefined) return i; } k = k.id ?? ''; } return this.at.get(k) ?? this.at.get('ph:' + k) ?? -1; }
  /** 0 = the model is the one the shape was made from, null = it has become something else */
  private fit(i: number, k: PropKey): Fit | null | 0 {
    const old = this.fits.get(i); if (old !== undefined) return old; const B = this.g!.arr.box; if (typeof k === 'string' || !k.min || !k.max || !B) return 0; const a = [], b = [], s = []; let off = 0, size = 0, same = true;
    for (let q = 0; q < 3; q++) { const lo = B[i * 6 + q], hi = B[i * 6 + 3 + q], l = k.min[q], h = k.max[q], d = hi - lo, r = d > .02 && h - l > .005 ? (h - l) / d : 1; off = Math.max(off, Math.abs(lo - l), Math.abs(hi - h)); size = Math.max(size, d); a.push(lo); b.push(l); s.push(r); if (r < .55 || r > 1.8) same = false; }
    const f = !(off > .008 + size * .015) ? 0 : same ? { a, s, b } : null; this.fits.set(i, f); if (f !== 0) { const id = this.g!.meta.ids[i]; this.changed.push(id); if (this.changed.length === 1) console.warn(`[physics] the model of ${id} has another size than its collision shape (${f ? 'shape stretched' : 'manifest collider used'}); node tools/phys/colliders.mjs makes new shapes`); } return f;
  }
  /** convex parts in the space of the model (origin = origin of the model). mirror: for models that are drawn mirrored at x = 0 */
  describe(k: PropKey, scale = 1, mirror = false): PartX[] | null { const i = this.index(k); if (i < 0 || !this.g) return null; const f = this.fit(i, k); return f === null ? null : this.parts(i, scale, mirror, f); }
  private parts(i: number, scale: number, mirror: boolean, fit: Fit | 0 = 0): PartX[] {
    const { start, part, num, pts } = this.g!.arr, m = scale / 2000, f = mirror ? -m : m, out: PartX[] = [], S = fit ? fit.s : [1, 1, 1], at = fit ? (v: number, q: number) => ((v / 2000 - fit.a[q]) * fit.s[q] + fit.b[q]) * (q || !mirror ? scale : -scale) : (v: number, q: number) => v * (q ? m : f);
    for (let p = start[i]; p < start[i + 1]; p++) {
      const t = part[p * 3], a = part[p * 3 + 1], n = part[p * 3 + 2], o = p * 6, pos = [at(num[o], 0), at(num[o + 1], 1), at(num[o + 2], 2)];
      if (t === 3) { const l: number[] = new Array(n * 3); for (let q = 0; q < n * 3; q++) l[q] = at(pts[a * 3 + q], q % 3); out.push({ shape: { type: 'hull', pts: l } }); }
      else if (t === 0) out.push({ shape: { type: 'box', half: [num[o + 3] * m * S[0], num[o + 4] * m * S[1], num[o + 5] * m * S[2]] }, pos }); else if (t === 1) out.push({ shape: { type: 'sphere', r: num[o + 3] * m * (S[0] + S[1] + S[2]) / 3 }, pos }); else out.push({ shape: { type: 'cylinder', r: num[o + 3] * m * (S[(a + 1) % 3] + S[(a + 2) % 3]) / 2, h: num[o + 4] * m * S[a] }, pos, quat: Q[a] });
    } return out;
  }
  /** ready-made shape for add(): the body origin is the origin of the model, so no instOffset is needed. null = unknown prop or data not there */
  get(k: PropKey, scale = 1, mirror = false): PropShape | null {
    const i = this.index(k); if (i < 0 || !this.g) return null; const f = this.fit(i, k); if (f === null) return null; const s = Math.round(scale * 100) / 100, key = i + (f ? '~' : '') + (mirror ? 'm' : '/') + s, old = this.done.get(key); if (old) return old;
    if (s !== 1) { const b = this.get(k, 1, mirror)!; return this.keep(key, this.make({ type: 'scaled', scale: [s, s, s], shape: b }), !!b.round, b.parts, i); }
    const p = this.parts(i, 1, mirror, f); return this.keep(key, this.make({ type: 'compound', parts: p }), rolls(p), p.length, i);
  }
  private keep(key: string, r: Ref, round: boolean, parts: number, i: number): PropShape { const v: PropShape = { type: 'ref', ptr: r.ptr, round, parts }, k = FLOAT.find(f => f[0].test(this.g!.meta.ids[i])); if (k) v.float = k[1]; this.done.set(key, v); return v; }
  /** builds all of them in the worker, a handful at a time, so that a hydrant that comes into view for the first time does not cost 5 ms (0.05 ms each on the main thread, 7 MB for everything) */
  async warm(cook: (l: ShapeX[]) => Promise<(Ref | null)[]>, free: (r: Ref) => void, batch = 8) {
    for (let a = 0; a < this.size; a += batch) {
      const l: number[] = []; for (let i = a; i < Math.min(this.size, a + batch); i++) if (!this.done.has(i + '/1')) l.push(i); if (!l.length) continue; const P = l.map(i => this.parts(i, 1, false));
      const R = await cook(P.map(parts => ({ type: 'compound', parts }))); l.forEach((i, j) => { const r = R[j], key = i + '/1'; if (!r) return; if (this.done.has(key)) free(r); else this.keep(key, r, rolls(P[j]), P[j].length, i); });
    }
  }
}
