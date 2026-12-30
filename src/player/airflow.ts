// Wind over the real terrain. The mean flow is precomputed (tools/player/airflow.py: potential flow over the cliffs of the Costa Verde and the towers behind them);
// here it gets the wind of the day, gusts, rotor behind the cliff edge and weak thermals over the warm city.
import type { Ctx } from '../core/types';
import { loadGBin } from '../core/gbin';
import { clamp, lerp, sat, smooth } from '../core/math';
import { fbm1, noise1 } from './util';
interface Grid { x0: number; z0: number; step: number; nx: number; nz: number; levels: number[]; wind: number[]; scale: number }
export class Airflow {
  private m: Grid | null = null; private w!: Int8Array; private s!: Int8Array; private c!: Int8Array; private rotor!: Uint8Array; private busy: Promise<void> | null = null; private sm = [0, 0, 0];
  constructor(private ctx: Ctx) { }
  get loaded() { return !!this.m; }
  load(): Promise<void> { return this.busy ??= loadGBin('data/player/airflow.gbin').then(g => { this.w = g.arr.w; this.s = g.arr.s; this.c = g.arr.c; this.rotor = g.arr.rotor; this.m = g.meta; }, e => { console.warn('[player] airflow field missing, flat wind only', e?.message ?? e); this.busy = null; }); }
  /** sea breeze 10 m above the water, m/s */
  speed(): number { const E = this.ctx.env, k = E.state.windK ?? .3, h = E.tod ?? 15; const day = .5 + .5 * smooth(8, 12.5, h) * (1 - smooth(18.5, 22, h)); return (1.4 + 15.5 * k) * lerp(1, day, sat(1.6 - k * 1.6)); }
  /** mean flow factors at a point: [along wind, up, across], 1/0/0 far from everything */
  private sample(x: number, y: number, z: number): number[] {
    const o = this.sm, m = this.m; o[0] = 1; o[1] = 0; o[2] = 0; if (!m) return o; const fx = (x - m.x0) / m.step, fz = (z - m.z0) / m.step; if (fx < 0 || fz < 0 || fx >= m.nx - 1 || fz >= m.nz - 1) return o; const L = m.levels, n = L.length; if (y >= L[n - 1]) { const f = Math.exp(-(y - L[n - 1]) / 130); this.level(n - 1, fx, fz, o); o[0] = 1 + (o[0] - 1) * f; o[1] *= f; o[2] *= f; return o; } let k = 0; while (k < n - 2 && y > L[k + 1]) k++; const t = clamp((y - L[k]) / (L[k + 1] - L[k]), 0, 1); this.level(k, fx, fz, o); const a = o[0], b = o[1], c = o[2]; this.level(k + 1, fx, fz, o); o[0] = a + (o[0] - a) * t; o[1] = b + (o[1] - b) * t; o[2] = c + (o[2] - c) * t; return o;
  }
  private level(k: number, fx: number, fz: number, o: number[]) { const m = this.m!, i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j, a = k * m.nx * m.nz + j * m.nx + i, b = a + m.nx, q = m.scale, w0 = (1 - u) * (1 - v), w1 = u * (1 - v), w2 = (1 - u) * v, w3 = u * v; const f = (A: Int8Array) => (A[a] * w0 + A[a + 1] * w1 + A[b] * w2 + A[b + 1] * w3) * q; o[0] = f(this.s); o[1] = f(this.w); o[2] = f(this.c); }
  private rot(x: number, z: number) { const m = this.m; if (!m) return 0; const i = Math.round((x - m.x0) / m.step), j = Math.round((z - m.z0) / m.step); return i < 0 || j < 0 || i >= m.nx || j >= m.nz ? 0 : this.rotor[j * m.nx + i] / 255; }
  /** air velocity (m/s) at a point; agl = height above whatever is below */
  at(x: number, y: number, z: number, agl: number, out: number[]): number[] {
    const E = this.ctx.env, W = E.state.wind ?? [.35, -.937], t = E.time ?? this.ctx.time.now, U = this.speed(), m = this.m; const f = this.sample(x, y, z); const turn = m ? W[0] * m.wind[0] + W[1] * m.wind[1] : 1; const prof = clamp(Math.pow(Math.max(y, 2) / 10, .11), .8, 1.32);
    // gusts drift with the wind; the rotor sits low behind the edge
    const ax = x * W[0] + z * W[1], g = 1 + .13 * fbm1(t * .11 - ax * .006, 3), sw = .11 * fbm1(t * .05 + ax * .002, 7), rk = this.rot(x, z) * sat(1 - agl / 34) * sat(agl / 1.5), ti = .045 + .30 * rk; const base = U * prof * g, s = base * lerp(f[0], Math.min(f[0], .45), rk), c = base * (f[2] + sw); const n = 13 / 60, q = t * n * 4;
    const tx = noise1(q + x * .021, 11), ty = noise1(q * 1.13 + (x + z) * .024, 12), tz = noise1(q * .93 + z * .021, 13); out[0] = W[0] * s + -W[1] * c + base * ti * tx; out[2] = W[1] * s + W[0] * c + base * ti * tz;
    let up = base * f[1] * turn + base * ti * .8 * ty; const land = y - agl > 20 ? 1 : 0, sun = sat((E.sinAlt ?? .5) * 1.6) * sat(1.15 - (E.state.cloud ?? 0)); if (land && sun > .05) { const h = noise1((x - W[0] * agl * 1.2) / 210, 21) + noise1((z - W[1] * agl * 1.2) / 230, 22) + noise1(t * .008, 23) * .5; up += sun * (sat(h - .15) * 1.9 - .16) * smooth(15, 90, agl); } out[1] = up * sat(agl / 5 + .15); return out;
  }
}
