// Loose pieces of the world. A batch is one skinned mesh with one joint per piece, so a wall that falls into 90 pieces costs one or two draw calls.
// Every piece is a rigid body while the budget (q.debris) allows it; resting batches are frozen into one static compound and wake up again when something heavy hits them.
import type { Ctx, Entity, V3Like } from '../core/types';
import { LAYER, PS } from '../core/types';
import type { Feature, Renderer } from '../gfx/renderer';
import type { Chunk } from '../gfx/scene';
import type { GeoRange } from '../gfx/pools';
import { device } from '../gfx/gpu';
import type { Cooked } from '../phys/cook';
import type { SkinMesh } from './geom';

export interface PieceIn { /** centre of mass in the frame of the mesh */ com: number[]; /** hull points relative to com */ pts: Float32Array; mass: number; r: number; surface?: number; shape?: Cooked | null; /** convex parts of a piece that is not convex (relative to com) */ hulls?: Float32Array[] }
export interface BatchIn { skin: SkinMesh; frags: PieceIn[] }
export interface SpawnOpt {
  /** m/s downwards at which pieces with something hidden in them burst when they land, default 1.6 */ brittle?: number;
  /** where the frame of the mesh lies in the world */ origin: V3Like; quat: ArrayLike<number>;
  /** start velocity and spin of piece i (world), p = its centre */ launch?(i: number, p: number[], v: number[], w: number[]): void;
  /** finished poses instead of a launch: 7 floats per piece (world), NaN = piece is gone */ poses?: ArrayLike<number>;
  /** uniform size of the whole batch */ scale?: number; /** pieces that stay where they are, as static bodies, until loosen() */ stand?(i: number): boolean;
  light?: [number, number, number]; layer?: number; owner?: Entity | null; /** entity of the standing pieces: gets the damage */ entity?: Entity | null; /** packed instance tint of the thing that broke */ tint?: number; /** groups pieces that belong together (persistence, clean-up) */ tag?: any; surface?: number;
  /** pieces smaller than this never become bodies: they fly on simple ballistics and lie where they land */ tiny?: number; /** handfuls of crumbs: fall through what is left of a broken wall */ carpet?: boolean; friction?: number; maxDist?: number;
  /** seconds piece i stays where it is before it is let go (glass that hangs for a moment, walls that crack before they fall) */ hold?(i: number, p: number[]): number;
  /** scripted motion instead of physics (big things far away): writes the pose at time t, returns false when the piece has come to rest */ animate?(i: number, t: number, pose: Float32Array, k: number): boolean;
  /** called when the last piece has come to rest for the first time */ onRest?(b: Batch): void; /** never clean this batch up */ keep?: boolean;
  /** piece i only appears when that piece (of an earlier batch) bursts on landing */ parent?(i: number): { b: Batch; i: number } | null;
}
/** what can carry a piece */ const REST_ON = LAYER.world | LAYER.dynamic | LAYER.vehicle | LAYER.debris;
const GONE = 0, LIVE = 1, REST = 2, FROZEN = 3, HELD = 4, ANIM = 5, HIDDEN = 6, STAND = 7, /** static already, waits for the compound */ SETTING = 8;
const CLS_SOLID = ['opaque', 'masked', 'foliage'], CLS_GLASS = ['glass'];
const V = [0, 0, 0], W = [0, 0, 0], P0 = [0, 0, 0], Q0 = [0, 0, 0, 1];
const rot = (q: ArrayLike<number>, x: number, y: number, z: number, o: number[]) => { const tx = 2 * (q[1] * z - q[2] * y), ty = 2 * (q[2] * x - q[0] * z), tz = 2 * (q[0] * y - q[1] * x); o[0] = x + q[3] * tx + q[1] * tz - q[2] * ty; o[1] = y + q[3] * ty + q[2] * tx - q[0] * tz; o[2] = z + q[3] * tz + q[0] * ty - q[1] * tx; return o; };

export class Batch {
  n: number; /** world pose of every piece: x y z qx qy qz qw */ pose: Float32Array; body: Uint32Array; state: Uint8Array; shape: Uint32Array; mass: Float32Array; r: Float32Array; surf: Uint8Array;
  born = 0; origin: number[]; chunk: Chunk; parts: { cls: string; geo: GeoRange; lod: number[] }[]; bone: number; dirty = true; settle = 0; live = 0; still = 0; block = -1; busy = false; tag: any; layer: number; friction: number; maxDist: number; dead = false; pts: Float32Array[]; /** ballistic pieces: velocity, spin */ fly: Float32Array | null = null; wait: Float32Array | null = null; kick: Float32Array | null = null; tiny = 0; /** pieces that burst when they land, with what comes out of them */ kids: Map<number, { b: Batch; i: number }[]> | null = null; com: number[][] = []; hidden = 0; lastY: Float32Array | null = null; kick2: Float32Array | null = null; held = 0; anim = 0; age = 0; rested = false; flying = 0; fresh = 0; scale = 1; scaleNow = 1; /** last frame in which it was drawn */ seen = 0; /** not drawn yet: waits until the thing it replaces is gone */ mute = false; /** counts what makes a pending freeze void */ tok = 0; /** pieces that were let go once and did not move: they are held by something the test does not see */ sure: Uint8Array | null = null; /** 1 … 0 while it is taken away */ fade = 1; /** minute of the game clock it was made */ t0: number | undefined = undefined; hulls: (Float32Array[] | undefined)[] | null = null;
  constructor(public o: SpawnOpt, inp: BatchIn) {
    const n = this.n = inp.frags.length, k = this.scale = o.scale ?? 1; this.pose = new Float32Array(n * 7); this.body = new Uint32Array(n); this.state = new Uint8Array(n); this.shape = new Uint32Array(n); this.mass = Float32Array.from(inp.frags, f => f.mass * k ** 3); this.r = Float32Array.from(inp.frags, f => f.r * k);
    this.surf = Uint8Array.from(inp.frags, f => f.surface ?? o.surface ?? PS.concrete); this.pts = inp.frags.map(f => k === 1 ? f.pts : f.pts.map(v => v * k)); this.com = inp.frags.map(f => k === 1 ? f.com : f.com.map(v => v * k)); if (inp.frags.some(f => f.hulls)) this.hulls = inp.frags.map(f => k === 1 ? f.hulls : f.hulls?.map(h => h.map(v => v * k))); this.origin = [o.origin[0], o.origin[1], o.origin[2]]; this.tag = o.tag; this.layer = o.layer ?? LAYER.debris; this.friction = o.friction ?? -1; this.maxDist = 0; this.chunk = null as any; this.parts = []; this.bone = 0;
  }
  at(i: number, o: number[] = [0, 0, 0]) { const p = this.pose, k = i * 7; o[0] = p[k]; o[1] = p[k + 1]; o[2] = p[k + 2]; return o; }
  /** still in its old place */ stands(i: number) { return this.state[i] === STAND; }
  alive(i: number) { return this.state[i] !== GONE && this.state[i] !== HIDDEN; }
}

export class Debris implements Feature {
  name = 'debris'; batches = new Set<Batch>(); /** rigid bodies in use */ bodies = 0; frame = 0; ms = 0; private slotOf = new Int32Array(24576).fill(-1); private owner: Batch[] = []; private index: number[] = []; private free: number[] = []; private vis: Batch[] = []; private now = 0;
  constructor(private ctx: Ctx) { ctx.gfx.addFeature(this); }
  private get P(): any { return this.ctx.physics; }
  get max() { return this.ctx.settings.q.debris ?? 220; }
  /** One short burst of headroom while older heaps finish cooking their static shapes. */
  private get available() { return Math.max(0, this.max + 60 - this.bodies); }

  // ---------------------------------------------------------------- life of a batch
  spawn(inp: BatchIn, o: SpawnOpt): Batch | null {
    const n = inp.frags.length, S = this.ctx.gfx.scene, P = this.P; if (!n || !inp.skin.parts.length) return null; const b = new Batch(o, inp), sk = inp.skin; b.born = this.now; b.fresh = this.frame;
    b.chunk = S.addChunk({ min: sk.min, ext: sk.ext, parts: [], mats: sk.mats, cells: (sk.cells ?? []).map(c => ({ ...c, c: new Uint8Array(0) })) } as any, b.origin, { light: [o.light?.[0] ?? 1, o.light?.[1] ?? 1, 1, o.light?.[2] ?? 1], tag: 'debris' }); b.chunk.visible = false; b.chunk.maxDist = 140;
    b.parts = sk.parts.map(p => ({ cls: p.cls, geo: S.geo.upload(p.verts, p.idx, p.skin), lod: p.lod })); b.bone = S.allocBones(4 + n * 6); const I = S.inst.u32, k = b.chunk.slot * 32; if (o.tint !== undefined) I[k + 29] = o.tint; I[k + 26] = b.bone; I[k + 27] = b.bone + 4 + n * 3; S.inst.touch(b.chunk.slot); S.bonesCpu.fill(0, b.bone * 4, (b.bone + 4 + n * 6) * 4);
    const big = b.r.reduce((a, v) => Math.max(a, v), 0); b.maxDist = o.maxDist ?? Math.min(900, 60 + big * 260); this.batches.add(b); const tiny = o.tiny ?? 0;
    // A cloud of dust or a saved heap needs no new dynamic bodies.
    const wanted = o.poses || o.animate || big < tiny ? 0 : b.r.reduce((n, r) => n + Number(r >= tiny), 0);
    let room = wanted ? this.room(wanted) : 0;
    b.tiny = tiny; for (let i = 0; i < n; i++) {
      const f = inp.frags[i], p = i * 7; if (o.poses) { if (!(o.poses[p] === o.poses[p])) continue; for (let a = 0; a < 7; a++) b.pose[p + a] = o.poses[p + a]; b.state[i] = REST; if (o.stand?.(i)) this.plant(b, i, f.shape); continue; }
      { const c = b.com[i]; rot(o.quat, c[0], c[1], c[2], V); } for (let a = 0; a < 3; a++) b.pose[p + a] = b.origin[a] + V[a]; for (let a = 0; a < 4; a++) b.pose[p + 3 + a] = o.quat[a]; b.state[i] = REST;
      if (o.stand?.(i)) { this.plant(b, i, f.shape); continue; }
      if (o.animate) { b.state[i] = ANIM; b.anim++; continue; }
      const pa = o.parent?.(i); if (pa) { b.state[i] = HIDDEN; b.hidden++; const m = pa.b.kids ??= new Map(), l = m.get(pa.i); if (l) l.push({ b, i }); else m.set(pa.i, [{ b, i }]); pa.b.lastY ??= new Float32Array(pa.b.n); continue; } V[0] = V[1] = V[2] = W[0] = W[1] = W[2] = 0; o.launch?.(i, b.at(i, P0), V, W); if (f.shape && P?.n && f.r >= tiny && b.scale === 1) { const s = P.shapeFrom(f.shape); b.shape[i] = s?.ptr ?? 0; }
      const h = o.hold?.(i, P0) ?? 0; if (h > 0) { b.wait ??= new Float32Array(n); b.kick ??= new Float32Array(n * 6); b.wait[i] = h; b.kick.set(V, i * 6); b.kick.set(W, i * 6 + 3); b.state[i] = HELD; b.held++; continue; }
      if (this.release(b, i, V, W, room > 0)) room--;
    }
    for (let i = 0; i < n; i++) this.bones(b, i, true); b.dirty = true; this.bounds(b); this.upload(b); if (o.poses && P?.n) this.freeze(b); return b;
  }
  /** lets piece i go: as a body when it is big enough and the budget allows it, on a simple path otherwise. true = used a body */
  private release(b: Batch, i: number, v: ArrayLike<number>, w: ArrayLike<number>, room: boolean): boolean { if (this.P?.n && b.r[i] >= b.tiny && room && this.available && this.embody(b, i, v, w)) return true; this.fling(b, i, v, w); return false; }
  /** simple path without a body */
  private fling(b: Batch, i: number, v: ArrayLike<number>, w: ArrayLike<number>) { b.fly ??= new Float32Array(b.n * 6); b.fly.set(v, i * 6); b.fly.set(w, i * 6 + 3); b.state[i] = LIVE; b.flying++; }
  private shapeOf(b: Batch, i: number): any { const h = b.hulls?.[i]; return b.shape[i] ? { type: 'ref', ptr: b.shape[i] } : h ? { type: 'compound', parts: h.map(pts => ({ shape: { type: 'hull', pts }, pos: [0, 0, 0] })) } : { type: 'hull', pts: b.pts[i] }; }
  /** a piece that has not come loose yet: static, part of the world */
  private plant(b: Batch, i: number, sh?: Cooked | null) { b.state[i] = STAND; const P = this.P; if (!P?.n) return; if (sh && b.scale === 1) b.shape[i] = P.shapeFrom(sh)?.ptr ?? 0; const p = i * 7, q = b.pose, id = P.add({ shape: this.shapeOf(b, i), pos: [q[p], q[p + 1], q[p + 2]], quat: [q[p + 3], q[p + 4], q[p + 5], q[p + 6]], motion: 'static', layer: LAYER.world, surface: b.surf[i], entity: b.o.entity ?? null, user: { debris: b, piece: i } }); if (id) this.own(b, i, id); }
  private own(b: Batch, i: number, id: number) { const s = this.free.length ? this.free.pop()! : this.owner.length; this.owner[s] = b; this.index[s] = i; this.slotOf[id & 0x7fffff] = s; b.body[i] = id; this.bodies++; }
  /** a standing piece breaks away */
  loosen(b: Batch, i: number, v: ArrayLike<number>, w: ArrayLike<number>, hold = 0) { if (b.state[i] !== STAND || b.dead) return; this.disembody(b, i); b.state[i] = REST; b.rested = false; b.age = Math.min(b.age, .4); b.born = this.now; if (hold > 0) { b.wait ??= new Float32Array(b.n); b.kick ??= new Float32Array(b.n * 6); b.wait[i] = hold; b.kick.set(v, i * 6); b.kick.set(w, i * 6 + 3); b.state[i] = HELD; b.held++; return; } this.release(b, i, v, w, this.available > 0); }
  /** gives piece i a body at its present pose */
  private embody(b: Batch, i: number, v?: ArrayLike<number>, w?: ArrayLike<number>, asleep = false): boolean {
    const p = i * 7, q = b.pose, r = b.r[i], sf = b.surf[i], rest = sf === PS.metal ? .20 : sf === PS.wood ? .15 : sf === PS.stone ? .14 : .08; const id = this.P.add({ shape: this.shapeOf(b, i), pos: [q[p], q[p + 1], q[p + 2]], quat: [q[p + 3], q[p + 4], q[p + 5], q[p + 6]], mass: Math.max(.004, b.mass[i]), layer: b.layer, surface: sf, vel: v ? [v[0], v[1], v[2]] : undefined, angVel: w ? [w[0], w[1], w[2]] : undefined, linDamp: .02, angDamp: r < .06 ? .5 : sf === PS.stone ? .26 : .22, friction: b.friction >= 0 ? b.friction : undefined, restitution: rest, sleep: asleep || undefined, ccd: r < .12 && !!v && Math.hypot(v[0], v[1], v[2]) > 9, owner: b.o.owner ?? null, user: { debris: b, piece: i } });
    if (!id) { b.state[i] = REST; return false; } this.own(b, i, id); b.state[i] = asleep ? REST : LIVE; if (!asleep) b.live++; return true;
  }
  private disembody(b: Batch, i: number) { const id = b.body[i]; if (!id) return; const k = id & 0x7fffff, s = this.slotOf[k]; if (s >= 0) { this.slotOf[k] = -1; this.free.push(s); this.owner[s] = null as any; } this.P.remove(id); b.body[i] = 0; if (b.state[i] === LIVE) b.live--; b.state[i] = REST; this.bodies--; }
  /** frees bodies for n new pieces: oldest resting batches first. Returns how many bodies the caller may use */
  private room(n: number): number { const max = this.max; if (this.bodies + n > max) { const L = [...this.batches].filter(b => !b.busy && b.block < 0 && !b.held && !b.anim && b.body.some(x => x)).sort((x, y) => (x.live ? 1e6 : 0) + x.born - (y.live ? 1e6 : 0) - y.born); let need = this.bodies + n - max; for (const b of L) { if (need <= 0) break; if (b.live && this.now - b.born < 2.5) continue; const c = b.body.reduce((a, x) => a + (x ? 1 : 0), 0); this.freeze(b); need -= c; } } return this.available; }
  /** turns a batch into one static body; its pieces stop being simulated at once, the compound follows from the worker. What is still flying flies on without a body */
  freeze(b: Batch, only?: Uint8Array) {
    if (b.busy || b.dead || b.held || b.anim) return; const P = this.P; if (!P?.n) return; b.busy = true; const ids: number[] = [], parts: any[] = [];
    for (let i = 0; i < b.n; i++) { if (only && !only[i] || b.state[i] === GONE || b.state[i] === STAND || b.state[i] === HIDDEN || b.state[i] === LIVE && !b.body[i]) continue; if (b.body[i]) { P.poseNow(b.body[i], P0, Q0); b.pose.set(P0, i * 7); b.pose.set(Q0, i * 7 + 3); P.vel(b.body[i], V); if (V[0] * V[0] + V[1] * V[1] + V[2] * V[2] > .5) { P.angVel(b.body[i], W); this.disembody(b, i); this.fling(b, i, V, W); continue; } } const k = i * 7, q = b.pose; if (b.r[i] < .045) { this.disembody(b, i); this.bones(b, i, true); continue; } for (const pts of b.hulls?.[i] ?? [b.pts[i]]) { ids.push(i); parts.push({ shape: { type: 'hull', pts }, pos: [q[k] - b.origin[0], q[k + 1] - b.origin[1], q[k + 2] - b.origin[2]], quat: [q[k + 3], q[k + 4], q[k + 5], q[k + 6]], surface: b.surf[i] }); } }
    b.dirty = true; if (!parts.length) { b.busy = false; return; } for (const i of ids) { if (b.state[i] === SETTING) continue; if (b.body[i]) { P.setMotion(b.body[i], 'static'); if (b.state[i] === LIVE) b.live--; } b.state[i] = SETTING; this.bones(b, i, true); }
    const tok = ++b.tok; P.cookShapes([{ type: 'compound', parts }]).then(([s]: any[]) => { if (b.tok !== tok && !b.dead) { if (s) P.freeShape(s); return; } b.busy = false; if (b.dead) { if (s) P.freeShape(s); return; } if (!s) { for (const i of ids) if (b.state[i] === SETTING) b.state[i] = REST; return; } const id = P.add({ shape: s, pos: b.origin, motion: 'static', layer: LAYER.world, surface: b.surf[ids[0]], user: { debris: b, parts: ids } }); P.freeShape(s); b.block = id || -1; for (const i of ids) if (b.state[i] === SETTING) { this.disembody(b, i); b.state[i] = FROZEN; } }).catch((e: any) => { b.busy = false; console.warn('[destruct] freeze', e?.message ?? e); });
  }
  /** wakes a frozen batch: pieces within r of p become bodies again (all of them when p is missing) */
  thaw(b: Batch, p?: ArrayLike<number>, r = 1e9, kick?: (i: number, at: number[], v: number[]) => boolean) {
    if (b.block < 0 || b.busy || b.dead || !this.available) return;
    const near: { i: number; d: number }[] = [], keep = new Uint8Array(b.n);
    let left = 0;
    for (let i = 0; i < b.n; i++) {
      if (b.state[i] !== FROZEN) continue;
      const a = b.at(i, P0), d = p ? Math.hypot(a[0] - p[0], a[1] - p[1], a[2] - p[2]) : 0;
      if (d < r) near.push({ i, d });
      keep[i] = 1;
      left++;
    }
    if (!near.length) return;
    // Give the impact point first claim on the budget, regardless of mesh order.
    near.sort((a, b) => a.d - b.d);
    this.P.remove(b.block);
    b.block = -1;
    b.tok++;
    for (const { i } of near) {
      if (!this.available) break;
      V[0] = V[1] = V[2] = 0;
      kick?.(i, b.at(i, P0), V);
      if (this.embody(b, i, V)) { keep[i] = 0; left--; }
    }
    if (left) this.freeze(b, keep);
    b.born = this.now;
    b.rested = false;
    b.settle = 3;
  }
  /** the ground under resting pieces has changed (a wall was cut, a floor fell): who has lost his support falls, now and not at the next round of the patrol */
  stir(min: ArrayLike<number>, max: ArrayLike<number>) { for (const b of this.batches) { const c = b.chunk; if (b.o.animate || c.max[0] < min[0] || c.max[1] < min[1] || c.max[2] < min[2] || c.min[0] > max[0] || c.min[1] > max[1] || c.min[2] > max[2]) continue; b.sure = null; for (const d of [.35, 2]) this.hot.push({ b, t: this.now + d }); } }
  private hot: { b: Batch; t: number }[] = []; private patrol: { b: Batch; i: number; ok: Uint8Array; tok: number } | null = null; private round: Batch[] = [];
  /** batch by batch, some pieces per frame: does everything that rests still lie on something? Pieces that hang in the air come to life again */
  private support() {
    const P = this.P; let c = this.patrol; if (!c || c.b.dead) { const h = this.hot.findIndex(q => q.t <= this.now), b = h >= 0 ? this.hot.splice(h, 1)[0].b : (this.round.length ? this.round : this.round = [...this.batches]).pop(); if (!b || b.dead || b.o.animate || b.busy || b.held || b.live || b.flying) { this.patrol = null; return; } c = this.patrol = { b, i: 0, ok: new Uint8Array(b.n), tok: b.tok }; }
    const b = c.b, own = b.block > 0 ? b.block : null; if (b.busy || b.tok !== c.tok) { this.patrol = null; return; } for (let k = 0; k < 7 && c.i < b.n; c.i++) {
      const i = c.i, s = b.state[i], o = i * 7, p = b.pose; if (s !== REST && s !== FROZEN || b.body[i] || b.sure?.[i]) { c.ok[i] = 1; continue; } k++; P0[0] = p[o]; P0[1] = p[o + 1]; P0[2] = p[o + 2];
      if (s === REST) { P0[1] += b.r[i] * .6; c.ok[i] = P.raycast(P0, [0, -1, 0], b.r[i] * 1.6 + .12, REST_ON) ? 1 : 0; } else { P0[1] -= .03; Q0[0] = p[o + 3]; Q0[1] = p[o + 4]; Q0[2] = p[o + 5]; Q0[3] = p[o + 6]; c.ok[i] = P.overlapShape(this.shapeOf(b, i), P0, Q0, REST_ON, own, this.ov).length ? 1 : 0; }
    }
    if (c.i < b.n) return; this.patrol = null; const ok = c.ok, p = b.pose, st: number[] = []; let lost = 0; for (let i = 0; i < b.n; i++) if (ok[i]) st.push(i); else lost++; if (!lost) return;
    while (st.length && lost) { const a = st.pop()!, x = a * 7; for (let i = 0; i < b.n; i++) { if (ok[i]) continue; const y = i * 7, d = (b.r[a] + b.r[i]) * .9 + .03; if ((p[x] - p[y]) ** 2 + (p[x + 1] - p[y + 1]) ** 2 + (p[x + 2] - p[y + 2]) ** 2 < d * d) { ok[i] = 1; lost--; st.push(i); } } } // lies on a piece of the same heap that lies on something
    if (!lost) return; if (b.block > 0) { P.remove(b.block); b.block = -1; for (let i = 0; i < b.n; i++) if (b.state[i] === FROZEN) b.state[i] = REST; } b.sure ??= new Uint8Array(b.n); let room = this.available; const Z = [0, 0, 0]; for (let i = 0; i < b.n; i++) { if (ok[i] || b.body[i] || b.state[i] !== REST) continue; b.sure[i] = 1; b.rested = false; if (this.release(b, i, Z, Z, room > 0)) room--; } this.freeze(b, ok); b.dirty = true; b.settle = 3;
  }
  private ov: number[] = [];
  /** too many heaps: the oldest that nobody sees goes, otherwise crumbs and then the oldest heap sink into the ground */
  private trim(dt: number) {
    for (const b of this.batches) if (b.fade < 1) { b.fade -= dt * .8; if (b.fade <= 0) { this.remove(b); continue; } for (let i = 0; i < b.n; i++) { b.scaleNow = Math.max(.02, b.fade) * b.scale; this.bones(b, i); } b.dirty = true; }
    if (this.frame % 23) return; const cap = this.max * 11000, lim = Math.round(40 + this.max * .5); let tris = 0, n = 0; const L: { b: Batch; w: number }[] = [], cam = this.ctx.view.pos; for (const b of this.batches) { if (b.fade < 1) continue; n++; for (const p of b.parts) tris += p.lod[0] / 3; if (b.o.keep || b.tag?.fall || b.tag?.cliff !== undefined || b.o.animate || b.live || b.flying || b.held || b.busy || this.now - b.born < 12) continue; const d = Math.hypot(b.origin[0] - cam[0], b.origin[2] - cam[2]); L.push({ b, w: (this.now - b.born) * .02 + d * .06 + (b.tag?.crumbs ? 6 : 0) + (this.frame - b.seen > 30 ? 8 : 0) }); }
    if (tris < cap && n < lim) return; L.sort((x, y) => y.w - x.w); for (const { b } of L.slice(0, 3)) { if (this.frame - b.seen > 30) this.remove(b); else { b.fade = .999; if (b.block > 0) { this.P.remove(b.block); b.block = -1; } for (let i = 0; i < b.n; i++) this.disembody(b, i); } }
  }
  remove(b: Batch) { if (b.dead) return; b.dead = true; const S = this.ctx.gfx.scene; for (let i = 0; i < b.n; i++) { this.disembody(b, i); if (b.shape[i]) this.P?.freeShape({ ptr: b.shape[i] }); } if (b.block >= 0) this.P?.remove(b.block); for (const p of b.parts) S.geo.free(p.geo); S.freeBones(b.bone, 4 + b.n * 6); S.removeChunk(b.chunk); this.batches.delete(b); }
  /** everything but the cliff, which looks after itself */ clear() { for (const b of [...this.batches]) if (b.tag?.cliff === undefined) this.remove(b); }
  /** scripted motion again for a batch that had come to rest or was frozen */
  resume(b: Batch) { if (b.dead || !b.o.animate) return; b.tok++; b.busy = false; if (b.block >= 0) { this.P.remove(b.block); b.block = -1; } b.anim = 0; for (let i = 0; i < b.n; i++) { if (b.state[i] === GONE || b.state[i] === HIDDEN || b.state[i] === STAND) continue; this.disembody(b, i); b.state[i] = ANIM; b.anim++; } b.rested = false; b.age = 0; }
  /** takes one piece out of the world */
  drop(b: Batch, i: number) { this.disembody(b, i); if (b.state[i] === LIVE && b.fly) b.flying--; else if (b.state[i] === HELD) b.held--; else if (b.state[i] === ANIM) b.anim--; b.state[i] = GONE; this.bones(b, i, true); b.dirty = true; }

  // ---------------------------------------------------------------- every frame
  private bones(b: Batch, i: number, both = false) {
    const B = this.ctx.gfx.scene.bonesCpu, c = (b.bone + 4 + i * 3) * 4, d = c + b.n * 12, p = b.pose, k = i * 7; if (!both) B.copyWithin(d, c, c + 12); if (b.state[i] === GONE || b.state[i] === HIDDEN) { B.fill(0, c, c + 12); if (both) B.fill(0, d, d + 12); return; }
    const x = p[k + 3], y = p[k + 4], z = p[k + 5], w = p[k + 6]; const e = b.fade < 1 ? b.scaleNow : b.scale; B[c] = e * (1 - 2 * (y * y + z * z)); B[c + 1] = e * 2 * (x * y - z * w); B[c + 2] = e * 2 * (x * z + y * w); B[c + 3] = p[k] - b.origin[0]; B[c + 4] = e * 2 * (x * y + z * w); B[c + 5] = e * (1 - 2 * (x * x + z * z)); B[c + 6] = e * 2 * (y * z - x * w); B[c + 7] = p[k + 1] - b.origin[1]; B[c + 8] = e * 2 * (x * z - y * w); B[c + 9] = e * 2 * (y * z + x * w); B[c + 10] = e * (1 - 2 * (x * x + y * y)); B[c + 11] = p[k + 2] - b.origin[2]; if (both) B.copyWithin(d, c, c + 12);
  }
  private upload(b: Batch) { const S = this.ctx.gfx.scene, o = b.bone + 4, n = b.n * 6; device.queue.writeBuffer(S.bones, o * 16, S.bonesCpu.buffer as ArrayBuffer, o * 16, n * 16); b.dirty = false; }
  private bounds(b: Batch) { const mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9], p = b.pose; for (let i = 0; i < b.n; i++) { if (b.state[i] === GONE || b.state[i] === HIDDEN) continue; const r = b.r[i]; for (let a = 0; a < 3; a++) { const v = p[i * 7 + a]; if (v - r < mn[a]) mn[a] = v - r; if (v + r > mx[a]) mx[a] = v + r; } } if (mn[0] > mx[0]) { mn.fill(0); mx.fill(0); } b.chunk.min = mn; b.chunk.max = mx; }
  update(dt: number) {
    const t0 = performance.now(); this.frame++; this.now += dt; const P = this.P; const moved = this.moved; moved.length = 0;
    if (P?.n && dt > 0) {
      const A: Uint32Array = P.active(), F = this.frame; for (let k = 0; k < A.length; k++) { const id = A[k], s = this.slotOf[id & 0x7fffff]; if (s < 0) continue; const b = this.owner[s], i = this.index[s]; if (!b || b.body[i] !== id || b.state[i] !== LIVE && b.state[i] !== REST) continue; if (b.state[i] === REST) { b.state[i] = LIVE; b.live++; b.rested = false; } this.stamp[s] = F; P.pose(id, P0, Q0); const o = i * 7, q = b.pose; q[o] = P0[0]; q[o + 1] = P0[1]; q[o + 2] = P0[2]; q[o + 3] = Q0[0]; q[o + 4] = Q0[1]; q[o + 5] = Q0[2]; q[o + 6] = Q0[3]; this.bones(b, i); b.dirty = true; if (P0[1] < b.origin[1] - 60) this.drop(b, i); else if (b.kids) { const L = b.lastY!, w = P0[1]; if (b.kids.has(i)) { const vy = L[i] ? (w - L[i]) / dt : 0, k = b.kick2 ??= new Float32Array(b.n); if (k[i] < -(b.o.brittle ?? 1.6) && vy > k[i] * .45 && this.landed(b, i)) this.burst(b, i, k[i]); else { L[i] = w; k[i] = vy; } } } }
      for (const b of this.batches) { if (b.live > 0) for (let i = 0; i < b.n; i++) { const id = b.body[i]; if (!id || b.state[i] !== LIVE) continue; const s = this.slotOf[id & 0x7fffff]; if (this.stamp[s] === F) continue; P.pose(id, P0, Q0); b.pose.set(P0, i * 7); b.pose.set(Q0, i * 7 + 3); b.state[i] = REST; b.live--; this.bones(b, i); b.dirty = true; b.settle = 2; } if (b.flying) this.ballistic(b, dt); }
      for (const b of this.batches) { b.age += dt; if (b.held) this.hang(b, dt); if (b.anim) this.play(b); if (!b.rested && !b.live && !b.flying && !b.held && !b.anim && b.age > .5) { b.rested = true; b.o.onRest?.(b); } }
      this.support(); this.trim(dt);
    }
    for (const b of this.batches) { if (b.settle > 0 && --b.settle === 0) { for (let i = 0; i < b.n; i++) if (b.state[i] !== LIVE) this.bones(b, i, true); b.dirty = true; } if (b.dirty) { if ((this.frame + b.bone) % 3 === 0 || this.frame - b.fresh < 3) this.bounds(b); this.upload(b); } }
    this.ms = this.ms * .95 + (performance.now() - t0) * .05;
  }
  /** has it really met the ground? A jolt from a car or a joint slows a falling pole down as well */
  private landed(b: Batch, i: number) { const o = i * 7, q = b.pose; return !!this.P.raycast([q[o], q[o + 1] + .15, q[o + 2]], [0, -1, 0], b.r[i] + .45, b.o.surface === PS.glass ? REST_ON : LAYER.world, b.body[i]); }
  /** a pane fragment meets the ground: what is hidden inside it takes over */
  private burst(b: Batch, i: number, vy: number) { const K = b.kids!.get(i)!; b.kids!.delete(i); const p = i * 7, q = b.pose, x = q[p], y = q[p + 1], z = q[p + 2], Q = [q[p + 3], q[p + 4], q[p + 5], q[p + 6]]; if (b.body[i]) this.P.vel(b.body[i], V);
    else { V[0] = b.fly![i * 6]; V[2] = b.fly![i * 6 + 2]; }
    const vx = V[0], vz = V[2], up = Math.min(1.5, -vy * .2); this.drop(b, i); const seen = new Set<Batch>(); for (const k of K) { const c = k.b; if (c.dead || c.state[k.i] !== HIDDEN) continue; const m = c.com[k.i], n = b.com[i]; rot(Q, m[0] - n[0], m[1] - n[1], m[2] - n[2], P0); const o = k.i * 7, s = c.pose; s[o] = x + P0[0]; s[o + 1] = y + P0[1] + .012; s[o + 2] = z + P0[2]; for (let a = 0; a < 4; a++) s[o + 3 + a] = Q[a]; const an = Math.random() * 6.283, h = up * (.25 + .9 * Math.random()); V[0] = vx * .45 + Math.cos(an) * h; V[1] = up * (.3 + .8 * Math.random()); V[2] = vz * .45 + Math.sin(an) * h; W[0] = (Math.random() - .5) * 12; W[1] = (Math.random() - .5) * 8; W[2] = (Math.random() - .5) * 12; c.hidden--; c.state[k.i] = REST; this.release(c, k.i, V, W, false); this.bones(c, k.i, true); c.dirty = true; c.rested = false; seen.add(c); } for (const c of seen) this.bounds(c); }
  /** pieces that hang for a moment before they come loose */
  private hang(b: Batch, dt: number) { const w = b.wait!; let room = this.available; for (let i = 0; i < b.n; i++) { if (b.state[i] !== HELD || (w[i] -= dt) > 0) continue; b.held--; b.state[i] = REST; for (let a = 0; a < 3; a++) { V[a] = b.kick![i * 6 + a]; W[a] = b.kick![i * 6 + 3 + a]; } if (this.release(b, i, V, W, room > 0)) room--; } }
  private play(b: Batch) { for (let i = 0; i < b.n; i++) { if (b.state[i] !== ANIM) continue; if (!b.o.animate!(i, b.age, b.pose, i * 7)) { b.state[i] = REST; b.anim--; b.settle = 2; } this.bones(b, i); } b.dirty = true; }
  /** lets every piece of a held batch go at once */
  letGo(b: Batch) { if (b.wait) b.wait.fill(0); }
  private moved: Batch[] = []; private stamp = new Int32Array(8192);
  /** grains without a body: fall, bounce once, lie still */
  private ballistic(b: Batch, dt: number) {
    const F = b.fly!, P = this.P; dt = Math.min(dt, .05); for (let i = 0; i < b.n; i++) { if (b.state[i] !== LIVE || b.body[i]) continue; const k = i * 6, o = i * 7, p = b.pose; F[k + 1] -= 9.81 * dt; const vx = F[k], vy = F[k + 1], vz = F[k + 2], l = Math.hypot(vx, vy, vz) || 1e-6, d = l * dt; P0[0] = p[o]; P0[1] = p[o + 1]; P0[2] = p[o + 2]; V[0] = vx / l; V[1] = vy / l; V[2] = vz / l;
      let h = P?.n && (d > .004 || (this.frame + i) % 4 === 0) ? P.raycast(P0, V, d + b.r[i] * .5, LAYER.world) : null; if (h && b.o.carpet && h.user?.dx) h = null; if (h) { const n = h.normal, vn = vx * n[0] + vy * n[1] + vz * n[2]; p[o] = h.point[0] + n[0] * b.r[i] * .3; p[o + 1] = h.point[1] + n[1] * b.r[i] * .3; p[o + 2] = h.point[2] + n[2] * b.r[i] * .3;
        // Falling panes can be on a simple path when hundreds of shards land together.
        if (n[1] > .5 && vy < -(b.o.brittle ?? 1.6) && b.kids?.has(i)) {
          this.burst(b, i, vy);
          continue;
        }
        const e = 1.22, fr = .55; for (let a = 0; a < 3; a++) F[k + a] = (F[k + a] - vn * n[a] * e) * fr; for (let a = 3; a < 6; a++) F[k + a] *= .4; if (n[1] > .5 && Math.abs(vn) < .9) { b.state[i] = REST; b.flying--; b.settle = 2; this.flat(b, i, n, h.point); } } else { p[o] += vx * dt; p[o + 1] += vy * dt; p[o + 2] += vz * dt; if (p[o + 1] < b.origin[1] - 40) { b.state[i] = GONE; b.flying--; } }
      const wx = F[k + 3], wy = F[k + 4], wz = F[k + 5], x = p[o + 3], y = p[o + 4], z = p[o + 5], w = p[o + 6], h2 = dt * .5; p[o + 3] += (wx * w + wy * z - wz * y) * h2; p[o + 4] += (wy * w + wz * x - wx * z) * h2; p[o + 5] += (wz * w + wx * y - wy * x) * h2; p[o + 6] -= (wx * x + wy * y + wz * z) * h2; const m = 1 / Math.hypot(p[o + 3], p[o + 4], p[o + 5], p[o + 6]); for (let a = 3; a < 7; a++) p[o + a] *= m; this.bones(b, i); b.dirty = true; }
  }
  /** lay a grain on its broad side, touching the ground at `at` */
  private flat(b: Batch, i: number, n: ArrayLike<number>, at: ArrayLike<number>) { const o = i * 7, p = b.pose, q = [p[o + 3], p[o + 4], p[o + 5], p[o + 6]]; const a = b.pts[i]; let best = 1e9, ax = [0, 0, 1]; for (const e of [[1, 0, 0], [0, 1, 0], [0, 0, 1]]) { let lo = 1e9, hi = -1e9; for (let k = 0; k < a.length; k += 3) { const d = a[k] * e[0] + a[k + 1] * e[1] + a[k + 2] * e[2]; if (d < lo) lo = d; if (d > hi) hi = d; } if (hi - lo < best) { best = hi - lo; ax = e; } } const w = rot(q, ax[0], ax[1], ax[2], [0, 0, 0]); let c = w[0] * n[0] + w[1] * n[1] + w[2] * n[2]; if (c < 0) { w[0] = -w[0]; w[1] = -w[1]; w[2] = -w[2]; c = -c; } const rx = w[1] * n[2] - w[2] * n[1], ry = w[2] * n[0] - w[0] * n[2], rz = w[0] * n[1] - w[1] * n[0], s = 1 + c, l = 1 / Math.hypot(rx, ry, rz, s), X = rx * l, Y = ry * l, Z = rz * l, S = s * l; p[o + 3] = S * q[0] + X * q[3] + Y * q[2] - Z * q[1]; p[o + 4] = S * q[1] - X * q[2] + Y * q[3] + Z * q[0]; p[o + 5] = S * q[2] + X * q[1] - Y * q[0] + Z * q[3]; p[o + 6] = S * q[3] - X * q[0] - Y * q[1] - Z * q[2]; const Q = [p[o + 3], p[o + 4], p[o + 5], p[o + 6]]; let lo = 1e9; for (let k = 0; k < a.length; k += 3) { rot(Q, a[k], a[k + 1], a[k + 2], w); lo = Math.min(lo, w[0] * n[0] + w[1] * n[1] + w[2] * n[2]); } for (let k = 0; k < 3; k++) p[o + k] = at[k] - n[k] * (lo + .001); }

  // ---------------------------------------------------------------- drawing (hooks of the renderer)
  /** detail by distance; with very many pieces in view it falls off earlier (press 1 … 4) */
  private lodOf(d: number) { d *= this.press; return d < 22 ? 0 : d < 55 ? 1 : 2; } private press = 1; private drawn = 0;
  private draw(r: Renderer, pass: GPURenderPassEncoder, view: number, key: string, classes: string[]) {
    if (!this.batches.size) return; const R = r as any, S = r.scene, cam = r.view.pos; this.vis.length = 0; for (const b of this.batches) { if (b.mute) continue; const c = b.chunk, dx = Math.max(c.min[0] - cam[0], 0, cam[0] - c.max[0]), dy = Math.max(c.min[1] - cam[1], 0, cam[1] - c.max[1]), dz = Math.max(c.min[2] - cam[2], 0, cam[2] - c.max[2]), d = Math.sqrt(dx * dx + dy * dy + dz * dz); if (d > (view > 1 ? Math.min(b.maxDist, 70) : b.maxDist) || !R.inView(view, c.min, c.max)) continue; c.sort = d; if (!view) b.seen = this.frame; this.vis.push(b); }
    if (!this.vis.length) return; if (classes === CLS_GLASS) this.vis.sort((a, b) => b.chunk.sort - a.chunk.sort);
    for (const cls of classes) { let set = false, page = -1; for (const b of this.vis) for (const p of b.parts) { if (p.cls !== cls) continue; if (!set) { pass.setPipeline(R.pipes[key + cls].skin); set = true; } if (p.geo.page !== page) { page = p.geo.page; const g = S.geo.pages[page]; pass.setVertexBuffer(0, g.vb); pass.setVertexBuffer(1, g.sb!); pass.setIndexBuffer(g.ib, 'uint32'); } const n = p.lod[Math.min(p.lod.length - 1, this.lodOf(b.chunk.sort) + (view > 1 ? 1 : 0))]; if (n) { if (!view) this.drawn += n / 3; pass.drawIndexed(n, 1, p.geo.ibase, p.geo.vbase, b.chunk.slot); r.stats.draws++; } } }
  }
  gbuffer(r: Renderer, pass: GPURenderPassEncoder) { const B = this.max * 1500; this.press = this.drawn > B ? Math.min(4, this.press * 1.05) : this.drawn < B * .65 ? Math.max(1, this.press * .98) : this.press; this.drawn = 0; this.draw(r, pass, 0, 'm:', CLS_SOLID); }
  shadow(r: Renderer, pass: GPURenderPassEncoder, c: number) { this.draw(r, pass, 1 + c, 's:', CLS_SOLID); }
  forward(r: Renderer, pass: GPURenderPassEncoder) { this.draw(r, pass, 0, 'm:', CLS_GLASS); }
  stats() { let live = 0, frozen = 0, pieces = 0; for (const b of this.batches) { live += b.live; if (b.block >= 0) frozen++; pieces += b.n; } return { batches: this.batches.size, pieces, bodies: this.bodies, live, frozen, ms: +this.ms.toFixed(3) }; }
}
