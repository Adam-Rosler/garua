/** The footpaths know only pavements and crossings. A goal 45 m away on the other side of a road without a crossing then reads "3.3 km".
 *  When the way round is far longer than the straight line and nothing higher than a person can climb stands between, the straight line is the way. */
import type { Ctx, V3Like } from '../../core/types'; import type { Route } from './data';
const FAR = 120, TIMES = 4, CLIMB = 1.7, STEP = 1.5;
export function openLine(c: Ctx, from: V3Like, to: ArrayLike<number>): boolean {
  const w: any = c.world, ph = c.physics; if (!w?.floorY || !ph) return false; const dx = to[0] - from[0], dz = to[1] - from[2], L = Math.hypot(dx, dz); if (L > FAR) return false; let x = from[0], y = from[1], z = from[2];
  for (let s = STEP; s < L - 2; s += STEP) { const nx = from[0] + dx * s / L, nz = from[2] + dz * s / L, ny = w.floorY(nx, y + .9, nz); if (!Number.isFinite(ny) || ny - y > 1.2 || y - ny > 1.8) return false; /* water */ if ((w.depthAt?.(nx, nz) ?? 0) > .6) return false;
    const d = [nx - x, ny - y, nz - z], l = Math.hypot(d[0], d[1], d[2]); if (ph.raycast([x, y + CLIMB, z], [d[0] / l, d[1] / l, d[2] / l], l, 1)) return false; x = nx; y = ny; z = nz; }
  return true;
}
/** the route to show: the one along the paths, or the straight line when that is so much shorter and open */
export function sane(c: Ctx, from: V3Like, to: [number, number], walk: boolean, r: Route | null): Route | null {
  if (!walk) return r; const d = Math.hypot(to[0] - from[0], to[1] - from[2]); if (d < 4 || d > FAR || r && r.len < Math.max(60, d * TIMES)) return r; if (!openLine(c, from, to)) return r;
  return { pts: new Float32Array([from[0], from[2], to[0], to[1]]), cum: new Float32Array([0, d]), len: d, time: d / 1.4, steps: [], goal: [to[0], to[1]], walk: true };
}
