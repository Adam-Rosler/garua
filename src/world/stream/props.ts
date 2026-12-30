import { propIndex, savedProps } from './prop-keys';
import type { Contact, Ctx, Damage, Entity, Shape, V3Like } from '../../core/types'; import { LAYER } from '../../core/types'; import type { LightHandle } from '../../gfx/lights'; import { loadGBin } from '../../core/gbin'; import { h2, NT, NTX, TILE, TX0, TZ0, tidx } from './grid'; import { PropLib, TREES, type PropDef } from './proplib'; import type { Layer, Streamer, Tile } from './stream'; import type { Slicer } from './slicer';
import { PS } from '../../core/types';
import { PARKING, ParkingArm, parkingSupports } from './parking';
import type { Variant } from './proplib';
const MATPS: Record<string, number> = { wood: PS.wood, metal: PS.metal, glass: PS.glass, plastic: PS.plastic, stone: PS.concrete, ceramic: PS.ceramic, fabric: PS.fabric, organic: PS.foliage, paper: PS.wood, electronic: PS.metal };
const UP0 = [0, 0, 0]; export const yawQ = (y: number): number[] => [0, Math.sin(y / 2), 0, Math.cos(y / 2)];
/** large and rare: resident for the whole district. (Lamp posts, poles and masts have a thin stand-in beyond the reach of their models, see lines.ts) */
const TALL = new Set(['billboard_street', 'lifeguard_tower', 'ph:lighthouse', 'antenna_cell']);
/** One placed object. Created on demand, stays the same object while the tile is resident. */
export class PropRef implements Entity {
  id = 0; kind = 'prop' as const; radius = .5; height = 1; alive = true; removed = false; state: 'up' | 'down' | 'gone' = 'up'; body = 0; vel: number[] = [0, 0, 0]; tint: number[] | undefined; light: any = undefined; tree?: { height: number; crownRadius: number; trunkRadius: number; mass: number }; [k: string]: any;
  constructor(public W: Props, public i: number, public key: string, public model: string, public def: any, public pd: PropDef, public pos: number[], public yaw: number, public quat: number[], public scale: number, public variant: number) { this.height = (pd.size[1] ?? 1) * scale; this.radius = Math.max(.25, Math.min(4, pd.radius * scale)); }
  get inst() { return this.i >= 0 ? this.W.inst[this.i] : this._inst ?? -1; } get name() { return this.model; }
  remove() { this.W.remove(this); } damage(d: Damage) { this.W.damage(this, d); }
}
interface Extra { insts: number[]; lights: LightHandle[]; signs: any[] }
export class Props {
  // Streamed props use their stable packed index. Scripted props have no
  // index, so their reference owns the arm until explicitly removed.
  private arms = new Map<number | PropRef, ParkingArm>();
  n = 0; /** radius with placed models */ reach = 330; /** colour of tree number i (season, individual) */ treeTint: ((id: string, i: number, out: number[]) => number[]) | null = null; types: string[] = []; off!: Uint32Array; T!: Uint16Array; V!: Uint8Array; X!: Float32Array; Y!: Float32Array; Z!: Float32Array; R!: Float32Array; SC!: Float32Array; YO!: Float32Array; meta: any = null; inst!: Int32Array; gone!: Uint8Array; /** overhead cables: x0 z0 y0 x1 z1 y1 sag kind */ cab: Float32Array | null = null; lib: PropLib; refs = new Map<number, PropRef>(); added = new Set<PropRef>(); private byBody = new Map<number, PropRef>(); extra = new Map<number, Extra>(); private small!: Layer; private phys!: Layer; private tdef: (PropDef | null)[] = []; private cls!: Uint8Array /* 0 small, 1 tiny, 2 always */; moved = new Map<string, number[]>(); /** 0 not asked for, 1 there, 2 missing, 3 loading */ private readyT = new Uint8Array(1024); private wq: number[] = []; private busy = 0; private fine!: Layer; private fineOf!: Uint8Array; /** baked light of furniture inside landmarks: day, lamp, sky */ private lightOf = new Map<number, number[]>(); /** lamp posts, poles and masts: farthest distance of the model */ tallDist = 300; off2 = 0; onUp: ((i: number, id: string) => void)[] = []; onDown: ((i: number, id: string) => void)[] = []; /** knocked over / destroyed (true) or restored (false) */ onGone: ((i: number, gone: boolean) => void)[] = []; /** a loose prop moved: number, model origin, rotation */ onMove: ((i: number, pos: number[], quat: number[]) => void) | null = null;
  constructor(private ctx: Ctx, private S: Streamer, private Q: Slicer) { this.lib = new PropLib(ctx); }
  async load() {
    const [g] = await Promise.all([loadGBin('data/stream/props.gbin', 25), this.lib.load()]); const a = g.arr; this.meta = g.meta; this.n = g.meta.count; this.types = g.meta.types; this.off = a.off; this.T = a.type; this.V = a.var; this.X = a.x; this.Y = a.y; this.Z = a.z; this.R = a.yaw; this.SC = a.scale; this.YO = a.yo; this.cab = a.cab ?? null; this.inst = new Int32Array(this.n).fill(-1); this.gone = new Uint8Array(this.n);
    this.tdef = this.types.map(t => this.lib.def(t)); this.cls = new Uint8Array(this.types.map(t => (TREES.has(t) && !this.lib.man.get('veg:' + t)?.impostor) || TALL.has(t) ? 2 : this.small1(t) ? 1 : 0)); this.fineOf = new Uint8Array(this.n); for (let i = 0; i < this.n; i++) this.fineOf[i] = this.cls[this.T[i]] === 1 ? 1 : 0; const lit = a.lit as Uint32Array | undefined, lb = a.lb as Uint8Array; if (lit) for (let k = 0; k < lit.length; k++) { const i = lit[k]; this.lightOf.set(i, [(lb[k * 4] / 255) ** 2, (lb[k * 4 + 1] / 255) ** 2, lb[k * 4 + 2] / 255]); if (lb[k * 4 + 2] < 110) this.fineOf[i] = 1; } const q = this.ctx.settings.q, r = this.reach = q.tier === 'low' ? 170 : q.tier === 'medium' ? 240 : q.tier === 'high' ? 330 : 430; this.lib.meshDist = (r - 30) / 1.3; this.lib.tallDist = this.tallDist = r - 30;
    this.small = this.S.add({ name: 'props', rIn: r, rOut: r + 60, max: 40, start: t => this.up(t), stop: t => this.down(t) }); const fr = q.tier === 'low' ? 60 : q.tier === 'medium' ? 80 : q.tier === 'high' ? 105 : 130; this.fine = this.S.add({ name: 'fine', rIn: fr, rOut: fr + 30, max: 8, start: t => this.up(t, 1), stop: t => this.down(t, 1) }); this.phys = this.S.add({ name: 'propBodies', rIn: 85, rOut: 150, body: true, max: 4, start: t => this.solid(t), stop: t => this.unsolid(t) });
    void this.models();
  }
  /** too small to be seen from afar: loaded only close to the camera */
  private small1(id: string) { const d = this.lib.def(id); return !!d && d.kind === 'prop' && Math.hypot(d.size[0], d.size[1], d.size[2]) < 1.35 || /^(geranium_bed|alternanthera|salvia_red|flower_patch|weeds|grass_clump|fallen_leaves)/.test(id); }
  /** loads the models needed around the camera first, then those that are common in the district; anything else when its tile comes near */
  private async models() {
    const count = this.count = new Uint32Array(this.types.length); for (let i = 0; i < this.n; i++) count[this.T[i]]++; await (this.ctx as any).undecided; const at = this.ctx.view.pos, f = { x: at[0], z: at[2] }; const near = new Uint32Array(this.types.length); for (let t = 0; t < NT; t++) { const c = this.S.tiles[t]; const d = Math.hypot(Math.max(Math.abs(f.x - c.cx) - TILE / 2, 0), Math.max(Math.abs(f.z - c.cz) - TILE / 2, 0)); if (d < this.small.rIn) for (let i = this.off[t]; i < this.off[t + 1]; i++) if (!this.fineOf[i] || d < this.fine.rIn) near[this.T[i]]++; }
    const ord = this.types.map((_, i) => i).filter(i => near[i] || this.cls[i] === 2).sort((a, b) => near[b] * 20 + count[b] - near[a] * 20 - count[a]); for (const t of ord) this.want(t); // What is common elsewhere in the district must not hold up the first picture: on a slow line the loading screen is still there after nine seconds.
    const t0 = performance.now(), later = () => { if ((this.ctx as any).opened === false && performance.now() - t0 < 180000) { setTimeout(later, 500); return; } this.spare = this.types.map((_, i) => i).filter(i => count[i] > 250).sort((a, b) => count[b] - count[a]); this.pump(); }; setTimeout(later, 9000);
  }
  private count!: Uint32Array;
  /** no model is on its way */
  get settled() { return this.busy <= this.idle.size && !this.wq.length; }
  /** common types nobody has asked for yet, loaded when nothing else is on its way; those of them on their way now */ private spare: number[] = []; private idle = new Set<number>();
  /** everything within r metres of a point stands there with its model. What is missing goes to the head of the queue */
  stands(x: number, z: number, r: number) {
    if (!this.n) return true; let all = true; const late = new Set<number>();
    for (const t of this.S.tiles) {
      if (Math.max(Math.abs(x - t.cx), Math.abs(z - t.cz)) > TILE / 2 + r) continue;
      for (let i = this.off[t.i]; i < this.off[t.i + 1]; i++) if (this.inst[i] < 0 && !this.gone[i] && this.readyT[this.T[i]] !== 2 && Math.hypot(this.X[i] - x, this.Z[i] - z) < r) { all = false; if (this.readyT[this.T[i]] === 3) late.add(this.T[i]); }
    }
    if (late.size) this.wq.sort((a, b) => +late.has(b) - +late.has(a));
    return all;
  }
  private want(t: number) { this.idle.delete(t); if (this.readyT[t]) return; this.readyT[t] = 3; this.wq.push(t); this.pump(); }
  private pump() { while (this.busy < 4) { let t = this.wq.shift(); if (t === undefined) { while (this.spare.length && this.readyT[this.spare[0]]) this.spare.shift(); t = this.spare.shift(); if (t === undefined) return; this.readyT[t] = 3; this.idle.add(t); } const k = t; this.busy++; this.fetch(k).catch(e => { console.warn('[world] model', this.types[k], e?.message ?? e); this.readyT[k] = 2; }).finally(() => { this.busy--; this.idle.delete(k); this.pump(); }); } }
  private async fetch(t: number) { const id = this.types[t]; if (!this.lib.has(id)) { this.readyT[t] = 2; return; } await this.lib.need([id]); const d = this.tdef[t] = this.lib.def(id); if (!d?.ready) { this.readyT[t] = 2; return; } const cap = this.cls[t] === 2 ? this.count[t] : Math.min(this.count[t], this.cls[t] ? 700 : 1600); for (const v of d.variants) for (const h of [v.h, ...v.nodes.map(n => n.h)]) { const c = Math.ceil(cap / d.variants.length * 1.25) + 8; if (h.cap < c) h.cap = c; } this.readyT[t] = 1; this.spread(t); }
  /** a model became available: instances for resident tiles (and everything, for tall things) */
  private spread(t: number) { const all = this.cls[t] === 2, order = this.S.tiles.slice().sort((a, b) => a.d3 - b.d3); let k = 0; this.Q.push(all ? 300 : 500, () => { let n = 0; while (k < order.length && n < 120) { const q = order[k++], a = this.off[q.i], b = this.off[q.i + 1]; if (a === b || (!all && !this.small.state[q.i])) continue; for (let i = a; i < b; i++) if (this.T[i] === t && this.inst[i] < 0 && !this.gone[i] && (!this.fineOf[i] || this.fine.state[q.i])) { this.make(i); n++; } } return k < order.length; }); }
  private up(t: Tile, fine = 0) { const a = this.off[t.i], b = this.off[t.i + 1], L = fine ? this.fine : this.small; if (a === b) return; for (let k = a; k < b; k++) if (!this.readyT[this.T[k]] && this.fineOf[k] === fine) this.want(this.T[k]); let i = a; return new Promise<void>(res => this.Q.push(700 - t.pr, () => { if (!L.state[t.i]) { res(); return; } let n = 0; for (; i < b && n < 40; i++) if (this.cls[this.T[i]] !== 2 && this.fineOf[i] === fine && this.inst[i] < 0 && !this.gone[i] && this.readyT[this.T[i]] === 1) { this.make(i); n++; } if (i < b) return true; res(); })); }
  private down(t: Tile, fine = 0) { for (let i = this.off[t.i]; i < this.off[t.i + 1]; i++) { if (this.cls[this.T[i]] !== 2 && this.fineOf[i] === fine && this.inst[i] >= 0) this.unmake(i); if (fine) continue; if (this.gone[i] === 2) { /* knocked over and out of sight: tidied up by the city */ this.gone[i] = 0; const r = this.refs.get(i); if (r) this.drop(r); for (const f of this.onGone) f(i, false); } } }
  private tc = [1, 1, 1]; private q4 = [0, 0, 0, 1]; private p3 = [0, 0, 0];
  private make(i: number) {
    const d = this.tdef[this.T[i]]!, v = d.variants[this.V[i] % d.variants.length], S = this.ctx.gfx.scene, y = this.R[i], q = this.q4, p = this.p3; q[1] = Math.sin(y / 2); q[3] = Math.cos(y / 2); p[0] = this.X[i]; p[1] = this.Y[i]; p[2] = this.Z[i]; const s = this.SC[i]; let tint: number[] | undefined; const h = h2(i, 91);
    if (d.kind === 'tree') { if (this.treeTint) tint = this.treeTint(d.id, i, this.tc); else { const l = .84 + .22 * h, w = h2(i, 17) * .12; tint = [l * (1 + w), l, l * (1 - w * .8)]; } } else { const l = .82 + .18 * h; tint = [l, l * .99, l * .975]; }
    const L = this.lightOf.get(i); this.inst[i] = S.addInstance(v.h, { pos: p, quat: q, scale: s, tint, ...(L ? { light: [L[0], L[1], 1, L[2]] as [number, number, number, number] } : {}) });
    if (d.id===PARKING) {
      this.makeArm(i,v,p,y,s,tint);
      // Physics can arrive before the model, or be resident during a repair.
      if (this.ctx.physics && this.phys.state[this.tileOf(i)]) {
        const r = this.ref(i);
        if (r && !r.body) this.embody(r);
      }
    } else if (v.nodes.length) { const c = Math.cos(y), sn = Math.sin(y), a: number[] = []; for (const n of v.nodes) { const t = n.t; a.push(S.addInstance(n.h, { pos: [p[0] + (t[0] * c + t[2] * sn) * s, p[1] + t[1] * s, p[2] + (-t[0] * sn + t[2] * c) * s], quat: q, scale: s, emissive: 0 })); } this.ex(i).insts = a; } for (const f of this.onUp) f(i, d.id);
  }
  private makeArm(key: number | PropRef, model: Variant, pos: number[], yaw: number, scale: number, tint?: number[]) {
    const node = model.nodes.find(n => n.name==='arm');
    if (node) this.arms.set(key,new ParkingArm(this.ctx,node,[...pos],yaw,scale,tint));
  }
  private releaseArm(key: number | PropRef, remove: boolean) {
    const arm = this.arms.get(key);
    if (!arm) return;
    if (arm.body) this.byBody.delete(arm.body);
    arm.detach();
    if (remove) {
      if (arm.inst>=0) this.ctx.gfx.scene.removeInstance(arm.inst);
      this.arms.delete(key);
    }
  }
  ex(i: number): Extra { let e = this.extra.get(i); if (!e) this.extra.set(i, e = { insts: [], lights: [], signs: [] }); return e; }
  private unmake(i: number) { const S = this.ctx.gfx.scene; if (this.inst[i] < 0) return;
    if (this.arms.has(i)) {
      this.releaseArm(i,true);
      const r = this.refs.get(i);
      if (r?.state==='up') this.drop(r);
    }
    for (const f of this.onDown) f(i, this.types[this.T[i]]); S.removeInstance(this.inst[i]); this.inst[i] = -1; const e = this.extra.get(i); if (e) { for (const k of e.insts) S.removeInstance(k); for (const l of e.lights) this.ctx.gfx.lights.remove(l); for (const s of e.signs) this.ctx.signs.remove(s.s); this.extra.delete(i); } }
  // ---- physics
  private shape(d: PropDef, s: number): { shape: Shape; c: number[] } | null {
    if (d.id===PARKING) return { shape: parkingSupports(s), c: [0,0,0] };
    if (d.kind === 'prop') { const n = (this.ctx.physics as any)?.propShape?.(d.m, s); if (n) return { shape: n, c: [0, 0, 0] }; } // real shape made from the mesh
    if (d.kind === 'tree') { const m = d.m.meta ?? d.m, r = Math.max(.06, (m.trunkRadius ?? .1) * s * .9); if (d.id === 'hedge') return { shape: { type: 'box', half: [.5 * s, .5 * s, .28 * s] }, c: [0, .5 * s, 0] }; if (!TREES.has(d.id)) return null; const h = Math.max(1.2, Math.min(5, (m.trunkHeight ?? 2) * s)); return { shape: { type: 'cylinder', r, h: h / 2 }, c: [0, h / 2, 0] }; }
    const c = d.m.collider; if (!c) return null; const one = (k: any): { shape: Shape; c: number[]; q?: number[] } => k.type === 'cyl' ? { shape: { type: 'cylinder', r: Math.max(.03, k.r * s), h: Math.max(.03, k.hh * s) }, c: k.c.map((v: number) => v * s), q: k.axis === 'x' ? [0, 0, Math.SQRT1_2, Math.SQRT1_2] : k.axis === 'z' ? [Math.SQRT1_2, 0, 0, Math.SQRT1_2] : undefined } : k.type === 'hull' ? { shape: { type: 'hull', pts: (k.pts ?? k.points).flat().map((v: number) => v * s) }, c: [0, 0, 0] } : { shape: { type: 'box', half: k.h.map((v: number) => Math.max(.02, v * s)) }, c: k.c.map((v: number) => v * s) };
    if (c.type === 'compound') { const P = c.parts.map(one), o = P[0].c; return { shape: { type: 'compound', parts: P.map((p: any) => ({ shape: p.shape, pos: p.c.map((v: number, a: number) => v - o[a]), quat: p.q })) }, c: o }; } const o = one(c); return o.q ? { shape: { type: 'compound', parts: [{ shape: o.shape, pos: [0, 0, 0], quat: o.q as any }] }, c: o.c } : { shape: o.shape, c: o.c };
  }
  private solid(t: Tile) { const ph = this.ctx.physics, a = this.off[t.i], b = this.off[t.i + 1]; if (!ph || a === b) return; let i = a; return new Promise<void>(res => this.Q.push(900 - t.d2, () => { if (!this.phys.state[t.i]) { res(); return; } let n = 0; for (; i < b && n < 6; i++) if (!this.gone[i] && this.tdef[this.T[i]]) { const r = this.ref(i); if (r && !r.body && this.embody(r)) n++; } if (i < b) return true; res(); })); }
  private unsolid(t: Tile) { for (let i = this.off[t.i]; i < this.off[t.i + 1]; i++) { const r = this.refs.get(i); if (r && r.state !== 'down') this.drop(r); } }
  private drop(r: PropRef) {
    if (r.model===PARKING) this.releaseArm(r.i,false);
    if (r.body) { this.ctx.physics?.remove(r.body); this.byBody.delete(r.body); r.body = 0; } if (r.id) this.ctx.ents.remove(r); if (r._inst !== undefined && r.i >= 0) { this.ctx.gfx.scene.removeInstance(r._inst); r._inst = undefined; } this.refs.delete(r.i); }
  private embody(r: PropRef): boolean {
    const arm = r.model===PARKING ? this.arms.get(r.i<0 ? r : r.i) : undefined;
    if (r.model===PARKING && !arm) return false;
    const ph = this.ctx.physics!; if (!r.id) { this.ctx.ents.add(r as any); } const s = this.shape(r.pd, r.scale); if (!s) return false; r._c = s.c; const m = r.def, loose = r.pd.kind === 'prop' && m.knockable && !m.anchored; const q = r.quat, c = s.c, cy = Math.cos(r.yaw), sy = Math.sin(r.yaw), p = [r.pos[0] + c[0] * cy + c[2] * sy, r.pos[1] + c[1], r.pos[2] - c[0] * sy + c[2] * cy];
    r.solidAt = this.ctx.time.now; /* phys/contacts.ts: whoever stands here is pushed, not hurt */
    r.body = ph.add({ shape: s.shape, pos: p, quat: q, motion: loose ? 'dynamic' : 'static', mass: loose ? Math.max(.3, (m.mass ?? 10) * r.scale ** 3) : undefined, layer: loose ? LAYER.dynamic : LAYER.world, surface: MATPS[m.material] ?? (r.pd.kind === 'tree' ? PS.wood : PS.metal), entity: r, sleep: loose, inst: loose && r.inst >= 0 ? r.inst : undefined, instScale: r.scale, instOffset: loose ? [-c[0], -c[1], -c[2]] : undefined, angDamp: .4, linDamp: .05 }); r._loose = loose;
    if (!r.body) return false;
    this.byBody.set(r.body, r);
    if (arm) {
      arm.attach(r);
      if (arm.body) this.byBody.set(arm.body,r);
    }
    return true;
  }
  /** dense tile number of a placed prop */
  tileOf(i: number): number { let a = 0, b = NT; while (b - a > 1) { const m = (a + b) >> 1; if (this.off[m] <= i) a = m; else b = m; } return a; }
  // ---- references
  ref(i: number): PropRef | null { let r = this.refs.get(i); if (r) return r; if (i < 0 || i >= this.n || this.gone[i]) return null; const t = this.T[i], d = this.tdef[t]; if (!d) return null; const x = this.X[i], z = this.Z[i], tx = Math.floor(x / TILE), tz = Math.floor(z / TILE); let ti = tidx(tx, tz); if (ti < 0 || i < this.off[ti] || i >= this.off[ti + 1]) ti = this.tileOf(i); const n = d.variants.length || 1; r = new PropRef(this, i, `${TX0 + ti % NTX}_${TZ0 + Math.floor(ti / NTX)}#${i - this.off[ti]}`, d.id, d.m, d, [x, this.Y[i], z], this.R[i], yawQ(this.R[i]), this.SC[i], this.V[i] % n); if (d.kind === 'tree') { const m = d.m.meta ?? d.m; if (TREES.has(d.id)) r.tree = { height: d.size[1] * r.scale, crownRadius: (m.crownRadius ?? 3) * r.scale, trunkRadius: (m.trunkRadius ?? .2) * r.scale, mass: Math.max(60, (m.woodVolume ?? .8) * 900 * r.scale ** 3) }; } this.refs.set(i, r); return r; }
  byKey(k: string): PropRef | null { for (const r of this.added) if (r.key === k) return r; const i = propIndex(this.off, k); return i < 0 ? null : this.ref(i); }
  ofBody(b: number) { return this.byBody.get(b) ?? null; } ofInst(k: number): PropRef | null {
    for (const [key,arm] of this.arms) if (arm.inst===k) return typeof key==='number' ? this.ref(key) : key;
    const i = this.inst.indexOf(k); return i < 0 ? null : this.ref(i); }
  /** visits placed props within r (index only, no allocation) */
  each(x: number, z: number, r: number, f: (i: number, d2: number) => void) { const x0 = Math.floor((x - r) / TILE), x1 = Math.floor((x + r) / TILE), z0 = Math.floor((z - r) / TILE), z1 = Math.floor((z + r) / TILE), R2 = r * r; for (let b = z0; b <= z1; b++) for (let a = x0; a <= x1; a++) { const t = tidx(a, b); if (t < 0) continue; for (let i = this.off[t]; i < this.off[t + 1]; i++) { const dx = this.X[i] - x, dz = this.Z[i] - z, d = dx * dx + dz * dz; if (d <= R2 && this.gone[i] !== 1) f(i, d); } } }
  /** props of a tile sorted into squares of 8 m: 256 starts and an end, then the indices */
  private squares = new Map<number, Int32Array>();
  private squaresOf(t: number, a: number, b: number): Int32Array {
    let q = this.squares.get(t);
    if (q) return q;
    const i0 = this.off[t], n = this.off[t + 1] - i0, N = 16, S = TILE / N, at = new Uint8Array(n);
    q = new Int32Array(N * N + 1 + n);
    for (let k = 0; k < n; k++) { const x = Math.floor((this.X[i0 + k] - a * TILE) / S), z = Math.floor((this.Z[i0 + k] - b * TILE) / S); q[(at[k] = Math.max(0, Math.min(N - 1, z)) * N + Math.max(0, Math.min(N - 1, x))) + 1]++; }
    for (let c = 0; c < N * N; c++) q[c + 1] += q[c];
    const fill = q.slice(0, N * N);
    for (let k = 0; k < n; k++) q[N * N + 1 + fill[at[k]]++] = i0 + k;
    this.squares.set(t, q);
    return q;
  }
  /** like `each`, for small circles and many calls: looks into the squares it touches instead of the whole tile. Any order */
  around(x: number, z: number, r: number, f: (i: number, d2: number) => void) {
    const N = 16, S = TILE / N, R2 = r * r, x0 = Math.floor((x - r) / S), x1 = Math.floor((x + r) / S), z0 = Math.floor((z - r) / S), z1 = Math.floor((z + r) / S);
    for (let b = z0; b <= z1; b++) for (let a = x0; a <= x1; a++) {
      const tx = Math.floor(a / N), tz = Math.floor(b / N), t = tidx(tx, tz);
      if (t < 0 || this.off[t] === this.off[t + 1]) continue;
      const q = this.squaresOf(t, tx, tz), c = (b - tz * N) * N + a - tx * N;
      for (let k = q[c]; k < q[c + 1]; k++) { const i = q[N * N + 1 + k], dx = this.X[i] - x, dz = this.Z[i] - z, d = dx * dx + dz * dz; if (d <= R2 && this.gone[i] !== 1) f(i, d); }
    }
  }
  near(p: V3Like, r: number, out: PropRef[] = []): PropRef[] { out.length = 0; if (!this.n) return out; this.each(p[0], p[2], r, i => { const q = this.gone[i] === 2 ? this.refs.get(i) : this.ref(i); if (q && q.state !== 'gone') out.push(q); }); for (const q of this.added) if (Math.hypot(q.pos[0] - p[0], q.pos[2] - p[2]) <= r) out.push(q); return out; }
  // ---- changes
  remove(r: PropRef) { if (r.state === 'gone') return; const was = r.state; r.state = 'gone'; r.alive = false; if (r.i >= 0) { this.unmake(r.i); this.gone[r.i] = 1; this.drop(r); if (was === 'up') for (const f of this.onGone) f(r.i, true); } else {
      if (r.model===PARKING) this.releaseArm(r,true);
      if (r._inst >= 0) this.ctx.gfx.scene.removeInstance(r._inst); r._inst = -1; if (r.body) { this.ctx.physics?.remove(r.body); this.byBody.delete(r.body); r.body = 0; } if (r.id) this.ctx.ents.remove(r); this.added.delete(r); } }
  restore(key: string) { const i = propIndex(this.off, key); if (i < 0) return;
    const t = this.tileOf(i);
    // A repeated repair must keep the reference already bound to both bodies.
    if (this.types[this.T[i]] === PARKING && !this.gone[i]) return;
    this.gone[i] = 0; this.refs.delete(i); for (const f of this.onGone) f(i, false); if (this.cls[this.T[i]] === 2 || (this.fineOf[i] ? this.fine : this.small).state[t]) if (this.readyT[this.T[i]] === 1 && this.inst[i] < 0) this.make(i); }
  /** loose or bolted furniture starts to move; impulse in N·s at a world point */
  knock(r: PropRef, j: V3Like, at?: V3Like, v?: V3Like) {
    const ph = this.ctx.physics; if (!ph || r.state === 'gone') return; if (r.state === 'up') { if (!r.def.knockable) return; if (!r._loose) { const s = this.shape(r.pd, r.scale); if (!s) return; if (r.body) { ph.remove(r.body); this.byBody.delete(r.body); } const c = s.c, cy = Math.cos(r.yaw), sy = Math.sin(r.yaw); r.body = ph.add({ shape: s.shape, pos: [r.pos[0] + c[0] * cy + c[2] * sy, r.pos[1] + c[1] + .02, r.pos[2] - c[0] * sy + c[2] * cy], quat: r.quat, mass: Math.max(.3, (r.def.mass ?? 10) * r.scale ** 3), layer: LAYER.dynamic, surface: MATPS[r.def.material] ?? PS.metal, entity: r, inst: r.inst >= 0 ? r.inst : undefined, instScale: r.scale, instOffset: [-c[0], -c[1], -c[2]], vel: v, angDamp: .3 }); r._c = c; r._loose = true; this.byBody.set(r.body, r); } r.state = 'down'; if (r.i >= 0) { this.gone[r.i] = 2; const e = this.extra.get(r.i); if (e) { for (const l of e.lights) this.ctx.gfx.lights.remove(l); e.lights = []; } for (const f of this.onGone) f(r.i, true); } if (r.inst >= 0) { this.ctx.gfx.scene.setFlag(r.inst, 16, true); this.ctx.gfx.scene.setEmissive(r.inst, 0); } }
    if (j[0] || j[1] || j[2]) ph.impulse(r.body, j, at); ph.wake(r.body);
  }
  /** Blows from everybody. Whoever strikes also pushes the body it has hit (the solver after a contact, `explosion`, bullets, fists), so only what was still bolted down gets its push from here. */
  damage(r: PropRef, d: Damage) { if (r.state === 'gone') return; const J = d.impulse || d.amount * 2; if (r.def.knockable && r.state === 'up') { if (r._loose) { if (J > 3) this.knock(r, UP0); } else if (!r.def.anchored || J > (r.def.knockImpulse ?? 90)) { const k = d.type === 'impact' || d.type === 'fall' ? .3 : 1; this.knock(r, [d.dir[0] * J * k, d.dir[1] * J * k + J * .15 * k, d.dir[2] * J * k], d.point); } } const de: any = this.ctx.destruct; if (de?.hitProp) de.hitProp(r, d); }
  /** scripted extra object (roadblock, market stall); returns null while the model is not loaded */
  add(o: { model: string; pos: V3Like; yaw?: number; scale?: number; variant?: number; dynamic?: boolean; tint?: number[] }): PropRef | null { const d = this.lib.def(o.model); if (!d) return null; const r = new PropRef(this, -1, 'x#' + (++this.off2), o.model, d.m, d, [o.pos[0], o.pos[1], o.pos[2]], o.yaw ?? 0, yawQ(o.yaw ?? 0), o.scale ?? 1, o.variant ?? 0); r.tint = o.tint; this.added.add(r); const go = () => { if (r.state === 'gone' || !d.ready) return; const v = d.variants[r.variant % d.variants.length]; r._inst = this.ctx.gfx.scene.addInstance(v.h, { pos: r.pos, quat: r.quat, scale: r.scale, tint: o.tint, dynamic: !!o.dynamic });
      if (r.model===PARKING) this.makeArm(r,v,r.pos,r.yaw,r.scale,r.tint);
      if (this.ctx.physics) { this.embody(r); if (o.dynamic && !r._loose && d.m.knockable) this.knock(r, [0, 0, 0]); } else this.ctx.ents.add(r as any); }; if (d.ready) go(); else void this.lib.need([o.model]).then(go); return r; }
  private pv = [0, 0, 0]; private pq = [0, 0, 0, 1];
  /** contacts from the physics step: loose things that were touched belong to the player's world now (damage comes through `damage`) */
  contact(c: Contact) { if (c.impulse <= 3) return; for (const e of [c.ea, c.eb]) { const r = e?.kind === 'prop' ? e as PropRef : null; if (!r || r.W !== this || r.state !== 'up' || !r._loose) continue; r.state = 'down'; if (r.i >= 0) this.gone[r.i] = 2; if (r.inst >= 0) this.ctx.gfx.scene.setFlag(r.inst, 16, true); } }
  /** 60 Hz: bolted signs and bins give way just before a fast vehicle reaches them, so they fly instead of stopping the car */
  fixed(dt: number) {
    for (const arm of this.arms.values()) arm.fixed(dt);
    const vs: any = this.ctx.vehicles?.all; if (vs) for (const v of vs) { if (v.mode !== 'sim' || !(v.speed > 4 || v.speed < -4)) continue; const V = v.vel ?? [Math.sin(v.yaw) * v.speed, 0, Math.cos(v.yaw) * v.speed], sp = Math.hypot(V[0], V[2]); if (sp < 4) continue; const hl = (v.spec?.length ?? v.spec?.size?.[2] ?? 4.4) / 2 + sp * dt * 2.5 + .1, hw = (v.spec?.width ?? v.spec?.size?.[0] ?? 1.8) / 2 + .1, sy = Math.sin(v.yaw), cy = Math.cos(v.yaw); this.around(v.pos[0], v.pos[2], hl + 1.2, i => { const d = this.tdef[this.T[i]]; if (!d || d.kind !== 'prop' || !d.m.knockable || !d.m.anchored || this.gone[i]) return; const dx = this.X[i] - v.pos[0], dz = this.Z[i] - v.pos[2], f = dx * sy + dz * cy, s = dx * cy - dz * sy; if (Math.abs(f) < hl && Math.abs(s) < hw + .1 && Math.abs(this.Y[i] - v.pos[1]) < 2) { const r = this.ref(i); if (r) this.knock(r, [0, 0, 0]); } }); } for (const r of this.refs.values()) if (r.state === 'down' && r.body && this.ctx.physics) { this.ctx.physics.pose(r.body, this.pv, this.pq); const c = r._c ?? [0, 0, 0]; r.pos[0] = this.pv[0]; r.pos[1] = this.pv[1] - c[1]; r.pos[2] = this.pv[2]; for (let k = 0; k < 4; k++) r.quat[k] = this.pq[k]; if (r.i >= 0 && this.onMove && this.extra.get(r.i)) { const q = r.quat, tx = 2 * (q[1] * -c[2] - q[2] * -c[1]), ty = 2 * (q[2] * -c[0] - q[0] * -c[2]), tz = 2 * (q[0] * -c[1] - q[1] * -c[0]); this.onMove(r.i, [this.pv[0] - c[0] + q[3] * tx + q[1] * tz - q[2] * ty, this.pv[1] - c[1] + q[3] * ty + q[2] * tx - q[0] * tz, this.pv[2] - c[2] + q[3] * tz + q[0] * ty - q[1] * tx], q); } } }
  save() { return savedProps(this, this.gone); }
  restoreAll(d: any) { for (let i = 0; i < this.n; i++) if (this.gone[i] === 1) { this.gone[i] = 0; const t = tidx(Math.floor(this.X[i] / TILE), Math.floor(this.Z[i] / TILE)); if ((this.cls[this.T[i]] === 2 || (t >= 0 && (this.fineOf[i] ? this.fine : this.small).state[t])) && this.readyT[this.T[i]] === 1) this.make(i); } if (d?.gone && d.build === this.meta?.build) for (const k of d.gone) { const r = this.byKey(k); if (r) this.remove(r); } }
  stats() { let n = 0; for (let i = 0; i < this.n; i++) if (this.inst[i] >= 0) n++; return { inst: n, refs: this.refs.size, bodies: this.byBody.size, types: this.readyT.reduce((a, b) => a + (b === 1 ? 1 : 0), 0) }; }
}
