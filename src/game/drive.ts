// AI at the wheel for scripted cars. The traffic system does the real driving; a rail follower on the road route takes over when it cannot (missing system, lost car, a jam that never ends) and hands back afterwards.
import { type Agent, Why } from '../ai/traffic/agent';
import { LAYER, type Entity, type V3Like, type Vehicle } from '../core/types'; import type { Game } from './game'; import type { P3 } from './types'; import { clamp, wrapAngle } from '../core/math'; import { Path, d2, floorAt, yawTo } from './util';
export type Style = 'calm' | 'normal' | 'hurry' | 'race' | 'code3';
export interface DriveOpt { route?: V3Like[]; loop?: boolean; target?: V3Like | Entity; follow?: Entity; dist?: number; chase?: Entity; tactic?: 'follow' | 'box' | 'ram' | 'block' | 'intercept'; flee?: Entity | V3Like; cruise?: boolean; park?: boolean; style?: Style; /** cap in m/s */ speed?: number; stopDist?: number; siren?: boolean; offroad?: boolean; /** force the rail follower (exact choreography) */ rail?: boolean }
const MAX: Record<Style, number> = { calm: 9, normal: 12, hurry: 17, race: 27, code3: 21 }, LAT: Record<Style, number> = { calm: 1.9, normal: 2.6, hurry: 4, race: 7, code3: 5 };
const at = (p: V3Like | Entity): V3Like => (p as Entity).pos ?? (p as V3Like);
/** seconds of standing still that are normal, by the reason the traffic system gives (free leader signal exit yield order body ped stop obstacle end merge react) */ const PATIENCE = [7, 26, 48, 16, 16, 24, 8, 16, 14, 9, 5, 14, 12];
interface Thing { s: number; d: number; hw: number; hl: number; v: number; e: Entity }
export class Wheel {
  done = false; stopped = false; o: DriveOpt; private h: any = null; private path: Path | null = null; s = 0; private v0 = 0; private rep = 0; private yaw = 0; private wait = 0; private lastS = 0; private stuckT = 0; /** seconds without progress */ stuck = 0;
  /** metres still to go on the rail before the traffic system takes over again */ private detour = 0; private tries = 0; /** seconds until the traffic system has let go of the car */ private settle = 0; /** seconds since it gave the order up by itself */ private idle = 0; private still = 0;
  /** metres to the right of the path, to get past things */ private off = 0; private offTo = 0; private look = 0; private near: Thing[] = []; private free = 1e9; private jam = 0; private retryAt = 6; private bumps = 0;
  constructor(private g: Game, public v: Vehicle, o: DriveOpt) { this.o = o; this.start(); }
  private get playerDriving() {
    const player = this.g.ctx.player?.ent;
    return !!player && this.v.seats?.[0] === player;
  }
  private start() {
    if (this.playerDriving) { this.stop(); return; }
    const c = this.g.ctx, o = this.o; this.done = false; this.h = null; this.path = null; this.still = this.idle = 0; if (!o.rail && c.traffic?.drive) { try { this.h = c.traffic.drive(this.v, { ...o, rail: undefined }); } catch (e) { console.warn('[drive]', e); } } if (this.h) { const h = this.h; Promise.resolve(h.finished).then((r: any) => { if (r === 'arrived' && this.h === h) this.done = true; }).catch(() => { }); return; } this.rail();
  }
  private rail() { const c = this.g.ctx, o = this.o, v = this.v; const pts = o.route ? o.route.map(p => [p[0], p[1], p[2]]) : this.routeTo(this.goal()); if (!pts || pts.length < 2) { this.path = null; return; } if (!o.rail && o.route) { const a: number[][] = []; let from: V3Like = v.pos; for (const p of pts) { const r = c.nav?.roadRoute?.(from, p); a.push(...(r && r.length > 1 ? r : [p])); from = p; } this.path = new Path(a, false); } else this.path = new Path(pts, !!o.loop); const n = this.path.near(v.pos, -1); this.s = n.s; this.v0 = Math.hypot(v.vel?.[0] ?? 0, v.vel?.[2] ?? 0); this.yaw = v.yaw ?? 0; this.lastS = this.s; this.stuckT = this.stuck = this.look = this.off = this.offTo = this.jam = 0; this.retryAt = 6; v.engineOn = true; }
  private goal(): V3Like { const o = this.o; if (o.target) return at(o.target); if (o.follow) return o.follow.pos; if (o.chase) return o.chase.pos; if (o.flee) { const f = at(o.flee), a = yawTo(f, this.v.pos), p = this.v.pos; return [p[0] + Math.sin(a) * 420, p[1], p[2] + Math.cos(a) * 420]; } const y = this.v.yaw ?? 0; return [this.v.pos[0] + Math.sin(y) * 300, this.v.pos[1], this.v.pos[2] + Math.cos(y) * 300]; }
  private routeTo(p: V3Like): number[][] | null { const c = this.g.ctx, a = this.v.pos; try { const r = c.nav?.roadRoute?.(a, p); if (r && r.length > 1) { const y = this.v.yaw ?? 0, fx = Math.sin(y), fz = Math.cos(y); let i = 0, go = 0; /* not sideways onto the middle of the lane, nor back to a point behind the car */ while (i < r.length - 2 && go < 12) { const dx = r[i][0] - a[0], dz = r[i][2] - a[2], d = Math.hypot(dx, dz); if (d > 6 && dx * fx + dz * fz > d * .7) break; go += d2(r[i], r[i + 1]); i++; } return [[a[0], a[1], a[2]], ...r.slice(i).map(q => [q[0], q[1], q[2]])]; } } catch { } return [[a[0], a[1], a[2]], [p[0], p[1], p[2]]]; }
  set(o: DriveOpt) { const rail = !this.h; this.o = o; this.done = false; if (!rail && this.h?.set && !this.h.over) { this.h.set({ ...o, rail: undefined }); return; } if (this.detour > 0 || this.settle > 0) return; this.start(); }
  /** metres left on the route */ get left() { return this.h ? this.h.dist ?? 1e9 : this.path ? this.path.len - this.s : 0; }
  get railed() { return !this.h && !!this.path; }
  stop() { if (this.stopped) return; this.stopped = true; try { this.h?.stop?.(); } catch { } if (this.path && !this.v.removed && !this.playerDriving && this.v.mode === 'rail') { this.v.toSim?.(); this.v.ctrl.brake = 1; this.v.ctrl.throttle = 0; } }
  /** the traffic system found no way on (a lane that ends, a corner that is too tight, two cars that wait for each other): some metres on the rail, then it may try again */
  private around() { const v: any = this.v; try { this.h?.stop?.(); } catch { } this.h = null; this.path = null; this.tries++; this.stuck = this.still = 0; this.bumps = 0; if (!v.wreck && !v.removed) this.settle = .35; }
  private back() { const v: any = this.v; this.detour = 0; this.path = null; if (v.mode === 'rail') v.toSim?.(); this.start(); }
  /** 60 Hz */
  fixed(dt: number) {
    const v = this.v; if (this.stopped || v.removed) return; if (this.playerDriving) { this.stop(); return; } if (this.h) { this.watch(dt); return; }
    if (this.settle > 0) { if ((this.settle -= dt) <= 0) { (v as any).toRail?.(); this.rail(); this.detour = 34 + 22 * this.tries; } return; }
    if (this.detour > 0 && v.mode !== 'rail') { /* touched something: pick the line up again, unless it lies on its side */ this.idle += dt; if (v.wreck || v.hp <= 0) return; if (this.idle > .7) { this.idle = 0; if (++this.bumps > 3) this.back(); else { (v as any).toRail?.(); const d = this.detour; this.rail(); this.detour = d; } } return; }
    const P = this.path, o = this.o; if (!P) return; if (v.wreck || v.hp <= 0) return; if (v.mode === 'sim') { this.steer(dt); return; } if (v.mode !== 'rail') return;
    if ((o.follow || o.chase || (o.target as any)?.pos) && (this.rep -= dt) <= 0) { this.rep = 1.2; const r = this.routeTo(this.goal()); if (r) { this.path = new Path(r); this.s = this.path.near(v.pos, 0, 60).s; } }
    const Q = this.path!, st = o.style ?? 'normal', cap = o.speed ?? MAX[st]; let vt = cap; for (let k = 4; k < 46; k += 7) { const R = Q.radius(this.s + k), vc = Math.sqrt(LAT[st] * R), brake = Math.sqrt(vc * vc + 2 * 4.5 * k); vt = Math.min(vt, brake); } if (!o.loop) { const l = Q.len - this.s - (o.stopDist ?? 0); if (l < .4) { this.done = true; vt = 0; } else vt = Math.min(vt, Math.sqrt(2 * 3 * Math.max(0, l))); }
    const gap = o.follow ? d2(o.follow.pos, v.pos) - (o.dist ?? 12) : 1e9; if (gap < 14) { const fs = Math.hypot(o.follow!.vel?.[0] ?? 0, o.follow!.vel?.[2] ?? 0); vt = Math.min(vt, Math.max(0, fs + gap * .5)); } if (this.wait > 0) { this.wait -= dt; vt = 0; } if (!o.rail) vt = Math.min(vt, this.dodge(dt, Q, st)); this.v0 += clamp(vt - this.v0, -7 * dt, (st === 'race' ? 5.5 : 3) * dt); this.s += this.v0 * dt; if (o.loop) this.s = Q.wrap(this.s); else this.s = Math.min(this.s, Q.len);
    if (this.detour > 0 && (this.detour -= this.v0 * dt) <= 0 && !this.done && Math.abs(this.off) < .5) { this.back(); return; } if (this.detour <= 0 && this.tries && !o.rail) this.detour = .01;
    const slide = clamp((this.offTo - this.off) * 2.2, -1.3, 1.3) * clamp(this.v0 / 1.6, 0, 1); this.off += slide * dt; const p = Q.at(this.s), y0 = Q.yaw(this.s, 1.6), y = y0 - Math.atan2(slide, Math.max(2.4, this.v0)), px = p[0] - Math.cos(y0) * this.off, pz = p[2] + Math.sin(y0) * this.off, g = floorAt(this.g.ctx, px, pz, p[1] + 1), d = wrapAngle(y - this.yaw); this.yaw = wrapAngle(this.yaw + clamp(d, -2.6 * dt, 2.6 * dt)); const f = [Math.sin(this.yaw), Math.cos(this.yaw)], a1 = floorAt(this.g.ctx, px + f[0] * 1.4, pz + f[1] * 1.4, g + 1), a0 = floorAt(this.g.ctx, px - f[0] * 1.4, pz - f[1] * 1.4, g + 1), pitch = -Math.atan2(clamp(a1 - a0, -1.4, 1.4), 2.8); const sy = Math.sin(this.yaw / 2), cy = Math.cos(this.yaw / 2), sp = Math.sin(pitch / 2), cp = Math.cos(pitch / 2);
    v.setRail([px, (a0 + a1) / 2, pz], [cy * sp, sy * cp, -sy * sp, cy * cp], [f[0] * this.v0, 0, f[1] * this.v0], clamp(-d * 4, -1, 1)); v.braking = vt < this.v0 - .5; this.stuck = this.jam;
    // Once stationary a rail follower cannot steer around a fixed obstacle.
    // Hand back to lane planning or let the physical car reverse and try again.
    if (this.jam > 16 && !this.done) this.back();
  }
  private waitingLane?: number;
  /** an eye on the traffic system: is this order still being carried out? */
  private watch(dt: number) {
    const v = this.v, h = this.h, o = this.o; this.stuck = h.stuck ?? 0; if (h.done) { this.done = true; return; } if (h.over) { if ((this.idle += dt) > 1.2 && !v.wreck && v.hp > 0 && v.mode !== 'parked') { this.idle = 0; this.start(); } return; } if (o.chase || o.flee || o.cruise || o.park || v.mode === 'parked') return;
    if (o.speed !== undefined && o.speed < .5 || o.follow && d2(o.follow.pos, v.pos) < (o.dist ?? 12) + 14) { this.still = 0; return; }
    const a: Agent | undefined = h.a, w = a?.why ?? Why.free;
    // A red light is a normal stop for the whole queue. A driver still
    // needs reaction and acceleration time when the signal clears.
    if (Math.hypot(v.vel?.[0] ?? 0, v.vel?.[2] ?? 0) >= .4 || this.waitingForTraffic(a)) {
      this.still = this.stuck = 0;
      return;
    }
    // A successful merge starts a new wait. Allow the driver time to
    // accelerate behind the last passing car on the new lane.
    if (a?.lane !== this.waitingLane) {
      this.waitingLane = a?.lane;
      this.still = 0;
    }
    this.still += dt;
    const limit = w === Why.leader && a && a.gap < -.2 ? 4.5 : PATIENCE[w] ?? 10;
    if (this.still > limit || this.still > 4.5 && this.stuck > 4.5 && w !== Why.leader && w !== Why.merge) this.around();
  }
  private waitingForTraffic(a?: Agent) {
    const sim = this.g.ctx.traffic?.sim;
    // Each passing vehicle is progress when a driver must yield before
    // changing lane. A stationary obstruction still needs recovery.
    if (a?.why === Why.merge && a.chgWant && a.still < 30 && (sim?.blocker?.(a)?.v ?? 0) >= .5) return true;
    // Bound the walk since two cars can be waiting on one another.
    for (let i = 0; a && i < 12; i++) {
      if (a.why === Why.signal) return true;
      if (a.why !== Why.leader && a.why !== Why.order && a.why !== Why.body && a.why !== Why.exit) break;
      a = sim?.blocker?.(a);
    }
    return false;
  }
  /** getting past standing and slower things on the rail: which side, how fast. Returns the speed that is safe */
  private dodge(dt: number, Q: Path, st: Style): number {
    const v = this.v, c = this.g.ctx, dim = (v.spec as any)?.dims ?? [1.8, 1.5, 4.4], hw = dim[0] / 2, hl = dim[2] / 2, two = v.type === 'moto' || v.type === 'bicycle'; if ((this.look -= dt) <= 0) {
      this.look = .12; const R = 16 + this.v0 * 2, L: Thing[] = []; for (const e of c.ents.near(v.pos, R)) { if (e === v || e.kind !== 'vehicle' && e.kind !== 'ped' && e.kind !== 'player' || (e as any).seat || Math.abs(e.pos[1] - v.pos[1]) > 2.4) continue; const n = Q.near(e.pos, this.s + 6, R + 8), q = Q.at(n.s), y = Q.yaw(n.s, 2), r = -Math.cos(y) * (e.pos[0] - q[0]) + Math.sin(y) * (e.pos[2] - q[2]); if (n.s < this.s - hl || Math.abs(r) > 6) continue; const D = (e as any).spec?.dims, a = wrapAngle((e.yaw ?? 0) - y), s = Math.abs(Math.sin(a)), k = Math.abs(Math.cos(a)), w = D ? D[0] / 2 * k + D[2] / 2 * s : .34, l = D ? D[2] / 2 * k + D[0] / 2 * s : .34, ve = ((e.vel?.[0] ?? 0) * Math.sin(y) + (e.vel?.[2] ?? 0) * Math.cos(y)); if (n.d > Math.abs(r) + 3) continue; L.push({ s: n.s, d: r, hw: w, hl: l, v: ve, e }); }
      this.near = L; const lo = two ? -2.3 : -3.3, hi = two ? 1.7 : .7, m = two ? .28 : .34, ok = (x: number, far: number) => L.every(t => t.s - t.hl > this.s + far || t.s + t.hl < this.s - hl || t.v > this.v0 + 1 && t.s > this.s + hl + t.hl || Math.abs(x - t.d) > t.hw + hw + m); const far = hl + 7 + this.v0 * 1.4; const shut = this.wall(Q, this.offTo, far + 5, hw); if (shut < far + 5 || !ok(this.offTo, far)) { const C: number[] = []; for (let x = lo; x <= hi + .01; x += .2) if (ok(x, far)) C.push(x); C.sort((a, b) => Math.abs(a - this.off) + Math.abs(a) * .35 - Math.abs(b - this.off) - Math.abs(b) * .35); let n = 0; for (const x of C) { if (++n > 9) break; if (this.wall(Q, x, far + 5, hw) >= far + 5) { this.offTo = x; break; } } } else if (Math.abs(this.offTo) > .05 && ok(0, far + 6) && this.wall(Q, 0, far + 6, hw) >= far + 6) this.offTo = 0;
      const solid = this.wall(Q, this.off, far + 9, hw); this.free = solid < far + 9 ? Math.sqrt(2 * (st === 'race' ? 7 : 4.5) * Math.max(0, solid - hl - 1)) : 1e9; for (const t of L) { const g = t.s - t.hl - this.s - hl; if (g < -t.hl * 2 - hl || Math.abs(this.off - t.d) > t.hw + hw + .18) continue; const soft = t.e.kind === 'vehicle' ? 1 : 2; this.free = Math.min(this.free, Math.max(0, Math.sqrt(Math.max(0, 2 * (st === 'race' ? 6 : 3.6) * (g - soft))) + Math.max(0, t.v))); }
    }
    if (this.free < .3) {
      this.jam += dt;
      if (this.jam > this.retryAt) { this.shove(); this.retryAt += 3; }
    } else { this.jam = 0; this.retryAt = 6; }
    return this.free;
  }
  /** metres of free way beside the path at this offset: booths, posts, walls and barriers count, kerbs do not */
  private wall(Q: Path, x: number, far: number, hw: number): number { const ph = this.g.ctx.physics; if (!ph) return 1e9; const P = (s: number, d: number): P3 => { const p = Q.at(s), y = Q.yaw(s, 1.6); return [p[0] - Math.cos(y) * d, p[1] + .85, p[2] + Math.sin(y) * d]; }; let best = far; for (const k of [-.8, .8]) { let a = P(this.s + .4, x * .5 + this.off * .5 + hw * k), go = .4; for (const s of [far * .45, far]) { const b = P(this.s + s, x + hw * k), d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(d[0], d[1], d[2]); if (l < .1) continue; const h = ph.raycast(a, [d[0] / l, d[1] / l, d[2] / l], l, LAYER.world, this.v.body ?? 0); if (h && Math.abs(h.normal?.[1] ?? 0) < .7) { best = Math.min(best, go + h.dist); break; } go += l; a = b; } } return best; }
  /** whoever blocks a scripted car for too long has something else to do: cars nobody sees vanish, the others are sent on */
  private shove() { const c = this.g.ctx, me = c.player?.vehicle; for (const t of this.near) { const e: any = t.e; if (e.kind !== 'vehicle' || e === me || e.script || this.g.garage?.owns(e) || t.s - t.hl - this.s > 9 || Math.abs(t.d) - t.hw > 1.6) continue; if (e.seats?.some((s: any) => s === c.player?.ent)) continue; if (!this.g.inView(e.pos, 70)) c.vehicles?.despawn(e); else try { (c.traffic as any)?.drive?.(e, { cruise: true, style: 'hurry' }); } catch { } } }
  /** simple path tracking for a physical car (after a collision, or when traffic is missing) */
  private steer(dt: number) { const P = this.path!, v = this.v, st = this.o.style ?? 'normal'; const sp = v.speed ?? Math.hypot(v.vel?.[0] ?? 0, v.vel?.[2] ?? 0); const n = P.near(v.pos, this.s, 60); this.s = n.s; const look = clamp(4 + sp * .55, 5, 22), t = P.at(this.s + look), y = yawTo(v.pos, t), e = wrapAngle((v.yaw ?? 0) - y); let cap = this.o.speed ?? MAX[st]; for (let k = 4; k < 46; k += 7) cap = Math.min(cap, Math.sqrt(LAT[st] * .8 * P.radius(this.s + k) + 9 * k)); const left = P.len - this.s; if (!this.o.loop && left < 4 + (this.o.stopDist ?? 0)) { this.done = true; cap = 0; } else if (!this.o.loop) cap = Math.min(cap, Math.sqrt(8 * left)); const er = cap - sp;
    // Count time spent reversing even when the car is making progress
    // backwards. Otherwise the recovery manoeuvre never ends.
    const back = cap > 1 && this.stuckT > 2.2 && this.stuckT < 4;
    v.ctrl.steer = clamp(e * 1.9, -1, 1) * (back ? -1 : 1);
    v.ctrl.throttle = cap === 0 ? 0 : back ? -.7 : clamp(er * .35, 0, 1);
    v.ctrl.brake = cap === 0 ? 1 : !back && er < -.8 ? clamp(-er * .25, 0, 1) : 0;
    v.ctrl.handbrake = cap === 0 && Math.abs(sp) < 1 ? 1 : 0;
    if (back || cap > 1 && Math.abs(this.s - this.lastS) < 1.2 * dt) this.stuckT += dt;
    else this.stuckT = Math.max(0, this.stuckT - dt * 2);
    if (this.stuckT >= 4 || cap <= 1) this.stuckT = 0;
    this.stuck = this.stuckT;
    this.lastS = this.s;
  }
}
