import { BindCache, bgl, device, registerShader, shader, tex2D, viewOf } from '../../gfx/gpu'; import { GB, type Feature, type Renderer } from '../../gfx/renderer'; import { NTX, TILE, TX0, TZ0 } from './grid'; import { TC, TNX, TNZ } from './tint'; import type { ToneData } from './tone.jobs'; import type { JobPool } from '../../core/jobs'; import src from './shaders/tone.wgsl?raw';
registerShader('world_tone.wgsl', src);
const SX = TNX / 2, SZ = TNZ / 2;
/** Colour of the real ground, pixel by pixel after the G-buffer: brightness of roadways, pavements, lawns and rock, dryness of the lawns, plant cover, gullies and beds of the cliffs. Measured in the district (tools/world/tones.py);
 *  the same for near tiles and far ground, so a change of detail cannot be seen. Plants and grass read the same numbers in the workers (`crop`). */
export class Tone implements Feature {
  name = 'tone'; ok = false; t: Uint8Array[] | null = null; c: Uint8Array | null = null; private tex: GPUTexture[] = []; private pipe!: GPURenderPipeline; private rock!: GPURenderPipeline; private back!: GPURenderPipeline; private bc!: BindCache; private bb!: BindCache; private smp!: GPUSampler; private tmp: GPUTexture | null = null; /** boxes of tiles with cliffs: tx tz y0 y1 */ private cl: number[] = []; drawn = false; /** more defines for the shader (tools/world/live.mjs) */ defs: Record<string, any> = {};
  async load(jobs: JobPool) {
    const d = await jobs.run<ToneData>('world.tone', {}, { priority: 5000 }), U = GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST, put = (f: GPUTextureFormat, w: number, h: number, data: any, b: number, label: string) => { const t = tex2D(w, h, f, U, { label }); device.queue.writeTexture({ texture: t }, data, { bytesPerRow: w * b }, [w, h]); this.tex.push(t); };
    this.t = d.t; this.c = d.c; this.cl = d.cliffs; put('rgba8unorm', TNX, TNZ, d.px, 4, 'ground tone'); put('r32float', SX, SZ, d.along, 4, 'cliff length'); put('rg8unorm', SX, SZ, d.rc, 2, 'cliff cover'); this.ok = true;
  }
  /** values of one tile with a rim of one cell: 34 × 34 × (roadway, paving, ground, dry, cover); null = nothing measured */
  crop(tx: number, tz: number): Uint8Array | null { const T = this.t, C = this.c; if (!T || !C) return null; const n = TC + 2, o = new Uint8Array(n * n * 5); for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const x = Math.min(TNX - 1, Math.max(0, (tx - TX0) * TC + i - 1)), z = Math.min(TNZ - 1, Math.max(0, (tz - TZ0) * TC + j - 1)), a = z * TNX + x, b = (j * n + i) * 5; for (let k = 0; k < 4; k++) o[b + k] = T[k][a]; o[b + 4] = C[a]; } return o; }
  init(r: Renderer) {
    const l = bgl(['t', 'td', 't', 't', 'tu', 't', 'sf'], 2, 'tone'), l2 = bgl(['t'], 2, 'tone back'); this.bc = new BindCache(l, 'tone'); this.bb = new BindCache(l2, 'tone back'); this.smp = r.linC; const lay = (x: GPUBindGroupLayout) => device.createPipelineLayout({ bindGroupLayouts: [r.frameLayout, x] }), blend = (s: GPUBlendFactor): GPUBlendState => ({ color: { srcFactor: s, dstFactor: 'src-alpha' }, alpha: { srcFactor: 'zero', dstFactor: 'one' } });
    const mk = (label: string, entry: string, x: GPUBindGroupLayout, targets: GPUColorTargetState[]) => { const m = shader('world_tone.wgsl', { ...this.defs, BACK: entry === 'back' }); return device.createRenderPipeline({ label, layout: lay(x), vertex: { module: m, entryPoint: 'vs' }, fragment: { module: m, entryPoint: entry, targets }, primitive: { topology: 'triangle-list' } }); };
    this.pipe = mk('tone', 'flat', l, [{ format: GB[0], blend: blend('one'), writeMask: 7 }]); this.rock = mk('tone rock', 'cliff', l, [{ format: GB[0], blend: blend('dst'), writeMask: 7 }, { format: GB[1] }]); this.back = mk('tone back', 'back', l2, [{ format: GB[1] }]);
  }
  mid(r: Renderer, enc: GPUCommandEncoder) {
    if (!this.ok) return; const T = r.t, [a, b, c] = this.tex, g = this.bc.get([T.m, T.depth, T.n, a, b, c, this.smp]), pass = (label: string, color: GPURenderPassColorAttachment[], p: GPURenderPipeline, q: GPUBindGroup) => { const e = enc.beginRenderPass({ label, colorAttachments: color }); e.setPipeline(p); e.setBindGroup(0, r.frameGroup); e.setBindGroup(1, q); e.draw(3); e.end(); }, load = (t: GPUTexture): GPURenderPassColorAttachment => ({ view: viewOf(t), loadOp: 'load', storeOp: 'store' });
    pass('tone', [load(T.a)], this.pipe, g); let see = false; for (let i = 0; i < this.cl.length && !see; i += 2) { const x = this.cl[i] * TILE, z = this.cl[i + 1] * TILE; see = r.inView(0, [x, -2, z], [x + TILE, 95, z + TILE]); } this.drawn = see; if (!see) return;
    if (!this.tmp || this.tmp.width !== T.w || this.tmp.height !== T.h) { const old = this.tmp; if (old) setTimeout(() => old.destroy(), 300); this.tmp = tex2D(T.w, T.h, GB[1], GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING, { label: 'cliff normals' }); }
    pass('tone rock', [load(T.a), { view: viewOf(this.tmp), loadOp: 'clear', storeOp: 'store', clearValue: [0, 0, 0, 0] }], this.rock, g); pass('tone back', [load(T.n)], this.back, this.bb.get([this.tmp]));
  }
  stats() { return { ok: this.ok, cliffs: this.drawn }; }
}
