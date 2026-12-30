// Screen-space light at half resolution: ambient occlusion with bent normals, one bounce of light between things on screen (visibility bitmask),
// and reflections (depth pyramid tracing, then the 2.5-D city, then the sky cube).
import { caps, ComputePass, tex2D, device, buffer, BU } from '../gpu';
import type { Renderer } from '../renderer';
import type { City } from './city';

export class ScreenLight {
  /** rgba16f half resolution: bent normal (oct xy), occlusion, linear depth */ ao: GPUTexture | null = null;
  /** rgba16f half resolution: radiance arriving from surfaces on screen (irradiance / pi, pre-exposed) */ gi: GPUTexture | null = null;
  /** rgba16f half resolution: reflected radiance (pre-exposed), a = 1 where valid */ refl: GPUTexture | null = null;
  private T: Record<string, GPUTexture> = {}; private flip = 0; private valid = false; private key = '';
  private cGi: ComputePass; private cGiT: ComputePass; private cGiB: ComputePass; private cRef: ComputePass; private cRefF: ComputePass; private cRefT: ComputePass; private uB: GPUBuffer[]; private uP: GPUBuffer;
  // Keep the old pipeline and its attachments coherent during an async switch.
  private readonly ssr: boolean;
  constructor(private r: Renderer, private city: City) {
    this.ssr = r.q.ssr;
    const FR = { frame: r.frameLayout }, q = r.q, w = 'w:rgba16float', S = q.tier === 'ultra' ? 3 : q.tier === 'high' ? 2 : 1, N = q.tier === 'low' ? 5 : q.tier === 'medium' ? 7 : 6;
    this.cGi = new ComputePass('ssgi', 'ssgi.wgsl', ['tu', 'td', 't', 't', 't', w, w, 'u'], { ...FR, defs: { SLICES: S, STEPS: N, GI: q.ssgi } });
    this.cGiT = new ComputePass('ssgit', 'ssgi_temporal.wgsl', ['t', 't', 't', 't', 't', 'td', w, w, 'u'], FR);
    this.cGiB = new ComputePass('ssgib', 'ssgi_blur.wgsl', ['t', 't', 't', w, w, 'u'], FR);
    const city_ = !r.lite;
    this.cRef = new ComputePass('ssr', 'ssr.wgsl', ['tu', 'td', 't', 't', 't', 't', 'tc', 't3', 't3', w, 'u'], { ...FR, extra: city_ ? [r.emptyLayout, city.layout] : [r.emptyLayout, r.emptyLayout], defs: { CITY: city_, CG: 2, STEPS: q.tier === 'medium' || q.tier === 'low' ? 36 : 56 } });
    this.cRefF = new ComputePass('ssrf', 'ssr_filter.wgsl', ['t', 't', 't', 't', w], FR);
    this.cRefT = new ComputePass('ssrt', 'ssr_temporal.wgsl', ['t', 't', 't', 't', 't', 't', 'td', w, 'u'], FR);
    this.uB = [1, 2].map(s => buffer(16, BU.U, 'ssgiB', new Float32Array([s, 0, 0, 0]))); this.uP = buffer(16, BU.U, 'ssP');
    void caps;
  }
  resize() {
    const { w, h } = this.r.t, W = (w + 1) >> 1, H = (h + 1) >> 1, key = `${W}x${H}`;
    if (key === this.key) return;
    this.key = key; this.valid = false;
    const old = Object.values(this.T), U = GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.STORAGE_BINDING;
    if (old.length) setTimeout(() => old.forEach(t => t.destroy()), 300);
    this.T = {};
    for (const n of ['aoR', 'giR', 'ao0', 'ao1', 'gi0', 'gi1', 'aoB', 'giB', 'aoF', 'giF', ...(this.ssr ? ['rfR', 'rfF', 'rf0', 'rf1'] : [])]) this.T[n] = tex2D(W, H, 'rgba16float', U, { label: 'sl_' + n });
    this.ao = this.gi = this.refl = null;
  }
  free() { const old = [...Object.values(this.T), ...this.uB, this.uP]; this.T = {}; setTimeout(() => old.forEach(t => t.destroy()), 400); }
  run(enc: GPUCommandEncoder, cut: boolean) {
    const r = this.r, T = this.T, g = r.t, W = T.aoR.width, H = T.aoR.height, FG = { frame: r.frameGroup }, X = Math.ceil(W / 8), Y = Math.ceil(H / 8), prev = r.temporal.history, a = this.flip, b = 1 - a;
    const keep = this.valid && !cut && r.sinceCut > 1 ? 1 : 0;
    device.queue.writeBuffer(this.uP, 0, new Float32Array([keep, r.frame & 1, (r.frame >> 1) & 1, Math.min(22, r.sinceCut < 20 ? 4 + r.sinceCut * .2 : 8 + (r.sinceCut - 20) * .5) /* frames that count */]));
    if (r.q.ao && !r.off.has('ssgi')) {
      this.cGi.run(enc, [r.cull.hiz, g.depth, g.n, prev, g.v, T.aoR, T.giR, this.uP], X, Y, 1, { ...FG, ts: r.ts('ssgi') });
      this.cGiT.run(enc, [T.aoR, T.giR, T['ao' + a], T['gi' + a], g.v, g.depth, T['ao' + b], T['gi' + b], this.uP], X, Y, 1, { ...FG, ts: r.ts('ssgi') });
      this.cGiB.run(enc, [T['ao' + b], T['gi' + b], g.n, T.aoB, T.giB, this.uB[0]], X, Y, 1, { ...FG, ts: r.ts('ssgi') });
      this.cGiB.run(enc, [T.aoB, T.giB, g.n, T.aoF, T.giF, this.uB[1]], X, Y, 1, { ...FG, ts: r.ts('ssgi') });
      this.ao = T.aoF; this.gi = T.giF;
    } else this.ao = this.gi = null;
    if (this.ssr && !r.off.has('ssr')) {
      const cg = r.lite ? [r.emptyGroup, r.emptyGroup] : [r.emptyGroup, this.city.group()];
      this.cRef.run(enc, [r.cull.hiz, g.depth, g.n, g.m, prev, g.v, r.envCube, r.gi.view(0), r.gi.view(1), T.rfR, this.uP], X, Y, 1, { ...FG, extra: cg, ts: r.ts('ssr') });
      this.cRefF.run(enc, [T.rfR, g.n, g.m, T.aoF, T.rfF], X, Y, 1, { ...FG, ts: r.ts('ssr') });
      this.cRefT.run(enc, [T.rfF, T.rfR, T['rf' + a], g.v, g.n, T.aoF, g.depth, T['rf' + b], this.uP], X, Y, 1, { ...FG, ts: r.ts('ssr') });
      this.refl = T['rf' + b];
    } else this.refl = null;
    this.flip = b; this.valid = true;
  }
}
