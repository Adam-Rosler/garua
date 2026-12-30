// Joinery that gives way: frames of windows and shopfronts, door leaves, shutters, garage doors, garden gates, window grilles.
// Their shapes are taken from the near façade of the building (grab, runs anywhere); in the worker they get thickness, bends, tears and splinters.
// Opening frame: x along the wall (0 = left edge of the opening seen from outside), y up from the floor of the storey (gates: from their lower edge), z outwards (0 = face of the wall).
import type { PackedMesh } from '../gfx/pack';
import { first } from './mats';
import { MB, area2, r3, support3, vn3, type P2, type P3 } from './geom';
import { S, Soup, basis, cap, clip, emit, facet, splinters, type Basis } from './soup';
import type { Frag } from './wallgeo';

export type LeafFam = 'wood' | 'steel' | 'alu' | 'roll';
/** triangles in the opening frame, S floats per corner; q = 1: this triangle and the next one are a quad a b c / a c d */
export interface Grab { v: Float32Array; m: Uint16Array; k: Uint8Array; q: Uint8Array }
export interface View { /** origin of the opening frame in the world */ o: ArrayLike<number>; /** along the wall, outwards (x, z) */ u: number[]; n: number[]; /** x0 y0 z0 x1 y1 z1 */ box: number[] }
export interface LeafBlow { x: number; y: number; rx: number; ry: number; dir: number[]; /** kJ */ E: number; kind: 'bullet' | 'melee' | 'impact' | 'explosion' | 'collapse' }
export interface LeafJob {
  what: 'frame' | 'leaf'; fam: LeafFam; W: number; H: number; /** lower edge */ y0: number; /** depth of the outer and inner side of the frame, positive = behind the face */ a: number; b: number; /** curtain wall: mullions stand in front of the glass */ proud?: boolean; leafs: number; g: Grab; blow: LeafBlow;
  /** frames: x0 y0 x1 y1 of what is torn out, the rest stays; null = everything goes */ torn: number[] | null; /** how hard it was hit: energy / what it can take */ over: number; sky: number; seed: number; cook: boolean; /** most pieces */ max: number }
export interface LeafRaw { list: Frag[]; /** what stays in the wall */ kept: MB; col: { pos: number[]; idx: number[] } }

const ST = 28;
/** kinds of the façade shader (KD in src/world/buildings/nb.ts) */
export const K_FRAME = 1 << 13 | 1 << 3 | 1 << 11, K_LEAF = K_FRAME | 1 << 0 | 1 << 7 | 1 << 14;
/** collects what the near façade shows inside a box of a wall */
export function grab(part: { origin: ArrayLike<number>; mesh: PackedMesh; op: [string, number, number][] }, V: View, want: (group: string) => boolean, kinds: number): Grab {
  const v: number[] = [], m: number[] = [], k: number[] = [], q: number[] = [], M = part.mesh, A = M.parts.find(p => p.cls === 'opaque'); const done = () => ({ v: Float32Array.from(v), m: Uint16Array.from(m), k: Uint8Array.from(k), q: Uint8Array.from(q) }); if (!A) return done();
  const B = A.verts, U = new Uint16Array(B.buffer, B.byteOffset, B.byteLength >> 1), I8 = new Int8Array(B.buffer, B.byteOffset, B.byteLength), D = new DataView(B.buffer, B.byteOffset, B.byteLength), I = A.idx, e = [M.ext[0] / 65535, M.ext[1] / 65535, M.ext[2] / 65535], { u, n, box: b } = V;
  const o = [part.origin[0] - V.o[0] + M.min[0], part.origin[1] - V.o[1] + M.min[1], part.origin[2] - V.o[2] + M.min[2]]; // mesh steps → world steps from the origin of the opening
  const lo = [1e9, (b[1] - o[1]) / e[1] - 2, 1e9], hi = [-1e9, (b[4] - o[1]) / e[1] + 2, -1e9]; for (const s of [b[0], b[3]]) for (const d of [b[2], b[5]]) { const X = (u[0] * s + n[0] * d - o[0]) / e[0], Z = (u[1] * s + n[1] * d - o[2]) / e[2]; lo[0] = Math.min(lo[0], X - 2); hi[0] = Math.max(hi[0], X + 2); lo[2] = Math.min(lo[2], Z - 2); hi[2] = Math.max(hi[2], Z + 2); }
  const [x0, y0, z0] = lo, [x1, y1, z1] = hi, C = new Float32Array(3 * S), out = (i: number) => { const x = U[i], y = U[i + 1], z = U[i + 2]; return x < x0 || x > x1 || y < y0 || y > y1 || z < z0 || z > z1; };
  for (const [g, i0, c] of part.op) {
    if (!want(g)) continue; let pair = -1; for (let t = i0, E = i0 + c; t < E; t += 3) {
      const ia = I[t], ib = I[t + 1], ic = I[t + 2]; if (out(ia * 14) || out(ib * 14) || out(ic * 14)) continue; const kd = I8[ia * ST + 11]; if (kd < 0 || !(kinds >> kd & 1)) continue; let ok = true;
      for (let j = 0; j < 3 && ok; j++) { const i = j ? j > 1 ? ic : ib : ia, h = i * 14, p = i * ST, w = j * S, X = U[h] * e[0] + o[0], Y = U[h + 1] * e[1] + o[1], Z = U[h + 2] * e[2] + o[2], s = X * u[0] + Z * u[1], d = X * n[0] + Z * n[1]; if (s < b[0] || s > b[3] || Y < b[1] || Y > b[4] || d < b[2] || d > b[5]) { ok = false; break; } C[w] = s; C[w + 1] = Y; C[w + 2] = d; const nx = I8[p + 8] / 127, nz = I8[p + 10] / 127; C[w + 3] = nx * u[0] + nz * u[1]; C[w + 4] = I8[p + 9] / 127; C[w + 5] = nx * n[0] + nz * n[1]; C[w + 6] = D.getFloat32(p + 12, true); C[w + 7] = D.getFloat32(p + 16, true); C[w + 8] = B[p + 20]; C[w + 9] = B[p + 21]; C[w + 10] = B[p + 22]; C[w + 11] = B[p + 23]; }
      if (!ok) continue; if (pair === t) q[q.length - 1] = 1; pair = t + 3 < E && I[t + 3] === ia && I[t + 4] === ic ? t + 3 : -1; for (let j = 0; j < 3 * S; j++) v.push(C[j]); m.push(U[ia * 14 + 3]); k.push(kd); q.push(0);
    }
  }
  return done();
}

// ---------------------------------------------------------------- bending
/** the part of a sheet on one side of the line through p along e is turned about that line by `a`, over a strip of width r */
interface Fold { p: P2; e: P2; a: number; r: number }
interface Dent { x: number; y: number; rx: number; ry: number; h: number }
const sm = (t: number) => t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t);
class Bend {
  folds: Fold[] = []; dents: Dent[] = []; /** small waves: height, wave length */ wave = [0, 1]; seed = 1;
  get any() { return this.folds.length > 0 || this.dents.length > 0 || this.wave[0] > 0; }
  /** moves a point and turns its normal */
  at(x: number, y: number, z: number, N: number[] | null, o: number[]) {
    let gx = 0, gy = 0, dz = 0; for (const d of this.dents) { const a = (x - d.x) / d.rx, b = (y - d.y) / d.ry, g = d.h * Math.exp(-(a * a + b * b)); dz += g; gx -= 2 * a / d.rx * g; gy -= 2 * b / d.ry * g; }
    if (this.wave[0]) { const [h, l] = this.wave, f = 1 / l, q = vn3(x * f, y * f, 0, this.seed), E = l * .05; dz += h * q; gx += h * (vn3((x + E) * f, y * f, 0, this.seed) - q) / E; gy += h * (vn3(x * f, (y + E) * f, 0, this.seed) - q) / E; }
    let X = x, Y = y, Z = z + dz, nx = 0, ny = 0, nz = 1; if (N) { nx = N[0]; ny = N[1]; nz = N[2]; if (gx || gy) { const k = nx * gx + ny * gy; nx -= gx * nz; ny -= gy * nz; nz += k; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l; } }
    for (const f of this.folds) { const [ex, ey] = f.e, mx = -ey, my = ex, d = (x - f.p[0]) * mx + (y - f.p[1]) * my; if (d <= 0) continue; const a = f.a * sm(d / f.r), c = Math.cos(a), s = Math.sin(a); { const rx = X - f.p[0], ry = Y - f.p[1], al = rx * ex + ry * ey, q = rx * mx + ry * my, r = q * c - Z * s; Z = q * s + Z * c; X = f.p[0] + ex * al + mx * r; Y = f.p[1] + ey * al + my * r; } if (N) { const al = nx * ex + ny * ey, q = nx * mx + ny * my, r = q * c - nz * s; nz = q * s + nz * c; nx = ex * al + mx * r; ny = ey * al + my * r; } }
    o[0] = X; o[1] = Y; o[2] = Z; if (N) { N[0] = nx; N[1] = ny; N[2] = nz; }
  }
  soup(s: Soup) { if (!this.any) return s; const v = s.v, N = [0, 0, 0], P = [0, 0, 0]; for (let i = 0, e = s.n * 3 * S; i < e; i += S) { N[0] = v[i + 3]; N[1] = v[i + 4]; N[2] = v[i + 5]; this.at(v[i], v[i + 1], v[i + 2], N, P); v[i] = P[0]; v[i + 1] = P[1]; v[i + 2] = P[2]; v[i + 3] = N[0]; v[i + 4] = N[1]; v[i + 5] = N[2]; } return s; }
}

// ---------------------------------------------------------------- pieces
interface Pen { m: number; c: ArrayLike<number>; ao: number }
interface Part { b: MB; /** convex parts */ hull: number[][]; m: number; mx: number; my: number; mz: number; kind: Frag['kind'] }
const part = (kind: Frag['kind'] = 'part'): Part => ({ b: new MB(128), hull: [], m: 0, mx: 0, my: 0, mz: 0, kind });
const weigh = (p: Part, kg: number, c: ArrayLike<number>) => { p.m += kg; p.mx += c[0] * kg; p.my += c[1] * kg; p.mz += c[2] * kg; };
function finish(p: Part, tag?: number): Frag | null {
  if (!(p.m > 0) || !p.b.ni || !p.hull.length) return null; const c: P3 = [p.mx / p.m, p.my / p.m, p.mz / p.m], b = p.b; for (let i = 0; i < b.n; i++) { b.pos[i * 3] -= c[0]; b.pos[i * 3 + 1] -= c[1]; b.pos[i * 3 + 2] -= c[2]; } const H = p.hull.map(h => { const q = h.slice(); for (let i = 0; i < q.length; i += 3) { q[i] -= c[0]; q[i + 1] -= c[1]; q[i + 2] -= c[2]; } return support3(q); }).filter(h => h.length >= 12); if (!H.length) return null;
  let r = 0; for (const h of H) for (let i = 0; i < h.length; i += 3) r = Math.max(r, Math.hypot(h[i], h[i + 1], h[i + 2])); const pts = H.length > 1 ? support3(H.flatMap(h => Array.from(h))) : H[0]; return { com: c, pts, mass: p.m, r, kind: p.kind, vol: p.m / 2000, b, tag, ...(H.length > 1 ? { hulls: H } : {}) } as Frag; }
/** a face with its visible side towards `out` */
function face(b: MB, P: P3[], out: P3, uv: number[]) { const [a, c, d] = [P[0], P[1], P[P.length - 1]], ux = c[0] - a[0], uy = c[1] - a[1], uz = c[2] - a[2], vx = d[0] - a[0], vy = d[1] - a[1], vz = d[2] - a[2]; if ((uy * vz - uz * vy) * out[0] + (uz * vx - ux * vz) * out[1] + (ux * vy - uy * vx) * out[2] >= 0) b.quad(P[0], P[1], P[2], P[3], uv); else b.quad(P[0], P[3], P[2], P[1], [uv[0], uv[1], uv[6], uv[7], uv[4], uv[5], uv[2], uv[3]]); }

/** one profile of a frame: a quadrilateral in the plane of the wall, extruded */
interface Bar { q: P2[]; z0: number; z1: number; pen: Pen; /** runs upwards */ up: boolean; t0: number; t1: number; c0: number; c1: number }
const across = (r: Bar, t: number): [number, number] => { let lo = 1e9, hi = -1e9; const T = r.up ? 1 : 0, C = 1 - T, n = r.q.length; for (let i = 0; i < n; i++) { const a = r.q[i], b = r.q[(i + 1) % n], d0 = a[T] - t, d1 = b[T] - t; if (Math.abs(d0) < 1e-6) { lo = Math.min(lo, a[C]); hi = Math.max(hi, a[C]); } if (d0 * d1 < 0) { const k = d0 / (d0 - d1), c = a[C] + (b[C] - a[C]) * k; lo = Math.min(lo, c); hi = Math.max(hi, c); } } return lo > hi ? [r.c0, r.c1] : [lo, hi]; };
/** writes the profile between t0 and t1 into a piece. kg per metre; ends that are not the ends of the profile are torn */
function profile(p: Part, r: Bar, B: Bend | null, kgm: number, t0 = r.t0, t1 = r.t1, seed = 1) {
  const b = p.b, L = t1 - t0; if (L < .015) return; const cuts = new Set<number>([t0, t1]); for (const q of r.q) { const t = q[r.up ? 1 : 0]; if (t > t0 + .004 && t < t1 - .004) cuts.add(t); }
  if (B?.any) { const n = Math.max(1, Math.round(L / .24)); for (let i = 1; i < n; i++) cuts.add(t0 + L * i / n); for (const f of B.folds) { const T = r.up ? 1 : 0, d = -f.e[1] * (1 - T) + f.e[0] * T; if (Math.abs(d) < .3) continue; const c = (r.c0 + r.c1) / 2, off = r.up ? (c - f.p[0]) * -f.e[1] : (c - f.p[1]) * f.e[0], at = f.p[T] - off / d; for (let i = 0; i <= 4; i++) { const t = at + f.r * i / 4 / d; if (t > t0 + .01 && t < t1 - .01) cuts.add(t); } } }
  const T = [...cuts].sort((a, c) => a - c).filter((t, i, a) => !i || t - a[i - 1] > .004), P = (t: number, c: number, z: number): P3 => { const o = [0, 0, 0]; if (B) B.at(r.up ? c : t, r.up ? t : c, z, null, o); else { o[0] = r.up ? c : t; o[1] = r.up ? t : c; o[2] = z; } return o; };
  const sec = T.map((t, i) => { const [lo, hi] = across(r, Math.min(r.t1 - 1e-5, Math.max(r.t0 + 1e-5, t))); const e = (k: number) => i === 0 && t0 > r.t0 + .01 || i === T.length - 1 && t1 < r.t1 - .01 ? (r3(k, i, seed) - .5) * .035 : 0; return { t, lo, hi, p: [P(t + e(1), lo, r.z1), P(t + e(2), hi, r.z1), P(t + e(3), hi, r.z0), P(t + e(4), lo, r.z0)] }; }); b.m = r.pen.m; b.cr = r.pen.c[0]; b.cg = r.pen.c[1]; b.cb = r.pen.c[2]; b.ao = r.pen.ao;
  const mid = (q: P3[]): P3 => [0, 1, 2].map(a => (q[0][a] + q[1][a] + q[2][a] + q[3][a]) / 4); let hull: number[] = [], turn = 0; const dirOf = (i: number) => { const a = mid(sec[i].p), c = mid(sec[i + 1].p), l = Math.hypot(c[0] - a[0], c[1] - a[1], c[2] - a[2]) || 1; return [(c[0] - a[0]) / l, (c[1] - a[1]) / l, (c[2] - a[2]) / l]; }; let D0 = dirOf(0);
  for (let i = 0; i + 1 < sec.length; i++) { const A = sec[i], C = sec[i + 1], ma = mid(A.p), mc = mid(C.p), m0 = [(ma[0] + mc[0]) / 2, (ma[1] + mc[1]) / 2, (ma[2] + mc[2]) / 2], w = [A.hi - A.lo, r.z1 - r.z0, A.hi - A.lo, r.z1 - r.z0]; for (let k = 0; k < 4; k++) { const j = (k + 1) % 4, F = [A.p[k], C.p[k], C.p[j], A.p[j]], g = mid(F); face(b, F, [g[0] - m0[0], g[1] - m0[1], g[2] - m0[2]], [A.t, 0, C.t, 0, C.t, w[k], A.t, w[k]]); }
    const l = Math.hypot(mc[0] - ma[0], mc[1] - ma[1], mc[2] - ma[2]); weigh(p, kgm * l, m0); const D = dirOf(i); turn = Math.acos(Math.max(-1, Math.min(1, D[0] * D0[0] + D[1] * D0[1] + D[2] * D0[2]))); if (turn > .38 && hull.length) { p.hull.push(hull); hull = []; D0 = D; } for (const q of [...A.p, ...C.p]) hull.push(...q); }
  p.hull.push(hull); const k = .2; b.cr *= k; b.cg *= k; b.cb *= k; b.ao = 150; for (const [i, j] of [[0, 1], [sec.length - 1, sec.length - 2]]) { const a = mid(sec[i].p), c = mid(sec[j].p); if (sec[i].hi - sec[i].lo > .004) face(b, sec[i].p, [a[0] - c[0], a[1] - c[1], a[2] - c[2]], [0, 0, .05, 0, .05, .05, 0, .05]); } }

/** quads of the front that are profiles, and the rest. Frames: mouldings and ironwork in front of the wall do not count */
function bars(j: LeafJob, sash: number): { bars: Bar[]; /** big faces */ faces: { x0: number; y0: number; x1: number; y1: number; z: number; pen: Pen }[] } {
  const g = j.g, v = g.v, o: Bar[] = [], F: { x0: number; y0: number; x1: number; y1: number; z: number; pen: Pen }[] = []; for (let t = 0; t < g.m.length; t++) {
    if (!g.q[t]) continue; const i = t * 3 * S; if (v[i + 5] < .97) continue; const P: P2[] = [0, S, 2 * S, 5 * S].map(k => [v[i + k], v[i + k + 1]]), z = v[i + 2]; if (Math.abs(v[i + 2 * S + 2] - z) > .003 || Math.abs(v[i + 5 * S + 2] - z) > .003) continue; const x0 = Math.min(...P.map(q => q[0])), x1 = Math.max(...P.map(q => q[0])), y0 = Math.min(...P.map(q => q[1])), y1 = Math.max(...P.map(q => q[1])), w = x1 - x0, h = y1 - y0, pen = { m: g.m[t], c: [v[i + 8], v[i + 9], v[i + 10]], ao: v[i + 11] }; if (Math.max(w, h) < .09 || Math.abs(area2(P)) < 4e-4 || j.what === 'frame' && (j.proud ? g.k[t] === 3 || z > .1 : z > -.004)) continue;
    if (Math.min(w, h) > .36) { F.push({ x0, y0, x1, y1, z, pen }); continue; } const up = h > w, z0 = j.what === 'leaf' ? z - sash : j.proud ? -.02 : z > -j.a + .02 ? -j.a - .02 : Math.abs(z + j.a) < .005 ? -j.b : z - sash; o.push({ q: area2(P) > 0 ? P : P.reverse(), z0, z1: z, pen, up, t0: up ? y0 : x0, t1: up ? y1 : x1, c0: up ? x0 : y0, c1: up ? x1 : y1 }); }
  return { bars: o, faces: F }; }
const soupOf = (g: Grab, keep: (t: number) => boolean) => { const s = new Soup(Math.max(8, g.m.length)); for (let t = 0; t < g.m.length; t++) if (keep(t)) { const i = t * 3 * S; s.tri(g.v, i, g.v, i + S, g.v, i + 2 * S, g.m[t]); } return s; };
const mass3 = (s: Soup) => { const b = s.box(); return { b, c: [0, 1, 2].map(a => (b.mn[a] + b.mx[a]) / 2) }; };
/** adds a soup to a piece; hull cells in the undeformed plane */
function skin(p: Part, s: Soup, B: Bend | null, kg: number, nx = 1, ny = 1) { if (!s.n) return; const { mn, mx } = s.box(), raw = s.v.slice(0, s.n * 3 * S), c = [0, 0, 0]; B?.soup(s); const H: number[][] = Array.from({ length: nx * ny }, () => []), W = mx[0] - mn[0] || 1, Hh = mx[1] - mn[1] || 1, e = 1e-3; for (let i = 0; i < raw.length; i += S) { const fx = (raw[i] - mn[0]) / W * nx, fy = (raw[i + 1] - mn[1]) / Hh * ny; for (let a = Math.max(0, Math.floor(fx - e)); a <= Math.min(nx - 1, Math.floor(fx + e)); a++) for (let d = Math.max(0, Math.floor(fy - e)); d <= Math.min(ny - 1, Math.floor(fy + e)); d++) H[d * nx + a].push(s.v[i], s.v[i + 1], s.v[i + 2]); for (let a = 0; a < 3; a++) c[a] += s.v[i + a]; } const n = raw.length / S; weigh(p, kg, c.map(q => q / n)); for (const h of H) if (h.length >= 12) p.hull.push(h); emit(p.b, s, [0, 0, 0]); }

/** closed box as a soup */
function boxSoup(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, pen: Pen, shade = 1): Soup { const s = new Soup(16), C = new Float32Array(4 * S), c = pen.c, F = (P: P3[], n: P3, uv: number[][]) => { P.forEach((q, i) => C.set([q[0], q[1], q[2], n[0], n[1], n[2], uv[i][0], uv[i][1], c[0] * shade, c[1] * shade, c[2] * shade, pen.ao], i * S)); s.tri(C, 0, C, S, C, 2 * S, pen.m); s.tri(C, 0, C, 2 * S, C, 3 * S, pen.m); }; const uv = (P: P3[], a: number, b: number) => P.map(q => [q[a], -q[b]]);
  const f = [[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], k = [[x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]], r = [[x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]], l = [[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]], t = [[x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]], u = [[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]]; F(f, [0, 0, 1], uv(f, 0, 1)); F(k, [0, 0, -1], uv(k, 0, 1)); F(r, [1, 0, 0], uv(r, 2, 1)); F(l, [-1, 0, 0], uv(l, 2, 1)); F(t, [0, 1, 0], uv(t, 0, 2)); F(u, [0, -1, 0], uv(u, 0, 2)); return s; }

// ---------------------------------------------------------------- frames
/** weight of a metre of profile */ const KGM: Record<LeafFam, (w: number, d: number) => number> = { alu: (w, d) => 5.4 * (w + d) * 1.9, steel: (w, d) => 15.6 * (w + d) * 1.5, wood: (w, d) => 620 * w * d, roll: (w, d) => 10 * (w + d) };
const kg = (j: LeafJob, r: Bar) => KGM[j.fam](r.c1 - r.c0, r.z1 - r.z0);
/** kinks where it was struck, a little sag elsewhere */
function buckle(j: LeafJob, r: Bar, k: number, seed: number, force = 1): Bend { const B = new Bend(), L = r.t1 - r.t0, s = Math.sign(j.blow.dir[2]) || -1, hit = r.up ? j.blow.y : j.blow.x, e: P2 = r.up ? [1, 0] : [0, -1], c = (r.c0 + r.c1) / 2, line = (t: number, a: number, w: number) => B.folds.push({ p: r.up ? [c, t] : [t, c], e, a, r: w }); const soft = j.fam === 'steel' ? .6 : 1; if (L > .5) { const at = Math.max(r.t0 + L * .22, Math.min(r.t1 - L * .22, hit + (r3(seed, 1, 3) - .5) * .3)), a = (.18 + 1.05 * r3(seed, 2, 3) ** 1.6) * Math.min(1.25, .35 + k * .12) * soft * force; line(at, s * a, .07 + .07 * r3(seed, 3, 3)); if (L > 1.3) { const t2 = at < r.t0 + L / 2 ? at + (r.t1 - at) * (.4 + .3 * r3(seed, 4, 3)) : r.t0 + (at - r.t0) * (.3 + .3 * r3(seed, 4, 3)); line(t2, s * (r3(seed, 5, 3) - .62) * .7 * soft * force, .22); } } return B; }
/** wooden stile that snaps: halves with splintered ends */
function snap(j: LeafJob, r: Bar, seed: number, out: Frag[]) {
  const L = r.t1 - r.t0, w = r.up ? [r.c0, r.t0, r.c1, r.t1] : [r.t0, r.c0, r.t1, r.c1], body = boxSoup(w[0], w[1], r.z0, w[2], w[3], r.z1, r.pen), hit = r.up ? j.blow.y : j.blow.x, cut = L > .7 ? Math.max(r.t0 + L * .2, Math.min(r.t1 - L * .2, hit + (r3(seed, 1, 3) - .5) * .4)) : NaN; const kgm = kg(j, r);
  if (!(cut === cut)) { const p = part('plank'); skin(p, body, null, kgm * L); const f = finish(p); if (f) out.push(f); return; }
  for (const s of [1, -1]) { const a = (r3(seed, 2, 3) - .5) * .9, z = (r3(seed, 3, 3) - .5) * .9, l = Math.hypot(1, a, z), n: P3 = r.up ? [a / l * s, s / l, z / l * s] : [s / l, a / l * s, z / l * s], c = r.up ? [(r.c0 + r.c1) / 2, cut, (r.z0 + r.z1) / 2] : [cut, (r.c0 + r.c1) / 2, (r.z0 + r.z1) / 2], h = piece({ core: body.clone(), deco: null }, basis(n), n[0] * c[0] + n[1] * c[1] + n[2] * c[2], r.up ? [0, 1, 0] : [1, 0, 0], .22, seed + s); if (!h) continue; const p = part('plank'); skin(p, h.core, null, kgm * (s > 0 ? cut - r.t0 : r.t1 - cut)); const f = finish(p); if (f) out.push(f); } }

/** the frame of a window or shopfront is torn out, whole or in part */
function frame(j: LeafJob): LeafRaw {
  const list: Frag[] = [], kept = new MB(256), col = { pos: [] as number[], idx: [] as number[] }, B = bars(j, j.fam === 'wood' ? .036 : .022).bars, T = j.torn, gone: Bar[] = [], stay: { r: Bar; t0: number; t1: number; sag?: boolean }[] = [], head = B.reduce((m, r) => r.up ? m : Math.max(m, r.c1), 0);
  for (const r of B) { if (!T) { gone.push(r); continue; } const x0 = r.up ? r.c0 : r.t0, x1 = r.up ? r.c1 : r.t1, y0 = r.up ? r.t0 : r.c0, y1 = r.up ? r.t1 : r.c1; if (x1 < T[0] + .01 || x0 > T[2] - .01 || y0 > T[3] - .01 || y1 < T[1] + .01) { stay.push({ r, t0: r.t0, t1: r.t1 }); continue; } if (!r.up && y1 > head - .36 && j.over < 12 && r3(Math.round(y0 * 50), 3, j.seed) < .8) { stay.push({ r, t0: r.t0, t1: r.t1, sag: true }); continue; } if (r.up) { const m = (x0 + x1) / 2; if (m < T[0] || m > T[2]) stay.push({ r, t0: r.t0, t1: r.t1 }); else gone.push(r); continue; } const a = Math.max(r.t0, T[0]), b = Math.min(r.t1, T[2]); if (a - r.t0 > .06) stay.push({ r, t0: r.t0, t1: a + .05 }); if (r.t1 - b > .06) stay.push({ r, t0: b - .05, t1: r.t1 }); if (b - a > .08) { const q: P2[] = [[a, r.c0], [b, r.c0], [b, r.c1], [a, r.c1]]; gone.push({ ...r, q, t0: a, t1: b }); } }
  // what stays: straight, with bent ends at the tear
  const K = part(); stay.forEach(({ r, t0, t1, sag }, i) => { const q = part(), s = Math.sign(j.blow.dir[2]) || -1, bend = new Bend(); if (sag) bend.dents.push({ x: Math.max(r.t0, Math.min(r.t1, j.blow.x)), y: r.c0, rx: .75, ry: 2, h: s * (.03 + .05 * r3(i, 5, j.seed)) }); if (!r.up) { const c = (r.c0 + r.c1) / 2; if (t1 < r.t1 - .01) bend.folds.push({ p: [t1 - .16, c], e: [0, -1], a: s * (.5 + .7 * r3(i, 1, j.seed)), r: .12 }); if (t0 > r.t0 + .01) bend.folds.push({ p: [t0 + .16, c], e: [0, 1], a: s * (.5 + .7 * r3(i, 2, j.seed)), r: .12 }); } profile(q, r, bend.any ? bend : null, 1, t0, t1, j.seed + i); K.b.add(q.b); const a = r.up ? [r.c0, t0] : [t0, r.c0], b = r.up ? [r.c1, t1] : [t1, r.c1], o = col.pos.length / 3; for (const [x, y] of [[a[0], a[1]], [b[0], a[1]], [b[0], b[1]], [a[0], b[1]]]) col.pos.push(x, y, r.z1, x, y, r.z0); for (let k = 0; k < 4; k++) { const n = (k + 1) % 4; col.idx.push(o + k * 2, o + k * 2 + 1, o + n * 2 + 1, o + k * 2, o + n * 2 + 1, o + n * 2); } col.idx.push(o, o + 2, o + 4, o, o + 4, o + 6, o + 1, o + 5, o + 3, o + 1, o + 7, o + 5); }); kept.add(K.b);
  // what goes: sashes may hold together at their corners, long profiles buckle, timber snaps
  const up: number[] = gone.map((_, i) => i), root = (i: number): number => up[i] === i ? i : up[i] = root(up[i]), at = new Map<string, number>(); gone.forEach((r, i) => { for (const p of r.q) { const k = `${Math.round(p[0] * 400)},${Math.round(p[1] * 400)},${Math.round(r.z1 * 400)}`, o = at.get(k); if (o === undefined) at.set(k, i); else up[root(i)] = root(o); } }); const sets = new Map<number, number[]>(); gone.forEach((_, i) => { const r = root(i), s = sets.get(r); if (s) s.push(i); else sets.set(r, [i]); });
  const single: number[] = [], groups: number[][] = []; for (const [id, L] of sets) { const h = r3(id, 7, j.seed), size = Math.max(...L.map(i => gone[i].t1 - gone[i].t0)); if (L.length !== 4 || size > 2.3 || j.fam === 'wood' && h > .3 || h > .72 || j.over > 14 && h > .4) { single.push(...L); continue; } if (h < .3 && size < 1.6) groups.push(L); else { const o = r3(id, 8, j.seed) < .5 ? 0 : 1; const R = L.slice(); groups.push([R[o], R[o + 1]], [R[(o + 2) % 4], R[(o + 3) % 4]]); } }
  single.sort((a, b) => gone[b].t1 - gone[b].t0 - gone[a].t1 + gone[a].t0); for (const i of single) { if (list.length >= j.max) break; const r = gone[i], near = Math.exp(-Math.max(0, Math.hypot(Math.max(0, Math.abs((r.up ? (r.c0 + r.c1) / 2 : Math.max(r.t0, Math.min(r.t1, j.blow.x))) - j.blow.x) - j.blow.rx), 0)) * 1.2); if (j.fam === 'wood') { snap(j, r, j.seed + i * 7, list); continue; } const p = part(); profile(p, r, buckle(j, r, j.over, j.seed + i * 7, .35 + .75 * near), kg(j, r), r.t0, r.t1, j.seed + i); const f = finish(p); if (f) list.push(f); }
  for (const [n, L] of groups.entries()) { if (list.length >= j.max) break; const p = part(), D = new Bend(), a = gone[L[0]], b = gone[L[1]] ?? a, cx = (a.q[0][0] + b.q[2][0]) / 2, cy = (a.q[0][1] + b.q[2][1]) / 2, th = r3(n, 3, j.seed) * 3.14; D.folds.push({ p: [cx, cy], e: [Math.cos(th), Math.sin(th)], a: (r3(n, 4, j.seed) - .5) * 1.1, r: .18 }); for (const i of L) profile(p, gone[i], D, kg(j, gone[i]), gone[i].t0, gone[i].t1, j.seed + i); const f = finish(p); if (f) list.push(f); }
  grille(j, list); list.sort((a, b) => b.r - a.r); return { list, kept, col }; }
/** the ironwork in front of a window comes off in one piece */
function grille(j: LeafJob, list: Frag[]) { if (j.proud) return; const g = j.g, G = soupOf(g, t => g.k[t] === 13 && Math.min(g.v[t * 3 * S + 2], g.v[t * 3 * S + S + 2], g.v[t * 3 * S + 2 * S + 2]) > .004); if (G.n < 24) return; const { b } = mass3(G), w = b.mx[0] - b.mn[0], h = b.mx[1] - b.mn[1]; if (w < .3 || h < .3) return; if (j.torn && (b.mx[0] < j.torn[0] || b.mn[0] > j.torn[2])) return; const p = part(), B = new Bend(), s = Math.sign(j.blow.dir[2]) || -1, k = Math.min(1, .25 + j.over * .08); B.seed = j.seed; B.dents.push({ x: Math.max(b.mn[0], Math.min(b.mx[0], j.blow.x)), y: Math.max(b.mn[1], Math.min(b.mx[1], j.blow.y)), rx: w * .45, ry: h * .45, h: s * .22 * k * Math.min(1.4, w) }); B.folds.push({ p: [b.mn[0] + w * (.3 + .4 * r3(1, 2, j.seed)), b.mn[1]], e: [0, -1], a: s * -.5 * k * r3(3, 2, j.seed), r: .2 }); skin(p, facet(G, .16, 5200), B, w * h * 9, w > .9 ? 2 : 1, h > .9 ? 2 : 1); const f = finish(p); if (f) list.push(f); }

// ---------------------------------------------------------------- leaves
export const TAG_SPLINT = 1, TAG_CORE = 2, TAG_HINGE = 4, TAG_METAL = 8;
interface Block { core: Soup; deco: Soup | null }
/** half of a board: cut, closed with torn wood, spikes across the grain */
function piece(k: Block, B: Basis, d: number, grain: P3, len: number, seed: number): Block | null { const seg: number[][] = [], c = clip(k.core, B, d, seg); if (!c) return null; const s = first('wood_splintered', 'dx_splint'), pith = first('dx_pith', 'wood_splintered', 'dx_splint'); if (c !== k.core && seg.length > 2) { const x = Math.abs(B.n[0] * grain[0] + B.n[1] * grain[1] + B.n[2] * grain[2]), R = cap(c, B, d, seg, { mat: x > .45 ? s : pith, rough: x > .5 ? .012 : 0, pitch: .06, tint: [1, .92, .8] }, seed); if (x > .45) splinters(c, B, d, R.rings, grain, s, seed, len, [1, .92, .8]); } return { core: c, deco: k.deco ? clip(k.deco, B, d, null) : null }; }
const flip = (B: Basis): Basis => basis([-B.n[0], -B.n[1], -B.n[2]]);
const nearBlow = (c: P3, b: LeafBlow) => Math.abs(c[0] - b.x) < Math.max(.26, b.rx * 1.2) && Math.abs(c[1] - b.y) < Math.max(.34, b.ry * 1.2);
const hingeOf = (j: LeafJob, _x0: number, _x1: number, i: number, n: number): -1 | 0 | 1 => { if (j.blow.kind === 'collapse') return 0; if (n >= 2) return i === 0 ? -1 : 1; return r3(j.seed, 19, 3) < .5 ? -1 : 1; };
/** timber: fractures along vertical grain and snaps across rails around the impact point; leaves a jagged hinge stub on lock/panel breaches */
function timber(j: LeafJob, x0: number, x1: number, y0: number, y1: number, z: number, T: number, pen: Pen, deco: Soup, id: number, out: Frag[], kept: MB, hingeSide: -1 | 0 | 1, leafOver: number) {
  const sd = j.seed + id * 31, W = x1 - x0, H = y1 - y0, kgA = T > .05 ? 26 : 19, A = Math.max(.02, W * H);
  const hx = Math.max(x0 + .12, Math.min(x1 - .12, j.blow.x)), hy = Math.max(y0 + .26, Math.min(y1 - .26, j.blow.y));
  let core: Soup | null = boxSoup(x0, y0, z - T, x1, y1, z - .0006, pen), d0: Soup | null = deco;
  const hingeX = hingeSide < 0 ? x0 : x1, hitHinge = hingeSide !== 0 && Math.abs(j.blow.x - hingeX) < Math.max(.22, W * .24);
  if (hingeSide !== 0 && !hitHinge && leafOver >= 1 && leafOver < 5.5 && W > .52) {
    const stubW = Math.min(.075, Math.max(.038, W * (.055 + .035 * r3(id, 41, sd)))), sx = hingeSide < 0 ? x0 + stubW : x1 - stubW;
    const tilt = (r3(id, 42, sd) - .5) * .12, m = Math.hypot(1, tilt), n: P3 = [hingeSide < 0 ? 1 / m : -1 / m, tilt / m, 0], d = n[0] * sx + n[1] * hy;
    const B = basis(n), stub = piece({ core, deco: d0 }, B, d, [0, 1, 0], .18, sd + 41), main = piece({ core, deco: d0 }, flip(B), -d, [0, 1, 0], .22, sd + 42);
    if (stub && main) { emit(kept, stub.core, [0, 0, 0]); if (stub.deco) emit(kept, stub.deco, [0, 0, 0]); core = main.core; d0 = main.deco; }
  }
  let L: Block[] = [{ core, deco: d0 }];
  const cutAll = (n: P3, d: number, which: (a: number[], b: number[]) => boolean, s: number, slen = .28) => {
    const o: Block[] = [];
    for (const k of L) {
      const { mn, mx } = k.core.box();
      if (!which(mn, mx)) { o.push(k); continue; }
      const B = basis(n), a = piece(k, B, d, [0, 1, 0], slen, sd + s), b = piece(k, flip(B), -d, [0, 1, 0], slen, sd + s + 1);
      if (a) o.push(a); if (b) o.push(b);
    }
    L = o;
  };
  // Primary cross-grain snap near impact height (even on moderate breaches, doors crack across rather than popping out as an intact rectangle)
  if (leafOver >= .95 && H > .7) {
    const t = (r3(id, 2, sd) - .5) * .55, l = Math.hypot(1, t), n: P3 = [t / l, 1 / l, 0], cx = hx * .6 + (x0 + x1) * .2;
    cutAll(n, n[0] * cx + n[1] * hy, () => true, 1, .28);
  }
  // Longitudinal grain split passing through the strike point
  if (leafOver >= .95 && W > .36) {
    const q = (r3(id, 7, sd) - .5) * .12, m = Math.hypot(1, q), splitAll = leafOver >= 1.85;
    cutAll([1 / m, q / m, 0], (hx + q * hy) / m, (a, b) => splitAll ? (b[0] - a[0] > .16) : (a[1] < hy + .2 && b[1] > hy - .2 && b[0] - a[0] > .18), 10, .2);
  }
  // Heavy impact / vehicle ram: shatter the impact footprint into finer slats and snap outer stiles
  if (leafOver >= 2.2) {
    const spanY = Math.max(.26, Math.min(.55, j.blow.ry * .85)), yHi = hy + spanY, yLo = hy - spanY;
    if (yHi < y1 - .22) { const t = (r3(id, 9, sd) - .5) * .45, l = Math.hypot(1, t); cutAll([t / l, 1 / l, 0], (t * hx + yHi) / l, (a, b) => b[1] - a[1] > .32 && a[1] < yHi - .08 && b[1] > yHi + .08, 20, .3); }
    if (yLo > y0 + .22) { const t = (r3(id, 11, sd) - .5) * .45, l = Math.hypot(1, t); cutAll([t / l, 1 / l, 0], (t * hx + yLo) / l, (a, b) => b[1] - a[1] > .32 && a[1] < yLo - .08 && b[1] > yLo + .08, 24, .3); }
    const offX = hx > (x0 + x1) / 2 ? Math.max(x0 + .16, hx - Math.max(.22, j.blow.rx * .75)) : Math.min(x1 - .16, hx + Math.max(.22, j.blow.rx * .75));
    if (Math.abs(offX - hx) > .14) { const q = (r3(id, 13, sd) - .5) * .14, m = Math.hypot(1, q); cutAll([1 / m, q / m, 0], (offX + q * hy) / m, (a, b) => b[0] - a[0] > .2 && a[0] < offX - .06 && b[0] > offX + .06, 28, .22); }
  }
  // Explosive / extreme impact: additional fragmentation across remaining large planks
  if (leafOver >= 5.0 && L.length < 10) {
    const y2 = hy > (y0 + y1) / 2 ? y0 + (hy - y0) * .5 : hy + (y1 - hy) * .5;
    cutAll([0, 1, 0], y2, (a, b) => b[1] - a[1] > .42 && a[1] < y2 - .1 && b[1] > y2 + .1, 34, .32);
  }
  for (const k of L) {
    const { mn, mx } = k.core.box(), f = Math.max(.02, (mx[0] - mn[0]) * (mx[1] - mn[1]) / A), p = part('plank');
    skin(p, k.core, null, kgA * A * Math.min(1, f));
    if (k.deco) emit(p.b, k.deco, [0, 0, 0]);
    const c: P3 = [(mn[0] + mx[0]) / 2, (mn[1] + mx[1]) / 2, z - T / 2];
    let tag = 0; if (nearBlow(c, j.blow)) tag |= TAG_CORE; if (hingeSide !== 0 && Math.abs(c[0] - hingeX) < W * .35) tag |= TAG_HINGE;
    const q = finish(p, tag); if (q) out.push(q);
  }
  // Tapered wood splinters clustered around the breach point and fracture seams
  const n = Math.min(18, Math.max(4, Math.round(4 + leafOver * 1.9))), s = first('wood_splintered', 'dx_splint');
  for (let i = 0; i < n; i++) {
    const h = (k: number) => r3(i, k + id * 40, sd ^ 9), l = .08 + .42 * h(1) ** 1.8, w = .007 + .022 * h(2), t = .005 + .01 * h(3);
    const tight = i < n * .7;
    const cx = tight ? Math.max(x0 + .04, Math.min(x1 - .04, hx + (h(4) - .5) * Math.max(.26, j.blow.rx * 1.3))) : x0 + W * h(4);
    const cy = tight ? Math.max(y0 + .08, Math.min(y1 - .08, hy + (h(5) - .5) * Math.max(.42, j.blow.ry * 1.5))) : Math.max(y0 + .1, Math.min(y1 - .1, hy + (h(5) - .5) * 1.25));
    const p = part('plank'), c = [.86 + .3 * h(6), .8 + .26 * h(6), .68 + .22 * h(6)].map(q => Math.sqrt(q) * 255);
    const P = (y: number, k: number): P3[] => [[-w * k, y, t * k], [w * k, y, t * k], [w * k * .7, y, -t * k], [-w * k * .8, y, -t * k]].map(q => [cx + q[0] + (h(7) - .5) * y * .22, cy + q[1], z - T / 2 + q[2]]);
    const S0 = [P(-l / 2, .18), P(-l * .2, .9), P(l * .25, 1), P(l / 2, .12)];
    p.b.m = h(8) < .28 ? pen.m : s;
    if (p.b.m === pen.m) { p.b.cr = pen.c[0]; p.b.cg = pen.c[1]; p.b.cb = pen.c[2]; } else { p.b.cr = c[0]; p.b.cg = c[1]; p.b.cb = c[2]; }
    const hull: number[] = [];
    for (let k = 0; k < 3; k++) for (let q = 0; q < 4; q++) { const r = (q + 1) % 4, F = [S0[k][q], S0[k + 1][q], S0[k + 1][r], S0[k][r]], g = [0, 1, 2].map(a => (F[0][a] + F[1][a] + F[2][a] + F[3][a]) / 4 - (a === 0 ? cx : a === 1 ? F[0][1] / 2 + F[1][1] / 2 : z - T / 2)); face(p.b, F, g, [0, q * .02, .1, q * .02, .1, q * .02 + .02, 0, q * .02 + .02]); }
    for (const q of S0) for (const r of q) hull.push(...r); p.hull.push(hull); weigh(p, l * w * t * 4 * 620 + .005, [cx, cy, z - T / 2]);
    const f = finish(p, TAG_SPLINT | TAG_CORE); if (f) out.push(f);
  }
}
/** steel: localized impact crater & radiating buckle creases; tears along impact shear seams at high impulse */
function sheet(j: LeafJob, x0: number, x1: number, y0: number, y1: number, z: number, T: number, pen: Pen, deco: Soup, id: number, out: Frag[], kept: MB, areal: number, split: number[], hingeSide: -1 | 0 | 1, leafOver: number) {
  const s = Math.sign(j.blow.dir[2]) || -1, k = Math.min(1.3, .24 + leafOver * .13), sd = j.seed + id * 17;
  let ax0 = x0, ax1 = x1;
  const hingeX = hingeSide < 0 ? x0 : x1, hitHinge = hingeSide !== 0 && Math.abs(j.blow.x - hingeX) < .24;
  if (hingeSide !== 0 && !hitHinge && leafOver >= 1.5 && leafOver < 5.5 && x1 - x0 > .65) {
    const sw = .045, sx0 = hingeSide < 0 ? x0 : x1 - sw, sx1 = hingeSide < 0 ? x0 + sw : x1;
    const B0 = new Bend(); B0.seed = sd + 55; B0.folds.push({ p: [hingeSide < 0 ? sx0 + .01 : sx1 - .01, y0], e: [0, hingeSide < 0 ? -1 : 1], a: s * (.45 + .45 * k), r: .04 });
    emit(kept, B0.soup(facet(boxSoup(sx0, y0, z - T, sx1, y1, z - .0006, pen), .18, 800)), [0, 0, 0]);
    if (hingeSide < 0) ax0 += sw; else ax1 -= sw;
  }
  const hx0 = Math.max(ax0 + .16, Math.min(ax1 - .16, j.blow.x)), hy0 = Math.max(y0 + .22, Math.min(y1 - .22, j.blow.y));
  const autoSplit = split.slice();
  if (!autoSplit.length && leafOver >= 2.2 && ax1 - ax0 > .72) autoSplit.push(hx0 + (r3(id, 31, sd) - .5) * .18);
  const xs = [ax0, ...autoSplit.filter(x => x > ax0 + .22 && x < ax1 - .22), ax1];
  const ys = leafOver >= 3.4 && y1 - y0 > 1.25 ? [y0, hy0 + (r3(id, 33, sd) - .5) * .2, y1] : [y0, y1];
  for (let i = 0; i + 1 < xs.length; i++) for (let r = 0; r + 1 < ys.length; r++) {
    const a = xs[i], b = xs[i + 1], ya = ys[r], yb = ys[r + 1], W = b - a, H = yb - ya, B = new Bend();
    const hx = Math.max(a, Math.min(b, j.blow.x)), hy = Math.max(ya + H * .12, Math.min(yb - H * .12, j.blow.y));
    const core = facet(boxSoup(a, ya, z - T, b, yb, z - .0006, pen), .18, 2600);
    let D: Soup | null = deco;
    if (xs.length > 2 || ys.length > 2 || ax0 > x0 || ax1 < x1) {
      D = clip(deco, basis([1, 0, 0]), b, null); D = D && clip(D, basis([-1, 0, 0]), -a, null);
      D = D && clip(D, basis([0, 1, 0]), yb, null); D = D && clip(D, basis([0, -1, 0]), -ya, null);
    }
    B.seed = sd + i * 7 + r * 13;
    B.dents.push({ x: hx, y: hy, rx: Math.max(.22, Math.min(W * .5, Math.max(.28, j.blow.rx * 1.15))), ry: Math.max(.24, Math.min(H * .45, Math.max(.28, j.blow.ry * 1.15))), h: s * (.15 + .17 * k) * Math.min(1.4, Math.max(W, H * .7)) });
    B.wave = [.018 * k, .28];
    if (W > .45) { const e = hx > (a + b) / 2 ? 1 : -1; B.folds.push({ p: [hx - e * Math.min(.25, W * (.12 + .12 * r3(i, 1, sd))), ya], e: [(r3(i, 2, sd) - .5) * .45, e], a: -s * .85 * k * (.45 + .55 * r3(i, 3, sd)), r: .14 }); const f = B.folds[0], l = Math.hypot(f.e[0], f.e[1]); f.e = [f.e[0] / l, f.e[1] / l]; }
    if (H > .7) { const t = (r3(i + r, 4, sd) - .5) * .38, l = Math.hypot(1, t); B.folds.push({ p: [hx, hy + H * .08], e: [1 / l, t / l], a: s * .65 * k * (.35 + .65 * r3(i + r, 5, sd)), r: .16 }); }
    const p = part('sheet'); skin(p, core, B, areal * W * H, W > .9 ? 2 : 1, H > .9 ? 2 : 1);
    if (D?.n) { const d = facet(D === deco ? deco.clone() : D, .26, 7000); emit(p.b, B.soup(d), [0, 0, 0]); }
    const c: P3 = [(a + b) / 2, (ya + yb) / 2, z - T / 2];
    let tag = TAG_METAL; if (nearBlow(c, j.blow)) tag |= TAG_CORE; if (hingeSide !== 0 && Math.abs(c[0] - hingeX) < (x1 - x0) * .35) tag |= TAG_HINGE;
    const f = finish(p, tag); if (f) out.push(f);
  }
  // Sheared metal strips / torn hardware fragments from the breach line at high impulse
  if (leafOver >= 1.8) {
    const n = Math.min(6, Math.round(2 + leafOver * .7)), smat = first('dx_sheet') || pen.m;
    for (let i = 0; i < n; i++) {
      const h = (q: number) => r3(i, q + id * 30, sd ^ 15), w = .04 + .09 * h(1), hh = .018 + .04 * h(2), cx = Math.max(ax0 + .05, Math.min(ax1 - .05, hx0 + (h(3) - .5) * .35)), cy = Math.max(y0 + .06, Math.min(y1 - .06, hy0 + (h(4) - .5) * .45));
      const p = part('sheet'), sp: Pen = { m: h(5) < .5 ? pen.m : smat, c: pen.c, ao: 220 };
      skin(p, boxSoup(cx - w / 2, cy - hh / 2, z - .008, cx + w / 2, cy + hh / 2, z, sp, .85), null, .18 + w * hh * 40);
      const f = finish(p, TAG_SPLINT | TAG_CORE | TAG_METAL); if (f) out.push(f);
    }
  }
}
/** a leaf made of bars, or a frame that has lost its glass: buckles at the impact point, snaps at high impulse */
function open(j: LeafJob, x0: number, x1: number, id: number, out: Frag[], areal: number, leafOver: number) {
  const g = j.g, inX = (t: number) => { const o = t * 3 * S, c = (g.v[o] + g.v[o + S] + g.v[o + 2 * S]) / 3; return c >= x0 && c <= x1; }, R = bars(j, .038), L = R.bars.filter(r => { const c = r.up ? (r.c0 + r.c1) / 2 : (r.t0 + r.t1) / 2; return c >= x0 && c <= x1; }); const isBar = new Set<number>(); { for (let t = 0; t < g.m.length; t++) { if (!g.q[t]) continue; const i = t * 3 * S; if (g.v[i + 5] > .97) { isBar.add(t); isBar.add(t + 1); } } }
  const all = soupOf(g, inX); if (!all.n) return; const { mn, mx } = all.box(), W = mx[0] - mn[0], H = mx[1] - mn[1], s = Math.sign(j.blow.dir[2]) || -1, k = Math.min(1.2, .25 + leafOver * .12), sd = j.seed + id * 13, B = new Bend(); B.seed = sd; const hx = Math.max(mn[0], Math.min(mx[0], j.blow.x)), hy = Math.max(mn[1] + H * .18, Math.min(mx[1] - H * .18, j.blow.y)); B.dents.push({ x: hx, y: hy, rx: Math.max(.26, W * .42), ry: Math.max(.32, H * .32), h: s * .24 * k * Math.min(1.4, W) }); B.folds.push({ p: [hx, hy], e: [1, 0], a: s * (.32 + .55 * r3(id, 1, sd)) * k, r: .18 }); if (W > 1.1) B.folds.push({ p: [hx, hy], e: [0, -1], a: s * -.55 * k * r3(id, 2, sd), r: .18 });
  const deep = soupOf(g, t => inX(t) && (j.fam !== 'alu' || !isBar.has(t)));
  if (leafOver >= 2.6 && H > 1.3 && j.fam !== 'alu') {
    const cutY = Math.max(mn[1] + .35, Math.min(mx[1] - .35, hy));
    for (const side of [1, -1]) {
      const sub = clip(facet(deep, .22, 6000), basis([0, side, 0]), side * cutY, null); if (!sub?.n) continue;
      const p = part(j.fam === 'wood' ? 'plank' : 'sheet'); skin(p, sub, B, Math.max(2, areal * W * H * .5), W > 1.2 ? 2 : 1, 1);
      const f = finish(p, (j.fam === 'wood' ? 0 : TAG_METAL) | TAG_CORE); if (f) out.push(f);
    }
    return;
  }
  const p = part(j.fam === 'wood' ? 'plank' : 'sheet'), nx = W > 1.2 ? 2 : 1; if (j.fam === 'alu') for (const [i, r] of L.entries()) profile(p, r, B, kg(j, r), r.t0, r.t1, sd + i); const hull = p.hull.length; const body = facet(deep, .22, 7000); if (body.n) { skin(p, body, B, Math.max(2, areal * W * H - p.m), nx, 2); if (hull) p.hull.length = hull; } const f = finish(p, (j.fam === 'wood' ? 0 : TAG_METAL) | TAG_CORE); if (f) out.push(f);
}
/** roller shutter: the lower part is torn out of its guides, the upper part stays hanging from the drum */
function roll(j: LeafJob, x0: number, x1: number, y0: number, y1: number, z: number, pen: Pen, deco: Soup, out: Frag[], kept: MB) {
  const s = Math.sign(j.blow.dir[2]) || -1, W = x1 - x0, H = y1 - y0, sd = j.seed, k = Math.min(1.25, .32 + j.over * .11), rag = (x: number, q: number) => (vn3(x * 2.3, q, 0, sd) * .5 + vn3(x * 9, q, 0, sd + 3) * .22) * .22; const hang = H > 1.8 && j.blow.y < y0 + H * .75; const yt = hang ? Math.max(y0 + H * .45, Math.min(y0 + H * .82, Math.max(j.blow.y + .45, y0 + H * (.58 + .1 * r3(1, 1, sd))))) : y1;
  const plate = (b: MB, a: number, c: number, lo: (x: number) => number, hi: (x: number) => number, B: Bend, hull: number[][] | null) => { const nx = Math.max(3, Math.round((c - a) / .14)), G: { p: P3; n: P3; x: number; y: number }[][] = [], ny = Math.max(3, Math.round((hi((a + c) / 2) - lo((a + c) / 2)) / .13)); for (let i = 0; i <= nx; i++) { const x = a + (c - a) * i / nx, l = lo(x), h = hi(x); G.push(Array.from({ length: ny + 1 }, (_, t) => { const y = l + (h - l) * t / ny, P = [0, 0, 0], N = [0, 0, 1]; B.at(x, y, z, N, P); return { p: P, n: N, x, y }; })); } b.m = pen.m; b.ao = pen.ao; for (const side of [1, -1]) { const v = side > 0 ? 1 : .72; b.cr = pen.c[0] * v; b.cg = pen.c[1] * v; b.cb = pen.c[2] * v; const T = side > 0 ? .002 : -.002, I = G.map(q => q.map(e => b.v(e.p[0] + e.n[0] * T, e.p[1] + e.n[1] * T, e.p[2] + e.n[2] * T, e.n[0] * side, e.n[1] * side, e.n[2] * side, e.x, -e.y))); for (let i = 0; i < nx; i++) for (let t = 0; t < ny; t++) side > 0 ? (b.t(I[i][t], I[i + 1][t], I[i + 1][t + 1]), b.t(I[i][t], I[i + 1][t + 1], I[i][t + 1])) : (b.t(I[i][t], I[i + 1][t + 1], I[i + 1][t]), b.t(I[i][t], I[i][t + 1], I[i + 1][t + 1])); } if (hull) { const cx = c - a > 1.1 ? 3 : 2; for (let q = 0; q < cx; q++) for (const [t0, t1] of ny > 7 ? [[0, ny >> 1], [ny >> 1, ny]] : [[0, ny]]) { const h: number[] = []; for (let i = Math.floor(nx * q / cx); i <= Math.ceil(nx * (q + 1) / cx); i++) for (let t = t0; t <= t1; t++) { const e = G[i][t]; h.push(e.p[0] + e.n[0] * .012, e.p[1] + e.n[1] * .012, e.p[2] + e.n[2] * .012, e.p[0] - e.n[0] * .012, e.p[1] - e.n[1] * .012, e.p[2] - e.n[2] * .012); } hull.push(h); } } let sx = 0, sy = 0, sz = 0, n = 0; for (const q of G) for (const e of q) { sx += e.p[0]; sy += e.p[1]; sz += e.p[2]; n++; } return [sx / n, sy / n, sz / n]; };
  const hx = Math.max(x0 + W * .15, Math.min(x1 - W * .15, j.blow.x)), hy = Math.max(y0 + .35, Math.min(yt - .25, j.blow.y)), xs = W > 2.2 || j.over > 2.6 && W > 1.3 ? [x0, hx + (r3(2, 1, sd) - .5) * .35, x1] : [x0, x1];
  for (let i = 0; i + 1 < xs.length; i++) { const a = xs[i], c = xs[i + 1], B = new Bend(), p = part('sheet'); B.seed = sd + i; B.wave = [.05 * k, .32]; B.dents.push({ x: Math.max(a, Math.min(c, hx)), y: hy, rx: Math.max(.4, (c - a) * .42), ry: .58, h: s * .52 * k }); B.folds.push({ p: [(a + c) / 2, hy], e: [1, 0], a: s * (r3(i, 4, sd) - .35) * 1.35 * k, r: .28 }); const w = c - a, com = plate(p.b, a + (i ? 0 : .02), c - (i + 2 === xs.length ? .02 : 0), x => y0 + (i ? .02 : 0) + 0 * x, x => (hang ? yt + rag(x, 1) - .015 : y1), B, p.hull); weigh(p, 11 * w * (yt - y0), com); const D = clip(deco, basis([1, 0, 0]), c, null), E = D && clip(D, basis([-1, 0, 0]), -a, null); if (E?.n) emit(p.b, B.soup(facet(E.clone(), .2, 900)), [0, 0, 0]); const f = finish(p, TAG_METAL | (hx >= a - .2 && hx <= c + .2 ? TAG_CORE : 0)); if (f) out.push(f); }
  if (hang) { const B = new Bend(); B.seed = sd + 9; B.wave = [.038 * k, .48]; B.folds.push({ p: [hx, y1 - (y1 - yt) * .55], e: [-1, 0], a: -s * (.28 + .45 * r3(5, 1, sd)) * k, r: .34 }); kept.ao = 255; plate(kept, x0 + .015, x1 - .015, x => yt + rag(x, 1), () => y1, B, null); }
}

function leaf(j: LeafJob): LeafRaw {
  const list: Frag[] = [], kept = new MB(256), g = j.g, s = soupOf(g, () => true); if (!s.n) return { list, kept, col: { pos: [], idx: [] } }; const { mn, mx } = s.box(), W = mx[0] - mn[0], H = mx[1] - mn[1], F = bars(j, .038).faces, area = F.reduce((a, f) => a + (f.x1 - f.x0) * (f.y1 - f.y0), 0); const n = Math.max(1, j.leafs), big = F.slice().sort((a, b) => (b.x1 - b.x0) * (b.y1 - b.y0) - (a.x1 - a.x0) * (a.y1 - a.y0))[0];
  if (j.fam === 'roll' && big) { const D = soupOf(g, t => g.m[t] !== big.pen.m); roll(j, big.x0, big.x1, Math.min(big.y0, mn[1]), big.y1, big.z, big.pen, D, list, kept); }
  else for (let i = 0; i < n; i++) {
    const a = mn[0] + W * i / n, b = mn[0] + W * (i + 1) / n, mine = (t: number) => { const o = t * 3 * S, c = (g.v[o] + g.v[o + S] + g.v[o + 2 * S]) / 3; return n < 2 || c >= a && c <= b; };
    // Double doors: the leaf struck directly receives full fracture energy; the adjacent leaf is attenuated by distance from the impact
    const dxLeaf = j.blow.x < a ? a - j.blow.x : j.blow.x > b ? j.blow.x - b : 0;
    const leafOver = n < 2 || j.blow.kind === 'explosion' ? j.over : j.over * Math.max(.45, Math.exp(-dxLeaf / Math.max(.35, j.blow.rx + .25)));
    if (area < W * H * .5 || !big) { open(j, n < 2 ? -1e9 : a, n < 2 ? 1e9 : b, i, list, j.fam === 'alu' ? 9 : 17, leafOver); continue; }
    const deco = soupOf(g, mine), Q = F.filter(f => (f.x0 + f.x1) / 2 >= a - .01 && (f.x0 + f.x1) / 2 <= b + .01), base = (Q.length ? Q : F).slice().sort((p, q) => (q.x1 - q.x0) * (q.y1 - q.y0) - (p.x1 - p.x0) * (p.y1 - p.y0))[0], q = deco.box(), zb = Math.min(...Q.filter(f => (f.x1 - f.x0) * (f.y1 - f.y0) > .1).map(f => f.z), base.z);
    const hs = hingeOf(j, q.mn[0], q.mx[0], i, n);
    if (j.fam === 'wood') timber(j, q.mn[0], q.mx[0], Math.max(q.mn[1], base.y0 - .1), q.mx[1], zb, .04, base.pen, deco, i, list, kept, hs, leafOver);
    else { const cut: number[] = []; const w = q.mx[0] - q.mn[0]; if (w > 1.7) cut.push(Math.max(q.mn[0] + .45, Math.min(q.mx[0] - .45, j.blow.x + (r3(i, 3, j.seed) - .5) * .4))); sheet(j, q.mn[0], q.mx[0], q.mn[1], q.mx[1], zb, .03, base.pen, deco, i, list, kept, w > 1.6 ? 15 : 21, cut, hs, leafOver); }
  }
  list.sort((a, b) => b.r - a.r); if (list.length > j.max) list.length = j.max; return { list, kept, col: { pos: [], idx: [] } };
}
export const joinery = (j: LeafJob): LeafRaw => j.what === 'frame' ? frame(j) : leaf(j);
