import type { MeshData } from '../../gfx/pack';
/** Growable indexed mesh used inside worker jobs. */
export class MB {
  n = 0; ni = 0; pos: Float32Array; nrm: Int8Array; uv: Float32Array; col: Uint8Array; light: Uint8Array; mat: Uint16Array; idx: Uint32Array;
  constructor(cap = 2048) { this.pos = new Float32Array(cap * 3); this.nrm = new Int8Array(cap * 4); this.uv = new Float32Array(cap * 2); this.col = new Uint8Array(cap * 4); this.light = new Uint8Array(cap * 4); this.mat = new Uint16Array(cap); this.idx = new Uint32Array(cap * 3); }
  private grow() { const g = (a: any) => { const b = new a.constructor(a.length * 2); b.set(a); return b; }; this.pos = g(this.pos); this.nrm = g(this.nrm); this.uv = g(this.uv); this.col = g(this.col); this.light = g(this.light); this.mat = g(this.mat); }
  /** normal components −1…1 */
  v(x: number, y: number, z: number, nx: number, ny: number, nz: number, u: number, w: number, m: number, r = 255, g = 255, b = 255, a = 255, sky = 255, em = 255): number { const i = this.n; if (i >= this.mat.length) this.grow(); this.n++; const p = i * 3, q = i * 4; this.pos[p] = x; this.pos[p + 1] = y; this.pos[p + 2] = z; this.nrm[q] = nx * 127; this.nrm[q + 1] = ny * 127; this.nrm[q + 2] = nz * 127; this.nrm[q + 3] = 127; this.uv[i * 2] = u; this.uv[i * 2 + 1] = w; this.mat[i] = m; this.col[q] = r; this.col[q + 1] = g; this.col[q + 2] = b; this.col[q + 3] = a; this.light[q + 2] = em; this.light[q + 3] = sky; return i; }
  t(a: number, b: number, c: number) { if (this.ni + 3 > this.idx.length) { const n = new Uint32Array(this.idx.length * 2); n.set(this.idx); this.idx = n; } this.idx[this.ni++] = a; this.idx[this.ni++] = b; this.idx[this.ni++] = c; }
  data(): MeshData { const n = this.n; return { pos: this.pos.slice(0, n * 3), nrm: this.nrm.slice(0, n * 4), uv: this.uv.slice(0, n * 2), idx: this.idx.slice(0, this.ni), mat: this.mat.slice(0, n), col: this.col.slice(0, n * 4), light: this.light.slice(0, n * 4) }; }
}
