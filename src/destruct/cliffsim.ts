// The cliff at Parque Marea: which ground lets go in which order, and how the loose mass runs down to the road (pure numbers, worker and tests).
// Frame of the place: s along the rim, t towards the sea, both horizontal. Heights are world heights.
import { r3, vn3 } from './geom';

export const SITE = { id: 'parque_marea', C: [-858, 614], A: [.5026, .8645], D: [-.8645, .5026], top: 70.6 };
/** ground tiles below the place */ export const TILES: [number, number][] = [[-8, 4], [-7, 4], [-8, 5], [-7, 5]];
/** origin of everything that is returned */ export const O = [SITE.C[0], 0, SITE.C[1]];
/** the park: place, turn, and where its model comes from (raw = straight from the model file, see src/world/stream/landmarks.ts) */ export interface Park { pos: number[]; yaw: number; raw?: any; walk?: string; surf?: Record<string, number>; /** materials: names of the model, ids, classes and metres per repeat of the renderer */ names: string[]; ids: number[]; cls: string[]; uvk: number[] }
/** hole for World.carve / the job world.carve */ export interface Carving { poly: number[][]; x0: number; z0: number; step: number; nx: number; nz: number; h: Float32Array }
/** grid of the simulation */ export const G = { s0: -60, t0: -34, c: 1, ns: 126, nt: 124 };
export const toXZ = (s: number, t: number): [number, number] => [SITE.C[0] + SITE.A[0] * s + SITE.D[0] * t, SITE.C[1] + SITE.A[1] * s + SITE.D[1] * t];
export const toST = (x: number, z: number): [number, number] => { const a = x - SITE.C[0], b = z - SITE.C[1]; return [a * SITE.A[0] + b * SITE.A[1], a * SITE.D[0] + b * SITE.D[1]]; };
export const at = (i: number, j: number) => i * G.nt + j;
export const bil = (F: ArrayLike<number>, s: number, t: number) => { const u = Math.max(0, Math.min(G.ns - 1.001, (s - G.s0) / G.c)), v = Math.max(0, Math.min(G.nt - 1.001, (t - G.t0) / G.c)), i = u | 0, j = v | 0, a = u - i, b = v - j, k = i * G.nt + j; return (F[k] * (1 - a) + F[k + G.nt] * a) * (1 - b) + (F[k + 1] * (1 - a) + F[k + G.nt + 1] * a) * b; };
const lerp = (a: number, b: number, t: number) => a + (b - a) * t, clamp = (v: number, a: number, b: number) => v < a ? a : v > b ? b : v, ss = (v: number, a: number, b: number) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
/** piecewise linear depth of a failure surface behind its crown: [distance, depth]… */
const prof = (P: number[][], d: number) => { if (d <= 0) return 0; for (let i = 1; i < P.length; i++) if (d <= P[i][0]) return lerp(P[i - 1][1], P[i][1], (d - P[i - 1][0]) / (P[i][0] - P[i - 1][0])); const a = P[P.length - 2], b = P[P.length - 1]; return b[1] + (d - b[0]) * (b[1] - a[1]) / (b[0] - a[0]); };
const HEAD_A = [[0, 0], [.35, 2.2], [1, 4.4], [3.5, 8.4], [9, 16], [13, 21]], HEAD_B = [[0, 0], [.35, 2.6], [1.2, 5.6], [3, 7.2], [20, 14.6], [34, 21.4]], SLICE = [[0, 0], [.4, 2.6], [1.5, 7.2], [2.4, 11], [3, 15], [4, 21]];

/** when group g lets go (progress of cliffCollapse) */
export const RELEASE = [.30, .38, .46, .54, .62, .70, .78, .86]; export const GROUPS = RELEASE.length;
/** bays of the rim in the order in which they go: the nose first */ const ORDER = [2, 1, 3, 0, 4];
export interface Plan { H0: Float32Array; /** rim, crown of the outer strip, crown of the whole block per metre of s */ rim: Float32Array; tA: Float32Array; tC: Float32Array; tB: Float32Array[]; bounds: number[]; /** seaward end of the failure */ out: Float32Array; s0: number; s1: number }
const line = (L: Float32Array, s: number) => { const u = clamp((s - G.s0) / G.c, 0, G.ns - 1.001), i = u | 0; return lerp(L[i], L[i + 1], u - i); };
export const lineAt = line;
export function plan(H0: Float32Array): Plan {
  const n = G.ns, rim = new Float32Array(n), tA = new Float32Array(n), tC = new Float32Array(n), out = new Float32Array(n);
  for (let i = 0; i < n; i++) { let t = G.t0; for (let j = 0; j < G.nt; j++) if (H0[at(i, j)] > SITE.top - 1.7) t = G.t0 + j * G.c; rim[i] = t; }
  const sm = rim.slice(); for (let i = 0; i < n; i++) { let a = 0, w = 0; for (let k = -2; k <= 2; k++) { const q = clamp(i + k, 0, n - 1), e = 3 - Math.abs(k); a += rim[q] * e; w += e; } sm[i] = a / w; } rim.set(sm);
  const rough = (s: number, k: number) => vn3(s * .21, k, 3) * 1.1 + vn3(s * .62, k, 7) * .45; let s0 = 1e9, s1 = -1e9;
  for (let i = 0; i < n; i++) { const s = G.s0 + i * G.c, e = s - 6, arc = -21.5 + e * e * (e < 0 ? .0125 : .026) + rough(s, 1); tC[i] = Math.min(arc, rim[i] + 2); if (arc < rim[i] - .3 && s > -40 && s < 45) { s0 = Math.min(s0, s); s1 = Math.max(s1, s); } }
  for (let i = 0; i < n; i++) { const s = G.s0 + i * G.c; if (s < s0 || s > s1) tC[i] = rim[i] + 40; const w = Math.min(1, Math.max(0, Math.min(s - s0 - 1.5, s1 - s - .5) / 4)); tA[i] = Math.max(tC[i] + 1.2, rim[i] - (7.4 + rough(s, 2)) * Math.sqrt(w)); }
  const mk = (k: number, id: number) => { const L = new Float32Array(n); for (let i = 0; i < n; i++) L[i] = lerp(tC[i], tA[i], k) + rough(G.s0 + i * G.c, id) * .7; return L; }; const tB = [mk(.64, 11), mk(.32, 12), tC];
  const w = s1 - s0, bounds = [0, 1, 2, 3, 4, 5].map(k => s0 + w * k / 5 + (k > 0 && k < 5 ? (r3(k, 3, 9) - .5) * 3 : 0)); const P: Plan = { H0, rim, tA, tC, tB, bounds, out, s0, s1 };
  const F = final(P); for (let i = 0; i < n; i++) { let t = -1e9; for (let j = 0; j < G.nt; j++) if (F[at(i, j)] < H0[at(i, j)] - .12) t = G.t0 + j * G.c; out[i] = t; } return P;
}
const noise = (s: number, t: number) => vn3(s * .17, t * .17, 21) * .75 + vn3(s * .5, t * .5, 22) * .32 + vn3(s * 1.2, t * .5, 23) * .12;
/** failure surface of the outer strip at s,t */
const surfA = (P: Plan, s: number, t: number) => { const d = t - line(P.tA, s); return SITE.top - prof(HEAD_A, d) - noise(s, t) * ss(d, .6, 4); };
const surfB = (P: Plan, s: number, t: number) => { const d = t - line(P.tC, s), side = clamp(Math.min(s - P.s0, P.s1 - s) / 11, 0, 1); return SITE.top - prof(HEAD_B, d) * Math.pow(side, .42) - noise(s, t) * ss(d, 1, 4) * side; };
/** height of the foot of the cliff in row i: where the ground below the rim first stays level for 6 m (1.5 m). A slide comes out there at the latest, it does not run on below the road */
const foot = (P: Plan, i: number) => { for (let j = Math.max(0, Math.round((P.rim[i] - G.t0) / G.c)); j + 6 < G.nt; j++) { const h = P.H0[at(i, j)]; if (h < SITE.top - 15 && Math.abs(h - P.H0[at(i, j + 6)]) < 1.5) return h; } return -1e9; };
/** ground that stays when group g and all before it are gone. Behind the first daylight of the failure nothing is touched */
export function beds(P: Plan): Float32Array[] {
  const out: Float32Array[] = [], gone = new Set<number>(), { ns, nt, c } = G; for (let g = 0; g < GROUPS; g++) {
    if (g < 5) gone.add(ORDER[g]); const n = P.H0.slice(); for (let i = 0; i < ns; i++) {
      const s = G.s0 + i * c; if (s <= P.s0 || s >= P.s1) continue; const low = foot(P, i); let q = 0; while (q < 4 && s > P.bounds[q + 1]) q++; const on = gone.has(q); let a = q, e = q; while (gone.has(a - 1)) a--; while (gone.has(e + 1)) e++; const side = Math.min(a > 0 ? s - P.bounds[a] : 1e9, e < 4 ? P.bounds[e + 1] - s : 1e9) + .2, end = Math.min(s - P.s0, P.s1 - s); let under = false;
      for (let j = 0; j < nt; j++) { const t = G.t0 + j * c, k = i * nt + j, h = P.H0[k]; let y = 1e9; if (on && t > line(P.tA, s)) y = Math.max(surfA(P, s, t), Math.min(h, SITE.top) - side * 4.6); for (let m = 5; m <= g; m++) { const d = t - line(P.tB[m - 5], s); if (d > 0) y = Math.min(y, Math.max(surfB(P, s, t), SITE.top - prof(SLICE, d))); } if (y > 1e8) continue; y = Math.max(y, h - end * 2.3, low); if (y < h) { n[k] = y; under = true; } else if (under && h < SITE.top - 4) break; } } out.push(n); } return out;
}
const final = (P: Plan) => { const B = beds(P); return B[B.length - 1]; };
/** group of a point of the old surface, −1 = stays */
export function groupOf(P: Plan, s: number, t: number): number { if (s <= P.s0 || s >= P.s1 || t < line(P.tC, s) || t > line(P.out, s) + .3) return -1; if (t >= line(P.tA, s)) { let q = 0; while (q < 4 && s > P.bounds[q + 1]) q++; return ORDER.indexOf(q); } if (t >= line(P.tB[0], s)) return 5; return t >= line(P.tB[1], s) ? 6 : 7; }

// ---------------------------------------------------------------- the flow
export interface Run { /** frames per second */ fps: number; frames: number; /** box of cells that change: i0, i1, j0, j1 (exclusive ends) */ box: number[]; /** thickness in cm */ h: Uint16Array; /** horizontal velocity along s and t, 1/4 m/s */ v: Int8Array }
const GR = 9.81;
export interface Flow { h: Float32Array; ws: Float32Array; wt: Float32Array; /** horizontal velocity */ vs: Float32Array; vt: Float32Array }
/** runs the loose mass from rest until it lies still. each(frame, flow) is called at every stored frame */
export function flow(b: Float32Array, h0: Float32Array, seconds: number, fps: number, each?: (f: number, F: Flow, t: number) => void, /** the block above slides on wet clay */ wet = false): { h: Float32Array; run: Run } {
  const { ns, nt, c } = G, N = ns * nt; const h = h0.slice(), ws = new Float32Array(N), wt = new Float32Array(N), vs = new Float32Array(N), vt = new Float32Array(N), nh = new Float32Array(N), ps = new Float32Array(N), pt = new Float32Array(N); const F: Flow = { h, ws, wt, vs, vt }; const film = smear(); const mu = Math.tan(.59), mus = Math.tan(.64); let i0 = ns, i1 = 0, j0 = nt, j1 = 0; for (let k = 0; k < N; k++) if (h[k] > 0) { const i = k / nt | 0, j = k % nt; i0 = Math.min(i0, i); i1 = Math.max(i1, i); j0 = Math.min(j0, j); j1 = Math.max(j1, j); }
  const dt = 1 / 80, per = Math.round(80 / fps), H: Float32Array[] = [], VS: Float32Array[] = [], VT: Float32Array[] = []; const keep = () => { H.push(h.slice()); VS.push(vs.slice()); VT.push(vt.slice()); }; keep(); each?.(0, F, 0); let still = 0, fr = 0; const box = [i0, i1 + 1, j0, j1 + 1];
  for (let st = 1; st <= seconds * 80; st++) {
    const a0 = Math.max(1, i0 - 1), a1 = Math.min(ns - 2, i1 + 1), e0 = Math.max(1, j0 - 1), e1 = Math.min(nt - 2, j1 + 1); let fast = 0;
    for (let i = a0; i <= a1; i++) for (let j = e0, k = i * nt + e0; j <= e1; j++, k++) {
      const q = h[k]; if (q < film[k]) { ws[k] = wt[k] = vs[k] = vt[k] = 0; continue; } const e = b[k] + q, sl = wet && b[k] > 47.5 && j < 54, nb = (m: number) => h[m] > .004 ? b[m] + h[m] : b[m] < e ? b[m] : e; const A = nb(k - nt), B = nb(k + nt), C = nb(k - 1), D = nb(k + 1); let gs = (B - A) / (2 * c), gt = (D - C) / (2 * c); const S2 = gs * gs + gt * gt, co = 1 / Math.sqrt(1 + S2); let x = ws[k], z = wt[k]; const sp0 = Math.sqrt(x * x + z * z); if (sp0 < .3 && S2 < (sl ? .205 : mus * mus)) { ws[k] = wt[k] = vs[k] = vt[k] = 0; continue; }
      x -= GR * co * gs * dt; z -= GR * co * gt * dt; const sp = Math.sqrt(x * x + z * z) || 1e-9, dx = x / sp, dz = z / sp; // hollow ground presses the mass down and brakes it
      const cv = ((A + B - 2 * e) * dx * dx + (C + D - 2 * e) * dz * dz) / (c * c), kap = clamp(cv * co * co * co, 0, .35); const f = (GR * co * (sl ? .412 : sp < 2.5 ? mus + (mu - mus) * sp * .4 : mu) + kap * sp * sp * .95 + .012 * sp * sp / Math.max(.35, q)) * dt, m = Math.max(0, sp - f) / sp; x *= m; z *= m; ws[k] = x; wt[k] = z; const Sw = gs * dx + gt * dz, cd = 1 / Math.sqrt(1 + Sw * Sw), hv = Math.min(38, sp * m) * cd; vs[k] = dx * hv; vt[k] = dz * hv; if (hv > fast) fast = hv;
    }
    for (let i = a0 - 1; i <= a1 + 1; i++) { const o = i * nt; nh.fill(0, o + e0 - 1, o + e1 + 2); ps.fill(0, o + e0 - 1, o + e1 + 2); pt.fill(0, o + e0 - 1, o + e1 + 2); }
    const move = (k: number, m: number, v: number) => { const r = Math.abs(v) * dt / c; let d = (h[k] - film[k] * .9) * Math.min(.24, r); if (d < 1e-7) return; nh[k] -= d; nh[m] += d; ps[k] -= d * ws[k]; ps[m] += d * ws[k]; pt[k] -= d * wt[k]; pt[m] += d * wt[k]; };
    for (let i = a0; i <= a1; i++) for (let j = e0, k = i * nt + e0; j <= e1; j++, k++) { if (h[k] < .004) continue; const e = b[k] + h[k]; const can = (m: number) => h[m] > .004 || b[m] < e; const u = vs[k], v = vt[k]; if (u > 0 && can(k + nt)) move(k, k + nt, u); else if (u < 0 && can(k - nt)) move(k, k - nt, u); if (v > 0 && can(k + 1)) move(k, k + 1, v); else if (v < 0 && can(k - 1)) move(k, k - 1, v); }
    i0 = ns; i1 = 0; j0 = nt; j1 = 0; for (let i = a0 - 1; i <= a1 + 1; i++) for (let j = e0 - 1, k = i * nt + e0 - 1; j <= e1 + 1; j++, k++) { const q = h[k], n = q + nh[k]; if (n < .004) { if (q || n) h[k] = Math.max(0, n); ws[k] = wt[k] = 0; if (h[k] <= 0) continue; } else if (nh[k] || ps[k] || pt[k]) { ws[k] = (q * ws[k] + ps[k]) / n; wt[k] = (q * wt[k] + pt[k]) / n; h[k] = n; } if (h[k] > .002) { if (i < i0) i0 = i; if (i > i1) i1 = i; if (j < j0) j0 = j; if (j > j1) j1 = j; } }
    // heaps steeper than loose ground can be creep down even when nothing moves
    if (st % 4 === 0) { const lim = mus * c * 1.06; for (let i = Math.max(1, i0); i <= Math.min(ns - 2, i1); i++) for (let j = Math.max(1, j0), k = i * nt + Math.max(1, j0); j <= Math.min(nt - 2, j1); j++, k++) { const q = h[k]; if (q < film[k]) continue; for (const m of [k - nt, k + nt, k - 1, k + 1]) { const d = b[k] + h[k] - b[m] - h[m] - lim * 1.35; if (d > 0) { const x = Math.min(Math.max(0, h[k] - film[k]), d * .2); h[k] -= x; h[m] += x; } } } }
    // eddies even out the short waves
    if (st % 6 === 0) for (let i = Math.max(1, i0); i <= Math.min(ns - 2, i1); i++) for (let j = Math.max(1, j0), k = i * nt + Math.max(1, j0); j <= Math.min(nt - 2, j1); j++, k++) { if (h[k] < .3 || !vs[k] && !vt[k]) continue; const e = b[k] + h[k]; for (const m of [k + nt, k + 1]) { if (h[m] < .3) continue; const w2 = b[m === k + 1 ? k - 1 : k - nt] + h[m === k + 1 ? k - 1 : k - nt], z = (2 * e - b[m] - h[m] - w2) * .06; const x = Math.max(-h[m] * .2, Math.min(h[k] * .2, z)); h[k] -= x; h[m] += x; } }
    box[0] = Math.min(box[0], i0); box[1] = Math.max(box[1], i1 + 1); box[2] = Math.min(box[2], j0); box[3] = Math.max(box[3], j1 + 1);
    if (st % per === 0) { fr++; keep(); each?.(fr, F, st * dt); let mv = 0; for (let i = Math.max(0, i0); i <= Math.min(ns - 1, i1); i++) for (let j = j0, k = i * nt + j0; j <= Math.min(nt - 1, j1); j++, k++) mv += h[k] * (vs[k] * vs[k] + vt[k] * vt[k]); still = mv < 40 ? still + 1 : 0; if (still > fps * .5 && st > 160) break; }
  }
  const [x0, x1, y0, y1] = box, w = y1 - y0, n = (x1 - x0) * w, fn = H.length, o: Run = { fps, frames: fn, box, h: new Uint16Array(n * fn), v: new Int8Array(n * fn * 2) }; for (let f = 0; f < fn; f++) for (let i = x0; i < x1; i++) for (let j = y0; j < y1; j++) { const k = i * nt + j, q = f * n + (i - x0) * w + j - y0; o.h[q] = Math.min(65535, H[f][k] * 100 + .5); o.v[q * 2] = clamp(Math.round(VS[f][k] * 4), -127, 127); o.v[q * 2 + 1] = clamp(Math.round(VT[f][k] * 4), -127, 127); } return { h, run: o };
}
/** earth that sticks to the ground where the mass has passed, in patches (m) */
let FILM: Float32Array | null = null; function smear(): Float32Array { if (FILM) return FILM; const F = new Float32Array(G.ns * G.nt); for (let i = 0; i < G.ns; i++) for (let j = 0; j < G.nt; j++) F[at(i, j)] = Math.max(.03, .185 + vn3(i * .23, j * .16, 61) * .11 + vn3(i * .7, j * .5, 62) * .06); return FILM = F; }
/** loose ground at rest: no slope steeper than it can hold, a little uneven */
export function relax(b: Float32Array, h: Float32Array, seed = 1): Float32Array { const { ns, nt, c } = G; let o = h.slice(); const sl = Math.tan(.61) * c; for (let it = 0; it < 3; it++) { const q = o.slice(); for (let i = 1; i < ns - 1; i++) for (let j = 1, k = i * nt + 1; j < nt - 1; j++, k++) { if (o[k] < .3) continue; const e = b[k] + o[k]; let d = 0; for (const m of [k - nt, k + nt, k - 1, k + 1]) d += (o[m] > .3 ? b[m] + o[m] : e) - e; q[k] = Math.max(.05, o[k] + d * .15); } o = q; } for (let i = 0; i < ns; i++) for (let j = 0; j < nt; j++) { const k = at(i, j); if (o[k] < .02) { o[k] = 0; continue; } if (o[k] < .3) continue; o[k] = Math.max(.12, o[k] + (vn3(i * .45, j * .45, seed) * .28 + vn3(i * 1.1, j * 1.1, seed + 5) * .14) * Math.min(1, o[k])); } for (let it = 0; it < 40; it++) { let ch = 0; for (let i = 1; i < ns - 1; i++) for (let j = 1, k = i * nt + 1; j < nt - 1; j++, k++) { if (o[k] <= .26) continue; for (const m of [k - nt, k + nt, k - 1, k + 1]) { const d = b[k] + o[k] - b[m] - o[m] - sl; if (d > .01) { const x = Math.min(o[k] - .25, d * .25); o[k] -= x; o[m] += x; ch += x; } } } if (ch < .5) break; } for (let k = 0; k < o.length; k++) if (o[k] < .02) o[k] = 0; return o; }
/** how far a raft sinks and leans while the cracks open: dy, lean about x and z */
export const sagOf = (g: number, i: number) => [-(.05 + .20 * r3(i, 1, g + 40) ** 1.5), (r3(i, 2, g + 40) - .5) * .034, (r3(i, 3, g + 40) - .5) * .034];
