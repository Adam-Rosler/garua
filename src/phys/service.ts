// ctx.physics. Body handles are Jolt BodyIDs (index + sequence number) as unsigned numbers; 0 never is a body.
// The per-step work (poses, contacts, queries, characters) runs in tools/phys/garua.cpp; this file is the typed surface around it.
import type { Ctx, PhysicsService, BodyDesc, V3Like, Q4Like, Hit, CharBody, Entity } from '../core/types';
import { LAYER, PS } from '../core/types';
import { bootJolt, objLayer, MAX_BODIES, type Native } from './jolt';
import { encode, words, DENSITY, FRICTION, BOUNCE, type ShapeX } from './shapes';
import { cookVersion, putMesh, type Cooked } from './cook';
import { Character, type CharDesc } from './character';
import { Contacts, type ContactX, type Scrape } from './contacts';
import { Rope, type RopeDesc } from './rope';
import { Ragdoll, type RagSkel, type RagPose, type RagOpt } from './ragdoll';
import { PropShapes, type PropKey, type PropShape } from './propshape';
import { Chain, type ChainDesc } from './chain';

export const IDX = 0x7fffff;
const QOUT = 1024;
/** what a static or dynamic body carries on the JS side */
interface Meta { sub: Uint32Array | null; user: any; /** true: raw sub index is a triangle, not a part */ mesh: boolean; owner: Entity | null }
interface Bind { inst: number; sx: number; sy: number; sz: number; ox: number; oy: number; oz: number; q: Q4Like | null }
export interface BodyDescX extends Omit<BodyDesc, 'shape'> {
  shape: ShapeX; /** returned as hit.user */ user?: any; /** who threw / owns it: `source` of the damage it does */ owner?: Entity | null;
  /** N·s one contact can put into it before it gives way: a static body then stops blocking (the striker only loses that much momentum) and a contact with `broke` is reported */ breakImpulse?: number;
  /** collide with these LAYER bits only (default: table of the layer) */ collides?: number; /** no contact events */ silent?: boolean;
  /** ½·ρ·Cd·A/m in 1/m; default from size and mass. 0 = no air drag, ~5 = sheet of paper */ aero?: number; /** false: never ask the breaker about this static body */ breakable?: boolean; /** keep the body out of the world until enable() */ disabled?: boolean; /** true: starts asleep; false = default: starts awake and goes to sleep when it has come to rest. Only a weightless body (gravity 0: door leaves that their owner draws) stays awake with false. In general: set(id, 'canSleep', false) */ sleep?: boolean;
}
export interface HitX extends Hit { /** the ray leaves the thing here */ exit?: boolean }
export interface MeshOpt { origin?: V3Like; quat?: Q4Like; surface?: number | Uint8Array; sub?: Uint32Array | null; layer?: number; entity?: Entity | null; user?: any; /** build at once on this thread (tiny meshes, tests) */ sync?: boolean; priority?: number; breakable?: boolean; friction?: number }
export type JointType = 'fixed' | 'hinge' | 'ball' | 'slider' | 'distance';
export interface JointDesc {
  type: JointType; a: number; /** 0 = world (either of them) */ b: number; pos: V3Like; axis?: V3Like; /** hinge: right-handed angle about `axis`, slider: way along it, of the body that is not the world; between two bodies of b against a; 0 = as they are now */ min?: number; max?: number; motor?: number; breakImpulse?: number;
  /** N·m·s; default breakImpulse × 0.35 m for fixed and hinge joints */ breakTorque?: number; /** N·m (hinge) or N (slider) */ friction?: number; /** soft limits / springy distance */ spring?: { freq: number; damp: number }; /** second anchor of a distance joint (default: centre of a) */ pos2?: V3Like; /** max motor torque / force */ motorForce?: number;
}
export interface BlastHit { body: number; entity: Entity | null; dist: number; /** 0..1 after distance and cover */ k: number; /** 0..1 how much of it saw the blast */ open: number; impulse: number; dir: number[] }
const JT: Record<JointType, number> = { fixed: 0, hinge: 1, ball: 2, slider: 3, distance: 4 };

/** length of a query: Infinity is welcome, rays longer than the city are not needed */ const far = (d: number) => d < 2e4 ? d : d > 0 ? 2e4 : 0;

export class Phys implements PhysicsService {
  J: any = null; system: any = null; bodyInterface: any = null; jolt: any = null; n!: Native; ready: Promise<void>; private done!: () => void; flavour = '';
  /** heap views; use hv() before reading, WASM memory may have grown */ F = new Float32Array(0); U = new Uint32Array(0); io = 0; private curP = 0; private prevP = 0; private actP = 0; private evP = 0;
  private id = new Uint32Array(MAX_BODIES); lay = new Uint16Array(MAX_BODIES); private meta: (Meta | null)[] = new Array(MAX_BODIES).fill(null); private bind: (Bind | null)[] = new Array(MAX_BODIES).fill(null);
  private waiting = new Map<number, { p: Promise<void>; stop: AbortController }>(); /** which order for the collision of a body is the newest: workers do not finish in turn */ private order = new Uint32Array(MAX_BODIES); private actN = 0; private vehN = 0; private count = 0; private statics = 0; ms = 0; msMax = 0; /** ms of the last step */ lastMs = 0; tick = 0;
  /** collision sub steps while fewer than `calm` bodies are awake (tall stacks need them), or a simulated (not railed) vehicle is … */ steps = 2; calm = 240; /** … unless more bodies than this are awake (collapse in the middle of traffic) */ busy = 420;
  chars = new Set<Character>(); ropes = new Set<Rope>(); rags = new Set<Ragdoll>(); contacts = new Contacts(this); private jointCb = new Map<number, (impulse: number) => void>();
  private waterFn: ((x: number, z: number) => number) | null = null; /** bodies above this height are asked for water only now and then */ waterTop = 6; private flow = [0, 0]; /** steady wind; null = from ctx.env */ wind: V3Like | null = null; /** wind of this step at the camera */ windNow: V3Like = [0, 0, 0]; private w3 = [0, 0, 0];
  constructor(public ctx: Ctx) { this.ready = new Promise(r => this.done = r); }

  async init() {
    const b = await bootJolt(); this.J = b.J; this.jolt = b.jolt; this.system = b.system; this.bodyInterface = b.bi; this.n = b.n; this.flavour = b.flavour; this.F = this.J.HEAPF32; this.U = this.J.HEAPU32;
    const n = this.n; this.io = n.io() >> 2; this.curP = n.poses(0) >> 2; this.prevP = n.poses(1) >> 2; this.actP = n.active() >> 2; this.F.set(DENSITY, n.tables(0) >> 2); this.F.set(FRICTION, n.tables(1) >> 2); this.F.set(BOUNCE, n.tables(2) >> 2); this.contacts.init(); if (typeof document !== 'undefined') await this.props.load(); this.done(); if (this.props.size) this.props.warm(l => this.cookShapes(l, -20), r => this.freeShape(r)).catch(e => console.warn('[physics] prop shapes', e?.message ?? e));
  }
  /** fresh heap views (the old ones are detached after the memory has grown) */
  hv(): Float32Array { if (this.F.length === 0 || this.F.buffer !== this.J.HEAPF32.buffer) { this.F = this.J.HEAPF32; this.U = this.J.HEAPU32; } return this.F; }
  has(id: number) { return id > 0 && this.id[id & IDX] === (id >>> 0); }
  /** Jolt Body object (for VehicleConstraint and friends); only valid until the body is removed */
  bodyOf(id: number): any { return this.has(id) ? this.J.wrapPointer(this.n.body(id), this.J.Body) : null; }
  layerOf(id: number) { return this.has(id) ? this.lay[id & IDX] : 0; }
  userOf(id: number) { return this.has(id) ? this.meta[id & IDX]?.user : undefined; } ownerOf(id: number): Entity | null { return this.has(id) ? this.meta[id & IDX]?.owner ?? null : null; }
  setOwner(id: number, e: Entity | null) { if (this.has(id)) (this.meta[id & IDX] ??= { sub: null, user: undefined, mesh: false, owner: null }).owner = e; }

  // ---------------------------------------------------------------- shapes
  /** builds a shape once for many bodies: add({ shape: P.makeShape(...) }). Equal descriptions are shared automatically, so this is only needed for big hull sets */
  makeShape(s: ShapeX): { type: 'ref'; ptr: number } { const len = words(s); this.hv(); if (len < 60000) { encode(s, this.F, this.U, this.io + 2048); return { type: 'ref', ptr: this.n.shape((this.io + 2048) * 4, len) }; } const p = this.n.malloc(len * 4); this.hv(); encode(s, this.F, this.U, p >> 2); const r = this.n.shape(p, len); this.n.free(p); return { type: 'ref', ptr: r }; }
  freeShape(s: { ptr: number }) { if (s.ptr) this.n.shape_free(s.ptr); s.ptr = 0; }
  /** shapes from a worker (cookShape) */
  shapeFrom(c: Cooked): { type: 'ref'; ptr: number } | null { const p = this.restore(c); return p ? { type: 'ref', ptr: p } : null; }
  /** builds many shapes in a worker, e.g. all pieces of a pre-fractured prop */
  async cookShapes(list: ShapeX[], priority = 0): Promise<({ type: 'ref'; ptr: number } | null)[]> { const r = await this.ctx.jobs.run<(Cooked | null)[]>('phys.shapes', { shapes: list }, { priority }); return r.map(c => c ? this.shapeFrom(c) : null); }
  shapeInfo(s: { ptr: number }) { const v = this.n.shape_info(s.ptr), F = this.hv(), o = this.io; const c = [F[o + 6], F[o + 7], F[o + 8]]; return { volume: v, min: [F[o] + c[0], F[o + 1] + c[1], F[o + 2] + c[2]], max: [F[o + 3] + c[0], F[o + 4] + c[1], F[o + 5] + c[2]], com: c }; }
  private restore(c: Cooked): number { if (c.v !== cookVersion) throw new Error('[physics] cooked shape has version ' + c.v + ', expected ' + cookVersion); const p = this.n.malloc(c.bin.length); this.J.HEAPU8.set(c.bin, p); const s = this.n.restore(p, c.bin.length); this.n.free(p); if (!s) console.warn('[physics] cooked shape is damaged'); return s; }

  /** shapes of the catalogue props */ readonly props = new PropShapes(s => this.makeShape(s));
  /** real collision shape of a catalogue prop (manifest record or id): body origin = model origin, no instOffset. null = unknown, use the manifest collider. Built once per prop and scale, then free */
  propShape(k: PropKey, scale = 1, mirror = false): PropShape | null { return this.n ? this.props.get(k, scale, mirror) : null; }

  // ---------------------------------------------------------------- bodies
  private oddities = 0;
  /** an arithmetic accident of somebody else (NaN, infinite) must not spread through the world: the call is ignored and reported */
  sane(v: ArrayLike<number>, what: string, lim = 1e6): boolean { if (Math.abs(v[0]) + Math.abs(v[1]) + Math.abs(v[2]) < lim) return true; if (this.oddities++ < 8) console.warn(`[physics] ${what}(${v[0]}, ${v[1]}, ${v[2]}) ignored`, new Error().stack?.split('\n').slice(2, 6).map(s => s.trim()).join(' < ')); return false; }
  private register(id: number, layer: number, meta: Meta | null) { const i = id & IDX; this.id[i] = id; this.lay[i] = layer; this.meta[i] = meta; this.bind[i] = null; this.count++; if (this.wetB) this.wetB[i * 8 + 7] = -1e9; }
  add(d0: BodyDesc | BodyDescX): number {
    const d = d0 as BodyDescX; if (!this.n || !this.sane(d.pos, 'add')) return 0; if (d.vel) this.sane(d.vel, 'add vel', 1e5); if (d.angVel) this.sane(d.angVel, 'add angVel', 1e5); if (d.quat) this.sane(d.quat, 'add quat', 9); const mt = d.motion === 'static' ? 0 : d.motion === 'kinematic' ? 1 : 2, layer = d.layer ?? (mt === 0 ? LAYER.world : LAYER.dynamic); this.hv(); const F = this.F, U = this.U, o = this.io, q = d.quat, v = d.vel, w = d.angVel, sh = d.shape as any;
    F[o] = d.pos[0]; F[o + 1] = d.pos[1]; F[o + 2] = d.pos[2]; if (q) { F[o + 3] = q[0]; F[o + 4] = q[1]; F[o + 5] = q[2]; F[o + 6] = q[3]; } else { F[o + 3] = F[o + 4] = F[o + 5] = 0; F[o + 6] = 1; }
    F[o + 7] = v ? v[0] : 0; F[o + 8] = v ? v[1] : 0; F[o + 9] = v ? v[2] : 0; F[o + 10] = w ? w[0] : 0; F[o + 11] = w ? w[1] : 0; F[o + 12] = w ? w[2] : 0;
    F[o + 13] = d.mass ?? 0; F[o + 14] = d.friction ?? -1; F[o + 15] = d.restitution ?? -1; F[o + 16] = d.linDamp ?? .015; F[o + 17] = d.angDamp ?? (sh.type === 'sphere' ? .2 : sh.type === 'cylinder' || sh.round ? .25 : .08); F[o + 18] = d.gravity ?? 1; F[o + 19] = d.surface ?? 0; F[o + 20] = d.breakImpulse ?? 0; F[o + 21] = d.aero ?? -1;
    U[o + 22] = objLayer(layer, d.collides); const sensor = !!d.sensor || layer === LAYER.sensor || layer === LAYER.foliage; U[o + 23] = (d.ccd ? 1 : 0) | (d.sleep === true ? 2 : 0) | (sensor ? 4 : 0) | (d.sleep === false && d.gravity === 0 ? 8 : 0) | (d.silent ? 16 : 0) | (mt === 0 && d.breakable !== false ? 32 : 0) | (d.disabled ? 64 : 0) | (d.ccd === false ? 256 : 0);
    const len = words(sh); let id = 0; if (len < 100000) { encode(sh, F, U, o + 24); id = this.n.add(mt, len) >>> 0; } else { const r = this.makeShape(sh); encode(r, this.hv(), this.U, o + 24); id = this.n.add(mt, 2) >>> 0; this.freeShape(r); }
    if (!id) { if (this.oddities++ < 8) console.warn(this.count > 24000 ? '[physics] body limit reached' : '[physics] add: a moving body of more than 300 m is ignored', new Error().stack?.split('\n').slice(2, 6).map(s => s.trim()).join(' < ')); return 0; } this.register(id, layer, d.user !== undefined || d.owner ? { sub: null, user: d.user, mesh: false, owner: d.owner ?? null } : null); if (mt === 0) this.statics++;
    if (d.entity) { this.ctx.ents.bind(id, d.entity); d.entity.body ??= id; } if (sh.float !== undefined && mt === 2) this.n.set(id, 4, sh.float); if (d.inst !== undefined) this.bindInst(id, d.inst, d.instScale, d.instOffset); return id;
  }
  /** static triangle mesh. Built in a worker; the id is valid at once, the collision a few frames later: see solid() / whenSolid() */
  addMesh(pos: Float32Array, idx: Uint32Array, o: MeshOpt = {}): number {
    if (!this.n) return 0; const nt = Math.floor(idx.length / 3), per = typeof o.surface === 'object' ? o.surface as Uint8Array : null; const id = this.stat(o, per ? PS.concrete : (o.surface as number | undefined) ?? PS.concrete); if (!id || !nt) return id;
    if (o.sync || nt <= 48 || !this.ctx.jobs) { this.setShape(id, this.meshNow(pos, idx, per)); return id; }
    const p = new Float32Array(pos), i = new Uint32Array(idx), s = per ? new Uint8Array(per) : null; const t: Transferable[] = [p.buffer, i.buffer]; if (s) t.push(s.buffer);
    const stop = new AbortController(), k = ++this.order[id & IDX], mine = () => this.has(id) && this.order[id & IDX] === k; this.waiting.set(id, { stop, p: this.ctx.jobs.run<Cooked | null>('phys.cook', { pos: p, idx: i, surf: s }, { priority: o.priority ?? 2, transfer: t, signal: stop.signal }).then(c => { if (c && mine()) this.setShape(id, this.restore(c)); }).catch(e => { if (!mine()) return; console.warn('[physics] cook failed, building on the main thread', e?.message ?? e); this.setShape(id, this.meshNow(pos, idx, per)); }).finally(() => this.waiting.delete(id)) }); return id;
  }
  /** static mesh from your own worker (cookMesh in cook.ts): no second round trip, about 0.05 ms */
  addCooked(c: Cooked, o: MeshOpt = {}): number { if (!this.n) return 0; const id = this.stat({ ...o, sub: o.sub ?? c.sub }, (typeof o.surface === 'number' ? o.surface : c.surface) ?? PS.concrete, c.tris > 0); if (id) this.setShape(id, this.restore(c)); return id; }
  /** swaps the collision of a static mesh body in one go (damaged walls): old shape stays until the new one is there */
  updateMesh(id: number, pos: Float32Array, idx: Uint32Array, o: { surface?: number | Uint8Array; sub?: Uint32Array | null; sync?: boolean } = {}): Promise<void> {
    if (!this.has(id)) return Promise.resolve(); const per = typeof o.surface === 'object' ? o.surface as Uint8Array : null, m = this.meta[id & IDX], k = ++this.order[id & IDX], mine = () => this.has(id) && this.order[id & IDX] === k; const fin = (s: number) => { if (m) m.sub = o.sub ?? null; if (typeof o.surface === 'number') this.n.set(id, 8, o.surface); this.setShape(id, s); };
    if (o.sync || idx.length <= 144) { fin(this.meshNow(pos, idx, per)); return Promise.resolve(); }
    return this.ctx.jobs.run<Cooked | null>('phys.cook', { pos: new Float32Array(pos), idx: new Uint32Array(idx), surf: per ? new Uint8Array(per) : null, fast: true }, { priority: 6 }).then(c => { if (mine()) fin(c ? this.restore(c) : 0); }, () => { if (mine()) fin(this.meshNow(pos, idx, per)); });
  }
  updateCooked(id: number, c: Cooked | null) { if (!this.has(id)) return; this.order[id & IDX]++; const m = this.meta[id & IDX]; if (m) m.sub = c?.sub ?? null; if (c?.surface !== undefined) this.n.set(id, 8, c.surface); this.setShape(id, c ? this.restore(c) : 0); }
  private stat(o: MeshOpt, surface: number, mesh = true): number {
    if (o.origin && !this.sane(o.origin, 'addMesh origin')) return 0; this.hv(); const F = this.F, U = this.U, b = this.io, p = o.origin, q = o.quat, layer = o.layer ?? LAYER.world; F.fill(0, b, b + 24); if (p) { F[b] = p[0]; F[b + 1] = p[1]; F[b + 2] = p[2]; } if (q) { F[b + 3] = q[0]; F[b + 4] = q[1]; F[b + 5] = q[2]; F[b + 6] = q[3]; } else F[b + 6] = 1;
    F[b + 13] = 1000; F[b + 14] = o.friction ?? -1; F[b + 15] = -1; F[b + 18] = 1; F[b + 19] = surface; U[b + 22] = objLayer(layer); U[b + 23] = 64 | (o.breakable !== false ? 32 : 0) | (layer === LAYER.foliage || layer === LAYER.sensor ? 4 : 0); F[b + 24] = 11;
    const id = this.n.add(0, 1) >>> 0; if (!id) { console.warn('[physics] body limit reached'); return 0; } this.register(id, layer, { sub: o.sub ?? null, user: o.user, mesh, owner: null }); this.statics++; if (o.entity) { this.ctx.ents.bind(id, o.entity); o.entity.body ??= id; } return id;
  }
  private meshNow(pos: ArrayLike<number>, idx: ArrayLike<number>, surf: Uint8Array | null): number { const nv = Math.floor(pos.length / 3), nt = Math.floor(idx.length / 3), p = this.n.malloc(nv * 12 + nt * 13); putMesh(this.J, p, pos, idx, surf); const s = this.n.mesh(p, nv, p + nv * 12, nt, surf ? p + nv * 12 + nt * 12 : 0); this.n.free(p); return s; }
  private setShape(id: number, s: number) { if (!s) { this.n.enable(id, 0); return; } this.n.set_shape(id, s, 0); this.n.shape_free(s); }
  /** true when the collision of a mesh body is really there */
  solid(id: number) { return this.has(id) && !this.waiting.has(id); }
  whenSolid(ids: number | number[]): Promise<void> { const p = (Array.isArray(ids) ? ids : [ids]).map(i => this.waiting.get(i)?.p).filter(Boolean); return Promise.all(p).then(() => { }); }
  /** track a body that was created through the J API (surface = PS id): contacts, queries and pose() then work as usual */
  adopt(id: number, layer: number, surface: number, e?: Entity | null): number { id >>>= 0; this.n.adopt(id, surface); this.register(id, layer, null); if (e) this.ctx.ents.bind(id, e); return id; }
  /** @internal */ adoptProxy(id: number, layer: number) { this.register(id, layer, null); }
  private forget(id: number) { const i = id & IDX; this.id[i] = 0; this.meta[i] = null; this.bind[i] = null; this.ctx.ents.bind(id, null); this.count--; }
  /** stop tracking a body that somebody else destroys */
  disown(id: number) { this.walkerOf.delete(id); if (this.has(id)) this.forget(id); }
  remove(id: number) { if (!this.has(id)) return; const w = this.waiting.size ? this.waiting.get(id) : undefined; this.n.remove(id); this.forget(id); if (w) { this.waiting.delete(id); w.stop.abort(); } }
  /** take a body out of the world / put it back (keeps id, joints must be gone) */
  enable(id: number, on: boolean) { if (this.has(id)) this.n.enable(id, on ? 1 : 0); }
  /** instance `inst` follows the body: model origin at `off` in body space, turned by `quat` */
  bindInst(id: number, inst: number, scale?: number | V3Like, off?: V3Like, quat?: Q4Like) { if (!this.has(id)) return; const i = id & IDX, s = scale ?? 1; this.bind[i] = inst < 0 ? null : { inst, sx: typeof s === 'number' ? s : s[0], sy: typeof s === 'number' ? s : s[1], sz: typeof s === 'number' ? s : s[2], ox: off?.[0] ?? 0, oy: off?.[1] ?? 0, oz: off?.[2] ?? 0, q: quat ?? null }; this.place(id); }

  // ---------------------------------------------------------------- state
  /** interpolated render pose of the body origin */
  pose(id: number, p: number[], q: number[]) {
    const i = id & IDX; if (this.id[i] !== (id >>> 0)) return; const F = this.hv(), a = this.prevP + i * 8, c = this.curP + i * 8, t = this.ctx.time.alpha; p[0] = F[a] + (F[c] - F[a]) * t; p[1] = F[a + 1] + (F[c + 1] - F[a + 1]) * t; p[2] = F[a + 2] + (F[c + 2] - F[a + 2]) * t;
    const bx = F[c + 4], by = F[c + 5], bz = F[c + 6], bw = F[c + 7], s = F[a + 4] * bx + F[a + 5] * by + F[a + 6] * bz + F[a + 7] * bw < 0 ? -1 : 1; const x = F[a + 4] * s * (1 - t) + bx * t, y = F[a + 5] * s * (1 - t) + by * t, z = F[a + 6] * s * (1 - t) + bz * t, w = F[a + 7] * s * (1 - t) + bw * t, l = 1 / Math.sqrt(x * x + y * y + z * z + w * w || 1); q[0] = x * l; q[1] = y * l; q[2] = z * l; q[3] = w * l;
  }
  /** exact pose after the last step (no interpolation), for logic in fixedUpdate */
  poseNow(id: number, p: number[], q?: number[]) { const i = id & IDX; if (this.id[i] !== (id >>> 0)) return; const F = this.hv(), c = this.curP + i * 8; p[0] = F[c]; p[1] = F[c + 1]; p[2] = F[c + 2]; if (q) { q[0] = F[c + 4]; q[1] = F[c + 5]; q[2] = F[c + 6]; q[3] = F[c + 7]; } }
  /** teleport */
  setPose(id: number, p: V3Like, q?: Q4Like) { if (!this.has(id) || !this.sane(p, 'setPose') || (q && !this.sane(q, 'setPose rotation', 9))) return; let a = 0, b = 0, c = 0, d = 1; if (q) { a = q[0]; b = q[1]; c = q[2]; d = q[3]; } else { const F = this.hv(), k = this.curP + (id & IDX) * 8; a = F[k + 4]; b = F[k + 5]; c = F[k + 6]; d = F[k + 7]; } if (this.wetB) this.wetB[(id & IDX) * 8 + 7] = -1e9; this.n.pose_set(id, p[0], p[1], p[2], a, b, c, d, 1); this.place(id); }
  /** drives the body to a pose by the end of the next step. Kinematic bodies are unstoppable; dynamic bodies keep their mass in collisions (use that for cars on rails) */
  moveKinematic(id: number, p: V3Like, q: Q4Like, dt: number) { if (this.has(id) && this.sane(p, 'moveKinematic') && this.sane(q, 'moveKinematic rotation', 9)) this.n.kinematic(id, p[0], p[1], p[2], q[0], q[1], q[2], q[3], dt); }
  private mp(id: number) { const i = id & IDX; if (this.id[i] !== (id >>> 0)) return 0; const b = this.n.body(id); return b ? this.hv() && this.U[(b + 68) >> 2] >> 2 : 0; }
  vel(id: number, o: number[]) { const m = this.mp(id); if (!m) { o[0] = o[1] = o[2] = 0; return o; } const H = this.F; o[0] = H[m]; o[1] = H[m + 1]; o[2] = H[m + 2]; return o; }
  angVel(id: number, o: number[]) { const m = this.mp(id); if (!m) { o[0] = o[1] = o[2] = 0; return o; } const H = this.F; o[0] = H[m + 4]; o[1] = H[m + 5]; o[2] = H[m + 6]; return o; }
  velAt(id: number, p: V3Like, o: number[]) { const m = this.mp(id); if (!m) { o[0] = o[1] = o[2] = 0; return o; } const H = this.F, b = this.n.body(id) >> 2, x = p[0] - H[b], y = p[1] - H[b + 1], z = p[2] - H[b + 2], wx = H[m + 4], wy = H[m + 5], wz = H[m + 6]; o[0] = H[m] + wy * z - wz * y; o[1] = H[m + 1] + wz * x - wx * z; o[2] = H[m + 2] + wx * y - wy * x; return o; }
  setVel(id: number, v: V3Like, w?: V3Like) { if (this.has(id) && this.sane(v, 'setVel', 1e5) && (!w || this.sane(w, 'setVel spin', 1e5))) this.n.vel_set(id, v[0], v[1], v[2], w ? 1 : 0, w ? w[0] : 0, w ? w[1] : 0, w ? w[2] : 0); }
  impulse(id: number, j: V3Like, at?: V3Like) { if (this.has(id) && this.sane(j, 'impulse', 1e9) && (!at || this.sane(at, 'impulse place'))) this.n.impulse(id, j[0], j[1], j[2], at ? 1 : 0, at ? at[0] : 0, at ? at[1] : 0, at ? at[2] : 0); }
  /** angular impulse N·m·s */
  twist(id: number, l: V3Like) { if (this.has(id) && this.sane(l, 'twist', 1e9)) this.n.twist(id, l[0], l[1], l[2]); }
  force(id: number, f: V3Like, at?: V3Like) { if (this.has(id) && this.sane(f, 'force', 1e9) && (!at || this.sane(at, 'force place'))) this.n.force(id, f[0], f[1], f[2], at ? 1 : 0, at ? at[0] : 0, at ? at[1] : 0, at ? at[2] : 0); }
  torque(id: number, t: V3Like) { if (this.has(id) && this.sane(t, 'torque', 1e9)) this.n.torque(id, t[0], t[1], t[2]); }
  mass(id: number) { const m = this.mp(id); if (!m) return Infinity; const k = this.F[m + 22]; return k > 0 && (this.n.state(id) >> 1 & 3) === 2 ? 1 / k : Infinity; }
  setMass(id: number, kg: number) { if (this.has(id)) this.n.set(id, 9, kg); }
  /** centre of mass, world */
  com(id: number, o: number[]) { if (!this.has(id)) return o; const b = this.n.body(id) >> 2, F = this.hv(); o[0] = F[b]; o[1] = F[b + 1]; o[2] = F[b + 2]; return o; }
  bounds(id: number) { if (!this.has(id)) return null; this.n.bounds(id); const F = this.hv(), o = this.io; return { min: [F[o], F[o + 1], F[o + 2]], max: [F[o + 3], F[o + 4], F[o + 5]] }; }
  private wakers = new Map<number, (id: number) => void>();
  /** tells once when a resting body starts to move (pushed, hit, its support gone), at the end of that step. For things whose picture you move yourself and want to leave alone meanwhile */
  onWake(id: number, cb: (id: number) => void) { if (this.has(id)) this.wakers.set(id, cb); }
  private due: number[] = []; private woken() { const L = this.due; L.length = 0; for (const id of this.wakers.keys()) if (!this.has(id) || this.awake(id)) L.push(id); for (const id of L) { const f = this.wakers.get(id); this.wakers.delete(id); if (f && this.has(id)) try { f(id); } catch (e) { console.error('[physics] wake callback', e); } } }
  awake(id: number) { return this.has(id) && (this.n.state(id) & 1) !== 0; } wake(id: number) { if (this.has(id)) this.n.wake(id); } sleep(id: number) { if (this.has(id)) this.n.sleep(id); }
  motionOf(id: number): 'dynamic' | 'kinematic' | 'static' { const t = this.has(id) ? this.n.state(id) >> 1 & 3 : 0; return t === 2 ? 'dynamic' : t === 1 ? 'kinematic' : 'static'; }
  setMotion(id: number, m: 'dynamic' | 'kinematic' | 'static') { if (!this.has(id)) return; const i = id & IDX; if (m !== 'static' && this.lay[i] === LAYER.world) this.setLayer(id, LAYER.dynamic); if (!this.n.motion(id, m === 'static' ? 0 : m === 'kinematic' ? 1 : 2)) console.warn('[physics] a triangle mesh cannot become ' + m); }
  setLayer(id: number, l: number, collides?: number) { if (!this.has(id)) return; this.lay[id & IDX] = l; this.n.layer(id, objLayer(l, collides)); }
  /** tune one property of a living body */
  set(id: number, k: 'friction' | 'restitution' | 'breakImpulse' | 'aero' | 'buoyancy' | 'gravity' | 'linDamp' | 'angDamp' | 'surface' | 'mass' | 'maxSpeed' | 'maxSpin' | 'silent' | 'breakable' | 'ccd' | 'canSleep' | 'sheltered' | /** factor, applied once */ 'inertia', v: number | boolean) { if (this.has(id)) this.n.set(id, KEYS[k], +v); }
  /** surface velocity in world space (escalators, belts, travelators); also carries characters */
  conveyor(id: number, v: V3Like) { if (this.has(id)) this.n.conveyor(id, v[0], v[1], v[2]); }

  // ---------------------------------------------------------------- queries. `out` (optional) is filled and returned instead of a new object
  private ign(i?: number | number[] | null): number { if (i === undefined || i === null) return 0; const U = (this.hv(), this.U), o = this.io; if (typeof i === 'number') { U[o] = i; return i ? 1 : 0; } const n = Math.min(64, i.length); for (let k = 0; k < n; k++) U[o + k] = i[k]; return n; }
  private hit(o: number, maxDist: number, out?: Hit | null): Hit { const F = this.hv(), U = this.U, id = U[o]; const h: any = out ?? { point: [0, 0, 0], normal: [0, 0, 0], dist: 0, body: 0, surface: 0, entity: null, sub: 0, user: undefined }; h.dist = F[o + 1] * maxDist; h.normal[0] = F[o + 2]; h.normal[1] = F[o + 3]; h.normal[2] = F[o + 4]; h.point[0] = F[o + 8]; h.point[1] = F[o + 9]; h.point[2] = F[o + 10]; h.body = id; h.surface = U[o + 5]; h.sub = this.subOf(id, U[o + 6]); h.user = this.meta[id & IDX]?.user; h.entity = this.ctx.ents.ofBody(id); return h; }
  subOf(id: number, raw: number): number { const m = this.meta[id & IDX]; return m?.sub ? m.sub[raw] : m?.mesh ? 0 : raw; }
  /** closest hit; dir must have length 1. Triangles are hit from both sides, the normal always faces the origin */
  raycast(from: V3Like, dir: V3Like, maxDist: number, mask: number = LAYER.solid, ignore?: number | number[] | null, out?: Hit): Hit | null { if (!this.n) return null; maxDist = far(maxDist); const k = this.ign(ignore); return this.n.ray(from[0], from[1], from[2], dir[0] * maxDist, dir[1] * maxDist, dir[2] * maxDist, mask, k) ? this.hit(this.io + QOUT, maxDist, out) : null; }
  /** every surface along the ray, nearest first (≤ 256). Solid shapes come twice: where the ray goes in and where it comes out (`exit: true`; the difference is the thickness a bullet has to pass) */
  raycastAll(from: V3Like, dir: V3Like, maxDist: number, mask: number = LAYER.solid, ignore?: number | number[] | null): HitX[] { if (!this.n) return []; maxDist = far(maxDist); const k = this.ign(ignore), n = this.n.ray_all(from[0], from[1], from[2], dir[0] * maxDist, dir[1] * maxDist, dir[2] * maxDist, mask, k), r: HitX[] = []; for (let i = 0; i < n; i++) { const o = this.io + QOUT + i * 12, h = this.hit(o, maxDist) as HitX; h.exit = this.U[o + 7] !== 0; r.push(h); } return r; }
  /** true when nothing of `mask` is between a and b; cheapest query (AI sight, sound occlusion) */
  clear(a: V3Like, b: V3Like, mask: number = LAYER.sight, ignore = 0): boolean { if (!this.n) return true; const F = this.hv(), o = this.io + 16; F[o] = a[0]; F[o + 1] = a[1]; F[o + 2] = a[2]; F[o + 3] = b[0] - a[0]; F[o + 4] = b[1] - a[1]; F[o + 5] = b[2] - a[2]; this.U[o + 6] = mask; this.U[o + 7] = ignore; this.n.rays(1, o * 4, (o + 8) * 4, 1); return this.U[o + 8] === 0; }
  private batchP = 0; private batchN = 0;
  /** many rays in one call. in: 8 numbers per ray [ox oy oz dx dy dz (dir × length) mask ignoreId] (Float64Array when you pass ids: they do not fit into float32). out: 8 per ray [body, fraction 0..1 (1 = free), nx ny nz, surface, sub, backface]; any = only free / blocked.
   *  out as Float64Array or number[]: plain numbers. out as Float32Array: raw copy (fastest); body, surface, sub, backface are uint32 bit patterns, read them through `new Uint32Array(out.buffer, out.byteOffset, out.length)` */
  rays(n: number, inp: ArrayLike<number>, out: Float32Array | Float64Array | number[], any = false) { if (!this.n || !n) return; if (this.batchN < n) { if (this.batchP) this.n.free(this.batchP); this.batchN = Math.max(256, n); this.batchP = this.n.malloc(this.batchN * 64); } let F = this.hv(), U = this.U; const a = this.batchP >> 2, b = a + n * 8; for (let i = 0; i < n * 8; i += 8) { for (let k = 0; k < 6; k++) F[a + i + k] = inp[i + k]; U[a + i + 6] = inp[i + 6]; U[a + i + 7] = inp[i + 7]; } this.n.rays(n, a * 4, b * 4, any ? 1 : 0); F = this.hv(); U = this.U; if (out instanceof Float32Array) { out.set(F.subarray(b, b + n * 8)); return; } for (let i = 0; i < n * 8; i += 8) { out[i] = U[b + i]; out[i + 1] = F[b + i + 1]; if (!any) { out[i + 2] = F[b + i + 2]; out[i + 3] = F[b + i + 3]; out[i + 4] = F[b + i + 4]; out[i + 5] = U[b + i + 5]; out[i + 6] = U[b + i + 6]; out[i + 7] = U[b + i + 7]; } } }
  sphereCast(from: V3Like, dir: V3Like, maxDist: number, r: number, mask: number = LAYER.solid, ignore?: number | number[] | null, out?: Hit): Hit | null { if (!this.n) return null; maxDist = far(maxDist); const k = this.ign(ignore); return this.n.sphere(from[0], from[1], from[2], dir[0] * maxDist, dir[1] * maxDist, dir[2] * maxDist, r, mask, k) ? this.hit(this.io + QOUT, maxDist, out) : null; }
  private tmpShape(s: ShapeX): [number, boolean] { return s.type === 'ref' ? [(s as any).ptr, false] : [this.makeShape(s).ptr, true]; }
  private shapeAt(pos: V3Like, quat?: Q4Like | null, dx = 0, dy = 0, dz = 0) { const F = this.hv(), o = this.io + 64; F[o] = pos[0]; F[o + 1] = pos[1]; F[o + 2] = pos[2]; F[o + 3] = quat ? quat[0] : 0; F[o + 4] = quat ? quat[1] : 0; F[o + 5] = quat ? quat[2] : 0; F[o + 6] = quat ? quat[3] : 1; F[o + 7] = dx; F[o + 8] = dy; F[o + 9] = dz; }
  /** sweeps any convex shape */
  castShape(s: ShapeX, pos: V3Like, quat: Q4Like | null, dir: V3Like, maxDist: number, mask: number = LAYER.solid, ignore?: number | number[] | null, out?: Hit): Hit | null { if (!this.n) return null; maxDist = far(maxDist); const [p, own] = this.tmpShape(s), k = this.ign(ignore); if (!p) return null; this.shapeAt(pos, quat, dir[0] * maxDist, dir[1] * maxDist, dir[2] * maxDist); const r = this.n.sweep(p, mask, k) ? this.hit(this.io + QOUT, maxDist, out) : null; if (own) this.n.shape_free(p); return r; }
  /** ids of all bodies that touch the sphere (exact, not only bounding boxes) */
  overlap(pos: V3Like, r: number, mask: number = LAYER.all, ignore?: number | number[] | null, out: number[] = []): number[] { out.length = 0; if (!this.n) return out; const k = this.ign(ignore), n = this.n.overlap(pos[0], pos[1], pos[2], r, mask, k), U = (this.hv(), this.U), o = this.io + QOUT; for (let i = 0; i < n; i++) out.push(U[o + i]); return out; }
  /** same for any convex shape or box: "is there room for this car / person / table?" */
  overlapShape(s: ShapeX, pos: V3Like, quat: Q4Like | null, mask: number = LAYER.solid, ignore?: number | number[] | null, out: number[] = []): number[] { out.length = 0; if (!this.n) return out; const [p, own] = this.tmpShape(s), k = this.ign(ignore); if (!p) return out; this.shapeAt(pos, quat); const n = this.n.touch(p, mask, k); this.hv(); const U = this.U, o = this.io + QOUT; for (let i = 0; i < n; i++) out.push(U[o + i]); if (own) this.n.shape_free(p); return out; }

  // ---------------------------------------------------------------- characters
  character(o: CharDesc): CharBody & Character { const c = new Character(this, o); this.chars.add(c); this.walkerOf.set(c.body, c); return c; }
  private walkerOf = new Map<number, Character>();
  /** the walking body behind `entity.body`, so that whoever draws a person can ask for the ground, `carried()`, `air` … without knowing who moves him; null = none */
  characterOf(body: number | undefined): Character | null { const c = body ? this.walkerOf.get(body) : undefined; if (!c) return null; if (c.dead) { this.walkerOf.delete(body!); return null; } return c; }

  // ---------------------------------------------------------------- contacts (contacts.ts)
  onContact(cb: (c: ContactX) => void, minImpulse = 1) { return this.contacts.on(cb, minImpulse); }
  /** sustained sliding under load (sparks, screech, scratches); ≤ 10 per second and body */
  onScrape(cb: (s: Scrape) => void) { return this.contacts.onScrape(cb); }
  /** something entered a sensor body */
  onTrigger(body: number, cb: (other: number, e: Entity | null) => void) { return this.contacts.onTrigger(body, cb); }
  /** decides during the step whether a static thing gives way. Called for contacts above minImpulse; return the N·s it can take (Infinity = solid). Must not touch the world. When it breaks the contact is dropped, the striker loses that momentum, a contact with broke=true follows after the step and the place stays open for 0.7 s */
  breaker(f: ((c: ContactX) => number) | null, minImpulse = 600) { this.contacts.setBreaker(f, minImpulse); }
  /** static geometry inside this box does not collide for a while (hole that is not rebuilt yet). only = just for this body */
  ghost(center: V3Like, half: V3Like, quat: Q4Like | null, seconds: number, only = 0) { if (this.n && this.sane(center, 'ghost') && this.sane(half, 'ghost size')) this.n.ghost(center[0], center[1], center[2], half[0], half[1], half[2], quat ? quat[0] : 0, quat ? quat[1] : 0, quat ? quat[2] : 0, quat ? quat[3] : 1, seconds, only); }

  // ---------------------------------------------------------------- joints
  joint(o: JointDesc): number {
    if (!this.n || !this.sane(o.pos, 'joint') || (o.pos2 && !this.sane(o.pos2, 'joint pos2')) || (o.a && !this.has(o.a)) || (o.b && !this.has(o.b))) return 0; /* a body that has gone is not the world */ const F = this.hv(), b = this.io, ax = o.axis, fix = o.type === 'fixed' || o.type === 'hinge'; F.fill(0, b, b + 24); F[b] = o.pos[0]; F[b + 1] = o.pos[1]; F[b + 2] = o.pos[2]; F[b + 3] = ax ? ax[0] : 0; F[b + 4] = ax ? ax[1] : 1; F[b + 5] = ax ? ax[2] : 0;
    const lim = o.min !== undefined || o.max !== undefined; F[b + 9] = o.type === 'distance' ? o.min ?? (o.max !== undefined ? 0 : 1e9) : lim ? o.min ?? (o.type === 'hinge' ? -Math.PI : -1e4) : 1e9; F[b + 10] = o.type === 'distance' ? o.max ?? 1e9 : lim ? o.max ?? (o.type === 'hinge' ? Math.PI : 1e4) : 1e9;
    F[b + 11] = o.breakImpulse ?? 0; F[b + 12] = o.breakTorque ?? (fix && o.breakImpulse ? o.breakImpulse * .35 : 0); F[b + 13] = o.friction ?? 0; F[b + 14] = o.spring?.freq ?? 0; F[b + 15] = o.spring?.damp ?? 0;
    if (o.type === 'distance') { const c = [0, 0, 0]; if (o.pos2) { c[0] = o.pos2[0]; c[1] = o.pos2[1]; c[2] = o.pos2[2]; } else this.com(o.a, c); const f = this.hv(); for (let k = 0; k < 3; k++) { f[b + 18 + k] = f[b + k]; f[b + k] = c[k]; } }
    // angle and offset are measured from the first body to the second: a door told as (leaf, world) is turned round, so that they are always those of the thing that moves
    const turn = !o.b && (o.type === 'hinge' || o.type === 'slider'), k = this.n.joint(JT[o.type], turn ? 0 : o.a, turn ? o.a : o.b); if (k && o.motor !== undefined) this.n.joint_motor(k, 1, o.motor, o.motorForce ?? 1e5, 2, 1); return k;
  }
  /** the Jolt constraint object of a joint (rarely needed) */
  jointPtr(j: number, cls: string): any { const p = this.n.joint_ptr(j); return p ? this.J.wrapPointer(p, this.J[cls]) : null; }
  removeJoint(j: number) { if (this.n && j) { this.n.joint_free(j); this.jointCb.delete(j); } }
  /** mode 'velocity' (rad/s, m/s), 'position' (rad, m; springy with freq) or 'off'; force = limit */
  jointMotor(j: number, mode: 'off' | 'velocity' | 'position', target = 0, force = 1e5, freq = 4, damp = 1) { if (j) this.n.joint_motor(j, mode === 'off' ? 0 : mode === 'velocity' ? 1 : 2, target, force, freq, damp); }
  jointFriction(j: number, f: number) { if (j) this.n.joint_friction(j, f); }
  /** angle (hinge) or offset (slider) */
  jointValue(j: number) { return j ? this.n.joint_state(j) : 0; }
  /** N·s carried in the last step */
  jointLoad(j: number) { if (!j) return 0; this.n.joint_state(j); return this.hv()[this.io]; }
  /** bodies in a row (chain, plank bridge, garland) that keeps its length under load; see chain.ts */
  chain(o: ChainDesc): Chain { return new Chain(this, o); }
  /** called once when the joint breaks or loses a body (impulse −1) */
  onJointBreak(j: number, cb: (impulse: number) => void) { this.jointCb.set(j, cb); }
  private broken() { const o = this.io + 4096, n = this.n.broken(o * 4); if (!n) return; this.hv(); const list: [number, number][] = []; for (let i = 0; i < n; i++) list.push([this.U[o + i * 2], this.F[o + i * 2 + 1]]); for (const [j, l] of list) { const f = this.jointCb.get(j); this.jointCb.delete(j); try { f?.(l); } catch (e) { console.error('[physics] joint callback', e); } this.ctx.events.emit('jointBroken', { joint: j, impulse: l }); } }

  // ---------------------------------------------------------------- blasts, fields, water, ropes
  /** pressure wave. impulse = N·s per m² facing the blast next to the centre (2000 = car tank, 300 = gas canister); walls shelter. damage = Damage.amount at the centre, sent to every entity hit. Returns what was hit, strongest first */
  explosion(pos: V3Like, radius: number, impulse: number, o: { source?: Entity | null; damage?: number; ignore?: number | number[]; mask?: number } = {}): BlastHit[] {
    if (!this.n || !this.sane(pos, 'explosion')) return []; const k = this.ign(o.ignore), n = this.n.blast(pos[0], pos[1], pos[2], radius, impulse, o.mask ?? (LAYER.dynamic | LAYER.vehicle | LAYER.debris | LAYER.ragdoll | LAYER.character | LAYER.glass), k), F = this.hv(), U = this.U, b = this.io + QOUT, out: BlastHit[] = [];
    for (let i = 0; i < n; i++) { const q = b + i * 8, id = U[q]; out.push({ body: id, entity: this.ctx.ents.ofBody(id), dist: F[q + 1], k: F[q + 2] * F[q + 3], open: F[q + 3], impulse: F[q + 4], dir: [F[q + 5], F[q + 6], F[q + 7]] }); } out.sort((x, y) => y.k - x.k);
    if (o.damage) { const seen = new Set<Entity>(); for (const h of out) { const e = h.entity; if (!e || seen.has(e) || h.k < .004) continue; seen.add(e); try { e.damage?.({ amount: o.damage * h.k, type: 'explosion', point: [pos[0], pos[1], pos[2]], dir: h.dir, impulse: h.impulse, source: o.source ?? null }); } catch (err) { console.error('[physics] damage', err); } } } return out;
  }
  /** moving air: 'stream' along dir, 'burst' outwards (negative = suction), 'vortex' around dir, 'rotor' = helicopter wash below pos. speed m/s at the centre. Light things fly, heavy ones do not care */
  field(o: { kind: 'stream' | 'burst' | 'vortex' | 'rotor'; pos: V3Like; dir?: V3Like; radius: number; speed: number; seconds?: number }) { const d = o.dir ?? [0, 1, 0], k = ['stream', 'burst', 'vortex', 'rotor'].indexOf(o.kind), key = this.n && this.sane(o.pos, 'field') ? this.n.field(k, o.pos[0], o.pos[1], o.pos[2], d[0], d[1], d[2], o.radius, o.speed, o.seconds ?? 0) : 0; return { move: (p: V3Like, dir: V3Like = d, speed = o.speed, radius = o.radius) => { if (key && this.sane(p, 'field move')) this.n.field_move(key, p[0], p[1], p[2], dir[0], dir[1], dir[2], radius, speed); }, remove: () => { if (key) this.n.field_free(key); } }; }
  /** m/s of the water (x, z) */
  get current() { return this.flow; } set current(c: number[]) { this.flow = [c[0], c[1]]; for (let i = 0; i < MAX_BODIES; i++) if (this.id[i] && this.lay[i] !== LAYER.world && this.motionOf(this.id[i]) === 'dynamic') { const b = this.com(this.id[i], [0, 0, 0]); if (b[1] < this.waterTop) this.wake(this.id[i]); } }
  /** water level at x, z as the bodies feel it (−1e9 = dry) */
  waterAt(x: number, z: number): number { const f = this.waterFn ?? this.autoWater, h = f ? f(x, z) : -1e9; return h > -1e8 ? h : -1e9; }
  /** water level at x, z (−1e9 = dry). Default: ctx.world.waterY, else ctx.env.waterY */
  water(level: (x: number, z: number) => number, top = 6) { this.waterFn = level; this.waterTop = top; }
  rope(o: RopeDesc): Rope { const r = new Rope(this, o); if (!r.dead) this.ropes.add(r); return r; }
  /** ragdolls lying on each other can only fall asleep in the same tick, otherwise the neighbours wake them again */
  private bodiesRest(dt: number) { const nap = this.tick % 15 === 0; let up = 0; for (const r of this.rags) { r.step(dt, nap); if (!r.asleep) up++; } if (nap || this.rags.size < 40) { const v = up < 7 ? 20 : up < 14 ? 14 : 10; for (const r of this.rags) if (!r.asleep) r.steps(v); } }
  /** limp body of a person or an animal (ragdoll.ts); pose = joints in world space */
  ragdoll(skel: RagSkel, pose: RagPose, o: RagOpt = {}): Ragdoll { return new Ragdoll(this, skel, pose, o); }
  private air(dt: number) {
    const c = this.ctx, w = this.wind ?? (c.env as any)?.windAt?.(c.view.pos, this.w3) ?? null; if (w && Math.abs(w[0]) + Math.abs(w[1]) + Math.abs(w[2]) < 1e3) { this.windNow = w; this.n.wind(w[0], w[1], w[2]); }
    this.soak(dt);
  }
  /** per body index: level, its rate (m/s), slope along x and z, velocity of the water x y z, tick of the last look at the sea */ private wetB: Float32Array | null = null; private wn = [0, 1, 0]; private wv = [0, 0, 0];
  /** water level, slope and speed for everything awake that may be wet. The sea is dear to ask (waves, surf), so each body looks at it every fourth step, asks for the level it will meet at the next look and goes there evenly */
  private soak(dt: number) {
    const f = this.waterFn ?? this.autoWater; if (!f) return; const E: any = !this.waterFn && (this.ctx.env as any)?.sea && (this.ctx.env as any).waterVel ? this.ctx.env : null, T = this.tick, G = LOOK * dt, o = this.io; if (E && T % 24 === 0) this.tide(E);
    const n = this.n.wet(this.waterTop); if (!n) return; let F = this.hv(); const W = this.wetB ??= new Float32Array(MAX_BODIES * 8).fill(-1e9), nv = this.wn, vv = this.wv;
    for (let i = 0; i < n; i++) {
      const q = o + i * 8, k = (this.U[q] & IDX) * 8, x = F[q + 1], z = F[q + 3], size = F[q + 2], low = F[q + 4], vx = F[q + 5], vz = F[q + 6], fresh = T - W[k + 7] < LOOK && W[k + 7] <= T; let h: number;
      if (E && fresh) h = W[k] += W[k + 1] * dt;
      else {
        const was = T - W[k + 7] === LOOK; h = E && was ? W[k] + W[k + 1] * dt : f(x, z); if (!(h > -1e8 && h < 1e6) || low > h + 1) { W[k + 7] = -1e9; F = this.hv(); F[q + 1] = h > -1e8 ? h : -1e9; F[q + 2] = F[q + 3] = F[q + 4] = F[q + 5] = F[q + 6] = 0; continue; }
        if (E || !fresh) { // slope over the size of the body
          const e = Math.min(3, Math.max(.12, size * .6)); if (E && size < 1.2) { E.waterNormal(x, z, nv); W[k + 2] = -nv[0] / nv[1]; W[k + 3] = -nv[2] / nv[1]; } else { const a = f(x + e, z), b = f(x - e, z), c = f(x, z + e), d = f(x, z - e); W[k + 2] = a > -1e8 && b > -1e8 ? (a - b) / (2 * e) : 0; W[k + 3] = c > -1e8 && d > -1e8 ? (c - d) / (2 * e) : 0; }
          if (!(Math.abs(W[k + 2]) < 2 && Math.abs(W[k + 3]) < 2)) W[k + 2] = W[k + 3] = 0; if (E) { E.waterVel(x, z, vv); W[k + 4] = vv[0]; W[k + 5] = vv[1]; W[k + 6] = vv[2]; const next = E.waterY(x + vx * G, z + vz * G, G); W[k + 1] = next > -1e8 ? Math.max(-6, Math.min(6, (next - h) / G)) : 0; } else W[k + 4] = W[k + 5] = W[k + 6] = 0; W[k + 7] = T;
        }
        W[k] = h; F = this.hv();
      }
      F[q + 1] = h; for (let j = 2; j < 7; j++) F[q + j] = W[k + j];
    }
    const cur = this.flow, s = this.n.buoy(n, dt, cur[0], cur[1]); if (!s) return; F = this.hv(); for (let i = 0; i < s; i++) { const q = o + i * 6; this.contacts.splash(this.U[q], [F[q + 1], F[q + 2], F[q + 3]], F[q + 4], F[q + 5]); }
  }
  /** loose things that came to rest on the beach sleep until a wave reaches them */
  private tide(E: any) { const c = this.ctx.view.pos; if (!(E.sea.ground(c[0], c[2]) < 60)) return; const n = this.n.ashore(c[0], c[2], 160, -12, 3.2); if (!n) return; const F = this.hv(), o = this.io, l: number[] = []; for (let i = 0; i < n; i++) { const q = o + i * 4; l.push(this.U[q], F[q + 1], F[q + 2], F[q + 3]); } for (let i = 0; i < l.length; i += 4) { const h = E.waterY(l[i + 1], l[i + 3]); if (h > l[i + 2] + .04 && h < 1e6) this.wake(l[i]); } }
  private autoWater: ((x: number, z: number) => number) | null = null;

  // ---------------------------------------------------------------- stepping
  step(dt: number) {
    if (!this.n) return; const t = performance.now(); this.tick++; if (!this.autoWater && !this.waterFn) { const c = this.ctx; if (c.world?.waterY) this.autoWater = (x, z) => c.world!.waterY(x, z); else if ((c.env as any)?.waterY) this.autoWater = (x, z) => (c.env as any).waterY(x, z); }
    this.air(dt); for (const r of this.ropes) r.step(dt);
    this.actN = this.n.step(dt, this.steps, this.calm, this.busy); this.hv(); const U = this.U, o = this.io, slept = U[o], ev = U[o + 1], sc = U[o + 2], bj = U[o + 3], err = U[o + 4]; this.vehN = U[o + 5]; if (err && this.tick % 60 === 0) console.warn('[physics] step limits exceeded, code ' + err); if (U[o + 6] && this.oddities++ < 8) console.warn(`[physics] ${U[o + 6]} bodies had no valid position and were put back`); if ((this.tick & 31) === 0) this.lost();
    for (let k = 0; k < slept; k++) this.place(this.U[this.actP + this.actN + k]); if (bj) this.broken(); if (this.wakers.size) this.woken(); if (this.rags.size) this.bodiesRest(dt); this.contacts.flush(ev, sc, dt); const ms = performance.now() - t; this.lastMs = ms; this.ms = this.ms * .9 + ms * .1; this.msMax = Math.max(this.msMax * .995, ms);
  }
  /** nothing falls for ever: a body below this height is frozen and reported (event 'bodyLost') */ floorY = -90;
  private lost() { let l: number[] | null = null; const a = this.active(), F = this.F; for (let k = 0; k < a.length; k++) if (F[this.curP + (a[k] & IDX) * 8 + 1] < this.floorY) (l ??= []).push(a[k]); if (l) for (const id of l) { if (this.lay[id & IDX] === LAYER.character) continue; this.setVel(id, [0, 0, 0], [0, 0, 0]); this.sleep(id); this.ctx.events.emit('bodyLost', { body: id }); } }
  /** place bound render instances at the interpolated pose */
  present() { if (!this.n) return; this.hv(); const U = this.U, p = this.actP, n = this.actN; for (let k = 0; k < n; k++) { const id = U[p + k]; if (this.bind[id & IDX]) this.place(id); } for (const r of this.ropes) r.present(); }
  private pp = [0, 0, 0]; private pq = [0, 0, 0, 1]; private ps = [1, 1, 1];
  private place(id: number) {
    const b = this.bind[id & IDX]; if (!b || this.id[id & IDX] !== id >>> 0) return; const p = this.pp, q = this.pq, s = this.ps; this.pose(id, p, q);
    if (b.ox || b.oy || b.oz) { const x = b.ox, y = b.oy, z = b.oz, tx = 2 * (q[1] * z - q[2] * y), ty = 2 * (q[2] * x - q[0] * z), tz = 2 * (q[0] * y - q[1] * x); p[0] += x + q[3] * tx + q[1] * tz - q[2] * ty; p[1] += y + q[3] * ty + q[2] * tx - q[0] * tz; p[2] += z + q[3] * tz + q[0] * ty - q[1] * tx; }
    if (b.q) { const r = b.q, x = q[0], y = q[1], z = q[2], w = q[3]; q[0] = w * r[0] + x * r[3] + y * r[2] - z * r[1]; q[1] = w * r[1] - x * r[2] + y * r[3] + z * r[0]; q[2] = w * r[2] + x * r[1] - y * r[0] + z * r[3]; q[3] = w * r[3] - x * r[0] - y * r[1] - z * r[2]; }
    s[0] = b.sx; s[1] = b.sy; s[2] = b.sz; this.ctx.gfx?.scene.setTransform(b.inst, p, q, s);
  }
  /** ids of all awake bodies (typed view, valid until the next call into physics) */
  active(): Uint32Array { this.hv(); return this.U.subarray(this.actP, this.actP + this.actN); }
  stats() { if (!this.n) return { ms: 0, bodies: 0, active: 0 }; this.n.stats(); this.hv(); const U = this.U, o = this.io; return { ms: +this.ms.toFixed(3), max: +this.msMax.toFixed(3), bodies: U[o], tracked: this.count, static: U[o + 1], active: U[o + 2], kinematic: U[o + 3], joints: U[o + 4], shapes: U[o + 5], ghosts: U[o + 6], fields: U[o + 7], used: U[o + 8], badShapes: U[o + 9], chars: this.chars.size, ropes: this.ropes.size, ragdolls: this.rags.size, cooking: this.waiting.size, contacts: this.contacts.last, vehicles: this.vehN, heap: this.F.byteLength, flavour: this.flavour }; }
  private dbg: any = null;
  /** wireframe view of the collision world (also ?physdebug[=dyn|all]): '' | 'dyn' | 'all' | 'off' */
  async debug(mode = '') { if (this.dbg) { this.dbg.set(mode); return this.dbg; } if (mode === 'off' || !this.ctx.gfx?.addFeature) return null; const { PhysDebug } = await import('./debug'); this.ctx.gfx.addFeature(this.dbg = new PhysDebug(this, this.ctx, this.ctx.gfx, mode)); return this.dbg; }
  /** kinetic energy of everything awake (J) */
  energy() { return this.n ? this.n.kinetic() : 0; }
}
/** steps between two looks at the sea */ const LOOK = 4;
const KEYS = { friction: 0, restitution: 1, breakImpulse: 2, aero: 3, buoyancy: 4, gravity: 5, linDamp: 6, angDamp: 7, surface: 8, mass: 9, maxSpeed: 10, maxSpin: 11, silent: 12, breakable: 13, ccd: 14, canSleep: 15, sheltered: 16, inertia: 17 } as const;
