// Camera on foot: over the shoulder, closer indoors, low when crouching, lazy when standing, tight when aiming; and through the lead's own eyes.
import { LAYER } from '../../core/types';
import { clamp, damp, sat, wrapAngle } from '../../core/math';
import { Kick, Spring, fbm1, rightX, rightZ } from '../util';
import { Boom } from './boom';
import { exteriorLimit } from './clearance';
import type { CameraRig } from './index';
import type { Pose } from './pose';
interface Frame { dist: number; side: number; h: number; fov: number; /** degrees added */ t: number }
export class FollowCam {
  private dist = new Spring(3.5); private side = new Spring(.44); private h = new Spring(1.42); private fov = new Spring(0); private zoom = new Spring(1); private sh = new Spring(1); private ax = new Spring(); private ay = new Spring(); private az = new Spring(); private ey = new Spring(); private ex = new Spring(); private ez = new Spring(); boom: Boom; private snapped = true; private dip = new Kick(2.6, .62); shoulder = 1; private stride = 0; private head = [0, 0, 0]; private piv = [0, 0, 0]; private b = [0, 0, 0]; private lie = [0, 0, 0]; private lk = new Spring(); private hidden = false; private swapT = 0; private roomT = 0; private room = 0; private fr: Frame = { dist: 3.5, side: .44, h: 1.42, fov: 0, t: .25 };
  constructor(private R: CameraRig) { this.boom = new Boom(R.ctx); }
  snap() { this.snapped = true; this.fpOn = false; this.ovW = 0; this.boom.reset(); this.dip.x = this.dip.v = 0; }
  land(v: number) { this.dip.hit(-Math.min(1.6, .12 * v)); }
  /** wished framing for what the body is doing */
  private want(): Frame {
    const P = this.R.P, f = this.fr, s = P.foot.sp, m = P.leads.spec(P.who).move, tall = P.who === 'teo' ? 1.05 : 1, st = P.state; f.t = .28; f.fov = 0; const run = sat((s - m.jog) / (m.sprint - m.jog)), walk = sat(s / m.jog); /* the whole figure is in the picture, feet on the ground */ f.dist = 3.5 + .25 * walk + .45 * run; f.side = .46 - .06 * walk - .12 * run; f.h = 1.42 - .04 * run; f.fov = 1 * walk + 3.5 * run;
    const c = P.crouchK; if (c > .02) { f.dist += (2.9 - f.dist) * c; f.h += (.98 + .2 * sat(s / 1.2) - f.h) * c; } const tight = Math.max(P.tight, this.room); if (tight > 0) { f.dist += (1.95 - f.dist) * tight; f.side += (.36 - f.side) * tight; f.h += (Math.max(f.h, 1.5 - .45 * c) - f.h) * tight; f.fov += 4.5 * tight; }
    if (st === P.coverS) { f.dist = 2.55; f.side = .6; f.h = P.crouchK > .5 ? 1.12 : 1.5; } else if (st === P.swim) { f.dist = P.swim.under ? 3.1 : 3.8; f.side = .15; f.h = P.swim.under ? P.swim.mid + .2 : 1.75; f.t = .5; } else if (st === P.climb) { f.dist = 3.3; f.side = .25; f.h = 1.4; } else if (st === P.ladderS) { f.dist = 3.3; f.side = .3; f.h = 1.42; } else if (st === P.seat) { f.dist = 2.9; f.side = .5; f.h = 1.08; f.t = .7; } else if (st === P.vitals.down) { f.dist = P.vitals.dead ? 4.2 : 3.4; f.side = 0; f.h = P.vitals.dead ? .75 : 1.42; f.t = .5; f.fov = P.vitals.dead ? -6 : 0; } const foe = P.duel; if (foe && st === P.foot) { const d = Math.hypot(foe.pos[0] - P.pos[0], foe.pos[2] - P.pos[2]); f.dist = 2.75 + .28 * Math.min(3, d) + .4 * sat(s / 4); f.side = .92; f.h = 1.6; f.t = .3; } if (P.foot.sliding) { f.dist = 4; f.h = 1.35; f.fov = 4; f.side = .2; } f.h *= tall; if (this.R.far) f.dist *= 1.45; return f;
  }
  update(dt: number, o: Pose, first: boolean) {
    const R = this.R, P = R.P, p = P.pos, aimK = (P.state === P.foot || P.state === P.coverS || P.state === P.swim) && !P.duel ? P.intent.aim : 0, long = (P.ctx.combat as any)?.hud?.aimStyle === 'long', motion = R.motion; const f = this.want(); let sideV = f.side, t = f.t; let zoom = 1; if (aimK > .02) { const k = aimK; f.dist += ((long ? 1.72 : 1.56) - f.dist) * k; sideV += (.4 - sideV) * k; f.h += ((P.crouchK > .5 ? 1.12 + .2 * sat(P.foot.sp / 1.2) : 1.53) - f.h) * k; f.fov *= 1 - k; zoom = 1 - (long ? .34 : .26) * k; t = .13; }
    this.scanRoom(dt); const sn = this.snapped; const dist = sn ? this.dist.set(f.dist) : this.dist.to(f.dist, t, dt), side = sn ? this.side.set(sideV) : this.side.to(sideV, t, dt), h = sn ? this.h.set(f.h) : this.h.to(f.h, t * .8, dt), fv = sn ? this.fov.set(f.fov) : this.fov.to(f.fov, .4, dt), z = sn ? this.zoom.set(zoom) : this.zoom.to(zoom, .12, dt);
    // which shoulder: cover decides, else the right one; swaps by itself when that side is walled in while aiming
    const cov = P.cover; let want = cov ? (rightX(R.yaw) * -cov.n[1] + rightZ(R.yaw) * cov.n[0]) * cov.side > 0 ? 1 : -1 : this.shoulder; const sh = sn ? this.sh.set(want) : this.sh.to(want, .16, dt);
    // the anchor trails the body a little; up and down is calmer than the body itself
    const plat = P.plat[1] * dt, jump = P.air > .1 && P.state === P.foot; if (sn) { this.ax.set(p[0]); this.ay.set(p[1]); this.az.set(p[2]); } else { this.ay.x += plat; const lag = aimK > .5 ? .03 : P.duel ? .042 : .065; this.ax.to(p[0], lag, dt); this.az.to(p[2], lag, dt); this.ay.to(p[1], jump ? .2 : P.state === P.swim ? .28 : .1, dt); const e = p[1] - this.ay.x; if (Math.abs(e) > .55) this.ay.x = p[1] - Math.sign(e) * .55; const dx = p[0] - this.ax.x, dz = p[2] - this.az.x, dl = Math.hypot(dx, dz); if (dl > .7) { this.ax.x = p[0] - dx / dl * .7; this.az.x = p[2] - dz / dl * .7; } } this.dip.step(dt);
    const yaw = R.viewYaw, pitch = R.pitch, rx = rightX(yaw), rz = rightZ(yaw); const H = this.head; H[0] = this.ax.x; H[1] = this.ay.x + Math.min(h, h - .06); H[2] = this.az.x; { // a body on the ground: the pivot goes with the hips, and comes back softly
      const limp = P.state === P.vitals.down && P.vitals.down.limp, D = this.lie; if (sn) this.lk.set(limp ? 1 : 0); const k = this.lk.to(limp ? 1 : 0, limp ? .18 : .4, dt); if (limp) { P.ent.bonePos('pelvis', this.b); if (isFinite(this.b[0])) { this.ex.to(this.b[0], .18, dt); this.ey.to(this.b[1], .22, dt); this.ez.to(this.b[2], .18, dt); } D[0] = this.ex.x - H[0]; D[1] = this.ey.x + .55 - H[1]; D[2] = this.ez.x - H[2]; } else { this.ex.set(p[0]); this.ey.set(p[1] + .9); this.ez.set(p[2]); } if (k > .001) for (let i = 0; i < 3; i++) H[i] += D[i] * k; }
    // walking gives the operator a pulse too
    const sp = P.speed, bob = motion && P.grounded ? sat(sp / 6) : 0; this.stride += dt * (1.6 + sp * .42) * Math.PI * 2 * .5; const by = bob * .011 * Math.sin(this.stride * 2), bx = bob * .008 * Math.sin(this.stride); const up = sat(pitch / 1.1), dn = sat(-pitch / 1.2); const V = this.piv, sd = side * sh; V[0] = H[0] + rx * (sd + bx); V[1] = H[1] + .06 + by + this.dip.x * .16 - up * .1; V[2] = H[2] + rz * (sd + bx);
    // Geometry behind the player only affects a trailing camera. In first
    // person the head-to-eye cast below keeps the lens clear without turning
    // the player's gaze toward the floor or away from their aim.
    o.yaw = yaw;
    o.pitch = pitch;
    if (!first) {
      const ig = P.char ? [P.char.body] : [];
      const arm = dist * (1 - .38 * up + .06 * dn);
      const over = this.over(H, yaw, pitch, arm, dt) * (1 - aimK);
      const ahead = P.state === P.climb ? P.climb.ahead(this.soon) : !P.grounded && P.v[1] < -1.5 ? this.falling() : null;
      this.boom.solve(H, V, yaw, pitch - over, arm, ig, dt, o.p, sp, ahead, this.hv);
      o.yaw += this.boom.sway * (1 - aimK);
      o.pitch -= over * .72;
    }
    o.fov = (R.baseFov + (motion ? fv : fv * .3) * Math.PI / 180) * z; o.near = .07; const life = motion ? 1 : 0; o.roll = life * (.0016 * fbm1(R.t * .23, 41) + .0024 * bob * Math.sin(this.stride)); o.yaw += life * .0022 * fbm1(R.t * .19, 42) * (1 - aimK); o.pitch += life * (.0018 * fbm1(R.t * .21, 43) * (1 - aimK) + .0012 * bob * Math.sin(this.stride * 2 + .6));
    if (!first) {
      const k = exteriorLimit(P.ctx, H, o.p);
      if (k < 1) for (let i = 0; i < 3; i++) o.p[i] = H[i] + (o.p[i] - H[i]) * k;
    }
    // lens close to the head: the body turns transparent instead of filling the picture
    if (first) { this.eyes(dt, o, z); this.veil(1); } else { const d = Math.hypot(o.p[0] - H[0], (o.p[1] - H[1]) * .8, o.p[2] - H[2]); this.veil(P.ctx.freeCam ? 1 : sat((d - .3) / .34)); } this.snapped = false;
  }
  /** Higher ground behind us (going down stairs, a bank, a low wall): the boom swings up over it in good time instead of being squeezed. Extra elevation in radians. */
  private ov = new Spring(); private ovT = 0; private ovW = 0; private hp = [0, 0, 0]; private hv = [0, 0, 0]; private hn = [0, 0, 0];
  private over(H: number[], yaw: number, pitch: number, arm: number, dt: number): number {
    const ph = this.R.ctx.physics, v = this.hv, q = this.hp, N = this.hn; if (!ph) return 0; const far = Math.hypot(H[0] - q[0], H[1] - q[1], H[2] - q[2]) > 1; if (this.snapped) { this.ov.set(0); this.ovT = 0; } for (let i = 0; i < 3; i++) { v[i] = this.snapped || far || dt <= 0 ? 0 : v[i] + ((H[i] - q[i]) / dt - v[i]) * (1 - Math.exp(-dt * 9)); q[i] = H[i]; } if ((this.ovT -= dt) <= 0) {
      const me = this.R.P.char?.body, W = LAYER.world | LAYER.vehicle; this.ovT = .05; for (let i = 0; i < 3; i++) N[i] = H[i] + v[i] * .42; if (v[1] < -.25) { const f = ph.raycast([N[0], H[1], N[2]], [0, -1, 0], 3.4, LAYER.world, me); if (f) N[1] = Math.min(H[1], Math.max(N[1], f.point[1] + 1.3)); } else N[1] = H[1];
      const bx = -Math.sin(yaw), bz = -Math.cos(yaw), cp = Math.cos(pitch), lift = (O: number[]) => { // elevation of the highest edge behind, found again by halving
        const top = ph.raycast(O, [0, 1, 0], 1.1, LAYER.world), y = O[1] + (top ? Math.max(0, top.dist - .06) : 1.05), at = (d: number) => { const h = ph.raycast([O[0] + bx * d, y, O[2] + bz * d], [0, -1, 0], 1.6, W, me); return h && h.dist > .02 && h.normal[1] > .3 ? h.point[1] : -1e9; };
        let e = -9, last = .2, lo = 0, hi = 0, hy = 0; for (const k of [.3, .52, .76, 1]) { const d = arm * cp * k + .1, t = at(d), a = t > -1e8 ? Math.atan2(t + .32 - O[1], d) : -9; if (a > e) { e = a; lo = last; hi = d; hy = t; } last = d; } if (e + pitch > -.08) { for (let i = 0; i < 3; i++) { const m = (lo + hi) / 2; if (at(m) > hy - .12) hi = m; else lo = m; } e = Math.atan2(hy + .32 - O[1], hi); } return e; };
      const moves = Math.hypot(v[0], v[1], v[2]) > .5, need = moves ? Math.max(lift(H), lift(N)) : lift(H);
      let w = Math.min(.62, need + pitch); if (w > .02) { /* only when the lens really gets further away up there, now or in a moment */ const free = (O: number[], p: number) => { const c = Math.cos(p); return ph.sphereCast(O, [bx * c, -Math.sin(p), bz * c], arm, .2, W | LAYER.glass, me)?.dist ?? arm; }, gain = (O: number[]) => free(O, pitch - w) - free(O, pitch); if (this.ovW < .01 && gain(H) < .12 && !(moves && gain(N) > .12)) w = 0; } else w = 0; this.ovW = w; }
    return this.ov.to(this.ovW, this.ovW > this.ov.x ? .115 : .45, dt);
  }
  private soon = [0, 0, 0]; private falling() { const P = this.R.P, s = this.soon; s[0] = P.v[0] * .2; s[1] = Math.max(-1.6, P.v[1] * .2); s[2] = P.v[2] * .2; return s; }
  private veilK = 1; /** another camera is at work: the body is solid again */ unveil() { if (this.veilK < 1) this.veil(1); }
  private veil(k: number) { if (k > .985) k = 1; if (k === this.veilK && k === 1) return; const e: any = this.R.P.ent, S: any = this.R.ctx.gfx?.scene, off = k < .04; if (off !== this.hidden) { this.hidden = off; e.setVisible(!off); } this.veilK = k; if (off || !S?.setFade || !(e.inst >= 0) || e.fade < 1) return; S.setFade(e.inst, k); for (const a of e.atts ?? []) if (a.inst >= 0) S.setFade(a.inst, k); }
  /** own eyes: follows the animated head, a gimbal takes out most of the shaking */
  private e3 = [0, 0, 0]; private hx = new Spring(); private hy = new Spring(); private hz = new Spring(); private fpOn = false;
  private eyes(dt: number, o: Pose, z: number) { const R = this.R, P = R.P, e = P.ent, q = this.e3; e.bonePos('head', q); if (!isFinite(q[0]) || Math.hypot(q[0] - P.pos[0], q[2] - P.pos[2]) > 2.5) { q[0] = P.pos[0]; q[1] = P.pos[1] + 1.55; q[2] = P.pos[2]; } const rx = q[0] - P.pos[0], ry = q[1] - P.pos[1], rz = q[2] - P.pos[2]; if (!this.fpOn) { this.hx.set(rx); this.hy.set(ry); this.hz.set(rz); } this.fpOn = true; const k = R.motion ? .07 : .16; this.hx.to(rx, k, dt); this.hy.to(ry, k * 1.4, dt); this.hz.to(rz, k, dt); const y = R.viewYaw, dn = clamp(-R.pitch, -1.2, 1.45), nod = sat(dn / 1.3), f = .115 * Math.cos(dn) + .085 * Math.sin(dn) + .1 * nod; /* the eyes turn about the neck, looking down bends it forward: chest, hands and shoes come into view */ o.p[0] = P.pos[0] + this.hx.x + Math.sin(y) * f; o.p[1] = P.pos[1] + this.hy.x + .085 * Math.cos(dn) - .115 * Math.sin(dn) - .035 * nod; o.p[2] = P.pos[2] + this.hz.x + Math.cos(y) * f; o.fov = Math.min(1.2, (R.baseFov + 11 * Math.PI / 180)) * z; o.near = .045; const ph = P.ctx.physics; if (ph) { /* from the middle of the body to the eyes: neither a wall we lean on nor a low ceiling gets between */ const c = this.c0, u = this.c1, M = LAYER.world | LAYER.vehicle | LAYER.glass, me = P.char?.body ?? 0; c[0] = P.pos[0]; c[2] = P.pos[2]; c[1] = clamp(o.p[1], P.pos[1] + .32, P.pos[1] + (P.crouchK > .5 ? 1.14 : 1.72) - .17); for (let i = 0; i < 3; i++) u[i] = o.p[i] - c[i]; const l = Math.hypot(u[0], u[1], u[2]); if (l > .01) { for (let i = 0; i < 3; i++) u[i] /= l; const h = ph.sphereCast(c, u, l, .11, M, me); if (h) { const g = Math.max(0, h.dist - .01); for (let i = 0; i < 3; i++) o.p[i] = c[i] + u[i] * g; } } } } private c0 = [0, 0, 0]; private c1 = [0, 0, 0];
  leaveEyes() { if (this.fpOn) this.snap(); }
  private bareOn: any = null; /** own head and hair are not drawn while we look through its eyes (the shadow keeps them) */ bare(on: boolean) { const e: any = this.R.P.ent, want = on ? e : null; if (want === this.bareOn) return; if (this.bareOn && !this.bareOn.removed) this.bareOn.hideHead?.(false); this.bareOn = want; want?.hideHead?.(true); }
  /** how much room there is around us (small rooms, corridors, lifts, awnings) */
  private scanRoom(dt: number) { const R = this.R, P = R.P, ph = P.ctx.physics; this.roomT -= dt; if (!ph || this.roomT > 0) return; this.roomT = .25; const p = P.pos, y = p[1] + 1.5, H = [p[0], y, p[2]]; const up = ph.raycast(H, [0, 1, 0], 3, LAYER.world); let near = 0; if (up) { for (let i = 0; i < 4; i++) { const a = R.yaw + i * Math.PI / 2 + .4; const h = ph.raycast(H, [Math.sin(a), 0, Math.cos(a)], 3.6, LAYER.world | LAYER.glass); near += h ? 1 - h.dist / 3.6 : 0; } } const v = up ? sat(near / 2.1 + .15) : 0; this.room = damp(this.room, v, 3, .25); P.tight = damp(P.tight, P.inside ? Math.max(up ? .85 : .5, v) : v, 4, .25); R.inside = P.tight; if (P.aiming && !P.cover) { const a = R.yaw; const s = (k: number) => ph.raycast(H, [rightX(a) * k, 0, rightZ(a) * k], .6, LAYER.world); if (s(this.shoulder) && !s(-this.shoulder)) { if ((this.swapT += .25) > .4) { this.shoulder = -this.shoulder; this.swapT = 0; } } else this.swapT = 0; } else if (!P.aiming) this.shoulder = 1; }
}
void clamp; void wrapAngle;
