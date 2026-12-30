// A way through rooms, shops, stairwells and yards: A* over a 25 cm grid that is probed in the physics world while it is searched. Closed doors count as open (we push them), everything else as it stands there now.
// Runs in slices, so a long search never shows as a hitch.
import { LAYER } from '../core/types';
import type { Player } from './player';
const S = .25, SOLID = LAYER.world | LAYER.vehicle | LAYER.glass | LAYER.dynamic, N8 = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
interface Cell { i: number; j: number; y: number; g: number; f: number; from: Cell | null; shut: boolean; near: number }
export class RoomSearch {
  path: number[][] | null = null; done = false; /** cells looked at */ seen = 0; private open: Cell[] = []; private all = new Map<string, Cell | null>(); private end: Cell | null = null; private best: Cell; private bestD = 1e9; private ids: number[] = []; private gives = new Map<number, boolean>();
  constructor(private P: Player, private a: number[], private b: number[], private reach = .5, private max = 9000) { const s: Cell = { i: 0, j: 0, y: a[1], g: 0, f: this.h(0, 0, a[1]), from: null, shut: false, near: 0 }; this.best = s; this.all.set(this.key(0, 0, a[1]), s); this.push(s); }
  private key(i: number, j: number, y: number) { return i + ',' + j + ',' + Math.round(y / 1.4); }
  private x(i: number) { return this.a[0] + i * S; } private z(j: number) { return this.a[2] + j * S; }
  private h(i: number, j: number, y: number) { const dx = this.x(i) - this.b[0], dz = this.z(j) - this.b[2]; return Math.hypot(dx, dz) + Math.abs(y - this.b[1]) * 1.7; }
  private push(c: Cell) { const H = this.open; let i = H.length; H.push(c); while (i > 0) { const p = (i - 1) >> 1; if (H[p].f <= c.f) break; H[i] = H[p]; i = p; } H[i] = c; }
  private pop(): Cell { const H = this.open, r = H[0], c = H.pop()!; if (H.length) { let i = 0; for (; ;) { let k = i * 2 + 1; if (k >= H.length) break; if (k + 1 < H.length && H[k + 1].f < H[k].f) k++; if (H[k].f >= c.f) break; H[i] = H[k]; i = k; } H[i] = c; } return r; }
  /** something a person cannot walk through or push aside */
  private solid(x: number, y: number, z: number, r: number): boolean { const ph: any = this.P.ctx.physics, me = this.P.char?.body; for (const b of ph.overlap([x, y, z], r, SOLID, null, this.ids)) { if (b === me) continue; let g = this.gives.get(b); if (g === undefined) this.gives.set(b, g = this.P.interact.gives(b)); if (g) continue; if (ph.layerOf?.(b) === LAYER.dynamic && ph.mass(b) < 12) continue; return true; } return false; }
  /** floor at a place reached from height y, NaN = no way */
  floor(x: number, z: number, y: number): number { const h = this.P.ctx.physics!.raycast([x, y + .75, z], [0, -1, 0], 1.3, LAYER.world | LAYER.dynamic, this.P.char?.body); if (!h || h.normal[1] < .6) return NaN; const f = h.point[1]; if (Math.abs(f - y) > .38) return NaN; for (const q of [.5, 1, 1.46]) if (this.solid(x, f + q, z, .235)) return NaN; return f; }
  /** looks at up to n more places; true when there is an answer */
  step(n: number): boolean {
    while (!this.done && n > 0) {
      if (!this.open.length || this.seen > this.max) { this.done = true; break; } const c = this.pop(); if (c.shut) continue; c.shut = true; const d = Math.hypot(this.x(c.i) - this.b[0], this.z(c.j) - this.b[2]) + Math.max(0, Math.abs(c.y - this.b[1]) - .5) * 3; if (d < this.bestD) { this.bestD = d; this.best = c; } if (d < this.reach) { this.end = c; this.done = true; break; }
      for (const [di, dj] of N8) { const i = c.i + di, j = c.j + dj; if (di && dj) { const u = this.all.get(this.key(c.i + di, c.j, c.y)), v = this.all.get(this.key(c.i, c.j + dj, c.y)); if (!u || !v) { /* a gap that runs across the grid: the place between the two decides */ const y = this.floor(this.x(c.i + di * .5), this.z(c.j + dj * .5), c.y); n--; if (y !== y) continue; } } const k0 = this.key(i, j, c.y); let q = this.all.get(k0); if (q === null) continue; if (q && Math.abs(q.y - c.y) > .6) q = undefined; if (!q) { n--; this.seen++; const y = this.floor(this.x(i), this.z(j), c.y); if (!(y === y)) { this.all.set(k0, null); continue; } q = { i, j, y, g: 1e9, f: 0, from: null, shut: false, near: this.solid(this.x(i), y + .8, this.z(j), .42) ? .55 : 0 }; this.all.set(this.key(i, j, y), q); if (!this.all.has(k0)) this.all.set(k0, q); } const g = c.g + S * (di && dj ? 1.414 : 1) * (1 + q.near) + Math.abs(q.y - c.y) * .6; if (g < q.g - 1e-4) { q.g = g; q.from = c; q.f = g + this.h(i, j, q.y); q.shut = false; this.push(q); } }
    }
    if (this.done && !this.path) this.finish(); return this.done;
  }
  private finish() { const e = this.end; if (!e) return; const L: Cell[] = []; for (let c: Cell | null = e; c; c = c.from) L.push(c); L.reverse(); const pt = (c: Cell) => [this.x(c.i), c.y, this.z(c.j)]; const out = [this.a.slice()]; let i = 0; while (i < L.length - 1) { let k = i + 1; for (let m = Math.min(L.length - 1, i + 28); m > i + 1; m--) if (this.straight(L[i], L[m])) { k = m; break; } out.push(pt(L[k])); i = k; } this.path = out; }
  /** nothing between two cells that belongs to the way */
  private straight(a: Cell, b: Cell): boolean { const n = Math.ceil(Math.hypot(b.i - a.i, b.j - a.j) * 1.6); let y = a.y; for (let k = 1; k < n; k++) { const t = k / n, i = Math.round(a.i + (b.i - a.i) * t), j = Math.round(a.j + (b.j - a.j) * t), q = this.all.get(this.key(i, j, y)); if (!q || q.near && !(a.near && b.near) || Math.abs(q.y - y) > .3) return false; y = q.y; } return true; }
}
