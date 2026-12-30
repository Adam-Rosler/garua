// Inertialised blending of a whole pose (local rotations + pelvis offset) for any rig: the pose on screen keeps its momentum and glides into whatever is asked next.
import type { F32 } from './qmath'; import { clamp } from './pose';
const X3 = new Float32Array(3), Y3 = new Float32Array(3), Z3 = new Float32Array(3);
/** rotation vector of a·conj(b), shortest way */
function rv(o: F32, a: F32, ai: number, b: F32, bi: number) { const ax = a[ai], ay = a[ai + 1], az = a[ai + 2], aw = a[ai + 3], bx = -b[bi], by = -b[bi + 1], bz = -b[bi + 2], bw = b[bi + 3]; let x = aw * bx + ax * bw + ay * bz - az * by, y = aw * by - ax * bz + ay * bw + az * bx, z = aw * bz + ax * by - ay * bx + az * bw, w = aw * bw - ax * bx - ay * by - az * bz; if (w < 0) { x = -x; y = -y; z = -z; w = -w; } const s = Math.sqrt(x * x + y * y + z * z), k = s < 1e-5 ? 2 : 2 * Math.atan2(s, w) / s; o[0] = x * k; o[1] = y * k; o[2] = z * k; }
/** What is left of the old movement dies away with three equal poles: position, speed and acceleration go on without a jump (a critically damped spring starts with a jerk, seen as a twitch of the hands). `GLIDE` / half = rate, so that a blend is over after the same time as before */ export const GLIDE = 1.86;
/** one step of x, v (+3), a (+6) at o[i]; y = rate, E = exp(−y·dt) */
export function glide3(o: F32, i: number, y: number, E: number, dt: number) { const x = o[i], v = o[i + 3], c1 = v + y * x, c2 = .5 * (o[i + 6] + 2 * y * v + y * y * x), p = x + (c1 + c2 * dt) * dt, d = c1 + 2 * c2 * dt; o[i] = E * p; o[i + 3] = E * (d - y * p); o[i + 6] = E * (2 * c2 - 2 * y * d + y * y * p); }
export class Inertia {
  /** poses shown one and two frames ago: n rotations + pelvis */ p1: F32; p0: F32; seen = 0; private dt1 = 0; private off: F32; private half = .1; private left = 0; private ask = 0;
  constructor(private n: number) { this.p1 = new Float32Array(n * 4 + 3); this.p0 = new Float32Array(n * 4 + 3); this.off = new Float32Array(n * 9 + 9); }
  /** the next pose starts from the present one and is reached after about `fade` seconds */
  want(fade: number) { this.ask = Math.max(this.ask, Math.max(.02, fade * .3)); }
  get busy() { return this.left > 0 || this.ask > 0; }
  reset() { this.seen = 0; this.left = this.ask = 0; }
  /** q, p = pose wanted now (changed in place); before(q, p) must write the wanted pose of dt seconds ago when a blend starts */
  step(q: F32, p: F32, dt: number, before: (q: F32, p: F32) => void, tq: F32, tp: F32) {
    const n = this.n, O = this.off, b = n * 4, o6 = n * 9; if (this.ask > 0) {
      if (this.seen >= 1 && dt > 1e-4) { before(tq, tp); const y0 = GLIDE / this.ask, a = this.p1, z = this.p0, i1 = 1 / dt, i0 = this.seen > 1 && this.dt1 > 1e-4 ? 1 / this.dt1 : 0; for (let j = 0; j < n; j++) { const k = j * 4, o = j * 9; rv(X3, a, k, q, k); rv(Y3, a, k, z, k); rv(Z3, q, k, tq, k); for (let e = 0; e < 3; e++) { O[o + e] = X3[e]; O[o + 3 + e] = clamp(Y3[e] * i0 - Z3[e] * i1, -14, 14); O[o + 6 + e] = -O[o + 3 + e] * y0; } } for (let e = 0; e < 3; e++) { O[o6 + e] = a[b + e] - p[e]; O[o6 + 3 + e] = clamp((a[b + e] - z[b + e]) * i0 - (p[e] - tp[e]) * i1, -4, 4); O[o6 + 6 + e] = -O[o6 + 3 + e] * y0; } this.half = this.ask; this.left = this.ask * 9; }
      this.ask = 0; }
    if (this.left > 0) { this.left -= dt; const y = GLIDE / this.half, E = Math.exp(-y * dt); for (let j = 0; j <= n; j++) { const o = j * 9; for (let e = 0; e < 3; e++) glide3(O, o + e, y, E, dt); if (j === n) { p[0] += O[o]; p[1] += O[o + 1]; p[2] += O[o + 2]; break; } const x = O[o], yy = O[o + 1], z = O[o + 2], a2 = x * x + yy * yy + z * z; if (a2 < 1e-10) continue; const a = Math.sqrt(a2), s = Math.sin(a * .5) / a, k = j * 4, bx = q[k], by = q[k + 1], bz = q[k + 2], bw = q[k + 3], ax = x * s, ay = yy * s, az = z * s, aw = Math.cos(a * .5); q[k] = aw * bx + ax * bw + ay * bz - az * by; q[k + 1] = aw * by - ax * bz + ay * bw + az * bx; q[k + 2] = aw * bz + ax * by - ay * bx + az * bw; q[k + 3] = aw * bw - ax * bx - ay * by - az * bz; } }
    if (dt > 0) { const t = this.p0; this.p0 = this.p1; this.p1 = t; for (let i = 0; i < b; i++) t[i] = q[i]; t[b] = p[0]; t[b + 1] = p[1]; t[b + 2] = p[2]; this.dt1 = dt; this.seen = Math.min(2, this.seen + 1); }
  }
}
