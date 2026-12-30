import type { Ctx, V3Like } from '../core/types'; import { clamp, lerp, wrapAngle } from '../core/math'; import type { L, P3 } from './types';
export const T = (es: string, en: string): L => ({ es, en });
type A3 = ArrayLike<number>;
export const d2 = (a: A3, b: A3) => Math.hypot(a[0] - b[0], a[2] - b[2]);
export const d3 = (a: A3, b: A3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
export const yawTo = (a: A3, b: A3) => Math.atan2(b[0] - a[0], b[2] - a[2]);
/** point `f` metres ahead and `r` metres to the right of p looking along yaw */
export const ahead = (p: A3, yaw: number, f: number, r = 0, u = 0): P3 => [p[0] + Math.sin(yaw) * f - Math.cos(yaw) * r, p[1] + u, p[2] + Math.cos(yaw) * f + Math.sin(yaw) * r];
export const copy3 = (p: A3): P3 => [p[0], p[1], p[2]];
export const soles = (n: number, dec = 0) => `S/ ${(dec ? n : Math.round(n)).toLocaleString('en-US', { minimumFractionDigits: dec, maximumFractionDigits: dec })}`;
export const mmss = (s: number) => { s = Math.max(0, s); const m = Math.floor(s / 60); return `${m}:${String(Math.floor(s - m * 60)).padStart(2, '0')}`; };
export const lapTime = (s: number) => { const m = Math.floor(s / 60), r = s - m * 60; return `${m}:${r < 10 ? '0' : ''}${r.toFixed(2)}`; };
export const fmtKm = (m: number) => m < 950 ? `${Math.round(m / 10) * 10} m` : `${(m / 1000).toFixed(1)} km`;
export const uniq = <X>(a: X[]) => [...new Set(a)];
export const angDiff = (a: number, b: number) => Math.abs(wrapAngle(a - b));

/** poly-line with arc-length access (routes, circuits, tails) */
export class Path {
  readonly s: Float64Array; readonly len: number; readonly n: number;
  constructor(readonly p: ArrayLike<number>[], readonly loop = false) { const m = loop ? p.length + 1 : p.length; this.n = m; this.s = new Float64Array(m); for (let i = 1; i < m; i++) this.s[i] = this.s[i - 1] + d3(this.pt(i - 1), this.pt(i)); this.len = this.s[m - 1] || 0; }
  pt(i: number) { return this.p[this.loop ? ((i % this.p.length) + this.p.length) % this.p.length : clamp(i, 0, this.p.length - 1)]; }
  private seg(s: number) { let a = 0, b = this.n - 1; while (b - a > 1) { const m = (a + b) >> 1; if (this.s[m] <= s) a = m; else b = m; } return a; }
  wrap(s: number) { return this.loop ? ((s % this.len) + this.len) % this.len : clamp(s, 0, this.len); }
  at(s: number, out: number[] = [0, 0, 0]): number[] { s = this.wrap(s); const i = this.seg(s), a = this.pt(i), b = this.pt(i + 1), L = this.s[Math.min(i + 1, this.n - 1)] - this.s[i] || 1, k = clamp((s - this.s[i]) / L, 0, 1); for (let c = 0; c < 3; c++) out[c] = lerp(a[c] ?? 0, b[c] ?? 0, k); return out; }
  yaw(s: number, span = 2) { const a = this.at(s - span), b = this.at(s + span); return Math.atan2(b[0] - a[0], b[2] - a[2]); }
  /** arc length of the closest point; hint keeps it local on self-crossing routes */
  near(p: V3Like, hint = -1, win = 1e9): { s: number; d: number } { let bs = 0, bd = 1e18; for (let i = 0; i < this.n - 1; i++) { if (hint >= 0) { let g = Math.abs(this.s[i] - hint); if (this.loop) g = Math.min(g, this.len - g); if (g > win) continue; } const a = this.pt(i), b = this.pt(i + 1), dx = b[0] - a[0], dz = b[2] - a[2], q = dx * dx + dz * dz || 1e-9, k = clamp(((p[0] - a[0]) * dx + (p[2] - a[2]) * dz) / q, 0, 1); const ex = a[0] + dx * k - p[0], ez = a[2] + dz * k - p[2], d = ex * ex + ez * ez; if (d < bd) { bd = d; bs = this.s[i] + (this.s[i + 1] - this.s[i]) * k; } } return { s: bs, d: Math.sqrt(bd) }; }
  /** radius of curvature around s, metres (for cornering speed) */
  radius(s: number, h = 7) { const a = this.at(s - h), b = this.at(s), c = this.at(s + h); const A = d2(a, b), B = d2(b, c), C = d2(a, c), k = Math.abs((b[0] - a[0]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[0] - a[0])) / 2; return k < 1e-3 ? 1e4 : A * B * C / (4 * k); }
}
/** smallest-first queue used by text layout and event schedulers */
export const byKey = <X>(k: (x: X) => number) => (a: X, b: X) => k(a) - k(b);
/** walkable height at x,z; near y when given (terraces, bridges, rooms) */
export function floorAt(ctx: Ctx, x: number, z: number, y?: number): number { const w = ctx.world; let g = NaN; try { g = y === undefined ? w?.groundY(x, z) ?? NaN : w?.floorY(x, y + .6, z) ?? NaN; } catch { } return Number.isFinite(g) ? g : y ?? 0; }
/** level of the sea at a place (waves included when the world knows them) */ export const seaY = (c: Ctx, x: number, z: number): number => { const w: any = (c.world as any)?.waterY, y = typeof w === 'function' ? w.call(c.world, x, z) : w; return Number.isFinite(y) && y > -50 ? y : 0; };
