// Exposure metering, local exposure, bloom, film curve and grade
import { device, buffer, BU, ScreenPass, ComputePass, viewOf } from '../gpu';
import type { Renderer } from '../renderer';
import { HDR } from '../formats';

const GX = 40, GY = 24, GZ = 24;
/** by clear day, grey day and night. Film curve: slope, end of the toe, length of the straight part, power of the toe. Local exposure: share of the contrast between areas that is kept above
 *  and below the pivot, pivot (stops below white), limit of the lift (stops below the pivot; what is darker still stays black). Fitted to photographs of the same streets (tools in docs/runtime/gfx-light.md) */
const CURVE = [[1.04, .17, .31, 1.08], [1.42, .17, .27, 1.47], [1.25, .137, .355, 1.72]], LOCAL = [[.98, .63, -1.9, 2.1], [1, .88, -2, 2.5], [.585, 1.05, -2.29, 5.5]];
/** stops added to `env.expComp`: clear, grey, night */
const EV = [-.41, -.06, .82];
const smooth = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

export class Post {
  private pFirst: ScreenPass; private pDown: ScreenPass; private pUp: ScreenPass; private pFinal: ScreenPass; private pDebug: ScreenPass; private cHist: ComputePass; private cAdapt: ComputePass;
  private cSplat: ComputePass; private cBlur: ComputePass; private cClear: ComputePass; private grid: GPUBuffer; private gridT: GPUTexture[]; private gridV: GPUTextureView[]; private locU: GPUBuffer; private flip = 0;
  private finalU: GPUBuffer; private exH: GPUBuffer; private exU: GPUBuffer;
  /** light of the whole sky on level ground (lux) as it stands in the sky cube, clouds and haze included, over the value of `env.skyLux`: decides the white balance */ skyK = [1, 1, 1]; private skyB: GPUBuffer | null = null; private skyBusy = false; private skyAge = 0;
  constructor(private r: Renderer) {
    const FR = { frame: r.frameLayout }, up: GPUBlendState = { color: { srcFactor: 'constant', dstFactor: 'one' }, alpha: { srcFactor: 'zero', dstFactor: 'one' } };
    this.pFirst = new ScreenPass('bfirst', 'bloom.wgsl', ['t', 'sf'], [HDR], { entry: 'down', defs: { FIRST: true } });
    this.pDown = new ScreenPass('bdown', 'bloom.wgsl', ['t', 'sf'], [HDR], { entry: 'down' });
    this.pUp = new ScreenPass('bup', 'bloom.wgsl', ['t', 'sf'], [{ format: HDR, blend: up }], { entry: 'up' });
    this.pFinal = new ScreenPass('final', 'final.wgsl', ['t', 't', 'u', 't3'], [r.format], FR);
    this.pDebug = new ScreenPass('debug', 'final.wgsl', ['t', 't', 'u', 't3', 't'], [r.format], { ...FR, defs: { DEBUG: true } });
    const xk = ['u', 's', 's', 't', 't3', 'sf'], lk = ['u', 't', 's', 't3', 'w3:rgba16float'];
    this.cHist = new ComputePass('hist', 'exposure.wgsl', xk, { entry: 'hist' }); this.cAdapt = new ComputePass('adapt', 'exposure.wgsl', xk, { entry: 'adapt' });
    this.cSplat = new ComputePass('locsplat', 'localexp.wgsl', lk, { entry: 'splat', defs: { SPLAT: true } }); this.cBlur = new ComputePass('locblur', 'localexp.wgsl', lk, { entry: 'blur' }); this.cClear = new ComputePass('locclear', 'localexp.wgsl', lk, { entry: 'clear' });
    this.grid = buffer(GX * GY * GZ * 8, BU.S, 'locGrid'); this.locU = buffer(16, BU.U, 'locU');
    this.gridT = [0, 1].map(i => device.createTexture({ label: 'locTex' + i, size: [GX, GY, GZ], dimension: '3d', format: HDR, usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.STORAGE_BINDING })); this.gridV = this.gridT.map(t => t.createView({ dimension: '3d' }));
    this.finalU = buffer(112, BU.U); this.exH = buffer(132 * 4, BU.S, 'exH'); this.exU = buffer(64, BU.U);
  }
  /** the last step alone: scene → screen, or once more into another target (screenshots, photo mode) */
  present(enc: GPUCommandEncoder, col: GPUTexture, dst: GPUTextureView, timed = false) {
    const r = this.r, T = r.t, s = r.screen, FG = r.frameGroup, fin = [col, T.bloom[0], this.finalU, this.gridV[this.flip]];
    if (r.debugMode) this.pDebug.run(enc, [dst], [...fin, [T.a, T.a, T.n, T.n, T.m, T.v, s.ao, T.a, s.refl, s.gi, r.temporal.state][r.debugMode] ?? T.a], { frame: FG });
    else this.pFinal.run(enc, [dst], fin, { frame: FG, ts: timed ? r.ts('final') : undefined });
  }
  private readSky(enc: GPUCommandEncoder) {
    const r = this.r, now = r.sinceCut < 12; if (r.sinceCut < 1) this.skyAge = 0; if (this.skyBusy || ++this.skyAge % (now ? 2 : 20)) return;
    this.skyBusy = true; const b = this.skyB ??= buffer(144, GPUBufferUsage.MAP_READ, 'skyRead'), e = [...r.env.skyLux]; enc.copyBufferToBuffer(r.sh, 0, b, 0, 144);
    r.after(() => { b.mapAsync(GPUMapMode.READ).then(() => { const s = new Float32Array(b.getMappedRange()), g = r.sinceCut < 12 ? 1 : .25; for (let i = 0; i < 3; i++) { const v = (.886227 * s[i] + .495417 * s[24 + i] + 1.023328 * s[8 + i]) / Math.max(e[i], 1e-4); if (v > 0 && isFinite(v)) this.skyK[i] += (Math.min(8, v) - this.skyK[i]) * g; } b.unmap(); this.skyBusy = false; }).catch(() => { /* the device is gone */ }); });
  }
  /** hdr = picture before upscaling (metering), col = picture at output size */
  run(enc: GPUCommandEncoder, dt: number, hdr: GPUTexture, col: GPUTexture, dst: GPUTextureView) {
    const r = this.r, T = r.t, B = T.bloom, FG = r.frameGroup, e = r.env, g = e.grade, P = r.post, c = r.view.pos, L = r.gi.levels[0], cut = r.sinceCut < 6;
    // luminance of a grey card in the open: what a photographer would meter outside right now
    const day = e.sunLux[1] * (.35 + .5 * Math.max(0, e.sunDir[1])) * (e.moon ? 0 : 1) + e.skyLux[1] * .8, lref = day > 60 ? .18 / Math.PI * day : 0;
    const n = e.night, grey = smooth(.8, 1, e.cloud) * (1 - n), mix3 = (t: number[][]) => t[0].map((v, i) => (v + (t[1][i] - v) * grey) * (1 - n) + t[2][i] * n);
    device.queue.writeBuffer(this.exU, 0, new Float32Array([dt, e.expComp + P.exposure + mix3(EV.map(v => [v]))[0], -5.5, 15, cut ? 1 : 0, hdr.width, hdr.height, lref, c[0] / L.cell - L.o[0], c[1] / L.cell - L.o[1], c[2] / L.cell - L.o[2], r.gi.on ? 1 : 0, e.indoors ?? 0, 0, 0, 0]));
    const xr = [this.exU, r.ex, this.exH, hdr, r.gi.view(0), r.linC];
    this.cHist.run(enc, xr, Math.ceil(hdr.width / 64), Math.ceil(hdr.height / 64));
    // Every mode samples the exposure grid in the final pass. Refresh it
    // even in Performance so an earlier scene cannot linger in the tiles.
    {
      device.queue.writeBuffer(this.locU, 0, new Float32Array([hdr.width, hdr.height, cut ? 1 : 1 - Math.exp(-dt * 9), 0]));
      const f = this.flip = 1 - this.flip, lr = [this.locU, hdr, this.grid, this.gridV[1 - f], this.gridV[f]], p = enc.beginComputePass({ label: 'localexp', timestampWrites: r.ts('localexp') });
      this.cClear.run(p, lr, Math.ceil(GX * GY * GZ * 2 / 256)); this.cSplat.run(p, lr, Math.ceil(hdr.width / 64), Math.ceil(hdr.height / 64)); this.cBlur.run(p, lr, GX / 4, GY / 4, GZ / 4);
      p.end();
    }
    for (let i = 0; i < B.length; i++) (i ? this.pDown : this.pFirst).run(enc, [B[i]], [i ? B[i - 1] : col, r.linC], { ts: i ? undefined : r.ts('bloom') });
    for (let i = B.length - 1; i > 0; i--) { const p = enc.beginRenderPass({ colorAttachments: [{ view: viewOf(B[i - 1]), loadOp: 'load', storeOp: 'store' }] }), k = [.62, .72, .8, .85, .9][i - 1]; p.setBlendConstant([k, k, k, 1]); this.pUp.draw(p, [B[i], r.linC]); p.end(); }
    const up = e.moon ? 0 : Math.max(0, e.sunDir[1]), E = [0, 1, 2].map(i => e.sunLux[i] * up + e.skyLux[i] * this.skyK[i]), k = .35 * (1 - n), tp = g.temp * (1 - .8 * n);
    // white balance as a camera does it: a part of the colour of the light is taken away; grey weather becomes neutral with a trace of blue, the gold of a low sun stays
    const wr = P.wb?.[0] ?? (E[1] / Math.max(E[0], 1e-9)) ** k * (1 - .03 * grey) * (1 + .10 * tp), wb = P.wb?.[1] ?? (E[1] / Math.max(E[2], 1e-9)) ** k * (1 + .02 * grey) * (1 - .12 * tp);
    const C = P.curve ?? mix3(CURVE), lo = P.local ?? mix3(LOCAL);
    device.queue.writeBuffer(this.finalU, 0, new Float32Array([P.bloom * (1 + .9 * n), P.grain, P.vignette, P.ca, P.sharpen, g.sat, g.contrast + .06 * n, 0, ...g.lift as number[], wr, ...g.gain as number[], wb, ...P.fade, lo[0], lo[1], lo[2], lo[3] ?? 6, ...C]));
    this.present(enc, col, dst, true);
    this.cAdapt.run(enc, xr, 1); this.readSky(enc);
  }
}
