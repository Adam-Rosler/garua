// Plays the game through the same keys as a person: walks real streets, uses doors and stairs, drives. For tests, demos and the attract mode.
import type { V3Like, Vehicle } from '../core/types';
import { clamp, sat, wrapAngle } from '../core/math';
import { LAYER } from '../core/types';
import { Trip } from './chauffeur';
import { RoomSearch } from './rooms';
import { SpringAngle } from './util';
import type { Player } from './player';
export interface BotResult { ok: boolean; why: string; time: number; dist: number; /** times it had to free itself */ stuck: number; /** longest time without progress, s */ maxStuck: number; end: number[] }
interface Job { kind: 'walk' | 'drive'; pts: number[][]; i: number; run: boolean; t: number; timeout: number; dist: number; stuck: number; maxStuck: number; still: number; best: number; free: number; side: number; last: number[]; res: (r: BotResult) => void; stop: number; trip?: Trip; replan?: () => number[][] | null; plans: number; until?: () => boolean; tries: number; trail: number[][]; /** a way round is being looked for */ wait: boolean; rounds: number; /** seconds until the route ahead is looked at again */ eyes: number }
export class Bot {
  job: Job | null = null; log: string[] = []; 
  constructor(private P: Player) { }
  get active() { return !!this.job || !!this.search; }
  private gen = 0;
  stop(why = 'stopped') { this.gen++; this.halt(why); }
  private halt(why: string) { const j = this.job, q = this.search; this.release(); this.job = null; this.search = null; q?.res(null); if (j) j.res(this.result(j, false, why)); }
  private result(j: Job, ok: boolean, why: string): BotResult { return { ok, why, time: +j.t.toFixed(1), dist: +j.dist.toFixed(1), stuck: j.stuck, maxStuck: +j.maxStuck.toFixed(2), end: this.P.p.map(v => +v.toFixed(2)) }; }
  private no(why: string): BotResult { return { ok: false, why, time: 0, dist: 0, stuck: 0, maxStuck: 0, end: this.P.p.map(v => +v.toFixed(2)) }; }
  private sum(a: BotResult | null, r: BotResult): BotResult { return a ? { ...r, time: +(a.time + r.time).toFixed(1), dist: +(a.dist + r.dist).toFixed(1), stuck: a.stuck + r.stuck, maxStuck: Math.max(a.maxStuck, r.maxStuck) } : r; }
  private release() { const s = this.P.ctx.input.synthetic; for (const k of ['fwd', 'back', 'left', 'right', 'sprint', 'jump', 'handbrake', 'use', 'enter', 'crouch', 'horn', 'melee']) delete s[k]; }
  private run(j: Partial<Job> & { kind: Job['kind']; pts: number[][] }): Promise<BotResult> { this.halt('replaced'); return new Promise(res => { this.job = { i: 0, run: false, t: 0, timeout: 1e9, dist: 0, stuck: 0, maxStuck: 0, still: 0, best: 1e9, free: 0, side: 1, last: [...this.P.p], stop: .7, speed: 0, plans: 0, tries: 0, trail: [[...this.P.p]], wait: false, rounds: 0, eyes: 0, ...j, res } as Job; }); }
  private feet(pts: V3Like[], o: { run?: boolean; timeout?: number; stop?: number } = {}) { return this.run({ kind: 'walk', pts: pts.map(p => Array.from(p as number[])), run: !!o.run, timeout: o.timeout ?? 60 + this.length(pts) * 1.2, stop: o.stop ?? .7 }); }
  private length(p: V3Like[]) { let l = 0; for (let i = 1; i < p.length; i++) l += Math.hypot(p[i][0] - p[i - 1][0], p[i][2] - p[i - 1][2]); return l; }
  // ---- commands; each one replaces what the bot was doing
  /** follow these points on foot */
  path(pts: V3Like[], o: { run?: boolean; timeout?: number; stop?: number } = {}) { this.stop('replaced'); return this.feet(pts, o); }
  /** anywhere a person can walk: out of a room through its door, along the pavements, in at another door, to a place inside */
  walkTo(x: number, z: number, o: { run?: boolean; timeout?: number; y?: number; stop?: number } = {}): Promise<BotResult> { this.stop('replaced'); return this.go(x, z, o, this.gen); }
  /** through the front door of a building and a few metres in */
  enter(bldg: string, o: { run?: boolean; /** take the door closest to this place */ near?: ArrayLike<number> } = {}): Promise<BotResult> { this.stop('replaced'); return this.come(bldg, o, this.gen); }
  /** along the lanes to a place */
  async driveTo(x: number, z: number, o: { speed?: number; timeout?: number; stop?: number } = {}): Promise<BotResult> { this.stop('replaced'); const P = this.P, v = P.vehicle; if (!v || P.state !== P.ride || P.ride.seat !== 0) return this.no('not driving'); const t = new Trip(P, [x, P.ctx.world?.groundY?.(x, z) ?? P.p[1], z], o.speed ?? 13, o.stop ?? 5, this.shut, this.log, (k, n) => this.key(k, n)); if (!t.plan(v)) return this.no('no way'); return this.run({ kind: 'drive', pts: t.pts, trip: t, timeout: o.timeout ?? 90 + t.length * .5, stop: o.stop ?? 5 }); }
  /** walk to a vehicle and get in */
  async take(v: Vehicle, seat = 0): Promise<boolean> { this.stop('replaced'); await this.P.ride.enter(v, seat); return this.P.vehicle === v; }

  private room(p: ArrayLike<number>) { return (this.P.ctx.interiors as any)?.at?.([p[0], (p[1] as number) + .9, p[2]]) ?? null; }
  private async go(x: number, z: number, o: { run?: boolean; timeout?: number; y?: number; stop?: number }, g: number): Promise<BotResult> {
    const P = this.P; if (P.state === P.ride) await P.ride.leave(); const stop = o.stop ?? .8, goal = [x, o.y ?? NaN, z], off = () => g !== this.gen; let sum: BotResult | null = null;
    const here = this.room(P.p); if (goal[1] !== goal[1]) { const h = P.ctx.world?.groundY?.(x, z) ?? P.p[1]; goal[1] = here && this.room([x, P.p[1], z])?.bldg === here.bldg ? P.p[1] : h; } const there = this.room(goal);
    if (here && (here.bldg === there?.bldg || Math.hypot(x - P.p[0], z - P.p[2]) < 14)) { const r = await this.rooms(goal, stop); if (off()) return this.no('replaced'); if (r) return this.feet(r, { run: o.run, timeout: o.timeout, stop }); }
    if (here && here.bldg !== there?.bldg) { const d = (e: any) => Math.hypot(e.pos[0] - P.p[0], e.pos[2] - P.p[2]), E: any[] = ((await (P.ctx.buildings as any)?.entrances?.(here.bldg)) ?? []).filter((e: any) => e.kind !== 'garage' && e.kind !== 'gate' && Math.abs(e.pos[1] - P.p[1]) < 14).sort((a: any, b: any) => d(a) - d(b)); for (const e of E.slice(0, 4)) { if (off()) return this.no('replaced'); const r = await this.rooms(e.pos, .45); if (off()) return this.no('replaced'); if (!r) continue; r.push([e.pos[0] - Math.sin(e.yaw) * .5, e.pos[1], e.pos[2] - Math.cos(e.yaw) * .5]); sum = this.sum(sum, await this.feet(r, { run: o.run, stop: .5 })); if (!sum.ok) return sum; break; } }
    if (there && there.bldg !== this.room(P.p)?.bldg) { sum = this.sum(sum, await this.come(there.bldg, { run: o.run, near: goal }, g)); if (!sum.ok || off()) return sum; const r = await this.rooms(goal, stop); if (off()) return this.no('replaced'); return r ? this.sum(sum, await this.feet(r, { stop })) : { ...sum, ok: false, why: 'no way inside' }; }
    if (off()) return this.no('replaced'); const N: any = P.ctx.nav, r = N?.walkRoute?.(P.p, goal), pts: number[][] = r?.length ? r.map((q: number[]) => [q[0], q[1], q[2]]) : [goal]; return this.sum(sum, await this.run({ kind: 'walk', pts, run: !!o.run, timeout: o.timeout ?? 40 + this.length([P.p, ...pts]) * 1.3, stop, replan: () => this.around(goal) }));
  }
  private async come(bldg: string, o: { run?: boolean; near?: ArrayLike<number> }, g: number): Promise<BotResult> {
    const P = this.P, B: any = P.ctx.buildings, I: any = P.ctx.interiors, off = () => g !== this.gen, n = o.near, es: any[] = ((await B?.entrances?.(bldg)) ?? []).filter((q: any) => q.kind !== 'gate' && q.kind !== 'garage'), rank = (q: any) => n ? Math.hypot(q.pos[0] - n[0], q.pos[2] - n[2]) + (q.kind === 'back' ? 40 : 0) : q.kind === 'shop' ? 0 : q.kind === 'main' ? 1 : 2; if (off()) return this.no('replaced'); if (!es.length) return this.no(B?.rec?.(bldg) ? 'no door' : 'unknown building');
    es.sort((a, b) => rank(a) - rank(b)); let sum: BotResult | null = null; /* a door that is locked: the next one */
    for (const e of es.slice(0, 3)) {
      const pos: number[] = e.pos, f = [Math.sin(e.yaw), Math.cos(e.yaw)]; sum = this.sum(sum, await this.go(pos[0] - f[0] * .9, pos[2] - f[1] * .9, { run: o.run, stop: .6, y: pos[1] }, g)); if (off()) return this.no('replaced'); if (!sum.ok) { if (sum.why === 'dead') return sum; continue; } await I?.ensure?.(bldg, [0]); if (off()) return this.no('replaced'); if (P.interact.leaves(pos, 1.6).some(d => d.locked)) { sum = { ...sum, ok: false, why: 'door locked' }; continue; }
      const b = await this.run({ kind: 'walk', pts: [[pos[0], pos[1], pos[2]], [pos[0] + f[0] * 2.2, pos[1], pos[2] + f[1] * 2.2]], timeout: 20, stop: .5, until: () => P.inside === bldg && this.job!.i > 0 }); if (off()) return this.no('replaced'); sum = this.sum(sum, b); if (b.ok && (!I || P.inside === bldg)) return sum; if (b.ok) sum = { ...sum, ok: false, why: 'not inside' };
    }
    return sum ?? this.no('no door');
  }
  private search: { s: RoomSearch; res: (p: number[][] | null) => void } | null = null;
  /** way across rooms from here, null = none. Takes a few frames. Its points carry a 1 as fourth number: they stand close to walls, so none may be cut short */
  rooms(to: ArrayLike<number>, reach = .5): Promise<number[][] | null> { this.search?.res(null); return new Promise(res => { this.search = { s: new RoomSearch(this.P, [...this.P.p], [to[0], to[1], to[2]] as number[], reach), res }; }); }
  /** ways that turned out to be walled up: {edge of the walking graph, place} */ readonly walled: { e: number; at: number[] }[] = [];
  /** another way when the graph leads through something solid: the edge we stand on is out, from here back along our own trail until a route exists */
  private around(goal: number[]): number[][] | null {
    const N: any = this.P.ctx.nav, G = N?.ped, j = this.job; if (!N?.walkRoute) return null; if (!G?.nearest || !j) return N.walkRoute(this.P.p, goal) ?? null; const p = this.P.p, g = j.pts[j.i], l = Math.hypot(g[0] - p[0], g[2] - p[2]) || 1, k = Math.min(l, 1.6) / l; const at = [p[0] + (g[0] - p[0]) * k, p[1], p[2] + (g[2] - p[2]) * k], q = G.nearest(at[0], at[2], 4, (e: number) => !this.walled.some(w => w.e === e), p[1]); if (q && !this.walled.some(w => w.e === q.e)) this.walled.push({ e: q.e, at: at.map(v => +v.toFixed(2)) });
    const own = this.walled.map(w => w.e).filter(e => !G.closed.has(e)); for (const e of own) G.closed.add(e); let r: number[][] | null = null, i = j.trail.length - 1; try { for (; i >= 0 && !r; i -= i > j.trail.length - 6 ? 1 : 3) { N.lastWalk = null; r = N.walkRoute(j.trail[i], goal); if (r) break; } } finally { for (const e of own) G.closed.delete(e); N.lastWalk = null; } if (!r) return null; return [...j.trail.slice(Math.max(0, i)).reverse(), ...r];
  }

  frame(dt: number) {
    const q = this.search; if (q && q.s.step(70)) { this.search = null; q.res(q.s.path?.map(p => [p[0], p[1], p[2], 1]) ?? null); }
    const j = this.job, P = this.P; if (!j) return; if (P.vitals.dead) { this.stop('dead'); return; } j.t += dt; const d = Math.hypot(P.p[0] - j.last[0], P.p[2] - j.last[2]); j.dist += d; j.last[0] = P.p[0]; j.last[1] = P.p[1]; j.last[2] = P.p[2]; if (j.t > j.timeout) { this.finish(false, 'timeout'); return; } if (j.until?.()) { this.finish(true, 'ok'); return; } if (!j.trip) { this.walk(j, dt); return; } const why = j.trip.step(dt); j.stuck = j.trip.stuck; j.maxStuck = j.trip.maxStuck; if (why) this.finish(why === 'ok', why);
  }
  private finish(ok: boolean, why: string) { const j = this.job!; this.release(); this.job = null; j.res(this.result(j, ok, why)); }
  private key(k: string, v: number) { const s = this.P.ctx.input.synthetic; if (v > 0) s[k] = v; else delete s[k]; }
  /** point ahead on the way: skips points already passed, cuts nothing off that is not in sight */
  private advance(j: Job, wide: number) { const p = this.P.p; while (j.i < j.pts.length - 1) { const a = j.pts[j.i], b = j.pts[j.i + 1], da = Math.hypot(a[0] - p[0], a[2] - p[2]), reach = a[3] ? Math.min(wide, .34 + Math.min(.3, j.still * .2)) : wide; const bx = b[0] - a[0], bz = b[2] - a[2], l2 = bx * bx + bz * bz, t = l2 > 1e-6 ? ((p[0] - a[0]) * bx + (p[2] - a[2]) * bz) / l2 : 1; if (da < reach || (t > .02 && Math.hypot(a[0] + bx * clamp(t, 0, 1) - p[0], a[2] + bz * clamp(t, 0, 1) - p[2]) < (a[3] ? .4 : reach * 1.4))) { j.i++; j.best = 1e9; } else break; } return j.pts[j.i]; }
  private bias = 0; private eyeT = 0; private view = new SpringAngle();
  /** looks where it goes: the free direction nearest to the wanted one (poles, benches, parked cars, people) */
  private steer(yaw: number, d: number, dt: number): number {
    const P = this.P, ph = P.ctx.physics, p = P.p; if (!ph) return yaw; if ((this.eyeT -= dt) > 0) return yaw + this.bias; this.eyeT = .1; const L = Math.min(d + .1, clamp(.75 + P.foot.sp * .45, .8, 2.3)), me = P.char?.body ?? 0;
    const free = (a: number) => { const u = [Math.sin(a), 0, Math.cos(a)]; let m = L; for (const h of [.5, 1.2]) { const q = ph.sphereCast([p[0], p[1] + h, p[2]], u, L, .25, LAYER.world | LAYER.vehicle | LAYER.dynamic | LAYER.glass, me); if (!q || q.dist >= m) continue; if (q.normal[1] > .55) continue; if (h < 1 && q.dist > .02) { /* kerbs, steps, ramps */ const x = q.point[0] + u[0] * .06, z = q.point[2] + u[2] * .06, t = ph.raycast([x, p[1] + 1.6, z], [0, -1, 0], 2.2, LAYER.world, me); if (t && t.point[1] - p[1] < .34 + .75 * q.dist) continue; } if (P.interact.gives(q.body)) continue; m = q.dist; } return m; };
    const f0 = free(yaw); if (f0 > L - .06) { this.bias *= Math.abs(this.bias) > .05 ? .45 : 0; return yaw + this.bias; } let best = f0 / L, at = 0; for (const k of [.28, .55, .85, 1.2, 1.6]) for (const s of [1, -1]) { const a = k * s, v = free(yaw + a) / L - k * .3 - (this.bias && Math.sign(this.bias) !== s ? .12 : 0); if (v > best + .02) { best = v; at = a; } } this.bias = at; return yaw + at;
  }
  /** the next metres of the route, before we stand there: is there a wall, a fence, a hedge that nobody walks through? Then the way through the gate or round the corner is looked for while we walk on */
  private foresee(j: Job, dt: number) {
    if ((j.eyes -= dt) > 0 || j.free > 0 || this.search) return; j.eyes = .3; const P = this.P, ph = P.ctx.physics, me = P.char?.body ?? 0; if (!ph || j.pts[j.i][3]) return; let a = P.p, l = 0; for (let k = j.i; k < j.pts.length && l < 7.5; k++) {
      const b = j.pts[k], dx = b[0] - a[0], dz = b[2] - a[2], d = Math.min(Math.hypot(dx, dz), 7.5 - l), y = a[1] === a[1] ? a[1] : P.p[1], by = b[1] === b[1] ? b[1] : y; if (d > .3) { const L = Math.hypot(dx, dz, by - y), q = ph.sphereCast([a[0], y + .52, a[2]], [dx / L, (by - y) / L, dz / L], d, .2, LAYER.world | LAYER.glass, me); if (q && q.normal[1] < .55 && !P.interact.gives(q.body)) { /* a post or a trunk is walked round without a plan */ const s = [-dz / L, dx / L], wide = [-.75, .75].every(o => { const w = ph.sphereCast([a[0] + s[0] * o, y + .52, a[2] + s[1] * o], [dx / L, (by - y) / L, dz / L], Math.min(d, q.dist + .6), .2, LAYER.world | LAYER.glass, me); return !!w && !P.interact.gives(w.body); }); if (wide || l + q.dist > this.toGo(j) - 1.2) { this.bypass(j, l + q.dist); return; } } }
      l += d; a = b;
    }
  }
  /** metres left on the route */ private toGo(j: Job) { let a = this.P.p as ArrayLike<number>, l = 0; for (let k = j.i; k < j.pts.length; k++) { l += Math.hypot(j.pts[k][0] - a[0], j.pts[k][2] - a[2]); a = j.pts[k]; if (l > 30) break; } return l; }
  /** stands before something that is not on the map (a new wall, a fence, a stall): looks for a way round it on the ground itself and joins the route again behind it; without one that street is closed for us. `at` = metres to an obstacle seen from afar: then we go on walking while we look */
  private bypass(j: Job, at = -1) {
    const P = this.P, p = P.p, far = at >= 0; if (!far) { j.wait = true; j.rounds++; this.release(); } let k = j.i, l = Math.hypot(j.pts[k][0] - p[0], j.pts[k][2] - p[2]); const test = new RoomSearch(P, [...p], [...p]); const free = (q: number[]) => { const y = q[1] === q[1] ? q[1] : p[1]; for (const d of [0, .5, -.5]) if (test.floor(q[0] + d, q[2], y) === test.floor(q[0] + d, q[2], y)) return true; return false; };
    while (k < j.pts.length - 1 && (l < (far ? at + 1.4 : 5 + 3 * (j.rounds % 3)) || !free(j.pts[k])) && l < 45) { l += Math.hypot(j.pts[k + 1][0] - j.pts[k][0], j.pts[k + 1][2] - j.pts[k][2]); k++; } const to = j.pts[k];
    void this.rooms([to[0], to[1] === to[1] ? to[1] : p[1], to[2]], k === j.pts.length - 1 ? Math.max(.5, j.stop * .8) : 1).then(r => { if (this.job !== j) return; if (far && !r) { j.eyes = 6; return; } j.wait = false; j.still = 0; j.best = 1e9; j.free = 0; if (r) { if (far) j.eyes = .6; j.pts = [...r, ...j.pts.slice(k + 1)]; j.i = 0; j.tries = 0; return; } if (j.replan && j.plans < 12) { j.plans++; const n = j.replan(); if (n?.length) { j.pts = n.map(q => [q[0], q[1], q[2]]); j.i = 0; j.tries = 0; j.trail = [[...P.p]]; } } });
  }
  private walk(j: Job, dt: number) {
    if (j.wait) return; const P = this.P, p = P.p, last = j.i === j.pts.length - 1; const g = this.advance(j, .55 + P.foot.sp * .12 + Math.min(1.1, j.still * .5)); const dx = g[0] - p[0], dz = g[2] - p[2], d = Math.hypot(dx, dz); if (j.i === j.pts.length - 1 && d < j.stop) { this.finish(true, 'ok'); return; }
    const tr = j.trail[j.trail.length - 1]; if (Math.hypot(tr[0] - p[0], tr[2] - p[2]) > 4) { j.trail.push([...p]); if (j.trail.length > 90) j.trail.splice(0, 30); }
    this.foresee(j, dt);
    // progress watch
    if (d < j.best - .12) { j.best = d; j.still = 0; } else { j.still += dt; j.maxStuck = Math.max(j.maxStuck, j.still); } let yaw = Math.atan2(dx, dz); if (j.free > 0) { j.free -= dt; yaw += j.side * (j.free > .5 ? 1.35 : .7); if (j.free <= 0) { j.best = d; j.still = 0; } } else if (j.still > 1.4) { j.stuck++; j.tries++; j.side = -j.side; j.free = .7 + Math.min(1.4, j.tries * .22); j.still = .5; if (j.tries % 2 === 0) this.key('jump', 1); if (j.tries > 1 && j.rounds < 24) { this.bypass(j); return; } if (j.tries > 4 && j.replan && j.plans < 12) { const r = j.replan(); j.plans++; j.tries = 0; if (r?.length) { j.pts = r.map(q => [q[0], q[1], q[2]]); j.i = 0; j.best = 1e9; j.trail = [[...p]]; } } this.log.push(`stuck at ${p.map(v => v.toFixed(1)).join(',')} → ${g.map(v => (v ?? 0).toFixed(1)).join(',')}`); if (j.tries > 14) { this.finish(false, 'stuck'); return; } } else { this.key('jump', 0); if (j.still < .2) j.tries = Math.max(0, j.tries - dt * .5); }
    // somebody in the way: go round
    if (j.free <= 0) { for (const e of P.ctx.ents.near(p, 2.2, ['ped', 'prop'])) { if (e === (P.ent as any) || (e as any).state === 'gone') continue; const ex = e.pos[0] - p[0], ez = e.pos[2] - p[2], l = Math.hypot(ex, ez); if (l < .05) continue; const f = (ex * Math.sin(yaw) + ez * Math.cos(yaw)) / l, s = ex * Math.cos(yaw) - ez * Math.sin(yaw); if (f > .4 && Math.abs(s) < .62) { yaw += (s > 0 ? -1 : 1) * .6 * (1 - l / 2.4); break; } } }
    if (j.free <= 0) yaw = this.steer(yaw, d, dt); /* the head turns like that of a person */ if (Math.abs(wrapAngle(this.view.x - P.cam.yaw)) > .02) this.view.set(P.cam.yaw); P.cam.yaw = wrapAngle(this.view.to(this.view.x + clamp(wrapAngle(yaw - this.view.x), -.75, .75), .3, dt)); const off = wrapAngle(yaw - P.cam.controlYaw); /* round tight corners at a walk */ const nx = j.pts[j.i + 1], turn = g[3] && nx && d < 1.7 ? Math.abs(wrapAngle(Math.atan2(nx[0] - g[0], nx[2] - g[2]) - Math.atan2(dx, dz))) : 0; const slow = last && d < 1.6 || turn > .6 ? .55 : g[3] ? .8 : 1; this.key('fwd', Math.max(0, Math.cos(off)) * slow); this.key('back', Math.max(0, -Math.cos(off)) * slow); this.key('left', Math.max(0, Math.sin(off)) * slow); this.key('right', Math.max(0, -Math.sin(off)) * slow); this.key('sprint', j.run && d > 3 && !g[3] ? 1 : 0);
  }
  /** lanes that turned out to be blocked */ readonly shut = new Set<number>();
}
