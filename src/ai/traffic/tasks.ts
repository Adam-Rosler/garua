// Orders from outside: drive there, along these points, stay behind, chase, get away, cruise, park. Every order is carried out by an ordinary driver of the simulation (lanes, signals, other people);
// close to a chased car it changes to free driving (free.ts). Also: vehicles that appear on a real street out of sight, and streets that are closed.
import type { Entity, V3Like, Vehicle } from '../../core/types'; import { LAYER } from '../../core/types'; import type { Traffic } from './index'; import { LF, RC, LanePoint } from '../nav/graph'; import { ROUTE_CAR, ROUTE_WILD, type LaneRoute, type Goal } from '../nav/route'; import { Agent, Mode, Why } from './agent'; import { kindOf, type Role, type Temper } from './kinds'; import { clamp } from '../../core/math'; import { Rng } from '../../core/rng';
export type Style = 'calm' | 'normal' | 'hurry' | 'race' | 'code3'; export type Tactic = 'follow' | 'box' | 'ram' | 'block' | 'intercept'; export type End = 'arrived' | 'stopped' | 'lost' | 'wrecked';
export interface TaskOpt { target?: V3Like | Entity; route?: V3Like[]; loop?: boolean; follow?: Entity; dist?: number; chase?: Entity; tactic?: Tactic; flee?: Entity | V3Like; cruise?: boolean; park?: boolean; style?: Style; /** cap in m/s */ speed?: number; siren?: boolean; stopDist?: number; offroad?: boolean }
interface Sty { vf: number; cf: number; push: number; acc: number; brk: number; wild: boolean }
const STY: Record<Style, Sty> = { calm: { vf: .82, cf: .92, push: .25, acc: .9, brk: .9, wild: false }, normal: { vf: 1, cf: 1, push: .5, acc: 1, brk: 1, wild: false }, hurry: { vf: 1.34, cf: 1.22, push: .95, acc: 1.45, brk: 1.3, wild: false }, race: { vf: 2.25, cf: 1.7, push: 1, acc: 2.3, brk: 2, wild: true }, code3: { vf: 1.8, cf: 1.4, push: 1, acc: 1.9, brk: 1.7, wild: true } };
const at = (p: V3Like | Entity): V3Like => (p as Entity).pos ?? (p as V3Like), flat = (a: ArrayLike<number>, b: ArrayLike<number>) => Math.hypot(a[0] - b[0], a[2] - b[2]);

/** what traffic.drive() returns */
export class Task {
  /** the goal has been reached and the vehicle stands (or, for loops, never) */ done = false; /** seconds without getting on */ stuck = 0; /** seconds and metres to go */ eta = 0; dist = 0; finished!: Promise<End>; private res!: (e: End) => void; /** nobody drives for this order any more */ over = false;
  /** route as lanes, metres from the start of every piece to the end */ R: number[] = []; D: number[] = []; ri = 0; last: LaneRoute | null = null; t = 0; planT = -9; leg = 0; gx = 1e9; gz = 1e9; fail = 0; base: Temper; /** the vehicle was a street car before */ street: boolean; halt = false; wait = 0; side = 1; lostT = 0; crewT = 1.5; pursuer = 1e9; evading = false; /** place among all who chase the same car: 0 = the one who acts */ rank = 0; score?: number;
  constructor(readonly M: Tasks, readonly a: Agent, public o: TaskOpt, street: boolean) { this.base = a.T; this.street = street; this.side = a.id & 1 ? 1 : -1; this.promise(); }
  private promise() { this.finished = new Promise(r => this.res = r); }
  get v(): Vehicle | null { return this.a.veh; }
  /** new order for the same vehicle */
  set(o: TaskOpt) {
    if (this.over) return;
    const same = o.chase && o.chase === this.o.chase;
    this.o = o;
    if (this.done) { this.done = false; this.promise(); }
    if (!same) {
      // A taxi often changes orders while stopped at the completed pickup.
      // Its remaining lane distance and any off-road arrival belong to that
      // pickup only, even when the new route cannot be planned immediately.
      this.R = []; this.D = []; this.ri = 0; this.last = null;
      this.t = this.dist = this.eta = this.lostT = 0;
      this.planT = -9; this.leg = 0; this.gx = this.gz = 1e9;
      this.stuck = this.fail = 0; this.pursuer = 1e9; this.evading = false;
      if (this.a.free) this.a.hunt = null;
    }
    this.halt = false; this.M.dress(this);
  }
  /** the driver stops the vehicle and gives it back; a street car goes on with its own life */
  stop() { this.M.stop(this, 'stopped'); }
  end(e: End) { if (e === 'arrived') this.done = true; this.res(e); }
}

export class Tasks {
  readonly list: Task[] = []; private rng = new Rng(0x7a5c); private blocks = new Set<{ lanes: number[]; q: any }>(); private closedN = new Map<number, number>(); /** vehicles that wait for their first order */ private fresh: { a: Agent; t: number }[] = []; stat = { plans: 0, spawns: 0, fails: 0 };
  constructor(readonly T: Traffic) { }
  private get S() { return this.T.sim; } private get g() { return this.T.sim.g; }

  // ================================================================= orders
  drive(v: any, o: TaskOpt): Task | null {
    const T = this.T; if (!T.ok || !v || v.removed || v.wreck || (T.ctx.player as any)?.ent && v.seats?.[0] === (T.ctx.player as any).ent || v.type === 'boat' || v.type === 'heli' || v.type === 'glider') return null; let a = T.of(v), street = a?.own ?? false; if (a?.task) { const k = a.task as Task; k.end('stopped'); k.over = true; this.list.splice(this.list.indexOf(k), 1); this.plain(a, k); a.task = null; } if (a) a.halting = false;
    if (!a) { a = this.enlist(v); if (!a) return null; } const i = this.fresh.findIndex(f => f.a === a); if (i >= 0) this.fresh.splice(i, 1); const k = new Task(this, a, o, street); a.task = k; a.keep = true; if (a.mode === Mode.parked) this.wake(a); this.go(a); this.list.push(k); this.dress(k); return k; }
  /** a driver for a vehicle that has none of mine */
  private enlist(v: any): Agent | null {
    const S = this.S, g = this.g, p = v.pos, n = g.nearest(p[0], p[2], { yaw: v.yaw, y: p[1], r: 60, ok: l => !(g.flags[l] & (LF.bus | LF.shared)) && g.len[l] > 3 }); if (!n) return null; const cls = v.spec?.cls, role: Role = v.faction === 'police' || cls === 'police' ? 'police' : cls === 'ambulance' ? 'ambulance' : v.spec?.bike ? (v.type === 'bicycle' ? 'bike' : 'moto') : cls === 'truck' ? 'truck' : cls === 'bus' ? 'bus' : 'private'; const k = kindOf(v.vid ?? v.spec.id, role, v.spec), a = S.add(k, n.l, clamp(n.s + k.wb / 2 + k.of, .2, g.len[n.l] - .1), { force: true, near: true, seed: v.seed }); if (!a) return null; this.T.born(a); a.vseed = v.seed ?? a.vseed; a.paint = v.paint ?? null; a.plate = v.plate ?? ''; a.crew = []; a.fare = -1; a.keep = true; a.own = false; this.T.bridge.adopt(a, v); if (v.extra) v.extra.volatile ??= true; v.engineOn = true; a.mode = Mode.parked; this.T.drivers.take(a, 'task'); return a; }
  /** ready to move */
  private go(a: Agent) { if (a.stopWhy !== 'task') return; a.stopFor = 0; if (a.pull && a.v < .6 && a.stopAt - a.S < 3) { a.stopWhy = 'leave'; a.stopAt = a.S; return; } if (a.pull) a.shift(a.S + .3, a.S + 14, a.home); a.pull = 0; a.stopAt = Infinity; a.stopWhy = ''; a.ind = 0; }
  private wake(a: Agent) { a.mode = Mode.parked; this.T.drivers.take(a, 'task'); }
  /** how the driver behaves for this order */
  dress(k: Task) {
    const a = k.a, o = k.o, v: any = a.veh, s = STY[o.style ?? (o.siren || o.chase ? 'code3' : o.flee ? 'race' : 'normal')] ?? STY.normal, B = k.base; a.vfMul = s.vf; a.cfMul = s.cf; a.wild = s.wild; a.speedCap = o.speed && o.speed > 0 ? o.speed : Infinity; a.T = { ...B, push: s.wild ? 1 : Math.min(1, Math.max(0, B.push * .5 + s.push * .5)), vf: s.wild ? 1.05 : clamp(B.vf, .9, 1.12), acc: B.acc * s.acc, brk: B.brk * s.brk, T: s.wild ? .55 : B.T, s0: s.wild ? 1.1 : B.s0, react: Math.min(B.react, s.wild ? .35 : .8) }; a.fare = -1; if (v && o.siren !== undefined) { v.siren = o.siren; v.lightbar = o.siren || v.lightbar; } this.go(a); if (o.cruise) this.cruise(k); }
  /** back to an ordinary driver */
  private plain(a: Agent, k: Task) { a.T = k.base; a.vfMul = a.cfMul = 1; a.wild = false; a.speedCap = Infinity; a.route = null; a.last = -1; if (a.free) this.lanes(a); }
  stop(k: Task, e: End) {
    if (k.over) return; k.over = true; const i = this.list.indexOf(k); if (i >= 0) this.list.splice(i, 1); if (!k.done) k.end(e); const a = k.a; if (a.task === k) a.task = null; if (a.mode === Mode.dead) return; this.plain(a, k); if (k.street) { a.keep = false; a.dest = this.T.pop.destFor(a.lane, this.rng); this.S.replan(a); return; } this.T.halt(a); }
  /** the vehicle is gone or wrecked */
  lost(a: Agent, e: End) { const k = a.task as Task | null; if (!k) return; k.over = true; const i = this.list.indexOf(k); if (i >= 0) this.list.splice(i, 1); k.end(e); a.task = null; }

  // ================================================================= time
  update(dt: number) {
    for (let i = this.fresh.length - 1; i >= 0; i--) { const f = this.fresh[i]; if ((f.t -= dt) < 0 || f.a.mode === Mode.dead) this.fresh.splice(i, 1); }
    for (let i = this.list.length - 1; i >= 0; i--) { const k = this.list[i], a = k.a, v = a.veh; if (!v || v.removed || a.mode === Mode.dead) { this.lost(a, 'lost'); continue; } if (k.crewT > 0 && (k.crewT -= dt) <= 0) this.crew(k); k.wait -= dt; if ((k.t -= dt) > 0) continue; const e = .12 - k.t; k.t = .12; this.tick(k, e); } }
  /** nobody sits at the wheel: an ordinary driver appears (story cars, cars of the city) */
  private crew(k: Task) { const a = k.a, v: any = a.veh; if (!v || k.street || v.seats?.[0] || v.unit !== undefined || v.faction === 'police' || a.kind.role === 'ambulance' || a.kind.role === 'police' || !a.crew || a.crew.length) return; a.crew = null; const C = this.T.people.crew(a); for (let i = C.length - 1; i >= 0; i--) if (C[i].i > 0 || v.seats?.[C[i].i]) C.splice(i, 1); }
  private tick(k: Task, dt: number) {
    const a = k.a, o = k.o, v: any = a.veh; const sp = Math.abs(v.speed ?? a.v), jam = a.why === Why.signal || a.why === Why.leader || a.why === Why.exit || a.why === Why.yield || a.why === Why.order || a.why === Why.ped; if (k.done || o.cruise && a.still < 40 || sp > .8) k.stuck = 0; else if (a.wild || !jam || a.still > 30) k.stuck += dt;
    if (o.chase) this.chase(k, dt); else if (o.flee) this.flee(k, dt); else if (o.follow) this.follow(k, dt); else if (o.route?.length) this.route(k, dt); else if (o.target) this.target(k, dt); else if (o.park) this.park(k); else this.cruiseOn(k); k.eta = k.dist / Math.max(4, Math.min(a.v0 || 10, 6 + a.v)); }

  // ================================================================= planning on the lanes
  /** the first lane of the path that may still be changed */
  private from(a: Agent): { i: number; l: number; s: number } { const g = this.g; let i = a.cur; for (const q of a.claims) { if (q.go <= q.in) break; for (let k = i + 1; k < a.segs.length; k++) if (a.segs[k].l === q.dst && a.segs[k].a >= q.out - .5) { i = k; break; } } while (g.kind[a.segs[i].l] === 1 && i < a.segs.length - 1) i++; const l = a.segs[i].l; return { i, l, s: i === a.cur ? Math.min(g.len[l], a.S - a.segs[i].o + (g.kind[l] ? 0 : Math.min(a.v * a.v / 7, 25))) : 0 }; }
  /** path to one of the goals; false = there is none */
  private plan(k: Task, goals: Goal[]): boolean {
    const a = k.a, g = this.g, N = this.T.nav; k.planT = this.S.time; if (a.free) return false; this.stat.plans++; if (!goals.length) { k.fail++; this.stat.fails++; return false; } const f = this.from(a); if (g.kind[f.l] === 1) return false; const r = N.router.find(f.l, f.s, goals, { mode: a.wild || a.kind.role === 'bus' ? ROUTE_WILD : ROUTE_CAR, max: 2400 }); if (!r) { k.fail++; this.stat.fails++; return false; } k.fail = 0; this.use(k, f.i, r.lanes, r.s1); k.last = r; return true; }
  private use(k: Task, i: number, lanes: number[], s1: number) { const a = k.a, g = this.g; a.route = lanes.filter(l => g.kind[l] === 1); a.ri = 0; a.dest = -1; a.avoid = -1; a.last = lanes[lanes.length - 1]; this.S.replan(a, i); if (!a.route) a.route = []; const D: number[] = new Array(lanes.length); D[lanes.length - 1] = s1; for (let q = lanes.length - 2; q >= 0; q--) { const l = lanes[q], m = lanes[q + 1]; D[q] = g.road[l] >= 0 && g.road[l] === g.road[m] ? D[q + 1] : g.len[l] + D[q + 1]; } k.R = lanes; k.D = D; k.ri = 0; }
  /** metres left on the planned path, −1 = I am not on it any more */
  private rest(k: Task): number { const a = k.a, g = this.g, R = k.R, l = a.lane, r = g.road[l]; for (let i = k.ri; i < R.length; i++) if (R[i] === l || (r >= 0 && g.road[R[i]] === r)) { k.ri = i; while (k.ri < R.length - 1 && r >= 0 && g.road[R[k.ri + 1]] === r) k.ri++; const s = a.S - a.segs[a.cur].o; return k.D[k.ri] - (r >= 0 ? g.across(l, s, R[k.ri]) : s); } return -1; }
  /** goes to p and stops there */
  private to(k: Task, p: V3Like, moving: boolean, dt: number) {
    const a = k.a, t = this.S.time, st = k.o.stopDist ?? (a.wild ? 6 : 0); void dt;
    if (k.done && !moving) return;
    let L = k.R.length ? this.rest(k) : -1;
    const off = Math.hypot(p[0] - k.gx, p[2] - k.gz), moved = off > (moving ? 9 : 2), elapsed = t - k.planT;
    // The closest safe kerb can be several metres beyond the map pin.
    // Once on that last street, measure to the booked stop. A negative
    // distance to the pin would otherwise send the driver round again.
    const last = k.R[k.ri], road = this.g.road[a.lane];
    const pullingIn = !moved && a.pull && a.stopWhy === 'task' && a.stopAt < 1e8 &&
      k.ri === k.R.length - 1 && (a.lane === last || (road >= 0 && this.g.road[last] === road));
    if (pullingIn) L = Math.max(0, a.stopAt - a.S) + st;
    else if ((moved && elapsed > (moving ? 1.3 : k.fail * .5)) || (L < 0 && elapsed > .6 + k.fail) || (a.route === null && elapsed > .5)) {
      if (off > 2) { this.go(a); k.done = false; }
      const goals = this.goals(k, p);
      if (this.plan(k, goals)) {
        k.gx = p[0]; k.gz = p[2]; L = this.rest(k);
        if (a.stopWhy === 'task') this.go(a);
      } else if (k.fail > 6) {
        // There is no street within the map's search radius, even after
        // retrying. Explicit off-road orders already use free steering.
        if (!goals.length) this.stop(k, 'lost');
        else this.straight(k, p);
        return;
      } else if (moved) L = -1;
    } else if (moved) L = -1;
    const air = Math.hypot(p[0] - a.x, p[2] - a.z); k.dist = L >= 0 ? L : air * 1.3; if (L < 0 || a.stopWhy === 'leave') return; const left = L - st; if (a.stopAt > 1e8) { if (left < Math.max(40, a.v * a.v / 2.2 + 12)) this.arrive(k, Math.max(left, 0)); } else if (a.stopWhy === 'task' && !a.pull) a.stopAt = Math.max(a.S + (a.v > 1 ? a.v * a.v / 13 : 0), a.S + Math.max(0, left)); if (a.stopWhy === 'task' && a.v < .25 && (a.stopAt - a.S < 2.4 || left < 1.5) && !k.done) { a.ind = a.wild ? 0 : 2; k.end('arrived'); } else if (a.wild && a.still > 2.5 && left < 22 && !k.done && a.block) { a.stopAt = a.S; a.stopWhy = 'task'; k.end('arrived'); } }
  private arrive(k: Task, left: number) { const a = k.a, B = this.T.behave, St = a.S + left; if (!a.wild) { if (left > a.v * a.v / 4 + 6) for (const o of NEAR) { if (left + o < a.v * a.v / 4 + 6) continue; if (B.canStop(a, St + o, true) && B.stop(a, St + o, 'task', 1e9)) return; } if (left > a.v * a.v / 4.4 + 5) return; /* no room at the kerb: he stops in his lane */ } a.stopAt = St; a.stopWhy = 'task'; a.stopFor = 1e9; }
  /** lanes from which p can be reached; ordinary drivers stop at the right-hand kerb */
  private goals(k: Task, p: V3Like): Goal[] {
    // A closure can cover every candidate on the destination street.
    // Give the router a chance to find a nearby open street before leaving
    // the lane network. Keep normal pickups confined to the closest kerb.
    const wide = 4 + Math.min(4, k.fail) * 12;
    return k.a.wild ? this.T.nav.ends(p, undefined, wide) : this.kerbGoals(p, wide, k.a.ride?.state === 'coming');
  }
  kerbGoals(p: V3Like, wide = 4, pickup = true): Goal[] {
    const g = this.g, L = this.T.nav.ends(p, undefined, wide);
    const o = L.filter(x => g.road[x.l] >= 0 && x.l === g.r0[g.road[x.l]] + g.rn[g.road[x.l]] - 1);
    const ends = o.length ? o : L;
    if (!pickup || ends.length < 2) return ends;
    // A shorter drive to a parallel avenue or a bridge can strand the
    // passenger across several lanes. Dispatch and arrival must consider
    // the same nearby kerbs. A failed route widens the search on retry.
    const walk = ends.map(q => g.project(q.l, p[0], p[2]).d);
    const limit = Math.min(...walk) + wide;
    return ends.filter((_, i) => walk[i] <= limit);
  }
  /** no road leads there: the last bit without lanes */
  private straight(k: Task, p: V3Like) { const a = k.a; this.off(a); const h = this.T.free.hunt(a), G = h.goal; G.x = p[0]; G.y = p[1]; G.z = p[2]; G.v = 0; G.stop = Math.max(2.5, k.o.stopDist ?? 3); G.ent = null; G.vmax = Math.min(k.o.speed ?? 99, a.wild ? 18 : 8); k.dist = h.dist < 1e9 ? h.dist : flat(a.pos, p); if (h.there && a.v < .4 && !k.done && flat(a.pos, p) < G.stop + a.L + 2) k.end('arrived'); }

  // ================================================================= the orders one by one
  private target(k: Task, dt: number) { const a = k.a, o = k.o, p = at(o.target!), mv = !!(o.target as Entity).pos; if (o.offroad || a.free) { this.straight(k, p); return; } this.to(k, p, mv, dt); }
  private route(k: Task, dt: number) {
    const a = k.a, o = k.o, P = o.route!, n = P.length, S = this.S, t = S.time; if (o.offroad) { const p = at(P[k.leg % n]); this.straight(k, p); const h = this.T.free.hunt(a), last = !o.loop && k.leg >= n - 1; if (!last) { h.goal.stop = -1; h.goal.v = 9; if (flat(p, a.pos) < 9 + a.v * .4) k.leg++; } return; }
    while (k.leg < n - 1 + (o.loop ? 1e9 : 0) && flat(at(P[k.leg % n]), a.pos) < 11 + a.v * .5) k.leg++; if (!o.loop && k.leg >= n - 1) { this.to(k, at(P[n - 1]), false, dt); return; }
    // several points at once: nobody brakes for a point he only passes
    const L = k.R.length ? this.rest(k) : -1; k.dist = Math.max(0, L); if (L < 0 || (L < 260 && t - k.planT > 1) || a.route === null) { if (t - k.planT < .7) return; k.planT = t; const f = this.from(a), g = this.g; if (g.kind[f.l] === 1) return; const R = this.T.nav.router; let l = f.l, s = f.s, all: number[] = [], len = 0, s1 = 0, i = k.leg; for (let m = 0; m < Math.min(n + 2, 14) && len < 700; m++, i++) { if (!o.loop && i >= n) break; const p = at(P[i % n]), r = R.find(l, s, this.T.nav.ends(p, undefined, 0), { mode: ROUTE_WILD, max: 1500 }); if (!r) { if (o.loop || i < n - 1) continue; break; } if (all.length) all.pop(); all = all.concat(r.lanes); len += r.length; l = r.goal; s = Math.min(g.len[l] - .1, r.s1 + .5); s1 = r.s1; } if (all.length) this.use(k, f.i, all, s1); else k.fail++; } }
  private follow(k: Task, dt: number) {
    const a = k.a, o = k.o, e: any = o.follow!, S = this.S, B = this.T.behave; if (!e || e.removed) { this.stop(k, 'lost'); return; } const p = e.pos, ev = Math.hypot(e.vel?.[0] ?? 0, e.vel?.[2] ?? 0), air = flat(p, a.pos), gap = air - (o.dist ?? 12) - a.hl - 2, L = k.R.length ? this.rest(k) : -1; k.dist = L >= 0 ? L : air;
    if ((Math.hypot(p[0] - k.gx, p[2] - k.gz) > 10 && S.time - k.planT > 1.1) || (L < 0 && S.time - k.planT > .8)) { if (this.plan(k, this.T.nav.ends(p, e.yaw ?? undefined, 0))) { k.gx = p[0]; k.gz = p[2]; } }
    a.speedCap = Math.min(o.speed ?? 99, Math.max(0, ev + gap * .32)); a.vfMul = gap > 25 ? 1.8 : gap > 8 ? 1.35 : 1.15; a.cfMul = gap > 25 ? 1.3 : 1.05; a.wild = o.style === 'race' || o.style === 'code3' || gap > (a.wild ? 12 : 22) && o.style !== 'calm'; /* does not lose him at a red light */ if (ev > 1.2 || gap > 9) { k.lostT = 0; this.go(a); return; } /* the one in front has stopped: to the kerb as well, else behind him */ if (gap > 6 || a.stopAt < 1e8) return; k.lostT += dt; if (k.lostT > 2.2 && !a.wild && B.canStop(a, a.S + 7, true)) B.stop(a, a.S + 7, 'task', 1e9); else if (gap < 1) { a.stopAt = a.S + a.v * a.v / 4 + .2; a.stopWhy = 'task'; a.stopFor = 1e9; } }
  private cruise(k: Task) { const a = k.a; if (a.free) this.lanes(a); a.route = null; a.last = -1; a.dest = this.T.pop.destFor(a.lane, this.rng); this.S.replan(a); k.R.length = 0; }
  private cruiseOn(k: Task) { const a = k.a, f = a.dest >= 0 ? this.S.host.field?.(a.dest) : null; if (a.dest < 0 || !f || f[a.lane] < 120 || f[a.lane] > 65000) { a.dest = this.T.pop.destFor(a.lane, this.rng); } k.dist = 0; }
  private park(k: Task) { const a = k.a; if (k.done) return; if (this.T.parker.order(a, null)) { if (a.mode === Mode.parked) k.end('arrived'); return; } this.to(k, k.gx < 1e8 ? [k.gx, a.y, k.gz] : [a.x + a.tx * 40, a.y, a.z + a.tz * 40], false, .1); }
  /** gets away from somebody */
  private flee(k: Task, dt: number) {
    const a = k.a, S = this.S, f = at(k.o.flee!), t = S.time, d = flat(f, a.pos); void dt;
    const L = k.R.length ? this.rest(k) : -1;
    k.dist = Math.max(0, L);
    const ahead = (f[0] - a.x) * a.tx + (f[2] - a.z) * a.tz;
    const near = ahead > 0 && d < 45 && d < k.pursuer - .2;
    if (near) k.evading = true;
    if (d > 130) k.evading = false;
    // A one-way street can force us towards a pursuer. Once clear of
    // the turn, keep that escape heading instead of turning back towards
    // the old destination on the other side of the pursuer.
    const clear = k.evading && ahead < -.8 * d && d > 15 && t - k.planT > 1.5;
    k.pursuer = d;
    if (a.free) { const h = this.T.free.hunt(a); if (k.stuck < .1 && a.v > 6 && t - k.lostT > 5) this.lanes(a); else { const q = this.away(a, f, 260); h.goal.x = h.goal.rx = q[0]; h.goal.y = h.goal.ry = q[1]; h.goal.z = h.goal.rz = q[2]; h.goal.v = 14; h.goal.stop = -1; h.goal.vmax = 22; h.goal.ent = null; } return; }
    if (k.stuck > 2.2 && a.dist < 160) { k.lostT = t; this.off(a); return; }
    if (L < 0 && t - k.planT > .6 || L >= 0 && L < 160 && t - k.planT > 1.5 || near && t - k.planT > 3 || clear) {
      if (clear) k.evading = false;
      for (let i = 0; i < 4; i++) {
        const q = clear && i === 0 ? this.away(a, f, 700, true) : this.away(a, f, 750 + i * 60);
        const G = this.T.nav.ends(q as any, undefined, 30);
        if (!G.length || !this.plan(k, G)) continue;
        const P = k.R;
        let bad = false;
        for (let m = 0, s = 0; m < P.length && s < 90; s += this.g.len[P[m]], m++) {
          const e = this.g.off[P[m] + 1] * 3 - 3, x = this.g.pt[e], z = this.g.pt[e + 2];
          if (Math.hypot(x - f[0], z - f[2]) < Math.min(14, d * .5)) { bad = true; break; }
        }
        if (!bad) break;
      }
    }
  }
  private away(a: Agent, f: V3Like, r: number, straight = false): number[] { const w = straight ? Math.atan2(a.tx, a.tz) : Math.atan2(a.x - f[0], a.z - f[2]) + this.rng.range(-.9, .9), x = clamp(a.x + Math.sin(w) * r, -2600, 3400), z = clamp(a.z + Math.cos(w) * r, -2300, 1500); return [x, a.y, z]; }

  // ================================================================= chase
  private chase(k: Task, dt: number) {
    const a = k.a, o = k.o, e: any = o.chase!, S = this.S, t = S.time; if (!e || e.removed) { this.stop(k, 'lost'); return; } this.go(a); const p = e.pos, ev = e.vel ?? [0, 0, 0], es = Math.hypot(ev[0], ev[2]), d = flat(p, a.pos); k.dist = d;
    // On a straight road a patrol can pick up a moving vehicle earlier.
    // Crossing traffic, other streets and foot chases keep the short range.
    const dx = p[0] - a.x, dz = p[2] - a.z;
    const aligned = !!e.spec && es > 4 && a.tx * ev[0] + a.tz * ev[2] > es * .96 &&
      dx * a.tx + dz * a.tz > 0 && Math.abs(dx * a.tz - dz * a.tx) < 6.5;
    const near = d < (aligned ? Math.min(105, 62 + es * 3) : 62) && Math.abs(p[1] - a.y) < 7 && a.dist < 210;
    // Evaluate a moving lead in seconds of travel. Keep the existing
    // maximum response and the existing vehicle speed cap.
    const far = es > 6 && e.spec ? clamp((d - 30) / Math.max(80, es * 5), 0, 1) : clamp((d - 60) / 160, 0, 1);
    const st = STY[o.style ?? 'code3'] ?? STY.code3;
    a.vfMul = st.vf * (1 + .35 * far); a.cfMul = st.cf * (1 + .2 * far);
    if (!a.free) { if (near && (d < 26 || this.sees(a, p))) { this.off(a); } else { const L = k.R.length ? this.rest(k) : -1; if ((Math.hypot(p[0] - k.gx, p[2] - k.gz) > 14 && t - k.planT > 1.2) || (L < 0 && t - k.planT > .7)) { const q = es > 4 ? [p[0] + ev[0] * 1.5, p[1], p[2] + ev[2] * 1.5] : p; if (this.plan(k, this.T.nav.ends(q as any, undefined, 6))) { k.gx = p[0]; k.gz = p[2]; } } return; } }
    if (d > 130 || a.dist > 260) { k.lostT += dt; if (k.lostT > 2.5) { k.lostT = 0; this.lanes(a); return; } } else k.lostT = 0;
    // where do I want to be?
    const h = this.T.free.hunt(a), G = h.goal, hx = es > 1.5 ? ev[0] / es : a.tx, hz = es > 1.5 ? ev[2] / es : a.tz, rx = -hz, rz = hx, top = 42, own = Math.max(4, a.v), lead = clamp(d / (own + 6), 0, 1.3), px = p[0] + ev[0] * lead, pz = p[2] + ev[2] * lead, fw = (a.cx - p[0]) * hx + (a.cz - p[2]) * hz, sd = (a.cx - p[0]) * rx + (a.cz - p[2]) * rz; let x = px, z = pz, v = es + 4, stop = -1, ent: any = null, vm = Math.min(o.speed ?? 99, top); const foot = !e.spec; let tac: Tactic = es < 2.2 ? 'follow' : o.tactic ?? 'follow', row = this.order(k, e, tac === 'block' ? -fw : d); /* one blocks or rams at a time, two go alongside, the others stay behind him in a row */ if (tac === 'box' ? row > 1 : row > 0 && (tac === 'block' || tac === 'ram')) { row -= tac === 'box' ? 2 : 1; tac = 'follow'; }
    switch (tac) {
      case 'follow': { const back = (foot ? 7 : 5.5 + es * .32) + row * (7.5 + es * .25), w = row ? k.side * 1.1 : 0; x = px - hx * back + rx * w; z = pz - hz * back + rz * w; if (es < 2.2) { x = p[0]; z = p[2]; stop = foot ? 8 : 4.6 + a.hl + (k.a.id % 3) * 1.6; v = 0; } else { v = es + (d - back - a.hl) * .5; vm = Math.min(vm, Math.max(3, es + (d - back - a.hl) * .55)); } break; }
      case 'box': { const s = (Math.abs(sd) > .6 ? Math.sign(sd) : k.side) * 2.5; if (fw > -2.5) { x = px + rx * s * .72 + hx * (7 + es * .5); z = pz + rz * s * .72 + hz * (7 + es * .5); vm = Math.min(vm, es + (fw > 3.5 ? -1.5 : 3)); ent = Math.abs(sd) < 2.6 ? e : null; } else { x = px + rx * s + hx * 3; z = pz + rz * s + hz * 3; vm = es + 8; } break; }
      case 'ram': { x = px - hx * 1.6 + rx * k.side * .7; z = pz - hz * 1.6 + rz * k.side * .7; v = es + 6; ent = e; vm = es + 9; if (d < 7 && a.v > es + 3) k.wait = 1.6; if (k.wait > 0 && fw < -3) { x = px - hx * 11; z = pz - hz * 11; vm = es + 1; ent = null; } break; }
      case 'block': { if (fw > 9 + es * .5 && Math.abs(sd) < 7) { x = a.cx + hx * 3 - rx * Math.sign(sd || k.side) * 5; z = a.cz + hz * 3 - rz * Math.sign(sd || k.side) * 5; stop = 1; v = 0; vm = 7; } else { const s = (Math.abs(sd) > .6 ? Math.sign(sd) : k.side) * 3.1; x = px + hx * (15 + es * .8) + rx * s * (fw > 5 ? .2 : 1); z = pz + hz * (15 + es * .8) + rz * s * (fw > 5 ? .2 : 1); vm = es + 10; } break; }
      case 'intercept': { const T = Math.min(2.6, d / 16); x = p[0] + ev[0] * T; z = p[2] + ev[2] * T; v = es + 5; if (fw > 4 && d < 22) { stop = 3; v = 0; } break; }
    } G.x = x; G.y = p[1]; G.z = z; G.v = Math.max(0, v); G.stop = stop; G.ent = ent; G.vmax = Math.max(2, vm); G.rx = p[0]; G.ry = p[1]; G.rz = p[2]; if (h.idle > 6 && k.stuck < h.idle) k.stuck = h.idle; }
  /** place of k among everybody after the same e, nearest (or furthest ahead) first; places only change when somebody is clearly better */
  private order(k: Task, e: any, score: number): number { k.score = score; let r = 0; for (const q of this.list) if (q !== k && q.o.chase === e && !q.over && q.a.free && q.score !== undefined) { const m = q.score, b = q.rank < k.rank ? 5 : q.rank > k.rank ? -5 : 0; if (m - b < score || m - b === score && q.a.id < k.a.id) { r++; if (r === 1) k.side = -q.side; } } return k.rank = r; }
  private sees(a: Agent, p: V3Like): boolean { const ph = this.T.ctx.physics; if (!ph) return true; const o = [a.x, a.y + 1.1, a.z], d = [p[0] - o[0], p[1] + 1.1 - o[1], p[2] - o[2]], l = Math.hypot(d[0], d[1], d[2]); if (l < 4) return true; d[0] /= l; d[1] /= l; d[2] /= l; return !ph.raycast(o, d, l - 2, LAYER.world); }
  /** leaves the lanes: physics and free steering from now on */
  off(a: Agent) { if (a.free) return; a.free = true; a.stopAt = Infinity; a.stopWhy = ''; a.pull = 0; this.S.unlane(a); this.T.drivers.take(a, 'free'); a.hunt = null; const h = this.T.free.hunt(a); h.back = -1; }
  /** back into the street network */
  lanes(a: Agent) { if (!a.free) return; a.free = false; if (a.pilot) { a.pilot.begin(this.S.time, Math.max(0, a.v), 'lanes'); if (!this.T.drivers.relocate(a, a.pilot)) { a.free = true; return; } } if (a.task) (a.task as Task).planT = -9; }

  // ================================================================= vehicles that appear on a street
  /** a vehicle on a real lane, driving distance minRoad…maxRoad from `near`, out of sight, on its way there; stands still until it gets an order */
  spawnOnRoad(id: string, near: V3Like, o: { minRoad?: number; maxRoad?: number; hidden?: boolean; pickup?: boolean; paint?: any; variant?: string; seed?: number; facing?: boolean; plate?: string } = {}): Vehicle | null {
    const T = this.T, S = this.S, g = this.g; if (!T.ok || !T.ctx.vehicles) return null; const V: any = T.ctx.vehicles, min = o.minRoad ?? 120, max = Math.max(min + 60, o.maxRoad ?? 420), kind = kindOf(id, this.roleOf(id), V.specs.get(id)), eye = T.bridge.eye, G = o.pickup ? this.kerbGoals(near) : T.nav.ends(near, undefined, 12); if (!G.length) return null; const all = g.around(near[0], near[2], max), P: { l: number; s: number; w: number }[] = [];
    // A taxi must approach the kerb in a legal direction. On divided roads
    // a car on the opposite side can be over a kilometre away by road.
    if (o.pickup) for (const goal of G) {
      const l = goal.l, s = goal.s - min;
      if (s < kind.l + 2 || g.kind[l] || g.flags[l] & (LF.bus | LF.private | LF.aisle | LF.tunnel | LF.shared | LF.edge | LF.ring) || S.closed.has(l) || S.narrow[l] || !S.fits(l, s, kind.l, 5)) continue;
      const p = g.point(l, s, PT);
      if (Math.hypot(p.x - eye.x, p.z - eye.z) < 38 || T.pop.visible(eye, p.x, p.y, p.z)) continue;
      P.push({ l, s, w: goal.c ?? 0 });
    }
    for (let t = 0; t < 260 && P.length < 26 && all.length; t++) { const l = all[this.rng.int(0, all.length - 1)]; if (g.kind[l] || g.flags[l] & (LF.bus | LF.private | LF.aisle | LF.tunnel | LF.shared | LF.edge | LF.ring) || g.cls[l] < RC.living || g.len[l] < kind.l + 10 || S.closed.has(l) || S.narrow[l]) continue; const s = this.rng.range(kind.l + 2, g.len[l] - 5), p = g.point(l, s, PT), d = Math.hypot(p.x - near[0], p.z - near[2]); if (d < min * .5 || d > max) continue; if (!S.fits(l, s, kind.l, 5)) continue; const vis = Math.hypot(p.x - eye.x, p.z - eye.z) < 38 ? 3 : T.pop.visible(eye, p.x, p.y, p.z) ? 1 : 0; if (vis === 3 || vis && o.hidden !== false && P.length < 14 && t < 200) continue; P.push({ l, s, w: vis * 900 + Math.abs(d - (min + max) * .42) }); }
    P.sort((a, b) => a.w - b.w); let pick: { l: number; s: number } | null = null, bd = 1e9; for (let i = 0; i < Math.min(P.length, 9); i++) { const c = P[i], r = T.nav.router.find(c.l, c.s, G, { mode: o.pickup ? ROUTE_CAR : ROUTE_WILD, max: 400 }); if (!r) continue; const e = (r.length < min ? (min - r.length) * 2 : r.length > max * 1.25 ? r.length - max * 1.25 : 0) + c.w * .05; const score = o.pickup ? e + r.length : e;
      if (score < bd) { bd = score; pick = c; }
      if (o.pickup ? bd < min + 10 : e < 25) break; } if (!pick) { this.stat.fails++; return null; }
    const a = S.add(kind, pick.l, pick.s, { v: 0, near: true, gap: 3, seed: o.seed }); if (!a) return null; T.born(a); if (o.seed !== undefined) a.vseed = o.seed >>> 0; a.paint = o.paint ?? null; a.variant = o.variant; a.plate = o.plate ?? ''; a.keep = true; a.own = false; a.crew = []; a.fare = -1; a.stopAt = a.S; a.stopWhy = 'task'; a.stopFor = 1e9; a.dist = Math.hypot(a.x - eye.x, a.z - eye.z); const v = T.bridge.embody(a); if (!v) { S.remove(a, 'no vehicle'); return null; } this.fresh.push({ a, t: 20 }); this.stat.spawns++; return v; }
  private roleOf(id: string): Role { return /police/.test(id) ? 'police' : /taxi/.test(id) ? 'taxi' : id === 'ambulance' ? 'ambulance' : /truck/.test(id) ? 'truck' : /bus/.test(id) ? 'bus' : /moto/.test(id) ? 'moto' : /bicycle/.test(id) ? 'bike' : 'private'; }

  // ================================================================= closed streets
  /** no traffic into this area until remove() is called */
  block(q: { x?: number; z?: number; r?: number; poly?: number[][]; lane?: number; /** only my own drivers keep away, routes of others still lead through */ soft?: boolean }): { remove(): void; lanes: number[] } {
    const T = this.T, g = this.g, L: number[] = []; if (!T.ok) { let gone = false, h: any = null; void T.ready.then(() => { if (!gone) h = this.block(q); }); return { lanes: L, remove() { gone = true; h?.remove(); } }; }
    if (q.lane !== undefined) L.push(q.lane); else { const P = q.poly, cx = P ? P.reduce((s, p) => s + p[0], 0) / P.length : q.x ?? 0, cz = P ? P.reduce((s, p) => s + p[1], 0) / P.length : q.z ?? 0, R = P ? Math.max(...P.map(p => Math.hypot(p[0] - cx, p[1] - cz))) : q.r ?? 10; for (const l of g.around(cx, cz, R)) { if (g.kind[l]) continue; const n = g.project(l, cx, cz); let hit = n.d < (P ? 1e9 : R); if (hit && P) { hit = false; for (let s = 0; s <= g.len[l] && !hit; s += 3) { const p = g.point(l, s, PT); hit = inside(P, p.x, p.z); } } if (hit) L.push(l); } }
    for (const l of L) { const n = (this.closedN.get(l) ?? 0) + 1; this.closedN.set(l, n); if (n === 1) { this.S.closed.add(l); } } if (!q.soft) T.nav.close(L); const z = q.lane !== undefined ? null : { x: q.x ?? 0, z: q.z ?? 0, r: (q.r ?? 10) + 12 }; if (z) T.pop.quiet.push(z); const me = { lanes: L, q }; this.blocks.add(me); for (const a of this.S.agents) { if (a.task || a.line || a.mode !== Mode.drive) continue; a.avoid = -1; if (a.segs.some((q, i) => i > a.cur && this.S.closed.has(q.l))) { a.route = null; this.S.replan(a); } } let gone = false;
    return { lanes: L, remove: () => { if (gone) return; gone = true; this.blocks.delete(me); const free: number[] = []; for (const l of L) { const n = (this.closedN.get(l) ?? 1) - 1; if (n > 0) this.closedN.set(l, n); else { this.closedN.delete(l); this.S.closed.delete(l); free.push(l); } } if (!q.soft) T.nav.close(free, false); if (z) T.pop.quiet.splice(T.pop.quiet.indexOf(z), 1); } }; }
}
const PT = new LanePoint(), NEAR = [0, -5, 5, -10, 10, -15];
function inside(P: number[][], x: number, z: number): boolean { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const a = P[i], b = P[j]; if ((a[1] > z) !== (b[1] > z) && x < (b[0] - a[0]) * (z - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; }
