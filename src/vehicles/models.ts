// Model library: data sheets, meshes, material tables (one per livery), collision shapes. Everything heavy happens in the worker (mesh.jobs.ts).
import { loadJSON } from '../core/gbin';
import type { Ctx } from '../core/types';
import { PS } from '../core/types';
import type { GMesh, Look, VehicleRenderer } from './render';
import type { MeshData } from './mesh';
import { KIND, kindOf } from './mesh';
import type { Spec } from './types';
import { CATALOG, VARIANT_OF } from './catalog';
import { normalise, clearance } from './spec';
import { rigOf, type Rig } from './art';
import { lidOf } from './shell';
import { gearKey } from './gear';
/** ids whose model files exist (list made by the bundler, so nothing is requested in vain) */
const FILES = new Set(Object.keys(import.meta.glob('../../public/models/vehicles/*.json')).map(k => k.replace(/^.*\/|\.json$/g, '')));
export const has = (id: string) => FILES.has(id);
/** which model stands in for one that does not exist (yet) */
const STAND: Record<string, string[]> = { moto: ['moto_125', 'moto_400'], scooter: ['scooter_e'], bicycle: ['bicycle'], heli: ['news_heli', 'police_heli'], jetski: ['jetski'], boat: ['rowboat_motor'], bus: ['bus_costanero', 'minibus', 'van_rutero'], truck: ['truck_carguero', 'garbage_truck', 'delivery_van'], minibus: ['minibus', 'van_rutero', 'delivery_van'], van: ['van_rutero', 'delivery_van', 'ambulance'] };
export interface Model { id: string; spec: Spec; mesh: GMesh | null; rig: Rig | null; looks: Look[]; /** weights of the liveries */ weights: number[]; state: 'none' | 'loading' | 'ready' | 'failed'; promise: Promise<Model> | null; /** undamaged collision shape */ shape: { type: 'ref'; ptr: number } | null; /** hull points per cell */ cells: number[][]; sets: { set: string; mpr: number; mat: number }[]; last: number; cal: any; /** the mesh belongs to another id */ borrowed: string | null; file: string; wheelR: number }
/** FNV-1a */ const hash = (s: string) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(36); };

export class Models {
  specs = new Map<string, Spec>(); map = new Map<string, Model>(); /** called once per model when mesh and shapes are there */ onReady: ((m: Model) => void)[] = []; private json = new Map<string, any>(); private busy = 0; private queue: { m: Model; pr: number }[] = []; private texT = 0;
  constructor(private ctx: Ctx, private R: VehicleRenderer) { for (const id of new Set([...Object.keys(CATALOG), ...Object.keys(VARIANT_OF), ...FILES])) this.specs.set(id, normalise(id, id === 'taxi_lucero' ? {paints:[
      {name:'blanco_taxi',rgb:[.7913,.7913,.7454],weight:18,metallic:0,es:'Blanco taxi',en:'Taxi white'},
      {name:'amarillo_taxi',rgb:[.7605,.3813,.0065],weight:82,metallic:0,es:'Amarillo taxi',en:'Taxi yellow'},
    ]} : null)); }
  /** Defer the occasional small taxi until a real instance needs it.
   * The catalog already has seating capacity, track and dimensions. */
  async sheets() { await Promise.all([...FILES].filter(id => id !== 'taxi_lucero').map(async id => { try { const j = await loadJSON('models/vehicles/' + id + '.json', 6); this.json.set(id, j); this.put(id, normalise(id, j)); } catch (e: any) { console.warn('[vehicles] data sheet of', id, e?.message ?? e); } })); for (const [v, b] of Object.entries(VARIANT_OF)) if (!FILES.has(v) && this.json.has(b)) this.put(v, normalise(v, this.json.get(b))); }
  /** keeps the identity of the object: vehicles hold on to it */
  private put(id: string, s: Spec) { const o = this.specs.get(id); if (o) Object.assign(o, s); else this.specs.set(id, s); }
  /** the file that shows this id */
  private fileOf(id: string): string | null { if (FILES.has(id)) return id; const b = VARIANT_OF[id]; if (b && FILES.has(b)) return b; const s = this.specs.get(id); if (!s) return null; for (const k of STAND[s.cls] ?? STAND[s.type] ?? []) if (FILES.has(k)) return k; if (['moto', 'scooter', 'bicycle', 'heli', 'jetski', 'boat', 'glider'].includes(s.cls)) return null; let best: string | null = null, bd = 1e9; for (const f of FILES) { const q = this.specs.get(f)!; if (q.type !== 'car') continue; const d = Math.abs(q.dims[2] - s.dims[2]) + Math.abs(q.dims[1] - s.dims[1]) * 3 + (q.cls === s.cls ? 0 : .6); if (d < bd) { bd = d; best = f; } } return best; }
  /** key of the model for an id and the variant asked for: one with a superstructure is a model of its own (gear.ts) */
  key(id: string, variant?: string) { return gearKey(id, variant); }
  get(id: string): Model { let m = this.map.get(id); if (!m) { const base = id.split('+')[0], f = base !== id ? id : this.fileOf(id); let spec = this.specs.get(base); if (spec && base !== id) spec = { ...spec }; if (!spec) { console.warn('[vehicles] unknown vehicle id', id); spec = normalise(id, null); this.specs.set(id, spec); } m = { id, spec, mesh: null, rig: null, looks: [], weights: [], state: 'none', promise: null, shape: null, cells: [], sets: [], last: 0, cal: null, borrowed: f && f !== id ? f : null, file: f ?? '', wheelR: spec.wheels[0]?.r ?? .3 }; this.map.set(id, m); } return m; }
  load(id: string, priority = 3): Promise<Model> { const m = this.get(id); if (m.promise) { const q = this.queue.find(x => x.m === m); if (q && q.pr < priority) q.pr = priority; return m.promise; } m.state = 'loading'; let done!: (m: Model) => void; m.promise = new Promise(r => done = r); (m as any).done = done; this.queue.push({ m, pr: priority }); this.pump(); return m.promise; }
  /** the title is still loading: only what somebody waits for (7 and more) is fetched */ get calm() { return this.quiet; } set calm(v: boolean) { this.quiet = v; if (!v) this.pump(); } private quiet = false;
  private pump() { while (this.busy < 3 && this.queue.length) { this.queue.sort((a, b) => b.pr - a.pr); if (this.quiet && this.queue[0].pr < 7) return; const { m, pr } = this.queue.shift()!; this.busy++; this.run(m, pr).catch(e => { console.error('[vehicles] model ' + m.id, e); m.state = 'failed'; }).finally(() => { this.busy--; (m as any).done(m); this.pump(); }); } }
  private async run(m: Model, pr: number) {
    if (m.id === 'taxi_lucero' && !this.json.has(m.id) && FILES.has(m.id)) {
      this.json.set(m.id, await loadJSON('models/vehicles/' + m.id + '.json', pr));
    }
    const [id, gear] = m.id.split('+'), own = FILES.has(id), base = VARIANT_OF[id]; const json = this.json.get(id) ?? (base ? this.json.get(base) : null) ?? null; const shared = m.file && m.file !== m.id ? await this.load(m.file, pr) : null;
    const r = await this.ctx.jobs.run<any>('vehicles.load', { id, gear, json, gmdl: own ? [`models/vehicles/${id}.gmdl`] : [], calibrate: true }, { priority: pr }); if (gear) Object.assign(m.spec, r.spec); else { this.put(id, r.spec); m.spec = this.specs.get(id)!; } m.cal = r.cal; m.wheelR = m.spec.wheels[0]?.r ?? .3;
    if (own && !r.mesh) console.warn('[vehicles] mesh of', m.id, r.err); const d: MeshData | null = r.mesh; if (d) { m.mesh = this.R.addMesh(m.id, d); m.cells = d.cells; } else if (shared?.mesh) { m.mesh = shared.mesh; m.cells = shared.cells; }
    if (m.mesh && m.spec.column) { const p = m.mesh.data.parts.find(q => /^steering_wheel/.test(q.name)), c = m.spec.column; if (p && p.max[0] - p.min[0] > .24) { const H = p.hull; let a = 0, b = 0; for (let i = 0; i < H.length; i += 3) { if (H[i] < H[a]) a = i; if (H[i] > H[b]) b = i; } /* the outermost points on both sides lie on the rim at the height of its centre */ c.radius = (H[b] - H[a]) / 2 - .015; c.pos = [0, 1, 2].map(k => (H[a + k] + H[b + k]) / 2); } }
    if (m.mesh) { m.rig = rigOf(m.mesh, m.spec); this.materials(m); } this.collision(m); m.state = 'ready'; for (const f of this.onReady) f(m); }
  private materials(m: Model) {
    const M = this.ctx.gfx.mats, mesh = m.mesh!, mats = mesh.data.mats, s = m.spec; const zs = s.wheels.map(w => w.pos[2]); const ex = { zf: Math.max(...zs, 0), zr: Math.min(...zs, 0), wipers: this.wipers(m), lids: [lidOf(mesh.data, 0), lidOf(mesh.data, 1)].flatMap(l => l ? [l.z0, l.z1, /* two widths in one number */ Math.round(l.w0 * 1000) + Math.min(.999, l.w1)] : [0, 0, 0]) };
    const liv = s.liveries.length ? s.liveries : [{ name: '', set: '', weight: 1 }]; m.weights = liv.map(l => l.weight); const seen = new Map<string, { set: string; mpr: number; mat: number }>();
    liv.forEach((l, k) => { const ids = mats.map((d, i) => { const kind = kindOf(d.name, d.set); const x = { ...d }; if (kind === KIND.livery && l.set) x.set = l.set; if (/^leather/.test(d.name)) x.roughness = Math.max(x.roughness ?? 1, .68); delete x.asset; if (x.set && !/^tex\//.test(x.set)) x.set = 'tex/vehicles/' + x.set; const key = 'veh/' + hash(JSON.stringify([x.name, x.set, x.baseColor, x.roughness, x.metalness, x.normalScale, x.clearcoat, x.transmission, x.emissive, x.shading, x.alphaMode, x.metres, x.tintable])); x.name = key; const id = M.define(x); M.use(id, k ? -1 : 0); if (x.set) { const o = seen.get(x.set); const mpr = (mesh.data.mpr[i] || 1) * (x.metres ? 1 / x.metres : 1); if (!o || o.mpr < mpr) seen.set(x.set, { set: x.set, mpr, mat: id }); } return id; }); const look = this.R.addLook(mesh, m.id + '#' + k + (m.borrowed ? '@' + m.borrowed : ''), ids, ex); if (look) m.looks.push(look); });
    m.sets = [...seen.values()]; }
  /** pivot and reach of the front wipers for the swept area on the screen */
  private wipers(m: Model): number[][] { const P = m.mesh!.data.parts, out: number[][] = []; for (const p of P) if (/^wiper/.test(p.name) && !/rear|_b$|_rear/.test(p.name) && p.pos[2] > 0) { const l = Math.hypot(Math.max(p.max[0] - p.pos[0], p.pos[0] - p.min[0]), p.max[1] - p.pos[1], p.max[2] - p.pos[2]); if (l > .2 && l < 1.6) out.push([p.pos[0], p.pos[1], p.pos[2], l]); } return out.slice(0, 2); }
  /** hulls in vehicle space around the wanted centre of mass */
  hulls(m: Model): number[][] { if (m.cells.length) return m.cells; const s = m.spec, clr = clearance(s, m.wheelR); const h = s.hulls.map(p => p.map((v, i) => i % 3 === 1 ? Math.max(clr, v) : v)).filter(p => p.length >= 12); if (h.length) return h; const w = s.dims[0] / 2, l = s.dims[2] / 2, top = s.dims[1]; const box = (x: number, y0: number, y1: number, z0: number, z1: number) => { const o: number[] = []; for (const a of [-x, x]) for (const b of [y0, y1]) for (const c of [z0, z1]) o.push(a, b, c); return o; }; return s.bike ? [box(w * .5, clr, top * .85, -l * .9, l * .9)] : [box(w, clr, top * .55, -l, l), box(w * .85, top * .5, top, -l * .75, l * .35)]; }
  shapeOf(m: { spec: Spec }, hulls: ArrayLike<number>[], P: any): { type: 'ref'; ptr: number } | null {
    const inner = P.makeShape({ type: 'compound', parts: hulls.map(h => ({ shape: { type: 'hull', pts: h }, surface: PS.metal })) }); if (!inner.ptr) return null; const c = P.shapeInfo(inner).com, g = m.spec.cg; const s = P.makeShape({ type: 'com', offset: [g[0] - c[0], g[1] - c[1], g[2] - c[2]], shape: inner }); P.freeShape(inner); return s.ptr ? s : null; }
  private collision(m: Model) { const P: any = this.ctx.physics; if (!P?.n || m.shape) return; m.shape = this.shapeOf(m, this.hulls(m), P); }
  ensureShape(m: Model) { if (!m.shape) this.collision(m); return m.shape; }
  /** texture detail follows the nearest vehicle that shows a look */
  streaming(dt: number, near: Map<number, number>) { this.texT -= dt; if (this.texT > 0) return; this.texT = .3; const g = this.ctx.gfx as any, K = (g.t?.outH ?? g.height ?? this.ctx.canvas.height ?? 1080) / (2 * Math.tan((this.ctx.view.fov ?? 1) / 2)); const T = this.ctx.gfx.tex; const want = new Map<string, number>(); for (const m of this.map.values()) { if (!m.mesh) continue; let d = 1e9; for (const l of m.looks) d = Math.min(d, near.get(l.id) ?? 1e9); if (d > 400) continue; for (const s of m.sets) { const w = K / Math.max(.6, d) * s.mpr; if (w > (want.get(s.set) ?? 0)) want.set(s.set, w); } } for (const m of this.map.values()) for (const s of m.sets) { const t = T.sets.get(s.set); if (!t) continue; t.min = want.get(s.set) ?? 0; if (t.min > 0) { t.last = T.frame; if (t.state === 'none') T.request(s.set); } } }
}
