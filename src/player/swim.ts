// In the water: waves carry you, breaststroke and crawl, a surface dive with a held breath, getting out onto boats, piers and beaches.
import { LAYER } from '../core/types';
import { clamp, damp, quat, sat, wrapAngle } from '../core/math';
import { approach, rest } from './util';
import type { Mode, Player, State } from './player';
/** depth of the feet below the surface: the clips are made for this water line */ const FLOAT = 1.35;
/** hip point of the loops above and behind the feet: changes between them must not move the body */
const HIP: Record<string, [number, number]> = { swim_idle: [.74, -.08], swim_breast: [1.15, -.35], swim_crawl: [1.22, -.35], dive_swim: [.4, -.35], dive_down: [.1, .3] };
export class Swim implements State {
  readonly name = 'swim'; readonly mode: Mode = 'swim'; under = false; private sp = 0; private dir = 0; private vy = 0; /** nose up + */ pitch = 0; private strokeT = 0; private exitT = 0; private probeT = 0; private hurtT = 0; private w = 0; private entered = 0; private n = [0, 1, 0]; private S = 1;
  private loop = ''; private loopT = 9; private fade = .4; private off = [0, 0]; private gone = 0; private duck = -1; private stillT = 0; private q = [0, 0, 0, 1]; private roll = 0; private p0 = 0; private bed = 9; private bedT = 0; private bub = 0; /** fell in: comes up by itself */ private rise = false;
  constructor(private P: Player) { }
  begin(o?: { vy?: number }) {
    const P = this.P, v = o?.vy ?? P.v[1]; this.S = P.bodyScale; this.sp = Math.hypot(P.v[0], P.v[2]) * .5; this.dir = this.sp > .3 ? Math.atan2(P.v[0], P.v[2]) : P.y1; this.vy = clamp(v * .45, -8, 0); this.under = this.rise = v < -5; this.exitT = 0; this.entered = 0; this.hurtT = 0; this.w = 0; this.pitch = this.p0 = 0; this.roll = 0; this.duck = -1; this.loop = ''; this.gone = 1; this.off[0] = this.off[1] = 0; this.stillT = 1; P.tilt = null; P.crouching = false; P.char?.setHeight(1.14); P.lift = 0; P.wet = 1; const at = [P.p[0], P.waterY, P.p[2]]; const hit = Math.max(0, -v); P.unplay(.3);
    if (hit > 2) { P.ctx.fx?.burst?.('splash', at, { n: Math.round(6 + hit * 3), scale: .6 + hit * .08 }); } if (hit > 14) P.vitals.damage({ amount: (hit - 13) ** 1.7 * 2.4, type: 'fall', point: P.p.slice(), dir: [0, 1, 0], impulse: 0 }); P.ctx.events.emit('swim', { on: true, who: P.ent, speed: hit });
  }
  end() { const P = this.P; P.char?.setHeight(1.72); this.under = false; P.tilt = null; P.base(null, { fade: .45 }); (P.ent as any).swim = null; P.ctx.events.emit('swim', { on: false, who: P.ent }); }
  /** change the loop; the difference between the hip points moves into the feet point while the pose blends */
  private to(name: string, fade: number, force = false) {
    if (this.loop === name) return; const P = this.P, S = this.S, a = HIP[this.loop], b = HIP[name]; if (a && b && (this.under || this.loop === 'dive_swim' || this.loop === 'dive_down')) { const r = (h: number[], t: number) => { const c = Math.cos(t), s = Math.sin(t); return [h[0] * c + h[1] * s, h[1] * c - h[0] * s]; }; const A = r(a, this.loop === 'dive_down' ? 0 : this.pitch), B = r(b, name === 'dive_swim' ? this.p0 : 0); this.off[0] = (A[0] - B[0]) * S; this.off[1] = (A[1] - B[1]) * S; this.gone = 0; } else { this.gone = 1; }
    this.loop = name; this.loopT = 0; this.fade = fade; P.base(name, { fade, force });
  }
  fixed(dt: number) {
    const P = this.P, I = P.intent, C = P.char, p = P.p, m = P.leads.spec(P.who).move, S = this.S, float = FLOAT * S; this.entered += dt; this.loopT += dt; const surf = P.waterY, depth = surf - p[1];
    if (surf < -1e8) { P.go(P.foot); return; }
    if ((this.bedT -= dt) <= 0 && P.ctx.physics) { this.bedT = .1; const h = P.ctx.physics.raycast([p[0], p[1] + .4, p[2]], [0, -1, 0], 6, LAYER.world | LAYER.vehicle, C?.body); this.bed = h ? h.dist - .4 : 9; }
    // dive with crouch, up with jump; under water the view decides the slope
    if (I.crouchTap) { I.crouchTap = false; if (this.rise) this.rise = false; else if (!this.under && this.duck < 0 && this.bed > .25) { this.duck = 0; P.play('dive_down', { fade: .28, from: this.loop === 'swim_idle' ? 0 : .27, speed: 1.2, hold: true }); if (this.loop !== 'swim_idle') this.duck = .27; this.loop = 'dive_down'; } else if (this.under && depth < float + 1.2) this.under = false; }
    if (this.duck >= 0) { // the surface dive: folds at the hips, legs up, goes down head first
      this.duck += dt * 1.2; this.vy = damp(this.vy, -.35 * sat(this.duck * 2 - .8), 6, dt); if (this.duck > 1.08) { this.duck = -1; this.under = true; this.p0 = -1.16; this.pitch = 0; this.to('dive_swim', .3, true); this.pitch = -1.16; this.vy = -1.35; this.stillT = 0; }
    } else if (this.under && depth < .95 * S && this.vy >= -.05 && this.entered > .6 && (this.rise || !(I.mag > .3 && P.cam.pitch < -.35))) this.under = this.rise = false;
    const tired = P.stamina < .06, fast = I.sprint && I.mag > .3 && !tired; const top = I.mag < .05 ? 0 : (this.under ? (fast ? 1.55 : 1.1) : fast ? 1.75 : 1.02) * (.35 + .65 * I.mag) * Math.sqrt(m.agility) * (this.duck >= 0 ? .35 : 1); P.sprinting = fast; P.stamina = clamp(P.stamina + dt * (fast ? -1 / 26 : I.mag < .05 ? 1 / 12 : 1 / 30), 0, 1);
    // the body shoots forward after every kick
    const act: any = (P.ent as any).act, ph = act && act.name === this.loop && P.clipDur(this.loop) ? act.t / P.clipDur(this.loop) : (this.strokeT += dt * .7) % 1, two = this.loop === 'swim_crawl' ? 2 : 1, amp = this.loop === 'swim_crawl' ? .06 : .26; const surge = 1 + amp * Math.cos((ph - (this.loop === 'dive_swim' ? .82 : .76)) * Math.PI * 2 * two) * sat(this.sp); if (I.mag > .05) { const d = wrapAngle(I.yaw - this.dir), rate = 2.6 / Math.max(.8, this.sp); this.dir = wrapAngle(this.dir + clamp(d, -rate * dt * 1.5, rate * dt * 1.5)); this.sp = approach(this.sp, top * surge * (1 - .5 * sat(Math.abs(d) / 2)), 1.7 * dt); } else this.sp = Math.max(0, this.sp - (.5 + this.sp * .9) * dt);
    let vx = Math.sin(this.dir) * this.sp, vz = Math.cos(this.dir) * this.sp;
    // waves push towards the shore and lift the body
    const N = P.ctx.env as any; if (N?.waterNormal && depth < 6) { const n = N.waterNormal(p[0], p[2], this.n) ?? this.n; vx += n[0] * 1.5; vz += n[2] * 1.5; }
    if (this.duck >= 0) { /* the clip has it */ }
    else if (this.under) { const up = I.jumpHeld ? 1.25 : this.rise && this.entered > .2 ? 1.5 : 0; const slope = I.mag > .2 ? clamp(P.cam.pitch + .08, -1.1, 1.1) : 0; let vt = up || Math.sin(slope) * Math.max(this.sp, .4) + (I.mag < .1 ? .16 : .04); if (this.bed < .55 && vt < 0) vt = 0; const c = Math.cos(up ? .9 : slope); vx *= c; vz *= c; this.vy = damp(this.vy, vt, this.loopT < .6 ? 1.4 : 2.6, dt); P.breath = Math.max(0, P.breath - dt / (45 * m.agility)); if (P.breath <= 0 && (this.hurtT -= dt) <= 0) { this.hurtT = 1; P.vitals.damage({ amount: 9, type: 'drown', point: p.slice(), dir: [0, 1, 0], impulse: 0 }); } if (this.vy > 0 && depth < .85 * S) this.vy = Math.min(this.vy, .15); if ((this.bub -= dt) <= 0) { this.bub = .5 + .6 * (1 - P.breath); P.ctx.fx?.burst?.('bubbles', [p[0] + Math.sin(this.dir) * .3, p[1] + .5, p[2] + Math.cos(this.dir) * .3], { n: 3 }); } }
    else { const t = surf - float + Math.sin(P.ctx.time.now * 1.7) * .018 + (this.loop === 'swim_breast' ? .035 * Math.cos((ph - .38) * Math.PI * 2) : 0); this.vy += ((t - p[1]) * 26 - this.vy * 8.5) * dt; this.vy = clamp(this.vy, -3, 3); P.breath = Math.min(1, P.breath + dt * .35); if (I.jumpT < .15) { I.jumpT = 9; if (!this.climbOut(true)) { this.vy = 1.1; } } }
    // while two loops blend, the feet point makes up for their different hip heights
    let ey = 0, ez = 0; if (this.gone < 1) { const g = Math.min(1, 1 - rest(this.loopT, this.fade)), k = Math.max(0, g - this.gone); this.gone = g > .995 ? 1 : g; ey = this.off[0] * k / dt; ez = this.off[1] * k / dt; }
    const ox = p[0], oy = p[1], oz = p[2], hx = Math.sin(P.y1), hz = Math.cos(P.y1); if (C) { P.wish3[0] = vx + P.ext[0] + hx * ez; P.wish3[1] = this.vy + ey || .001; P.wish3[2] = vz + P.ext[2] + hz * ez; C.grounded = false; C.move(P.wish3, dt); p[0] = C.pos[0]; p[1] = C.pos[1]; p[2] = C.pos[2]; } else { p[0] += (vx + hx * ez) * dt; p[1] += (this.vy + ey) * dt; p[2] += (vz + hz * ez) * dt; }
    P.act[0] = (p[0] - ox) / dt - hx * ez; P.act[1] = (p[1] - oy) / dt - ey; P.act[2] = (p[2] - oz) / dt - hz * ez; P.plat[0] = P.plat[1] = P.plat[2] = 0; const got = Math.hypot(P.act[0], P.act[2]); if (this.sp > .7 && got < this.sp * .4) this.sp = Math.max(got, .5); P.grounded = false; P.air = 0; P.v[0] = vx; P.v[1] = this.vy; P.v[2] = vz;
    const dy = wrapAngle(this.dir - P.y1); this.w = damp(this.w, clamp(dy * 5, -2.6, 2.6) * (this.sp > .15 || I.mag > .1 ? 1 : 0), 9, dt); P.y1 = wrapAngle(P.y1 + this.w * dt); this.pose(dt, fast, got, surf); P.gait(0, 0, 0, 0, this.under ? 'dive' : 'swim');
    if (this.sp > .8 && !this.under && (this.probeT -= dt) <= 0) { this.probeT = .45; P.ctx.fx?.burst?.('splash', [p[0] + Math.sin(this.dir) * .5, surf, p[2] + Math.cos(this.dir) * .5], { n: fast ? 5 : 2, scale: fast ? .35 : .2 }); if (I.mag > .3) this.climbOut(false); }
    // feet touch the bottom: stand up and wade
    if (!this.under && this.duck < 0) { const f = C?.grounded || (C && depth < 1.5 && P.floorAt(p[0], p[1] + .5, p[2], 1.2) > p[1] - .08); if (f && depth < 1.12) { if ((this.exitT += dt) > .1) { const s = this.sp; P.go(P.foot, { speed: Math.min(s, .9), dir: this.dir }); } } else this.exitT = 0; }
  }
  /** loops and the lean of the body */
  private pose(dt: number, fast: boolean, v: number, surf: number) {
    const P = this.P, S = this.S, e: any = P.ent; if (this.duck < 0) {
      if (this.under) { this.stillT = P.intent.mag < .05 && !P.intent.jumpHeld && v < .35 ? this.stillT + dt : 0; if (this.loop !== 'swim_idle' && this.stillT > .7) { this.to('swim_idle', .6); } else if (this.loop !== 'dive_swim' && this.stillT <= 0) { this.p0 = 0; this.to('dive_swim', .5); } }
      else { const still = this.loop === 'swim_idle' || this.loop === '', n = v < (still ? .34 : .2) && P.intent.mag < .1 ? 'swim_idle' : fast || v > (this.loop === 'swim_crawl' ? 1.12 : 1.34) ? 'swim_crawl' : 'swim_breast'; this.to(n, this.loop === 'dive_swim' ? .45 : .6); }
      const z = Math.hypot(v, this.vy); P.base(this.loop, { speed: this.loop === 'swim_idle' ? this.under ? .7 : 1 + .3 * (1 - P.stamina) : clamp((this.under ? z : v) / ((this.loop === 'swim_crawl' ? 1.45 : this.loop === 'dive_swim' ? 1.05 : .95) * S), .55, 1.45) });
    }
    const want = this.loop === 'dive_swim' ? clamp(Math.atan2(this.vy, Math.max(.3, this.sp)), -1.25, 1.25) : 0; this.pitch = this.loopT < .45 && this.p0 ? this.p0 + (want - this.p0) * sat(this.loopT / .45) ** 2 : damp(this.pitch, want, this.loop === 'dive_swim' ? 4 : 6, dt); if (this.loopT >= .45) this.p0 = 0; this.roll = damp(this.roll, clamp(this.w * .16, -.3, .3) * (this.loop === 'swim_idle' ? 0 : 1), 5, dt);
    // in the first moments the pose itself still carries the head-down attitude of the dive clip
    const k = this.p0 && this.loop === 'dive_swim' ? 1 - rest(this.loopT, this.fade) : 1, th = -this.pitch * k; if (Math.abs(th) + Math.abs(this.roll) < .004) P.tilt = null; else { const a = Math.sin(th / 2), b = Math.cos(th / 2), c = Math.sin(this.roll / 2), d = Math.cos(this.roll / 2), q = this.q; q[0] = a * d; q[1] = -a * c; q[2] = b * c; q[3] = b * d; P.tilt = q; }
    e.swim = this.info; const s = this.info; s.under = this.under; s.pitch = this.pitch; s.fast = fast; s.surface = surf; s.stroke = this.strokeT;
  }
  private info = { under: false, pitch: 0, stroke: 0, fast: false, surface: 0 };
  /** middle of the body above the feet point, for the camera */ get mid() { return this.loop === 'dive_swim' ? .45 : this.loop === 'swim_idle' ? 1.1 : 1.25; }
  /** pull yourself out: boat, pier, pool edge, rock */
  private climbOut(strong: boolean): boolean { if (this.P.ride.busy) return false; /* on the way to a boat */ const P = this.P, I = P.intent, y = I.mag > .1 ? I.yaw : P.y1, keep = P.p[1]; P.p[1] = P.waterY - .75; const plan = P.climb.probe(y, true); P.p[1] = keep; if (!plan) return false; const h = plan.edge[1] - P.waterY; if (h > (strong ? 1.25 : .75) * P.leads.spec(P.who).move.agility) return false; plan.h = plan.edge[1] - P.p[1]; plan.speed = .5; P.char?.setHeight(1.72); P.go(P.climb, plan); return true; }
}
void quat;
