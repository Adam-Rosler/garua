import { device, buffer, BU } from './gpu';
import { VSTRIDE } from './pack';
export { VSTRIDE };
export const SSTRIDE = 8;

/** First-fit free-list allocator over element ranges with coalescing. */
export class RangeAlloc {
  private free: [number, number][];
  used = 0;
  constructor(public cap: number) { this.free = [[0, cap]]; }
  alloc(n: number, align = 1): number {
    for (let i = 0; i < this.free.length; i++) {
      const [s, l] = this.free[i];
      const a = Math.ceil(s / align) * align, pad = a - s;
      if (l >= n + pad) {
        const rest: [number, number][] = [];
        if (pad) rest.push([s, pad]);
        if (l > n + pad) rest.push([a + n, l - n - pad]);
        this.free.splice(i, 1, ...rest);
        this.used += n;
        return a;
      }
    }
    return -1;
  }
  release(s: number, n: number) {
    this.used -= n;
    // binary search keeps release cheap with thousands of holes
    let lo = 0, hi = this.free.length;
    while (lo < hi) { const m = (lo + hi) >> 1; if (this.free[m][0] < s) lo = m + 1; else hi = m; }
    const i = lo;
    this.free.splice(i, 0, [s, n]);
    const nx = this.free[i + 1];
    if (nx && s + n === nx[0]) { this.free[i][1] += nx[1]; this.free.splice(i + 1, 1); }
    const pv = this.free[i - 1];
    if (pv && pv[0] + pv[1] === s) { pv[1] += this.free[i][1]; this.free.splice(i, 1); }
  }
  grow(cap: number) { const old = this.cap; this.cap = cap; this.used += cap - old; this.release(old, cap - old); }
}

export interface GeoRange { page: number; vbase: number; vcount: number; ibase: number; icount: number; skin: boolean }

/** Geometry pages: each page is one vertex buffer + index buffer (+ skin buffer) shared by many meshes. */
export class GeoPool {
  pages: { vb: GPUBuffer; ib: GPUBuffer; sb: GPUBuffer | null; va: RangeAlloc; ia: RangeAlloc; skin: boolean }[] = [];
  constructor(private vcap = 1 << 21, private icap = 3 << 21) { }
  private page(skin: boolean, nv: number, ni: number) {
    const vc = Math.max(skin ? this.vcap >> 1 : this.vcap, nv), ic = Math.max(skin ? this.icap >> 1 : this.icap, ni);
    this.pages.push({ vb: buffer(vc * VSTRIDE, BU.V | BU.SRC, 'vb' + this.pages.length), ib: buffer(ic * 4, BU.I | BU.SRC, 'ib' + this.pages.length), sb: skin ? buffer(vc * SSTRIDE, BU.V, 'sb') : null, va: new RangeAlloc(vc), ia: new RangeAlloc(ic), skin });
    return this.pages.length - 1;
  }
  upload(v: Uint8Array, idx: Uint32Array, skinData?: Uint8Array): GeoRange {
    const nv = v.byteLength / VSTRIDE, ni = idx.length, skin = !!skinData;
    for (let t = 0; ; t++) {
      for (let p = 0; p < this.pages.length; p++) {
        const g = this.pages[p];
        if (g.skin !== skin) continue;
        const vb = g.va.alloc(nv);
        if (vb < 0) continue;
        const ib = g.ia.alloc(ni);
        if (ib < 0) { g.va.release(vb, nv); continue; }
        device.queue.writeBuffer(g.vb, vb * VSTRIDE, v as any);
        device.queue.writeBuffer(g.ib, ib * 4, idx as any);
        if (skinData) device.queue.writeBuffer(g.sb!, vb * SSTRIDE, skinData as any);
        return { page: p, vbase: vb, vcount: nv, ibase: ib, icount: ni, skin };
      }
      this.page(skin, nv, ni);
      if (t > 1) throw new Error('geometry pool allocation failed');
    }
  }
  free(r: GeoRange) { const g = this.pages[r.page]; g.va.release(r.vbase, r.vcount); g.ia.release(r.ibase, r.icount); }
  stats() { return { pages: this.pages.length, verts: this.pages.reduce((a, p) => a + p.va.used, 0), idx: this.pages.reduce((a, p) => a + p.ia.used, 0) }; }
}

const PAGE_SHIFT = 8;
/** CPU-mirrored storage buffer of fixed-size records. Dirty records are tracked per page of 256 and uploaded as runs of pages. */
export class RecordBuffer {
  f32: Float32Array; u32: Uint32Array; i32: Int32Array; buf: GPUBuffer;
  private flags: Uint8Array; private pages: number[] = []; private free: number[] = [];
  count = 0; version = 0;
  constructor(public stride: number, public cap: number, private label: string, private usage = BU.S) {
    const ab = new ArrayBuffer(stride * cap);
    this.f32 = new Float32Array(ab); this.u32 = new Uint32Array(ab); this.i32 = new Int32Array(ab);
    this.buf = buffer(stride * cap, usage | BU.SRC, label);
    this.flags = new Uint8Array((cap >> PAGE_SHIFT) + 1);
  }
  alloc() { if (this.free.length) return this.free.pop()!; if (this.count >= this.cap) this.grow(this.cap * 2); return this.count++; }
  release(i: number) { this.free.push(i); }
  touch(i: number) { const p = i >> PAGE_SHIFT; if (!this.flags[p]) { this.flags[p] = 1; this.pages.push(p); } }
  private grow(cap: number) {
    const ab = new ArrayBuffer(this.stride * cap);
    new Uint8Array(ab).set(new Uint8Array(this.f32.buffer));
    this.f32 = new Float32Array(ab); this.u32 = new Uint32Array(ab); this.i32 = new Int32Array(ab); this.cap = cap;
    const old = this.buf;
    this.buf = buffer(this.stride * cap, this.usage | BU.SRC, this.label);
    setTimeout(() => old.destroy(), 1000);
    this.version++;
    this.flags = new Uint8Array((cap >> PAGE_SHIFT) + 1); this.pages = [];
    for (let i = 0; i < this.count; i += 1 << PAGE_SHIFT) this.touch(i);
  }
  /** upload everything touched since the last call; returns the number of bytes written */
  flush() {
    const P = this.pages;
    if (!P.length) return 0;
    P.sort((a, b) => a - b);
    const rec = this.stride << PAGE_SHIFT, end = this.f32.byteLength;
    let n = 0;
    for (let i = 0; i < P.length;) {
      let j = i;
      while (j + 1 < P.length && P[j + 1] <= P[j] + 2) j++;   // bridging one clean page is cheaper than another call
      const o = P[i] * rec, l = Math.min((P[j] + 1) * rec, end) - o;
      device.queue.writeBuffer(this.buf, o, this.f32.buffer as ArrayBuffer, o, l);
      n += l;
      for (; i <= j; i++) this.flags[P[i]] = 0;
    }
    P.length = 0;
    return n;
  }
}
