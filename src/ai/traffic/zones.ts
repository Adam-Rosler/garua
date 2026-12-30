// Swept conflict zones of junction connectors: which front-bumper positions of a vehicle of size ka on connector c can touch one of size kb on connector d.
// Exact (boxes swept along the real off-tracking path), computed when first needed and kept.
import { Backout } from './backout';
import { RoadGraph, LanePoint, LF, TURN } from '../nav/graph'; import { SIZE } from './kinds'; import { obb } from './geom';
export interface Zone { /** my front bumper, metres after the end of the lane (negative = before it), between which I may touch the other one */ a0: number; a1: number; b0: number; b1: number; /** both end in the same lane */ merge: boolean; /** both come from the same lane */ split: boolean; /** 0 I go first, 1 I yield, 2 separated by the signal, 3 equal */ y: number }
interface Sweep { n: number; s0: number; ds: number; x: Float32Array; z: Float32Array; tx: Float32Array; tz: Float32Array }
const LAT = .14, LON = .3;
export class Zones {
  /** index of a connector inside its junction */ readonly ci: Uint16Array; /** per junction: connector × connector → the 16 pairs of sizes */ private tab: (((Zone | null | undefined)[] | undefined)[] | undefined)[]; private readonly jn: Uint16Array; private sw = new Map<number, Sweep>(); private P = new LanePoint(); count = 0; ms = 0; /** ms per tick for new exact zones; what is left of it in this tick */ slice = 1.2; budget = 1e9; /** the last get() had no time for the exact answer */ miss = false;
  /** how far before the end of its lane a vehicle has to wait so that nobody who is allowed to drive touches it (slip roads run side by side for 50 m) */ readonly pre: Float32Array; private reach: Float32Array;
  /** narrow two-way streets: how far everybody keeps to the right of the lane centre */ readonly rs: Float32Array; /** single track: only one direction at a time */ readonly narrow: Uint8Array;
  constructor(readonly g: RoadGraph) { this.ci = new Uint16Array(g.n); this.pre = new Float32Array(g.n); this.reach = new Float32Array(g.n); this.rs = new Float32Array(g.n); this.narrow = new Uint8Array(g.n); this.jn = new Uint16Array(g.junctions); for (let j = 0; j < g.junctions; j++) this.jn[j] = g.jco[j + 1] - g.jco[j]; this.tight(); this.shared(); this.tab = new Array(g.junctions); for (let j = 0; j < g.junctions; j++) for (let e = g.jco[j]; e < g.jco[j + 1]; e++) this.ci[g.jc[e]] = e - g.jco[j]; }
  private tight() { const g = this.g, P = this.P; for (let l = 0; l < g.n; l++) { const o = g.opp[l]; if (g.kind[l] || o < 0) continue; if (g.flags[l] & LF.shared) this.narrow[l] = 1; if (g.len[l] < 6) continue; let d = 9; for (const u of [.25, .5, .75]) { const p = g.point(l, g.len[l] * u, P); d = Math.min(d, g.project(o, p.x, p.z).d); } if (d < 1.5) this.narrow[l] = 1; else if (d < 2.55) this.rs[l] = Math.min(.5, (2.55 - d) / 2); } }
  /** sideways shift at s of lane l, zero at both ends */
  side(l: number, s: number): number { const r = this.rs[l]; if (!r) return 0; const e = Math.min(s, this.g.len[l] - s) / 6; return r * (e <= 0 ? 0 : e >= 1 ? 1 : e * e * (3 - 2 * e)); }
  private shared() { const g = this.g, P = this.P; for (let c = 0; c < g.n; c++) { if (g.kind[c] !== 1) continue; const p = g.pred[g.po[c]]; if (p === undefined) continue; for (let e = g.xo[c]; e < g.xo[c + 1]; e++) { const d = g.xl[e], o = g.pred[g.po[d]]; if (o === undefined || o === p) continue; const max = Math.min(g.len[p] - 5, g.xt[e] === 1 ? 64 : 4); let t = .4, m = 0; for (; t < max; t += t < 6 ? 1 : 3) { g.point(p, g.len[p] - t, P); const q = g.project(d, P.x, P.z); if (q.d > 2.3 || Math.abs(q.y - P.y) > 2.4 || (g.xt[e] === 1 && q.tx * P.tx + q.tz * P.tz < .3)) break; m = t; } if (m > this.pre[p]) this.pre[p] = m; } } for (let c = 0; c < g.n; c++) if (g.kind[c] === 1) { const p = g.pred[g.po[c]]; if (p !== undefined) this.reach[c] = this.pre[p]; } }
  /** a computed zone begins before the lane end: from now on people wait further back */
  private learn(c: number, a0: number, big: boolean) { const p = this.g.pred[this.g.po[c]]; if (a0 >= 0 || p === undefined || this.narrow[p]) return; const m = Math.min(-a0 + .1, this.g.len[p] - 4, big ? 3 : 64); if (m > this.pre[p]) this.pre[p] = m; }
  /** point on the path source lane → connector → target lane, straight beyond both */
  private at(c: number, s: number, o: LanePoint) { const g = this.g, L = g.len[c]; if (s >= 0 && s <= L) return g.point(c, s, o); if (s < 0) { const p = g.pred[g.po[c]], n = p === undefined ? 0 : g.len[p]; if (p !== undefined && n + s >= 0) return g.point(p, n + s, o, this.side(p, n + s)); if (p === undefined) g.point(c, 0, o); else g.point(p, 0, o); const d = -(s + n); o.x -= o.tx * d; o.z -= o.tz * d; return o; } const m = g.succ[g.so[c]], n = m === undefined ? 0 : g.len[m]; if (m !== undefined && s - L <= n) return g.point(m, s - L, o, this.side(m, s - L)); if (m === undefined) g.point(c, L, o); else g.point(m, n, o); const d = s - L - n; o.x += o.tx * d; o.z += o.tz * d; return o; }
  private readonly backouts = new Map<number, Backout | null>();
  backout(c: number): Backout | null {
    const t = this.g.turn[c];
    if (t !== TURN.reverse && t !== TURN.uturn) return null;
    let path = this.backouts.get(c);
    if (path === undefined) {
      path = Backout.for(this.g, c);
      this.backouts.set(c, path);
    }
    return path;
  }
  sweep(c: number, k: number): Sweep {
    const key = c * 4 + k; let w = this.sw.get(key); if (w) return w; const [, l, wb, of] = SIZE[k], L = this.g.len[c], ds = k === 3 ? .8 : .5, s0 = -Math.max(Math.min(l, 6), this.reach[c] + 6), n = Math.max(2, Math.ceil((L + l + 1 - s0) / ds) + 1), P = this.P; w = { n, s0, ds, x: new Float32Array(n), z: new Float32Array(n), tx: new Float32Array(n), tz: new Float32Array(n) };
    // start far enough back that the rear axle is lined up
    let s = s0 - 5; this.at(c, s - of, P); let rx = P.x - P.tx * wb, rz = P.z - P.tz * wb; const back = (l / 2 - of); for (; s < s0; s += .5) { this.at(c, s - of, P); const hx = P.x - rx, hz = P.z - rz, h = Math.hypot(hx, hz) || 1; rx = P.x - hx / h * wb; rz = P.z - hz / h * wb; }
    const backout = this.backout(c);
    for (let i = 0; i < n; i++) {
      if (backout && s0 + i * ds >= 0) {
        backout.sample(s0 + i * ds, l, wb, of, P);
        w.x[i] = P.x; w.z[i] = P.z; w.tx[i] = P.tx; w.tz[i] = P.tz;
        continue;
      }
      for (let q = i ? .5 : 1; q <= 1; q += .5) { this.at(c, s0 + (i - 1 + q) * ds - of, P); const hx = P.x - rx, hz = P.z - rz, h = Math.hypot(hx, hz) || 1; rx = P.x - hx / h * wb; rz = P.z - hz / h * wb; } const hx = (P.x - rx) / wb, hz = (P.z - rz) / wb; w.x[i] = P.x - hx * back; w.z[i] = P.z - hz * back; w.tx[i] = hx; w.tz[i] = hz; } this.sw.set(key, w); return w;
  }
  /** exact car/car zones of every listed conflict of the connectors c0 ≤ c < c1: [a0,a1,b0,b1] each, a0 > a1 = they never touch (runs in a worker) */
  bake(c0: number, c1: number): Float32Array { const g = this.g, E0 = g.xo[c0], out = new Float32Array((g.xo[c1] - E0) * 4); for (let c = c0; c < c1; c++) for (let e = g.xo[c]; e < g.xo[c + 1]; e++) { const z = this.get(c, g.xl[e], 1, 1), k = (e - E0) * 4; if (z) { out[k] = z.a0; out[k + 1] = z.a1; out[k + 2] = z.b0; out[k + 3] = z.b1; } else { out[k] = 1; out[k + 1] = 0; } } return out; }
  private ex: Float32Array | null = null;
  /** take over zones made by bake() */
  use(c0: number, data: Float32Array) { const g = this.g, X = this.ex ??= new Float32Array(g.xo[g.n] * 4).fill(NaN); X.set(data, g.xo[c0] * 4); const e1 = g.xo[c0] + data.length / 4; for (let c = c0; c < g.n && g.xo[c] < e1; c++) for (let e = g.xo[c]; e < g.xo[c + 1]; e++) { const k = e * 4; if (X[k] > X[k + 1]) continue; if (g.pred[g.po[c]] === g.pred[g.po[g.xl[e]]]) continue; this.learn(c, X[k], false); } }
  /** priority of c against d from the data */
  prio(c: number, d: number): number { const g = this.g; for (let e = g.xo[c]; e < g.xo[c + 1]; e++) if (g.xl[e] === d) return g.xy[e]; return 3; }
  get(c: number, d: number, ka: number, kb: number): Zone | null {
    const g = this.g, j = g.jf[c], n = this.jn[j], ic = this.ci[c], id = this.ci[d], T = this.tab[j]; if (T) { const r = T[ic * n + id]; if (r) { const q = r[ka * 4 + kb]; if (q !== undefined) return q; } } if (ka === 1 && kb === 1 && this.ex) for (let e = g.xo[c]; e < g.xo[c + 1]; e++) if (g.xl[e] === d) { const X = this.ex, k = e * 4; if (X[k] !== X[k]) break; const z: Zone | null = X[k] > X[k + 1] ? null : { a0: X[k], a1: X[k + 1], b0: X[k + 2], b1: X[k + 3], merge: g.succ[g.so[c]] === g.succ[g.so[d]], split: g.pred[g.po[c]] === g.pred[g.po[d]], y: g.xy[e] }; this.put(j, ic * n + id, 5, z); return z; } if (this.budget <= 0) { this.miss = true; return this.rough(c, d, ka, kb); }
    const t0 = performance.now(), A = this.sweep(c, ka), B = this.sweep(d, kb), hwA = SIZE[ka][0] / 2 + LAT, hlA = SIZE[ka][1] / 2 + LON, hwB = SIZE[kb][0] / 2, hlB = SIZE[kb][1] / 2, R = Math.hypot(hwA, hlA) + Math.hypot(hwB, hlB), R2 = R * R, split = g.pred[g.po[c]] === g.pred[g.po[d]], merge = g.succ[g.so[c]] === g.succ[g.so[d]] && c !== d;
    let a0 = 1e9, a1 = -1e9, b0 = 1e9, b1 = -1e9; for (let i = 0; i < A.n; i++) { const x = A.x[i], z = A.z[i], sa = A.s0 + i * A.ds; if (split && sa < 0) continue; for (let k = 0; k < B.n; k++) { const dx = B.x[k] - x, dz = B.z[k] - z; if (dx * dx + dz * dz > R2) continue; const sb = B.s0 + k * B.ds; if (split && sb < 0) continue; if (sa >= a0 && sa <= a1 && sb >= b0 && sb <= b1) continue; if (!obb(x, z, A.tx[i], A.tz[i], hlA, hwA, B.x[k], B.z[k], B.tx[k], B.tz[k], hlB, hwB)) continue; if (sa < a0) a0 = sa; if (sa > a1) a1 = sa; if (sb < b0) b0 = sb; if (sb > b1) b1 = sb; } }
    let Z: Zone | null = null, Y: Zone | null = null; if (a1 >= a0) { a0 -= A.ds; a1 += A.ds; b0 -= B.ds; b1 += B.ds; const y = split ? 3 : this.prio(c, d); Z = { a0, a1, b0, b1, merge, split, y }; Y = { a0: b0, a1: b1, b0: a0, b1: a1, merge, split, y: y === 0 ? 1 : y === 1 ? 0 : y }; }
    if (Z && !split) { this.learn(c, a0, kb === 3 || ka === 3); this.learn(d, b0, kb === 3 || ka === 3); }
    this.put(j, ic * n + id, ka * 4 + kb, Z); this.put(j, id * n + ic, kb * 4 + ka, Y); const dt = performance.now() - t0; this.ms += dt; this.budget -= dt; this.count++; return Z;
  }
  private put(j: number, i: number, k: number, z: Zone | null) { const T = this.tab[j] ??= new Array(this.jn[j] ** 2).fill(undefined); (T[i] ??= new Array(16).fill(undefined))[k] = z; }
  /** cheap stand-in from the stored centre-line conflicts, a little too large */
  private rough(c: number, d: number, ka: number, kb: number): Zone | null { const g = this.g; for (let e = g.xo[c]; e < g.xo[c + 1]; e++) if (g.xl[e] === d) { const la = SIZE[ka][1], lb = SIZE[kb][1]; const u = g.xt[e] === 1 ? this.reach[c] : 0, v = g.xt[e] === 1 ? this.reach[d] : 0; return { a0: g.xa0[e] / 100 - .8 - u, a1: g.xa1[e] / 100 + la + .5, b0: g.xb0[e] / 100 - .8 - v, b1: g.xb1[e] / 100 + lb + .5, merge: g.xt[e] === 1, split: false, y: g.xy[e] }; } if (g.pred[g.po[c]] === g.pred[g.po[d]]) { const m = Math.min(g.len[c], g.len[d]) * .6; return { a0: 0, a1: m + SIZE[ka][1], b0: 0, b1: m + SIZE[kb][1], merge: false, split: true, y: 3 }; } return null; }
}
/** heading change between the front wheels' path and the body (degrees) that a vehicle of this wheelbase would need on connector c: beyond ~45° it cannot take the turn in one go */
export function sharpness(g: RoadGraph, c: number, wb: number): number { const P = SP, p = g.pred[g.po[c]], m = g.succ[g.so[c]], L = g.len[c], n = p === undefined ? 0 : g.len[p], u = m === undefined ? 0 : g.len[m]; const at = (s: number) => { if (s < 0) { if (p !== undefined && n + s >= 0) g.point(p, n + s, P); else { g.point(p ?? c, 0, P); const d = -(s + n); P.x -= P.tx * d; P.z -= P.tz * d; } } else if (s <= L) g.point(c, s, P); else if (m !== undefined && s - L <= u) g.point(m, s - L, P); else { g.point(m ?? c, m === undefined ? L : u, P); const d = s - L - u; P.x += P.tx * d; P.z += P.tz * d; } }; at(-1); let rx = P.x - P.tx * wb, rz = P.z - P.tz * wb, w = 1; for (let s = -1; s < L + 2; s += .5) { at(s); const hx = P.x - rx, hz = P.z - rz, h = Math.hypot(hx, hz) || 1; rx = P.x - hx / h * wb; rz = P.z - hz / h * wb; const k = (hx * P.tx + hz * P.tz) / h; if (k < w) w = k; } return Math.acos(Math.max(-1, Math.min(1, w))) * 57.2958; }
const SP = new LanePoint();
