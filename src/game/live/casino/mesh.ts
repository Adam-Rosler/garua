// Building blocks of the casino hall: every solid goes into one list, gets its lamp light worked out at every corner and becomes one mesh.
import type { MeshData } from '../../../gfx/pack';
import { lathe, put, rod } from '../../dressing';
import { slab } from '../sabor/models';

export type V = number[];
/** something that keeps lamp light away: centre and half sizes */
export type Block = [number, number, number, number, number, number];
export interface HallLamp { p: V; /** candela */ cd: number; c: V; range: number; /** half angles of a downlight */ cone?: [number, number]; radius?: number; /** share of its light that goes upwards */ up?: number; shadow?: boolean; /** only in the baked light */ bakedOnly?: boolean; /** only as a real lamp */ liveOnly?: boolean }

/** lux of a baked share of 1 (world/interiors/bake.ts) */
export const LUX1 = 240;
/** part of the direct light that is left to the real lamps: highlights and moving shadows */
export const LIVE = .5, UP = .5;

/** plain block with texture in metres, twelve faces: for thin strips whose edges nobody sees */
function cube(h: V, at: V, mat: number): MeshData {
  const pos: number[] = [], nrm: number[] = [], uv: number[] = [], idx: number[] = [];
  for (const a of [0, 1, 2]) for (const s of [-1, 1]) { const u = (a + 1) % 3, v = (a + 2) % 3, o = pos.length / 3, tu = a === 0 ? 2 : 0, tv = a === 1 ? 2 : 1; for (const [i, j] of s > 0 ? [[-1, -1], [1, -1], [1, 1], [-1, 1]] : [[-1, -1], [-1, 1], [1, 1], [1, -1]]) { const p = [0, 0, 0], n = [0, 0, 0]; p[a] = at[a] + s * h[a]; p[u] = at[u] + i * h[u]; p[v] = at[v] + j * h[v]; n[a] = s; pos.push(...p); nrm.push(...n); uv.push(p[tu], p[tv]); } idx.push(o, o + 1, o + 2, o, o + 2, o + 3); }
  return { pos: new Float32Array(pos), nrm: new Float32Array(nrm), uv: new Float32Array(uv), idx: new Uint32Array(idx), mat };
}

/** how much light reaches a corner of folded cloth, by piece: deep folds stay dark */
const shade = new WeakMap<MeshData, number[]>();

export class Solids {
  /** pieces from here on are small dressing without a shadow of their own */ quiet = false; readonly still = new Set<MeshData>();
  list: MeshData[] = [];
  add(...m: MeshData[]) { this.list.push(...m); if (this.quiet) for (const q of m) this.still.add(q); return this; }
  /** chamfered block, `at` is its centre */
  slab(h: V, at: V, mat: number, b = .006) { return this.add(b < .0051 ? cube(h, at, mat) : slab(h, at, mat, b)); }
  /** from corner to corner */
  block(a: V, b: V, mat: number, c = .006) { return this.slab(a.map((v, i) => Math.abs(b[i] - v) / 2), a.map((v, i) => (v + b[i]) / 2), mat, c); }
  /** flat face from corner o along U and V, seen from the side U × V; texture in metres */
  face(o: V, U: V, W: V, mat: number, turn = false) {
    const n = [U[1] * W[2] - U[2] * W[1], U[2] * W[0] - U[0] * W[2], U[0] * W[1] - U[1] * W[0]], l = Math.hypot(...n), lu = Math.hypot(...U), lw = Math.hypot(...W);
    const P = [[0, 0], [1, 0], [1, 1], [0, 1]];
    return this.add({ pos: new Float32Array(P.flatMap(([a, b]) => o.map((v, i) => v + U[i] * a + W[i] * b))), nrm: new Float32Array(P.flatMap(() => n.map(v => v / l))), uv: new Float32Array(P.flatMap(([a, b]) => turn ? [b * lw, a * lu] : [a * lu, b * lw])), idx: new Uint32Array([0, 1, 2, 0, 2, 3]), mat });
  }
  /** upright prism over an outline of [x, z], counted so that the area is on the left when seen from above */
  prism(poly: V[], y0: number, y1: number, top: number, side = top, at: V = [0, 0, 0], yaw = 0) {
    const n = poly.length, cx = poly.reduce((s, p) => s + p[0], 0) / n, cz = poly.reduce((s, p) => s + p[1], 0) / n;
    const pos = [cx, y1, cz, ...poly.flatMap(p => [p[0], y1, p[1]])], idx: number[] = [];
    for (let i = 0; i < n; i++) idx.push(0, 1 + (i + 1) % n, 1 + i);
    let area = 0; for (let i = 0; i < n; i++) { const a = poly[i], b = poly[(i + 1) % n]; area += a[0] * b[1] - b[0] * a[1]; }
    if (area < 0) for (let i = 0; i < idx.length; i += 3) [idx[i + 1], idx[i + 2]] = [idx[i + 2], idx[i + 1]];
    this.add(put({ pos: new Float32Array(pos), nrm: new Float32Array(pos.length).map((_, i) => i % 3 === 1 ? 1 : 0), uv: new Float32Array(Array.from({ length: n + 1 }, (_, i) => [pos[i * 3], pos[i * 3 + 2]]).flat()), idx: new Uint32Array(idx), mat: top }, at, yaw));
    if (y1 - y0 < .002) return this;
    const sp: number[] = [], sn: number[] = [], su: number[] = [], si: number[] = [];
    for (let i = 0; i < n; i++) { let a = poly[i], b = poly[(i + 1) % n]; if (area > 0) [a, b] = [b, a]; const d = [b[0] - a[0], b[1] - a[1]], l = Math.hypot(d[0], d[1]) || 1, o = sp.length / 3; for (const [q, y, u] of [[a, y0, 0], [b, y0, l], [b, y1, l], [a, y1, 0]] as [V, number, number][]) { sp.push(q[0], y, q[1]); sn.push(-d[1] / l, 0, d[0] / l); su.push(u, y); } si.push(o, o + 1, o + 2, o, o + 2, o + 3); }
    return this.add(put({ pos: new Float32Array(sp), nrm: new Float32Array(sn), uv: new Float32Array(su), idx: new Uint32Array(si), mat: side }, at, yaw));
  }
  lathe(prof: [number, number][], seg: number, mat: number, at: V, yaw = 0, pitch = 0) { return this.add(put(lathe(prof, seg, mat), at, yaw, pitch)); }
  rod(a: V, b: V, r: number, mat: number, seg = 8) { return this.add(rod(a, b, r, mat, seg)); }
  /** pipe along a line of points */
  pipe(P: V[], r: number, mat: number, seg = 8) { for (let i = 0; i + 1 < P.length; i++) this.rod(P[i], P[i + 1], r, mat, seg); return this; }
  ball(at: V, r: number, mat: number, seg = 7) { return this.lathe(Array.from({ length: 5 }, (_, i) => { const a = i / 4 * Math.PI; return [Math.max(.0004, Math.sin(a) * r), -Math.cos(a) * r] as [number, number]; }), seg, mat, at); }
  /** a hanging of cloth between two places of a wall (centre line o + U·s, folds along N): every fold has its own depth, gathered at the top and opening towards the hem */
  drape(o: V, U: V, N: V, h: number, mat: number, rnd: () => number) {
    const w = Math.hypot(...U), folds = Math.max(3, Math.round(w / .115)), cols = folds * 8, rows = 9, deep = Array.from({ length: folds + 1 }, () => .35 + .65 * rnd()), lean = Array.from({ length: folds + 1 }, () => (rnd() - .5) * .5), W: V[][] = [], dark: number[] = [], pos: number[] = [], nrm: number[] = [], uv: number[] = [], idx: number[] = [];
    for (let j = 0; j <= rows; j++) { const t = j / rows, y = h * t, open = .55 + .45 * (1 - t); W.push(Array.from({ length: cols + 1 }, (_, i) => { const k = i / 8, a = Math.min(folds, Math.floor(k)), q = k - a, d = deep[a] * (.5 - .5 * Math.cos(q * 2 * Math.PI)) * open, s = i / cols + (lean[a] * Math.sin(q * 2 * Math.PI) * .35 + Math.sin(t * 5 + a * 1.7) * .06 * (1 - t)) / folds; dark.push(.22 + .78 * d / open); return [0, 1, 2].map(c => o[c] + U[c] * Math.max(0, Math.min(1, s)) + N[c] * (.02 + d * .13) + (c === 1 ? y : 0)); })); }
    for (let j = 0; j <= rows; j++) for (let i = 0; i <= cols; i++) { const p = W[j][i], a = W[j][Math.max(0, i - 1)], b = W[j][Math.min(cols, i + 1)], c = W[Math.max(0, j - 1)][i], d = W[Math.min(rows, j + 1)][i], x = b.map((v, q) => v - a[q]), y = d.map((v, q) => v - c[q]); let n = [x[1] * y[2] - x[2] * y[1], x[2] * y[0] - x[0] * y[2], x[0] * y[1] - x[1] * y[0]]; const l = Math.hypot(...n) || 1, s = n[0] * N[0] + n[1] * N[1] + n[2] * N[2] < 0 ? -1 : 1; n = n.map(v => v / l * s); pos.push(...p); nrm.push(...n); uv.push(i / cols * w * 1.8, h * j / rows); }
    const turn = (U[1] * 0 - U[2]) * N[0] + U[0] * N[2] < 0; for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) { const a = j * (cols + 1) + i, b = a + 1, c = b + cols + 1, d = a + cols + 1; if (turn) idx.push(a, c, b, a, d, c); else idx.push(a, b, c, a, c, d); }
    const m: MeshData = { pos: new Float32Array(pos), nrm: new Float32Array(nrm), uv: new Float32Array(uv), idx: new Uint32Array(idx), mat }; shade.set(m, dark); return this.add(m);
  }
  /** the same pieces again, turned and moved */
  again(from: number, to: number, at: V, yaw = 0) { for (const m of this.list.slice(from, to)) this.add(put({ ...m, pos: m.pos.slice(), nrm: (m.nrm as Float32Array).slice(), uv: m.uv, idx: m.idx }, at, yaw)); return this; }
}

/** splits long edges in half until none is longer than `max`: baked light needs corners to live on. An edge shared by two faces is split alike on both */
export function refine(m: MeshData, max: number): MeshData {
  let pos = Array.from(m.pos), nrm = Array.from(m.nrm as Float32Array), uv = Array.from(m.uv), idx = Array.from(m.idx), some = false;
  for (let round = 0; round < 7; round++) {
    const mid = new Map<number, number>(), out: number[] = []; let cut = false;
    const long = (a: number, b: number) => (pos[a * 3] - pos[b * 3]) ** 2 + (pos[a * 3 + 1] - pos[b * 3 + 1]) ** 2 + (pos[a * 3 + 2] - pos[b * 3 + 2]) ** 2 > max * max;
    const half = (a: number, b: number) => { const k = Math.min(a, b) * 1048576 + Math.max(a, b); let i = mid.get(k); if (i === undefined) { i = pos.length / 3; for (let q = 0; q < 3; q++) pos.push((pos[a * 3 + q] + pos[b * 3 + q]) / 2); const n = [0, 1, 2].map(q => nrm[a * 3 + q] + nrm[b * 3 + q]), l = Math.hypot(...n) || 1; nrm.push(...n.map(v => v / l)); uv.push((uv[a * 2] + uv[b * 2]) / 2, (uv[a * 2 + 1] + uv[b * 2 + 1]) / 2); mid.set(k, i); } return i; };
    for (let t = 0; t < idx.length; t += 3) {
      let a = idx[t], b = idx[t + 1], c = idx[t + 2]; const L = [long(a, b), long(b, c), long(c, a)], n = +L[0] + +L[1] + +L[2];
      if (!n) { out.push(a, b, c); continue; } cut = some = true;
      if (n === 3) { const x = half(a, b), y = half(b, c), z = half(c, a); out.push(a, x, z, x, b, y, z, y, c, x, y, z); continue; }
      // turn the triangle so that a–b is the split edge (one) or the whole one (two)
      const s = n === 1 ? L.indexOf(true) : L.indexOf(false); if (s === 1) [a, b, c] = [b, c, a]; else if (s === 2) [a, b, c] = [c, a, b];
      if (n === 1) { const x = half(a, b); out.push(a, x, c, x, b, c); } else { const y = half(b, c), z = half(c, a); out.push(a, b, y, a, y, z, z, y, c); }
    }
    idx = out; if (!cut) break;
  }
  return some ? { ...m, pos: new Float32Array(pos), nrm: new Float32Array(nrm), uv: new Float32Array(uv), idx: new Uint32Array(idx) } : m;
}

/** does something stand between p and p + d? */
export function hidden(B: Block[], x: number, y: number, z: number, dx: number, dy: number, dz: number, end = .995): boolean {
  const ix = 1 / (dx || 1e-9), iy = 1 / (dy || 1e-9), iz = 1 / (dz || 1e-9);
  for (const b of B) {
    let a = (b[0] - b[3] - x) * ix, c = (b[0] + b[3] - x) * ix, t0 = Math.min(a, c), t1 = Math.max(a, c);
    a = (b[1] - b[4] - y) * iy; c = (b[1] + b[4] - y) * iy; t0 = Math.max(t0, Math.min(a, c)); t1 = Math.min(t1, Math.max(a, c)); if (t0 >= t1) continue;
    a = (b[2] - b[5] - z) * iz; c = (b[2] + b[5] - z) * iz; t0 = Math.max(t0, Math.min(a, c), .004); t1 = Math.min(t1, Math.max(a, c), end); if (t0 < t1) return true;
  }
  return false;
}
/** direct lux at a point; without a normal: what a person standing there catches from all sides */
export function lux(L: HallLamp[], B: Block[], x: number, y: number, z: number, n: V | null): number {
  let e = 0;
  for (const l of L) {
    if (l.liveOnly) continue; const dx = l.p[0] - x, dy = l.p[1] - y, dz = l.p[2] - z, r2 = dx * dx + dy * dy + dz * dz + .05, r = Math.sqrt(r2);
    let c = n ? (dx * n[0] + dy * n[1] + dz * n[2]) / r : .42; if (c <= 0) continue;
    if (l.cone) { const a = Math.acos(Math.min(1, dy / r)), t = Math.max(0, Math.min(1, (l.cone[1] - a) / (l.cone[1] - l.cone[0]))); c *= t * t * (3 - 2 * t); if (c <= 0) continue; }
    // a chandelier throws little of its light at the ceiling; a real lamp cannot be told so, and gets only half of its usual part (UP)
    if (l.up !== undefined) c *= (1 - LIVE * UP) / (1 - LIVE) * (dy < 0 ? Math.max(l.up, 1 + dy / r * 2) : 1);
    const v = l.cd * c / r2; if (v < .4 || hidden(B, x, y, z, dx, dy, dz)) continue; e += v;
  }
  return e;
}
const RAYS = [[1, .25, 0], [-1, .25, 0], [0, .25, 1], [0, .25, -1], [.6, .9, .4], [-.6, .9, -.4], [.5, -.6, -.6], [-.5, -.6, .6]];
/** how much of the room a corner sees within 1.6 m: 0 … 1 */
function open(B: Block[], x: number, y: number, z: number, n: V): number { let a = 0, s = 0; for (const r of RAYS) { let d = r; const c = r[0] * n[0] + r[1] * n[1] + r[2] * n[2]; if (c < 0) d = r.map((v, i) => v - 2 * c * n[i]); const w = Math.abs(c) + .15; s += w; if (!hidden(B, x + n[0] * .03, y + n[1] * .03, z + n[2] * .03, d[0] * 1.6, d[1] * 1.6, d[2] * 1.6)) a += w; } return a / s; }
/** for every 2 m of the hall: the blocks a 1.6 m look from there can meet */
function around(B: Block[]): (x: number, y: number, z: number) => Block[] {
  const S = 2, R = 1.75, map = new Map<number, Block[]>();
  return (x, y, z) => { const i = Math.floor(x / S), j = Math.floor(y / S), k = Math.floor(z / S), key = (i + 64) * 16384 + (j + 64) * 128 + k + 64; let L = map.get(key); if (!L) map.set(key, L = B.filter(b => b[0] - b[3] < (i + 1) * S + R && b[0] + b[3] > i * S - R && b[1] - b[4] < (j + 1) * S + R && b[1] + b[4] > j * S - R && b[2] - b[5] < (k + 1) * S + R && b[2] + b[5] > k * S - R)); return L; };
}
export interface Mood { lamps: HallLamp[]; blocks: Block[]; /** light from the walls, by height */ bounce(x: number, y: number, z: number, n: V | null): number }
export const share = (v: number) => Math.min(1, v / LUX1);
/** a sheet of floor or wall shows how the light falls; on beams, rails and rods long steps are enough */
const wide = (m: MeshData) => m.idx.length === 6 && [0, 1, 2].filter(a => { let lo = 1e9, hi = -1e9; for (let i = a; i < m.pos.length; i += 3) { lo = Math.min(lo, m.pos[i]); hi = Math.max(hi, m.pos[i]); } return hi - lo > .9; }).length > 1;
/** all pieces of a list as one mesh with material and light on every corner. `rest` lets the caller breathe between pieces */
export async function bake(list: MeshData[], M: Mood, rest: () => Promise<void> | null, max = .62, slice = () => 12): Promise<MeshData> {
  const R: MeshData[] = [], light: Uint8Array[] = [], close = around(M.blocks); let t = performance.now();
  for (const m0 of list) {
    const m = refine(m0, wide(m0) ? max : 1.3), n = m.pos.length / 3, q = new Uint8Array(n * 4), P = m.pos, N = m.nrm as Float32Array, fold = shade.get(m); R.push(m); light.push(q);
    for (let i = 0; i < n; i++) { const k = i * 3, nn = [N[k], N[k + 1], N[k + 2]], x = P[k] + nn[0] * .012, y = P[k + 1] + nn[1] * .012, z = P[k + 2] + nn[2] * .012; const e = lux(M.lamps, M.blocks, x, y, z, nn) * (1 - LIVE) + M.bounce(x, y, z, nn) * (.25 + .75 * open(close(x, y, z), x, y, z, nn)); q[i * 4 + 1] = Math.round(255 * Math.sqrt(share(e * (fold?.[i] ?? 1)))); q[i * 4 + 2] = 255; if ((i & 31) === 31 && performance.now() - t > slice()) { await rest(); t = performance.now(); } }
    if (performance.now() - t > slice()) { await rest(); t = performance.now(); }
  }
  const nv = R.reduce((s, m) => s + m.pos.length / 3, 0), o = { pos: new Float32Array(nv * 3), nrm: new Float32Array(nv * 3), uv: new Float32Array(nv * 2), mat: new Uint16Array(nv), light: new Uint8Array(nv * 4), idx: new Uint32Array(R.reduce((s, m) => s + m.idx.length, 0)) }; let v = 0, i = 0;
  R.forEach((m, a) => { o.pos.set(m.pos, v * 3); o.nrm.set(m.nrm as Float32Array, v * 3); o.uv.set(m.uv, v * 2); o.mat.fill(m.mat as number, v, v + m.pos.length / 3); o.light.set(light[a], v * 4); for (let k = 0; k < m.idx.length; k++) o.idx[i + k] = m.idx[k] + v; v += m.pos.length / 3; i += m.idx.length; });
  return o;
}
