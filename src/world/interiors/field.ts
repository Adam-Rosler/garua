// Fine raster of the floor of a room: how far is each spot from the nearest wall?
import type { P2, Rect } from './geo';
/** squared distance (in cells, up to 40 cm) from each cell to the nearest one outside the room */
export interface Field { c: number; w: number; h: number; d2: Uint16Array }
/** a room: its walkable rectangles inside the outline of the storey */ export interface Floor { bb: Rect; clear: Rect[]; D: P2[] }
const fields = new WeakMap<Floor, Field>();
/** cells of c metres whose middle lies on the floor */
export function floorOf(g: Floor, c: number): { w: number; h: number; I: Uint8Array } {
  const { u0, u1, v0, v1 } = g.bb, w = Math.ceil((u1 - u0) / c) + 1, h = Math.ceil((v1 - v0) / c) + 1, I = new Uint8Array(w * h), D = g.D, xs: number[] = [];
  // inside: in one of the rectangles and in the outline of the storey, a line at a time (an outline can have hundreds of corners)
  for (let j = 0; j < h; j++) {
    const v = v0 + j * c, o = j * w; xs.length = 0;
    for (let i = 0, k = D.length - 1; i < D.length; k = i++) { const a = D[i], b = D[k]; if (a[1] > v !== b[1] > v) xs.push((b[0] - a[0]) * (v - a[1]) / (b[1] - a[1]) + a[0]); }
    xs.sort((a, b) => a - b);
    for (const r of g.clear) if (v > r.v0 - 1e-4 && v < r.v1 + 1e-4) for (let k = 0; k + 1 < xs.length; k += 2) { const a = Math.max(xs[k], r.u0 - 1e-4), b = Math.min(xs[k + 1], r.u1 + 1e-4); for (let i = Math.max(0, Math.ceil((a - u0) / c)); i < w && u0 + i * c < b; i++) I[o + i] = 1; }
  }
  return { w, h, I };
}
export function fieldOf(g: Floor): Field {
  const old = fields.get(g); if (old) return old;
  const A = (g.bb.u1 - g.bb.u0) * (g.bb.v1 - g.bb.v0), c = A < 90 ? .035 : A < 600 ? .05 : A < 2000 ? .075 : .125, { w, h, I } = floorOf(g, c);
  const n = Math.ceil(.4 / c), col = new Uint8Array(w * h), d2 = new Uint16Array(w * h);
  for (let i = 0; i < w; i++) { let d = 0; for (let j = 0; j < h; j++) { d = I[j * w + i] ? Math.min(n, d + 1) : 0; col[j * w + i] = d; } d = 0; for (let j = h - 1; j >= 0; j--) { d = I[j * w + i] ? Math.min(n, d + 1) : 0; if (d < col[j * w + i]) col[j * w + i] = d; } }
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { let m = col[j * w + i] ** 2; for (let x = 1; x <= n && x * x < m; x++) { const a = i >= x ? col[j * w + i - x] : 0, b = i + x < w ? col[j * w + i + x] : 0, q = Math.min(a, b); if (x * x + q * q < m) m = x * x + q * q; } d2[j * w + i] = m; }
  const F = { c, w, h, d2 }; fields.set(g, F); return F;
}
