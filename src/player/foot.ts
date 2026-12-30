// Walking, running, jumping, landing, sliding. Everything horizontal is a heading + a speed that respond with limited acceleration, so the body has weight but answers within a frame or two.
import { SPRING } from '../game/live/sabor/food';
import { LAYER, PS, type V3Like } from '../core/types';
import { clamp, damp, sat, wrapAngle } from '../core/math';
import { approach, curve, remap, rightX, rightZ } from './util';
import type { Mode, Player, State } from './player';
import type { Character } from '../phys/character';
import type { Phys } from '../phys/service';

const G = 9.81, STAND = 1.72, CROUCH = 1.14, MAX_LIFT_SPEED = 3.5;
/** friction of a sliding body on a surface (dry); wet ground loses a third */
const SLIP: Record<number, number> = { [PS.grass]: .42, [PS.soil]: .5, [PS.sand]: .6, [PS.gravel]: .52, [PS.concrete]: .72, [PS.asphalt]: .78, [PS.stone]: .66, [PS.tile]: .5, [PS.metal]: .45, [PS.wood]: .55, [PS.brick]: .7, [PS.glass]: .3, [PS.foliage]: .45, [PS.adobe]: .6 };
const LOOSE = new Set<number>([PS.sand, PS.gravel, PS.soil]);
/** how much of an impact the ground takes away */
export const SOFT: Record<number, number> = { [PS.sand]: .74, [PS.grass]: .9, [PS.soil]: .88, [PS.foliage]: .6, [PS.fabric]: .55, [PS.carpet]: .92, [PS.gravel]: .93, [PS.water]: .35, [PS.rubber]: .8 };

export class Foot implements State {
  readonly name = 'foot'; readonly mode: Mode = 'foot';
  /** scripted final heading */ faceTo: number | null = null;
  sp = 0; dir = 0; private w = 0; private pivot = false; private coyote = 0; private prep = 0; private prepV = 0; private jumping = false; private fallV = 0; private apexY = 0; slowK = 1; private slowHold = 0; private jam = 0; private tired = false; private restT = 0;
  sliding = false; private slideT = 0; private slide = [0, 0, 0]; private hugT = 0; private bumpT = new Map<number, number>(); private edgeT = 0; private probeT = 0; private flipT = 0; private vent = 0;
  /** seconds during which a full-body clip owns the legs */ private full = 0; private roll = -1; private rollK = 1; private piv = -1; private pivYaw = 0; private pivK = 1; private jumpRun = false; private slideQ = [0, 0, 0, 1]; private slideN = [0, 1, 0]; private brink = false;
  /** drawn ground height and its rate; slope over one stride */ private gy = 0; private gv = 0; private slope = 0; private rough = 0; private hang = 0; private placed = true;
  private releaseGap = 0;
  constructor(private P: Player) { }
  /** Ground under the body averaged over the length of a stair tread (triangular window, two treads wide): stairs become a ramp and a kerb a bevel, without any lag. Relative to the feet. */
  private level(dt: number): number {
    const P = this.P, ph = P.ctx.physics!, p = P.p, C = P.char!, n = C.groundNormal;
    const v = Math.hypot(P.act[0], P.act[2]), dx = v > .4 ? P.act[0] / v : Math.sin(P.y1), dz = v > .4 ? P.act[2] / v : Math.cos(P.y1);
    const bank = n[1] > .6 && n[1] < .99999, grade = n[1] > .6 ? -(n[0] * dx + n[2] * dz) / n[1] : 0;
    const checkPlane = bank || Math.abs(P.plat[1]) > .0001;
    let planar = checkPlane;
    const at = (s: number): number => {
      const h = ph.raycast([p[0] + dx * s, p[1] + .5, p[2] + dz * s], [0, -1, 0], bank ? 1.2 : .95, LAYER.world | LAYER.dynamic | LAYER.vehicle, C.body);
      if (!h || h.normal[1] < .5) return NaN;
      if (planar && (h.body !== C.groundBody || h.normal[0] * n[0] + h.normal[1] * n[1] + h.normal[2] * n[2] < .9999)) planar = false;
      // The platform collider moves later in the tick. Sample where it will be drawn.
      const y = h.point[1] - p[1] + (h.body === C.groundBody ? P.plat[1] * dt : 0);
      return y > .4 ? NaN : y;
    };
    const f = at(.29), b = checkPlane ? at(-.29) : this.rough > 0 ? 0 : at(-.12);
    // Two ends that agree with the support plane give the exact triangular
    // average. Use the full tread window for steps and breaks in the grade.
    if (planar && Math.abs(f - b - grade * .58) < .005 && Math.abs(f + b) < .4) {
      this.slope += (grade - this.slope) * (1 - Math.exp(-dt * 9));
      this.rough = 0;
      return (f + b) * .5;
    }
    if (!(Math.abs(f) < .012) || !(Math.abs(b) < .012) || Math.abs(P.act[1]) > .05) this.rough = .4;
    if ((this.rough -= dt) <= 0) { this.slope = grade; return 0; }
    let sum = 0, w = 0, lo = 0, hi = 0;
    for (let i = -4; i <= 4; i++) {
      const h = i === 4 ? f : i === -4 && checkPlane ? b : at(i * .0725), k = 1 - Math.abs(i) / 4.2;
      const y = isFinite(h) ? h : 0;
      sum += y * k; w += k;
      if (i === -4) lo = y; if (i === 4) hi = y;
    }
    this.slope += ((hi - lo) / .58 - this.slope) * (1 - Math.exp(-dt * 9));
    return sum / w;
  }
  /** A warp has no velocity. Normal state changes keep the movement already
   * applied this tick, for example the final stride of a vault. */
  reset() {
    this.resetMotion();
    this.P.plat.fill(0); this.P.act.fill(0);
    // A buffered landing jump belongs to the floor we were falling toward.
    this.P.intent.jumpT = 9;
  }
  private resetMotion() {
    const P = this.P;
    this.gy = this.apexY = P.p[1]; this.placed = true;
    this.gv = this.slope = this.rough = this.sp = this.w = 0;
    this.releaseGap = this.coyote = this.hang = this.jam = this.easeT = this.prep = this.fallV = 0;
    this.lungeT = this.full = this.soft = this.slowHold = 0;
    this.pivot = this.jumping = this.sliding = this.brink = false;
    this.faceTo = null;
    this.slowK = 1;
    this.roll = this.piv = -1;
    P.air = 0; P.tilt = null;
  }
  begin(o?: { speed?: number; dir?: number; vy?: number }) {
    const P = this.P; this.resetMotion(); if (o?.speed) { this.sp = o.speed; this.dir = o.dir ?? P.y1; P.v[0] = Math.sin(this.dir) * this.sp; P.v[2] = Math.cos(this.dir) * this.sp; } else { P.v[0] = P.v[2] = 0; this.dir = P.y1; } P.v[1] = o?.vy ?? 0; if (P.v[1] > .2) { this.jumping = true; P.grounded = false; } P.char?.teleport(P.p); if (P.crouching && !P.char?.setHeight(CROUCH)) P.crouching = false; else if (!P.crouching) this.stand();
  }
  end(n: State) { const P = this.P; this.faceTo = null; P.sprinting = false; P.tilt = null; if (n !== P.climb) P.base(null); }
  private stand() { const c = this.P.char; if (!c || c.setHeight(STAND)) { this.P.crouching = false; return true; } c.setHeight(CROUCH); this.P.crouching = true; return false; }
  crouch(on: boolean) { const P = this.P; if (on === P.crouching) return true; if (on) { P.crouching = true; P.char?.setHeight(CROUCH); return true; } return this.stand(); }
  /** short loss of speed (landing, stumble): k = remaining share, hold = seconds before it recovers */
  slow(k: number, hold: number) { this.slowK = Math.min(this.slowK, k); this.slowHold = Math.max(this.slowHold, hold); }
  /** a door leaf in front of us is still swinging: walk with it */ ease(v: number) { this.easeV = v; this.easeT = .14; } private easeV = 9; private easeT = 0;
  stagger(d: V3Like, k = 1) { const P = this.P, l = Math.hypot(d[0], d[2]) || 1; P.ext[0] += d[0] / l * 1.9 * k; P.ext[2] += d[2] / l * 1.9 * k; this.sp *= Math.max(0, 1 - .7 * k); this.slow(1 - .65 * sat(k), .25 + .3 * k); const e: any = P.ent; if (e.stumble) e.stumble(d, k); else { const back = d[0] * Math.sin(P.y1) + d[2] * Math.cos(P.y1) < 0; if (k > .5 && back && this.sp < 2.5) { P.play('stagger_b', { fade: .08, speed: 1.3 }); this.full = .75; } else P.play(['hit_body_f', 'stagger_b'], { upper: true, fade: .08 }); } P.cam.impulse(d, .35 * k); }

  /** heading that combat wants for the body (target, crosshair) */ private face: number | null = null; private lungeT = 0; private lv = [0, 0]; private lf: number | null = null;
  /** velocity and heading asked for by a blow or a dodge */
  lunge(v: V3Like, face: number | null) { this.lungeT = .06; this.lv[0] = v[0]; this.lv[1] = v[2]; this.lf = face; }

  private soft = 0; /** landing with a wing: the legs run the speed out instead of stopping dead */ runOut(t: number) { this.soft = t; } /** a full-body clip owns the legs for t seconds */ hold(t: number) { this.full = t; }
  /** the capsule stands `up` metres above what is drawn as the ground */ sink(up: number) { this.gy = this.P.p[1] - up; this.P.lift = -up; }
  /** the body comes upright from a lean, up = its axis in the world */ recover(up: ArrayLike<number>) { const P = this.P; for (let i = 0; i < 3; i++) this.slideN[i] = up[i]; if (up[1] < .999) { P.tilt = [0, 0, 0, 1]; this.lie(1 / 240); } }

  // ---- how fast do we want to go
  private wish(dt: number): number {
    const P = this.P, I = P.intent, m = P.leads.spec(P.who).move; if (I.mag < .02) { P.sprinting = false; return 0; } if (I.cap) { P.sprinting = I.cap > 4.2; return I.cap; }
    const hud: any = (P.ctx.combat as any)?.hud, aim = P.aiming, pad = P.ctx.input.lastDevice === 'pad' || I.mag < .97, indoor = P.tight > .5; let v = pad ? curve(I.mag, [0, 0, .15, .5, .5, m.walk, .75, m.brisk, .97, m.jog]) : I.walk ? m.walk : m.jog; if (indoor && !I.sprint) v = Math.min(v, m.brisk * .84);
    let run = I.sprint && !aim && !P.crouching && !this.tired && I.mag > .5 && P.vitals.legs > .5; if (run) v = indoor ? m.jog : m.sprint * (P.energy > 0 ? SPRING : 1); else if (I.sprint && this.tired && !aim) v = m.jog * 1.18; if (aim) v = Math.min(v, I.sprint ? 2.5 : 1.7); else if (this.face !== null) v = Math.min(v, hud?.guard ? 1.5 : I.sprint ? 3.4 : 2.3); if (P.crouching) v = Math.min(v, I.sprint ? 2.5 : 1.4);
    if ((this.easeT -= dt) > 0) v = Math.min(v, this.easeV); v *= .55 + .45 * P.vitals.legs; const dp = P.depth; if (dp > .18) { v = Math.min(v, curve(dp, [.18, 6.5, .4, 3.4, .7, 1.7, 1.1, .95])); if (dp > .55) run = false; } P.sprinting = run && v > m.jog + .3; return v;
  }
  private stamina(dt: number) { const P = this.P, m = P.leads.spec(P.who).move; if (P.sprinting && this.sp > m.jog + .4) { if (!(P.energy > 0)) P.stamina = Math.max(0, P.stamina - dt / m.stamina); this.restT = 0; if (P.stamina <= 0) this.tired = true; } else { this.restT += dt; if (this.restT > .7) P.stamina = Math.min(1, P.stamina + dt / (this.sp < .4 ? 7 : this.sp < 2.1 ? 10 : 20)); if (this.tired && P.stamina > .28) this.tired = false; } }

  private floorNear() {
    const P = this.P, p = P.p;
    const hit = P.ctx.physics?.raycast([p[0], p[1] + .2, p[2]], [0, -1, 0], .62, LAYER.world | LAYER.dynamic | LAYER.vehicle, P.char?.body);
    return !!hit && hit.normal[1] > .66;
  }

  /** something to climb over right in front, for the help on the screen */ get hurdle(): boolean { return this.P.grounded && !!this.probeClimb(this.P.y1, false); }
  private probeClimb(yaw: number, air: boolean) {
    const P = this.P, plan = P.climb.probe(yaw, air);
    // A passing landing door can look waist-high from a moving cabin.
    // Keep the jump inside that lift and let its doors open normally.
    if (plan && (P.ctx.physics as Phys | undefined)?.userOf?.(plan.body)?.lift?.inside?.(P.p, .05)) return null;
    if (plan && plan.h > 1) {
      // From inside a lift the probe can find the top of its own roof.
      // A ledge cannot be reached through its underside, even in mid-jump.
      const p = P.p, h = P.ctx.physics?.raycast([p[0], p[1] + .8, p[2]], [0, 1, 0], plan.h - .8, LAYER.world | LAYER.dynamic | LAYER.vehicle | LAYER.glass, P.char?.body);
      if (h && h.body === plan.body && h.normal[1] < -.5) return null;
    }
    return plan;
  }

  /** Keep the authored motion until the feet leave the ground. A roll or
   * planted turn must not resume partway through its old stride on landing. */
  private leaveStride() {
    const P = this.P;
    if (this.roll >= 0 && !P.crouching && !this.jumping) this.stand();
    if (this.piv >= 0) this.dir = this.sp > .05 ? Math.atan2(P.v[0], P.v[2]) : P.y1;
    this.piv = this.roll = -1;
    this.pivot = false;
    this.finishStride(.14);
  }
  private finishStride(fade: number) {
    // A jump started during the last frames already owns the action slot.
    if (this.prep > 0 || this.jumping) return;
    this.full = 0;
    this.P.unplay(fade);
  }

  fixed(dt: number) {
    const P = this.P, I = P.intent, C = P.char, m = P.leads.spec(P.who).move, ph = P.ctx.physics; const scale = P.crouching ? .82 : 1; this.flipT -= dt; this.vent -= dt;
    if (P.waterY > -1e8 && P.depth > 1.3 * scale) { P.go(P.swim, { vy: P.v[1] }); P.swim.fixed(dt); return; }
    // A warp can preserve the previous grounded flag. Only a real support
    // at the new position can grant the first jump or its grace period.
    if (this.placed) {
      this.placed = false;
      if (P.grounded && C && ph && !this.floorNear()) P.grounded = false;
    }
    if (I.coverTap && !this.sliding && P.grounded) { I.coverTap = false; if (P.coverS.enter()) { P.coverS.fixed(dt); return; } }
    if (I.crouchTap || I.crouchHeld != null && I.crouchHeld !== P.crouching) {
      I.crouchTap = false;
      if (P.grounded && this.prep <= 0) this.crouch(I.crouchHeld ?? !P.crouching);
    }
    if (P.crouching && !I.crouchHeld && I.sprint && I.mag > .7 && !I.cap && !P.aiming && this.sp > 1.2) this.crouch(false); P.crouchK = damp(P.crouchK, P.crouching ? 1 : 0, 9, dt);
    if (this.full > 0) this.full -= dt; this.brink = false; if (P.crouching && P.grounded && I.mag > .3 && !I.scripted && !P.aiming) { const st = P.state; this.brink = P.climb.brink(I.yaw, dt, I.mag > .4); if (P.state !== st) { P.state.fixed(dt); return; } }
    if (this.slowHold > 0) this.slowHold -= dt; else this.slowK = Math.min(1, this.slowK + dt * 2.6);

    const H: any = (P.ctx.combat as any)?.hud; this.face = H && typeof H.face === 'number' && !P.inventory.carrying ? H.face : null;
    // --- slope and stairs
    let want = this.brink ? 0 : this.wish(dt) * this.slowK; const n = C?.groundNormal, flat = !P.grounded || !n || this.sp < .3; const grade = flat ? 0 : clamp(this.slope, -1.2, 1.2);
    want *= grade > 0 ? 1 / (1 + .82 * grade * (want > m.jog ? 1.2 : 1)) : curve(-grade, [0, 1, .12, 1.03, .4, .9, .9, .62]);

    // --- jump / climb
    if (P.grounded) this.coyote = .11; else this.coyote -= dt; this.edgeT -= dt;
    if (this.prep > 0) { this.prep -= dt; if (this.prep <= 0) this.leap(); }
    else if (I.jumpT < .16 && !this.sliding && !P.aiming && !P.duel && !H?.guard) {
      if (P.grounded || this.coyote > 0) {
        const plan = this.probeClimb(I.mag > .1 ? I.yaw : P.y1, false);
        if (plan) { I.jumpT = 9; P.go(P.climb, plan); P.climb.fixed(dt); return; }
        if (I.jump() && ((!P.crouching && this.roll < 0) || this.stand())) {
          const run = this.jumpRun = this.sp > 2;
          this.prep = run ? .065 : .13;
          if (run) P.play('jump_run', { fade: .09, from: .125, speed: 1.15, next: 'jump_run_loop' });
          else P.play('jump_start', { fade: .08, from: .19, speed: 1.6, next: 'jump_loop' });
          this.full = 9;
        }
      }
    }
    if (!P.grounded && P.air > .1 && (this.probeT -= dt) <= 0 && (I.jumpHeld || I.mag > .4) && !P.aiming) { this.probeT = .05; const y = I.mag > .1 ? I.yaw : P.y1; if (Math.abs(wrapAngle(y - P.y1)) < 1.2) { const plan = this.probeClimb(y, true); if (plan) { P.go(P.climb, plan); P.climb.fixed(dt); return; } } }

    // --- horizontal response
    const walker = C as Character | null, contact = walker?.wall;
    let steer = I.yaw;
    if (this.jam > .034 && contact && Math.abs(contact.normal[1]) < .38 && P.grounded && !I.scripted && !this.sliding && this.roll < 0 && this.piv < 0 && this.lungeT <= 0) {
      // Keep walking along the wall. The pressure into it is limited to
      // the pace of the moving surface plus a small push to stay in contact.
      const n = contact.normal, len = Math.hypot(n[0], n[2]), nx = n[0] / len, nz = n[2] / len;
      const x = Math.sin(steer) * want, z = Math.cos(steer) * want;
      const inward = -(x * nx + z * nz), extra = inward - Math.max(0, -P.act[0] * nx - P.act[2] * nz) - 1.1;
      if (inward < .02 && Math.hypot(P.act[0], P.act[2]) < .08) {
        // Static pressure is not momentum. Back away on the first tick,
        // without turning the push into a sideways step at a wall or corner.
        this.sp = P.v[0] = P.v[2] = 0;
      } else if (extra > 0) {
        const tx = x + nx * extra, tz = z + nz * extra;
        steer = Math.atan2(tx, tz); want = Math.hypot(tx, tz);
      }
    }
    const wet = 1 - .16 * sat(P.ctx.env?.state?.wet ?? 0) * (P.inside ? 0 : 1), air = !P.grounded && P.air > .09; let vx = P.v[0], vz = P.v[2];
    if (this.sliding) { this.steep(dt); if (P.state !== this) return; vx = P.v[0]; vz = P.v[2]; }
    else if (air) { const a = 2.6 * m.agility; if (I.mag > .02) { const tx = Math.sin(I.yaw) * Math.max(this.sp, 1.6), tz = Math.cos(I.yaw) * Math.max(this.sp, 1.6); vx += clamp(tx - vx, -a * dt, a * dt); vz += clamp(tz - vz, -a * dt, a * dt); } this.sp = Math.hypot(vx, vz); if (this.sp > .4) this.dir = Math.atan2(vx, vz); this.turn(I.mag > .1 ? I.yaw : P.y1, 2.6, 24, dt); }
    else if (this.roll >= 0) { // over the shoulder: the clip sets the pace
      const a = P.rootAt('land_roll', this.roll)?.[2] ?? this.roll * 2;
      this.roll += dt * this.rollK;
      const b = P.rootAt('land_roll', this.roll)?.[2] ?? this.roll * 2;
      this.sp = Math.max(.6, (b - a) / dt * P.bodyScale);
      if (I.mag > .2) this.dir = wrapAngle(this.dir + clamp(wrapAngle(I.yaw - this.dir), -1.4 * dt, 1.4 * dt));
      this.turn(this.dir, 6, 60, dt);
      this.full = .1;
      vx = Math.sin(this.dir) * this.sp; vz = Math.cos(this.dir) * this.sp;
      P.crouchK = 1 - sat((this.roll - .75) * 4);
      if (this.roll > (I.mag > .3 ? .9 : 1.15)) {
        this.roll = -1;
        this.finishStride(.22);
        if (C && !P.crouching) this.stand();
      }
    }
    else if (this.piv >= 0) { // the planted turn of a runner: the clip carries on, plants, comes back
      const z0 = P.rootAt('pivot_run', this.piv)?.[2] ?? 0;
      this.piv += dt * 1.35;
      const r = P.rootAt('pivot_run', this.piv), v = ((r?.[2] ?? 0) - z0) / dt * this.pivK * P.bodyScale;
      P.y1 = wrapAngle(this.pivYaw + (r ? r[3] : Math.PI));
      vx = Math.sin(this.pivYaw) * v; vz = Math.cos(this.pivYaw) * v;
      this.sp = Math.abs(v); this.full = .1;
      if (this.piv > .64) {
        this.piv = -1; this.dir = P.y1;
        this.sp = Math.min(this.sp, Math.max(want, 1));
        vx = Math.sin(this.dir) * this.sp; vz = Math.cos(this.dir) * this.sp;
        this.finishStride(.14);
      } else if (this.piv > .3 && I.mag < .1) {
        this.piv = -1; this.sp = Math.min(this.sp, .5); this.dir = P.y1;
        this.finishStride(.25);
      }
    }
    else if (this.lungeT > 0 && !I.scripted) { // a blow or a dodge: combat sets pace and heading, the stick only nudges
      this.lungeT -= dt; const L = this.lv, k = I.mag > .02 ? Math.min(want, 1.6) * .35 : 0, tx = L[0] + Math.sin(I.yaw) * k, tz = L[1] + Math.cos(I.yaw) * k, dx = tx - vx, dz = tz - vz, l = Math.hypot(dx, dz), a = 42 * wet * dt; if (l > a) { vx += dx / l * a; vz += dz / l * a; } else { vx = tx; vz = tz; } this.sp = Math.hypot(vx, vz); if (this.sp > .2) this.dir = Math.atan2(vx, vz); this.turn(this.lf ?? P.y1, 14, 160, dt); this.pivot = false;
    }
    else if ((P.aiming || P.cam.firstPerson || this.face !== null) && !I.scripted) {
      // strafing: velocity is free, the body faces the target
      const tx = I.mag > .02 ? Math.sin(steer) * want : 0, tz = I.mag > .02 ? Math.cos(steer) * want : 0, dx = tx - vx, dz = tz - vz, l = Math.hypot(dx, dz), a = (want > 3.5 ? 7 : 11) * dt; if (l > a) { vx += dx / l * a; vz += dz / l * a; } else { vx = tx; vz = tz; } this.sp = Math.hypot(vx, vz); if (this.sp > .2) this.dir = Math.atan2(vx, vz);
      const ay = this.face ?? P.cam.yaw, off = Math.abs(wrapAngle(ay - P.y1)); if (this.sp > .25 || off > (P.aiming ? .8 : this.face !== null ? .12 : .55)) this.hugT = .35; if (this.hugT > 0) { this.hugT -= dt; this.turn(ay, 9, 80, dt); if (off < .03) this.hugT = 0; } else this.w = 0; this.pivot = false;
    } else {
      const moving = I.mag > .02 && want > .05; if (this.sp < .12 && moving) this.dir = steer; const d = moving ? wrapAngle(steer - this.dir) : 0, ad = Math.abs(d);
      if (moving) {
        if (!this.pivot && ad > 2.05 && this.sp > 1.7) {
          this.pivot = true;
          if (P.grounded && this.sp > 3.4 && ad > 2.45 && P.rootAt('pivot_run', 0)) {
            this.pivot = false; this.piv = 0; this.pivYaw = this.dir;
            this.pivK = clamp(this.sp / (3.7 * 1.35), .7, 1.25); P.y1 = this.dir;
            if (this.prep <= 0) { P.play('pivot_run', { fade: .09, speed: 1.35 }); this.full = .2; }
          }
        }
        if (this.pivot) { this.sp = Math.max(0, this.sp - 12.5 * wet * dt); if (this.sp < .5) { this.pivot = false; this.dir = steer; this.sp = Math.max(this.sp, .3); } else if (ad < 1.4) this.pivot = false; this.turn(steer, 9.5, 90, dt); }
        else {
          /* a sharp corner is taken tighter than a gentle bend; scripted walks keep their line */ const lat = (13.5 + (I.scripted ? 0 : 11 * sat((ad - .3) / .7))) * wet, rate = Math.min(10, lat / Math.max(this.sp, 1)); this.dir = wrapAngle(this.dir + clamp(d, -rate * dt, rate * dt)); const bend = ad > .35 ? 1 - .42 * sat((ad - .35) / 1.4) * sat((this.sp - 1.5) / 3) : 1; const align = .22 + .78 * sat(Math.cos(wrapAngle(this.dir - P.y1)) * 1.25 - .15), t = want * bend;
          this.sp = this.sp < t ? Math.min(t, this.sp + curve(this.sp, [0, 8.5, 1.4, 7.4, 3, 5.2, 4.5, 3.6, 6.4, 2.4]) * (this.sp < 1 ? align : .5 + .5 * align) * wet * dt) : Math.max(t, this.sp - (this.sp > want + .8 ? 6.5 : 4.5) * dt);
          this.turn(this.dir, remap(this.sp, 1, 6, 9.5, 5.5), 85, dt);
        }
      } else { this.pivot = false; this.soft -= dt; this.sp = Math.max(0, this.sp - (this.soft > 0 ? 3.7 : I.scripted ? this.sp > 4 ? 9 : 10.5 : this.sp > 4 ? 15 : 13) * wet * dt); if (this.faceTo !== null) { this.turn(this.faceTo, 5.5, 45, dt); } else if (this.sp > .3) this.turn(this.dir, 6, 60, dt); else this.w *= Math.exp(-dt * 16), P.y1 = wrapAngle(P.y1 + this.w * dt); }
      if (moving) this.faceTo = null; vx = Math.sin(this.dir) * this.sp; vz = Math.cos(this.dir) * this.sp;
    }

    // --- vertical
    let vy = P.v[1]; if (P.grounded && vy <= .05) vy = 0; else { vy -= G * dt; vy += .0026 * vy * vy * dt * (vy < 0 ? 1 : 0); this.fallV = Math.max(this.fallV, -vy); }
    if (this.sliding) vy = P.v[1];
    // --- move the capsule
    const p = P.p, ox = p[0], oy = p[1], oz = p[2], was = P.grounded;
    let biasY = 0;
    if (C) {
      P.wish3[0] = vx + P.ext[0]; P.wish3[2] = vz + P.ext[2];
      if (!this.jumping) this.releaseGap = 0;
      else if (C.grounded && P.plat[1] < 0) {
        // A descending floor advances one tick below the capsule. The
        // walker also needs +0.1 m/s in world space to release that floor.
        // Remove both offsets as the visual step blend fades, keeping
        // the original jump velocity and clearance under the moving roof.
        biasY = Math.max(0, .101 - vy);
        P.lift -= biasY * dt;
        this.releaseGap = clamp(-P.lift, 0, (biasY + Math.min(MAX_LIFT_SPEED, -P.plat[1])) * dt);
      } else if (this.releaseGap > 0) {
        const left = clamp(-P.lift, 0, this.releaseGap);
        biasY = (left - this.releaseGap) / dt;
        this.releaseGap = left;
      }
      P.wish3[1] = vy + biasY;
      if (was && !this.sliding && !I.scripted && this.prep <= 0 && this.piv < 0 && this.roll < 0 && this.lungeT <= 0)
        P.wish3[1] += this.kerbSpeed(walker!, vx, vz, dt);
      C.push = P.sprinting ? 1.6 : 1; C.move(P.wish3, dt);
      p[0] = C.pos[0]; p[1] = C.pos[1]; p[2] = C.pos[2];
      P.grounded = C.grounded && (vy <= .1 || vy < (walker?.groundVel?.[1] ?? 0));
      if (P.grounded) { P.groundSurface = C.groundSurface; this.hang = 0; }
      else if (was && vy <= .1 && !this.jumping && !this.sliding && this.hang < .16) {
        // The round sole hangs on the edge of a step for a moment.
        this.hang += dt;
        if (this.floorNear()) P.grounded = true;
      }
    }
    else { p[0] += (vx + P.ext[0]) * dt; p[2] += (vz + P.ext[2]) * dt; const f = P.floorAt(p[0], p[1] + .4, p[2], 60); p[1] += vy * dt; if (p[1] <= f + .02 || (was && vy <= 0 && p[1] - f < .4)) { p[1] = f; P.grounded = true; } else P.grounded = false; }
    if (P.grounded) {
      const g = walker?.groundVel;
      if (g) {
        P.plat[0] = g[0]; P.plat[1] = g[1]; P.plat[2] = g[2];
        const w = walker!.groundTurn;
        if (w) { P.y1 = wrapAngle(P.y1 + w * dt); this.dir = wrapAngle(this.dir + w * dt); }
      } else if (C?.groundBody && ph) ph.velAt(C.groundBody, p, P.plat);
      else P.plat.fill(0);
    } else {
      // Jolt carries horizontal platform momentum with a little air drag.
      // Its velocity is relative to that carry, which changes every tick.
      if (C && (P.plat[0] || P.plat[2])) {
        P.plat[0] = (p[0] - ox) / dt - C.vel[0];
        P.plat[2] = (p[2] - oz) / dt - C.vel[2];
      }
      P.plat[1] = 0;
    }
    const ax = (p[0] - ox) / dt - P.plat[0], ay = (p[1] - oy) / dt - P.plat[1] - biasY, az = (p[2] - oz) / dt - P.plat[2]; P.act[0] = ax; P.act[1] = ay; P.act[2] = az;
    // what is drawn follows the averaged ground: the capsule hops over steps, body and camera glide
    if (was && P.grounded && C) {
      const line = p[1] + this.level(dt), prev = this.gy + P.plat[1] * dt;
      this.gy = prev + this.gv * dt;
      const e = line - this.gy;
      // When the last tread levels out, remove the upward/downward velocity
      // as we meet the landing. It must not carry the feet through the floor.
      if (Math.abs(e) > .5) { this.gy = line; this.gv = 0; }
      else if ((line - prev) * e <= 0) { this.gy = line; this.gv = (line - prev) / dt; }
      else { this.gy += e * .42; this.gv += e * .11 / dt; }
      P.lift = clamp(this.gy - p[1], -.42, .42);
    } else {
      // Touchdown can precede the descending floor's integration by one
      // tick. Seat the drawn feet immediately without moving the capsule.
      if (P.grounded && C && P.plat[1] < -.0001 && C.groundNormal[1] > .999) P.lift = clamp(this.level(dt), P.plat[1] * dt, 0);
      this.gy = p[1] + P.lift; this.gv = 0; this.slope *= .9;
    }

    // --- blocked by something: lose the momentum, react to hard hits
    const cmd = Math.hypot(vx, vz), hx = cmd ? vx / cmd : 0, hz = cmd ? vz / cmd : 0;
    const got = ax * hx + az * hz, W = walker?.wall;
    if (W && Math.abs(W.normal[1]) < .38 && cmd > 0) {
      const n = W.normal, len = Math.hypot(n[0], n[2]), nx = n[0] / len, nz = n[2] / len;
      const into = -(vx * nx + vz * nz), closing = Math.min(into, W.speed);
      this.jam = was && cmd > .8 && closing > .1 ? this.jam + dt : 0;
      if (this.jam > .034 || air) {
        const hit = this.jam > .034 && closing > 4.4 && this.vent <= 0 && !P.interact.gives(W.body) && this.crash(closing, hx, hz);
        // Discard blocked momentum in both control modes, preserving the
        // tangential component. A character in flight has no ground to push off.
        const lost = hit ? into : air ? closing : into - Math.max(0, -ax * nx - az * nz) - 1.1;
        if (lost > 0) {
          const keep = hit ? this.sp / cmd : 1; // stagger slows the part that can still slide
          vx = (vx + nx * lost) * keep; vz = (vz + nz * lost) * keep;
          this.sp = Math.hypot(vx, vz);
          if (this.sp > .2) this.dir = Math.atan2(vx, vz);
        }
      }
    } else if (cmd > .8 && was && got < cmd * .55) {
      this.jam += dt;
      if (this.jam > (W ? .14 : .034)) {
        this.sp = Math.max(Math.min(this.sp, Math.max(got, 0) + 1.1), .6);
        vx *= this.sp / cmd; vz *= this.sp / cmd;
      } else if (W && C) this.step(hx, hz, cmd, dt);
    } else this.jam = 0;
    P.v[0] = vx; P.v[2] = vz; P.v[1] = vy;
    // A lunge already resolves contact at the authored impact frame. The walking
    // bump would replace the punch with a shoulder check and provoke a second reaction.
    const fight = (P.ent as any).fight;
    if (cmd > .5 && this.lungeT <= 0 && !fight?.move && !fight?.guard && !(fight?.dodge > 0)) this.people(dt, cmd, hx, hz);

    // --- air, landing, steep ground
    if (!P.grounded) {
      if (this.roll >= 0 || this.piv >= 0) this.leaveStride();
      P.air += dt; if (p[1] > this.apexY) this.apexY = p[1];
      // A ceiling stops ascent relative to itself. Both the roof and the
      // jumper can already be travelling downwards in world coordinates.
      if (this.jumping && W && W.normal[1] < -.9 && ph) P.v[1] = Math.min(vy, ph.velAt(W.body, W.point, P.wish3)[1]);
      else if (vy > 0 && ay < vy * .3 && this.jumping) P.v[1] = Math.min(vy, .2);
      this.onSteep(dt, C?.groundNormal, C?.groundSurface ?? 0);
    }
    else {
      if (!was) {
        const before = this.sp;
        // A fast lift may catch us while we are still rising in world space.
        this.land(this.sliding ? this.fallV : Math.max(0, (this.fallV || -vy) + P.plat[1]));
        // First-person and aiming use the velocity vector on the next tick.
        // Carry the same landing deceleration as the heading/speed controller.
        if (P.state === this && this.sp < before) {
          P.v[0] *= this.sp / before; P.v[2] *= this.sp / before;
        }
      }
      P.v[1] = 0; P.air = 0; this.jumping = false; this.fallV = 0; this.apexY = p[1]; const q = C?.groundNormal; if (q && LOOSE.has(P.groundSurface) && q[1] < .755 && q[1] > .2) this.onSteep(dt, q, P.groundSurface); else if (this.sliding) { this.slideT -= dt * 3; if (this.slideT <= 0) { this.sliding = false; this.sp = Math.min(5, Math.hypot(P.v[0], P.v[2])); this.dir = this.sp > .3 ? Math.atan2(P.v[0], P.v[2]) : P.y1; this.slow(.55, .2); } }
    }
    this.stamina(dt); this.lie(dt); this.pose();
  }
  /** At a shallow angle Jolt can slide along a tread instead of stepping
   * up. Sweep the padded sole over the next ordinary stride and ask the
   * walker for only the missing rise. It still resolves the entire move. */
  private kerbSpeed(C: Character, vx: number, vz: number, dt: number): number {
    const P = this.P, p = P.p, a = P.act, w = C.wall;
    const dx = P.v[0] - a[0], dz = P.v[2] - a[2], lostSq = dx * dx + dz * dz;
    // Only a small, completely blocked component across the edge. Leave
    // head-on impacts, steering away, moving platforms and pushes alone.
    if (lostSq < .018 || lostSq > .25 * (vx * vx + vz * vz) || vx * dx + vz * dz < .5 * lostSq ||
        P.plat[0] || P.plat[1] || P.plat[2] || Math.abs(P.ext[0]) + Math.abs(P.ext[2]) > .02 ||
        w && w.point[1] > p[1] + .4) return 0;
    const ph = P.ctx.physics as Phys | undefined, body = w?.body ?? C.groundBody;
    if (!body || ph?.motionOf?.(body) !== 'static') return 0;
    const x = p[0] + vx * dt, z = p[2] + vz * dt;
    const radius = C.radius + .02, start = .45; // include the walker's contact padding
    const h = ph.sphereCast([x, p[1] + start + radius, z], [0, -1, 0], start + .01, radius, LAYER.world, C.body);
    if (!h || h.body !== body || h.normal[1] < .05 || h.normal[1] > .85) return 0;
    const rise = start - h.dist;
    const into = -(vx * h.normal[0] + vz * h.normal[2]);
    if (rise < -.004 || rise > .39 || into < .1 || Math.abs(a[0] * h.normal[0] + a[2] * h.normal[2]) > .04 + .1 * into) return 0;
    // Confirm a walkable top just inside the lip. A wall, steep bank or
    // overhang must never grant a boost.
    const top = ph.raycast([h.point[0] - .03 * h.normal[0], p[1] + .47, h.point[2] - .03 * h.normal[2]], [0, -1, 0], .46, LAYER.world, C.body);
    if (!top || top.body !== body || top.normal[1] < .95 || top.point[1] - p[1] > .38 + .001 || Math.abs(top.point[1] - h.point[1]) > .012) return 0;
    if (ph.overlap([x, top.point[1] + C.height - C.radius + .02, z], radius, LAYER.world | LAYER.vehicle | LAYER.glass | LAYER.dynamic).length) return 0;
    // At exact contact keep floor snapping off for this sweep. Otherwise
    // the solver can pull the sole back down before it crosses the lip.
    return Math.max(.101, rise / dt);
  }

  /** the round sole got caught on the edge of a step: lift it over by hand */
  private step(hx: number, hz: number, v: number, dt: number) {
    const P = this.P, ph = P.ctx.physics!, p = P.p, C = P.char!, me = C.body, go = Math.min(.12, v * dt + .025); let y = 0; for (const s of [.24, .31, .38]) { const h = ph.raycast([p[0] + hx * s, p[1] + .5, p[2] + hz * s], [0, -1, 0], .5, LAYER.world | LAYER.dynamic | LAYER.vehicle, me); if (h && h.normal[1] > .75 && h.point[1] - p[1] > .02 && h.point[1] - p[1] < .39) { y = h.point[1] - p[1]; break; } } if (!y) return;
    const x = p[0] + hx * go, z = p[2] + hz * go;
    // Check the top of the padded capsule at the full tread height before
    // lifting partway. A shoulder-height clearance test misses low lintels.
    const height = (C as Character).height ?? (P.crouching ? CROUCH : STAND);
    for (const q of height < 1.5 ? [.42, height - .26] : [.42, .95, height - .26]) {
      for (const b of ph.overlap([x, p[1] + y + q, z], .3, LAYER.world | LAYER.vehicle | LAYER.glass)) if (b !== me) return;
    }
    p[0] = x; p[1] += Math.min(y, .12) + .01; p[2] = z;
    C.teleport(p); P.grounded = true; C.grounded = true; this.jam = 0;
  }
  private wasAir = false;
  private pose() {
    const P = this.P, s = Math.sin(P.y1), c = Math.cos(P.y1), f = P.act[0] * s + P.act[2] * c, r = P.act[0] * rightX(P.y1) + P.act[2] * rightZ(P.y1), g = P.ent.gait, up = !P.grounded && !this.sliding && P.air > (this.jumping ? 0 : .16);
    // in the air the body hangs in its pose, long drops start to flail
    if (this.sliding) { P.base('slide_loop', { fade: .25 }); this.wasAir = true; } else if (up) { const v = -P.v[1]; if (v > 6.5) P.base('fall_loop', { fade: .35, force: true, speed: .8 + v * .05 }); else P.base(this.jumping ? this.jumpRun ? 'jump_run_loop' : 'jump_loop' : v > 4 ? 'fall_loop' : 'jump_loop', { fade: .25 }); this.wasAir = true; } else if (this.wasAir) { this.wasAir = false; P.base(null, { fade: .12 }); }
    const own = this.full > 0 || up || this.sliding, style = this.sliding ? 'slide' : up ? 'fall' : P.depth > .4 ? 'wade' : P.aiming ? 'aim' : P.duel ? 'fight' : P.vitals.legs < .75 ? 'injured' : this.tired ? 'tired' : P.inventory.carrying ? 'carry' : undefined;
    if (own) P.gait(0, 0, 0, this.full > 0 ? 0 : P.crouchK, style); else P.gait(damp(g.speed, f, 26, 1 / 60), damp(g.strafe, r, 26, 1 / 60), P.turn, P.crouchK, style);
  }
  /** sliding: the body lies back against the bank, so its up axis leans with the slope */
  private lie(dt: number) {
    const P = this.P, N = this.slideN, n = this.nrm, on = this.sliding, k = 1 - Math.exp(-dt * (on ? 9 : 7)); if (!on && !P.tilt) return; for (let i = 0; i < 3; i++) N[i] += ((on ? n[i] : i === 1 ? 1 : 0) - N[i]) * k; const l = Math.hypot(N[0], N[1], N[2]) || 1, s = Math.sin(P.y1), c = Math.cos(P.y1), lx = (N[0] * c - N[2] * s) / l, lz = (N[0] * s + N[2] * c) / l, ly = N[1] / l; if (!on && Math.abs(lx) + Math.abs(lz) < .02) { P.tilt = null; N[0] = N[2] = 0; N[1] = 1; return; }
    /* shortest rotation from +Y to the leaning up axis */ const w = 1 + ly, q = this.slideQ, m = Math.hypot(lz, lx, w) || 1; q[0] = lz / m; q[1] = 0; q[2] = -lx / m; q[3] = w / m; P.tilt = q;
  }
  /** acceleration-limited turn that arrives without overshoot */
  private turn(target: number, max: number, acc: number, dt: number) { const P = this.P, d = wrapAngle(target - P.y1), a = Math.abs(d); const w = a < .1 ? d * 13 : Math.sign(d) * Math.min(max, Math.sqrt(1.7 * acc * a) * .82 + .4); this.w = approach(this.w, w, acc * 1.5 * dt); let s = this.w * dt; if (Math.abs(s) > a && s * d >= 0) { s = d; this.w = 0; } P.y1 = wrapAngle(P.y1 + s); }

  // ---- jumping and landing
  private leap() {
    const P = this.P, m = P.leads.spec(P.who).move;
    // Eligibility was checked when the press was consumed. The takeoff
    // animation can be longer than the remaining grace time at a ledge.
    this.prepV = (this.sp > 4 ? 3.3 : this.sp > 1.8 ? 3.35 : 3.15) * Math.sqrt(m.agility);
    // The walker already carries XZ. Include up to the fastest lift's
    // vertical speed without letting a flying prop launch the player.
    P.v[1] = this.prepV + clamp(P.plat[1], -MAX_LIFT_SPEED, MAX_LIFT_SPEED);
    if (P.crouching) this.crouch(false);
    P.grounded = false; this.jumping = true; this.coyote = 0; this.fallV = 0; this.apexY = P.p[1];
    P.air = Math.max(P.air, .06); P.stamina = Math.max(0, P.stamina - .035);
    P.ctx.events.emit('jump', { who: P.ent });
  }
  private land(v: number) {
    const P = this.P, I = P.intent, soft = SOFT[P.groundSurface] ?? 1, eff = v * soft, m = P.leads.spec(P.who).move; if (this.full > 1) this.full = 0; if (P.air < .08 && v < 2) return; P.ctx.events.emit('landed', { who: P.ent, speed: v, surface: P.groundSurface, pos: [...P.p] });
    if (eff > 1.6) P.cam.land(eff); if (eff > 3 && LOOSE.has(P.groundSurface)) P.ctx.fx?.burst?.('dust', P.p, { n: Math.round(4 + eff * 2), scale: .5 });
    const go = I.mag > .4 && this.sp > 2.2, roll = eff > 5.4 && eff < 9.4 * m.agility && this.sp > 2.4 && I.mag > .4, k = Math.min(1, (eff - 1) / 3.4); this.full = 0; P.base(null, { fade: .1 }); this.wasAir = false; if (P.vitals.fall(roll ? eff * .8 : eff)) return;
    if (roll) { this.roll = .03; this.rollK = clamp(this.sp / 2.7, 1.05, 1.55); P.play('land_roll', { fade: .07, from: .03, speed: this.rollK }); this.full = .2; P.char?.setHeight(CROUCH); P.dirt = Math.min(1, P.dirt + .08); P.cam.roll(); }
    else if (eff > 6.2) { const T = .8 + (eff - 6.2) * .1; this.slow(.1, T); this.sp *= .1; this.full = T; P.play('land_hard', { fade: .05, speed: 1.43 / (T + .35) }); }
    else if (go) { this.slow(eff > 3.4 ? .62 : .85, eff > 3.4 ? .14 : .05); if (eff > 3.4) this.sp *= .75; P.crouchK = Math.max(P.crouchK, .2 + .5 * k); P.unplay(.14); }
    else { this.slow(eff > 3.4 ? .4 : .8, .1 + .12 * k); this.sp *= 1 - .5 * k; P.play('land_soft', { fade: .06, speed: 1.55, weight: .25 + .75 * k }); if (I.mag < .1) this.full = .25 + .25 * k; }
  }
  /** running into a wall */
  private crash(v: number, hx: number, hz: number): boolean {
    const P = this.P, ph = P.ctx.physics;
    const h = ph?.sphereCast([P.p[0], P.p[1] + 1.15, P.p[2]], [hx, 0, hz], .7, .2, LAYER.world | LAYER.vehicle | LAYER.glass, P.char!.body);
    if (!h || Math.abs(h.normal[1]) > .4 || -(h.normal[0] * hx + h.normal[2] * hz) < .72) return false;
    this.vent = 1.2;
    this.stagger(h.normal, .55 * sat((v - 3.5) / 3));
    P.ctx.audio?.impact?.(h.surface, h.point, v * 6, PS.flesh);
    P.ctx.events.emit('bump', { who: null, by: P.ent, speed: v, dir: [...h.normal], pos: h.point });
    if (v > 5.5) P.vitals.damage({ amount: 3, type: 'impact', point: h.point, dir: h.normal, impulse: 40 });
    return true;
  }
  /** shoulder through people: they get a push and a word, we lose some pace */
  private near: any[] = [];
  private people(dt: number, v: number, hx = Math.sin(this.dir), hz = Math.cos(this.dir)) {
    // The return stride of a pivot moves opposite to the initial heading.
    const P = this.P; for (const [k, t] of this.bumpT) if ((t - dt) <= 0) this.bumpT.delete(k); else this.bumpT.set(k, t - dt);
    const l = P.ctx.ents.near(P.p, 1.05, ['ped', 'animal'], this.near);
    for (const e of l) {
      if (e === P.ent || e.ragdoll || e.alive === false || e.seat || this.bumpT.has(e.id)) continue;
      const dx = e.pos[0] - P.p[0], dz = e.pos[2] - P.p[2], d = Math.hypot(dx, dz) || 1;
      const facing = (dx * hx + dz * hz) / d;
      if (facing < .35 || Math.abs(e.pos[1] - P.p[1]) > 1.25) continue;
      // Passers-by can approach at a run. Only count the player's own
      // contribution toward a shove, especially on narrow two-way paths.
      const closing = v - (e.vel ? e.vel[0] * hx + e.vel[2] * hz : 0);
      const rel = Math.min(v, closing) * facing;
      if (rel < .6 || d > .32 + e.radius + .04 * rel) continue;
      // The neighbour search also finds people just beyond a door or
      // thin wall. Only test line of contact for an otherwise valid bump.
      const y = P.p[1] + 1.04 - .34 * P.crouchK, dy = e.pos[1] + Math.min(1.04, (e.height ?? STAND) * .6) - y, length = Math.hypot(d, dy);
      const block = P.ctx.physics?.raycast([P.p[0], y, P.p[2]], [dx / length, dy / length, dz / length], length, LAYER.world | LAYER.dynamic | LAYER.vehicle | LAYER.glass, P.char?.body);
      if (block && block.body !== e.body) continue;
      this.bumpT.set(e.id, 1.1);
      P.ctx.events.emit('bump', { who:e, by:P.ent, speed:rel, dir:[hx, 0, hz], pos:[...e.pos] });
      if (rel < 1.8) continue;
      const side = dz * hx - dx * hz > 0 ? 1 : -1;
      const a: any = e;
      if (rel > 4.6 && a.setRagdoll && e.kind === 'ped' && (a.balance ?? .5) < .85) {
        a.stun = Math.max(a.stun ?? 0, 1.4);
        a.setRagdoll(true, [hx * rel * 26, 30, hz * rel * 26], 'spine_03');
        this.stagger([-hx, 0, -hz], .35);
      } else {
        a.stumble?.([hx * .5 - hz * side, 0, hz * .5 + hx * side], sat(rel / 5));
        if (P.ent.sex) P.play(side > 0 ? ['shoulder_r', 'push_r', 'shove'] : ['shoulder_l', 'push_l', 'shove'], { upper:true, fade:.1, dur:.6 });
      }
      P.ctx.audio?.bark?.('bumped', e);
      this.slow(.6, .12);
    }
  }

  // ---- steep banks
  private onSteep(dt: number, n: number[] | undefined, surf: number) {
    const P = this.P, l = n ? Math.hypot(n[0], n[1], n[2]) : 0; if (!n || l < .5 || n[1] < .3 || n[1] > .775) { if (this.sliding && (this.slideT -= dt) <= 0) { this.sliding = false; this.fallV = Math.max(0, -P.v[1]); } return; }
    if (!this.sliding) {
      if (P.v[1] < -9 || P.v[1] > .1 || this.prep > 0) return;
      // The rounded sole also reports steep normals when only its back
      // edge touches a ledge. Start a slide only on a bank under the feet.
      const floor = P.ctx.physics?.raycast([P.p[0], P.p[1] + .2, P.p[2]], [0, -1, 0], 1, LAYER.world | LAYER.dynamic | LAYER.vehicle, P.char?.body);
      if (!floor || floor.normal[1] < .3 || floor.normal[1] > .775) return;
      const h = Math.hypot(n[0], n[2]) || 1;
      if (this.piv >= 0 || this.roll >= 0) this.leaveStride();
      this.sliding = true; P.play('slide_start', { fade: .18, speed: 1.4, next: 'slide_loop' }); const along = Math.max(0, (P.v[0] * n[0] + P.v[2] * n[2]) / h); const t = this.down(n); const v0 = Math.max(.6, along * n[1] + Math.max(0, -P.v[1]) * .45); this.slide[0] = t[0] * v0; this.slide[1] = t[1] * v0; this.slide[2] = t[2] * v0; } this.slideT = .22; this.surf = surf || P.groundSurface; this.nrm[0] = n[0]; this.nrm[1] = n[1]; this.nrm[2] = n[2];
  }
  private surf = 0; private nrm = [0, 1, 0]; private t3 = [0, 0, 0];
  private down(n: ArrayLike<number>) { const l = Math.sqrt(Math.max(1e-6, 1 - n[1] * n[1])); this.t3[0] = n[0] * n[1] / l; this.t3[1] = (n[1] * n[1] - 1) / l; this.t3[2] = n[2] * n[1] / l; return this.t3; }
  private steep(dt: number) {
    const P = this.P, I = P.intent, n = this.nrm, t = this.down(n), s = this.slide; let mu = (SLIP[this.surf] ?? .6) * (1 - .33 * sat(P.ctx.env?.state?.wet ?? 0)); const sin = Math.sqrt(1 - n[1] * n[1]); const hx = t[0] / (Math.hypot(t[0], t[2]) || 1), hz = t[2] / (Math.hypot(t[0], t[2]) || 1); let brake = 0, steer = 0; if (I.mag > .1) { const ix = Math.sin(I.yaw), iz = Math.cos(I.yaw); brake = -(ix * hx + iz * hz); steer = ix * -hz + iz * hx; } mu += brake > 0 ? brake * .3 : brake * .12;
    let v = s[0] * t[0] + s[1] * t[1] + s[2] * t[2]; v += (G * (sin - mu * n[1]) - .012 * v * v) * dt; v = Math.max(v, sin > .77 ? .5 : 0); const side = clamp((s[0] * -hz + s[2] * hx) + steer * 5.5 * dt, -3, 3) * Math.exp(-dt * .8); s[0] = t[0] * v - hz * side; s[1] = t[1] * v; s[2] = t[2] * v + hx * side; P.v[0] = s[0]; P.v[1] = s[1] - .6; P.v[2] = s[2]; this.sp = Math.hypot(s[0], s[2]); this.dir = Math.atan2(s[0], s[2]); this.turn(Math.atan2(s[0], s[2]), 7, 60, dt); this.fallV = Math.max(0, v * sin * .55); P.dirt = Math.min(1, P.dirt + dt * .12 * sat(v / 3));
    if (v > 1.5 && (this.edgeT -= dt) <= 0) { this.edgeT = .07; P.ctx.fx?.burst?.('dust', P.p, { n: 3, scale: .4 + v * .05, vel: [s[0] * .4, .5, s[2] * .4] }); P.cam.trauma(.012 * v); }
    if (v > 9.5) {
      // The tumble takes ownership of this tick, including a simultaneous jump.
      this.sliding = false;
      P.vitals.knock([s[0] * 18, s[1] * 8, s[2] * 18], 'pelvis', 1.4);
      return;
    }
    if (I.jumpT < .15 && v > 1) {
      I.jumpT = 9; this.sliding = false;
      P.v[1] = 3; P.v[0] = s[0] + n[0] * 1.6; P.v[2] = s[2] + n[2] * 1.6;
      this.sp = Math.hypot(P.v[0], P.v[2]); this.dir = Math.atan2(P.v[0], P.v[2]);
      this.jumping = true; this.jumpRun = false; this.coyote = this.fallV = 0; this.apexY = P.p[1];
      P.grounded = false; P.air = Math.max(P.air, .1);
      P.ctx.events.emit('jump', { who: P.ent });
    }
  }

  frame(dt: number) {
    // eyes: towards the point we aim at, towards what the camera looks at, or towards something interesting close by
    const P = this.P, e = P.ent, cam = P.cam; if (P.aiming) { if (!P.ctx.combat) e.aimAt = cam.aimPoint; e.lookAt = cam.aimPoint; return; } if (!P.ctx.combat) e.aimAt = null; const off = wrapAngle(cam.yaw - P.yaw), it = P.interact.focus; if (it) { this.gaze[0] = it[0]; this.gaze[1] = it[1]; this.gaze[2] = it[2]; e.lookAt = this.gaze; } else if (Math.abs(off) < 1.5 && cam.fresh < 3.5) { const s = Math.min(1, 1.2 / Math.max(.01, Math.abs(off))), y = P.yaw + off * s; this.gaze[0] = P.pos[0] + Math.sin(y) * 12; this.gaze[1] = P.pos[1] + 1.55 + Math.tan(clamp(cam.pitch + .1, -.7, .6)) * 12; this.gaze[2] = P.pos[2] + Math.cos(y) * 12; e.lookAt = this.gaze; } else e.lookAt = null;
  }
  private gaze = [0, 0, 0];
}
