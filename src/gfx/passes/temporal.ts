// Temporal anti-aliasing + upscaling: render resolution (jittered) → output resolution
import { tex2D, ScreenPass, ComputePass, buffer, BU, device } from '../gpu';
import type { Renderer } from '../renderer';
import { HDR } from '../formats';

export class Temporal {
  private pass: ScreenPass; private prep: ComputePass; private U: GPUBuffer; private T: Record<string, GPUTexture> = {}; private key = ''; private keyO = ''; private keep = 0;
  constructor(private r: Renderer) {
    const FR = { frame: r.frameLayout }, w = 'w:rgba16float';
    this.prep = new ComputePass('taaprep', 'taa_prep.wgsl', ['t', 'td', 't', 't', w, w, 'u'], FR);
    this.pass = new ScreenPass('taa', 'taa.wgsl', ['t', 't', 't', 't'], [HDR, 'rgba8unorm'], FR);
    this.U = buffer(16, BU.U, 'taaU');
  }
  /** picture of the last frame at output resolution, pre-exposed with EX.prev */
  get history() { return this.r.t.hist[1 - (this.r.frame & 1)]; }
  /** motion of the nearest surface around each pixel (uv), 2 in z = not visible in the last frame. Render resolution, valid after `run` */
  get motion() { return this.T.mot; }
  /** collected samples, line locks, rest, own speed (debug view 10) */
  get state() { return this.T['st' + (this.r.frame & 1)]; }
  resize() {
    const { w, h, ow, oh } = this.r.t, k = `${w}x${h}`, o = `${ow}x${oh}`, T = this.T, dead: GPUTexture[] = [], TB = GPUTextureUsage.TEXTURE_BINDING, make = (n: string, W: number, H: number, f: GPUTextureFormat, u: number) => { if (T[n]) dead.push(T[n]); T[n] = tex2D(W, H, f, u, { label: 'taa-' + n }); };
    if (k !== this.key) { this.key = k; this.keep = 0; for (const n of ['mot', 'past0', 'past1']) make(n, w, h, HDR, TB | GPUTextureUsage.STORAGE_BINDING); }
    if (o !== this.keyO) { this.keyO = o; for (const n of ['st0', 'st1']) make(n, ow, oh, 'rgba8unorm', TB | GPUTextureUsage.RENDER_ATTACHMENT); }
    if (dead.length) setTimeout(() => dead.forEach(t => t.destroy()), 300);
  }
  run(enc: GPUCommandEncoder, src: GPUTexture, cut: boolean): GPUTexture {
    const r = this.r, G = r.t, T = this.T, hi = r.frame & 1, lo = 1 - hi;
    device.queue.writeBuffer(this.U, 0, new Float32Array([this.keep && !cut ? 1 : 0, 0, 0, 0]));
    this.keep = 1;
    this.prep.run(enc, [src, G.depth, G.v, T['past' + lo], T.mot, T['past' + hi], this.U], Math.ceil(G.w / 8), Math.ceil(G.h / 8), 1, { frame: r.frameGroup, ts: r.ts('taa') });
    this.pass.run(enc, [G.hist[hi], T['st' + hi]], [src, G.hist[lo], T['st' + lo], T.mot], { frame: r.frameGroup, ts: r.ts('taa') });
    return G.hist[hi];
  }
}
