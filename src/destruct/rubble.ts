// What lies between and around the big pieces of a fallen building (worker): the mound of fines as a height field with a natural slope,
// loose bricks, lumps, bars, boards and pipes on it and at its foot, and the pieces that jump out of the dust while it falls.
import { packMeshes, type PackedMesh } from '../gfx/pack';
import { cookMesh, type Cooked } from '../phys/cook';
import { PS } from '../core/types';
import { MB, cvxBox, cvxClip, cvxMesh, r3, support3, tube, vn3, type Cvx, type P3 } from './geom';
import { first } from './mats';
import type { Frag, Kit } from './wallgeo';

type Q = [number, number, number, number];
export const qAxis = (x: number, y: number, z: number, a: number): Q => { const s = Math.sin(a / 2); return [x * s, y * s, z * s, Math.cos(a / 2)]; };
export const rq = (q: ArrayLike<number>, x: number, y: number, z: number): P3 => { const tx = 2 * (q[1] * z - q[2] * y), ty = 2 * (q[2] * x - q[0] * z), tz = 2 * (q[0] * y - q[1] * x); return [x + q[3] * tx + q[1] * tz - q[2] * ty, y + q[3] * ty + q[2] * tx - q[0] * tz, z + q[3] * tz + q[0] * ty - q[1] * tx]; };
export const PAINT: number[][] = [[.80, .77, .69], [.84, .82, .77], [.62, .70, .60], [.78, .60, .50], [.62, .70, .74], [.82, .74, .55], [.86, .85, .82]];
const CLAY = [[1, .92, .86], [.86, .7, .62], [1.1, 1.02, .92], [.72, .62, .58]];

/** turns the vertices written since `from` and moves them to p */
function place(m: MB, from: number, p: P3, yaw: number, pitch: number, roll: number) {
  const q1 = qAxis(0, 1, 0, yaw), q2 = qAxis(1, 0, 0, pitch), q3 = qAxis(0, 0, 1, roll); const turn = (x: number, y: number, z: number) => { let v = rq(q3, x, y, z); v = rq(q2, v[0], v[1], v[2]); return rq(q1, v[0], v[1], v[2]); };
  for (let i = from; i < m.n; i++) { const o = i * 3, v = turn(m.pos[o], m.pos[o + 1], m.pos[o + 2]), w = turn(m.nrm[o], m.nrm[o + 1], m.nrm[o + 2]); m.pos[o] = v[0] + p[0]; m.pos[o + 1] = v[1] + p[1]; m.pos[o + 2] = v[2] + p[2]; m.nrm[o] = w[0]; m.nrm[o + 1] = w[1]; m.nrm[o + 2] = w[2]; }
}
/** box with knocked-off corners around the origin */
function lump(m: MB, hx: number, hy: number, hz: number, mat: number, tint: number[], rough: number, v: (a: number) => number) {
  let q: Cvx | null = cvxBox(-hx, -hy, -hz, hx, hy, hz); for (let k = 0; k < rough && q; k++) { const n = [v(k * 3 + 20) - .5, v(k * 3 + 21) - .5, v(k * 3 + 22) - .5], l = Math.hypot(n[0], n[1], n[2]) || 1; q = cvxClip(q, n.map(a => a / l), (Math.abs(n[0]) * hx + Math.abs(n[1]) * hy + Math.abs(n[2]) * hz) / l * (.55 + .25 * v(k + 40)), 1) ?? q; }
  if (!q) return; m.m = mat; m.tint(tint); cvxMesh(m, q, [0, 0, 0], () => { }, [v(50) * 3, v(51) * 3]);
}

export interface HeapIn { list: Frag[]; /** final poses, 7 per piece */ end: Float32Array; seed: number; K: Kit; /** paint of the building */ colour: number[]; /** what the heap lies on: ground, remaining floor, neighbour's roof */ base(x: number, z: number): number; /** more triangles to stand on */ floor?: { pos: number[]; idx: number[] } | null }
export interface HeapOut { mound: PackedMesh | null; bits: PackedMesh | null; crumbs: PackedMesh | null; heap: Cooked | null; /** points along the foot of the heap: x, y, z and the way out x, z */ foot: Float32Array }

export async function rubble(j: HeapIn): Promise<HeapOut> {
  const { list, end, seed: sd, K } = j, S8 = sd & 255; let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9, vol = 0;
  list.forEach((f, i) => { const x = end[i * 7], z = end[i * 7 + 2], r = f.r * .8; if (Math.abs(x) > 200 || Math.abs(z) > 200) return; x0 = Math.min(x0, x - r); x1 = Math.max(x1, x + r); z0 = Math.min(z0, z - r); z1 = Math.max(z1, z + r); vol += f.mass / 2000; }); x0 -= 5; z0 -= 5; x1 += 5; z1 += 5;
  const c = Math.max(.42, Math.sqrt((x1 - x0) * (z1 - z0) / 10000)), nx = Math.ceil((x1 - x0) / c) + 1, nz = Math.ceil((z1 - z0) / c) + 1, N = nx * nz; let H = new Float32Array(N); const g = new Float32Array(N); for (let k = 0; k < nz; k++) for (let i = 0; i < nx; i++) g[k * nx + i] = j.base(x0 + i * c, z0 + k * c);
  // how high the big pieces reach
  list.forEach((p, i) => { const q = end.subarray(i * 7 + 3, i * 7 + 7), b = p.b, X = end[i * 7], Y = end[i * 7 + 1], Z = end[i * 7 + 2], I = b.idx, V = b.pos;
    for (let t = 0; t < b.ni; t += 3) { const a = I[t] * 3, d = I[t + 1] * 3, e = I[t + 2] * 3, l = Math.max(Math.abs(V[a] - V[d]), Math.abs(V[a + 1] - V[d + 1]), Math.abs(V[a + 2] - V[d + 2]), Math.abs(V[a] - V[e]), Math.abs(V[a + 1] - V[e + 1]), Math.abs(V[a + 2] - V[e + 2])), n = l < c * .8 ? 0 : Math.min(14, Math.ceil(l / c)); if (!n && t % 9) continue;
      for (let r = 0; r <= n; r++) for (let s = 0; s + r <= n; s++) { const u = n ? r / n : 0, w = n ? s / n : 0, o = 1 - u - w, v = rq(q, V[a] * o + V[d] * u + V[e] * w, V[a + 1] * o + V[d + 1] * u + V[e + 1] * w, V[a + 2] * o + V[d + 2] * u + V[e + 2] * w), gx = Math.round((X + v[0] - x0) / c), gz = Math.round((Z + v[2] - z0) / c); if (gx < 0 || gz < 0 || gx >= nx || gz >= nz) continue; const k = gz * nx + gx, h = Y + v[1] - g[k]; if (h > H[k]) H[k] = h; } } });
  const raw = H.slice(), R = Math.max(1, Math.round(1.1 / c)); const blur = () => { const o = new Float32Array(N); for (let k = 0; k < nz; k++) for (let i = 0; i < nx; i++) { const q = k * nx + i; let s = 0, n = 0; for (let a = -R; a <= R; a++) for (let b = -R; b <= R; b++) { const u = i + b, w = k + a; if (u < 0 || w < 0 || u >= nx || w >= nz) { n++; continue; } const e = w * nx + u; if (Math.abs(g[e] - g[q]) > .8) continue; s += H[e]; n++; } o[q] = s / Math.max(1, n); } H = o; }; blur(); blur();
  let sum = 0; for (let k = 0; k < N; k++) sum += H[k] * c * c; const fill = Math.min(.74, vol * 1.25 / Math.max(1, sum));
  for (let k = 0; k < nz; k++) for (let i = 0; i < nx; i++) { const q = k * nx + i, x = x0 + i * c, z = z0 + k * c, h = H[q] * fill; H[q] = h < .05 ? 0 : Math.max(0, h + (vn3(x * .55, 1, z * .55, S8) * .3 + vn3(x * 1.7, 2, z * 1.7, S8) * .13) * Math.min(1, h * 1.4)); }
  const sl = Math.tan(.64) * c; for (let it = 0; it < 30; it++) { let ch = false; for (let k = 1; k + 1 < nz; k++) for (let i = 1; i + 1 < nx; i++) { const q = k * nx + i; if (H[q] <= 0) continue; let m = 1e9; for (const e of [q - 1, q + 1, q - nx, q + nx]) m = Math.min(m, g[e] + H[e]); m = Math.max(0, m + sl - g[q]); if (H[q] > m) { H[q] = m; ch = true; } } if (!ch) break; }
  const at = (x: number, z: number) => { const u = Math.max(0, Math.min(nx - 1.001, (x - x0) / c)), v = Math.max(0, Math.min(nz - 1.001, (z - z0) / c)), i = u | 0, k = v | 0, f = u - i, e = v - k, q = k * nx + i; const l = (A: Float32Array) => (A[q] * (1 - f) + A[q + 1] * f) * (1 - e) + (A[q + nx] * (1 - f) + A[q + nx + 1] * f) * e; return Math.abs(g[q] - g[q + 1]) + Math.abs(g[q] - g[q + nx]) > 1.2 ? [H[q], g[q], 0] : [l(H), l(g), 1]; };
  // ---- the mound
  const col = j.colour, mix = (a: number[], t: number) => a.map((v, i) => v * (1 - t) + col[i] * t), b = new MB(N), id = new Int32Array(N).fill(-1); b.m = first('dx_rubble', 'gravel');
  for (let k = 1; k + 1 < nz; k++) for (let i = 1; i + 1 < nx; i++) {
    let on = false; for (let a = -1; a <= 1 && !on; a++) for (let e = -1; e <= 1; e++) if (H[(k + e) * nx + i + a] > .02) { on = true; break; } if (!on) continue;
    const q = k * nx + i, h = H[q], A = (e: number) => Math.abs(g[e] - g[q]) > .8 ? g[q] + h : g[e] + H[e], gx = (A(q + 1) - A(q - 1)) / (2 * c), gz = (A(q + nx) - A(q - nx)) / (2 * c), l = Math.hypot(gx, 1, gz), x = x0 + i * c, z = z0 + k * c, dn = vn3(x * .33, 5, z * .33, S8), dm = vn3(x * 1.3, 7, z * 1.3, S8);
    b.tint(mix(dn > .12 ? [.95, .85, .76] : dn < -.2 ? [.93, .92, .88] : [.84, .81, .76], .16), .9 + .2 * dm); b.light(0, 0, 1); b.ao = 255 * Math.max(.42, 1 - Math.max(0, raw[q] - h) * .32); id[q] = b.v(x + (r3(i, k, sd) - .5) * c * (h > .1 ? .5 : .8), g[q] + (h > .02 ? h : -.03 - .08 * r3(i, k, sd + 2)), z + (r3(k, i, sd) - .5) * c * (h > .1 ? .5 : .8), -gx / l, 1 / l, -gz / l, x, z);
  }
  const steep = (a: number, e: number) => Math.abs(g[a] + H[a] - g[e] - H[e]) > c * 2.4; const tri = (a: number, e: number, f: number) => { if (steep(a, e) || steep(e, f) || steep(a, f)) return; b.t(id[a], id[e], id[f]); };
  for (let k = 1; k + 2 < nz; k++) for (let i = 1; i + 2 < nx; i++) { const a = k * nx + i, d = a + 1, e = a + nx + 1, f = a + nx; if (id[a] < 0 || id[d] < 0 || id[e] < 0 || id[f] < 0) continue; if (Math.abs(H[a] - H[e]) < Math.abs(H[d] - H[f])) { tri(a, f, e); tri(a, e, d); } else { tri(a, f, d); tri(d, f, e); } }
  const mound = b.ni ? packMeshes(b.meshes()) : null; let heap: Cooked | null = null; { const P: number[] = Array.from(b.pos.subarray(0, b.n * 3)), I: number[] = Array.from(b.idx.subarray(0, b.ni)); if (j.floor) { const o = P.length / 3; for (const v of j.floor.pos) P.push(v); for (const i of j.floor.idx) I.push(i + o); } if (I.length) heap = await cookMesh(new Float32Array(P), new Uint32Array(I), { surface: PS.gravel ?? PS.concrete, fast: true }); }
  // ---- loose things on top and around the foot
  const big = new MB(4096), small = new MB(4096), A = (x1 - x0) * (z1 - z0), want = Math.min(1700, Math.round(A * 2.6)); for (const m of [big, small]) { m.light(0, 0, 1); m.ao = 235; }
  for (let i = 0, n = 0; i < want && n < want * 5; n++) {
    const x = x0 + (x1 - x0) * r3(n, 1, sd + 90), z = z0 + (z1 - z0) * r3(n, 2, sd + 90), [h, y, ok] = at(x, z); if (!ok) continue; let far = 0; if (h < .05) { far = 9; for (const r of [1.2, 2.6, 4.6]) { for (let a = 0; a < 6 && far > 8; a++) { const q = at(x + Math.cos(a + r) * r, z + Math.sin(a + r) * r); if (q[0] > .1 && Math.abs(q[1] - y) < 1) far = r; } if (far < 9) break; } if (far > 8 || r3(n, 3, sd) > (far < 2 ? .85 : far < 3 ? .34 : .11)) continue; } i++;
    const u = r3(n, 4, sd), v = (a: number) => r3(n, a, sd + 91), s = v(5) * (far > 2 ? .6 : 1), Y = (m: MB, f: number, up: number, tilt: number) => place(m, f, [x, y + h + up, z], v(6) * 6.28, (v(7) - .5) * tilt, (v(8) - .5) * tilt);
    const put = (m: MB, hx: number, hy: number, hz: number, mat: number, tint: number[], rough: number) => { const f = m.n; lump(m, hx, hy, hz, mat, tint, rough, v); Y(m, f, hy * .5, 1.1); };
    if (u < .44) put(small, .12 * (s > .5 ? 1 : .5 + s * .5), .045, .06, K.clay, CLAY[Math.floor(v(9) * 3.99)], s > .5 ? 1 : 2);
    else if (u < .68) { const e = .05 + .24 * s ** 2.4; put(e > .13 ? big : small, e, e * (.5 + .4 * v(10)), e * (.6 + .5 * v(11)), K.conc, [.66, .64, .6], 4); }
    else if (u < .82) { const e = .07 + .2 * s * s; put(e > .16 ? big : small, e, .011, e * (.5 + .5 * v(10)), first('plaster_fine', 'dx_gypsum'), v(12) > .5 ? col : PAINT[Math.floor(v(13) * 6.99)], 3); }
    else if (u < .90) { const f = big.n, L = .35 + 1.2 * s; big.m = K.rebar; big.tint([.7, .5, .4]); tube(big, [[-L / 2, 0, 0], [-L * .2, (v(14) - .3) * .3, (v(15) - .5) * .35], [L * .15, (v(16) - .2) * .35, (v(17) - .5) * .4], [L / 2, (v(18) - .1) * .5, (v(19) - .5) * .7]], .007, 4, false); Y(big, f, .03, .5); }
    else if (u < .965) { const L = .25 + .55 * s; put(big, L, .012 + .02 * v(10), .03 + .07 * v(11), first('wood_planks_weathered', 'plywood'), [.8, .7, .58], 1); }
    else { const f = big.n, L = .3 + .8 * s; big.m = first('plastic_white', 'plaster_fine'); big.tint([.72, .71, .67]); tube(big, [[-L / 2, 0, 0], [L / 2, 0, 0]], .025 + .03 * v(10), 7, true); Y(big, f, .04, .7); }
  }
  const foot: number[] = []; for (let k = 1; k + 1 < nz; k++) for (let i = 1; i + 1 < nx; i++) { const q = k * nx + i; if (H[q] < .02) continue; const a = H[q - 1] - H[q + 1], e = H[q - nx] - H[q + nx]; if (H[q - 1] > .02 && H[q + 1] > .02 && H[q - nx] > .02 && H[q + nx] > .02) continue; const l = Math.hypot(a, e) || 1, x = x0 + i * c, z = z0 + k * c; let ok = true; for (let n = 0; n < foot.length; n += 5) if (Math.hypot(foot[n] - x, foot[n + 2] - z) < 1.5) { ok = false; break; } if (ok) foot.push(x, g[q], z, a / l, e / l); }
  return { mound, heap, foot: new Float32Array(foot), bits: big.ni ? packMeshes(big.meshes()) : null, crumbs: small.ni ? packMeshes(small.meshes()) : null };
}

/** pieces that are thrown out of a storey while it is crushed. at(k) = place on the façade, n = outward */
export function spill(n: number, seed: number, K: Kit, colour: number[], speed: number, at: (k: number) => { p: P3; n: number[] } | null): { list: Frag[]; vel: Float32Array } {
  const list: Frag[] = [], vel: number[] = []; for (let k = 0; k < n; k++) {
    const w = at(k); if (!w) continue; const v = (a: number) => r3(k, a, seed), b = new MB(48), u = v(1), s = v(2); b.light(0, 0, .9); let m = 1, kind: Frag['kind'] = 'brick' as any;
    if (u < .6) { const two = v(3) > .5; lump(b, two ? .125 : .12 * (.55 + .45 * s), two ? .10 : .045, .06, K.clay, CLAY[Math.floor(v(9) * 3.99)], two ? 2 : 1, v); m = two ? 9 : 3; } else if (u < .85) { const e = .09 + .2 * s * s; lump(b, e, e * .7, e * .8, K.conc, [.66, .64, .6], 5, v); m = e * e * e * 8 * .5 * 2300; kind = 'chunk' as any; } else { const e = .12 + .2 * s; lump(b, e, .012, e * .7, first('plaster_fine', 'dx_gypsum'), colour, 3, v); m = e * e * .7 * 4 * .024 * 1700; kind = 'plate' as any; }
    if (!b.ni) continue; const pts = support3(b.pos.subarray(0, b.n * 3)); let r = 0; for (let i = 0; i < pts.length; i += 3) r = Math.max(r, Math.hypot(pts[i], pts[i + 1], pts[i + 2])); list.push({ com: w.p, pts, mass: m, r, kind, vol: m / 2000, b } as Frag); const o = 1 + (1.2 + 4.2 * v(4)) * speed, t = (v(5) - .5) * 2.4; vel.push(w.n[0] * o - w.n[1] * t, -.5 - 2.5 * speed + 3.2 * v(6), w.n[1] * o + w.n[0] * t);
  }
  return { list, vel: new Float32Array(vel) };
}
