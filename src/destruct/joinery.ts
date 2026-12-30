// Everything that closes an opening: doors, garage doors, shutters, garden gates and the frames of windows and shopfronts.
// While they stand they belong to the builders. A blow is weighed against lock, hinges and fixings; what gives way is left out by the builders
// and comes down as bent, torn or splintered pieces cut from the same mesh. A shopfront loses only the bays that were hit.
import type { Ctx, Entity, Hit, V3Like } from '../core/types';
import { LAYER, PS } from '../core/types';
import type { PackedMesh } from '../gfx/pack';
import type { Chunk } from '../gfx/scene';
import { frameDepth } from '../world/buildings/plan';
import type { Debris } from './debris';
import type { FragOut, LeafOut } from './destruct.jobs';
import { blastA } from './explode';
import { glazed, type Glass } from './glass';
import { grab, K_FRAME, K_LEAF, TAG_CORE, TAG_HINGE, TAG_METAL, TAG_SPLINT, type Grab, type LeafBlow, type LeafFam, type LeafJob, type View } from './leafgeo';
import { r3 } from './geom';
import type { BlowX, Bld, Due, Fore, HitOpt, HitOut, Panel, Panels } from './panels';
import type { Barrier, Flat, Foot } from './rams';
import { S } from './soup';
import { seedOf } from './wall';

/** plane of an opening: x along the wall from its left edge (seen from outside), y up from the floor, z outwards from the face of the wall */
export class Face implements Flat {
  q: number[]; constructor(public o: number[], public u: number[], public n: number[]) { const a = Math.atan2(n[0], n[1]) / 2; this.q = [0, Math.sin(a), 0, Math.cos(a)]; }
  local(p: V3Like, o: number[] = [0, 0, 0]) { const x = p[0] - this.o[0], y = p[1] - this.o[1], z = p[2] - this.o[2]; o[0] = x * this.u[0] + z * this.u[1]; o[1] = y; o[2] = x * this.n[0] + z * this.n[1]; return o; }
  dirIn(d: V3Like, o: number[] = [0, 0, 0]) { const x = d[0], z = d[2]; o[1] = d[1]; o[0] = x * this.u[0] + z * this.u[1]; o[2] = x * this.n[0] + z * this.n[1]; return o; }
  world(x: number, y: number, z: number, o: number[] = [0, 0, 0]) { o[0] = this.o[0] + this.u[0] * x + this.n[0] * z; o[1] = this.o[1] + y; o[2] = this.o[2] + this.u[1] * x + this.n[1] * z; return o; }
  dirOut(x: number, y: number, z: number, o: number[] = [0, 0, 0]) { o[0] = this.u[0] * x + this.n[0] * z; o[1] = y; o[2] = this.u[1] * x + this.n[1] * z; return o; }
}
type What = 'door' | 'garage' | 'shutter' | 'gate';
/** one closed thing */
interface Shut { key: string; bldg: string; id: number; level: number; what: What; f: Face; W: number; H: number; y0: number; a: number; b: number; fam: LeafFam; /** kJ that open it, kg per m² */ need: number; areal: number; leafs: number; rt: any; group: string; part: any; o: any; p: Panel | null; gate: any; sill: number }
/** a front that lost only some of its bays: the rest is ours */
interface Front { key: string; p: Panel; o: any; f: Face; torn: number[]; job: LeafJob; mesh: PackedMesh | null; col: LeafOut['col']; chunk: Chunk | null; body: number; dead: boolean }
interface Go { speed?: number; A?: number; d?: number; areal: number; tip?: boolean; fam?: LeafFam; W?: number; seed?: number }
export interface TearOpt { due?: Due; owner?: Entity | null; speed?: number; A?: number; d?: number; quiet?: boolean }
const sleep = (ms: number) => new Promise<void>(r => setTimeout(r, ms)), cl = (v: number, a: number, b: number) => v < a ? a : v > b ? b : v;
const GLASSY = /glass|french|slide|oriel|patio/;

/** Mechanical leverage of a strike at (x, y) on a door/gate: lock/latch edge yields fastest, center panel yields on timber, hinge edge resists shear. */
export function doorLeverage(W: number, H: number, y0: number, leafs: number, fam: LeafFam, key: string, x: number, y: number, kind: LeafBlow['kind']): number {
  if (kind === 'explosion' || kind === 'collapse') return 1;
  const u = cl(x / Math.max(.2, W), 0, 1), v = cl((y - y0) / Math.max(.4, H), 0, 1), latchBand = v >= .28 && v <= .66;
  if (leafs >= 2) {
    const mid = Math.abs(u - .5);
    if (mid < .16 && latchBand) return 1.36;
    if (u < .14 || u > .86) return .86;
    return fam === 'wood' && v > .18 && v < .82 ? 1.14 : 1.02;
  }
  const hingeLeft = r3(seedOf(key), 19, 3) < .5;
  const distHinge = hingeLeft ? u : 1 - u;
  if (distHinge > .74 && latchBand) return 1.34;
  if (distHinge < .2) return .86;
  return fam === 'wood' && distHinge > .28 && distHinge < .78 && v > .18 && v < .82 ? 1.16 : 1;
}

/** Deterministic rigid-body launch impulse and lever-arm angular velocity for a fractured door/joinery fragment in the opening frame. */
export function launchLeafFrag(q: Pick<FragOut, 'com' | 'mass' | 'r' | 'tag'>, i: number, b: LeafBlow, o: Go, L: number[], O: number[]) {
  const l = Math.hypot(b.dir[0], b.dir[1], b.dir[2]) || 1, D = [b.dir[0] / l, b.dir[1] / l, b.dir[2] / l], sg = Math.sign(D[2]) || -1;
  const sd = (o.seed ?? 17) ^ (Math.round(b.x * 50) * 73856093) ^ (Math.round(b.y * 50) * 19349663);
  const R = (k: number) => r3(i + 1, k, sd) - .5, U = (k: number) => r3(i + 1, k, sd);
  const dx = q.com[0] - b.x, dy = q.com[1] - b.y, dist = Math.hypot(dx, dy), r = Math.max(.08, q.r), tag = q.tag ?? 0;
  const isSplint = (tag & TAG_SPLINT) !== 0, isHinge = (tag & TAG_HINGE) !== 0, isMetal = (tag & TAG_METAL) !== 0;
  const massK = cl(Math.pow(10 / Math.max(.06, q.mass), .22), .58, 1.55);
  O[0] = O[1] = O[2] = 0;
  if (b.kind === 'explosion') {
    const d = Math.max(.35, o.d ?? 1), h = Math.hypot(dx, dy, d);
    const s = Math.min(26, Math.sqrt(2 * .16 * ((o.A ?? 72) / Math.pow(h + .15, 2.5)) * 1000 / Math.max(4, o.areal)) * (.68 + .52 * U(1)) * (isSplint ? 1.28 : 1));
    L[0] = dx / h * s * .82 + R(2) * s * .2;
    L[1] = dy / h * s * .52 + R(3) * s * .16 + s * .08;
    L[2] = sg * d / h * s + R(4) * s * .14;
    const sp = Math.min(11, s * .42 / r);
    O[0] = cl(dy * D[2] * sp + R(5) * sp * .45, -12, 12);
    O[1] = cl(-dx * D[2] * sp + R(6) * sp * .45, -12, 12);
    O[2] = cl((dx * D[1] - dy * D[0]) * sp * .5 + R(7) * sp * .35, -10, 10);
    return;
  }
  if (b.kind === 'collapse') {
    L[0] = R(1) * .6; L[1] = -.3 * U(2); L[2] = R(3) * .8;
    O[0] = R(4); O[2] = R(5);
    return;
  }
  const foot = Math.max(.18, Math.hypot(b.rx, b.ry));
  const prox = Math.exp(-Math.max(0, dist - foot * .55) / Math.max(.32, foot * 1.35 + .28));
  const V = o.speed ?? Math.min(9.5, 1.45 + Math.sqrt(Math.max(.05, b.E)) * 1.25);
  if (o.tip && !isSplint && (isHinge || prox < .42)) {
    // Moderate breach: hinge-side planks peel and swing violently inward around the jamb edge instead of flying flat
    const swing = sg * (.95 + .55 * U(1)) * (1 + Math.min(.7, b.E * .15));
    const armX = Math.max(.22, Math.abs(dx));
    const hingeSign = dx < 0 ? 1 : -1;
    L[0] = dx * .28 + R(2) * .18;
    L[1] = Math.max(-.08, dy * .12);
    L[2] = sg * (.45 + .55 * prox) * Math.min(3.4, V * .42 + armX * Math.abs(swing));
    O[0] = cl(dy * D[2] * 1.15 + R(3) * .35, -5, 5);
    O[1] = cl(hingeSign * swing * (1.2 + .5 * U(4)), -7, 7);
    O[2] = R(5) * .4;
    return;
  }
  const burst = isSplint ? 1.35 + .35 * U(1) : isMetal ? .82 + .22 * U(1) : .92 + .22 * U(1);
  const s = Math.min(18, V * (.22 + .78 * prox) * burst * (isSplint ? 1.1 : massK));
  const spread = Math.min(3.2, (.28 + V * .14) * (isSplint ? 1.45 : .75)) / Math.max(.25, dist + .25);
  L[0] = D[0] * s + dx * spread + R(2) * s * (isSplint ? .24 : .08);
  L[1] = D[1] * s + dy * spread * .72 + Math.abs(s) * (isSplint ? .14 : .06) * U(3);
  L[2] = D[2] * s + sg * (isSplint ? .35 * U(4) : 0);
  // Physical lever-arm torque: r × D scales inversely with fragment inertia radius
  const spinGain = Math.min(9.5, (Math.hypot(L[0], L[1], L[2]) * .42 + V * .18) / r) * (isSplint ? 1.35 : 1);
  O[0] = cl((dy / Math.max(.2, dist + .18)) * D[2] * spinGain + R(5) * spinGain * .28, -14, 14);
  O[1] = cl((-dx / Math.max(.2, dist + .18)) * D[2] * spinGain + R(6) * spinGain * .28, -14, 14);
  O[2] = cl(((dx * D[1] - dy * D[0]) / Math.max(.25, dist + .2)) * spinGain * .55 + R(7) * spinGain * .25, -12, 12);
}

export class Joinery {
  private generation = 0;
  jobs = 0; ms = 40; broken = 0; private hurt = new Map<string, number>(); private fronts = new Map<string, Front>(); private hung = new Map<string, Chunk>(); private queue: { d: number; run: () => void }[] = []; private t = 0;
  constructor(private ctx: Ctx, private h: { panels: Panels; debris: Debris; glass: Glass }) { }
  private get B(): any { return this.ctx.buildings; }
  private near(id: string): any { return this.B?.b?.(id)?.near ?? null; }
  private dist(p: ArrayLike<number>) { const v = this.ctx.view.pos; return Math.hypot(p[0] - v[0], p[1] - v[1], p[2] - v[2]); }

  // ---------------------------------------------------------------- what is it
  /** what a body of the builders stands for (leaves of doors, garages, shutters, gates) */
  of(u: any): Shut | null {
    const rt = u?.near, l = u?.leaf; if (!rt?.m || !l || typeof l.id !== 'number') return null; if (l.level < 0) { const g = rt.m.gates.find((q: any) => q.id === l.id); return g ? this.gate(rt, g, l.sf ?? rt.m.leaves.find((q: any) => q.id === l.id)?.sf) : null; }
    if (l.id < 0) return null; const bid = rt.m.parts[l.part ?? 0]?.id ?? u.bldg, p = this.panelOf(bid, l.level, l.id), o = p?.ops.get(l.id); return p && o ? this.leaf(rt, rt.m.parts[l.part ?? 0], p, o, !!l.shut) : null;
  }
  private panelOf(bldg: string, level: number, id: number): Panel | null { const L = this.B?.planNow?.(bldg)?.levels.find((q: any) => q.index === level); if (!L) return null; const wall = L.walls.findIndex((w: any) => w.openings.some((q: any) => q.id === id)); return wall < 0 ? null : this.h.panels.get({ bldg, level, kind: 'ext', wall, s: 0, y: 0 }); }
  private face(p: Panel, o: any): Face { return new Face(p.world(o.s0, 0, 0), p.info.dir, p.info.n); }
  private depth(p: Panel, o: any): [number, number] { const w = this.B?.planNow?.(p.ref.bldg)?.levels.find((q: any) => q.index === p.ref.level)?.walls[p.ref.wall]; try { if (w) return frameDepth(w, o); } catch { /* plan without depths */ } return [.1, .16]; }
  private leaf(rt: any, part: any, p: Panel, o: any, shut: boolean): Shut {
    const s = String(o.style ?? ''), W = o.s1 - o.s0, [a, b] = this.depth(p, o); let fam: LeafFam = 'wood', need = 1.4, areal = 24, what: What = 'door';
    if (shut) { what = 'shutter'; fam = 'roll'; need = 2 + .9 * W; areal = 12; } else if (o.type === 'garage') { what = 'garage'; areal = 18; if (s === 'wood') { need = 3.5; areal = 26; } else { fam = /panel|slat|swing/.test(s) ? 'steel' : 'roll'; need = s === 'panel' ? 5 : fam === 'steel' ? 7 : 4.5; if (fam === 'roll') areal = 12; } }
    else if (s === 'iron_glass') { fam = 'steel'; need = 3; areal = 26; } else if (/steel|iron/.test(s)) { fam = 'steel'; need = 4.5; areal = 30; } else if (GLASSY.test(s)) { fam = /french|oriel/.test(s) ? 'wood' : 'alu'; need = fam === 'wood' ? .5 : .35 * Math.max(1, o.door?.leafs ?? 1); areal = 24; } else if (s === 'back') { need = .6; areal = 16; } else if (s === 'wood_arch') { need = 2.6; areal = 38; } else if (s === 'wood_double') { need = 1.8; areal = 30; }
    return { key: `${p.ref.bldg}|${o.id}|${what}`, bldg: p.ref.bldg, id: o.id, level: p.ref.level, what, f: this.face(p, o), W, H: what === 'door' && s !== 'patio_slide' && o.type !== 'balcony_door' ? Math.min(o.y1, 2.35) : o.y1, y0: o.y0, a, b, fam, need, areal, leafs: what === 'door' ? Math.max(1, o.door?.leafs ?? 1) : /wood|swing/.test(s) ? 2 : 1, rt, group: shut ? 'sc' + (o.shop ?? 0) : 'f' + p.ref.level, part, o, p, gate: null, sill: o.y0 };
  }
  private gate(rt: any, g: any, sf: number = PS.metal): Shut {
    const u = [Math.cos(g.yaw), -Math.sin(g.yaw)], n = [Math.sin(g.yaw), Math.cos(g.yaw)], f = new Face([g.p[0] - u[0] * g.w / 2, g.p[1], g.p[2] - u[1] * g.w / 2], u, n), wood = sf === PS.wood, big = g.kind === 'garage', lift = g.move === 'lift';
    return { key: `${rt.m.id}|${g.id}|gate`, bldg: rt.m.id, id: g.id, level: -1, what: 'gate', f, W: g.w, H: g.h, y0: 0, a: 0, b: .04, fam: wood ? 'wood' : 'steel', need: wood ? big ? 5 : 1.6 : lift ? 5.5 : big ? 9 : 4, areal: wood ? 26 : lift ? 18 : 27, leafs: g.leafs, rt, group: g.key, part: rt.m.parts[0], o: null, p: null, gate: g, sill: 0 };
  }
  private bld(s: Shut): Bld { return this.h.panels.bld(s.bldg); }
  private gone(s: Shut) { const b = this.h.panels.b.get(s.bldg); return !!b && (!!b.doors[s.id] || s.what === 'shutter' && b.glass[s.id] === -1 || s.level >= b.top); }
  /** gate under a point of a garden wall */
  gateAt(bldg: string, wall: number, at: number, y: number): Shut | null { const rt = this.near(bldg), p = this.h.panels.get({ bldg, level: -1, kind: 'ext', wall, s: 0, y: 0 }); if (!rt?.m || !p) return null; const o = (p.info.openings ?? []).find((q: any) => q.type === 'gate' && at > q.s0 - .06 && at < q.s1 + .06 && y < q.y1 + .25), g = o && rt.m.gates.find((q: any) => q.id === o.id); return g ? this.gate(rt, g, rt.m.leaves.find((q: any) => q.id === g.id)?.sf) : null; }
  /** closed door, garage door or shutter of an opening */
  leafOf(bldg: string, level: number, id: number): Shut | null { const rt = this.near(bldg), l = rt?.m?.leaves.find((q: any) => q.id === id && q.level === level && (rt.m.parts[q.part]?.id ?? rt.m.id) === bldg); return l ? this.of({ bldg, near: rt, leaf: l }) : null; }

  // ---------------------------------------------------------------- in the way of something heavy
  /** what a heavy striker would have to break here; null = nothing of ours */
  barrier(h: Hit, m: number): Barrier | null {
    const u = h.user as any; if (u?.front) return (u.front as Front).dead ? null : this.asFront(u.front.p, u.front.o, u.front); if (u?.leaf && u.near) { const s = this.of(u); return s && !this.gone(s) ? this.asBarrier(s) : null; }
    if (u?.door?.exterior && !u.door.broken && typeof u.door.d?.oid === 'number') { const s = this.leafOf(u.door.bldg, u.door.level, u.door.d.oid); return s && !this.gone(s) ? this.asBarrier(s) : null; }
    if (h.surface === PS.glass && u?.near && u.glass && m > 250) { const ref: any = this.h.panels.refOf(h); if (ref?.opening === undefined) return null; const p = this.h.panels.get(ref), o = p?.ops.get(ref.opening); return p && o && glazed(o) && this.h.panels.b.get(ref.bldg)?.glass[o.id] !== -1 ? this.asFront(p, o, null) : null; }
    if (u?.pane?.at && m > 250) { const a = u.pane.at, F = this.fronts.get(`${a.bldg}|${a.opening}`); return F ? this.asFront(F.p, F.o, F) : null; } return null;
  }
  private cost(need: number, areal: number, area: number, m: number, v: number) { const left = Math.sqrt(Math.max(0, v * v - 2 * need * 1000 / (.6 * m))); return m * (v - left * m / (m + .55 * areal * area)); }
  private asBarrier(s: Shut): Barrier {
    const blow = (q: Foot, dir: number[], E: number): LeafBlow => ({ x: q.s, y: q.y, rx: q.rx, ry: q.ry, dir: s.f.dirIn(dir), E, kind: 'impact' });
    const needAt = (q: Foot) => s.need / doorLeverage(s.W, s.H, s.y0, s.leafs, s.fam, s.key, q.s, q.y, 'impact');
    return { key: s.key, f: s.f, off: s.what === 'gate' ? 0 : s.a, thick: .05, gone: () => this.gone(s), toll: (q, m, v) => { const n = needAt(q); return { need: n, dp: this.cost(n, s.areal, Math.min(s.W, q.rx * 2) * Math.min(s.H, q.ry * 2), m, v) }; },
      strike: (q, dir, E, v, by, due) => this.strike(s, blow(q, dir, E), E, { owner: by, speed: v, due }), foretell: (q, dir, E, v, by) => { const b = blow(q, dir, E), over = this.overOf(s, E, b); if (over < 1) return null; const pre = this.send(this.jobOf(s, b, over)); return { deal: due => this.strike(s, b, E, { owner: by, speed: v, due, pre }) }; } };
  }

  // ---------------------------------------------------------------- blows on leaves
  private overOf(s: Shut, E: number, b?: LeafBlow) {
    const lev = b ? doorLeverage(s.W, s.H, s.y0, s.leafs, s.fam, s.key, b.x, b.y, b.kind) : 1;
    return (E * lev + (this.hurt.get(s.key) ?? 0)) / s.need;
  }
  /** kJ on a closed thing; adds up until it gives way */
  strike(s: Shut, b: LeafBlow, E: number, o: TearOpt & { pre?: Promise<LeafOut | null> } = {}): HitOut {
    if (this.gone(s)) return { used: 0, area: 0, through: true, broke: false };
    const lev = doorLeverage(s.W, s.H, s.y0, s.leafs, s.fam, s.key, b.x, b.y, b.kind), eff = E * lev, over = (eff + (this.hurt.get(s.key) ?? 0)) / s.need;
    if (over < 1) {
      const now = (this.hurt.get(s.key) ?? 0) + eff;
      this.hurt.set(s.key, now);
      if (this.hurt.size > 300) this.hurt.clear();
      if (eff > .04 * s.need && !o.quiet) this.dent(s, b, eff, now / s.need);
      return { used: E, area: 0, through: false, broke: false };
    }
    const show = this.fail(s, b, over, o);
    return { used: s.need / lev, area: s.W * s.H, through: true, broke: true, ...(o.due ? { show } : {}) };
  }
  /** a blow by hand, a bullet or a car on something closed. null = there is nothing closed */
  hit(ref: any, point: V3Like, dir: V3Like, kJ: number, o: HitOpt = {}): HitOut | null {
    const s = ref.leaf ? this.leafOf(ref.bldg, ref.level, ref.opening) : ref.level === -1 && ref.kind === 'ext' ? this.gateAt(ref.bldg, ref.wall, ref.s, ref.y) : null;
    if (!s || this.gone(s)) return null;
    const l = s.f.local(point), bullet = o.type === 'bullet', r = o.r ?? (bullet ? .012 : .08);
    const k = bullet ? (s.fam === 'wood' ? .14 : s.fam === 'steel' ? .04 : .08) : o.type === 'melee' ? (s.fam === 'wood' ? 1.5 : .55) : (o.r ?? 0) > .3 ? .6 : .8;
    const d = s.f.dirIn(dir); if (Math.abs(d[2]) < .1) d[2] = l[2] > -s.a ? -.1 : .1;
    const kind: LeafBlow['kind'] = bullet ? 'bullet' : o.type === 'melee' ? 'melee' : 'impact';
    return this.strike(s, { x: cl(l[0], 0, s.W), y: cl(l[1], 0, s.H + s.y0), rx: r, ry: o.ry ?? r, dir: d, E: kJ * k, kind }, kJ * k, { owner: o.source, speed: o.speed, due: o.due, quiet: o.quiet });
  }
  private dent(s: Shut, b: LeafBlow, E: number, pct = 0) {
    const at = s.f.world(b.x, b.y, -s.a), d = s.f.dirOut(-b.dir[0], 0, -b.dir[2]), fx = this.ctx.fx as any;
    const wood = s.fam === 'wood', n = Math.min(24, Math.round((wood ? 7 : 6) + pct * 12 + E * 4));
    fx?.burst(wood ? 'wood_splinters' : 'sparks_metal', at, { dir: d, scale: Math.min(1.15, .32 + E * .2 + pct * .35), n } as any);
    if (pct > .35) fx?.burst('dust_impact', at, { dir: d, scale: .35 + pct * .35, color: wood ? [.46, .37, .26] : [.42, .41, .39] });
    if (wood && pct > .42) fx?.decal?.('crack', at, s.f.n, .22 + pct * .26, { life: 240, depth: .08 });
    this.ctx.audio?.play?.(wood ? (pct > .62 ? 'wood_crack' : 'hit_wood') : 'hit_metal_heavy', { pos: at, gain: Math.min(1.4, .45 + E * .28 + pct * .35), pitch: wood ? 1.05 - pct * .18 : .95 + pct * .12 });
  }
  private view(s: Shut): View { const g = s.what === 'gate'; return { o: s.f.o, u: s.f.u, n: s.f.n, box: g ? [-.12, -.12, -.16, s.W + .12, s.H + .2, .12] : s.what === 'shutter' ? [-.03, s.y0 - .02, -.16, s.W + .03, s.o.y1 + .02, .04] : [-.02, s.y0 - .03, -s.b - .14, s.W + .02, s.o.y1 + .02, -s.a + .13] }; }
  private jobOf(s: Shut, b: LeafBlow, over: number): LeafJob { const g = grab(s.part, this.view(s), k => k === s.group, K_LEAF); return { what: 'leaf', fam: s.fam, W: s.W, H: s.H, y0: s.y0, a: s.a, b: s.b, leafs: s.leafs, g, blow: b, torn: null, over: Math.min(16, over), sky: 1, seed: seedOf(s.key), cook: !!(this.ctx.physics as any)?.n, max: Math.max(10, Math.round(this.h.debris.max * .14)) }; }
  private async send(j: LeafJob): Promise<LeafOut | null> { if (!j.g.m.length) return null; const t0 = performance.now(); this.jobs++; let r: LeafOut | null = null; try { r = await this.ctx.jobs.run<LeafOut>('destruct.leaf', j, { priority: 10 }); } catch (e) { console.error('[destruct] leaf', e); } this.jobs--; this.ms = this.ms * .8 + (performance.now() - t0) * .2; return r; }
  /** remove any loaded interior DoorRT leaf that occupies the same exterior opening so it does not ghost over the fractured doorway */
  private clearInteriorDoor(s: Shut) {
    if (s.level < 0) return;
    const lv = (this.ctx.interiors as any)?.S?.levels?.get?.(`${s.bldg}/${s.level}`);
    if (!lv?.doors) return;
    for (const d of lv.doors) {
      if (!d?.exterior || d.d?.oid !== s.id || d.broken) continue;
      for (const l of d.leaves ?? []) d.shatter?.(l);
      d.broken = true;
      d.locked = false;
    }
  }
  /** the leaf leaves the wall. Returns what is seen and heard at the contact */
  private fail(s: Shut, b: LeafBlow, over: number, o: TearOpt & { pre?: Promise<LeafOut | null> }): () => void {
    this.broken++; this.hurt.delete(s.key); if (s.what === 'shutter') return this.tear(s.p!, s.o, b, over, o, s, o.pre); const B = this.bld(s), was = s.what === 'gate' && this.swung(s), P = this.ctx.physics as any; B.v ||= 1; B.doors[s.id] = 1; if (s.what === 'gate') this.h.panels.gap(s.bldg, s.id); B.touch(); this.clearInteriorDoor(s); const wait = this.h.panels.refresh(s.bldg, s.level), far = this.dist(s.f.o) > 110, out = far ? null : o.pre ?? this.send(this.jobOf(s, b, over));
    if (s.o && GLASSY.test(s.o.style ?? '')) { const n = s.o.style === 'iron_glass' ? s.leafs : 1, d = s.f.dirOut(b.dir[0], b.dir[1], b.dir[2]); for (let i = 0; i < n; i++) { const g = this.h.glass.build(s.p!, s.o, i); if (!g || g.state === 2) continue; g.hidden = true; this.h.glass.strike(g, s.f.world(b.x, b.y, -s.b), d, { force: 'break', held: 0, energy: 200, type: b.kind === 'explosion' ? 'explosion' : 'impact', speed: Math.min(9, (o.speed ?? 3) * .7), source: o.owner ?? null, quiet: i > 0, due: o.due }); } }
    const generation = this.generation;
    void (async () => { const [r] = await Promise.all([out, o.due && !o.due.landed ? o.due.hit : Promise.race([wait, sleep(o.due ? 0 : 190)])]); if (!r || generation !== this.generation) return; P?.ghost?.(s.f.world(s.W / 2, s.y0 + s.H / 2, -s.a), [s.W / 2 - .02, s.H / 2 - .03, .12], s.f.q, .5); this.release(s.f, r, b, { ...o, areal: s.areal, fam: s.fam, W: s.W, seed: seedOf(s.key), tip: over < 1.75 && b.kind !== 'explosion' && (o.speed ?? 0) < 5 }, s.level < 0 ? null : s.p, was || null, s.W); if (r.kept) this.hang(s.key, s.f, r.kept); })();
    const show = () => this.show(s.f, s.what, s.fam, b, s.W * s.H, s.need, `${s.bldg}|${s.id}`, s.bldg, s.level, o.owner ?? null, s.W, s.H + s.y0); if (!o.due) show(); return show;
  }
  private hang(key: string, f: Face, mesh: PackedMesh) { const old = this.hung.get(key); if (old) this.ctx.gfx.scene.removeChunk(old); this.hung.set(key, this.ctx.gfx.scene.addChunk(mesh, f.o, { quat: f.q as any, maxDist: 170, tag: 'destruct', priority: 5 })); }
  /** gates that stand open: where their leaves are, seen from the closed place */
  private swung(s: Shut): ((x: number) => { origin: number[]; quat: number[] }) | null {
    const b = this.B?.b?.(s.bldg); if (!b?.gates?.has?.(s.gate.key)) return null; const { W, H, f } = s, g = f.q, put = (q: number[], x: number, y: number, z: number) => ({ origin: f.world(x, y, z), quat: [g[3] * q[0] + g[1] * q[2], g[3] * q[1] + g[1] * q[3], g[3] * q[2] - g[1] * q[0], g[3] * q[3] - g[1] * q[1]] });
    if (s.gate.move === 'lift') { const a = -1.47; return () => put([Math.sin(a / 2), 0, 0, Math.cos(a / 2)], 0, H - .06 - H / 2 * Math.cos(a), -H * .4 - H / 2 * Math.sin(a)); } // up under the lintel
    return x => { const right = s.leafs === 2 && x > W / 2, a = right ? -1.62 : 1.62, h = right ? W : 0; return put([0, Math.sin(a / 2), 0, Math.cos(a / 2)], h - h * Math.cos(a), 0, h * Math.sin(a)); };
  }

  // ---------------------------------------------------------------- pieces
  private release(f: Face, r: LeafOut, b: LeafBlow, o: Go & TearOpt, p: Panel | null, swung: ((x: number) => { origin: number[]; quat: number[] }) | null = null, W = 0) {
    const light = this.h.panels.lit(p), friction = o.fam === 'wood' ? .62 : .38;
    for (const q of r.batches) {
      if (!swung) { this.h.debris.spawn(q, { origin: f.o, quat: f.q, launch: this.launcher(f, q.frags, b, o), light, owner: o.owner ?? null, tiny: .035, friction, tag: { joinery: true } }); continue; }
      const go = this.launcher(f, q.frags, b, o);
      for (const side of [0, 1]) { const mine = (i: number) => (q.frags[i].com[0] > W / 2 ? 1 : 0) === side; if (!q.frags.some((_, i) => mine(i))) continue; const t = swung(side ? W : 0), B = this.h.debris.spawn(q, { origin: t.origin, quat: t.quat, launch: go, light, owner: o.owner ?? null, tiny: .035, friction, tag: { joinery: true } }); if (B) for (let i = 0; i < B.n; i++) if (!mine(i)) this.h.debris.drop(B, i); }
    }
  }
  private launcher(f: Face, frags: FragOut[], b: LeafBlow, o: Go) {
    const L = [0, 0, 0], O = [0, 0, 0];
    return (i: number, _p: number[], v: number[], w: number[]) => {
      launchLeafFrag(frags[i], i, b, o, L, O);
      f.dirOut(L[0], L[1], L[2], v); f.dirOut(O[0], O[1], O[2], w);
    };
  }
  private show(f: Face, what: What | 'frame', fam: LeafFam, b: LeafBlow, area: number, need: number, id: string, bldg: string, level: number, by: Entity | null, W: number, H: number) {
    const c = this.ctx, fx = c.fx as any, at = f.world(cl(b.x, .1, W - .1), cl(b.y, .3, Math.max(.4, H - .2)), -.1), out = f.dirOut(b.dir[0], b.dir[1], b.dir[2]), l = Math.hypot(out[0], out[1], out[2]) || 1, D = out.map(v => v / l), k = Math.min(1.6, .5 + area * .16), sp = f.dirOut(W * .3, H * .3, .05).map(Math.abs), wood = fam === 'wood';
    if (wood) fx?.burst('wood_splinters', at, { dir: D, scale: k, n: Math.min(70, 16 + area * 10), spread: sp }); else fx?.burst('sparks_metal', at, { dir: D, scale: k, spread: sp.map((v: number) => v * .6) }); fx?.burst('dust_impact', at, { dir: D, scale: k * .8, color: [.5, .47, .42], spread: sp, floor: f.o[1] });
    if (what !== 'frame') c.events.emit('door', { id, pos: at, open: true, kick: true, broken: true, kind: what === 'gate' ? 'gate ' + (wood ? 'wood' : 'metal') : what + ' ' + (wood ? 'wood' : 'metal'), mat: wood ? 'wood' : 'metal', who: by, bldg, level }); c.events.emit('propBroken', { pos: at, model: what, type: wood ? 'wood' : 'metal', energy: Math.min(9000, need * 900 + area * 200), by });
  }

  // ---------------------------------------------------------------- frames
  private famOf(p: Panel): LeafFam { const s = String((this.B?.planNow?.(p.ref.bldg)?.st as any)?.frame ?? ''); return /wood|white/.test(s) ? 'wood' : /steel|iron/.test(s) ? 'steel' : 'alu'; }
  /** kJ that tear a frame out along a width of it */
  private hold(o: any, fam: LeafFam, w: number) { const n = Math.max(0, Math.round((o.panes?.[0] ?? 1) * w / Math.max(.3, o.s1 - o.s0)) - 1), shop = o.type === 'shopfront' || /shop|glass_|curtain/.test(o.style ?? ''); return .5 + w * .35 + n * (fam === 'steel' ? 2.6 : fam === 'wood' ? .8 : shop ? 1.7 : .7); }
  /** the bays a striker reaches; null = nothing worth keeping would be left */
  private bays(o: any, x0: number, x1: number): { torn: number[]; keep: (i: number) => boolean } | null {
    const nc = o.panes?.[0] ?? 1, nr = o.panes?.[1] ?? 1, W = o.s1 - o.s0; if (nc < 3 || W < 2.6 || o.door || !(o.type === 'shopfront' || o.type === 'window' && /fixed|curtain|shop/.test(o.style ?? ''))) return null; const w = W / nc; let a = nc, b = -1; for (let i = 0; i < nc; i++) if (Math.min(x1, (i + 1) * w) - Math.max(x0, i * w) > .05) { a = Math.min(a, i); b = Math.max(b, i); } if (b < 0) return null; if (a * w < .7) a = 0; if (W - (b + 1) * w < .7) b = nc - 1; if (W - (b + 1 - a) * w < 1) return null; void nr; return { torn: [a * w, o.y0 - .1, (b + 1) * w, o.y1 + .1], keep: i => { const k = i % nc; return k < a || k > b; } };
  }
  private asFront(p: Panel, o: any, F: Front | null): Barrier {
    const f = F?.f ?? this.face(p, o), [a] = this.depth(p, o), fam = this.famOf(p), rt = this.near(p.ref.bldg), sh = !F && o.shop !== undefined && rt?.m?.leaves.some((l: any, i: number) => l.id === o.id && l.shut && rt.leaf[i]) ? this.leafOf(p.ref.bldg, p.ref.level, o.id) : null, blow = (q: Foot, dir: number[], E: number): LeafBlow => ({ x: q.s, y: q.y, rx: q.rx, ry: q.ry, dir: f.dirIn(dir), E, kind: 'impact' }), W = o.s1 - o.s0;
    const need = (q: Foot) => { const x0 = Math.max(0, q.s - q.rx), x1 = Math.min(W, q.s + q.rx); return this.hold(o, fam, Math.max(.3, x1 - x0)) + (sh ? sh.need : 0); };
    return { key: `${p.ref.bldg}|${o.id}|front`, f, off: a, thick: .06, glazed: true, gone: () => F ? F.dead : this.h.panels.b.get(p.ref.bldg)?.glass[o.id] === -1, toll: (q, m, v) => { const n = need(q); return { need: n, dp: this.cost(n, 30, Math.min(W, 2 * q.rx) * Math.min(o.y1, 2 * q.ry), m, v) }; },
      strike: (q, dir, E, v, by, due) => { const n = need(q), b = blow(q, dir, E); if (E < n) return { used: 0, area: 0, through: false, broke: false }; const show = F ? this.tearRest(F, b, E / n, { owner: by, speed: v, due }) : this.tear(p, o, b, E / n, { owner: by, speed: v, due }, sh); return { used: n, area: W * o.y1, through: true, broke: true, ...(due ? { show } : {}) }; },
      foretell: (q, dir, E, v, by) => { const n = need(q), b = blow(q, dir, E); if (E < n) return null; const pre = F ? null : this.send(this.frameJob(p, o, f, b, Math.min(16, E / n), this.bays(o, b.x - b.rx, b.x + b.rx)?.torn ?? null, rt)); return { deal: due => { const show = F ? this.tearRest(F, b, E / n, { owner: by, speed: v, due }) : this.tear(p, o, b, E / n, { owner: by, speed: v, due }, sh, undefined, pre!); return { used: n, area: W * o.y1, through: true, broke: true, show }; } }; } };
  }
  private frameJob(p: Panel, o: any, f: Face, b: LeafBlow, over: number, torn: number[] | null, rt: any, have?: Grab): LeafJob {
    const [a, d] = this.depth(p, o), part = rt?.m?.parts.find((q: any) => q.id === p.ref.bldg) ?? rt?.m?.parts[0], g = have ?? (part ? grab(part, { o: f.o, u: f.u, n: f.n, box: [-.02, o.y0 - .03, -Math.max(d + .04, .26), o.s1 - o.s0 + .02, o.y1 + .02, .14] }, k => k === 'b' || k[0] === 'x', K_FRAME) : { v: new Float32Array(0), m: new Uint16Array(0), k: new Uint8Array(0), q: new Uint8Array(0) });
    return { what: 'frame', fam: this.famOf(p), W: o.s1 - o.s0, H: o.y1 - o.y0, y0: o.y0, a, b: d, proud: o.style === 'curtain', leafs: 1, g, blow: b, torn, over, sky: 1, seed: seedOf(`${p.ref.bldg}|${o.id}|frame`), cook: !!(this.ctx.physics as any)?.n, max: Math.max(10, Math.round(this.h.debris.max * .15)) };
  }
  /** frame, glass and shutter of an opening give way, in whole or bay by bay. Returns what is seen and heard at the contact */
  tear(p: Panel, o: any, b: LeafBlow, over: number, t: TearOpt, sh: Shut | null = null, preLeaf?: Promise<LeafOut | null>, preFrame?: Promise<LeafOut | null>): () => void {
    const P = this.ctx.physics as any, B = this.h.panels.bld(p.ref.bldg), f = this.face(p, o), rt = this.near(p.ref.bldg), W = o.s1 - o.s0, R = b.kind === 'explosion' ? Math.max(1, (t.d ?? 1) * 1.1) : b.rx, bay = this.bays(o, b.x - R, b.x + R), far = this.dist(f.world(W / 2, 1, 0)) > 110, fam = this.famOf(p), job = far ? null : this.frameJob(p, o, f, b, Math.min(16, over), bay?.torn ?? null, rt); this.broken++;
    const fr = !job ? null : preFrame ?? this.send(job), lf = !sh || far ? null : preLeaf ?? this.send(this.jobOf(sh, b, Math.min(16, over))), blow: BlowX = { s: b.x + o.s0, y: b.y, dir: b.dir, E: b.E, kind: b.kind, speed: t.speed, A: t.A, d: t.d, owner: t.owner, due: t.due };
    const stay: any[] = []; if (bay && !far) for (let i = 0; i < Math.min(31, (o.panes?.[0] ?? 1) * (o.panes?.[1] ?? 1)); i++) if (bay.keep(i)) { const g = this.h.glass.build(p, o, i); if (g && g.state === 0) stay.push(g); } this.h.glass.opening(p, o, blow, bay && !far ? i => !bay.keep(i) : undefined);
    B.v ||= 1; B.glass[o.id] = -1; B.doors[o.id] = 2; if (!bay || far) B.dead.add(o.id); else B.fronts[o.id] = bay.torn.map(v => +v.toFixed(2)); B.touch(); const wait = this.h.panels.refresh(p.ref.bldg, p.ref.level), F: Front | null = bay && job ? { key: `${p.ref.bldg}|${o.id}`, p, o, f, torn: bay.torn, job, mesh: null, col: null, chunk: null, body: 0, dead: false } : null; if (F) this.fronts.set(F.key, F);
    const generation = this.generation;
    void (async () => { const cut = Promise.race([wait, sleep(900)]), go = t.due && !t.due.landed ? t.due.hit : Promise.race([wait, sleep(190)]); if (F) void Promise.all([fr, cut]).then(([r]) => { if (F.dead) return; for (const g of stay) void this.h.glass.keep(g); if (r) this.mount(F, r); }); const [r, l] = await Promise.all([fr, lf, go]); if (generation !== this.generation) return; const x0 = bay ? bay.torn[0] : 0, x1 = bay ? bay.torn[2] : W; P?.ghost?.(f.world((x0 + x1) / 2, (o.y0 + o.y1) / 2, -.12), [(x1 - x0) / 2 - .01, (o.y1 - o.y0) / 2 - .02, .16], f.q, .5); if (r) this.release(f, r, b, { ...t, areal: 14 }, p); if (l && sh) { this.release(f, l, b, { ...t, areal: sh.areal }, p); if (l.kept) this.hang(sh.key, f, l.kept); } })();
    const show = () => this.show(f, sh ? 'shutter' : 'frame', sh ? 'roll' : fam, b, (bay ? bay.torn[2] - bay.torn[0] : W) * (o.y1 - o.y0), this.hold(o, fam, W), `${p.ref.bldg}|${o.id}`, p.ref.bldg, p.ref.level, t.owner ?? null, W, o.y1); if (!t.due) show(); return show;
  }
  private mount(F: Front, r: LeafOut) { const S0 = this.ctx.gfx.scene, P = this.ctx.physics as any; F.mesh = r.kept; F.col = r.col; if (F.chunk) S0.removeChunk(F.chunk); if (F.body) P?.remove(F.body); F.chunk = r.kept ? S0.addChunk(r.kept, F.f.o, { quat: F.f.q as any, maxDist: 190, tag: 'destruct', priority: 5 }) : null; F.body = r.col && P?.n ? P.addMesh(r.col.pos, r.col.idx, { origin: F.f.o, quat: F.f.q, surface: PS.metal, layer: LAYER.world, user: { front: F } }) : 0; }
  /** the bays that had stayed go as well */
  private tearRest(F: Front, b: LeafBlow, over: number, t: TearOpt): () => void {
    if (F.dead) return () => { }; F.dead = true; this.fronts.delete(F.key); const { p, o, f } = F, B = this.h.panels.bld(p.ref.bldg), g = F.job.g, keep: number[] = []; delete B.fronts[o.id]; B.dead.add(o.id); B.touch(); for (let i = 0; i < g.m.length; i++) { const k = i * 3 * S, c = (g.v[k] + g.v[k + S] + g.v[k + 2 * S]) / 3; if (c < F.torn[0] + .02 || c > F.torn[2] - .02) keep.push(i); } // what already lies on the ground does not fall again
    const r = { v: new Float32Array(keep.length * 3 * S), m: new Uint16Array(keep.length), k: new Uint8Array(keep.length), q: new Uint8Array(keep.length) }; keep.forEach((i, j) => { r.v.set(g.v.subarray(i * 3 * S, (i + 1) * 3 * S), j * 3 * S); r.m[j] = g.m[i]; r.k[j] = g.k[i]; r.q[j] = g.q[i] && keep[j + 1] === i + 1 ? 1 : 0; }); const out = this.send(this.frameJob(p, o, f, b, Math.min(16, over), null, null, r)), P = this.ctx.physics as any;
    const D = f.dirOut(b.dir[0], b.dir[1], b.dir[2]), off = () => { if (F.chunk) this.ctx.gfx.scene.removeChunk(F.chunk); if (F.body) P?.remove(F.body); F.chunk = null; F.body = 0; }; for (const q of this.h.glass.panes.values()) if (q.at?.bldg === p.ref.bldg && q.at.opening === o.id && q.state === 1) this.h.glass.strike(q, q.pos, D, { force: 'break', held: 0, energy: 300, type: b.kind === 'explosion' ? 'explosion' : 'impact', speed: Math.min(9, t.speed ?? 3), source: t.owner ?? null, due: t.due });
    const generation = this.generation;
    void (async () => { const [q] = await Promise.all([out, t.due && !t.due.landed ? t.due.hit : undefined]); off(); if (generation !== this.generation) return; P?.ghost?.(f.world((o.s1 - o.s0) / 2, (o.y0 + o.y1) / 2, -.12), [(o.s1 - o.s0) / 2, (o.y1 - o.y0) / 2, .16], f.q, .4); if (q) this.release(f, q, b, { ...t, areal: 14 }, p); })();
    const show = () => this.show(f, 'frame', this.famOf(p), b, (o.s1 - o.s0) * o.y1 * .5, 2, F.key, p.ref.bldg, p.ref.level, t.owner ?? null, o.s1 - o.s0, o.y1); if (!t.due) show(); return show;
  }

  // ---------------------------------------------------------------- with the wall
  /** a wall lost this opening: what closed it comes down with the bricks (the glass module does the panes) */
  opening(p: Panel, o: any, blow: BlowX) {
    const near = this.near(p.ref.bldg), B = this.h.panels.bld(p.ref.bldg), t: TearOpt = { due: blow.due, owner: blow.owner ?? null, speed: blow.speed, A: blow.A, d: blow.d }; if (!near?.m) return; const at = (f: Face, s0: number): LeafBlow => { void f; return { x: blow.s - s0, y: blow.y, rx: blow.rx ?? .3, ry: blow.ry ?? .3, dir: blow.dir, E: blow.E, kind: blow.kind === 'bullet' ? 'impact' : blow.kind }; };
    if (o.type === 'gate') { const g = near.m.gates.find((q: any) => q.id === o.id); if (!g || B.doors[o.id]) return; const s = this.gate(near, g, near.m.leaves.find((q: any) => q.id === g.id)?.sf); this.fall(s.f, this.jobOf(s, at(s.f, o.s0), 3), at(s.f, o.s0), t, null, s.areal); return; }
    const f = this.face(p, o), b = at(f, o.s0), F = this.fronts.get(`${p.ref.bldg}|${o.id}`); this.unhang(p.ref.bldg, o.id); if (F) { this.tearRest(F, b, 3, { ...t, quiet: true }); return; } if (B.glass[o.id] === -1 || this.dist(f.o) > 100) return; const leaf = !B.doors[o.id] || o.type === 'shopfront' ? this.leafOf(p.ref.bldg, p.ref.level, o.id) : null, open = leaf?.what === 'shutter' && !near.leaf[near.m.leaves.findIndex((q: any) => q.id === o.id && q.shut)];
    const run = () => { if (o.type !== 'vent' && o.type !== 'passage') this.fall(f, this.frameJob(p, o, f, b, 4, null, near), b, t, p, 14); if (leaf && !open) this.fall(f, this.jobOf(leaf, b, 4), b, t, p, leaf.areal); }; if (blow.due) run(); else this.queue.push({ d: this.dist(f.o), run });
  }
  private fall(f: Face, j: LeafJob, b: LeafBlow, t: TearOpt, p: Panel | null, areal: number) {
    const generation = this.generation;
    void Promise.all([this.send(j), t.due && !t.due.landed ? t.due.hit : undefined]).then(([r]) => {
      if (r && generation === this.generation) this.release(f, r, b, { ...t, areal }, p);
    });
  }
  private unhang(bldg: string, id: number) { for (const k of ['shutter', 'garage', 'door']) { const q = `${bldg}|${id}|${k}`, c = this.hung.get(q); if (c) { this.ctx.gfx.scene.removeChunk(c); this.hung.delete(q); } } }
  /** the interior module took a leaf off its hinges itself; what rolls or hangs on rails has no loose piece there, it comes from here */
  doorGone(bldg: string, id: number) { const b = this.h.panels.bld(bldg); if (b.doors[id]) return; let s: Shut | null = null, L = 0; for (const lv of this.B?.planNow?.(bldg)?.levels ?? []) if (lv.walls.some((w: any) => w.openings.some((o: any) => o.id === id))) { L = lv.index; s = this.leafOf(bldg, L, id); break; } if (s?.fam === 'roll') { const c = s.f.world(s.W / 2, 1, 0), v = this.ctx.view.pos, side = (v[0] - c[0]) * s.f.n[0] + (v[2] - c[2]) * s.f.n[1] > 0 ? -1 : 1; this.fail(s, { x: s.W / 2, y: 1, rx: .5, ry: .5, dir: [0, 0, side], E: 8, kind: 'impact' }, 3, { quiet: true }); return; } b.v ||= 1; b.doors[id] = 1; b.touch(); void this.h.panels.refresh(bldg, L); }

  // ---------------------------------------------------------------- explosions
  blast(p: number[], power: number, see: (q: V3Like) => number, owner: Entity | null) {
    const B = this.B, A = blastA(power), R = Math.min(18, Math.pow(A * .16 * 5 / .6, .4)); if (!B?.near || !B.b || R < .4) return; const q3 = [0, 0, 0]; for (const rec of B.near(p, R)) {
      const rt = this.near(rec.id), O = rt?.m?.parts[0]?.origin; if (!O) continue; rt.m.leaves.forEach((l: any, i: number) => { if (l.level >= 0 && !rt.leaf[i] || l.id < 0 && l.level >= 0) return; const c = [O[0] + l.c[0], O[1] + l.c[1], O[2] + l.c[2]], dx = c[0] - p[0], dy = c[1] - p[1], dz = c[2] - p[2], d = Math.hypot(dx, dy, dz); if (d - l.half[0] > R) return; const s = this.of({ bldg: rec.id, near: rt, leaf: l }); if (!s || this.gone(s)) return; const at = s.f.local(p), x = cl(at[0], 0, s.W), y = cl(at[1], 0, s.H), e = Math.max(.4, Math.hypot(at[0] - x, at[1] - y, at[2] + s.a)), k = d < .6 ? 1 : see([c[0] - dx / d * .3, c[1] - dy / d * .3, c[2] - dz / d * .3]); // the nearest part of it bears the brunt
        const area = s.W * s.H, E = A / Math.pow((e + d) / 2 + .2, 2.5) * area * .16 * (k < .5 ? .2 : 1); if (E < s.need * .15) return; const side = at[2] > -s.a ? -1 : 1, b: LeafBlow = { x, y: cl(at[1], .2, s.H), rx: 1, ry: 1, dir: [0, 0, side], E, kind: 'explosion' }; if (E < s.need) { this.strike(s, b, E, { owner, quiet: true }); return; } this.queue.push({ d: this.dist(c), run: () => { this.strike(s, b, E, { owner, A, d: e }); } }); });
      // frames without a leaf: windows and shopfronts close to the charge
      const plan = B.planNow?.(rec.id), r = Math.min(8, R * .7); if (!plan) continue; for (const lv of plan.levels) { const y = plan.origin[1] + lv.y; if (y > p[1] + r || y + lv.h < p[1] - r || lv.index >= (this.h.panels.b.get(rec.id)?.top ?? 1e9)) continue; for (let w = 0; w < lv.walls.length; w++) { const Wl = lv.walls[w]; if (!Wl.openings.length) continue; const X = plan.origin[0] + Wl.a[0], Z = plan.origin[2] + Wl.a[1], ux = (Wl.b[0] - Wl.a[0]) / Wl.len, uz = (Wl.b[1] - Wl.a[1]) / Wl.len, s = (p[0] - X) * ux + (p[2] - Z) * uz, n = (p[0] - X) * Wl.n[0] + (p[2] - Z) * Wl.n[1]; if (Math.abs(n) > r || s < -r || s > Wl.len + r) continue;
        for (const o of Wl.openings) { if (!glazed(o) || this.h.panels.b.get(rec.id)?.glass[o.id] === -1) continue; const px = cl(s, o.s0, o.s1), py = cl(p[1] - y, o.y0, o.y1), d = Math.max(.35, Math.hypot(s - px, p[1] - y - py, n)); if (d > r) continue; const wide = Math.min(o.s1 - o.s0, d * 2.2), E = A / Math.pow(d + .3, 2.5) * wide * Math.min(o.y1 - o.y0, d * 2.2) * .08, pn = this.h.panels.get({ bldg: rec.id, level: lv.index, kind: 'ext', wall: w, s: 0, y: 0 }); if (!pn) break; const need = this.hold(o, this.famOf(pn), wide); if (E < need) continue; q3[0] = X + ux * px + Wl.n[0] * Math.sign(n) * .3; q3[1] = y + py; q3[2] = Z + uz * px + Wl.n[1] * Math.sign(n) * .3; if (see(q3) < .5) continue;
          const b: LeafBlow = { x: px - o.s0, y: py, rx: d, ry: d, dir: [0, 0, n > 0 ? -1 : 1], E, kind: 'explosion' }; this.queue.push({ d: this.dist(q3), run: () => { if (this.h.panels.b.get(rec.id)?.glass[o.id] === -1) return; const sh = o.shop !== undefined ? this.leafOf(rec.id, lv.index, o.id) : null; this.tear(pn, o, b, E / need, { owner, A, d }, sh?.what === 'shutter' && rt.leaf[rt.m.leaves.findIndex((q: any) => q.id === o.id && q.shut)] ? sh : null); } }); } } }
    }
  }

  // ---------------------------------------------------------------- upkeep
  update(dt: number) {
    if (this.queue.length) { const t0 = performance.now(); this.queue.sort((a, b) => a.d - b.d); while (this.queue.length && performance.now() - t0 < 1.6) this.queue.shift()!.run(); }
    if ((this.t -= dt) > 0) return; this.t = 1.1; void this.restore();
  }
  private busy = false;
  /** fronts of a savegame: the builders draw them whole once more, we take the bays that had stayed and hand the rest back */
  private async restore() {
    if (this.busy) return; for (const B of this.h.panels.b.values()) for (const k in B.fronts) { const id = +k, key = `${B.id}|${id}`; if (this.fronts.has(key) || B.ruin) continue; const plan = this.B?.planNow?.(B.id), rt = this.near(B.id); if (!plan || !rt?.m || this.dist(plan.origin) > 150) continue; const L = plan.levels.find((l: any) => l.walls.some((w: any) => w.openings.some((o: any) => o.id === id))); if (!L || L.index >= B.top) { delete B.fronts[id]; continue; } const p = this.panelOf(B.id, L.index, id), o = p?.ops.get(id); if (!p || !o) { delete B.fronts[id]; continue; }
      const generation = this.generation;
      this.busy = true; try { delete B.glass[id]; delete B.doors[id]; B.touch(); await Promise.race([this.h.panels.refresh(B.id, L.index), sleep(1500)]); if (generation !== this.generation) return; const f = this.face(p, o), torn = B.fronts[id], b: LeafBlow = { x: (torn[0] + torn[2]) / 2, y: 1, rx: 1, ry: 1, dir: [0, 0, -1], E: 5, kind: 'impact' }, job = this.frameJob(p, o, f, b, 4, torn, this.near(B.id)); B.glass[id] = -1; B.doors[id] = 2; B.touch(); const F: Front = { key, p, o, f, torn, job, mesh: null, col: null, chunk: null, body: 0, dead: false }; this.fronts.set(key, F); const [r] = await Promise.all([this.send(job), Promise.race([this.h.panels.refresh(B.id, L.index), sleep(1500)])]); if (r && !F.dead) this.mount(F, r); } catch (e) { console.error('[destruct] front', e); } finally { if (generation === this.generation) this.busy = false; } return; }
  }
  dropLevel(bldg: string, level: number, gone?: (at: { level: number; op: number }) => boolean) { for (const [k, F] of this.fronts) if (F.p.ref.bldg === bldg && F.p.ref.level >= level && (!gone || gone({ level: F.p.ref.level, op: F.o.id }))) { this.unmount(F); this.fronts.delete(k); this.unhang(bldg, F.o.id); } for (const [k, c] of this.hung) { const [b, id] = k.split('|'); if (b !== bldg) continue; const L = this.B?.planNow?.(b)?.levels.find((l: any) => l.walls.some((w: any) => w.openings.some((o: any) => o.id === +id))); if (L && L.index >= level && (!gone || gone({ level: L.index, op: +id }))) { this.ctx.gfx.scene.removeChunk(c); this.hung.delete(k); } } }
  private unmount(F: Front) { F.dead = true; if (F.chunk) this.ctx.gfx.scene.removeChunk(F.chunk); if (F.body) this.ctx.physics?.remove(F.body); F.chunk = null; F.body = 0; }
  clear() {
    this.generation++;
    this.busy = false;
    for (const F of this.fronts.values()) this.unmount(F); this.fronts.clear(); for (const c of this.hung.values()) this.ctx.gfx.scene.removeChunk(c); this.hung.clear(); this.hurt.clear(); this.queue = []; }
}
