// Everything that disturbs the camera, as physical impulses with a decay. Scaled by the comfort settings, zero when motion is switched off.
import { clamp, sat } from '../../core/math';
import { Kick, noise1, rightX, rightZ } from '../util';
import type { Pose } from './pose';
export class Shake {
  private tr = 0; private hold = 0; private kp = new Kick(4.6, .42); private ky = new Kick(4.1, .42); private kr = new Kick(3.6, .45); private kz = new Kick(3.4, .55); private t = 0; private wind = 0;
  /** 0..1 noise that dies away within about a second */ trauma(a: number, hold = 0) { this.tr = Math.min(1, this.tr + a); this.hold = Math.max(this.hold, hold); }
  /** shove from a direction (world), a 0..1 */
  impulse(d: ArrayLike<number>, a: number, yaw: number) { const l = Math.hypot(d[0], d[1], d[2]) || 1, f = (d[0] * Math.sin(yaw) + d[2] * Math.cos(yaw)) / l, r = (d[0] * rightX(yaw) + d[2] * rightZ(yaw)) / l; this.kp.hit(-f * a * .75 + (d[1] / l) * a * .5); this.ky.hit(-r * a * .55); this.kr.hit(r * a * .8); this.kz.hit(-f * a * 1.6); }
  gust(k: number) { this.wind = k; }
  reset() { this.tr = this.hold = 0; for (const k of [this.kp, this.ky, this.kr, this.kz]) k.x = k.v = 0; }
  apply(o: Pose, dt: number, scale: number) {
    this.t += dt; if (this.hold > 0) this.hold -= dt; else this.tr = Math.max(0, this.tr - dt * (.55 + this.tr * .9)); this.kp.step(dt); this.ky.step(dt); this.kr.step(dt); this.kz.step(dt); if (scale <= 0) return; const e = this.tr * this.tr * scale, z = clamp(o.fov / .75, .25, 1.2), t = this.t * 13; const g = this.wind * .0011 * scale;
    o.pitch += z * (e * .021 * noise1(t, 1) + this.kp.x * .06 * scale + g * noise1(this.t * 5, 5)); o.yaw += z * (e * .018 * noise1(t * .93, 2) + this.ky.x * .06 * scale + g * noise1(this.t * 4.3, 6)); o.roll += e * .016 * noise1(t * .81, 3) + this.kr.x * .05 * scale; const back = this.kz.x * .05 * scale; o.p[0] += Math.sin(o.yaw) * back + rightX(o.yaw) * e * .02 * noise1(t * .7, 7); o.p[1] += e * .018 * noise1(t * .77, 8); o.p[2] += Math.cos(o.yaw) * back + rightZ(o.yaw) * e * .02 * noise1(t * .7, 7);
  }
  get level() { return sat(this.tr); }
}
