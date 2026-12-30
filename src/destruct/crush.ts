// What stands in the way of a falling building: garden walls and things in the street. The motion is known ahead of time,
// so the blows are found once and carried out when the pieces arrive.
import type { Ctx } from '../core/types';
import type { FallOut } from './destruct.jobs';

/** one blow: at `t` seconds, `E` J, `m` kg with `v` m/s at p in direction d; the striker is about 2r wide */
export interface Smash { t: number; E: number; m: number; v: number; r: number; p: number[]; d: number[]; lot?: { bldg: string; seg: number; s: number; y: number }; prop?: any }
export interface Obstacle { /** foot, world */ a: number[]; b: number[]; /** half thickness or radius */ w: number; y0: number; y1: number; lot?: { bldg: string; seg: number }; prop?: any }
const pause = () => new Promise<void>(r => setTimeout(r, 0));

/** garden walls (own and neighbours') and street furniture inside the reach of the heap */
export function obstacles(c: Ctx, own: string, box: number[], size: (e: any) => { r: number; h: number } | null): Obstacle[] {
  const x = c as any, B = x.buildings, m = [(box[0] + box[3]) / 2, box[1] + 2, (box[2] + box[5]) / 2], R = Math.hypot(box[3] - box[0], box[5] - box[2]) / 2 + 2, o: Obstacle[] = [], near = (px: number, pz: number, r: number) => px > box[0] - r && px < box[3] + r && pz > box[2] - r && pz < box[5] + r;
  const ids = new Set<string>([own]); for (const q of B?.near?.(m, R) ?? []) ids.add(q.id ?? q.rec?.id);
  for (const id of ids) for (const w of B?.lotWalls?.(id) ?? []) { const l = Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]); if (l < .3 || !near((w.a[0] + w.b[0]) / 2, (w.a[1] + w.b[1]) / 2, l / 2 + .5)) continue; const nx = -(w.b[1] - w.a[1]) / l * w.thick / 2, nz = (w.b[0] - w.a[0]) / l * w.thick / 2; o.push({ a: [w.a[0] - nx, w.a[1] - nz], b: [w.b[0] - nx, w.b[1] - nz], w: w.thick / 2, y0: w.y, y1: w.y + w.h, lot: { bldg: id, seg: w.seg } }); }
  for (const e of x.world?.propsNear?.(m, R) ?? []) { if (!e || e.state === 'gone' || !near(e.pos[0], e.pos[2], 1)) continue; const s = size(e); if (s && s.h > .12) o.push({ a: [e.pos[0], e.pos[2]], b: [e.pos[0], e.pos[2]], w: Math.min(1.6, s.r), y0: e.pos[1], y1: e.pos[1] + s.h, prop: e }); }
  return o;
}

/** blows in the order of time. mass and r: per piece; o: origin of the motion */
export async function inTheWay(L: Obstacle[], F: Pick<FallOut, 'keys' | 'frames' | 'pieces' | 'dt' | 'stay'>, o: number[], mass: ArrayLike<number>, r: ArrayLike<number>): Promise<Smash[]> {
  const n = F.pieces, K = F.keys, N = n * 7, X = new Float32Array(n * 5), out: Smash[] = []; let t0 = performance.now(); const rest = async () => { if (performance.now() - t0 > 2) { await pause(); t0 = performance.now(); } };
  for (let i = 0; i < n; i++) { let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9, y0 = 1e9; for (let f = 0, k = i * 7; f < F.frames; f++, k += N) { const x = K[k], y = K[k + 1], z = K[k + 2]; if (x < x0) x0 = x; if (x > x1) x1 = x; if (z < z0) z0 = z; if (z > z1) z1 = z; if (y < y0) y0 = y; } X.set([x0 + o[0], x1 + o[0], z0 + o[2], z1 + o[2], y0 + o[1]], i * 5); if ((i & 31) === 31) await rest(); }
  for (const q of L) {
    const dx = q.b[0] - q.a[0], dz = q.b[1] - q.a[1], l = Math.hypot(dx, dz), ux = l ? dx / l : 1, uz = l ? dz / l : 0, H: Smash[] = [], ox0 = Math.min(q.a[0], q.b[0]), ox1 = Math.max(q.a[0], q.b[0]), oz0 = Math.min(q.a[1], q.b[1]), oz1 = Math.max(q.a[1], q.b[1]);
    for (let i = 0; i < n; i++) {
      if (F.stay[i] || mass[i] < 45) continue; const g = r[i] * .52, w = g + q.w, b = i * 5; if (X[b + 1] < ox0 - w || X[b] > ox1 + w || X[b + 3] < oz0 - w || X[b + 2] > oz1 + w || X[b + 4] - g > q.y1) continue; let side = 0, d0 = 1e9; { const k = i * 7, px = K[k] + o[0] - q.a[0], pz = K[k + 2] + o[2] - q.a[1], s = px * ux + pz * uz; if (s > -g && s < l + g) d0 = l ? -px * uz + pz * ux : Math.hypot(px, pz); if (Math.abs(d0) > w + .1 || K[k + 1] + o[1] - g > q.y1) d0 = 1e9; } // stood beside it from the start: only counts when it moves across
      for (let f = 1; f < F.frames; f++) { const k = f * N + i * 7, j = k - N, y = K[k + 1] + o[1]; const px = K[k] + o[0] - q.a[0], pz = K[k + 2] + o[2] - q.a[1], s = px * ux + pz * uz, d = l ? -px * uz + pz * ux : Math.hypot(px, pz), was = side; side = d < 0 ? -1 : 1; if (y - g > q.y1 || s < -g || s > l + g || Math.abs(d) > w && !(l && was && was !== side) || d0 < 1e8 && Math.abs(d - d0) < Math.max(.4, g * .6)) continue;
        const vx = (K[k] - K[j]) / F.dt, vy = (K[k + 1] - K[j + 1]) / F.dt, vz = (K[k + 2] - K[j + 2]) / F.dt, v = Math.hypot(vx, vy, vz), m = mass[i], at = Math.max(0, Math.min(l, s)), py = Math.max(q.y0 + .1, Math.min(q.y1 - .05, y)); H.push({ t: Math.max(.02, (f - 1) * F.dt), E: .5 * m * v * v + m * 9.81 * Math.min(1, g), m, v: Math.max(1, v), r: Math.min(1.5, Math.max(.3, r[i] * .6)), p: [q.a[0] + ux * at, py, q.a[1] + uz * at], d: v > .3 ? [vx / v, vy / v, vz / v] : [0, -1, 0], ...(q.lot ? { lot: { ...q.lot, s: at, y: py - q.y0 } } : { prop: q.prop }) }); break; }
    }
    H.sort((a, b) => a.t - b.t); if (q.prop) { if (H.length) { const a = H[0], E = H.filter(h => h.t < a.t + .5).reduce((s, h) => s + h.E, 0); out.push({ ...a, E, m: Math.max(a.m, 2 * E / (a.v * a.v)) }); } await rest(); continue; }
    // what arrives together at one place is one blow
    const G: Smash[] = []; for (const h of H) { const e = G.find(e => h.t - e.t < .28 && Math.abs(h.lot!.s - e.lot!.s) < e.r + h.r * .6); if (!e) { G.push(h); continue; } const a = Math.min(e.lot!.s - e.r, h.lot!.s - h.r), b = Math.max(e.lot!.s + e.r, h.lot!.s + h.r); if (h.E > e.E) { e.d = h.d; e.v = h.v; } e.E += h.E; e.m += h.m; const s = (a + b) / 2, k = s - e.lot!.s; e.lot!.s = s; e.p[0] += ux * k; e.p[2] += uz * k; e.r = Math.min(2.4, (b - a) / 2); e.lot!.y = Math.min(e.lot!.y, h.lot!.y); } out.push(...G.slice(0, 16)); await rest();
  }
  return out.sort((a, b) => a.t - b.t).slice(0, 90);
}
