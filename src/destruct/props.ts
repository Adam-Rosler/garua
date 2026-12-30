// Furniture, street furniture, lamp posts and trees: how much they take, when they come apart and what happens to the pieces.
// Fracture runs in a worker once per model (as soon as somebody comes close), so a break itself only uploads finished geometry.
import type { Ctx, Damage, Entity, V3Like } from '../core/types';
import { LAYER, PS } from '../core/types';
import { tryJSON } from '../core/gbin';
import type { Batch, Debris } from './debris';
import type { PropOut } from './destruct.jobs';
import { blastA } from './explode';
import { blunt, type Glass, type PaneSpec } from './glass';
import { ROCK_CORE, type Fam, type PackInfo, type PropJob, type PropRec } from './propgeo';
import { recOf, rockSpallThreshold, toughness, treeRec } from './proprec';
import { r3 } from './geom';

export interface Kind { id: string; rec: PropRec; def: any; /** J until it comes apart */ tough: number; /** N·s that fell a tree */ push: number; out: PropOut | null; load: Promise<PropOut | null> | null; used: number }
/** what hits a prop. E in J, J in N·s, v = speed of the striker, power = size of an explosion */
export interface Blow { p: number[]; dir: number[]; E: number; J: number; v: number; type: Damage['type']; by: Entity | null; r?: number; power?: number; quiet?: boolean }
type P7 = { o: number[]; q: number[]; v: number[]; w: number[]; s: number };
const V = [0, 0, 0], W = [0, 0, 0], A3 = [0, 0, 0], Q4 = [0, 0, 0, 1];
export const qmul = (a: ArrayLike<number>, b: ArrayLike<number>) => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
export const turn = (q: ArrayLike<number>, v: ArrayLike<number>, o: number[] = [0, 0, 0]) => { const [x, y, z] = [v[0], v[1], v[2]], tx = 2 * (q[1] * z - q[2] * y), ty = 2 * (q[2] * x - q[0] * z), tz = 2 * (q[0] * y - q[1] * x); o[0] = x + q[3] * tx + q[1] * tz - q[2] * ty; o[1] = y + q[3] * ty + q[2] * tx - q[0] * tz; o[2] = z + q[3] * tz + q[0] * ty - q[1] * tx; return o; };
const back = (q: ArrayLike<number>, v: ArrayLike<number>) => turn([-q[0], -q[1], -q[2], q[3]], v);
const unit = (d: ArrayLike<number>) => { const l = Math.hypot(d[0], d[1], d[2]); return l > 1e-6 ? [d[0] / l, d[1] / l, d[2] / l] : [0, 0, 0]; };
const R = (a = 1) => (Math.random() - .5) * 2 * a;
/** share of a bullet's energy that harms the thing as a whole */
const BULLET: Partial<Record<Fam, number>> = { glass: 10, mirror: 10, ceramic: 4, plastic: .35, wood: .16, metal: .03, stone: .10, fabric: .05, paper: .3, food: 1, plant: .2 };
const SOFT = new Set<Fam>(['fabric', 'paper', 'food', 'plant']);
const cl = (v: number, a: number, b: number) => v < a ? a : v > b ? b : v;

/** Deterministic impact-localized launch velocity and lever-arm torque for rock/stone fragments. */
export function launchRockFrag(p: ArrayLike<number>, cen: ArrayLike<number>, b: Pick<Blow, 'p' | 'dir' | 'E' | 'v' | 'type' | 'power'>, v0: number, size: number, m: number, avgMass: number, r: number, v: number[], w: number[], seed = 11) {
  const arm = [p[0] - b.p[0], p[1] - b.p[1], p[2] - b.p[2]], d = Math.hypot(arm[0], arm[1], arm[2]);
  const sep = [p[0] - cen[0], p[1] - cen[1], p[2] - cen[2]], sl = Math.hypot(sep[0], sep[1], sep[2]) + .03;
  const sn = [sep[0] / sl, sep[1] / sl, sep[2] / sl];
  const sd = seed ^ (Math.round(p[0] * 100) * 73856093) ^ (Math.round(p[1] * 100) * 19349663) ^ (Math.round(p[2] * 100) * 83492791);
  const U = (k: number) => r3(k, 3, sd), Rn = (k: number) => U(k) - .5;
  // Heavier rock core slabs accelerate less than light outer spalls (mass-weighted momentum distribution)
  const massK = cl(Math.pow(Math.max(.5, avgMass) / Math.max(.2, m), .28), .45, 1.85);
  if (b.type === 'explosion') {
    const l = Math.max(.35, d), ar = Math.min(1.6, 1.8 * r * r);
    const s = Math.min(16, 1400 * Math.pow(b.power ?? 1, .8) / (1 + (l / 1.5) ** 2) * ar / Math.max(.2, m)) * (.68 + .48 * U(1));
    const push = Math.min(2.4, .45 + s * .14) * massK;
    v[0] += arm[0] / l * s + sn[0] * push;
    v[1] += arm[1] / l * s + s * .24 + Math.max(0, sn[1]) * push * .6;
    v[2] += arm[2] / l * s + sn[2] * push;
  } else {
    const prox = Math.exp(-d / (.28 + size * .55));
    const s = Math.min(14, v0 * (.22 + .78 * prox) * massK * (.82 + .36 * U(1)));
    // Cleavage separation: angular wedges pop crisply away from the fracture plane + boulder center
    const cleave = Math.min(2.8, (.32 + v0 * .24) * (.45 + .55 * prox) * massK) * (.75 + .45 * U(2));
    v[0] += b.dir[0] * s + sn[0] * cleave + Rn(3) * cleave * .18;
    v[1] += b.dir[1] * s * .72 + Math.max(.08, sn[1] + .22) * cleave * .75 + s * .12;
    v[2] += b.dir[2] * s + sn[2] * cleave + Rn(4) * cleave * .18;
  }
  // Physical lever-arm angular velocity: ω ∝ (arm × dir) / r
  const sp = Math.hypot(v[0], v[1], v[2]);
  const dir = b.type === 'explosion' ? [arm[0] / Math.max(.2, d), arm[1] / Math.max(.2, d), arm[2] / Math.max(.2, d)] : b.dir;
  const cx = arm[1] * dir[2] - arm[2] * dir[1], cy = arm[2] * dir[0] - arm[0] * dir[2], cz = arm[0] * dir[1] - arm[1] * dir[0];
  const clen = Math.hypot(cx, cy, cz), spin = Math.min(11, (sp * .55 + .6) / Math.max(.08, r));
  if (clen > 1e-4) {
    const k = spin * .85 / clen;
    w[0] += cx * k + Rn(5) * spin * .28;
    w[1] += cy * k + Rn(6) * spin * .28;
    w[2] += cz * k + Rn(7) * spin * .28;
  } else {
    w[0] += Rn(5) * spin * .6; w[1] += Rn(6) * spin * .6; w[2] += Rn(7) * spin * .6;
  }
}

/** a prop that has come apart, or part of it: pieces that still stand carry each other */
export class Wreck {
  hurt: Float32Array; near: [number, number][][]; ground: Set<number>; joints: number[] = []; t = 0; fall: { id: number; v: number; crown: number; hinge: number; hits: number } | null = null; key: string; ropes: any[] = []; variant = 0; /** m by which the weight of a part hangs outside its supports when the thing is whole */ over: Float32Array | null = null; private box: Float32Array | null = null;
  constructor(public k: Kind, public b: Batch, public at: P7, public ent: Entity | null, key: string) { this.key = key; const o = k.out!, n = b.n; this.hurt = new Float32Array(n); this.near = Array.from({ length: n }, () => []); for (let i = 0; i < o.links.length; i += 3) { this.near[o.links[i]].push([o.links[i + 1], o.links[i + 2]]); this.near[o.links[i + 1]].push([o.links[i], o.links[i + 2]]); } this.ground = new Set(o.ground); }
  get standing() { for (let i = 0; i < this.b.n; i++) if (this.b.stands(i)) return true; return false; }
  /** world bounds of the pieces where they stood: x0 y0 z0 x1 y1 z1 each */
  get boxes(): Float32Array { if (this.box) return this.box; const F = this.k.out!.parts!.frags, B = this.box = new Float32Array(F.length * 6), a = this.at, q = [0, 0, 0]; F.forEach((f, i) => { const o = i * 6; B[o] = B[o + 1] = B[o + 2] = 1e9; B[o + 3] = B[o + 4] = B[o + 5] = -1e9; for (let k = 0; k < f.pts.length; k += 3) { turn(a.q, [(f.pts[k] + f.com[0]) * a.s, (f.pts[k + 1] + f.com[1]) * a.s, (f.pts[k + 2] + f.com[2]) * a.s], q); for (let c = 0; c < 3; c++) { const v = q[c] + a.o[c]; if (v < B[o + c]) B[o + c] = v; if (v > B[o + 3 + c]) B[o + 3 + c] = v; } } }); return B; }
  /** what rests on the feet, part by part: its pieces and how far (m) its weight hangs outside of what carries it */
  parts(on: (i: number) => boolean): { ids: number[]; d: number }[] {
    const F = this.k.out!.parts!.frags, B = this.boxes, seen = new Set<number>(), out: { ids: number[]; d: number }[] = []; for (let s = 0; s < F.length; s++) {
      if (seen.has(s) || this.ground.has(s) || !on(s)) continue; seen.add(s); const ids = [s], P: number[] = []; let m = 0, x = 0, z = 0; for (let k = 0; k < ids.length; k++) { const i = ids[k], c = [(B[i * 6] + B[i * 6 + 3]) / 2, (B[i * 6 + 2] + B[i * 6 + 5]) / 2], w = F[i].mass; m += w; x += w * c[0]; z += w * c[1]; for (const [j] of this.near[i]) { if (!on(j)) continue; if (this.ground.has(j)) { const l = (a: number) => Math.max(B[i * 6 + a], B[j * 6 + a]) - .04, h = (a: number) => Math.min(B[i * 6 + 3 + a], B[j * 6 + 3 + a]) + .04; let x0 = l(0), x1 = h(0), z0 = l(2), z1 = h(2); if (x0 > x1) x0 = x1 = (x0 + x1) / 2; if (z0 > z1) z0 = z1 = (z0 + z1) / 2; P.push(x0, z0, x1, z0, x1, z1, x0, z1); } else if (!seen.has(j)) { seen.add(j); ids.push(j); } } }
      if (!P.length) continue; x /= m; z /= m; let d = 0; for (let a = 0; a < 24; a++) { const c = Math.cos(a * Math.PI / 12), e = Math.sin(a * Math.PI / 12); let h = -1e9; for (let k = 0; k < P.length; k += 2) h = Math.max(h, P[k] * c + P[k + 1] * e); d = Math.max(d, x * c + z * e - h); } out.push({ ids, d });
    } return out;
  }
}

export class Props {
  /** Links in-flight fracture work to the save that requested it. */
  private waiting = new Set<any>();
  jobs = 0; ms = 0; broken = 0; wrecks = new Set<Wreck>(); private kinds = new Map<string, Kind | null>(); private packs = new Map<string, Promise<PackInfo>>(); private man: Map<string, any> | null = null; private due: { e: Entity; k: Kind; b: Blow }[] = []; private hurt = new WeakMap<object, number>(); private t = 0; private jets: { em: any; t: number; life: number; f: any; s: number }[] = []; private asked = new Map<number, { t: number; r: number }>(); private now = 0; private blastFrame = -1; private falling = new Set<Wreck>(); /** a piece of street furniture is lost for good */ onGone: ((key: string) => void) | null = null; /** where they stood */ places = new Map<string, number[]>();
  /** other sources of breakable things: (p, r) → entities */ sources: ((p: V3Like, r: number) => Iterable<Entity> | null | undefined)[] = []; /** sparks and hot parts fly from a broken thing */ onHeat: ((p: number[], r: number, heat: number) => void) | null = null; /** gas bottles, fuel cans, extinguishers: true = it went off */ onBang: ((e: any, by: Entity | null) => boolean) | null = null;
  constructor(private ctx: Ctx, private debris: Debris, private glass: Glass) { const c = ctx as any; this.sources.push((p, r) => c.world?.propsNear?.(p, r), (p, r) => c.interiors?.propsNear?.(p, r)); }
  async init() { const [a, b, v] = await Promise.all([tryJSON<any>('models/props_ph/manifest.json'), tryJSON<any>('models/props_custom/manifest.json'), tryJSON<any>('models/veg/manifest.json')]); const m = new Map<string, any>(); for (const l of [a, b]) for (const e of Array.isArray(l) ? l : l?.models ?? []) m.set(e.id, e); for (const e of Array.isArray(v) ? v : v?.species ?? []) if (!m.has(e.id)) m.set(e.id, e); this.man = m; this.kinds.clear(); }

  // ---------------------------------------------------------------- what is it
  kindOf(e: any): Kind | null {
    if (!e || e.kind !== 'prop' && !e.model) return null; const id = String(e.model ?? ''); if (!id) return null; const def0 = e.def ?? this.man?.get(id), tree = !!(e.tree || def0?.variants), key = tree ? `${id}/${e.variant ?? 0}` : id; let k = this.kinds.get(key); if (k !== undefined) return k; const def = def0?.pack || def0?.variants ? def0 : this.man?.get(id) ?? def0; if (!def) { if (this.man) this.kinds.set(key, null); return null; }
    const rec = tree ? treeRec(def.variants ? def : this.man?.get(id), e.variant ?? 0) : recOf(def); k = rec ? { id, rec, def, tough: toughness(rec), push: tree ? (def.variants ? def : this.man?.get(id))?.variants?.[(e.variant ?? 0) % def.variants.length]?.breaks?.impulse ?? 6e4 : 0, out: null, load: null, used: 0 } : null; this.kinds.set(key, k); return k; }
  /** fracture of a model, made once */
  need(k: Kind, pr = 7): Promise<PropOut | null> {
    k.used = this.now; return k.load ??= (async () => { this.jobs++; const t0 = performance.now(); try { const M = this.ctx.gfx.mats, path = k.rec.pack; let p = this.packs.get(path); if (!p) this.packs.set(path, p = this.ctx.jobs.run<PackInfo>('destruct.pack', { path }, { priority: pr })); const info = await p, pre = k.rec.mode === 'tree' ? ['v:', ''] : ['p:', 'n:', 'i:', 'gearp:', '']; const used = new Set(info.models.find(m => m.name === k.rec.model)?.mats ?? info.mats.map((_, i) => i));
      const ids = info.mats.map((m: any, i: number) => { if (!used.has(i)) return 0; for (const q of pre) { const n = `${q}${m.asset ?? ''}/${m.name}#${i}`; if (M.has(n)) return M.id(n); } return M.define({ ...m, name: `dxp:${path}/${m.name}#${i}` }); }); const job: PropJob & { cls: string[] } = { rec: k.rec, ids, cls: ids.map((i: number) => M.cls(i)), seed: 11, cook: true, maxTris: k.rec.mode === 'tree' ? 9000 : k.rec.mode === 'rock' ? 4200 : 7000 };
      k.out = await this.ctx.jobs.run<PropOut>('destruct.prop', job, { priority: pr }); } catch (e) { console.error('[destruct] prop', k.id, e); this.packs.delete(k.rec.pack); } this.jobs--; this.ms = this.ms * .7 + (performance.now() - t0) * .3; if (!k.out) setTimeout(() => k.load = null, 4000); return k.out; })(); }
  /** models that could break soon get their pieces now; the oldest ones are forgotten */
  private prepare() { if ((this.ctx as any).opened === false) return; /* nothing breaks before one is playing */ const c = this.ctx.view.pos; let load = 0, bytes = 0; const K: Kind[] = []; for (const k of this.kinds.values()) if (k) { if (k.load && !k.out) load++; if (k.out) { bytes += k.out.bytes; K.push(k); } } if (bytes > 9e7) { K.sort((a, b) => a.used - b.used); for (const k of K) { if (bytes < 6e7) break; if (this.now - k.used < 6 || [...this.wrecks].some(w => w.k === k)) continue; bytes -= k.out!.bytes; k.out = null; k.load = null; } } if (load > 1) return; const L: { k: Kind; d: number }[] = [], seen = new Set<Kind>(); for (const s of this.sources) for (const e of s(c, 32) ?? []) { const k = this.kindOf(e); if (!k) continue; k.used = this.now; if (k.load || seen.has(k)) continue; seen.add(k); L.push({ k, d: Math.hypot(e.pos[0] - c[0], e.pos[2] - c[2]) + (k.rec.fam === 'metal' ? 8 : 0) + (k.rec.mode === 'tree' ? 14 : 0) }); } L.sort((a, b) => a.d - b.d); for (const q of L.slice(0, 2 - load)) void this.need(q.k, 2); }

  // ---------------------------------------------------------------- blows
  private work(d: Damage, k: Kind, e: any): number { const J = d.impulse || 0, M = Math.max(.05, k.rec.mass), s = d.source as any; switch (d.type) { case 'bullet': return d.amount * 9 * (k.rec.elec ? 1.1 : BULLET[k.rec.fam] ?? .2); case 'melee': return Math.max(d.amount * 5.5, J * J / 12); case 'impact': { const mo = s?.spec?.mass ?? (s && s !== e ? s.mass ?? (s.kind === 'ped' ? 75 : s.kind === 'prop' ? s.def?.mass ?? 10 : 0) : 0), loose = this.loose(e); const mu = loose ? mo ? mo * M / (mo + M) : M : mo || M; return J * J / (2 * mu) * .8; } case 'fall': return J * J / (2 * M); case 'fire': return d.amount * 8; default: return d.amount * 6; } }
  private loose(e: any) { const P = this.ctx.physics as any; return !!(e.body && P?.has?.(e.body) && P.motionOf(e.body) === 'dynamic'); }
  /** Damage from combat, physics or scripts; true = the prop reacted */
  hit(e: any, d: Damage): boolean {
    if (!e || e.state === 'gone' || e.removed || e._dxBusy) return false; if (d.type === 'explosion' && this.blastFrame === this.ctx.time.frame) return true; if (this.onBang && (d.type === 'bullet' && d.amount > 12 && Math.random() < .5 || d.type === 'impact' && d.impulse > 900) && this.onBang(e, d.source ?? null)) return true; const k = this.kindOf(e); if (!k) return false; const E = this.work(d, k, e), b: Blow = { p: [d.point[0], d.point[1], d.point[2]], dir: unit(d.dir), E, J: d.impulse || 0, v: 0, type: d.type, by: d.source ?? null }; const m = (d.source as any)?.vel; if (d.type === 'impact' && m) b.v = Math.hypot(m[0], m[1], m[2]); else b.v = d.type === 'melee' ? 5 : Math.min(14, d.impulse / Math.max(1, k.rec.mass));
    if (k.rec.elec && d.type === 'bullet') this.spark(b.p, b.dir.map(v => -v), .6); return this.take(e, k, b); }
  private take(e: any, k: Kind, b: Blow): boolean {
    if (k.rec.mode === 'tree') return this.tree(e, k, b);
    const rock = k.rec.mode === 'rock', spallAt = rock ? rockSpallThreshold(k.tough, k.rec.mass, k.rec.anchored) : k.tough;
    const minE = rock ? Math.min(12, k.tough * .005) : k.tough * .04;
    const was = this.hurt.get(e) ?? 0, now = was + (b.E > minE ? b.E : 0);
    this.hurt.set(e, now);
    if (now >= spallAt) {
      this.go(e, k, rock && k.rec.anchored ? { ...b, E: Math.max(b.E, now * .75) } : b);
      return true;
    }
    if (rock && b.E > minE) {
      if (!k.out && now > spallAt * .2 && b.type !== 'fire') void this.need(k);
      if (!b.quiet) this.chipRock(b, Math.min(1, now / spallAt));
    }
    if (this.stands(k)) { if (!k.out) { if (b.type !== 'fire') void this.need(k); } else if (k.out.panes.length) { const i = this.paneHit(k, this.where(e), b); if (i >= 0) { this.go(e, k, b); return true; } } }
    return b.E > minE;
  }
  /** Sub-threshold surface chipping and micro-cracking on rocks/boulders. */
  private chipRock(b: Blow, pct: number) {
    const fx = this.ctx.fx as any, backDir = [-b.dir[0], Math.max(.25, -b.dir[1] + .35), -b.dir[2]];
    const n = Math.min(22, Math.max(5, Math.round(6 + pct * 14 + Math.sqrt(b.E) * .12)));
    fx?.burst('concrete_chips', b.p, { dir: backDir, n, scale: Math.min(1.2, .45 + pct * .5), color: [.52, .50, .47] });
    fx?.burst('dust_impact', b.p, { dir: backDir, scale: Math.min(1.1, .35 + pct * .45), color: [.55, .52, .48] });
    if (pct > .35) fx?.decal?.('crack', b.p, backDir, .28 + pct * .45, { life: 360, depth: .12 });
    this.ctx.audio?.play?.(pct > .6 ? 'concrete_crumble' : 'stone_hit', { pos: b.p, gain: Math.min(1.3, .45 + pct * .55), pitch: .85 + Math.min(.3, pct * .25) });
  }
  /** heavy fixed things break piece by piece */
  private stands(k: Kind) { const r = k.rec; return (r.mode === 'kit' || r.mode === 'rock') && r.anchored && (r.mass > 35 || r.pieces > 7); }
  /** pane of a prop under a line */
  private paneHit(k: Kind, at: P7, b: Blow, live?: (i: number) => boolean): number { let best = -1, bt = 1e9; const P = k.out!.panes, d0 = [b.p[0] - at.o[0], b.p[1] - at.o[1], b.p[2] - at.o[2]], p = back(at.q, d0).map(v => v / at.s), d = back(at.q, b.dir); P.forEach((n, i) => { if (live && !live(i)) return; const l = back(n.q, [p[0] - n.c[0], p[1] - n.c[1], p[2] - n.c[2]]), r = back(n.q, d); if (Math.abs(r[2]) < .08) return; const t = -l[2] / r[2]; if (t < -.35 || t > 1.2) return; const x = l[0] + r[0] * t, y = l[1] + r[1] * t; if (Math.abs(x) > n.w / 2 || Math.abs(y) > n.h / 2) return; if (t < bt) { bt = t; best = i; } }); return best; }
  /** radius and height of a thing that can break */
  size(e: any): { r: number; h: number } | null { const k = this.kindOf(e); if (!k) return null; const r = k.rec, s = e.scale ?? 1; return r.mode === 'tree' ? { r: Math.max(.25, (r.tree?.trunkRadius ?? .15) * 2) * s, h: r.max[1] * s * .8 } : { r: Math.hypot(r.max[0] - r.min[0], r.max[2] - r.min[2]) * .4 * s, h: r.max[1] * s }; }
  /** something heavy comes down on it */
  crush(e: any, m: number, v: number, dir: number[], p: number[], by: Entity | null) { this.asked.delete(e.body ?? 0); this.ram(e, m, v, dir, p, by); this.asked.delete(e.body ?? 0); }
  /** N·s a fixed prop takes from something that runs into it during the physics step (Infinity = solid) */
  ram(e: any, m: number, v: number, dir: number[], p: number[], by: Entity | null): number {
    if (e._dxBusy) return 1; const k = this.kindOf(e); if (!k || e.state === 'gone') return Infinity; const id = e.body ?? 0, a = this.asked.get(id); if (a && this.now - a.t < .2) return a.r; const E = .5 * m * v * v * .75, was = this.hurt.get(e) ?? 0; let r = Infinity;
    if (k.rec.mode === 'tree') { if (m * v > k.push) r = k.push; }
    else if (k.rec.mode === 'rock') {
      const spallAt = rockSpallThreshold(k.tough, k.rec.mass, k.rec.anchored), rest = Math.max(spallAt * .2, spallAt - was);
      if (E > rest) {
        // Boulders absorb heavy momentum when cleaved; massive anchored cores still jolt/deflect vehicles strongly
        const cleaveTol = Math.min(E * .85, rest + Math.min(k.tough * .45, E * .35));
        r = m * (v - Math.sqrt(Math.max(0, v * v - 2 * cleaveTol / m))) + Math.min(m * .55, k.rec.mass * .22) * v;
      } else if (E > spallAt * .12) {
        this.hurt.set(e, was + E * .45);
        this.rockChips.push({ p: p.slice(), dir: unit(dir), E, pct: (was + E * .45) / spallAt });
      }
    } else { const rest = Math.max(k.tough * .15, k.tough - was); if (E > rest) r = m * (v - Math.sqrt(Math.max(0, v * v - 2 * rest / m))) + Math.min(m, k.rec.mass) * v * .25; else if (E > k.tough * .1) this.hurt.set(e, was + E * .35); }
    if (r < Infinity) this.due.push({ e, k, b: { p: p.slice(), dir: unit(dir), E, J: m * v, v, type: 'impact', by } }); else if (E > 3000 && k.rec.mode === 'tree') this.due.push({ e, k, b: { p: p.slice(), dir: unit(dir), E, J: m * v, v, type: 'impact', by } }); this.asked.set(id, { t: this.now, r }); return r; }
  private rockChips: { p: number[]; dir: number[]; E: number; pct: number }[] = [];
  /** the same for a piece of a wreck that still stands */
  ramPiece(b: Batch, i: number, m: number, v: number, dir: number[], p: number[], by: Entity | null): number { const w = this.of(b); if (!w || !b.stands(i)) return Infinity; const c = this.bond(w, i), E = .5 * m * v * v * .75; if (E < c) return Infinity; this.later.push({ w, b: { p: p.slice(), dir: unit(dir), E, J: m * v, v, type: 'impact', by } }); return m * (v - Math.sqrt(Math.max(0, v * v - 2 * c / m))) + Math.min(m, b.mass[i]) * v * .3; }
  private later: { w: Wreck; b: Blow }[] = [];
  of(b: Batch): Wreck | null { for (const w of this.wrecks) if (w.b === b) return w; return null; }
  /** thin or brittle things that fall */
  fragile(e: any, J: number, v: number, dir: number[], p: number[], other: Entity | null) { const k = this.kindOf(e); if (!k || k.rec.fam !== 'glass' && k.rec.fam !== 'ceramic' && k.rec.fam !== 'mirror') return; const E = Math.min(J * J / (2 * k.rec.mass), .5 * k.rec.mass * v * v + J * v * .2); if (E > k.tough * .55) this.hit(e, { amount: E / 5, type: 'fall', point: p, dir, impulse: Math.sqrt(2 * k.rec.mass * E * 1.4), source: other }); }

  /** pressure wave of an explosion */
  blast(p: number[], power: number, by: Entity | null) {
    this.blastFrame = this.ctx.time.frame; const A = blastA(power) * 1000, reach = 2.4 + 5.4 * Math.pow(power, .45), P = this.ctx.physics as any, seen = new Set<Entity>(); const open = (q: number[], ig?: number) => { const d = [q[0] - p[0], q[1] - p[1], q[2] - p[2]], l = Math.hypot(d[0], d[1], d[2]); if (l < .4 || !P?.n) return 1; return P.raycast(p, d.map(x => x / l), l - .25, LAYER.world, ig) ? .12 : 1; }; let n = 0;
    for (const s of this.sources) for (const e of s(p, reach + 3) ?? []) { const x = e as any; if (seen.has(e) || x.state === 'gone' || x._dxBusy) continue; seen.add(e); const k = this.kindOf(x); if (!k) continue; const at = this.where(x), r = k.rec, sc = at.s, c = turn(at.q, [0, 1, 2].map(a => (r.min[a] + r.max[a]) / 2 * sc)).map((v, a) => v + at.o[a]); const w = Math.max(r.max[0] - r.min[0], r.max[2] - r.min[2]) * sc, h = (r.max[1] - r.min[1]) * sc, d = Math.max(.35, Math.hypot(c[0] - p[0], Math.max(0, Math.abs(c[1] - p[1]) - h * .45), c[2] - p[2]) - w * .3); if (d > reach) continue; const vis = open(c, x.body), dir = unit([c[0] - p[0], c[1] - p[1] + .15 * d, c[2] - p[2]]);
      const b: Blow = { p: [p[0], p[1], p[2]], dir, E: 0, J: 0, v: 0, type: 'explosion', by, power }; if (r.mode === 'tree') { b.J = 1500 * Math.pow(power, .8) / (1 + (d / 1.4) ** 2) * (r.tree!.trunkRadius * 7) * vis; b.E = 5000; this.tree(x, k, b); continue; } const area = Math.min(4.5, w * h * .8), E = A / Math.pow(d, 2.5) * area * .035 * vis; b.E = E; b.J = Math.sqrt(2 * E * r.mass * .5); if (this.stands(k) && k.out?.panes.length && E > 25) { this.go(x, k, b); n++; } else if (E > k.tough * .05) { this.take(x, k, b); n++; } if (n > 60) break; }
    for (const w of [...this.wrecks]) { if (!w.standing) continue; const d = Math.hypot(w.at.o[0] - p[0], w.at.o[1] - p[1], w.at.o[2] - p[2]); if (d < reach + 3) this.strike(w, { p: [p[0], p[1], p[2]], dir: unit([w.at.o[0] - p[0], .3, w.at.o[2] - p[2]]), E: A, J: 0, v: 0, type: 'explosion', by, power }); } }

  // ---------------------------------------------------------------- coming apart
  private where(e: any): P7 { const P = this.ctx.physics as any, s = e.scale ?? 1; if (this.loose(e)) { P.poseNow(e.body, A3, Q4); const c = e._c ?? e.bodyOffset ?? [0, 0, 0], o = turn(Q4, [-c[0], -c[1], -c[2]]), v = [0, 0, 0], w = [0, 0, 0]; P.vel(e.body, v); P.angVel(e.body, w); return { o: [A3[0] + o[0], A3[1] + o[1], A3[2] + o[2]], q: [Q4[0], Q4[1], Q4[2], Q4[3]], v, w, s }; } const y = e.yaw ?? 0; return { o: [e.pos[0], e.pos[1], e.pos[2]], q: e.quat ? [e.quat[0], e.quat[1], e.quat[2], e.quat[3]] : [0, Math.sin(y / 2), 0, Math.cos(y / 2)], v: [0, 0, 0], w: [0, 0, 0], s }; }
  private lightAt(e: any, p: V3Like): [number, number, number] { const l = Array.isArray(e?.light) ? e.light : null; if (l) return [l[0], l[1], l[3] ?? l[2] ?? 1]; const i = (this.ctx as any).interiors?.light?.(p); return i ? [i.day ?? 0, i.lamp ?? 0, i.sky ?? .2] : [0, 0, 1]; }
  /** burnt through: it falls into charred pieces where it stands */
  crumble(e: any, k: Kind, by: Entity | null) { this.go(e, k, { p: [e.pos[0], e.pos[1] + (k.rec.max[1] - k.rec.min[1]) * .5, e.pos[2]], dir: [0, -1, 0], E: k.tough * 1.02, J: 0, v: 0, type: 'fire', by, quiet: true }); }
  private whenReady(e: any, k: Kind, run: (o: PropOut) => void) {
    const waiting = this.waiting;
    e._dxBusy = true;
    waiting.add(e);
    void this.need(k, 9).then(o => {
      if (waiting !== this.waiting) return;
      waiting.delete(e);
      e._dxBusy = false;
      if (o && e.state !== 'gone' && !e.removed) run(o);
    });
  }
  private go(e: any, k: Kind, b: Blow) {
    if (e._dxBusy) return;
    const burst = () => { e._dxBusy = true; this.burst(e, k, b); };
    if (k.out) burst(); else this.whenReady(e, k, burst);
  }
  private burst(e: any, k: Kind, b: Blow) {
    const o = k.out!, r = k.rec; if (!o.parts) { e._dxBusy = false; return; } const at = this.where(e), S = this.ctx.gfx.scene, inst = typeof e.inst === 'number' ? e.inst : -1, tint = inst >= 0 ? S.inst.u32[inst * 32 + 29] : undefined; const cen = turn(at.q, [0, 1, 2].map(a => (r.min[a] + r.max[a]) / 2 * at.s)).map((v, a) => v + at.o[a]), light = this.lightAt(e, cen); this.broken++;
    const cable = r.mode === 'pole' ? (this.ctx as any).world?.cablesOf?.(e) : null; const key = String(e.key ?? `${k.id}@${at.o.map(v => v.toFixed(1)).join()}`), pos = [e.pos[0], e.pos[1], e.pos[2]]; k.used = this.now; this.lost(e, key);
    if (e.remove) e.remove(); else { if (inst >= 0) S.removeInstance(inst); if (e.body) (this.ctx.physics as any)?.remove(e.body); this.ctx.ents.remove(e); } e.state = 'gone'; e._dxBusy = false;
    const base = { origin: at.o, quat: at.q, scale: at.s, light, tint, owner: b.by, tag: { prop: key, model: k.id }, friction: r.mode === 'rock' ? .72 : r.fam === 'fabric' ? .9 : undefined };
    if (this.stands(k)) { const ent: any = { id: 0, kind: 'prop', model: k.id + '#wreck', pos, radius: .5, height: 1, alive: true, damage: (d: Damage) => { const i = w; if (i) this.strike(i, { p: [d.point[0], d.point[1], d.point[2]], dir: unit(d.dir), E: this.work(d, k, ent), J: d.impulse, v: 4, type: d.type, by: d.source ?? null }); } }; const B = this.debris.spawn(o.parts, { ...base, stand: () => true, entity: ent, onRest: undefined }); if (!B) return; const w: Wreck = new Wreck(k, B, at, ent, key); this.wrecks.add(w); if (!b.quiet) this.show(k, at, cen, b, .5); this.strike(w, b.type === 'explosion' ? { ...b, E: blastA(b.power ?? 1) * 1000 } : b); return; }
    if (r.mode === 'pole') { this.pole(k, at, b, base, key, cen, cable); return; }
    // loose things fly apart as a whole
    const M = r.mass * at.s ** 3, Ek = Math.max(0, b.E - k.tough * .5), v0 = b.type === 'explosion' ? 0 : b.type === 'fire' ? .12 : b.type === 'impact' && b.v > 3 ? Math.min(24, b.v * .8) : Math.min(b.type === 'bullet' ? 2.2 : 4.2, Math.sqrt(2 * Ek * .3 / M)), size = Math.max(...r.max.map((v, a) => v - r.min[a])) * at.s, vel: number[][] = []; const soft = SOFT.has(r.fam) ? .5 : 1, avgM = M / Math.max(1, o.parts.frags.length);
    const B = this.debris.spawn(o.parts, { ...base, launch: (i, p, v, w) => { this.fling(p, at, cen, b, v0, size, o.parts!.frags[i].mass, o.parts!.frags[i].r, v, w, soft, r.mode === 'rock', avgM); vel[i] = [v[0], v[1], v[2]]; }, tiny: .012 }); if (B) this.wrecks.add(new Wreck(k, B, at, null, key)); this.crumbs(k, at, base, i => vel[i] ?? [0, 0, 0], () => true); if (!b.quiet) this.show(k, at, cen, b, 1); }
  /** start velocity of one piece */
  private fling(p: number[], at: P7, cen: number[], b: Blow, v0: number, size: number, m: number, r: number, v: number[], w: number[], soft = 1, rock = false, avgMass = m) {
    const x = p[0] - at.o[0], y = p[1] - at.o[1], z = p[2] - at.o[2], u = at.w; v[0] = at.v[0] + u[1] * z - u[2] * y; v[1] = at.v[1] + u[2] * x - u[0] * z; v[2] = at.v[2] + u[0] * y - u[1] * x;
    if (rock) { w[0] = u[0]; w[1] = u[1]; w[2] = u[2]; launchRockFrag(p, cen, b, v0, size, m, avgMass, r, v, w); return; }
    if (b.type === 'explosion') { const d = [p[0] - b.p[0], p[1] - b.p[1], p[2] - b.p[2]], l = Math.max(.3, Math.hypot(d[0], d[1], d[2])), ar = Math.min(1.2, 1.6 * r * r), s = Math.min(18, 1500 * Math.pow(b.power ?? 1, .8) / (1 + (l / 1.4) ** 2) * ar / Math.max(.05, m)) * (.55 + .7 * Math.random()); v[0] += d[0] / l * s; v[1] += d[1] / l * s + s * .22; v[2] += d[2] / l * s; } else { const d = Math.hypot(p[0] - b.p[0], p[1] - b.p[1], p[2] - b.p[2]), n = Math.exp(-d / (.2 + size * .5)), s = v0 * (.25 + .75 * n) * (.7 + .5 * Math.random()), o = [p[0] - cen[0], p[1] - cen[1], p[2] - cen[2]], l = Math.hypot(o[0], o[1], o[2]) + .02, q = Math.min(2.2, .35 + v0 * .22) * soft; v[0] += b.dir[0] * s + o[0] / l * q * Math.random(); v[1] += b.dir[1] * s * .8 + o[1] / l * q * .6 * Math.random() + s * .12; v[2] += b.dir[2] * s + o[2] / l * q * Math.random(); }
    const s = Math.min(12, Math.hypot(v[0] - at.v[0], v[1] - at.v[1], v[2] - at.v[2]) * .5 / Math.max(.06, r)); w[0] = u[0] + R(s); w[1] = u[1] + R(s); w[2] = u[2] + R(s); }
  private crumbs(k: Kind, at: P7, base: any, vel: (parent: number) => number[], which: (parent: number) => boolean) { const D = k.out!.dust; if (!D || k.rec.mode !== 'kit' && k.rec.mode !== 'rock') return; const c = this.ctx.view.pos, d = Math.hypot(at.o[0] - c[0], at.o[2] - c[2]); if (d > 38) return; const from = k.out!.from; const nan = new Set<number>(); D.frags.forEach((_, i) => { if (!which(from[i])) nan.add(i); }); if (nan.size === D.frags.length) return; const B = this.debris.spawn(D, { ...base, tiny: 1e9, maxDist: 45, launch: (i, _p, v, w) => { const q = vel(from[i]), s = 1.1 + Math.hypot(q[0], q[1], q[2]) * .3; v[0] = q[0] * .7 + R(s); v[1] = q[1] * .7 + Math.random() * s * .9; v[2] = q[2] * .7 + R(s); w[0] = R(20); w[1] = R(20); w[2] = R(20); } }); if (B) for (const i of nan) this.debris.drop(B, i); }

  /** J one piece of a standing thing takes before it breaks away */
  private bond(w: Wreck, i: number) {
    const f = w.k.out!.fam[i], m = w.b.mass[i];
    if (w.k.rec.mode === 'rock') {
      const core = w.ground.has(i) && w.k.out!.parts?.frags[i]?.tag === ROCK_CORE;
      const base = toughness({ ...w.k.rec, mode: 'rock', fam: 'stone', mass: m });
      return Math.max(40, base * (core ? 1.12 : .42));
    }
    return Math.max(3, toughness({ ...w.k.rec, mode: 'kit', fam: f, mass: m }) * (f === 'metal' ? .8 : .6));
  }
  private specs = new WeakMap<Wreck, Map<number, PaneSpec>>();
  private paneSpec(w: Wreck, i: number): PaneSpec { let m = this.specs.get(w); if (!m) this.specs.set(w, m = new Map()); let s = m.get(i); if (!s) { const n = w.k.out!.panes[i], a = w.at, c = turn(a.q, n.c.map(v => v * a.s)); s = { pos: [a.o[0] + c[0], a.o[1] + c[1], a.o[2] + c[2]], quat: qmul(a.q, n.q), w: n.w * a.s, h: n.h * a.s, thick: n.t, glass: n.kind, mat: n.mat, held: n.kind === 'tempered' ? 0 : 15, key: `${w.key}/p${i}`, light: this.lightAt(null, a.o), remove: () => this.debris.drop(w.b, n.piece) }; m.set(i, s); } return s; }
  /** a blow against something that stands: near pieces come off, what they carried comes down */
  strike(w: Wreck, b: Blow) {
    const B = w.b, o = w.k.out; if (!o || B.dead) return; const P = o.panes, own = new Map(P.map((n, i) => [n.piece, i])), off: number[] = [], at = [0, 0, 0]; let E = b.E; const blast = b.type === 'explosion', brk = (i: number, e: number, q: number[], force = false) => { const s = this.paneSpec(w, i); this.glass.hit(s, q, b.dir, { energy: e, type: blast ? 'explosion' : b.type === 'bullet' ? 'bullet' : 'melee', r: blast ? .2 : b.type === 'bullet' ? .005 : .06, source: b.by, speed: blast ? 6 : Math.min(8, b.v * .6), force: force ? 'break' : undefined }); };
    if (!blast) { const i = this.paneHit(w.k, w.at, b, j => B.stands(P[j].piece)); if (i >= 0) { const s = this.paneSpec(w, i), n = turn(s.quat!, [0, 0, 1]), t = ((s.pos[0] - b.p[0]) * n[0] + (s.pos[1] - b.p[1]) * n[1] + (s.pos[2] - b.p[2]) * n[2]) / (n[0] * b.dir[0] + n[1] * b.dir[1] + n[2] * b.dir[2] || 1); brk(i, b.type === 'bullet' ? 450 : Math.min(3000, b.E), [b.p[0] + b.dir[0] * t, b.p[1] + b.dir[1] * t, b.p[2] + b.dir[2] * t]); if (b.type === 'bullet') return; E -= blunt({ w: s.w, h: s.h, t: s.thick ?? .006, kind: s.glass ?? 'float', held: 15, seed: 1 }); } }
    const L: { i: number; d: number }[] = []; for (let i = 0; i < B.n; i++) if (B.stands(i)) { B.at(i, at); L.push({ i, d: Math.max(.05, Math.hypot(at[0] - b.p[0], at[1] - b.p[1], at[2] - b.p[2]) - B.r[i] * .55) }); } L.sort((x, y) => x.d - y.d); const reach = blast ? 99 : .35 + Math.min(2.6, Math.sqrt(b.E / 9000)) + (b.r ?? 0);
    for (const { i, d } of L) { const j = own.get(i); if (blast) { const e = b.E / Math.pow(Math.max(.4, d), 2.5) * Math.min(3, B.r[i] ** 2 * 1.4) * .035; if (j !== undefined) { if (e > 20) { B.at(i, at); brk(j, e * 3, at); } } else { w.hurt[i] += e; if (w.hurt[i] > this.bond(w, i)) off.push(i); } continue; } if (d > reach || E <= 0) break; if (j !== undefined) { if (E > 60) { B.at(i, at); brk(j, E, at); } continue; } const c = this.bond(w, i); if (E + w.hurt[i] < c) { w.hurt[i] += E * .6; break; } E -= Math.max(0, c - w.hurt[i]); off.push(i); }
    if (!off.length && w.k.rec.mode === 'rock' && !b.quiet && L.length) this.chipRock(b, Math.min(1, w.hurt[L[0].i] / Math.max(1, this.bond(w, L[0].i))));
    this.release(w, off, b); }
  /** takes pieces out and lets everything fall that has lost its way to the ground */
  private release(w: Wreck, off: number[], b: Blow) {
    const B = w.b, o = w.k.out!, gone = new Set(off), own = new Map(o.panes.map((n, i) => [n.piece, i])), seen = new Set<number>(), st: number[] = []; for (const g of w.ground) if (B.stands(g) && !gone.has(g)) { seen.add(g); st.push(g); } while (st.length) { const a = st.pop()!; for (const [n] of w.near[a]) if (!seen.has(n) && !gone.has(n) && B.stands(n) && !own.has(n)) { seen.add(n); st.push(n); } } const drop: number[] = []; for (let i = 0; i < B.n; i++) { if (!B.stands(i) || gone.has(i) || seen.has(i)) continue; const j = own.get(i); if (j !== undefined) { if (w.near[i].some(([n]) => seen.has(n))) continue; const p = B.at(i); this.glass.hit(this.paneSpec(w, j), p, [0, -1, 0], { force: 'break', energy: 50, source: b.by }); continue; } drop.push(i); } if (!off.length && !drop.length) return;
    // what is held on one side only tips over
    if (!w.over) { w.over = new Float32Array(B.n); for (const p of w.parts(i => !own.has(i))) for (const i of p.ids) w.over[i] = p.d; } for (const p of w.parts(i => seen.has(i) && !own.has(i))) { let d0 = 0, h = 0; for (const i of p.ids) { d0 = Math.max(d0, w.over[i]); h = Math.max(h, w.boxes[i * 6 + 4] - w.at.o[1]); } if (p.d > d0 + .16 + .05 * h) for (const i of p.ids) { drop.push(i); seen.delete(i); } } for (let j = 0; j < o.panes.length; j++) { const i = o.panes[j].piece; if (B.stands(i) && !gone.has(i) && !w.near[i].some(([n]) => seen.has(n))) this.glass.hit(this.paneSpec(w, j), B.at(i), [0, -1, 0], { force: 'break', energy: 50, source: b.by }); }
    const rock = w.k.rec.mode === 'rock', size = Math.max(.8, ...w.k.rec.max.map((v, a) => v - w.k.rec.min[a])) * w.at.s, at = { ...w.at, v: [0, 0, 0], w: [0, 0, 0] };
    const cen = rock ? turn(w.at.q, [0, 1, 2].map(a => (w.k.rec.min[a] + w.k.rec.max[a]) / 2 * w.at.s)).map((v, a) => v + w.at.o[a]) : B.at(off[0] ?? drop[0]);
    const avgM = w.k.rec.mass * w.at.s ** 3 / Math.max(1, B.n), v0 = b.type === 'explosion' ? 0 : b.type === 'impact' && b.v > 3 ? Math.min(22, b.v * (rock ? .58 : .75)) : (rock ? 3.2 : 2.4), vel = new Map<number, number[]>();
    for (const i of off) { const p = B.at(i); V.fill(0); W.fill(0); this.fling(p, at, cen, b, v0, size, B.mass[i], B.r[i], V, W, 1, rock, avgM); vel.set(i, [V[0], V[1], V[2]]); this.debris.loosen(B, i, V, W); } this.comeDown(w, drop, b, vel);
    const base = { origin: w.at.o, quat: w.at.q, scale: w.at.s, light: this.lightAt(null, w.at.o), owner: b.by, tag: { prop: w.key, model: w.k.id } }; this.crumbs(w.k, w.at, base, i => vel.get(i) ?? [0, 0, 0], i => vel.has(i)); o.panes.forEach((n, j) => { if (!B.stands(n.piece) && !w.near[n.piece].some(([m]) => B.stands(m))) this.glass.drop(this.paneSpec(w, j)); }); if (off.length && !b.quiet) this.show(w.k, w.at, cen, b, Math.min(1, .3 + off.length * .15)); w.ent && (w.ent.alive = w.standing); }

  /** what has lost its support falls as one structure; the joints give way when it hits the ground */
  private comeDown(w: Wreck, drop: number[], b: Blow, vel: Map<number, number[]>) {
    const B = w.b, P = this.ctx.physics as any, S = new Set(drop), up = new Map<number, number>(), root = (i: number): number => { let r = i; while (up.get(r)! !== r) r = up.get(r)!; up.set(i, r); return r; }, E: [number, number, number][] = [], J: [number, number, number][] = [], size = new Map<number, number>(); for (const i of drop) up.set(i, i); for (const i of drop) for (const [j, a] of w.near[i]) if (i < j && S.has(j)) E.push([i, j, a]); E.sort((x, y) => y[2] - x[2]); for (const e of E) { if (J.length > 44) break; const a = root(e[0]), c = root(e[1]); if (a === c) continue; up.set(a, c); J.push(e); } for (const i of drop) size.set(root(i), (size.get(root(i)) ?? 0) + 1);
    for (const i of drop) { const one = size.get(root(i)) === 1 || !P?.n; vel.set(i, [0, 0, 0]); if (one) { V[0] = R(.15); V[1] = 0; V[2] = R(.15); W[0] = R(.4); W[1] = R(.2); W[2] = R(.4); this.debris.loosen(B, i, V, W, .03 + Math.random() * .22); } else { const k = b.type === 'explosion' ? 0 : .25; V[0] = b.dir[0] * k; V[1] = 0; V[2] = b.dir[2] * k; W[0] = W[1] = W[2] = 0; this.debris.loosen(B, i, V, W); } }
    const X = w.boxes, HOLD: Partial<Record<Fam, number>> = { metal: 3.4, wood: 2.2, plastic: 2.4, stone: .8, ceramic: .6, fabric: 3, glass: .5 }; for (const [i, j, a] of J) { const p = B.body[i], q = B.body[j]; if (!p || !q) continue; const at = [0, 1, 2].map(c => (Math.max(X[i * 6 + c], X[j * 6 + c]) + Math.min(X[i * 6 + 3 + c], X[j * 6 + 3 + c])) / 2), m = Math.min(B.mass[i], B.mass[j]), f = w.k.out!.fam, h = Math.min(HOLD[f[i]] ?? 1.6, HOLD[f[j]] ?? 1.6) * Math.min(1.2, .45 + Math.sqrt(a) * 6), k = m * h + 1; const jt = P.joint({ type: 'fixed', a: p, b: q, pos: at, breakImpulse: k, breakTorque: k * Math.max(.2, Math.min(B.r[i], B.r[j])) }); if (jt) w.joints.push(jt); }
  }

  /** lamp posts, signals, masts: shear off at the foot when they are hit fast, bend over when they are hit slowly */
  private pole(k: Kind, at: P7, b: Blow, base: any, key: string, cen: number[], cables: any[] | null) {
    const o = k.out!, F = o.parts!.frags, top = F.findIndex(f => f.com[1] > k.rec.cut), P = this.ctx.physics as any; const B = this.debris.spawn(o.parts!, { ...base, stand: i => i !== top, layer: LAYER.dynamic, keep: true }); if (!B) return; const w = new Wreck(k, B, at, null, key); this.wrecks.add(w); const id = top >= 0 ? B.body[top] : 0; const foot = turn(at.q, [0, k.rec.cut * at.s, 0]).map((v, a) => v + at.o[a]); let D = b.type === 'explosion' ? unit([at.o[0] - b.p[0], 0, at.o[2] - b.p[2]]) : unit([b.dir[0], 0, b.dir[2]]); if (!D[0] && !D[2]) D = [1, 0, 0]; const m = B.mass[Math.max(0, top)];
    if (id && P?.n) { const fast = b.type === 'impact' && b.v > 9.5; if (fast) { const J = m * Math.min(13, b.v * .7) / 4; P.impulse(id, [D[0] * J, J * .12, D[2] * J], [b.p[0], Math.max(at.o[1] + .1, b.p[1]), b.p[2]]); } else { const ax = [D[2], 0, -D[0]], j = P.joint({ type: 'hinge', a: 0, b: id, pos: foot, axis: ax, min: -.25, max: 1.75, friction: m * 1.2, breakImpulse: m * 9 }); P.setVel(id, turn([0, 0, 0, 1], [D[0], 0, D[2]]).map(v => v * .5), [ax[0] * .2, 0, ax[2] * .2]); w.fall = { id, v: 0, crown: 0, hinge: j, hits: 0 }; w.joints.push(j); this.falling.add(w); } P.wake(id);
      for (const c of cables ?? []) { try { const l = Math.hypot(c.b[0] - c.a[0], c.b[1] - c.a[1], c.b[2] - c.a[2]); c.remove?.(); w.ropes.push(P.rope({ a: c.a, b: c.b, bodyA: id, bodyB: 0, length: c.length ?? l * 1.012, radius: c.radius ?? .011, mass: c.mass ?? l * .35, breakForce: c.breakForce ?? 5200, collide: true, draw: c.draw ?? { material: c.material ?? 'rubber', color: c.color ?? [.03, .03, .03] }, onBreak: () => this.spark(c.a, [0, -1, 0], 1) })); } catch (e) { console.warn('[destruct] cable', e); } } }
    // concrete breaks into lengths when it comes down
    if (o.dust && top >= 0) this.debris.spawn(o.dust, { ...base, parent: () => ({ b: B, i: top }), layer: LAYER.dynamic }); this.show(k, at, [foot[0], foot[1], foot[2]], b, 1); if (k.def.light || k.def.lights?.length || k.rec.elec || /traffic|ped_signal|utility/.test(k.id)) this.spark([foot[0], foot[1] + .1, foot[2]], [0, 1, 0], 1.2); }

  /** trees shed leaves when they are hit; only something heavy brings them down */
  private tree(e: any, k: Kind, b: Blow): boolean {
    const t = e.tree, h = t?.height ?? k.rec.max[1], fx = this.ctx.fx as any, crown = [e.pos[0], e.pos[1] + h * .62, e.pos[2]], cr = (t?.crownRadius ?? 2) * .7; if (b.J < k.push) { if (b.J > k.push * .03 || b.type === 'explosion' && b.J > 300) { const n = Math.min(3, 1 + b.J / k.push * 8); fx?.burst('leaves_falling', crown, { n: Math.round(18 * n), spread: [cr, h * .16, cr], scale: 1.2 }); fx?.burst('leaves_burst', crown, { n: Math.round(12 * n), spread: [cr, h * .16, cr], dir: [0, -1, 0] }); this.ctx.events.emit('treeShaken', { pos: crown, k: b.J / k.push }); return true; } return false; }
    if (!e._dxBusy) this.whenReady(e, k, o => { if (o.parts) this.fell(e, k, b, o); });
    return true;
  }
  private fell(e: any, k: Kind, b: Blow, o: PropOut) {
    const at = this.where(e), P = this.ctx.physics as any, inst = typeof e.inst === 'number' ? e.inst : -1, tint = inst >= 0 ? this.ctx.gfx.scene.inst.u32[inst * 32 + 29] : undefined, key = String(e.key ?? k.id), h = (e.tree?.height ?? k.rec.max[1]); this.broken++; this.lost(e, key); e.remove?.(); e.state = 'gone'; let D = unit(b.type === 'explosion' ? [at.o[0] - b.p[0], 0, at.o[2] - b.p[2]] : [b.dir[0], 0, b.dir[2]]); if (!D[0] && !D[2]) D = [1, 0, 0];
    const ground = new Set(o.ground), B = this.debris.spawn(o.parts!, { origin: at.o, quat: at.q, scale: at.s, light: [0, 0, 1], tint, tag: { prop: key, model: k.id, tree: true }, stand: i => ground.has(i), layer: LAYER.dynamic, keep: true, friction: .8, owner: b.by }); if (!B) return; const w = new Wreck(k, B, at, null, key); w.variant = e.variant ?? 0; this.wrecks.add(w); const foot = [at.o[0], at.o[1] + k.rec.cut * at.s, at.o[2]], trunk = B.body[0], ax = [D[2], 0, -D[0]]; if (!trunk || !P?.n) return;
    for (let i = 1; i < B.n; i++) { const id = B.body[i]; if (!id || ground.has(i)) continue; const c = B.at(i), t = Math.min(1, Math.max(.25, (c[1] - foot[1]) / Math.max(1, h * .7))) * .7, p = [foot[0] + (c[0] - foot[0]) * .3, foot[1] + (c[1] - foot[1]) * t, foot[2] + (c[2] - foot[2]) * .3], m = B.mass[i]; const j = P.joint({ type: 'fixed', a: trunk, b: id, pos: p, breakImpulse: m * 2.2, breakTorque: m * 2.4 }); if (!j) continue; w.joints.push(j); P.onJointBreak(j, (J: number) => { if (J < 0) return; const f = this.ctx.fx as any, q = B.at(i); f?.burst('leaves_burst', q, { n: 22, spread: [1.2, .5, 1.2], scale: 1.1 }); f?.burst('wood_splinters', p, { n: 10 }); if (w.fall && w.fall.hits++ < 3) this.ctx.events.emit('propBroken', { model: 'tree_branch', pos: q, type: 'wood', energy: 400, own: true }); }); }
    const hinge = P.joint({ type: 'hinge', a: 0, b: trunk, pos: foot, axis: ax, min: -.2, max: 1.7, friction: k.rec.mass * 1.5, breakImpulse: k.rec.mass * 4 }), v = Math.min(1.1, .16 + b.J / k.rec.mass / h * .25); for (let i = 0; i < B.n; i++) { const id = B.body[i]; if (!id || ground.has(i)) continue; const c = B.at(i), y = c[1] - foot[1]; P.setVel(id, [D[0] * v * y, 0, D[2] * v * y], [ax[0] * v, 0, ax[2] * v]); P.wake(id); } w.fall = { id: trunk, v: 0, crown: h * .6, hinge, hits: 0 }; this.falling.add(w);
    const fx = this.ctx.fx as any; fx?.burst('wood_splinters', foot, { dir: [D[0], .6, D[2]], n: 60, scale: 1.4 }); fx?.burst('dust_impact', foot, { scale: 1.2, color: [.42, .34, .25] }); fx?.burst('leaves_burst', [foot[0], foot[1] + h * .6, foot[2]], { n: 40, spread: [2, 1, 2] }); this.ctx.events.emit('propBroken', { prop: e, model: 'tree_' + k.id, pos: foot, type: 'wood', energy: b.E, by: b.by, own: true }); }

  // ---------------------------------------------------------------- memory
  private lost(e: any, key: string) { if (e.key === undefined) return; this.places.set(key, [e.pos[0], e.pos[1], e.pos[2]]); this.onGone?.(key); }
  /** pieces from the savegame: they lie where they lay; what stood still stands */
  async revive(model: string, variant: number, key: string, at: { o: number[]; q: number[]; s: number }, poses: Float32Array, st: string, tint: number | undefined, t: number): Promise<boolean> {
    const waiting = this.waiting;
    const k = this.kindOf({ kind: 'prop', model, variant, tree: this.man?.get(model)?.variants ? {} : undefined });
    if (!k) return true;
    const o = await this.need(k, 2);
    if (waiting !== this.waiting) return true;
    if (!o?.parts) return false; if (o.parts.frags.length * 7 !== poses.length) return true; const w0: { w: Wreck | null } = { w: null }, ent: any = this.stands(k) ? { id: 0, kind: 'prop', model: k.id + '#wreck', pos: at.o.slice(), radius: .5, height: 1, alive: true, damage: (d: Damage) => { if (w0.w) this.strike(w0.w, { p: [d.point[0], d.point[1], d.point[2]], dir: unit(d.dir), E: this.work(d, k, ent), J: d.impulse, v: 4, type: d.type, by: d.source ?? null }); } } : null; const tree = k.rec.mode === 'tree', pole = k.rec.mode === 'pole';
    const B = this.debris.spawn(o.parts, { origin: at.o, quat: at.q, scale: at.s, light: tree ? [0, 0, 1] : this.lightAt(null, at.o), tint, tag: { prop: key, model: k.id, tree, t }, poses, stand: i => st[i] === '1', entity: ent, keep: tree || pole, layer: tree || pole ? LAYER.dynamic : undefined }); if (B) { const w = new Wreck(k, B, { ...at, v: [0, 0, 0], w: [0, 0, 0] }, ent, key); w.variant = variant; w0.w = w; this.wrecks.add(w); } return true;
  }
  clear() {
    for (const e of this.waiting) e._dxBusy = false;
    this.waiting = new Set();
    this.blastFrame = -1;
    for (const w of this.wrecks) { for (const r of w.ropes) r.remove?.(); for (const j of w.joints) (this.ctx.physics as any)?.removeJoint?.(j); } this.wrecks.clear(); this.falling.clear(); for (const j of this.jets) { j.em.stop(); j.f?.remove(); } this.jets = []; this.due = []; this.later = []; this.rockChips = []; this.hurt = new WeakMap(); this.places.clear(); this.asked.clear(); }

  // ---------------------------------------------------------------- what one sees and hears
  spark(p: V3Like, dir: V3Like, k = 1) { const fx = this.ctx.fx as any; fx?.burst('sparks_electric', p, { dir, scale: k, n: Math.round(26 * k) }); this.ctx.audio?.play('spark', { pos: p, gain: Math.min(1, .5 * k) }); }
  private show(k: Kind, at: P7, c: number[], b: Blow, s: number) {
    const fx = this.ctx.fx as any, r = k.rec, f = r.fam, size = Math.cbrt(r.max.reduce((a, v, i) => a * Math.max(.03, v - r.min[i]), 1)) * at.s, d = b.dir, sp = [size * .4, size * .4, size * .4], n = Math.max(6, Math.min(70, 40 * size)) * s; const at0 = b.type === 'explosion' || b.type === 'fall' ? c : b.p.map((v, i) => v * .6 + c[i] * .4);
    if (fx) { if (f === 'wood') { fx.burst('wood_splinters', at0, { dir: d, n: Math.round(n * 1.2), scale: Math.min(1.3, .6 + size * .5), spread: sp }); fx.burst('dust_impact', at0, { dir: d, scale: Math.min(1.1, .35 + size * .5), color: [.44, .36, .26] }); } else if (f === 'ceramic') { fx.burst('plaster_chips', at0, { dir: d, n: Math.round(n), color: [.78, .76, .72], spread: sp }); fx.burst('dust_impact', at0, { dir: d, scale: .3 + size * .4, color: [.72, .69, .64] }); } else if (f === 'stone') { fx.burst('concrete_chips', at0, { dir: d, n: Math.round(n * (r.mode === 'rock' ? 1.8 : 1.4)), spread: sp, color: [.52, .50, .47] }); fx.burst('dust_wall', at0, { dir: d, normal: d, scale: Math.min(1.8, .55 + size * .65), color: [.54, .52, .48], floor: at.o[1] }); if (r.mode === 'rock' && size > .5) fx.decal?.('crack', [at.o[0], at.o[1] + .02, at.o[2]], [0, 1, 0], Math.min(2.6, size * 1.15), { life: 600, depth: .2 }); } else if (f === 'glass' || f === 'mirror') { fx.burst('glass_shards', at0, { dir: d, n: Math.round(n), spread: sp }); fx.burst('glass_dust', at0, { dir: d, scale: .4 + size * .4 }); } else if (f === 'metal') { if (b.v > 5 || b.type === 'explosion') fx.burst('sparks_metal', at0, { dir: d, n: Math.round(n * .7), spread: sp.map(v => v * .5) }); fx.burst('dust_impact', c, { scale: .4 + size * .3, color: [.40, .38, .35] }); } else if (f === 'fabric') fx.burst(/pillow|sofa|ottoman|bed/.test(k.id) ? 'feathers' : 'dust_impact', c, { n: 14, scale: .5, spread: sp, color: [.6, .57, .52] }); else fx.burst('dust_impact', at0, { dir: d, scale: .25 + size * .35, color: [.5, .48, .45] });
      if (/book|news|paper|magazine|kiosk|desk_office|reception|printer|school_desk/.test(k.id) || k.out?.fam.includes('paper')) fx.burst('paper', c, { dir: [d[0] * .6, 1, d[2] * .6], n: Math.round(10 + 26 * Math.min(1.4, size) * s), spread: sp }); if (/pot|planter|plant/.test(k.id)) { fx.burst('soil', c, { dir: [0, 1, 0], n: 26, spread: sp }); fx.burst('leaves_burst', [c[0], c[1] + size * .4, c[2]], { n: 10, spread: sp }); } }
    if (r.mode === 'rock') { this.ctx.audio?.play?.('stone_hit', { pos: at0, gain: Math.min(1.4, .7 + size * .35), pitch: Math.max(.55, 1.05 - size * .18) }); if (size > .6) this.ctx.audio?.play?.('concrete_crumble', { pos: c, gain: Math.min(1.2, .5 + size * .3), pitch: .75 }); }
    if (r.elec) { this.spark(c, [0, 1, 0], .5 + size * .6); if (size > .3) fx?.burst('smoke_engine_black', c, { scale: .35, n: 5 }); if (b.type === 'explosion' || Math.random() < .12) this.onHeat?.(c, .35, .5); } if (s >= .5) this.water(k, at, s); this.ctx.events.emit('propBroken', { model: k.id, pos: c, type: f, energy: b.E, by: b.by, mass: r.mass, own: true }); }
  /** burst hydrants and torn-off taps: full pressure first, a trickle after some minutes */
  private water(k: Kind, at: P7, s: number) { if (s < .5) return; const hyd = /hydrant/.test(k.id), w = k.def.water as number[] | undefined; if (!hyd && !w) return; if (this.jets.some(j => Math.hypot(j.em.pos[0] - at.o[0], j.em.pos[2] - at.o[2]) < .4)) return; const p = hyd ? [at.o[0], at.o[1] + .12, at.o[2]] : turn(at.q, [w![0], Math.min(.6, w![1]), w![2]]).map((v, a) => v + at.o[a]), fx = this.ctx.fx as any; const scale = hyd ? 1 : .13; const em = fx?.emitter('hydrant_jet', { pos: p, dir: hyd ? [R(.07), 1, R(.07)] : [R(.6), 1, R(.6)], scale, rate: hyd ? 1 : .5 }); if (!em) return; const f = hyd ? (this.ctx.physics as any)?.field?.({ kind: 'stream', pos: [p[0], p[1] + .8, p[2]], dir: [0, 1, 0], radius: .75, speed: 15 }) : null; this.jets.push({ em, t: 0, life: hyd ? 260 : 75, f, s: scale }); }

  // ---------------------------------------------------------------- upkeep
  /** after the physics step */
  flush(dt: number) { this.now += dt; for (const d of this.due.splice(0)) { if (d.k.rec.mode === 'tree') this.tree(d.e, d.k, d.b); else if ((d.e as any).state !== 'gone') this.go(d.e, d.k, d.b); } for (const l of this.later.splice(0)) this.strike(l.w, l.b); for (const c of this.rockChips.splice(0)) this.chipRock({ p: c.p, dir: c.dir, E: c.E, J: 0, v: 0, type: 'impact', by: null }, c.pct); if (this.asked.size > 100) this.asked.clear(); }
  update(dt: number) {
    if ((this.t -= dt) < 0) { this.t = .45; this.prepare(); for (const w of this.wrecks) if (w.b.dead) { for (const r of w.ropes) r.remove?.(); this.wrecks.delete(w); } }
    for (let i = this.jets.length - 1; i >= 0; i--) { const j = this.jets[i]; j.t += dt; const k = Math.max(0, 1 - j.t / j.life), q = Math.pow(k, .7) * .8 + .2 * k; j.em.scale = j.s * Math.max(.12, q); j.em.rate = Math.max(.25, q); j.f?.move([j.em.pos[0], j.em.pos[1] + .8 * q, j.em.pos[2]], [0, 1, 0], 15 * q, .75); if (j.t > j.life) { j.em.stop(); j.f?.remove(); this.jets.splice(i, 1); } }
    if (this.falling.size && dt > 0) { const P = this.ctx.physics as any, fx = this.ctx.fx as any; for (const w of this.falling) { const f = w.fall!; w.t += dt; if (!P?.has(f.id) || w.b.dead || w.t > 14) { this.falling.delete(w); continue; } P.vel(f.id, V); const s = Math.hypot(V[0], V[1], V[2]); if (f.hinge && Math.abs(P.jointValue(f.hinge)) > 1.12) { P.removeJoint(f.hinge); f.hinge = 0; } if (f.v > 2.2 && s < f.v * .6) { const p = w.b.at(w.b.n > 2 || w.k.rec.mode === 'tree' ? 0 : w.b.body.indexOf(f.id)), r = f.crown ? 2.4 : 1; fx?.burst('dust_wall', [p[0], w.at.o[1] + .1, p[2]], { dir: [0, 1, 0], normal: [0, 1, 0], scale: 1 + r * .6, spread: [r, .1, r], floor: w.at.o[1], color: [.46, .42, .36] }); if (f.crown) { fx?.burst('leaves_burst', p, { n: 90, spread: [r, .6, r], scale: 1.3 }); fx?.burst('leaves_falling', [p[0], p[1] + 1.5, p[2]], { n: 50, spread: [r, .8, r] }); } else if (w.k.def.lights?.length) { this.spark(p, [0, 1, 0], .8); fx?.burst('glass_shards', p, { n: 24, spread: [1, .1, 1] }); } f.v = 0; w.t = Math.max(w.t, 11); } else f.v = Math.max(f.v * .98, s); } } }
}
export { PS };
