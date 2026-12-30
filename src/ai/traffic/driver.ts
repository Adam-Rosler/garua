// The driver's hands and feet for vehicles that physics moves: steering wheel and pedals along the path of the traffic simulation, finding back into a lane after a bump,
// reversing when nothing else helps, and the way back onto the rails when everything is calm again. Decisions (when to stop, whom to follow) stay in sim.ts and behave.ts.
import { LanePoint, LF } from '../nav/graph'; import { clamp } from '../../core/math'; import { LAYER } from '../../core/types'; import { Agent, Mode, Why } from './agent'; import type { Traffic } from './index'; import type { Sim } from './sim';
const AHEAD = new Int32Array(128);
const P0 = new LanePoint(), P1 = new LanePoint(), O = [0, 0, 0], D = [0, 0, 0];

export class Pilot {
  /** speed the pedals aim at */ vt = 0; /** accelerator needed so far (hills, load) */ i = 0; /** steering wheel −1..1 */ st = 0; /** seconds everything has been fine */ calm = 0; /** seconds far away from the own line */ lost = 0; /** seconds without getting on */ stuck = 0; /** seconds pinned behind a standing car */ pinned = 0; /** reversing until, steering meanwhile */ back = -1; bs = 0; tries = 0; /** since when, and why physics */ since = 0; why = ''; /** metres beside the line, angle to it (+ = right) */ err = 0; ang = 0; /** seconds out of order */ dead = 0; /** no return to the rails before */ hold = 0; /** three-point turn: 0 none, 1 forward, −1 backwards */ turn = 0; turnT = 0; /** start of this leg of the turn */ legT = 0; side = 1;
  begin(t: number, v: number, why: string) { this.vt = v; this.i = 0; this.calm = this.lost = this.stuck = this.pinned = this.dead = this.tries = 0; this.back = -1; this.turn = 0; this.since = t; this.why = why; this.hold = t + (why === 'near' ? 1.2 : 2.5); }
}

export class Drivers {
  stat = { taken: 0, back: 0, reseats: 0, backoffs: 0, turns: 0 };
  constructor(readonly T: Traffic) { }
  private get S(): Sim { return this.T.sim; }

  // ================================================================= change of mode
  /** from now on physics moves the vehicle of a, a keeps driving it */
  take(a: Agent, why = 'call') {
    const v = a.veh; if (!v || a.mode === Mode.dead) return; v.owner = a; if (a.mode === Mode.sim) return; const was = a.mode, p: Pilot = a.pilot ??= new Pilot(); p.begin(this.S.time, Math.max(0, a.v), why); a.mode = Mode.sim; a.man = null; a.backing = null; a.rev = Infinity; a.reverse = false; this.stat.taken++; if (v.mode !== 'sim') v.toSim('driver'); this.pose(a, v); if (was !== Mode.drive && !a.free) this.relocate(a, p); }
  /** Rejoin the lane from the physical front axle. A hidden car can pick a new lane. */
  rail(a: Agent, hard = false): boolean {
    const v = a.veh, p: Pilot = a.pilot, S = this.S;
    if (!v || a.free) return false;
    if (hard && Math.abs(p.err) > 1.1 && !this.relocate(a, p)) return false;
    const axle = a.S - a.of, q0 = this.line(a, axle, P0);
    const dx = a.fx - q0.x, dz = a.fz - q0.z, err = dz * q0.tx - dx * q0.tz;
    if (Math.abs(dx * q0.tx + dz * q0.tz) > .045 || (!hard && Math.abs(err) > .65)) return false;
    // A lane change includes an instantaneous change of coordinates at
    // its boundary. Keep it, even when only the bumper has crossed it.
    // Translate the remaining path by the measured lateral error, then
    // steer gently back to the driver's usual position.
    const k = a.kn;
    a.base += err;
    for (let i = 2; i < k.length; i += 3) k[i] += err;
    a.lat = a.off(a.S);
    const from = k.length ? Math.max(a.S, k[k.length - 2]) : a.S;
    if (Math.abs(a.off(from) - a.home) > .02) {
      k.push(from, from + Math.max(9, a.v * 2.4 + Math.abs(err) * 6), a.home);
    }
    a.mode = Mode.drive; a.acc = 0; a.rev = Infinity; v.owner = null; const q = v.quat, fy = 2 * (q[1] * q[2] - q[3] * q[0]), ly = 2 * (q[0] * q[1] + q[3] * q[2]); a.y = v.pos[1]; a.yf = v.pos[1] + fy * a.wb / 2; a.yr = v.pos[1] - fy * a.wb / 2; a.ro = a.kind.two ? 0 : clamp(ly, -.14, .14); if (a.kind.two) v.tilt = -Math.asin(clamp(ly, -.85, .85)); /* the rail pose leans on from here */ a.px = a.x; a.pz = a.z; a.moved = S.time; const c = v.ctrl; c.throttle = c.brake = c.steer = c.handbrake = 0; v.toRail(); this.stat.back++; return true; }

  // ================================================================= state of the vehicle
  /** where physics has put the vehicle */
  pose(a: Agent, v: any) { const q = v.quat, x = 2 * (q[0] * q[2] + q[3] * q[1]), z = 1 - 2 * (q[0] * q[0] + q[1] * q[1]), h = Math.hypot(x, z), p = v.pos; if (h > .25) { a.tx = x / h; a.tz = z / h; } a.x = p[0]; a.y = p[1]; a.z = p[2]; const w = a.wb / 2, d = a.of - a.hl; a.fx = a.x + a.tx * w; a.fz = a.z + a.tz * w; a.rx = a.x - a.tx * w; a.rz = a.z - a.tz * w; a.cx = a.fx + a.tx * d; a.cz = a.fz + a.tz * d; const s = v.speed; a.v = s > 0 ? s : 0; a.reverse = s < -.25; a.steer = Math.sin(v.steer * (v.spec.steerMax || .6)); a.g = clamp(2 * (q[1] * q[2] - q[3] * q[0]), -.3, .3); if (s > .3 || s < -.3) a.lastMove = this.S.time; }
  /** progress along the path; false = my line is not here any more */
  private locate(a: Agent, p: Pilot): boolean {
    const S = this.S, g = S.g, SF = a.S - a.of, i0 = a.segAt(SF, a.cur);
    let best = Infinity, bS = SF, lat = 0, ds = 0;
    for (let i = Math.max(0, i0 - 1), e = Math.min(a.segs.length - 1, i0 + 2); i <= e; i++) {
      const q = a.segs[i], s0 = clamp(SF, q.a, q.b);
      if (Math.abs(s0 - SF) > 9) continue;
      const n = g.project(q.l, a.fx, a.fz, s0 - q.o, 10);
      // Only part of a lane belongs to this path. After changing lanes,
      // projecting farther down the old lane made a car appear aligned
      // while still a full lane away from its actual route.
      const s = clamp(q.o + n.s, q.a, q.b), u = this.line(a, s, P0);
      const x = a.fx - u.x, z = a.fz - u.z, gap = Math.hypot(x, z);
      const score = gap + Math.abs(s - SF) * .08;
      if (score < best) { best = score; bS = s; lat = z * u.tx - x * u.tz; ds = gap; }
    }
    if (best > 30) return false;
    S.seat(a, bS + a.of);
    const b = a.body, v = a.veh;
    if (b) { b.vx = v.vel[0]; b.vz = v.vel[2]; }
    a.track();
    p.err = Math.abs(lat) < ds - .4 ? Math.sign(lat || 1) * ds : lat;
    return true;
  }
  /** point of the own line at path position s */
  private line(a: Agent, s: number, o: LanePoint) { const i = a.segAt(s, a.cur), q = a.segs[i]; return this.S.g.point(q.l, s - q.o, o, this.S.offAt(a, s, q)); }

  // ================================================================= 60 Hz
  tick(a: Agent, v: any, dt: number) {
    const p: Pilot = a.pilot ??= new Pilot(), S = this.S, c = v.ctrl, q = v.quat; this.pose(a, v); const up = 1 - 2 * (q[0] * q[0] + q[2] * q[2]);
    if (v.wreck || v.hp <= 0 || up < .3) { c.throttle = c.steer = c.handbrake = 0; c.brake = .5; a.want = -1; a.braking = true; S.moveBody(a); if ((p.dead += dt) > .5) this.T.down(a, up < .3 ? 'over' : 'wreck'); return; } p.dead = 0; if (!v.engineOn && !v.onFire) v.engineOn = true;
    if (a.free) { this.T.free.tick(a, v, dt); return; }
    if (!this.locate(a, p)) { if (!this.relocate(a, p)) { this.halt(a, v, dt); return; } this.locate(a, p); }
    // direction of the line a little ahead (the wheel needs a moment)
    const SF = a.S - a.of, sp = v.speed, A = SF + .35 + Math.max(0, sp) * .2; this.line(a, A - .5, P0); this.line(a, A + .6, P1); let dx = P1.x - P0.x, dz = P1.z - P0.z; const h = Math.hypot(dx, dz); if (h > .2) { dx /= h; dz /= h; } else { dx = P1.tx; dz = P1.tz; } const f = dx * a.tx + dz * a.tz, r = dz * a.tx - dx * a.tz, ang = p.ang = Math.atan2(r, f);
    // far away from it, or pointing somewhere else
    if (Math.abs(p.err) > 2.4 + a.hw || Math.abs(ang) > 1.35) { p.lost += dt; if (p.lost > .7 && !p.turn && p.back < S.time) { p.lost = 0; if (!this.relocate(a, p)) { this.halt(a, v, dt); return; } } } else p.lost = Math.max(0, p.lost - dt * 2);
    if (p.turn) { this.turning(a, v, p, dt); return; }
    if (p.back > S.time) { this.reversing(a, v, p); return; }
    const e = clamp(p.err, -4, 4), av = Math.abs(sp); let del = ang - (a.kind.two ? clamp(Math.atan2(1.1 * e * (1 + clamp((4 - av) / 2, 0, 1)), av + .6 + Math.min(1, av / 4)), -.6, .6) : Math.atan2(1.5 * e, av + 1.6)); if (v.spec.bike && !a.wild && sp > 8.5) a.want = Math.min(a.want, (10 - sp) * 1.3); /* unsettled two-wheelers go gently */ if (av < .25 && a.want <= 0) del = Math.asin(clamp(a.steer, -1, 1)); else if (v.spec.bike && sp > 1.6) del = this.lean(a, v, SF, sp, del); this.wheel(a, v, p, del, dt); this.pedals(a, v, p, dt);
    // does it get on?
    if (a.want > .2 && av < .3) { p.stuck += dt; if (p.stuck > 2.4) this.unstick(a, v, p); } else if (av > 1.5) { p.stuck = 0; if (p.tries && av > 3) p.tries = 0; } else p.stuck = Math.max(0, p.stuck - dt);
    // A two-wheeler that stopped close behind a standing car while swinging out. Its line was
    // drawn for the speed it had, so from here it clips the car: draw a tighter one. If the
    // rider still does not fit, he walks the bike back a little (on the rails, it has no
    // reverse gear) and takes the gap in a new go.
    if (a.kind.two && av < .3 && a.want <= .2 && a.why === Why.body && a.block && Math.hypot(a.block.vx, a.block.vz) < .2) {
      const goal = a.kn.length ? a.kn[a.kn.length - 1] : a.lat;
      if ((p.pinned += dt) > .7 && p.tries < 1 && Math.abs(goal - a.lat) > .1) { p.tries++; a.shift(a.S + .05, a.S + 2.6, goal); }
      else if (p.pinned > 2.2) {
        p.pinned = 0;
        if (S.time > p.hold && Math.abs(ang) < .5 && up > .955 && !v.onFire && v.hp > 35 && !this.flat(v) && !this.crowded(a, v) && this.rail(a)) { a.rev = Math.max(a.segs[a.cur].a + .05, a.S - 2.4); a.revT = S.time; a.revN = 0; return; }
      }
    } else if (av > .5) p.pinned = 0;
    // calm again: rails
    const D = v.damageState, ok = Math.abs(p.err) < .6 && Math.abs(ang) < .2 && up > .955 && !v.onFire && v.hp > 35 && !v.asleep && D.steering > .5 && D.engine > .35 && S.time > p.hold && v.wheelsOnGround >= Math.min(4, v.spec.wheels.length) && !a.shock?.physical && !a.passB; if (ok) p.calm += dt; else p.calm = 0; if (p.calm > .35 && !this.flat(v) && !this.crowded(a, v)) this.rail(a); else if (a.dist > 190 && !a.inView && S.time - p.since > 4 && !a.shock) this.hidden(a, v, p);
  }
  private flat(v: any) { const t = v.damageState.tyres; for (let i = 0; i < t.length; i++) if (t[i] < .4) return true; return !!v.wheelGone; }
  /** somebody foreign (the player, a car out of control) is so close that physics stays on */
  private crowded(a: Agent, v: any): boolean { const pl: any = (this.T.ctx.player as any)?.vehicle; if (pl && pl !== v && !pl.removed && Math.hypot(pl.pos[0] - a.cx, pl.pos[2] - a.cz) < 7 + a.hl && Math.hypot(pl.vel[0] - v.vel[0], pl.vel[2] - v.vel[2]) > 1) return true; return false; }
  /** nobody looks: straight back into the lane */
  private hidden(a: Agent, v: any, p: Pilot) { if (a.kind.two && Math.abs(v.quat[0] * v.quat[1] + v.quat[3] * v.quat[2]) > .17) return; /* in the middle of a bend */ if (v.hp > 35 && !this.flat(v) && Math.abs(p.err) < 4 && Math.abs(p.ang) < 1) this.rail(a, true); else if (!a.keep) this.S.remove(a, 'out of order'); }

  // ================================================================= wheel and pedals
  /** front wheels to the angle del (+ = right) */
  wheel(a: Agent, v: any, p: Pilot, del: number, dt: number) {
    const sp = v.spec, M = sp.steerMax || .6; let u: number; del = clamp(del, -1.2, 1.2); if (sp.bike) { /* two wheels: the command is a lateral acceleration */ const vv = Math.max(.01, v.speed * v.speed), am = Math.min(9.81 * (sp.tyre?.mu ?? 1) * (sp.type === 'bicycle' ? .62 : .84) * (1 - .25 * this.wet), vv * Math.tan(M) / a.wb); u = Math.tan(clamp(del, -M, M)) * vv / (a.wb * am); } else u = del / Math.max(.03, v.dyn?.steerLimit ?? M);
    u = clamp(u, -1, 1); const m = dt * (sp.bike ? 3.4 : 5.5); p.st += clamp(u - p.st, -m, m); v.ctrl.steer = p.st; }
  /** two wheels: to lean right the front wheel first turns left, and the faster the more that pushes the bike to the wrong side (measured: 1 s of delay at 50 km/h). State feedback on place, speed beside the line and lean, slower where the wrong way is long (triple pole p, lag of the lean T = .3 s, push c per lean rate); bends enter early */
  private lean(a: Agent, v: any, SF: number, sp: number, del: number): number {
    const q = v.quat, k = clamp((sp - 2.6) / 2.6, 0, 1), d = 1.2 + sp * .12, m = a.wild ? 7.4 : 5.2, ly = clamp(2 * (q[0] * q[1] + q[3] * q[2]), -.9, .9), now = 9.81 * ly / Math.sqrt(1 - ly * ly), c = sp * sp * .066 * clamp((sp - 5) / 8, 0, 1) / (a.wb * 9.81), P = Math.min(1.6, .62 / Math.max(.1, c)), kp = .3 * P * P * P, kd = .9 * P * P + kp * c, ka = .9 * P + kd * c - 1; const s0 = SF - a.wb / 2, k0 = this.curve(a, s0, d) * sp * sp, k1 = this.curve(a, s0 + sp * (.35 + c * .8), d) * sp * sp; this.line(a, s0, P0); const e = (v.pos[2] - P0.z) * P0.tx - (v.pos[0] - P0.x) * P0.tz, de = v.vel[2] * P0.tx - v.vel[0] * P0.tz;
    const al = clamp(k1 - kp * clamp(e, -3, 3) - kd * de - ka * (now - k0), -m, m); return del + (Math.atan(al * a.wb / (sp * sp)) - del) * k; }
  /** curvature of my line around s, + = to the right */
  private curve(a: Agent, s: number, d: number): number { this.line(a, s - d, P0); this.line(a, s + d, P1); return Math.atan2(P1.tz * P0.tx - P1.tx * P0.tz, P0.tx * P1.tx + P0.tz * P1.tz) / (2 * d); }
  private get wet() { return (this.T.ctx.env as any)?.state?.wet ?? 0; }
  // The planner moves the route to the new lane at the start of a
  // lane change. A real bike needs time to countersteer and lean, so
  // the old queue can still be straight ahead after it left the route.
  // Check the actual bodies before letting the throttle open again.
  private safeAcceleration(a: Agent, sp: number) {
    const sim = this.S, x = a.cx, z = a.cz, tx = a.tx, tz = a.tz;
    const reach = Math.min(28, 1.7 + sp * .65 + sp * sp / 6);
    const h = reach * .5;
    const n = sim.grid.query(x + tx * h, z + tz * h, h + a.hl + 7, AHEAD);
    let limit = Infinity;
    for (let i = 0; i < n; i++) {
      const b = sim.bodies[AHEAD[i]];
      if (!b?.hard || b.a === a || Math.abs(a.y - b.y) > 2.4) continue;
      const dx = b.x - x, dz = b.z - z, along = dx * tx + dz * tz;
      if (along <= a.hl || along > reach + a.hl + b.hl + b.hw) continue;
      const c = Math.abs(tx * b.tx + tz * b.tz), s = Math.abs(tx * b.tz - tz * b.tx);
      if (c < .7 || Math.abs(dx * tz - dz * tx) > a.hw + c * b.hw + s * b.hl + .22) continue;
      const gap = along - a.hl - b.hl * c - b.hw * s;
      const speed = Math.max(0, b.vx * tx + b.vz * tz);
      if (gap > reach || speed >= sp || gap > 3 * (sp - speed) + 1) continue;
      // Leave space for the actuator to respond before using the
      // remaining distance to match the other vehicle's speed.
      const room = Math.max(.2, gap - 1.15 - .23 * (sp - speed));
      limit = Math.min(limit, (speed * speed - sp * sp) / (2 * room));
    }
    return limit;
  }

  /** accelerator and brake for the acceleration a.want */
  private pedals(a: Agent, v: any, p: Pilot, dt: number) {
    const c = v.ctrl, sp = v.speed, top = a.kind.acc * (a.wild ? 2.6 : 1.5);
    const safe = sp > .35 && !a.wild && (a.side || a.filter || a.passB || Math.abs(p.err) > .15)
      ? this.safeAcceleration(a, sp) : Infinity;
    const w = clamp(Math.min(a.want, safe), -9, top), j = w < a.acc ? (w < -3.2 ? 30 : 8) : a.wild ? 14 : 5; a.acc += clamp(w - a.acc, -j * dt, j * dt); c.handbrake = 0; if (sp < .35 && w <= 0) { p.vt = 0; p.i *= .9; c.throttle = 0; c.brake = .55; a.braking = true; return; }
    this.speed(a, v, p, a.acc, dt); a.braking = c.brake > .06 || (sp < .3 && w <= 0); }
  /** acceleration acc by feed-forward plus correction */
  speed(a: Agent, v: any, p: Pilot, acc: number, dt: number) {
    const c = v.ctrl, sp = v.speed; p.vt = clamp(p.vt + acc * dt, sp - 1.1, sp + 1.3); if (p.vt < 0) p.vt = 0; const e = p.vt - sp, am = 36 / Math.max(4, v.spec.accel || 12) / (1 + Math.max(0, sp) * .035); if (acc > -.35 && e > -.7) { p.i = clamp(p.i + e * dt * .28, 0, .5); c.throttle = clamp((acc + .16 + a.g * 9.6) / am + p.i + e * .3, 0, 1); c.brake = 0; } else { p.i *= 1 - dt * 2; c.throttle = 0; c.brake = clamp((-acc - .25) / 9.4 - e * .09, 0, 1); } }
  /** full stop where it is */
  halt(a: Agent, v: any, dt: number) { const c = v.ctrl; c.throttle = 0; c.brake = clamp(.35 + Math.abs(v.speed) * .04, 0, .8); c.handbrake = Math.abs(v.speed) < .4 ? 1 : 0; a.braking = true; a.want = -2; this.S.moveBody(a); a.still += dt; }

  // ================================================================= getting on
  /** something is behind me within d metres */
  private behind(a: Agent, v: any, d: number): boolean { if (this.S.hits(a, a.cx - a.tx * d, a.cz - a.tz * d, a.tx, a.tz, -.03)) return true; const ph = this.T.ctx.physics; if (!ph) return false; const x = a.cx - a.tx * (a.hl - .3), z = a.cz - a.tz * (a.hl - .3); O[0] = x; O[1] = a.y + .75; O[2] = z; D[0] = -a.tx; D[1] = 0; D[2] = -a.tz; const h = ph.raycast(O, D, d + .4, LAYER.world); return !!h && Math.abs(h.normal[1]) < .6; }
  /** a bit back, then once more */
  private unstick(a: Agent, v: any, p: Pilot) { p.stuck = 0; if (++p.tries > 6) { p.tries = 0; if (!this.relocate(a, p)) return; } if (this.behind(a, v, 1.2)) { p.stuck = 1.2; return; } p.back = this.S.time + 1.3 + (p.tries % 3) * .5; p.bs = -Math.sign(p.st || p.ang || 1) * Math.min(1, Math.abs(p.ang) * 1.6 + Math.abs(p.err) * .4 + (p.tries > 2 ? .4 : 0)); this.stat.backoffs++; }
  private reversing(a: Agent, v: any, p: Pilot) { const c = v.ctrl; if (this.behind(a, v, .7 + Math.abs(v.speed) * .6)) { p.back = -1; c.throttle = 0; c.brake = .6; p.vt = 0; return; } p.st += clamp(p.bs - p.st, -.09, .09); c.steer = p.st; c.brake = 0; c.handbrake = 0; c.throttle = v.speed < -2 ? 0 : -.5; a.braking = false; p.vt = 0; p.i = 0; }
  /** another place on the network: the nearest lane that runs my way, else the nearest one and a turn */
  relocate(a: Agent, p: Pilot): boolean {
    const S = this.S, g = S.g, F = a.veh?.spec?.type === 'bicycle' ? 0 : LF.shared, ok = (l: number) => !(g.flags[l] & (LF.bus | F)) || g.kind[l] === 1, y = a.y; this.stat.reseats++;
    // lanes of my route first
    let n = g.nearest(a.fx, a.fz, { yaw: a.yaw, y, r: 9, strict: true, ok }); if (n && a.route) { const m = g.nearest(a.fx, a.fz, { yaw: a.yaw, y, r: 9, strict: true, ok: l => ok(l) && S.laneCost(a, l) < 1e5 }); if (m && m.d < n.d + 4) n = m; } if (!n || n.d > 4.5) { const m = g.nearest(a.fx, a.fz, { yaw: a.yaw, y, r: 5, strict: true, connectors: true, ok }); if (m && (!n || m.d < n.d - 1.5)) n = m; }
    if (n) { const c = n.tx * a.tx + n.tz * a.tz; if (c > .45) { this.sit(a, p, n.l, n.s, n.lat); p.turn = 0; return true; } }
    n = g.nearest(a.fx, a.fz, { y, r: 16, ok }); if (!n) return false; const c = n.tx * a.tx + n.tz * a.tz; this.sit(a, p, n.l, n.s, n.lat); if (c < .4) { p.turn = 1; p.turnT = p.legT = S.time; const r = n.tz * a.tx - n.tx * a.tz; p.side = c < -.7 ? (n.lat > 0 ? 1 : -1) /* half turn: towards the lane */ : r >= 0 ? 1 : -1; this.stat.turns++; } return true; }
  private sit(a: Agent, p: Pilot, l: number, s: number, lat: number) { const g = this.S.g, E = this.T.behave.edges(l), m = clamp(lat, -E[0] + a.hw + .2, E[1] - a.hw - .2); this.S.reseat(a, l, Math.min(g.len[l], s + a.of), clamp(m, -2.6, 2.6), 8 + a.v * 1.6); p.err = lat - a.lat; p.lost = 0; }
  /** three-point turn by hand: forward with full lock to the edge, back with the opposite lock, until the nose points down the lane */
  private turning(a: Agent, v: any, p: Pilot, dt: number) {
    const S = this.S, c = v.ctrl, t = S.time - p.legT; if (Math.abs(p.ang) < .75 || S.time - p.turnT > 30) { p.turn = 0; p.lost = 0; p.vt = Math.max(0, v.speed); return; } const nose = a.hl + .5, x = a.cx + a.tx * nose, z = a.cz + a.tz * nose, l = a.segs[a.segAt(a.S - a.of, a.cur)].l, E = this.T.behave.edges(l), q = S.g.project(l, p.turn > 0 ? x : a.cx - a.tx * nose, p.turn > 0 ? z : a.cz - a.tz * nose, undefined); const off = q.d > 1 && (q.lat > E[1] - .15 || q.lat < -E[0] + .15) && ((p.turn > 0 ? 1 : -1) * ((-q.tz) * a.tx + q.tx * a.tz) * Math.sign(q.lat) > .1);
    const sp = v.speed, hit = p.turn > 0 ? !!S.hits(a, a.cx + a.tx * (.5 + sp * .7), a.cz + a.tz * (.5 + sp * .7), a.tx, a.tz, .02) : this.behind(a, v, .6 + Math.abs(sp) * .6); c.handbrake = 0; const u = p.side * p.turn; p.st += clamp(u - p.st, -4 * dt, 4 * dt); c.steer = p.st;
    if ((off || hit || (Math.abs(sp) < .2 && t > 1.6 && p.stuck > 1.5)) && t > .4) { if (Math.abs(sp) > .3) { c.throttle = 0; c.brake = .6; return; } p.turn = -p.turn; p.legT = S.time; p.stuck = 0; p.lost = 0; return; } p.stuck = Math.abs(sp) < .2 ? p.stuck + dt : 0; c.brake = 0; c.throttle = Math.abs(sp) > 2.3 ? 0 : .38 * p.turn; a.braking = false; a.ind = p.side as 1 | -1; }
}
