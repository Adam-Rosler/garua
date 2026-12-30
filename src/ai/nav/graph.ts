// Read-only lane graph (public/data/net/roads.gbin, docs/formats/network.md). Pure: runs on the main thread, in workers and in headless tests.
import type { GBin } from '../../core/gbin';

/** lane flags */
export const LF = { bridge: 1, tunnel: 2, ring: 4, bus: 8, spawn: 16, despawn: 32, deadend: 64, shared: 128, private: 256, chgL: 512, chgR: 1024, ramp: 2048, parkR: 4096, parkL: 8192, edge: 16384, aisle: 32768 } as const;
export const TURN = { straight: 0, left: 1, right: 2, uturn: 3, slightLeft: 4, slightRight: 5, merge: 6, transition: 7, reverse: 8 } as const;
export const CTL = { free: 0, signal: 1, stop: 2, yield: 3, right: 4, ring: 5 } as const;
export const RC = { service: 0, living: 1, residential: 2, unclassified: 3, tertiary: 4, secondary: 5, primary: 6, trunk: 7, motorway: 8, busway: 9 } as const;

/** result of a point query; reuse the object in hot code */
export class LanePoint { x = 0; y = 0; z = 0; /** unit heading in the xz plane */ tx = 0; tz = 1; /** dy per metre along the lane */ g = 0; /** segment index, pass it back as a hint */ i = 0 }
export interface Near { l: number; s: number; d: number; /** metres right of the centre line */ lat: number; x: number; y: number; z: number; tx: number; tz: number }

const ALAT = 2.5; // comfortable lateral acceleration used for the curve speed profile

export class RoadGraph {
  readonly n: number; readonly roads: number; readonly junctions: number; readonly names: string[]; readonly classes: string[];
  /** polyline points */
  off: Uint32Array; pt: Float32Array; cum: Float32Array; tx: Float32Array; tz: Float32Array; /** highest comfortable speed at a point (curvature only) */ vc: Float32Array; /** smallest vc of a lane */ vmin: Float32Array;
  len: Float32Array; w: Float32Array; v: Float32Array; kind: Uint8Array; cls: Uint8Array; turn: Uint8Array; level: Int8Array; ctl: Uint8Array; idx: Uint8Array; road: Int32Array; left: Int32Array; right: Int32Array; opp: Int32Array; jf: Int32Array; jt: Int32Array; flags: Uint32Array; name: Uint16Array; sg: Int16Array;
  so: Uint32Array; succ: Uint32Array; po: Uint32Array; pred: Uint32Array;
  r0: Uint32Array; rn: Uint8Array; rFrom: Int32Array; rTo: Int32Array; rLen: Float32Array; rRev: Int32Array;
  jp: Float32Array; jr: Float32Array; jtype: Uint8Array; jsig: Int32Array; jco: Uint32Array; jc: Uint32Array; jio: Uint32Array; ji: Uint32Array; joo: Uint32Array; jo: Uint32Array;
  xo: Uint32Array; xl: Uint32Array; xa0: Uint16Array; xa1: Uint16Array; xb0: Uint16Array; xb1: Uint16Array; xt: Uint8Array; xy: Uint8Array;
  private tiles = new Map<number, number>(); private to: Uint32Array; private tid: Uint32Array; private ta: Uint16Array; private tb: Uint16Array; readonly tile: number;

  constructor(bin: GBin) {
    const A = bin.arr, M = bin.meta; if (M.kind !== 'roads') throw new Error('not a road graph');
    this.n = M.lanes; this.roads = M.roads; this.junctions = M.junctions; this.names = M.names; this.classes = M.classes; this.tile = M.tile ?? 128;
    for (const k in M.flags) { const q = k === 'roundabout' ? 'ring' : k; if ((LF as any)[q] !== M.flags[k]) console.warn('[nav] lane flag changed in the data:', k); }
    this.off = A.l_off; this.pt = A.pt; this.len = A.l_len; this.w = A.l_w; this.v = A.l_v; this.kind = A.l_kind; this.cls = A.l_cls; this.turn = A.l_turn; this.level = A.l_level; this.ctl = A.l_ctl; this.idx = A.l_idx; this.road = A.l_road; this.left = A.l_left; this.right = A.l_right; this.opp = A.l_opp; this.jf = A.l_jfrom; this.jt = A.l_jto; this.flags = A.l_flags; this.name = A.l_name; this.sg = A.l_sg;
    this.so = A.s_off; this.succ = A.succ; this.po = A.p_off; this.pred = A.pred; this.r0 = A.r_lane0; this.rn = A.r_n; this.rFrom = A.r_from; this.rTo = A.r_to; this.rLen = A.r_len; this.rRev = A.r_rev;
    this.jp = A.j_pos; this.jr = A.j_r; this.jtype = A.j_type; this.jsig = A.j_sig; this.jco = A.jc_off; this.jc = A.jc; this.jio = A.ji_off; this.ji = A.ji; this.joo = A.jo_off; this.jo = A.jo;
    this.xo = A.x_off; this.xl = A.x_lane; this.xa0 = A.x_a0; this.xa1 = A.x_a1; this.xb0 = A.x_b0; this.xb1 = A.x_b1; this.xt = A.x_type; this.xy = A.x_yield;
    this.to = A.t_off; this.tid = A.t_id; this.ta = A.t_a; this.tb = A.t_b; const K = A.t_key; for (let i = 0; i < K.length / 2; i++) this.tiles.set(this.key(K[i * 2], K[i * 2 + 1]), i);
    const N = this.pt.length / 3; this.cum = new Float32Array(N); this.tx = new Float32Array(N); this.tz = new Float32Array(N); this.vc = new Float32Array(N); this.vmin = new Float32Array(this.n); this.prepare();
  }
  private key(tx: number, tz: number) { return (tx + 512) * 1024 + tz + 512; }

  /** arc lengths, vertex headings and the curve speed profile */
  private prepare() {
    const { pt, cum, tx, tz, vc, off } = this;
    for (let l = 0; l < this.n; l++) {
      const a = off[l], b = off[l + 1]; let c = 0; cum[a] = 0;
      for (let i = a + 1; i < b; i++) { c += Math.hypot(pt[i * 3] - pt[i * 3 - 3], pt[i * 3 + 2] - pt[i * 3 - 1]); cum[i] = c; }
      this.len[l] = Math.max(c, 1e-3);
      for (let i = a; i < b; i++) {
        let x = 0, z = 0; if (i > a) { const d = cum[i] - cum[i - 1] || 1e-6; x += (pt[i * 3] - pt[i * 3 - 3]) / d; z += (pt[i * 3 + 2] - pt[i * 3 - 1]) / d; } if (i < b - 1) { const d = cum[i + 1] - cum[i] || 1e-6; x += (pt[i * 3 + 3] - pt[i * 3]) / d; z += (pt[i * 3 + 5] - pt[i * 3 + 2]) / d; }
        const h = Math.hypot(x, z) || 1; tx[i] = x / h; tz[i] = z / h;
      }
      // curvature over a ±3 m window
      for (let i = a, p = a, q = a; i < b; i++) {
        while (p < i && cum[p + 1] <= cum[i] - 3) p++; while (q < b - 1 && cum[q] < cum[i] + 3) q++;
        let k = 0; const u = i > p ? cum[i] - cum[p] : 0, v = cum[q] - cum[i];
        if (u > .8 && v > .8) { const ax = pt[i * 3] - pt[p * 3], az = pt[i * 3 + 2] - pt[p * 3 + 2], bx = pt[q * 3] - pt[i * 3], bz = pt[q * 3 + 2] - pt[i * 3 + 2]; k = Math.abs(Math.atan2(ax * bz - az * bx, ax * bx + az * bz)) / ((u + v) / 2); }
        vc[i] = k > 1e-4 ? Math.max(1.8, Math.sqrt(ALAT / k)) : 99;
      }
      this.flat(l);
      // the ends of connectors inherit the curve next to them
      if (b - a > 2) { vc[a] = Math.min(vc[a], vc[a + 1] * 1.15); vc[b - 1] = Math.min(vc[b - 1], vc[b - 2] * 1.15); } let m = 99; for (let i = a; i < b; i++) if (vc[i] < m) m = vc[i]; this.vmin[l] = m;
    }
  }

  /** repair impossible heights (terrain samples beside a trench wall or under a bridge): connectors run straight from end to end, lanes take the median of ±21 m */
  private flat(l: number) {
    const { pt, cum, off } = this, a = off[l], b = off[l + 1]; if (this.cls[l] < RC.living) return; let bad = false; for (let i = a + 1; i < b && !bad; i++) { const d = cum[i] - cum[i - 1]; bad = d > .3 && Math.abs(pt[i * 3 + 1] - pt[i * 3 - 2]) > d * .25; } if (!bad) return;
    if (this.kind[l] === 1) { const y0 = pt[a * 3 + 1], y1 = pt[b * 3 - 2], L = cum[b - 1] || 1; for (let i = a + 1; i < b - 1; i++) pt[i * 3 + 1] = y0 + (y1 - y0) * cum[i] / L; return; }
    const Y: number[] = []; for (let i = a; i < b; i++) { const w: number[] = []; for (let s = -21; s <= 21; s += 3) { const S = Math.min(cum[b - 1], Math.max(0, cum[i] + s)); let k = i; while (k > a && cum[k] > S) k--; while (k < b - 2 && cum[k + 1] < S) k++; const d = cum[k + 1] - cum[k] || 1, t = (S - cum[k]) / d; w.push(pt[k * 3 + 1] * (1 - t) + pt[k * 3 + 4] * t); } w.sort((p, q) => p - q); const m = w[7]; Y.push(Math.abs(pt[i * 3 + 1] - m) > .45 && i > a && i < b - 1 ? m : pt[i * 3 + 1]); }
    for (let k = 0; k < 4; k++) for (let i = 1; i < Y.length - 1; i++) { const d0 = cum[a + i] - cum[a + i - 1] || .1, d1 = cum[a + i + 1] - cum[a + i] || .1; if (Math.abs(Y[i] - Y[i - 1]) > d0 * .2 || Math.abs(Y[i + 1] - Y[i]) > d1 * .2) Y[i] = (Y[i - 1] * d1 + Y[i + 1] * d0) / (d0 + d1); } for (let i = 0; i < Y.length; i++) pt[(a + i) * 3 + 1] = Y[i];
  }

  /** point index i with cum[i] ≤ s < cum[i+1] */
  seg(l: number, s: number, hint = -1): number {
    const a = this.off[l], b = this.off[l + 1] - 2, c = this.cum; if (b <= a) return a;
    if (hint >= a && hint <= b) { let i = hint; if (c[i] <= s) { let n = 0; while (i < b && c[i + 1] <= s) { i++; if (++n > 6) break; } if (n <= 6) return i; } else { let n = 0; while (i > a && c[i] > s) { i--; if (++n > 6) break; } if (n <= 6) return i; } }
    let lo = a, hi = b; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (c[m] <= s) lo = m; else hi = m - 1; } return lo;
  }
  /** position and heading at arc length s (clamped), `lat` metres to the right of the centre line */
  point(l: number, s: number, o: LanePoint, lat = 0): LanePoint {
    const L = this.len[l]; if (s < 0) s = 0; else if (s > L) s = L; const i = this.seg(l, s, o.i), c = this.cum, p = this.pt, d = c[i + 1] - c[i], t = d > 1e-6 ? (s - c[i]) / d : 0, q = i * 3; o.i = i;
    let x = this.tx[i] + (this.tx[i + 1] - this.tx[i]) * t, z = this.tz[i] + (this.tz[i + 1] - this.tz[i]) * t; const h = 1 / (Math.sqrt(x * x + z * z) || 1); x *= h; z *= h; o.tx = x; o.tz = z;
    o.x = p[q] + (p[q + 3] - p[q]) * t - z * lat; o.y = p[q + 1] + (p[q + 4] - p[q + 1]) * t; o.z = p[q + 2] + (p[q + 5] - p[q + 2]) * t + x * lat; o.g = d > 1e-6 ? (p[q + 4] - p[q + 1]) / d : 0; return o;
  }
  /** closest point of one lane; searches only s0 ± r when given */
  project(l: number, x: number, z: number, s0?: number, r = 25): Near {
    const p = this.pt, c = this.cum; let a = this.off[l], b = this.off[l + 1] - 1; if (s0 !== undefined) { const L = this.len[l]; a = this.seg(l, Math.min(L, Math.max(0, s0 - r))); b = Math.min(b, this.seg(l, Math.min(L, s0 + r)) + 1); }
    let bd = 1e18, bi = a, bt = 0; for (let i = a; i < b; i++) { const q = i * 3, ax = p[q], az = p[q + 2], ex = p[q + 3] - ax, ez = p[q + 5] - az, L2 = ex * ex + ez * ez; let t = L2 > 1e-9 ? ((x - ax) * ex + (z - az) * ez) / L2 : 0; t = t < 0 ? 0 : t > 1 ? 1 : t; const dx = ax + ex * t - x, dz = az + ez * t - z, d = dx * dx + dz * dz; if (d < bd) { bd = d; bi = i; bt = t; } }
    const s = c[bi] + (c[bi + 1] - c[bi]) * bt, o = this.point(l, s, TMP); return { l, s, d: Math.sqrt(bd), lat: -(x - o.x) * o.tz + (z - o.z) * o.tx, x: o.x, y: o.y, z: o.z, tx: o.tx, tz: o.tz };
  }
  /** lanes with a point inside the square around (x,z); every id once */
  around(x: number, z: number, r: number, out: number[] = []): number[] {
    out.length = 0; const T = this.tile, i0 = Math.floor((x - r) / T), i1 = Math.floor((x + r) / T), j0 = Math.floor((z - r) / T), j1 = Math.floor((z + r) / T); const seen = i0 === i1 && j0 === j1 ? null : new Set<number>();
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) { const k = this.tiles.get(this.key(i, j)); if (k === undefined) continue; for (let e = this.to[k]; e < this.to[k + 1]; e++) { const l = this.tid[e]; if (seen) { if (seen.has(l)) continue; seen.add(l); } out.push(l); } } return out;
  }
  /** nearest lane to a point. yaw: prefer lanes running that way. y: ignore other decks. ok: filter */
  nearest(x: number, z: number, o: { yaw?: number; y?: number; r?: number; connectors?: boolean; ok?: (l: number) => boolean; strict?: boolean } = {}): Near | null {
    const R = o.r ?? 60, T = this.tile, p = this.pt; const fx = o.yaw === undefined ? 0 : Math.sin(o.yaw), fz = o.yaw === undefined ? 0 : Math.cos(o.yaw); let bs = 1e9, bl = -1, bi = 0, bt = 0;
    for (let i = Math.floor((x - R) / T); i <= Math.floor((x + R) / T); i++) for (let j = Math.floor((z - R) / T); j <= Math.floor((z + R) / T); j++) {
      const k = this.tiles.get(this.key(i, j)); if (k === undefined) continue; for (let e = this.to[k]; e < this.to[k + 1]; e++) {
        const l = this.tid[e]; if (this.kind[l] === 1 && !o.connectors) continue; if (o.ok && !o.ok(l)) continue; const a = this.off[l] + this.ta[e], b = this.off[l] + this.tb[e];
        for (let i = a; i < b; i++) { const q = i * 3, ax = p[q], az = p[q + 2], ex = p[q + 3] - ax, ez = p[q + 5] - az, L2 = ex * ex + ez * ez; let t = L2 > 1e-9 ? ((x - ax) * ex + (z - az) * ez) / L2 : 0; t = t < 0 ? 0 : t > 1 ? 1 : t; const dx = ax + ex * t - x, dz = az + ez * t - z; const d2 = dx * dx + dz * dz; if (d2 > R * R) continue; let sc = Math.sqrt(d2); if (sc >= bs) continue;
          if (o.yaw !== undefined) { const c = (ex * fx + ez * fz) / (Math.sqrt(L2) || 1); if (c < .2) { if (o.strict) continue; sc += 6 + 6 * (.2 - c); } else sc += (1 - c) * 2; } if (o.y !== undefined) { const dy = Math.abs(p[q + 1] + (p[q + 4] - p[q + 1]) * t - o.y); if (dy > 2.6) sc += (dy - 2.6) * 6; } if (sc < bs) { bs = sc; bl = l; bi = i; bt = t; } }
      } }
    if (bl < 0) return null; const s = this.cum[bi] + (this.cum[bi + 1] - this.cum[bi]) * bt, q = this.point(bl, s, TMP); const dx = x - q.x, dz = z - q.z; return { l: bl, s, d: Math.hypot(dx, dz), lat: -dx * q.tz + dz * q.tx, x: q.x, y: q.y, z: q.z, tx: q.tx, tz: q.tz };
  }
  /** lane → matching arc length on a parallel lane of the same road */
  across(l: number, s: number, m: number) { return s * this.len[m] / this.len[l]; }
  street(l: number) { return this.names[this.name[l]] ?? ''; }
  /** lanes of a directed road, left → right */
  lanesOf(r: number): number[] { const o: number[] = []; for (let i = 0; i < this.rn[r]; i++) o.push(this.r0[r] + i); return o; }
}
const TMP = new LanePoint();
