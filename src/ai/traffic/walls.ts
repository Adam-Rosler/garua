// What stands across a cycle path in the solid world: a block, a flight of steps, a wall, a drop. The network knows none of
// it. Felt out with rays one metre at a time while somebody rides towards it, and remembered for a while.
import { LAYER } from '../../core/types';
import type { CycleWays } from '../nav/cycle';

/** samples across the path and a little beside it: −2.4 … 2.4 m right of the middle, every 40 cm */
export const LANES = 13, STEP = .4, HALF = 6;
const KEEP = 25, HEAD = 2.3 /* the canopy of a cargo trike */;

export class Walls {
  private seen = new Map<number, { t: number; m: number }>();
  private left = 0;
  private A = [0, 0, 0, 0, 0]; private B = [0, 0, 0, 0, 0]; private O = [0, 0, 0]; private D = [0, 0, 0];
  constructor(private ctx: () => any, private at: (W: CycleWays, w: number, s: number, o: number[], i: number) => number) { }
  /** a rider looks ahead: so many new metres may be felt out now */
  begin(metres: number) { this.left = metres; }
  /** what blocks metre m of line w: bit k = sample k */
  get(W: CycleWays, w: number, m: number, now: number): number {
    const key = w * 16384 + m, q = this.seen.get(key);
    if (q && now - q.t < KEEP) return q.m;
    if (this.left <= 0) return q?.m ?? 0;
    this.left--;
    const mask = this.feel(W, w, m);
    if (mask < 0) return 0;
    if (this.seen.size > 6000) this.seen.clear();
    this.seen.set(key, { t: now, m: mask });
    return mask;
  }
  private edge(ph: any, O: number[], D: number[], far: number): boolean {
    const h = ph.raycast(O, D, far, LAYER.world);
    return !!h && Math.abs(h.normal[1]) < .6;
  }
  private feel(W: CycleWays, w: number, m: number): number {
    const ph = this.ctx()?.physics; if (!ph?.raycast) return -1;
    const A = this.A, B = this.B, O = this.O, D = this.D;
    this.at(W, w, m, A, 0); this.at(W, w, m + 1, B, 0);
    let mask = 0, ground = 0;
    for (let k = 0; k < LANES; k++) {
      const l = (k - HALF) * STEP;
      const ax = A[0] - A[4] * l, az = A[2] + A[3] * l, bx = B[0] - B[4] * l, bz = B[2] + B[3] * l;
      // something to stand on, neither high nor deep, and room for his head above it
      O[0] = (ax + bx) / 2; O[1] = (A[1] + B[1]) / 2 + HEAD; O[2] = (az + bz) / 2; D[0] = D[2] = 0; D[1] = -1;
      const h = ph.raycast(O, D, HEAD + 1.1, LAYER.world), up = h ? h.point[1] - O[1] + HEAD : 0;
      if (h) { ground++; if (up > .35 || up < -.6) mask |= 1 << k; } else mask |= 1 << k;
      if (mask >> k & 1) continue;
      // a wall, a fence or the rail of a bridge across it: something as thick as an arm goes along the
      // metre and a little beyond, once at the height of the wheels and once at that of the handlebar
      let dx = bx - ax, dy = B[1] - A[1], dz = bz - az; const d = Math.hypot(dx, dy, dz); if (d < .05) continue;
      dx /= d; dy /= d; dz /= d; D[0] = dx; D[1] = dy; D[2] = dz;
      // a step he cannot take, too low for the two below: a high kerb, a block, the end of a wall
      O[0] = ax - dx * .1; O[1] = A[1] + up + .2; O[2] = az - dz * .1;
      if (this.edge(ph, O, D, d + .2)) { mask |= 1 << k; continue; }
      O[0] = bx + dx * .1; O[1] = B[1] + up + .2; O[2] = bz + dz * .1; D[0] = -dx; D[1] = -dy; D[2] = -dz;
      if (this.edge(ph, O, D, d + .2)) { mask |= 1 << k; continue; }
      D[0] = dx; D[1] = dy; D[2] = dz;
      for (let q = 0; q < 2; q++) {
        O[0] = ax - dx * .2; O[1] = A[1] + (q ? 1.1 : .6); O[2] = az - dz * .2;
        if (ph.sphereCast(O, D, d + .4, .17, LAYER.world)) { mask |= 1 << k; break; }
      }
    }
    // a house beside the path: its long side is seen only from across. Between the first face from
    // the left and the first one from the right it is solid
    let from = -9, to = 9, hits = 0; const X = HALF * STEP, tx = (A[3] + B[3]) / 2, tz = (A[4] + B[4]) / 2;
    for (let back = 0; back < 2; back++) {
      const e = back ? 1 : -1;
      O[0] = (A[0] + B[0]) / 2 - tz * X * e; O[1] = (A[1] + B[1]) / 2 + .75; O[2] = (A[2] + B[2]) / 2 + tx * X * e;
      D[0] = tz * e; D[1] = 0; D[2] = -tx * e;
      const f = ph.raycast(O, D, X * 2, LAYER.world); if (!f || Math.abs(f.normal[1]) > .6) continue;
      const l = (f.point[0] - (A[0] + B[0]) / 2) * -tz + (f.point[2] - (A[2] + B[2]) / 2) * tx; hits++;
      if (back) to = l; else from = l;
    }
    if (hits && from <= to) for (let k = 0; k < LANES; k++) { const l = (k - HALF) * STEP; if (l > from && l < to) mask |= 1 << k; }
    // nothing solid here yet: this part of the city is still loading
    if (!ground) return -1;
    return mask;
  }
}
