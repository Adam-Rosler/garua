// Small motion helpers shared by the player and camera code. No allocation in the hot paths.
import { clamp, sat, wrapAngle } from '../core/math';
/** critically damped spring towards a moving target (Lowe, Game Programming Gems 4); keeps its own velocity so it never kinks */
export class Spring {
  v = 0;
  constructor(public x = 0) { }
  to(target: number, time: number, dt: number): number {
    if (time <= 1e-4) { this.v = 0; return this.x = target; }
    const w = 2 / time, e = w * dt, k = 1 / (1 + e + .48 * e * e + .235 * e * e * e), d = this.x - target, t = (this.v + w * d) * dt;
    this.v = (this.v - w * t) * k; return this.x = target + (d + t) * k;
  }
  set(x: number) { this.x = x; this.v = 0; return x; }
}
export class Spring3 {
  p: number[] = [0, 0, 0]; v: number[] = [0, 0, 0];
  to(t: ArrayLike<number>, time: number, dt: number) {
    if (time <= 1e-4) return this.set(t); const w = 2 / time, e = w * dt, k = 1 / (1 + e + .48 * e * e + .235 * e * e * e);
    for (let i = 0; i < 3; i++) { const d = this.p[i] - t[i], q = (this.v[i] + w * d) * dt; this.v[i] = (this.v[i] - w * q) * k; this.p[i] = t[i] + (d + q) * k; } return this.p;
  }
  set(t: ArrayLike<number>) { for (let i = 0; i < 3; i++) { this.p[i] = t[i]; this.v[i] = 0; } return this.p; }
}
/** underdamped second-order response (landing dips, camera kicks): x'' = -2ζω x' - ω² x */
export class Kick {
  x = 0; v = 0; constructor(public freq = 5, public damp = .55) { }
  hit(dv: number) { this.v += dv; }
  step(dt: number) { const w = this.freq * Math.PI * 2; for (let n = Math.max(1, Math.ceil(dt / .008)), h = dt / n; n > 0; n--) { this.v += (-2 * this.damp * w * this.v - w * w * this.x) * h; this.x += this.v * h; } return this.x; }
}
const hsh = (n: number) => { n = Math.imul(n ^ (n >>> 15), 0x2c1b3c6d); n = Math.imul(n ^ (n >>> 12), 0x297a2d39); return ((n ^ (n >>> 15)) >>> 0) / 2147483648 - 1; };
/** smooth 1-D gradient noise, −1..1 */
export function noise1(t: number, seed = 0): number { const i = Math.floor(t), f = t - i, u = f * f * f * (f * (f * 6 - 15) + 10); const a = hsh(i + seed * 7919) * f, b = hsh(i + 1 + seed * 7919) * (f - 1); return (a + (b - a) * u) * 2; }
export const fbm1 = (t: number, seed = 0) => noise1(t, seed) * .62 + noise1(t * 2.13 + 11.3, seed + 5) * .28 + noise1(t * 4.41 + 3.7, seed + 9) * .1;
export const ease = { inOut: (t: number) => t * t * t * (t * (t * 6 - 15) + 10), in: (t: number) => t * t, out: (t: number) => 1 - (1 - t) * (1 - t), linear: (t: number) => t, soft: (t: number) => t * t * (3 - 2 * t) };
/** moves a towards b by at most d */
export const approach = (a: number, b: number, d: number) => a < b ? Math.min(b, a + d) : Math.max(b, a - d);
/** piecewise-linear curve lookup: pts = [x0,y0,x1,y1,…] */
export function curve(x: number, pts: number[]): number { const n = pts.length; if (x <= pts[0]) return pts[1]; for (let i = 2; i < n; i += 2) if (x <= pts[i]) { const t = (x - pts[i - 2]) / (pts[i] - pts[i - 2]); return pts[i - 1] + (pts[i + 1] - pts[i - 1]) * t; } return pts[n - 1]; }
export const remap = (x: number, a: number, b: number, c: number, d: number) => c + (d - c) * sat((x - a) / (b - a));
/** yaw of a horizontal direction */
export const yawOf = (x: number, z: number) => Math.atan2(x, z);
/** right-hand vector of a yaw (camera / body right) */
export const rightX = (yaw: number) => -Math.cos(yaw), rightZ = (yaw: number) => Math.sin(yaw);
export function rotY(q: number[], yaw: number) { q[0] = 0; q[1] = Math.sin(yaw / 2); q[2] = 0; q[3] = Math.cos(yaw / 2); return q; }
/** Catmull-Rom through pts, u in 0..1 over the whole path (uniform in segments) */
export function spline(pts: ArrayLike<number>[], u: number, out: number[]): number[] {
  const n = pts.length - 1; if (n < 1) { for (let k = 0; k < 3; k++) out[k] = pts[0][k]; return out; } const x = clamp(u, 0, 1) * n, i = Math.min(n - 1, Math.floor(x)), t = x - i; const a = pts[Math.max(0, i - 1)], b = pts[i], c = pts[i + 1], d = pts[Math.min(n, i + 2)];
  for (let k = 0; k < 3; k++) out[k] = .5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t * t * t); return out;
}
export const wait = (s: number) => new Promise<void>(r => setTimeout(r, s * 1000));
/** critically damped angle, always takes the short way */
export class SpringAngle {
  v = 0; constructor(public x = 0) { }
  to(target: number, time: number, dt: number): number { const t = this.x + wrapAngle(target - this.x); if (time <= 1e-4) { this.v = 0; return this.x = wrapAngle(t); } const w = 2 / time, e = w * dt, k = 1 / (1 + e + .48 * e * e + .235 * e * e * e), d = this.x - t, q = (this.v + w * d) * dt; this.v = (this.v - w * q) * k; return this.x = wrapAngle(t + (d + q) * k); }
  set(x: number) { this.x = wrapAngle(x); this.v = 0; return this.x; }
}
/** local → world for a yawed frame: lx to the left (+X of a model facing +Z), lz forward */
export const fromYaw = (yaw: number, lx: number, lz: number, o: number[], p: ArrayLike<number>) => { const s = Math.sin(yaw), c = Math.cos(yaw); o[0] = p[0] + c * lx + s * lz; o[2] = p[2] - s * lx + c * lz; return o; };
/** share of the old pose that is still visible t seconds after a full-body clip was started with this fade (the actor blends with a critically damped spring); lets the root move exactly against it */
export const rest = (t: number, fade: number) => { const y = 1.3863 / Math.max(.02, fade * .3) * Math.max(0, t); return (1 + y) * Math.exp(-y); };
