// The garbage truck. From nine in the evening it creeps through the side streets: two men ride on the steps at the back, jump off where bags lie at the kerb, throw them into the hopper, whistle, and on it goes.
// Its way is a walk through the quiet streets around the viewer, planned a kilometre ahead, so that the bags lie in front of the houses long before it comes.
import type { Traffic } from './index'; import { LF, LanePoint, RC, TURN } from '../nav/graph'; import { Agent, Mode, Why } from './agent'; import { kindOf, SIZE } from './kinds'; import { sharpness } from './zones'; import { Stand, type Rider } from './people'; import type { Eye } from './population'; import type { Play } from './script'; import { sackModel } from './gear'; import { speak } from './voice'; import { local } from './aisle'; import { CREW } from './lines'; import { hash01, hash32, Rng } from '../../core/rng'; import { quat } from '../../core/math'; import { LAYER } from '../../core/types';
/** hours of work */ const FROM = 20.9, TO = 2.6;
/** places on the truck, metres in its own frame: feet on the step, grab rail, mouth of the hopper */ const STEP = [.93, .52, -4.4], RAIL = [1.305, 1.62, -4.24], MOUTH = [.35, 1.36, -4.05];
const TP = new LanePoint(), P0 = [0, 0, 0], Q0 = [0, 0, 0, 1], U0 = [0, 0, 0, 1];

// ================================================================= bags
const enum At { ground, hand, air, gone }
export class Sack {
  at: At = At.ground; inst = -1; body = 0; readonly q = [0, 0, 0, 1]; readonly k: number; readonly look: number; /** who is going to take it */ by: any = null; t = 0; ax = 0; az = 0; vx = 0; vz = 0; px = 0; pz = 0; wx = 0; wz = 0; from = [0, 0, 0]; v: any = null; side = 0;
  constructor(public x: number, public y: number, public z: number, readonly seed: number) { const r = (n: number) => hash01(seed, n); this.k = .82 + r(1) * .42; this.look = Math.floor(r(2) * 10); quat.euler(this.q, r(3) * 6.28, (r(4) - .5) * .5, (r(5) - .5) * .5); }
}
/** draws the bags, gives them weight near the camera, lets them swing from a hand and fly into the hopper */
export class Sacks {
  readonly all: Sack[] = []; private t = 0;
  constructor(readonly T: Traffic) { }
  add(x: number, ground: number, z: number, seed: number, up = 0): Sack { const s = new Sack(x, 0, z, seed); s.y = ground + .195 * s.k + up; this.all.push(s); return s; }
  remove(s: Sack) { const i = this.all.indexOf(s); if (i >= 0) this.all.splice(i, 1); this.hide(s); s.at = At.gone; }
  private hide(s: Sack) { const c: any = this.T.ctx; if (s.body) { c.physics?.remove?.(s.body); s.body = 0; } if (s.inst >= 0) { c.gfx?.scene?.removeInstance(s.inst); s.inst = -1; } }
  /** from the ground into the hand */
  hold(s: Sack, h: any) { const c: any = this.T.ctx; if (s.body) { c.physics?.remove?.(s.body); s.body = 0; } s.by = h; s.at = At.hand; s.t = 0; s.from = [s.x, s.y, s.z]; s.ax = s.az = s.vx = s.vz = 0; h.bonePos?.('grip_r', P0); s.px = P0[0]; s.pz = P0[2]; s.wx = s.wz = 0; }
  toss(s: Sack, v: any, side: number) { s.at = At.air; s.t = 0; s.from = [s.x, s.y, s.z]; s.v = v; s.side = side; s.by = null; }
  /** dropped where it is */
  fall(s: Sack) { const W: any = this.T.ctx.world, y = W?.floorY?.(s.x, s.y + .3, s.z); s.at = At.ground; s.by = null; if (y !== undefined && isFinite(y)) s.y = y + .195 * s.k; this.put(s); }
  private put(s: Sack) { if (s.inst >= 0) (this.T.ctx.gfx as any).scene.setTransform(s.inst, [s.x, s.y, s.z], s.q, s.k); }
  frame(dt: number) {
    const c: any = this.T.ctx, S = c.gfx?.scene, ph = c.physics; for (let i = this.all.length - 1; i >= 0; i--) { const s = this.all[i]; if (s.at === At.hand) { const h = s.by; if (!h || h.removed || h.alive === false) { this.fall(s); continue; } if (h.bonePos) h.bonePos('grip_r', P0); else { P0[0] = h.pos[0]; P0[1] = h.pos[1] + .8; P0[2] = h.pos[2]; } this.swing(s, dt); this.put(s); } else if (s.at === At.air) { s.t += dt / .46; const v = s.v; if (s.t >= 1 || !v || v.removed) { c.audio?.play?.('hit_plastic', { pos: [s.x, s.y, s.z], gain: .5, pitch: .7 }); this.remove(s); continue; } const o = P0; if (v.toWorld) v.toWorld(o, s.side * MOUTH[0], MOUTH[1], MOUTH[2]); else { o[0] = v.pos[0]; o[1] = v.pos[1] + 1.4; o[2] = v.pos[2]; } const u = s.t; s.x = s.from[0] + (o[0] - s.from[0]) * u; s.y = s.from[1] + (o[1] - s.from[1]) * u + 1.7 * u * (1 - u); s.z = s.from[2] + (o[2] - s.from[2]) * u; quat.euler(U0, 0, dt * 5, dt * 2); quat.mul(s.q as any, s.q as any, U0 as any); this.put(s); } }
    if ((this.t -= dt) > 0) return; this.t = .3; const e = this.T.bridge.eye; for (const s of this.all) { const d = Math.hypot(s.x - e.x, s.z - e.z); if (s.inst < 0 && d < 150 && S) { const m = sackModel(c, s.look); if (m) s.inst = S.addInstance(m, { pos: [s.x, s.y, s.z], quat: s.q, scale: s.k, dynamic: true }); } else if (s.inst >= 0 && d > 175) { this.hide(s); continue; }
      if (s.at !== At.ground || s.inst < 0) continue; if (!s.body && d < 40 && ph?.add) { s.body = ph.add({ shape: { type: 'box', half: [.165 * s.k, .185 * s.k, .155 * s.k] }, pos: [s.x, s.y, s.z], quat: s.q, mass: 3 + s.k * 2, layer: LAYER.debris, friction: .9, restitution: .02, angDamp: .7, linDamp: .15, sleep: true, inst: s.inst, instScale: s.k }) || -1; } else if (s.body > 0) { if (d > 60 || ph?.has && !ph.has(s.body)) { if (ph?.has?.(s.body)) ph.remove(s.body); s.body = 0; this.put(s); } else if (ph?.awake?.(s.body)) { ph.pose(s.body, P0, s.q); s.x = P0[0]; s.y = P0[1]; s.z = P0[2]; } } } }
  /** the bag hangs from the fist and lags behind it */
  private swing(s: Sack, dt: number) {
    const L = .27 * s.k, w = Math.min(dt, .033); s.t += dt; if (w > 0) { const vx = (P0[0] - s.px) / dt, vz = (P0[2] - s.pz) / dt; if (Math.abs(vx) + Math.abs(vz) < 14) { const gx = Math.max(-25, Math.min(25, (vx - s.wx) / dt)), gz = Math.max(-25, Math.min(25, (vz - s.wz) / dt)); s.vx += (-9.8 / L * s.ax - gx / L * .5 - s.vx * 4) * w; s.vz += (-9.8 / L * s.az - gz / L * .5 - s.vz * 4) * w; s.ax = Math.max(-.55, Math.min(.55, s.ax + s.vx * w)); s.az = Math.max(-.55, Math.min(.55, s.az + s.vz * w)); } s.wx = vx; s.wz = vz; } s.px = P0[0]; s.pz = P0[2];
    const n = Math.hypot(s.ax, 1, s.az), ux = -s.ax / n, uy = 1 / n, uz = -s.az / n, k = Math.sqrt(2 * (1 + uy)), e = Math.min(1, s.t / .22); const yaw = (s.by.yaw ?? 0) + s.side; quat.euler(U0, yaw, 0, 0); quat.mul(s.q as any, [uz / k, 0, -ux / k, k / 2] as any, U0 as any); const x = P0[0] - ux * L, y = P0[1] - uy * L, z = P0[2] - uz * L; s.x = s.from[0] + (x - s.from[0]) * e; s.y = s.from[1] + (y - s.from[1]) * e; s.z = s.from[2] + (z - s.from[2]) * e; }
}

// ================================================================= the crew
interface Pile { l: number; r: number; s: number; x: number; y: number; z: number; sacks: Sack[] | null; done: boolean }
class Man {
  readonly s: Stand; readonly r: Rider; k = 1; private T = .5; private A = [0, 0, 0, 0]; private Z = [0, 0, 0, 0]; private arc = 0; private had: any = null; private hand = [0, 0, 0];
  constructor(b: Truck, readonly a: Agent, /** +1 left, −1 right */ readonly side: number) { this.s = new Stand(a, [side * STEP[0], STEP[1], STEP[2]], 0, 1); this.r = { i: side > 0 ? -2 : -3, seed: hash32(b.seed, 70 + side) >>> 0, role: 'cleaner', sex: 'm', age: hash01(b.seed, 80 + side) < .5 ? 'young' : 'adult', actor: null, w: 0, a, spot: this.s }; }
  /** jumps to another place within `secs` */
  hop(to: number[], yaw: number, secs: number, arc: number) { const S = this.s; this.A = [S.x, S.y, S.z, S.yaw]; this.Z = [to[0], to[1], to[2], yaw]; this.arc = arc; this.T = secs; this.k = 0; S.out = false; }
  get on() { return this.k >= 1 && !this.s.out && !this.r.off; }
  frame(dt: number, T: Traffic) { const S = this.s, h: any = this.r.actor; if (this.k < 1) { const k = this.k = Math.min(1, this.k + dt / this.T), A = this.A, Z = this.Z, e = k * k * (3 - 2 * k); S.x = A[0] + (Z[0] - A[0]) * e; S.z = A[2] + (Z[2] - A[2]) * e; S.y = A[1] + (Z[1] - A[1]) * k + this.arc * 4 * k * (1 - k); S.yaw = A[3] + (Z[3] - A[3]) * e; } if (!h) { this.had = null; return; } const A: any = T.ctx.actors, v: any = this.a.veh;
    if (this.on) { if (this.had !== h) { this.had = h; const c = ['m_idle_neutral_02', 'm_idle_breathe_02', 'm_idle_neutral_01'].find(c => A?.has?.(c, 'm')); if (c) h.play?.({ clip: c, loop: true, fade: .15, root: 'none' }); } if (v?.toWorld) { v.toWorld(this.hand, this.side * RAIL[0], RAIL[1] + (this.r.seed & 7) * .03, RAIL[2]); if (this.side > 0) h.ikL = this.hand; else h.ikR = this.hand; } } else { this.had = null; if (h.ikL === this.hand) h.ikL = null; if (h.ikR === this.hand) h.ikR = null; } }
}
const enum Do { drive, pull, work }
export class Truck {
  readonly kind = 'trash'; a: Agent | null = null; readonly route: number[] = []; readonly roads: number[] = []; piles: Pile[] = []; state = Do.drive; t = 0; ri = 0; busy = 0; wait = 0; blocked = 0; men: Man[] = []; /** finished for tonight */ home = false; readonly seen = new Map<number, number>(); min = 0; end = false; until = 0;
  constructor(readonly M: Trash, readonly seed: number) { }
  tick(a: Agent, dt: number) { this.M.tick(this, a, dt); }
  /** keeps to the right */
  lc(l: number): number { const g = this.M.T.sim.g, r = g.road[l]; return r < 0 ? 0 : (g.r0[r] + g.rn[r] - 1 - l) * (this.home ? 3 : 12); }
  people(a: Agent, out: Rider[], put: (i: number, o?: Partial<Rider>) => void) { put(0, { role: 'cleaner', sex: 'm', age: 'adult' }); if (this.men[0]?.a !== a) this.men = [new Man(this, a, 1), new Man(this, a, -1)]; for (const m of this.men) if (!out.includes(m.r)) out.push(m.r); }
}

export class Trash {
  readonly bags: Sacks; readonly all: Truck[] = []; private rng = new Rng(0x7a5b); private t = 2; private next = 0; /** heaps of the city that are in a truck: come back the next evening */ private hid: { key: string; day: number }[] = []; stat = { stops: 0, bags: 0, up: 0, lost: 0 };
  constructor(readonly T: Traffic) { this.bags = new Sacks(T); }
  private get S() { return this.T.sim; } private get hour() { return this.T.ctx.env.tod; }
  get night() { const h = this.hour; return h > FROM || h < TO; }
  // ================================================================= time
  update(dt: number) {
    if (!(dt > 0)) return; this.bags.frame(dt); for (const b of this.all) if (b.a?.veh) for (const m of b.men) m.frame(dt, this.T); if ((this.t -= dt) > 0) return; this.t = .5; const T = this.T, e = T.bridge.eye;
    for (let i = this.all.length - 1; i >= 0; i--) { const b = this.all[i], a = b.a; if (!a) { if (!b.busy) { this.all.splice(i, 1); this.clear(b); } continue; } const d = Math.hypot(a.x - e.x, a.z - e.z); if (!b.home && !this.night) this.leave(b); if (d > 720 || (b.home || b.end) && d > 90 && !T.pop.visible(e, a.x, a.y, a.z)) { this.S.remove(a, 'far'); continue; } if (!b.home) this.dress(b, e); }
    if (this.hid.length && this.hour > 18.5 && this.hour < 20) for (let i = this.hid.length - 1; i >= 0; i--) if (this.hid[i].day < T.ctx.env.day) { (T.ctx.world as any)?.restoreProp?.(this.hid[i].key); this.hid.splice(i, 1); }
    const n = T.density > .15 && this.night ? T.ctx.settings.q.tier === 'low' ? 1 : 2 : 0; if (this.all.length < n && this.S.time > this.next) { this.next = this.S.time + 4; if (this.appear(e)) this.next = this.S.time + this.rng.range(150, 420); } }
  /** starts somewhere in the side streets nearby where nobody looks */
  private appear(e: Eye): Truck | null {
    const T = this.T, g = this.S.g, L = g.around(e.x, e.z, 430, []).filter((l: number) => !g.kind[l] && g.cls[l] >= RC.living && g.cls[l] <= RC.tertiary && !(g.flags[l] & NO) && g.len[l] > 34); for (let k = 0; k < 8 && L.length; k++) { const l = this.rng.pick(L), s = this.rng.range(16, g.len[l] - 14), p = g.point(l, s, TP), d = Math.hypot(p.x - e.x, p.z - e.z); if (d < 130 || T.pop.visible(e, p.x, p.y, p.z)) continue; const b = this.start(l, s); if (b) return b; } return null; }
  /** a truck at metre s of lane l, with its round */
  start(l: number, s: number): Truck | null {
    const T = this.T, g = this.S.g, id = T.pop.idFor('garbage_truck'), b = new Truck(this, this.rng.int(1, 2 ** 31 - 2)); b.roads.push(g.road[l]); b.seen.set(g.road[l], 1); this.heaps(b, g.road[l], s + 24); this.plan(b, 1200); if (b.route.length < 3) return null; const a = this.S.add(kindOf(id, 'garbage', (T.ctx.vehicles as any)?.specs?.get?.(id)), g.r0[g.road[l]] + g.rn[g.road[l]] - 1, s, { v: 3, dest: -1, route: b.route, ri: 0, near: false, gap: 5, seed: b.seed }); if (!a) return null; a.line = b; a.keep = true; a.variant = hash01(b.seed, 5) < .6 ? 'limpieza_verde' : 'limpieza_turquesa'; b.a = a; T.born(a); this.all.push(b); this.stat.up++; return b; }
  gone(a: Agent, why: string) { const b = a.line as Truck; if (b?.kind === 'trash') { b.a = null; void why; } }
  private clear(b: Truck) { for (const p of b.piles) if (p.sacks) for (const s of p.sacks.slice()) if (s.at === At.ground) this.old.push(s); b.piles.length = 0; } /** bags nobody will come for: vanish out of sight */ private old: Sack[] = [];
  /** that was the last street for tonight */
  private leave(b: Truck) { const a = b.a!; b.home = true; if (b.state !== Do.drive) return; a.route = null; a.dest = this.T.pop.destFor(a.lane, this.rng); this.S.replan(a); a.speedCap = Infinity; }

  // ================================================================= the round
  /** another `len` metres of quiet streets */
  private plan(b: Truck, len: number) { const g = this.S.g; let L = 0; while (L < len && b.route.length < 600) { const r = b.roads[b.roads.length - 1], c = this.turn(b, r); if (c < 0) { b.end = true; return; } const m = g.succ[g.so[c]], q = g.road[m]; b.route.push(c); b.roads.push(q); const n = b.seen.get(q) ?? 0; b.seen.set(q, n + 1); if (!n) this.heaps(b, q, 0); L += g.rLen[q]; } }
  private turn(b: Truck, r: number): number {
    const g = this.S.g, e = this.T.bridge.eye, O = this.ways(r); if (!O.length) return -1; const l = g.r0[r], p = g.point(l, g.len[l], TP), d0 = Math.hypot(p.x - e.x, p.z - e.z); let sum = 0; const W = O.map(([q, c]) => { const m = g.succ[g.so[c]], k = g.cls[m], z = g.point(m, g.len[m], TP), d1 = Math.hypot(z.x - e.x, z.z - e.z); let w = (k === RC.residential || k === RC.living ? 3 : k === RC.unclassified ? 2 : k === RC.tertiary ? 1.6 : k === RC.secondary ? .5 : k === RC.primary ? .12 : k === RC.service ? .05 : .004) / 5 ** (b.seen.get(q) ?? 0); if (d0 > 120 || d1 > 260) w *= Math.exp(Math.max(-2, Math.min(2, (d0 - d1) / 60))); if (!this.ways(q).some(x => !b.seen.has(x[0]))) w *= .12; sum += w; return w; }); let u = this.rng.next() * sum; for (let i = 0; i < O.length; i++) if ((u -= W[i]) <= 0) return O[i][1]; return O[O.length - 1][1]; }
  /** roads one can turn into from r with a lorry: [road, connector as far right as possible] */
  private ways(r: number): [number, number][] { let o = this.memo.get(r); if (o) return o; const g = this.S.g, by = new Map<number, [number, number]>(); for (let l = g.r0[r]; l < g.r0[r] + g.rn[r]; l++) for (let i = g.so[l]; i < g.so[l + 1]; i++) { const c = g.succ[i], m = g.succ[g.so[c]], t = g.turn[c]; if (m === undefined || t === TURN.uturn || t === TURN.reverse || g.road[m] < 0 || g.flags[m] & (NO | LF.deadend | LF.despawn) || t && sharpness(g, c, SIZE[3][2]) > 72) continue; const k = l * 8 + m, q = by.get(g.road[m]); if (!q || k > q[1]) by.set(g.road[m], [c, k]); } this.memo.set(r, o = [...by].map(([q, [c]]) => [q, c])); return o; } private memo = new Map<number, [number, number][]>();
  /** where bags are put out along a road */
  private heaps(b: Truck, r: number, from: number) { const g = this.S.g, l = g.r0[r] + g.rn[r] - 1, c = g.cls[l]; if (c < RC.living || c > RC.tertiary || g.flags[l] & (NO | LF.ring | LF.ramp)) return; for (let s = Math.max(from, 0) + this.rng.range(7, 20); s < g.len[l] - 6; s += this.rng.range(25, 46)) b.piles.push({ l, r, s, x: 0, y: 0, z: 0, sacks: null, done: false }); }
  /** the bags of the next streets are put out as long as nobody sees it happen */
  private dress(b: Truck, e: Eye) {
    if (!b.end && b.roads.length - b.ri < 12) this.plan(b, 700); for (let i = this.old.length - 1; i >= 0; i--) { const s = this.old[i]; if (s.at === At.gone) this.old.splice(i, 1); else if (Math.hypot(s.x - e.x, s.z - e.z) > 60 && !this.T.pop.visible(e, s.x, s.y, s.z)) { this.bags.remove(s); this.old.splice(i, 1); } }
    let n = 0; for (const p of b.piles) { if (p.sacks || p.done) continue; const q = this.S.g.point(p.l, p.s, TP), d = Math.hypot(q.x - e.x, q.z - e.z); if (d > 250) continue; if (++n > 3) break; const near = Math.hypot(q.x - b.a!.x, q.z - b.a!.z) < 26; if (d < 90 && this.T.pop.visible(e, q.x, q.y + .3, q.z)) { if (near) p.done = true; continue; } this.make(p); } }
  private make(p: Pile) {
    const T = this.T, g = this.S.g, W: any = T.ctx.world, l = p.l, r = this.rng, y0 = g.point(l, p.s, TP).y; let lat = g.w[l] / 2 + .6; if (W?.groundY) { let hit = false; for (let d = g.w[l] / 2 - .4; d < g.w[l] / 2 + 7; d += .15) { const q = g.point(l, p.s, TP, d); if (W.groundY(q.x, q.z) - y0 > .075) { lat = d + .5; hit = true; break; } } if (!hit) lat = T.behave.edges(l)[1] + .55; }
    // a heap that is part of the city lies near: that one
    const c = g.point(l, p.s, TP, lat), at = [c.x, c.y, c.z], near: any[] = W?.propsNear?.(at, 13)?.filter?.((q: any) => q.model === 'trash_bags' && q.state !== 'gone') ?? []; if (near.length) { const q = near[0]; p.x = q.pos[0]; p.y = q.pos[1]; p.z = q.pos[2]; this.hid.push({ key: q.key, day: T.ctx.env.day }); (W.removeProp ? W.removeProp(q) : q.remove?.()); }
    else { if (T.nav.door) { const d = T.nav.door(at); if (d && Math.hypot(d[0] - at[0], d[2] - at[2]) > 24) { p.done = true; return; } } let ok = false; for (const u of [0, 1.3, -1.3, 2.6, -2.6]) { const q = g.point(l, Math.max(1, Math.min(g.len[l] - 1, p.s + u)), TP, lat), o = W?.propsNear?.([q.x, q.y, q.z], .75); if (o?.length) continue; p.x = q.x; p.z = q.z; const y = W?.floorY?.(q.x, q.y + 1, q.z); p.y = y !== undefined && isFinite(y) && Math.abs(y - q.y) < 1.2 ? y : q.y; ok = true; break; } if (!ok) { p.done = true; return; } }
    const n = 2 + r.int(0, 4), tx = TP.tx, tz = TP.tz; p.sacks = []; for (let i = 0; i < n; i++) { const top = i > 3, u = top ? (i - 4.5) * .3 : (i - Math.min(n, 4) / 2 + .5) * .39 + r.range(-.05, .05), w = top ? .02 : (i & 1 ? .16 : -.12) + r.range(-.05, .05); p.sacks.push(this.bags.add(p.x + tx * u - tz * w, p.y, p.z + tz * u + tx * w, r.int(1, 1e9), top ? .27 : 0)); } }

  // ================================================================= every decision of the driver
  tick(b: Truck, a: Agent, dt: number) {
    const g = this.S.g, q = a.segs[a.cur], r = g.road[q.l]; if (r >= 0 && b.roads[b.ri] !== r) for (let j = 1; j < 8; j++) if (b.roads[b.ri + j] === r) { b.ri += j; break; } if (a.mode !== Mode.drive && a.mode !== Mode.sim) return; b.t += dt; if (b.state === Do.drive) { if (!b.home) this.seek(b, a); } else if (b.state === Do.pull) this.pull(b, a, dt); else this.work(b, a, dt); }
  private seek(b: Truck, a: Agent) {
    const S = this.S, g = S.g, v = a.v; a.speedCap = 8.5; if (a.stopAt < 1e8 || a.passB) return; for (const p of b.piles) { if (p.done) continue; const ri = b.roads.indexOf(p.r); if (ri < b.ri - 1 || ri < 0) { p.done = true; continue; } if (ri > b.ri + 3) break; for (let i = a.cur; i < a.segs.length; i++) { const q = a.segs[i]; if (g.road[q.l] !== p.r) continue; const room = g.len[q.l] - S.Z.pre[q.l] - .7, St = q.o + Math.min(room, g.across(p.l, p.s, q.l) + a.L + .9), d = St - a.S, dec = v * v / (2 * Math.max(.5, d - .8)); if (d < .8 || dec > 2.6) { p.done = true; break; } if (d < 40 && v > 6) a.want = Math.min(a.want, -.5); if (d > 34) return; if (!a.side && q.l === p.l) { if (this.T.behave.stop(a, St, 'bus', 1e9)) this.go(b); return; } if (d > 8 + v * .7) { if (dec > .7) a.want = Math.min(a.want, -dec); return; } a.stopAt = St; a.stopWhy = 'bus'; a.stopFor = 1e9; a.pull = 1; a.filter = 0; this.go(b); return; } if (!p.done) return; } b.piles = b.piles.filter(p => !p.done || p.sacks?.some(s => s.at === At.ground)); }
  private go(b: Truck) { b.state = Do.pull; b.t = 0; b.blocked = 0; }
  private pull(b: Truck, a: Agent, dt: number) { const d = a.stopAt - a.S; a.ind = 2; if (!(a.stopAt < 1e8) || a.stopWhy !== 'bus' || d < -2.5) { b.state = Do.drive; if (a.stopWhy === 'bus') { a.stopAt = Infinity; a.stopWhy = ''; a.pull = 0; a.stopFor = 0; } return; } if (a.v > .12) { b.blocked = 0; return; } b.blocked += dt; if (d > 1.3 && !(d < 12 && b.blocked > 3 && a.why !== Why.signal && a.why !== Why.ped)) return; if (d > 1.3) a.stopAt = a.S; b.state = Do.work; b.t = 0; this.stat.stops++; b.min = this.begin(b, a); }
  /** bags within reach of the hopper */
  private reach(b: Truck, a: Agent): Sack[] { const x = a.cx - a.tx * (a.hl + .6), z = a.cz - a.tz * (a.hl + .6), o: Sack[] = []; for (const p of b.piles) if (p.sacks) for (const s of p.sacks) if (s.at === At.ground && !s.by && (s.x - x) ** 2 + (s.z - z) ** 2 < 15 * 15) o.push(s); return o; }
  /** men jump off; seconds the stop takes at least */
  private begin(b: Truck, a: Agent): number {
    const L = this.reach(b, a), show = !!a.veh && a.near && a.dist < 95 && b.men[0]?.a === a; b.until = b.t + 45; for (const p of b.piles) if (p.sacks && L.some(s => p.sacks!.includes(s)) || !p.sacks && !p.done && Math.hypot(this.S.g.point(p.l, p.s, TP).x - a.x, TP.z - a.z) < 14) p.done = true; if (!L.length) { return show ? .8 : 5 + this.rng.next() * 6; } if (!show) { b.wait = 4 + L.length * 1.3; for (const s of L) this.bags.remove(s); this.stat.bags += L.length; return b.wait; }
    for (const m of b.men) if (!m.r.off) this.T.react.S.run(this.man(b, a, m), () => b.a === a && a.mode !== Mode.dead && a.mode !== Mode.parked && !!a.veh && !a.veh.removed && !(a.shock && (a.shock as any).kind === 'fear')); return 2.2; }
  private work(b: Truck, a: Agent, dt: number) { void dt; a.waited = 0; a.ind = 2; if (b.t < b.min || b.busy > 0 && b.t < b.until) return; if (!this.T.behave.leaveKerb(a)) return; b.state = Do.drive; b.t = 0; a.ind = 0; if (b.home) this.leave(b); }

  // ================================================================= one man at one stop
  /** a place in the frame of the truck, on the ground */
  private spot(v: any, x: number, z: number, h: any): number[] { const s = Math.sin(v.yaw), c = Math.cos(v.yaw), o = [v.pos[0] + x * c + z * s, h?.pos?.[1] ?? v.pos[1], v.pos[2] - x * s + z * c], W: any = this.T.ctx.world, y = W?.floorY?.(o[0], v.pos[1] + 1, o[2]); if (y !== undefined && isFinite(y) && Math.abs(y - v.pos[1]) < 1) o[1] = y; return o; }
  private act(h: any, clip: string, secs: number) { const P: any = this.T.ctx.peds, A: any = this.T.ctx.actors; if (!A?.has?.(clip, h.sex)) return; if (P?.order) void P.order(h, { clip, upper: false, secs }); else h.play?.({ clip, root: 'none' }); }
  private *man(b: Truck, a: Agent, m: Man): Play {
    const T = this.T, R = T.react, r = m.r, rng = this.rng, side = m.side, v: any = a.veh; let h: any = null, s: Sack | null = null; b.busy++; const ok = (x: any) => x && !x.removed && x.alive !== false && !x.ragdoll;
    try {
      yield side < 0 ? rng.range(.05, .3) : rng.range(.25, .8); if (!r.actor && !T.people.make(r) || !this.reach(b, a).length) return; const g0 = local(v, this.spot(v, side * 1.25, -5.05, null)); m.hop([side * 1.25, g0[1], -5.05], side * -.5, .46, .1); yield () => m.k >= .85; r.actor && this.act2(r.actor, 'land_soft'); yield () => m.k >= 1; m.s.out = true; T.people.alight(a, r, (x, k) => { h = k ? x : null; }); if (!ok(h)) return;
      for (let n = 0; n < 5; n++) { let bd = 1e9; s = null; for (const q of this.reach(b, a)) { const d = Math.hypot(q.x - h.pos[0], q.z - h.pos[2]); if (d < bd) { bd = d; s = q; } } if (!s) break; s.by = h; const dx = h.pos[0] - s.x, dz = h.pos[2] - s.z, d = Math.hypot(dx, dz) || 1; yield* R.go(h, [s.x + dx / d * .44, h.pos[1], s.z + dz / d * .44], { yaw: Math.atan2(-dx, -dz), run: d > 5 }); if (!ok(h)) return; if ((s.at as At) !== At.ground || Math.hypot(h.pos[0] - s.x, h.pos[2] - s.z) > 1.5) { s.by = null; s = null; continue; } this.act(h, 'pickup_floor', 1.25); yield .56; if (!ok(h)) return; this.bags.hold(s, h); T.ctx.audio?.play?.('bag_rustle', { pos: [s.x, s.y, s.z], gain: .5 }); yield .62;
        yield* R.go(h, this.spot(v, side * .42, -5.3, h), { yaw: v.yaw }); if (!ok(h)) return; this.act(h, 'throw_under', 1.05); yield .5; if (!ok(h)) return; this.bags.toss(s, v, side); s = null; this.stat.bags++; yield .5; }
      yield* R.go(h, this.spot(v, side * 1.02, -5.05, h), { yaw: v.yaw }); if (!ok(h) || a.v > .4) return; const k = h; h = null; k.brain = 'traffic'; k.agent0 = a; k.stop?.(undefined, .15); const p = local(v, k.pos), S = m.s; S.x = p[0]; S.y = p[1]; S.z = p[2]; S.yaw = Math.atan2(Math.sin(k.yaw - v.yaw), Math.cos(k.yaw - v.yaw)); S.out = false; k.seat = { v: S, i: 0 }; r.actor = k; r.off = false; T.people.back(r); this.act2(k, 'jump_start'); m.hop([side * STEP[0], STEP[1], STEP[2]], 0, .5, .16); yield () => m.k >= 1;
      if (b.busy <= 1) { yield rng.range(.1, .5); if (a.dist < 13 && rng.next() < .45) speak(T.ctx, k, '', rng.pick(CREW), 14); else T.ctx.audio?.play?.('whistle_call', { pos: [k.pos[0], k.pos[1] + 1.6, k.pos[2]], gain: .9 }); yield .5; }
    } finally { b.busy--; if (s) { s.by = null; if ((s.at as At) === At.hand) this.bags.fall(s); } if (h) { this.stat.lost++; T.people.free(h, h.alive !== false); } } }
  /** legs while he is carried by his Stand */
  private act2(h: any, clip: string) { if ((this.T.ctx.actors as any)?.has?.(clip, h.sex)) h.play?.({ clip, loop: false, fade: .08, root: 'none' }); }
  save() { return this.hid; } load(o: any) { if (Array.isArray(o)) this.hid = o.filter(q => q?.key); }
}
const NO = LF.private | LF.aisle | LF.bus | LF.tunnel | LF.bridge;
