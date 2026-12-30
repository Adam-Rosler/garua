// Z: the ride as television would show it. Tripods and cranes that wait beside the road ahead, long lenses that pan with you, now and then a camera car; cuts when the view is lost.
import { LAYER } from '../../core/types';
import { clamp, damp, sat } from '../../core/math';
import { Spring, fbm1 } from '../util';
import type { CameraRig } from './index';
import { aimAt, type Pose } from './pose';
type Kind = 'tripod' | 'low' | 'crane' | 'car' | 'drone';
export class CineCam {
  on = false; private kind: Kind = 'tripod'; private p = [0, 0, 0]; private v = [0, 0, 0]; private t = 0; private dur = 7; private lost = 0; private tx = new Spring(); private ty = new Spring(); private tz = new Spring(); private zoom = .5; private n = 0; private off = [0, 0, 0]; private wait = 0; private fresh = true; private last: Kind = 'car';
  constructor(private R: CameraRig) { }
  toggle(on = !this.on) { this.on = on; this.t = 1e9; this.fresh = true; }
  private rnd(i: number) { const x = Math.sin(this.n * 12.9898 + i * 78.233 + this.R.ctx.time.frame * .001) * 43758.5453; return x - Math.floor(x); }
  private subject(o: number[]) { const P = this.R.P, v = P.ride.v; if (v && P.state === P.ride) { o[0] = v.pos[0]; o[1] = v.pos[1] + (v.spec?.dims?.[1] ?? 1.5) * .55; o[2] = v.pos[2]; } else { o[0] = P.pos[0]; o[1] = P.pos[1] + (P.state === P.glide ? 2.6 : 1.15); o[2] = P.pos[2]; } return o; }
  private s = [0, 0, 0];
  private see(a: ArrayLike<number>, b: ArrayLike<number>) { const ph = this.R.ctx.physics; if (!ph) return true; const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(d[0], d[1], d[2]); if (l < 1.5) return false; const h = ph.raycast(a as number[], [d[0] / l, d[1] / l, d[2] / l], l - 1.4, LAYER.world, this.R.P.ride.v?.body ?? 0); return !h; }
  /** find a place for the next shot */
  private place(): boolean {
    const R = this.R, P = R.P, c = R.ctx, ph = c.physics, W: any = c.world; this.n++; const s = this.subject(this.s), v = P.ride.v?.vel && P.state === P.ride ? P.ride.v.vel : P.vel, sp = Math.hypot(v[0], v[2]), yaw = sp > .6 ? Math.atan2(v[0], v[2]) : P.yaw; const kinds: Kind[] = P.state === P.glide ? ['drone', 'crane', 'drone'] : sp > 6 ? ['tripod', 'low', 'car', 'crane', 'tripod', 'drone'] : ['tripod', 'low', 'crane'];
    for (let i = 0; i < 10; i++) { const k = kinds[Math.floor(this.rnd(i) * kinds.length)]; if (k === this.last && i < 6) continue; const side = this.rnd(i + 20) < .5 ? -1 : 1, fx = Math.sin(yaw), fz = Math.cos(yaw), rx = -Math.cos(yaw) * side, rz = Math.sin(yaw) * side; const ahead = k === 'car' ? 4 + this.rnd(i + 3) * 3 : clamp(sp * (1.6 + this.rnd(i + 5) * 1.4), 4, 70) * (k === 'drone' ? .4 : 1), lat = k === 'car' ? 2.6 : k === 'crane' ? 5 + this.rnd(i + 7) * 7 : k === 'drone' ? 9 + this.rnd(i + 7) * 14 : 2.8 + this.rnd(i + 7) * 5.5; const x = s[0] + fx * ahead + rx * lat, z = s[2] + fz * ahead + rz * lat; let g = P.floorAt(x, s[1] + 3, z, 30); const w = W?.waterY?.(x, z); if (w > g) g = w + .4; if (Math.abs(g - s[1]) > 14 && k !== 'drone') continue; const h = k === 'low' ? .32 : k === 'crane' ? 3.6 + this.rnd(i + 9) * 4 : k === 'car' ? .85 : k === 'drone' ? 8 + this.rnd(i + 9) * 16 : 1.45; const q = [x, (k === 'drone' ? Math.max(g, s[1]) : g) + h, z];
      if (ph?.overlap(q, .45, LAYER.world | LAYER.vehicle).length || !this.see(q, s)) continue; const later = [s[0] + fx * ahead * .55, s[1], s[2] + fz * ahead * .55]; if (k !== 'car' && sp > 3 && !this.see(q, later)) continue; this.kind = this.last = k; this.p = q; this.off = [q[0] - s[0], q[1] - s[1], q[2] - s[2]]; this.v = k === 'drone' ? [fx * sp * .55 + rx * .6, .5, fz * sp * .55 + rz * .6] : k === 'crane' ? [fx * .6, .35 * (this.rnd(i + 11) - .5), fz * .6] : [0, 0, 0]; this.t = 0; this.dur = 5.5 + this.rnd(i + 13) * 4.5; this.lost = 0; this.tx.set(s[0]); this.ty.set(s[1]); this.tz.set(s[2]); return true; } return false;
  }
  private q = [0, 0, 0]; private lookT = 0;
  /** the camera stops before whatever is in its way; when something drives into it the shot is over */
  private go(n: number[]): boolean {
    const ph = this.R.ctx.physics, p = this.p, x = n[0] - p[0], y = n[1] - p[1], z = n[2] - p[2], l = Math.hypot(x, y, z), me = this.R.P.ride.v?.body ?? 0; if (!ph) { p[0] = n[0]; p[1] = n[1]; p[2] = n[2]; return true; }
    if (l > 1e-5) { const h = ph.sphereCast(p, [x / l, y / l, z / l], l, .3, LAYER.world | LAYER.vehicle, me); if (h) { this.v[0] = this.v[1] = this.v[2] = 0; if (this.kind === 'car') this.lost = 1; } else { p[0] = n[0]; p[1] = n[1]; p[2] = n[2]; } }
    if (--this.lookT > 0) return true; this.lookT = 3; if (!ph.overlap(p, .16, LAYER.world | LAYER.vehicle).some(b => b !== me)) return true; if (this.lost > .55) return false; this.lost = 1; this.wait = 0; return true;
  }
  update(dt: number, o: Pose): boolean {
    const R = this.R, P = R.P; this.t += dt; const s = this.subject(this.s), d = Math.hypot(s[0] - this.p[0], s[1] - this.p[1], s[2] - this.p[2]); if (this.t < this.dur) { this.lost = this.see(this.p, s) ? Math.max(0, this.lost - dt) : this.lost + dt; } let cut = false; if (this.t >= this.dur || this.lost > .55 || (this.kind !== 'car' && d > 95) || d < 1.1) { this.wait -= dt; if (this.wait <= 0) { if (this.place()) { cut = true; this.fresh = false; R.cut(); } else { this.wait = .5; if (this.fresh) return false; } } }
    if (!cut) { const n = this.q, car = this.kind === 'car'; for (let i = 0; i < 3; i++) n[i] = car ? damp(this.p[i], s[i] + this.off[i] * (1 - .12 * sat(this.t / this.dur)), 7, dt) : this.p[i] + this.v[i] * dt; if (!this.go(n)) { /* nowhere better to stand: the ordinary camera takes over */ this.fresh = true; return false; } } const lag = this.kind === 'car' ? .1 : .16; this.tx.to(s[0], lag, dt); this.ty.to(s[1], lag, dt); this.tz.to(s[2], lag, dt); o.p[0] = this.p[0]; o.p[1] = this.p[1]; o.p[2] = this.p[2]; const lead = P.vel; const k = sat(d / 40) * .22; aimAt(o, [this.tx.x + lead[0] * k, this.ty.x + .1, this.tz.x + lead[2] * k]);
    // the operator holds the subject at about the same size
    const size = (P.state === P.ride ? (P.ride.v?.spec?.dims?.[2] ?? 4.4) * 1.15 : P.state === P.glide ? 12 : 2.3); const want = clamp(2 * Math.atan(size * (this.kind === 'low' ? .62 : .8) / Math.max(1, d)), 6 * Math.PI / 180, 52 * Math.PI / 180); this.zoom = cut ? want : damp(this.zoom, want, 2.2, dt); o.fov = this.zoom; o.near = .1; const hand = R.motion ? sat(this.zoom / .5 + .3) : 0, t = R.t; o.roll = hand * .003 * fbm1(t * .4, 81); o.yaw += hand * .0022 * fbm1(t * .9, 82); o.pitch += hand * .0018 * fbm1(t * 1.1, 83); return true;
  }
}
