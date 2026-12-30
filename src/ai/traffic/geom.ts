// Flat geometry: oriented boxes (centre, unit heading, half length, half width).
/** do two boxes overlap */
export function obb(ax: number, az: number, atx: number, atz: number, ahl: number, ahw: number, bx: number, bz: number, btx: number, btz: number, bhl: number, bhw: number): boolean {
  const dx = bx - ax, dz = bz - az; let c = atx * btx + atz * btz, s = atx * btz - atz * btx; if (c < 0) c = -c; if (s < 0) s = -s; let d = dx * atx + dz * atz; if (d < 0) d = -d; if (d > ahl + bhl * c + bhw * s) return false; d = dz * atx - dx * atz; if (d < 0) d = -d; if (d > ahw + bhl * s + bhw * c) return false; d = dx * btx + dz * btz; if (d < 0) d = -d; if (d > bhl + ahl * c + ahw * s) return false; d = dz * btx - dx * btz; if (d < 0) d = -d; return d <= bhw + ahl * s + ahw * c;
}
/** how deep two boxes overlap (metres along the best axis), ≤ 0 = apart by about that much */
export function depth(ax: number, az: number, atx: number, atz: number, ahl: number, ahw: number, bx: number, bz: number, btx: number, btz: number, bhl: number, bhw: number): number {
  const dx = bx - ax, dz = bz - az, c = Math.abs(atx * btx + atz * btz), s = Math.abs(atx * btz - atz * btx); return Math.min(ahl + bhl * c + bhw * s - Math.abs(dx * atx + dz * atz), ahw + bhl * s + bhw * c - Math.abs(dz * atx - dx * atz), bhl + ahl * c + ahw * s - Math.abs(dx * btx + dz * btz), bhw + ahl * s + ahw * c - Math.abs(dz * btx - dx * btz));
}
/** hashed uniform grid of point items, rebuilt cheaply; items are integers */
export class Grid {
  private head: Int32Array; private next: Int32Array; private cell: Int32Array; private mask: number; constructor(readonly size = 12, bits = 13, cap = 8192) { this.head = new Int32Array(1 << bits).fill(-1); this.mask = (1 << bits) - 1; this.next = new Int32Array(cap); this.cell = new Int32Array(cap).fill(-1); }
  private h(i: number, j: number) { return (Math.imul(i, 73856093) ^ Math.imul(j, 19349663)) & this.mask; }
  private grow(n: number) { let c = this.next.length; while (c <= n) c *= 2; const a = new Int32Array(c), b = new Int32Array(c).fill(-1); a.set(this.next); b.set(this.cell); this.next = a; this.cell = b; }
  put(id: number, x: number, z: number) { if (id >= this.next.length) this.grow(id); const c = this.h(Math.floor(x / this.size), Math.floor(z / this.size)); if (this.cell[id] === c) return; this.del(id); this.cell[id] = c; this.next[id] = this.head[c]; this.head[c] = id; }
  del(id: number) { const c = this.cell[id]; if (c === undefined || c < 0) return; this.cell[id] = -1; let i = this.head[c]; if (i === id) { this.head[c] = this.next[id]; return; } while (i >= 0) { const n = this.next[i]; if (n === id) { this.next[i] = this.next[id]; return; } i = n; } }
  /** ids whose cell touches the square around (x,z); may contain items of colliding cells, test the distance yourself */
  query(x: number, z: number, r: number, out: Int32Array): number { ASK[0] = x; ASK[1] = z; ASK[2] = r; return this.seek(out); }
  private mark: Int32Array | null = null; private turn = 0;
  /** the same with x, z and r taken from ASK (no number has to be packed on the way) */
  seek(out: Int32Array): number { const x = ASK[0], z = ASK[1], r = ASK[2], s = this.size, a = Math.floor((x - r) / s), b = Math.floor((x + r) / s), c = Math.floor((z - r) / s), d = Math.floor((z + r) / s), M = this.mark ??= new Int32Array(this.mask + 1), t = ++this.turn, H = this.head, N = this.next, max = out.length; let n = 0; for (let i = a; i <= b; i++) for (let j = c; j <= d; j++) { const k = (Math.imul(i, 73856093) ^ Math.imul(j, 19349663)) & this.mask; if (M[k] === t) continue; M[k] = t; for (let e = H[k]; e >= 0 && n < max; e = N[e]) out[n++] = e; } return n; }
}
export const ASK = new Float64Array(3);
