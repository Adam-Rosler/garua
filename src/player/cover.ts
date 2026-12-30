// Taking cover: back against a wall, a pillar, a parked car. Slides along it, stops at the corner, leans out while aiming.
import { LAYER, type Hit } from '../core/types';
import { clamp, damp, sat, wrapAngle } from '../core/math';
import { rightX, rightZ, yawOf } from './util';
import type { Mode, Player, State } from './player';
const MASK = LAYER.world | LAYER.vehicle | LAYER.dynamic, OFF = .31, /** the poses lean on a wall this far behind the feet */ LEAN = .24;
export interface CoverInfo { /** unit vector away from the wall */ n: [number, number]; low: boolean; /** −1 leaning out to the left, 1 to the right, 2 over the top */ peek: number; ready: boolean; side: number; normal: number[] }
export class CoverState implements State {
  readonly name = 'cover'; readonly mode: Mode = 'foot'; info: CoverInfo | null = null; private face: number[] = [0, 0, 0]; private body = 0; private v = 0; private out = 0; private awayT = 0; private aimK = 0; private side = 1; private edge = [false, false]; private lost = 0; private wallTop = 2; private hold = [0, 0, 0]; private flat = 0; private gap = 0; private settled = false; private lowK = 0;
  // The tap may acquire a hood or wall 2.3 m away. Follow that same surface
  // until the motor reaches the normal, shorter cover-probe range.
  private reach = 1.25;
  constructor(private P: Player) { }
  private ray(x: number, y: number, z: number, dx: number, dz: number, l: number): Hit | null { const P = this.P; return P.ctx.physics!.raycast([x, y, z], [dx, 0, dz], l, MASK, P.char!.body); }
  /** look for something solid around us and snap to it */
  enter(): boolean {
    const P = this.P; if (!P.ctx.physics || !P.char) return false; const p = P.p, I = P.intent; let best: Hit | null = null, bs = 9; const want = I.mag > .2 ? I.yaw : P.y1;
    for (let i = 0; i < 24; i++) { const a = i / 24 * Math.PI * 2, d = Math.abs(wrapAngle(a - want)), reach = d < .8 ? 2.3 : 1.15; const h = this.ray(p[0], p[1] + .62, p[2], Math.sin(a), Math.cos(a), reach); if (!h || Math.abs(h.normal[1]) > .35) continue; if (h.entity && (h.entity.kind === 'ped' || h.entity.kind === 'animal' || (h.entity.vel && Math.hypot(h.entity.vel[0], h.entity.vel[2]) > 1))) continue; const m = P.ctx.physics.mass(h.body); if (m < 60) continue; const s = h.dist * (1 + .35 * d); if (s < bs) { bs = s; best = h; } }
    if (!best) return false; const l = Math.hypot(best.normal[0], best.normal[2]) || 1, n: [number, number] = [best.normal[0] / l, best.normal[2] / l]; const tx = -n[1], tz = n[0];
    // needs some width, so nobody hides behind a broom
    let w = 0; for (const s of [-.3, .3]) if (this.ray(best.point[0] + tx * s + n[0] * .4, p[1] + .62, best.point[2] + tz * s + n[1] * .4, -n[0], -n[1], .7)) w++; if (!w) return false;
    this.face = [best.point[0], p[1], best.point[2]]; this.body = best.body; this.reach = Math.max(1.25, best.dist + .25); this.info = { n, low: false, peek: 0, ready: false, side: 1, normal: [n[0], 0, n[1]] }; P.go(this); return true;
  }
  begin() { const P = this.P; this.v = 0; this.out = 0; this.awayT = 0; this.aimK = 0; this.lost = 0; this.side = Math.sign(rightX(P.cam.yaw) * -this.info!.n[1] + rightZ(P.cam.yaw) * this.info!.n[0]) || 1; this.hold = P.p.slice(); this.flat = 0; this.settled = false; P.unplay(.2); P.ctx.events.emit('cover', { on: true, low: this.info!.low, who: P.ent }); }
  private releasePose() {
    // The entry animation is a one-shot, never tracked by Player.base().
    // An early exit or a quick peek must cancel its queued low idle as well.
    const clip = (this.P.ent as any).act?.name;
    if (clip === 'cover_enter' || clip === 'cover_low_idle') this.P.unplay(.22);
    else this.P.base(null, { fade: .22 });
  }
  end() { const P = this.P; this.info = null; this.releasePose(); P.ctx.events.emit('cover', { on: false, who: P.ent }); if (P.crouching && !P.char?.setHeight(1.72)) { /* stays low */ } else P.crouching = false; }
  fixed(dt: number) {
    const P = this.P, I = P.intent, info = this.info!, C = P.char!, p = P.p, ph = P.ctx.physics!; const jump = I.jumpT < .15; if (I.coverTap) { I.coverTap = false; P.go(P.foot, { speed: 0 }); return; }
    if (jump) { I.jumpT = 9; const plan = P.climb.probe(yawOf(-info.n[0], -info.n[1]), false); if (plan) { P.go(P.climb, plan); return; } P.go(P.foot, { speed: 1 }); return; }
    // the wall we lean on (follows a car that is being towed, notices when it is gone)
    const tx = -info.n[1], tz = info.n[0];
    const probe = (s: number, y: number) => {
      const r = this.ray(p[0] + tx * s + info.n[0] * .15, p[1] + y, p[2] + tz * s + info.n[1] * .15, -info.n[0], -info.n[1], this.reach);
      return r && (r.dist <= 1.25 || r.body === this.body) ? r : null;
    };
    const o0 = -this.out * this.side, h = probe(o0, .62);
    if (h) {
      this.reach = Math.max(1.25, Math.min(this.reach, h.dist + .10));
      this.lost = 0; const l = Math.hypot(h.normal[0], h.normal[2]) || 1; const k = 1 - Math.exp(-dt * 12); info.n[0] += (h.normal[0] / l - info.n[0]) * k; info.n[1] += (h.normal[2] / l - info.n[1]) * k; const q = Math.hypot(info.n[0], info.n[1]) || 1; info.n[0] /= q; info.n[1] /= q; info.normal[0] = info.n[0]; info.normal[2] = info.n[1]; this.face[0] = h.point[0]; this.face[2] = h.point[2]; } else if ((this.lost += dt) > .25) { P.go(P.foot, { speed: 0 }); return; }
    const tall = probe(o0, 1.5), mid = probe(o0, 1.05); info.low = !tall; this.wallTop = tall ? 2 : mid ? 1.25 : .9;
    // where do we want to go: along the wall, or away from it
    const aim = P.aiming; let along = 0; if (I.mag > .15) { const ix = Math.sin(I.yaw), iz = Math.cos(I.yaw), aw = ix * info.n[0] + iz * info.n[1]; along = ix * tx + iz * tz; if (aw > .72 && !aim) { if ((this.awayT += dt) > .16) { P.go(P.foot, { speed: I.sprint ? 2.5 : 1.2, dir: I.yaw }); return; } } else this.awayT = 0; if (I.sprint && Math.abs(along) > .5 && aw > -.2 && !aim) { P.go(P.foot, { speed: 2, dir: I.yaw }); return; } if (aw < -.75) along = 0; } else this.awayT = 0;
    const ahead = (s: number) => { const y = info.low ? .5 : 1.2; return !!probe(o0 + s, y); }; this.edge[0] = !ahead(-.42); this.edge[1] = !ahead(.42); if (Math.abs(along) > .2) this.side = Math.sign(along); info.side = this.side; if ((along < 0 && this.edge[0]) || (along > 0 && this.edge[1])) along = 0;
    // leaning out: round the corner when there is one on our side, else over the top of low cover
    this.aimK = damp(this.aimK, aim ? 1 : 0, 11, dt); const e = this.side < 0 ? this.edge[0] : this.edge[1], e2 = this.side < 0 ? this.edge[1] : this.edge[0]; if (aim && !e && e2) { this.side = -this.side; } const corner = e || e2; info.peek = aim ? corner ? (this.side * (rightX(yawOf(-info.n[0], -info.n[1])) * tx + rightZ(yawOf(-info.n[0], -info.n[1])) * tz) > 0 ? 1 : -1) : info.low ? 2 : 0 : 0; const outT = aim && corner ? .46 : 0; if (!aim && this.out < .02) { this.hold[0] = p[0]; this.hold[2] = p[2]; }
    this.v = damp(this.v, aim ? 0 : along * (info.low ? 1.15 : 1.45), 10, dt); const outV = clamp((outT - this.out) * 9, -2.2, 2.2); this.out += outV * dt; const gap = h ? h.dist - .15 - OFF : 0; const toWall = clamp(gap * 10, -2.4, 3); const vx = tx * (this.v + outV * this.side) - info.n[0] * toWall, vz = tz * (this.v + outV * this.side) - info.n[1] * toWall;
    const wantLow = info.low && !(aim && !corner); if (wantLow !== P.crouching) { if (wantLow) { P.crouching = true; C.setHeight(1.14); } else if (C.setHeight(1.72)) P.crouching = false; } P.crouchK = damp(P.crouchK, wantLow ? .85 : aim && info.low ? .25 : .06, 10, dt);
    // A quick shot must wait for the shoulder to clear cover, even without an aim hold.
    const away = Math.sin(P.cam.yaw) * info.n[0] + Math.cos(P.cam.yaw) * info.n[1] > .28;
    info.ready = aim && this.aimK > .8 && (away || (info.peek === 2 ? !P.crouching && P.crouchK < .42 : info.peek !== 0 && this.out > .32));
    const ox = p[0], oy = p[1], oz = p[2]; P.wish3[0] = vx; P.wish3[1] = P.grounded ? 0 : P.v[1] - 9.81 * dt; P.wish3[2] = vz; P.v[1] = P.wish3[1]; C.move(P.wish3, dt); p[0] = C.pos[0]; p[1] = C.pos[1]; p[2] = C.pos[2]; P.grounded = C.grounded; if (P.grounded) P.groundSurface = C.groundSurface; else if ((P.air += dt) > .3) { P.go(P.foot, { speed: 0 }); return; } if (P.grounded) P.air = 0; P.act[0] = (p[0] - ox) / dt; P.act[1] = (p[1] - oy) / dt; P.act[2] = (p[2] - oz) / dt; P.plat[0] = P.plat[1] = P.plat[2] = 0;
    // stand with the back to the wall; on the move turned the way we go; aim turns the whole body
    const back = yawOf(info.n[0], info.n[1]), slide = yawOf(tx * this.side, tz * this.side), moving = Math.abs(this.v) > .22 || Math.abs(gap) > .16, leaning = this.aimK > .15 || this.out > .05, still = !moving && !leaning; let yaw = back + (moving && Math.abs(gap) < .5 ? wrapAngle(slide - back) * (info.low ? .8 : .5) : 0); if (Math.abs(gap) >= .5) yaw = yawOf(-info.n[0], -info.n[1]); if (leaning) yaw = P.cam.yaw; P.y1 = wrapAngle(P.y0 + clamp(wrapAngle(yaw - P.y0) * 12, -9, 9) * dt); this.gap = Math.max(0, gap + OFF - LEAN * P.bodyScale); this.flat = damp(this.flat, still ? 1 : 0, 9, dt);
    if (still && Math.abs(wrapAngle(yaw - P.y1)) < .9) { P.gait(0, 0, 0, info.low ? .85 : 0, 'cover'); if (!this.settled && info.low) { this.settled = true; P.play('cover_enter', { fade: .16, from: .1, speed: 1.3, hold: true, next: 'cover_low_idle' }); } this.settled = true; const a = (P.ent as any).act; if (!(a && a.name === 'cover_enter' && a.t < .4)) P.base(info.low ? 'cover_low_idle' : this.side > 0 ? 'cover_high_r' : 'cover_high_l', { fade: .32, force: true }); }
    else { this.releasePose(); const s = Math.sin(P.y1), c = Math.cos(P.y1); P.gait(P.act[0] * s + P.act[2] * c, P.act[0] * rightX(P.y1) + P.act[2] * rightZ(P.y1), P.turn, P.crouchK, P.crouchK > .4 ? undefined : aim ? 'aim' : 'cover'); } void ph; void this.body; void sat;
  }
  frame() { const P = this.P, e = P.ent, k = this.info ? this.gap * this.flat : 0; if (k > .002) { const E = e.pos as number[]; P.pos[0] = E[0] -= this.info!.n[0] * k; P.pos[2] = E[2] -= this.info!.n[1] * k; } if (!P.ctx.combat) e.aimAt = P.aiming ? P.cam.aimPoint : null; e.lookAt = P.aiming ? P.cam.aimPoint : this.gaze(); }
  private g = [0, 0, 0]; private gaze() { const P = this.P, y = P.cam.yaw; this.g[0] = P.pos[0] + Math.sin(y) * 10; this.g[1] = P.pos[1] + 1.4; this.g[2] = P.pos[2] + Math.cos(y) * 10; return this.g; }
}
