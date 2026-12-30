// Why a building stands: supports (walls, columns, cores) of every storey, the floor above them in cells, and who carries what.
// Pure arithmetic without the engine, so it can be tested on thousands of plans. Plan frame, kN, metres.
import { boolean, mainAngle, pip, type Ring } from '../world/buildings/poly';
import { r3, vn3 } from './geom';

export const enum K { wall, column, core, inner }
export interface Sup { x: number; z: number; /** share of the load it attracts */ k: number; /** load of the intact building */ init: number; load: number; /** 1 whole … 0 gone */ hp: number; kind: K; /** outer wall it stands in, −1 = inside */ wall: number; s: number; dead: boolean; /** seconds until it gives way, −1 = it holds */ t: number }
export interface Cell { x: number; z: number; a: number; /** floors that rest here */ up: number; si: number[]; sd: number[]; w0: number; near0: number; hang: boolean }
export interface Verdict { kind: 'none' | 'strain' | 'patch' | 'slice' | 'total'; /** highest load / strength */ util: number; /** supports that are overloaded */ over: number[]; /** cells whose floor hangs in the air */ hang: Cell[]; area: number; where: number[] }
const G = 2.5, Q = 9;

export class Storey { sup: Sup[] = []; cells: Cell[] = []; area = 0; span = 4; /** size of a cell */ g = G; dirty = false; }
export class Frame {
  private S: (Storey | null)[]; N: number; /** real frame with columns; otherwise bearing walls */ skeleton: boolean; SF: number; a: number; c: number; s: number;
  constructor(public plan: any, public seed: number) {
    const L = plan.levels, N = this.N = L.length - 1; this.skeleton = N >= 4 || /office|bank|market|mall|hotel|hospital/.test(plan.use ?? plan.rec?.use ?? '') && N > 1; this.SF = this.skeleton ? 2.8 : 2.4; this.a = mainAngle(L[0].rings[0]); this.c = Math.cos(this.a); this.s = Math.sin(this.a); this.S = Array(N).fill(null);
  }
  /** storey, worked out when it is needed for the first time */ at(i: number): Storey { return this.S[i] ??= this.make(i); }
  /** storeys somebody asked for */ *known(): Iterable<[number, Storey]> { for (let i = 0; i < this.N; i++) if (this.S[i]) yield [i, this.S[i]!]; }
  private make(li: number): Storey {
    const S = new Storey(), lv = this.plan.levels[li], R = lv.rings as Ring[], sk = this.skeleton, add = (x: number, z: number, k: number, kind: K, wall = -1, s = 0) => S.sup.push({ x, z, k, init: 0, load: 0, hp: 1, kind, wall, s, dead: false, t: -1 });
    lv.walls.forEach((w: any, wi: number) => { const ux = (w.b[0] - w.a[0]) / w.len, uz = (w.b[1] - w.a[1]) / w.len, n = Math.max(1, Math.round(w.len / 1.25)), op = w.openings as any[], at = (s: number, k: number, kind: K) => add(w.a[0] + ux * s - w.n[0] * w.thick / 2, w.a[1] + uz * s - w.n[1] * w.thick / 2, k, kind, wi, s);
      for (let i = 0; i < n; i++) { const s = (i + .5) * w.len / n; if (op.some(o => s > o.s0 && s < o.s1 && Math.min(o.y1, 2.1) - Math.max(o.y0, .3) > .7)) continue; at(s, sk ? .2 : 1, K.wall); }
      if (sk) { const m = Math.max(1, Math.round(w.len / 5.2)); for (let i = 0; i <= m; i++) { if (i === m && lv.walls.length > 1) continue; let s = Math.min(w.len - .15, Math.max(.15, i * w.len / m)); const o = op.find(q => s > q.s0 - .1 && s < q.s1 + .1); if (o) s = s - o.s0 < o.s1 - s ? Math.max(.1, o.s0 - .18) : Math.min(w.len - .1, o.s1 + .18); at(s, 3, K.column); } } });
    let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (const p of R[0]) { const u = p[0] * this.c + p[1] * this.s, v = -p[0] * this.s + p[1] * this.c; x0 = Math.min(x0, u); x1 = Math.max(x1, u); z0 = Math.min(z0, v); z1 = Math.max(z1, v); } const W = (u: number, v: number) => [u * this.c - v * this.s, u * this.s + v * this.c];
    for (const k of this.plan.cores ?? []) if (k.kind !== 'shaft' && k.from <= li && k.to >= li) add(k.x, k.z, sk ? 6 : 1.6, sk ? K.core : K.inner);
    const A = Math.abs(area(R[0])), step = Math.max(sk ? 5.4 : 3.6, Math.sqrt(A / 70)), nu = Math.max(1, Math.round((x1 - x0) / step)), nv = Math.max(1, Math.round((z1 - z0) / step)); for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const p = W(x0 + (x1 - x0) * (i + .5) / nu, z0 + (z1 - z0) * (j + .5) / nv); if (!pip(p[0], p[1], R)) continue; if (S.sup.some(q => q.kind !== K.wall && Math.hypot(q.x - p[0], q.z - p[1]) < step * .42) || S.sup.some(q => q.kind === K.wall && Math.hypot(q.x - p[0], q.z - p[1]) < step * .33)) continue; add(p[0], p[1], sk ? 3 : 1.5, sk ? K.column : K.inner); }
    // floor above in cells
    const g = S.g = Math.max(G, Math.sqrt((x1 - x0) * (z1 - z0) / 170)), cu = Math.max(1, Math.round((x1 - x0) / g)), cv = Math.max(1, Math.round((z1 - z0) / g)), du = (x1 - x0) / cu, dv = (z1 - z0) / cv, L = this.plan.levels; for (let i = 0; i < cu; i++) for (let j = 0; j < cv; j++) { let n = 0, mx = 0, mz = 0; for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) { const p = W(x0 + (i + (a + .5) / 3) * du, z0 + (j + (b + .5) / 3) * dv); if (pip(p[0], p[1], R)) { n++; mx += p[0]; mz += p[1]; } } if (!n) continue; const x = mx / n, z = mz / n; let up = 0; for (let m = li + 1; m <= this.N; m++) if (pip(x, z, L[m].rings)) up++; S.cells.push({ x, z, a: du * dv * n / 9, up: Math.max(1, up), si: [], sd: [], w0: 0, near0: 0, hang: false }); S.area += du * dv * n / 9; }
    let far = 0; const rr = Math.max(9, g * 2.4), M = 14; for (const c of S.cells) { const I = c.si, D = c.sd; for (let i = 0; i < S.sup.length; i++) { const q = S.sup[i], d = Math.hypot(q.x - c.x, q.z - c.z); if (I.length >= M && d >= D[M - 1] || d > rr && I.length >= 3 && d >= D[2]) continue; let k = Math.min(I.length, M - 1); while (k > 0 && D[k - 1] > d) { D[k] = D[k - 1]; I[k] = I[k - 1]; k--; } D[k] = d; I[k] = i; } while (I.length > 3 && D[I.length - 1] > rr) { I.pop(); D.pop(); } for (let i = 0; i < I.length; i++) c.w0 += S.sup[I[i]].k / (D[i] ** 2 + 2); c.near0 = 1e9; for (let i = 0; i < I.length; i++) if (!sk || S.sup[I[i]].kind !== K.wall) { c.near0 = D[i]; break; } if (c.near0 > 1e8) c.near0 = 90; far = Math.max(far, Math.min(g * 2, c.near0)); } S.span = Math.max(4.2, far * 1.45);
    this.share(S); for (const q of S.sup) q.init = q.load; return S;
  }
  /** who carries the floor above */
  private share(S: Storey) { for (const q of S.sup) q.load = 0; for (const c of S.cells) { let w = 0, near = 1e9; for (let i = 0; i < c.si.length; i++) { const q = S.sup[c.si[i]]; if (q.dead) continue; w += q.k * q.hp / (c.sd[i] ** 2 + 2); if (q.kind !== K.wall || !this.skeleton) near = Math.min(near, c.sd[i]); } c.hang = near > Math.max(S.span, c.near0 * 1.3) || w < c.w0 * .13; if (w <= 0) continue; const P = c.a * c.up * Q; for (let i = 0; i < c.si.length; i++) { const q = S.sup[c.si[i]]; if (!q.dead) q.load += P * q.k * q.hp / (c.sd[i] ** 2 + 2) / w; } } }
  /** strength left of a support */
  cap(q: Sup) { return (q.init * this.SF + 60) * q.hp; }
  hurt(li: number, i: number, d: number) { if (li < 0 || li >= this.N) return; const S = this.at(li), q = S.sup[i]; if (!q || q.dead || !(d > 0)) return; q.hp = Math.max(0, q.hp - d); if (q.hp < .12) { q.dead = true; q.hp = 0; } S.dirty = true; }
  /** what happens to the floor above storey li now */
  solve(li: number): Verdict {
    const S = this.at(li); S.dirty = false; this.share(S); let util = 0, L = 0, C = 0; const over: number[] = [], hang = S.cells.filter(c => c.hang); S.sup.forEach((q, i) => { if (q.dead) return; const cp = this.cap(q), u = q.load / cp; L += q.load; C += cp; if (u > util) util = u; if (u > 1) over.push(i); }); const area = hang.reduce((a, c) => a + c.a, 0); let x = 0, z = 0; for (const c of hang) { x += c.x * c.a / area; z += c.z * c.a / area; } if (!hang.length) { let n = 0; for (const q of S.sup) if (q.dead) { x += q.x; z += q.z; n++; } if (n) { x /= n; z /= n; } }
    const all = C > 0 ? L / C : 9, kind = area > S.area * .4 || all > .92 ? 'total' : area > 13 ? 'slice' : area > 4.5 ? 'patch' : util > .72 ? 'strain' : 'none'; return { kind, util, over, hang, area, where: [x, z] };
  }
  /** storey the fall reaches: a heavy top also takes the storeys below with it */
  reach(li: number) { return li > 0 && this.N - li >= Math.max(3, li * 1.6) ? 0 : li; }
  /** outline of the cells that hang, a little larger and torn */
  region(li: number, hang: Cell[], grow = .35): number[][] | null {
    let R: Ring[] = []; const h = this.at(li).g / 2 + grow; for (const c of hang) { const q: Ring = [[-h, -h], [h, -h], [h, h], [-h, h]].map(([u, v]) => [c.x + u * this.c - v * this.s, c.z + u * this.s + v * this.c]) as Ring; const w = q.slice().reverse() as Ring; R = R.length ? boolean(R, [area(q) < 0 ? q : w], 'union', .01) : [area(q) < 0 ? q : w]; } if (!R.length) return null; let r = R.reduce((a, b) => Math.abs(area(b)) > Math.abs(area(a)) ? b : a) as number[][];
    for (let k = 0; k < 2; k++) { const o: number[][] = []; r.forEach((p, i) => { const n = r[(i + 1) % r.length], l = Math.hypot(n[0] - p[0], n[1] - p[1]), t = Math.min(.3, .7 / Math.max(.01, l)); o.push([p[0] + (n[0] - p[0]) * t, p[1] + (n[1] - p[1]) * t], [n[0] - (n[0] - p[0]) * t, n[1] - (n[1] - p[1]) * t]); }); r = o; }
    const o: number[][] = []; r.forEach((p, i) => { const n = r[(i + 1) % r.length], l = Math.hypot(n[0] - p[0], n[1] - p[1]), m = Math.max(1, Math.round(l / .9)); for (let k = 0; k < m; k++) { const x = p[0] + (n[0] - p[0]) * k / m, z = p[1] + (n[1] - p[1]) * k / m; o.push([x + vn3(x * .8, 3, z * .8, this.seed & 255) * .5, z + vn3(x * .8, 9, z * .8, this.seed & 255) * .5]); } }); return o.length > 3 ? o : null;
  }
  /** jitter of the moment a support gives way */
  wait(i: number, u: number) { return (.8 + 2.6 * r3(i, 5, this.seed)) / Math.min(4, Math.max(1, u)); }
}
const area = (r: number[][]) => { let a = 0; for (let i = 0, j = r.length - 1; i < r.length; j = i++) a += r[j][0] * r[i][1] - r[i][0] * r[j][1]; return a / 2; };
