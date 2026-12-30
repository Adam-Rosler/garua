// The frame: culling → sky/light volumes → shadows → G-buffer → screen-space light → lighting → sky, haze, water, glass → temporal upscaling → post.
// How to use it from other systems: docs/runtime/gfx-light.md
import { onDeviceLost, device, caps, createDevice, bgl, BindCache, ScreenPass, ComputePass, LazyPipe, buffer, BU, tex2D, viewOf, shader, pipelinesReady, vram, type Res } from './gpu';
import { FO, FRAME_FLOATS } from './frame';
import { GB, HDR, DEPTH } from './formats';
import { TexturePool } from './textures';
import { Materials, type MatClass } from './materials';
import { Scene, CLASSES, MAXVIEWS, type Chunk } from './scene';
import { LightList } from './lights';
import { Shadows } from './passes/shadow';
import { City } from './passes/city';
import { GI } from './passes/gi';
import { Cull } from './passes/cull';
import { ScreenLight } from './passes/screenlight';
import { Temporal } from './passes/temporal';
import { Post } from './passes/post';
import { VSTRIDE, SSTRIDE } from './pools';
import { mat4, v3, clamp, type V3, type M4 } from '../core/math';
import { fetchBuf, loadGBin } from '../core/gbin';
import type { Quality } from '../core/settings';
import { scaleRange } from '../core/frameBudget';
export { GB, HDR, DEPTH };

export interface RView { pos: V3; fwd: V3; up?: V3; fov: number; near?: number; followPlayer?: boolean }
/** Everything the renderer needs to know about sky, sun, weather. Filled by world/env.ts */
export interface EnvState {
  time: number; tod: number; night: number; lamps: number; sunDir: V3; moon: boolean; sunLux: V3; sunRadius: number; skyLux: V3; skyGlow: number; interior: V3; lampLux: number; lampCol: V3;
  fogDensity: number; fogFalloff: number; fogG: number; fogCol: V3; mie: number; wet: number; rain: number; cloud: number; puddles: number; wind: [number, number]; windK: number; expComp: number; /** 0 street … 1 in a room, written by the interiors: frees the exposure from the daylight outside */ indoors?: number;
  grade: { sat: number; contrast: number; temp: number; lift: V3; gain: V3 };
}
export const defaultEnv = (): EnvState => ({ time: 0, tod: 12, night: 0, lamps: 0, sunDir: [.3, .8, .4], moon: false, sunLux: [98000, 92000, 84000], sunRadius: .00465, skyLux: [11000, 14500, 20000], skyGlow: 0, interior: [3000, 3300, 3700], lampLux: 260, lampCol: [1, .82, .6], fogDensity: .00012, fogFalloff: .012, fogG: .7, fogCol: [1, 1, 1], mie: 1.6, wet: 0, rain: 0, cloud: .25, puddles: 0, wind: [.8, .6], windK: .35, expComp: 0, grade: { sat: 1.12, contrast: 1.06, temp: 0, lift: [0, 0, 0], gain: [1, 1, 1] } });
/** Plug-in stages. Every hook is optional and runs in the order features were added. */
export interface Feature {
  name: string; init?(r: Renderer): void; resize?(r: Renderer): void;
  /** compute work before the G-buffer */ pre?(r: Renderer, enc: GPUCommandEncoder): void;
  /** extra geometry in the G-buffer pass (formats GB + DEPTH, reverse-Z greater, encoding: shaders/gout.wgsl) */ gbuffer?(r: Renderer, pass: GPURenderPassEncoder): void;
  /** extra shadow casters for cascade c (DEPTH only; group 2 = r.passGroup(c)) */ shadow?(r: Renderer, pass: GPURenderPassEncoder, c: number): void;
  /** shadow maps of lamps. Without `pass`: is one of your moving objects inside the sphere? With `pass` (DEPTH only, group 2 = matrices as in shadow()): draw everything of yours inside the sphere */ lamp?(r: Renderer, pos: ArrayLike<number>, range: number, pass?: GPURenderPassEncoder): boolean | void;
  /** after depth/normals exist, before lighting (AO, SSR, froxels, decals) */ mid?(r: Renderer, enc: GPUCommandEncoder): void;
  /** after lighting, sky and haze, before transparent geometry. r.t.hdr = lit scene without haze, r.t.hdr2 = with haze. May write hdr2, depth, v */ water?(r: Renderer, enc: GPUCommandEncoder): void;
  /** transparent geometry into r.t.hdr2 with read-only depth */ forward?(r: Renderer, pass: GPURenderPassEncoder): void;
  /** HDR post at render resolution before TAA; return a replacement texture or nothing */ hdr?(r: Renderer, enc: GPUCommandEncoder, src: GPUTexture): GPUTexture | void;
  /** HDR post at output resolution after TAA */ post?(r: Renderer, enc: GPUCommandEncoder, src: GPUTexture): GPUTexture | void;
}
export interface Targets { w: number; h: number; ow: number; oh: number; a: GPUTexture; n: GPUTexture; m: GPUTexture; v: GPUTexture; /** pre-exposed emission + baked indoor light */ e: GPUTexture; hdr: GPUTexture; hdr2: GPUTexture; depth: GPUTexture; hist: GPUTexture[]; bloom: GPUTexture[] }
/** pipelines of one material class: chunks without fade (no discard, early depth), instances / fading chunks, skinned */
export interface PipeSet { readonly solid: GPURenderPipeline; readonly stat: GPURenderPipeline; readonly skin: GPURenderPipeline }
interface PipeDesc { label: string; module: GPUShaderModule; vs?: string; fs?: string; targets: (GPUColorTargetState | null)[]; skin?: boolean; cull?: GPUCullMode; depthWrite?: boolean; layouts: GPUBindGroupLayout[]; bias?: number; slope?: number }

const LOST = import.meta.glob('../ui/fatal.ts') as Record<string, () => Promise<unknown>>;
const SOLID: MatClass[] = ['opaque', 'masked', 'foliage'];

export class Renderer {
  ctx: GPUCanvasContext; format: GPUTextureFormat; tex: TexturePool; mats: Materials; scene: Scene; lights: LightList;
  F = new Float32Array(FRAME_FLOATS); private ubo: GPUBuffer; ex: GPUBuffer;
  frameLayout: GPUBindGroupLayout; frameGroup: GPUBindGroup; emptyLayout: GPUBindGroupLayout; emptyGroup: GPUBindGroup;
  /** full light inputs, and the version without sky tables and fog that the lighting pass uses on adapters with only 16 textures per stage */ lightLayout: GPUBindGroupLayout; liteLayout: GPUBindGroupLayout; lite: boolean;
  private lightCache: BindCache; private lightCacheC: BindCache; private liteCache: BindCache; passLayout: GPUBindGroupLayout;
  linC: GPUSampler; linR: GPUSampler; cmp: GPUSampler; aniso: GPUSampler; noise: GPUTexture; macro: GPUTexture; t!: Targets; features: Feature[] = []; env: EnvState = defaultEnv();
  frame = 0; scale: number; stats: any = { gpu: {}, draws: 0, chunks: 0, lights: 0, cpu: 0, culled: 0 }; debugMode = 0;
  /** look of the lens and the film. exposure in stops; local = share of the brightness differences between areas that is kept above and below the middle */
  post = { bloom: .035, grain: .014, vignette: .16, ca: .0012, sharpen: .5, exposure: 0, fade: [0, 0, 0, 0] as number[], /** fixed values instead of the automatic ones: local exposure, film curve (see post.ts), white balance (red and blue gain) */ local: null as number[] | null, curve: null as number[] | null, wb: null as number[] | null };
  planes = new Float32Array(MAXVIEWS * 24); view!: RView; /** normalised view direction */ fwd: V3 = [0, 0, 1]; far: number[] = [];
  /** replaceable inputs of the lighting pass; features write these */
  slots: { refl: GPUTexture | null; fog: GPUTexture; ao: GPUTexture | null };
  private dummy: Record<string, GPUTexture> = {};
  shadows: Shadows; city: City; gi: GI; cull: Cull; screen: ScreenLight; temporal: Temporal; postfx: Post;
  private cluster: ComputePass; private clusterBuf: GPUBuffer; private clusterU: GPUBuffer;
  // sky and environment light. gfx-atmos replaces several of these at run time, keep the names
  private lutT: GPUTexture; private lutM: GPUTexture; private lutS: GPUTexture; private cTrans: ComputePass; private cMulti: ComputePass; private cSky: ComputePass; private cCloud: ComputePass; private cloudTex: GPUTexture;
  private envSrc: GPUTexture; private envTex: GPUTexture; private shBuf: GPUBuffer; private cCap: ComputePass; private cFil: ComputePass; private cSh: ComputePass; private envU: GPUBuffer[] = []; private envStep = -1; private mieKey = -1; private pSky: ScreenPass; private pHaze: ScreenPass;
  private pLight: ScreenPass;
  pipes: Record<string, PipeSet> = {}; /** chunks inside each view this frame, sorted front to back in view 0 */ chunkLists: Chunk[][] = Array.from({ length: MAXVIEWS }, () => []); /** chunks with `own` in view: the feature that made them draws them in its `gbuffer` hook, front to back */ ownChunks: Chunk[] = [];
  private prevVP = new Float32Array(16); private prevCam = [0, 0, 0]; private prevJ = [0, 0]; private sky0 = [-1e9, 0, 1, 0]; private cut = true; sinceCut = 0; private viewV = new Float32Array(MAXVIEWS * 4);
  private qs: GPUQuerySet | null = null; private qbuf: GPUBuffer | null = null; private qread: { b: GPUBuffer; busy: boolean }[] = []; private qn: string[] = []; private later: (() => void)[] = [];
  /** switch single stages off while testing: gi, ssgi, ssr, occ, local, contact, taa */ off = new Set<string>();

  /** `wait` false: the caller itself waits for pipelinesReady() before the first picture. The menu lies over a still and does not need them */
  static async create(canvas: HTMLCanvasElement, q: Quality, wait = true) {
    const p = new URLSearchParams(location.search);
    await createDevice(p.has('compat'));
    const [nz, mac] = await Promise.all([fetchBuf('tex/noise.bin', 10), loadGBin('tex/env/noise_macro.gbin', 10).catch(() => null)]), r = new Renderer(canvas, q, new Uint8Array(nz), mac);
    for (const k of (p.get('off') ?? '').split(',')) if (k) r.off.add(k);
    onDeviceLost.core = why => r.stop(why);
    if (wait) await pipelinesReady();
    return r;
  }
  /** set when the browser lost the graphics card (driver update, sleep, memory full): nothing is drawn any more */
  dead = '';
  /** one page with what helps ("try again", "low quality"); `garua-gpu-lost` on window is the last chance to save. A page that nobody looks at starts again by itself */
  private stop(why: string) {
    if (this.dead) return;
    this.dead = why || 'unknown'; dispatchEvent(new CustomEvent('garua-gpu-lost', { detail: this.dead }));
    if (!onDeviceLost.f) LOST['../ui/fatal.ts']?.().then((m: any) => m.showFatal(new Error('GPU device lost: ' + this.dead))).catch(() => { const f = document.getElementById('fatal'); if (f) { f.style.display = 'grid'; f.textContent = 'La tarjeta gráfica se desconectó. Vuelve a cargar la página. · The graphics card was lost. Please reload the page.'; } });
    if (document.hidden) document.addEventListener('visibilitychange', () => { if (!document.hidden) location.reload(); }, { once: true });
  }
  private constructor(public canvas: HTMLCanvasElement, public q: Quality, nz: Uint8Array, mac: { meta: any; arr: Record<string, any> } | null) {
    this.ctx = canvas.getContext('webgpu') as GPUCanvasContext;
    this.format = navigator.gpu.getPreferredCanvasFormat();
    this.ctx.configure({ device, format: this.format, alphaMode: 'opaque', usage: GPUTextureUsage.RENDER_ATTACHMENT });
    this.scale = q.renderScale; this.lite = caps.sampled < 32;
    const L = { magFilter: 'linear', minFilter: 'linear', mipmapFilter: 'linear' } as const, W = { addressModeU: 'repeat', addressModeV: 'repeat', addressModeW: 'repeat' } as const;
    this.linC = device.createSampler(L); this.linR = device.createSampler({ ...L, ...W }); this.cmp = device.createSampler({ compare: 'greater-equal', magFilter: 'linear', minFilter: 'linear' });
    this.aniso = device.createSampler({ ...L, ...W, maxAnisotropy: q.aniso });
    this.noise = tex2D(128, 128, 'rgba8unorm', GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST);
    device.queue.writeTexture({ texture: this.noise }, nz as any, { bytesPerRow: 512 }, [128, 128]);
    // large-scale dirt, streaks and grain for all materials; without the file a flat grey keeps everything working
    const ms = mac ? mac.meta.width : 1, ml = mac ? mac.meta.mips : 1;
    this.macro = tex2D(ms, ms, 'rgba8unorm', GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST, { mips: ml, label: 'macro' });
    for (let l = 0; l < ml; l++) device.queue.writeTexture({ texture: this.macro, mipLevel: l }, mac ? mac.arr['mip.' + l] : new Uint8Array([128, 128, 128, 128]), { bytesPerRow: (ms >> l) * 4 }, [ms >> l, ms >> l]);
    if (this.lite) q.texLayers = [0, ...q.texLayers.slice(1)];
    this.tex = new TexturePool(q); this.mats = new Materials(this.tex); Scene.budget = q.tier === 'low' ? { page: 1 << 20, signs: 3 } : q.tier === 'medium' ? { page: 1 << 20, signs: 4 } : { page: 1 << 21, signs: 6 }; this.scene = new Scene(this.tex, this.mats); this.lights = new LightList(q.maxLights);
    this.ubo = buffer(FRAME_FLOATS * 4, BU.U, 'frame'); this.ex = buffer(16, BU.S | BU.SRC, 'exposure');
    this.frameLayout = bgl(['u', 'r', 'sf', 'sf', 'sc', 't', 't'], 7, 'frame');
    this.frameGroup = new BindCache(this.frameLayout).get([this.ubo, this.ex, this.linC, this.linR, this.cmp, this.noise, this.macro]);
    this.emptyLayout = bgl([], 7, 'empty'); this.emptyGroup = device.createBindGroup({ layout: this.emptyLayout, entries: [] });
    const lk = ['r', 'r', 'u', 'tda', 'tc', 'r', 't3', 't3', 't', 't', 't', 't', 't3'];
    this.lightLayout = bgl(lk, 6, 'lights'); this.lightCache = new BindCache(this.lightLayout, 'lights'); this.lightCacheC = new BindCache(this.lightLayout, 'lightsC');
    this.liteLayout = this.lite ? bgl(lk.map((k, i) => i === 9 || i === 10 || i === 12 ? '' : k), 6, 'lightsLite') : this.lightLayout; this.liteCache = new BindCache(this.liteLayout, 'lightsLite');
    this.passLayout = bgl(['u'], 3, 'pass');
    const TB = GPUTextureUsage.TEXTURE_BINDING, ST = GPUTextureUsage.STORAGE_BINDING, CD = GPUTextureUsage.COPY_DST;
    const d3 = (label: string) => device.createTexture({ label, size: [1, 1, 1], dimension: '3d', format: HDR, usage: TB | CD });
    this.dummy = { g0: d3('g0'), fog: d3('fog'), zero: tex2D(1, 1, HDR, TB | CD), cube: tex2D(1, 1, HDR, TB | CD, { layers: 6 }), white: tex2D(1, 1, 'rgba8unorm', TB | CD) };
    device.queue.writeTexture({ texture: this.dummy.white }, new Uint8Array([255, 255, 255, 255]), { bytesPerRow: 4 }, [1, 1]);
    this.slots = { refl: null, fog: this.dummy.fog, ao: null };
    const FR = { frame: this.frameLayout }, add: GPUBlendState = { color: { srcFactor: 'one', dstFactor: 'one' }, alpha: { srcFactor: 'one', dstFactor: 'one' } };
    this.clusterBuf = buffer(24 * 14 * 24 * 48 * 4, BU.S, 'clusters'); this.clusterU = buffer(16, BU.U);
    this.cluster = new ComputePass('cluster', 'cluster.wgsl', ['r', 's', 'u'], FR);
    this.lutT = tex2D(256, 64, HDR, TB | ST); this.lutM = tex2D(32, 32, HDR, TB | ST); this.lutS = tex2D(192, 144, HDR, TB | ST);
    const ak = ['w:rgba16float', 't', 't'];
    this.cTrans = new ComputePass('trans', 'atmo_lut.wgsl', ak, { ...FR, entry: 'trans' }); this.cMulti = new ComputePass('multi', 'atmo_lut.wgsl', ak, { ...FR, entry: 'multi' }); this.cSky = new ComputePass('skyview', 'atmo_lut.wgsl', ak, { ...FR, entry: 'sky' });
    this.cloudTex = tex2D(256, 256, HDR, TB | ST); this.cCloud = new ComputePass('cloudsh', 'cloudsh.wgsl', ['w:rgba16float'], FR);
    this.envSrc = tex2D(64, 64, HDR, TB | ST, { layers: 6 }); this.envTex = tex2D(128, 128, HDR, TB | ST, { layers: 6, mips: 6 }); this.shBuf = buffer(9 * 16, BU.S | BU.SRC, 'sh');
    const ek = ['wa:rgba16float', 'u', 'tc', 's'], EO = { ...FR, extra: [this.emptyLayout, this.lightLayout], defs: { ENV: true } };
    this.cCap = new ComputePass('envcap', 'sky.wgsl', ek, { ...EO, entry: 'capture' }); this.cFil = new ComputePass('envfil', 'sky.wgsl', ek, { ...EO, entry: 'filterEnv' }); this.cSh = new ComputePass('sh', 'sky.wgsl', ek, { ...EO, entry: 'sh' });
    const LO = { ...FR, extra: [this.emptyLayout, this.lightLayout] };
    this.pLight = this.lightingPass();
    this.pSky = new ScreenPass('sky', 'sky.wgsl', ['td'], [{ format: HDR, blend: add }], LO); this.pHaze = new ScreenPass('haze', 'hazepass.wgsl', ['t', 'td'], [{ format: HDR, writeMask: 7 }], LO); // alpha stays 0 and collects the coverage of glass and smoke for the temporal filter
    this.shadows = new Shadows(this); this.far = this.shadows.far;
    this.city = new City(this); this.gi = new GI(this, this.city); this.cull = new Cull(this); this.screen = new ScreenLight(this, this.city); this.temporal = new Temporal(this); this.postfx = new Post(this);
    this.pipes = this.makePipes(); this.inUse = { ...q }; this.scene.setLeaf(q.rescue ? .6 : 1);
    if (caps.timestamps) {
      this.qs = device.createQuerySet({ type: 'timestamp', count: 128 }); this.qbuf = buffer(1024, 0x200 | BU.SRC);
      for (let i = 0; i < 4; i++) this.qread.push({ b: device.createBuffer({ size: 1024, usage: 0x1 | 0x8 }), busy: false });
    }
  }

  private lightingPass() { return new ScreenPass('lighting', 'lighting.wgsl', ['t', 't', 't', 'td', 't', 't', 't', 't'], [HDR], { frame: this.frameLayout, extra: [this.emptyLayout, this.liteLayout], defs: { NOSKY: this.lite, CONTACT: this.q.tier !== 'low' } }); }
  private applying = 0;
  /** Change the quality while the game runs (settings page). Shadows, reflections, occlusion, bounce, relief, number of lights, filtering and picture size follow within a second; the texture store and geometry pages keep the size they were made with until the next start.
   *  `next` may be the object the settings hold: it is compared with a copy of what is in use. */
  async applyQuality(next: Quality) {
    const q = this.q, was = this.inUse, diff = (...k: (keyof Quality)[]) => k.some(x => String(was[x]) !== String(next[x])), tier = diff('tier');
    if (next !== q) Object.assign(q, next);
    if (this.lite) q.texLayers = [0, ...q.texLayers.slice(1)];
    this.inUse = { ...q };
    if (diff('cascades', 'shadowRes', 'shadowDist', 'shadowLights')) { this.shadows.rebuild(); this.far = this.shadows.far; this.cut = true; }
    if (diff('rescue')) this.scene.setLeaf(q.rescue ? .6 : 1);
    if (diff('maxLights')) this.lights.setMax(q.maxLights);
    if (diff('aniso')) { this.aniso = device.createSampler({ magFilter: 'linear', minFilter: 'linear', mipmapFilter: 'linear', addressModeU: 'repeat', addressModeV: 'repeat', addressModeW: 'repeat', maxAnisotropy: q.aniso }); this.scene.refresh(); }
    if (diff('renderScale', 'dynamicRes', 'tier', 'rescue')) { this.scale = q.renderScale; if (this.t) this.resize(this.t.ow, this.t.oh); }
    if (tier || diff('ao', 'ssr', 'ssgi')) { // new shader variants are compiled in the background, the old ones draw until they are ready
      const my = ++this.applying, s = new ScreenLight(this, this.city), l = tier ? this.lightingPass() : this.pLight, p = tier ? this.makePipes() : this.pipes;
      await pipelinesReady();
      if (my !== this.applying || this.dead) { s.free(); return; }
      const o = this.screen; this.screen = s; this.pLight = l; this.pipes = p; if (this.t) s.resize(); o.free(); this.cut = true;
    }
  }
  /** settings the passes were made with */ private inUse!: Quality;
  /** true = nobody sees the picture (full map, menu that covers everything): nothing is drawn, the last frame stays on screen */ hold = false; private held = false;

  // ------------------------------------------------------------------------------------------------ public helpers
  passGroup(c: number) { return this.shadows.group(c); }
  addFeature(f: Feature) { this.features.push(f); f.init?.(this); if (this.t) f.resize?.(this); }
  sceneGroup(identity: boolean) { return this.scene.group(identity, this.aniso); }
  /** scene layout, group and shader defines for pipelines that also bind the light group (glass, particles with scene materials): on adapters with 16 textures per stage it has albedo maps only */
  get fwdLayout() { return this.lite ? this.scene.layoutLite : this.scene.layout; } get fwdDefs(): Record<string, any> { return this.lite ? { LITE: true } : {}; }
  fwdGroup(identity: boolean) { return this.lite ? this.scene.groupLite(identity, this.aniso) : this.scene.group(identity, this.aniso); }
  /** call before direct draws whose firstInstance is an instance index (only matters on adapters without indirect-first-instance) */
  directDraw(pass: GPURenderPassEncoder) { if (!caps.indirectFirst) pass.setVertexBuffer(2, this.scene.identity); }
  get shadowTex() { return this.shadows.tex; } get shadowU() { return this.shadows.su; } get sh() { return this.shBuf; }
  get envCube(): GPUTextureView { return (this.envTex as any)._cube ??= this.envTex.createView({ dimension: 'cube' }); }
  put(name: string, a: ArrayLike<number>) { this.F.set(a as any, FO[name]); }
  setPlayer(p: V3, r: number) { this.put('player', [p[0], p[1], p[2], r]); }
  resetHistory() { this.cut = true; }
  /** run something right after the command buffer of this frame was submitted */
  after(f: () => void) { this.later.push(f); }
  private desc(o: PipeDesc): GPURenderPipelineDescriptor {
    const buffers: (GPUVertexBufferLayout | null)[] = [{ arrayStride: VSTRIDE, attributes: [{ shaderLocation: 0, offset: 0, format: 'uint16x4' }, { shaderLocation: 1, offset: 8, format: 'snorm8x4' }, { shaderLocation: 2, offset: 12, format: 'float32x2' }, { shaderLocation: 3, offset: 20, format: 'unorm8x4' }, { shaderLocation: 4, offset: 24, format: 'unorm8x4' }] }];
    if (o.skin) buffers.push({ arrayStride: SSTRIDE, attributes: [{ shaderLocation: 5, offset: 0, format: 'uint8x4' }, { shaderLocation: 6, offset: 4, format: 'unorm8x4' }] });
    if (!caps.indirectFirst) { if (!o.skin) buffers.push(null); buffers.push({ arrayStride: 4, stepMode: 'instance', attributes: [{ shaderLocation: 7, offset: 0, format: 'uint32' }] }); }
    return {
      label: o.label, layout: device.createPipelineLayout({ bindGroupLayouts: o.layouts }), vertex: { module: o.module, entryPoint: o.vs ?? 'vs', buffers }, fragment: o.fs === '' ? undefined : { module: o.module, entryPoint: o.fs ?? 'fs', targets: o.targets },
      primitive: { topology: 'triangle-list', cullMode: o.cull ?? 'back', frontFace: 'ccw' }, depthStencil: { format: DEPTH, depthCompare: 'greater', depthWriteEnabled: o.depthWrite ?? true, depthBias: o.bias ?? 0, depthBiasSlopeScale: o.slope ?? 0 }
    };
  }
  /** a geometry pipeline for custom features: same vertex layout and groups as the scene */
  pipeline(o: PipeDesc) { return device.createRenderPipeline(this.desc(o)); }
  /** same, compiled in the background: call get() when drawing */
  geoPipe(o: PipeDesc) { return new LazyPipe<GPURenderPipeline>(this.desc(o), 'render'); }

  private makePipes(): Record<string, PipeSet> {
    const P: Record<string, PipeSet> = {};
    const pom = { low: 0, medium: 0, high: 10, ultra: 18 }[this.q.tier]; // steps of relief mapping
    const main = [this.frameLayout, this.scene.layout], sh = [...main, this.passLayout], T: GPUColorTargetState[] = GB.map(format => ({ format }));
    const defs = (c: string, skin: boolean, fade: boolean) => ({ ...(skin ? { SKIN: true } : {}), ...(c === 'masked' || c === 'foliage' ? { MASKED: true } : {}), ...(c === 'foliage' ? { FOLIAGE: true } : {}), ...(fade ? { FADE: true } : {}), ...(c === 'opaque' && !skin && pom ? { POM: pom } : {}) });
    const cls = (mk: (skin: boolean, fade: boolean) => LazyPipe<GPURenderPipeline>): PipeSet => { const a = mk(false, false), b = mk(false, true), c = mk(true, true); return { get solid() { return a.get(); }, get stat() { return b.get(); }, get skin() { return c.get(); } }; };
    for (const c of SOLID) {
      P['m:' + c] = cls((skin, fade) => this.geoPipe({ label: `gb-${c}`, module: shader('gbuffer.wgsl', defs(c, skin, fade)), targets: T, skin, layouts: main, cull: c === 'opaque' ? 'back' : 'none' }));
      const s = cls(skin => this.geoPipe({ label: `sh-${c}`, module: shader('gbuffer.wgsl', { ...defs(c, skin, false), SHADOW: true }), targets: [], fs: c === 'opaque' ? '' : 'fs', skin, layouts: sh, cull: 'none', bias: -2, slope: -1.6 }));
      P['s:' + c] = s;
    }
    const ab: GPUBlendState = { color: { srcFactor: 'src-alpha', dstFactor: 'one-minus-src-alpha' }, alpha: { srcFactor: 'zero', dstFactor: 'one' } };
    const DT: GPUColorTargetState[] = [{ format: GB[0], blend: ab, writeMask: 7 }, { format: GB[1], blend: ab, writeMask: 7 }, { format: GB[2], writeMask: 0 }, { format: GB[3], writeMask: 0 }, { format: GB[4], blend: ab, writeMask: 7 }];
    P['m:decal'] = cls(skin => this.geoPipe({ label: 'decal', module: shader('gbuffer.wgsl', { DECAL: true, ...(skin ? { SKIN: true } : {}) }), targets: DT, skin, layouts: main, cull: 'none', depthWrite: false, bias: 60, slope: 2 }));
    const pre: GPUBlendState = { color: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha' }, alpha: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha' } };
    const lay = [this.frameLayout, this.fwdLayout, this.lightLayout, ...(this.lite ? [] : [this.city.layout])];
    P['m:glass'] = cls(skin => this.geoPipe({ label: 'glass', module: shader('forward.wgsl', { ...this.fwdDefs, CG: 3, ...(skin ? { SKIN: true } : {}) }), targets: [{ format: HDR, blend: pre }], skin, layouts: lay, cull: 'none', depthWrite: false }));
    return P;
  }

  resize(cw: number, ch: number) {
    const ow = Math.max(16, cw | 0), oh = Math.max(16, ch | 0);
    if (this.q.dynamicRes) {
      const { min, max } = scaleRange(this.q, oh);
      this.scale = clamp(this.scale, min, max);
    }
    const w = Math.max(16, Math.round(ow * this.scale / 2) * 2), h = Math.max(16, Math.round(oh * this.scale / 2) * 2), old = this.t;
    if (old && old.w === w && old.h === h && old.ow === ow && old.oh === oh) return;
    const RT = GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING, RS = RT | GPUTextureUsage.STORAGE_BINDING, keep = old && old.ow === ow && old.oh === oh;
    if (!keep) { this.canvas.width = ow; this.canvas.height = oh; this.cut = true; }
    const g = (f: GPUTextureFormat, label: string, u = RT, W = w, H = h) => tex2D(W, H, f, u, { label }), bloom: GPUTexture[] = keep ? old!.bloom : [];
    if (!keep) { let bw = ow >> 1, bh = oh >> 1; for (let i = 0; i < 6; i++) { bloom.push(g(HDR, 'bloom' + i, i === 5 ? RT | GPUTextureUsage.COPY_SRC /* the watchdog reads it */ : RT, bw, bh)); bw = Math.max(2, bw >> 1); bh = Math.max(2, bh >> 1); } }
    this.t = { w, h, ow, oh, a: g(GB[0], 'gA'), n: g(GB[1], 'gN'), m: g(GB[2], 'gM'), v: g(GB[3], 'gV'), e: g(GB[4], 'gE'), hdr: g(HDR, 'hdr'), hdr2: g(HDR, 'hdr2', RS | GPUTextureUsage.COPY_SRC), depth: g(DEPTH, 'depth'), hist: keep ? old!.hist : [g(HDR, 'hist0', RS | GPUTextureUsage.COPY_SRC, ow, oh), g(HDR, 'hist1', RS | GPUTextureUsage.COPY_SRC, ow, oh)], bloom };
    if (old) { const dead = [old.a, old.n, old.m, old.v, old.e, old.hdr, old.hdr2, old.depth, ...(keep ? [] : [...old.hist, ...old.bloom])]; setTimeout(() => dead.forEach(t => t.destroy()), 300); }
    this.cull.resize(); this.screen.resize(); this.temporal.resize();
    for (const f of this.features) f.resize?.(this);
  }

  // ------------------------------------------------------------------------------------------------ view
  setPlanes(v: number, m: M4, openNear: boolean) {
    // left, right, bottom, top: row 3 ± row 0 or 1; near: row 3 − row 2; far: row 2
    const P = this.planes;
    for (let i = 0; i < 6; i++) {
      const o = v * 24 + i * 4, r = i < 2 ? 0 : i < 4 ? 1 : 2, w = i === 5 ? 0 : 1, s = i === 0 || i === 2 || i === 5 ? 1 : -1;
      const a = w * m[3] + s * m[r], b = w * m[7] + s * m[4 + r], c = w * m[11] + s * m[8 + r], d = w * m[15] + s * m[12 + r], l = Math.sqrt(a * a + b * b + c * c);
      if (l < 1e-9 || (i === 4 && openNear)) { P[o] = P[o + 1] = P[o + 2] = 0; P[o + 3] = 1; } else { P[o] = a / l; P[o + 1] = b / l; P[o + 2] = c / l; P[o + 3] = d / l; }
    }
  }
  /** AABB test (world coordinates) against view v (0 = camera, 1.. = sun cascades) */
  inView(v: number, mn: ArrayLike<number>, mx: ArrayLike<number>) {
    const c = this.view.pos, P = this.planes, o = v * 24;
    for (let i = 0; i < 6; i++) { const q = o + i * 4, a = P[q], b = P[q + 1], d = P[q + 2]; if (a * ((a > 0 ? mx[0] : mn[0]) - c[0]) + b * ((b > 0 ? mx[1] : mn[1]) - c[1]) + d * ((d > 0 ? mx[2] : mn[2]) - c[2]) + P[q + 3] < 0) return false; }
    return true;
  }
  /** false when a box is certainly not on screen: outside the view or completely behind buildings. Cheap; use it to skip animation, sounds, effects */
  visible(mn: ArrayLike<number>, mx: ArrayLike<number>) { return this.inView(0, mn, mx) && !this.cull.hidden(mn, mx); }

  private fillFrame(dt: number, jump: boolean) {
    const { w, h, ow, oh } = this.t, V = this.view, e = this.env, asp = ow / oh, near = V.near ?? .08;
    const f = v3.norm([0, 0, 0], V.fwd), r = v3.norm([0, 0, 0], v3.cross([0, 0, 0], f, V.up ?? [0, 1, 0])), u = v3.cross([0, 0, 0], r, f);
    this.fwd = f;
    const view = new Float32Array([r[0], u[0], -f[0], 0, r[1], u[1], -f[1], 0, r[2], u[2], -f[2], 0, 0, 0, 0, 1]), proj = mat4.persp(new Float32Array(16), V.fov, asp, near);
    const ph = Math.max(8, Math.round(8 * (ow / w) * (oh / h))), k = this.frame % ph + 1, hal = (i: number, b: number) => { let f = 1, r = 0; while (i > 0) { f /= b; r += f * (i % b); i = Math.floor(i / b); } return r; };
    const jx = this.off.has('taa') ? 0 : (hal(k, 2) - .5) * 2 / w, jy = this.off.has('taa') ? 0 : (hal(k, 3) - .5) * 2 / h, pj = proj.slice();
    pj[8] = -jx; pj[9] = -jy;
    const vpN = mat4.mul(new Float32Array(16), proj, view) as Float32Array, vpJ = mat4.mul(new Float32Array(16), pj, view) as Float32Array, c = V.pos, ty = Math.tan(V.fov / 2);
    if (this.cut) { this.prevVP.set(vpN); this.prevCam = [c[0], c[1], c[2]]; this.prevJ = [jx, jy]; }
    this.put('viewProj', vpJ); this.put('viewProjNJ', vpN); this.put('prevViewProjNJ', this.prevVP); this.put('invViewProj', mat4.invert(new Float32Array(16), vpJ)); this.put('invViewProjNJ', mat4.invert(new Float32Array(16), vpN)); this.put('view', view); this.put('proj', proj);
    this.put('cam', [c[0], c[1], c[2], e.time % 3600]); this.put('camDelta', [c[0] - this.prevCam[0], c[1] - this.prevCam[1], c[2] - this.prevCam[2], dt]);
    this.put('camF', [...f, near]); this.put('camR', [...r, ty * asp]); this.put('camU', [...u, ty]); this.put('res', [w, h, 1 / w, 1 / h]); this.put('out', [ow, oh, 1 / ow, 1 / oh]); this.put('jitter', [jx, jy, ...this.prevJ]);
    this.put('misc', [this.cut ? 0 : 1 + this.frame % 65535, e.tod, e.night, e.lamps]); this.put('sunDir', [...v3.norm([0, 0, 0], e.sunDir), e.moon ? 1 : 0]); this.put('sunLux', [...e.sunLux as number[], e.sunRadius]); this.put('skyLux', [...e.skyLux as number[], e.skyGlow]);
    this.put('interior', [...e.interior as number[], e.lampLux]); this.put('lampCol', [...e.lampCol as number[], 1]); this.put('fog', [e.fogDensity, e.fogFalloff, 0, e.fogG]); this.put('fogCol', [...e.fogCol as number[], e.mie]); this.put('weather', [e.wet, e.rain, e.cloud, e.puddles]); this.put('wind', [e.wind[0], e.wind[1], e.windK, V.followPlayer ? 1 : 0]);
    this.put('debug', [this.debugMode, w / ow * .72, Math.min(30, this.sinceCut < 20 ? 3 + this.sinceCut * .1 : 5 + (this.sinceCut - 20) * .6) /* short memory while the light of the new place still settles: no rims of the old brightness around things */, e.indoors ?? 0]);
    this.gi.prepare(this.cut, jump); this.city.uniforms();
    device.queue.writeBuffer(this.ubo, 0, this.F as any);
    this.setPlanes(0, vpN, false);
    this.cull.camera(this.prevVP, this.prevCam);
    this.prevVP.set(vpN); this.prevCam = [c[0], c[1], c[2]]; this.prevJ = [jx, jy];
    return asp;
  }

  // ------------------------------------------------------------------------------------------------ light inputs
  /** compute = second cache; env false = inside the passes that write the environment cube itself */
  private lg(compute = false, env = true, lite = false): GPUBindGroup {
    const s = this.slots, cube = env ? this.envCube : (this.dummy.cube as any)._cube ??= this.dummy.cube.createView({ dimension: 'cube' }), v3d = (t: GPUTexture) => (t as any)._v3 ??= t.createView({ dimension: '3d' });
    const on = this.gi.on, l: Res[] = [this.lights.buf, this.clusterBuf, this.shadows.su, this.shadows.view, cube, env ? this.shBuf : this.lights.buf, on ? this.gi.view(0) : v3d(this.dummy.g0), on ? this.gi.view(1) : v3d(this.dummy.g0), this.city.farS, this.lutT, this.lutS, this.cloudTex, v3d(s.fog)];
    if (lite && this.lite) { l[9] = l[10] = l[12] = null; return this.liteCache.get(l); }
    return (compute ? this.lightCacheC : this.lightCache).get(l);
  }
  get lightGroup() { return this.lg(); }
  /** timestamp writes for a pass, summed per name in stats.gpu */
  ts(name: string): any { if (!this.qs || this.qn.length >= 62) return undefined; const i = this.qn.length * 2; this.qn.push(name); return { querySet: this.qs, beginningOfPassWriteIndex: i, endOfPassWriteIndex: i + 1 }; }

  private updateEnv(enc: GPUCommandEncoder) {
    const FG = this.frameGroup, z = this.dummy.zero;
    if (Math.abs(this.env.mie - this.mieKey) > .02) { this.mieKey = this.env.mie; this.cTrans.run(enc, [this.lutT, z, z], 32, 8, 1, { frame: FG }); this.cMulti.run(enc, [this.lutM, this.lutT, z], 4, 4, 1, { frame: FG }); }
    this.cSky.run(enc, [this.lutS, this.lutT, this.lutM], 24, 18, 1, { frame: FG });
    if (this.frame % 8 === 0 || this.cut) this.cCloud.run(enc, [this.cloudTex], 32, 32, 1, { frame: FG });
    const o = () => ({ frame: FG, extra: [this.emptyGroup, this.lg(true, false)] }), nMip = 6;
    if (!this.envU.length) for (let i = 0; i < 6 * (nMip + 1); i++) { const f = i % 6, m = Math.floor(i / 6), ab = new ArrayBuffer(16), F = new Float32Array(ab); new Uint32Array(ab)[0] = f; F[1] = m === nMip ? 0 : m / 5; F[2] = m === nMip ? 64 : 128 >> m; F[3] = m; this.envU.push(buffer(16, BU.U, 'envU', new Uint8Array(ab))); }
    const X = this as any, cu = X._sc ??= this.envSrc.createView({ dimension: 'cube' }), dc = X._dcube ??= this.dummy.cube.createView({ dimension: 'cube' }), mv = (m: number) => (X._mv ??= [])[m] ??= this.envTex.createView({ dimension: '2d-array', baseMipLevel: m, mipLevelCount: 1 }), sv = X._sv ??= this.envSrc.createView({ dimension: '2d-array' }), junk = X._junk ??= buffer(9 * 16, BU.S);
    const step = (k: number) => {
      if (k < 6) { this.cCap.run(enc, [mv(0), this.envU[k], dc, junk], 16, 16, 1, o()); this.cCap.run(enc, [sv, this.envU[36 + k], dc, junk], 8, 8, 1, o()); }
      else if (k < 12) { const f = k - 6; for (let m = 1; m < nMip; m++) { const n = Math.ceil((128 >> m) / 8); this.cFil.run(enc, [mv(m), this.envU[m * 6 + f], cu, junk], n, n, 1, o()); } }
      else this.cSh.run(enc, [X._ds ??= tex2D(1, 1, HDR, GPUTextureUsage.STORAGE_BINDING, { layers: 1 }).createView({ dimension: '2d-array' }), this.envU[0], dc, this.shBuf], 1, 1, 1, o());
    };
    if (this.cut || this.envStep < 0) { for (let k = 0; k < 13; k++) step(k); this.envStep = 0; } else { step(this.envStep % 13); this.envStep++; }
  }

  // ------------------------------------------------------------------------------------------------ geometry
  private listChunks(views: number) {
    const cam = this.view.pos, L = this.chunkLists, near = 1 / this.q.detail;
    for (const l of L) l.length = 0;
    this.ownChunks.length = 0;
    let culled = 0;
    for (const c of this.scene.chunks) {
      if (!c.visible) continue;
      const mn = c.min, mx = c.max, dx = Math.max(mn[0] - cam[0], 0, cam[0] - mx[0]), dy = Math.max(mn[1] - cam[1], 0, cam[1] - mx[1]), dz = Math.max(mn[2] - cam[2], 0, cam[2] - mx[2]), d = Math.sqrt(dx * dx + dy * dy + dz * dz);
      if (d < c.minDist || d >= c.maxDist || (d * near >= c.maxDist && c.maxDist < 900)) continue;
      c.sort = d;
      if (this.inView(0, mn, mx)) { if (d > 4 && this.cull.hidden(mn, mx)) culled++; else (c.own ? this.ownChunks : L[0]).push(c); }
      if (!c.shadow) continue;
      const s = Math.max(mx[0] - mn[0], mx[1] - mn[1], mx[2] - mn[2]);
      for (let v = 1; v < views; v++) if (this.shadows.due[v - 1] && (v < 2 || s >= this.shadows.texel(v - 1) * 3) && this.inView(v, mn, mx)) L[v].push(c);
    }
    L[0].sort((a, b) => a.sort - b.sort); this.ownChunks.sort((a, b) => a.sort - b.sort);
    this.stats.chunks = L[0].length + this.ownChunks.length; this.stats.culled = culled;
  }
  /** draw the chunk parts of one class. Expects frame and scene groups (identity) to be set */
  drawChunks(pass: GPURenderPassEncoder, list: Chunk[], cls: MatClass, set: PipeSet) {
    const G = this.scene.geo.pages, back = cls === 'glass' || cls === 'decal', n = list.length;
    let page = -1, pipe = 0;
    if (n) this.directDraw(pass);
    for (let k = 0; k < n; k++) {
      const c = list[back ? n - 1 - k : k];
      for (const p of c.parts) {
        if (p.cls !== cls) continue;
        const want = c.fade < 1 ? 2 : 1;
        if (pipe !== want) { pass.setPipeline(want === 2 ? set.stat : set.solid); pipe = want; }
        if (p.geo.page !== page) { page = p.geo.page; pass.setVertexBuffer(0, G[page].vb); pass.setIndexBuffer(G[page].ib, 'uint32'); }
        pass.drawIndexed(p.geo.icount, 1, p.geo.ibase, p.geo.vbase, c.slot);
        this.stats.draws++;
      }
    }
  }
  /** draw the culled instances of view v, class ci. Expects the frame group to be set; sets the scene group */
  drawBuckets(pass: GPURenderPassEncoder, v: number, ci: number, set: PipeSet, lite = false) {
    const S = this.scene, L = S.lists[v][ci], G = S.geo.pages;
    if (!L.length) return;
    pass.setBindGroup(1, lite ? this.fwdGroup(false) : this.sceneGroup(false));
    let page = -1, skin = -1;
    for (const b of L) {
      const B = S.buckets[b], k = B.skin ? 1 : 0;
      if (k !== skin) { skin = k; pass.setPipeline(k ? set.skin : set.stat); page = -1; }
      if (B.geo.page !== page) { page = B.geo.page; pass.setVertexBuffer(0, G[page].vb); pass.setIndexBuffer(G[page].ib, 'uint32'); if (k) pass.setVertexBuffer(1, G[page].sb!); }
      this.cull.draw(pass, v, b);
      this.stats.draws++;
    }
  }

  // ------------------------------------------------------------------------------------------------ frame
  render(view: RView, dt: number, out?: GPUTexture) {
    if (this.dead) return;
    if (this.hold && !out) { this.held = true; return; }
    if (this.held) { this.held = false; this.cut = true; }
    const t0 = performance.now(), S = this.scene, T = this.t, FG = this.frameGroup, q = this.q;
    this.view = view; this.qn = []; this.stats.draws = 0;
    // a jump of the time of day or weather (sleeping, cutscenes) is a cut for everything that converges over time
    const ev = this.env, sd = ev.sunDir, day = Math.log2(ev.sunLux[1] * Math.max(0, sd[1]) + ev.skyLux[1] + .05), p0 = this.sky0;
    const jump = p0[0] > -1e8 && (Math.abs(day - p0[0]) > .7 || (sd[0] * p0[1] + sd[1] * p0[2] + sd[2] * p0[3] < .9985 && Math.abs(ev.sunLux[1]) > 5));
    this.sky0 = [day, sd[0], sd[1], sd[2]];
    // the camera stands somewhere else (door to door travel, another shot) and nobody said so
    if (this.frame > 2 && Math.hypot(view.pos[0] - this.prevCam[0], view.pos[1] - this.prevCam[1], view.pos[2] - this.prevCam[2]) > 6 + 80 * dt) this.cut = true;
    if (jump) this.cut = true;
    if (this.cut) {
      this.sinceCut = 0;
      if (this.frame < 2) { const e = this.env, L = (e.sunLux[1] * Math.max(0, e.sunDir[1]) + e.skyLux[1]) * .2 / Math.PI + e.lamps * 1.5 + .02, x = .16 / L; device.queue.writeBuffer(this.ex, 0, new Float32Array([x, x, Math.log2(L), x])); }
    } else this.sinceCut++;
    this.tex.pump(this.cut ? 1 << 30 : 14 << 20);
    this.gi.on = !this.off.has('gi');
    this.city.prepare(this.cut);
    const asp = this.fillFrame(dt, jump), views = 1 + q.cascades, cut = this.cut;
    this.shadows.update(view.fov, asp, cut);
    // local lights: choose, give shadow maps, upload
    const picked = this.lights.pick(view.pos, view.fwd, this.env.lamps, q.rescue ? 200 : 320);
    this.shadows.assign(this.off.has('local') ? [] : picked, dt, cut);
    this.stats.lights = this.lights.upload();
    // culling
    this.cull.horizon();
    const lodK = Math.tan(view.fov / 2) / .6 / q.detail, V = this.viewV;
    for (let v = 0; v < views; v++) V.set(v ? [this.shadows.due[v - 1] ? this.far[v - 1] * 1.25 + 60 : -1, 1.35 * lodK + v * .35, 1, .0018 * v] : [2500, lodK, 0, .0011 * lodK], v * 4);
    S.gather(view.pos, views, this.planes, V, this.cull);
    this.listChunks(views);
    S.flush();
    const enc = device.createCommandEncoder({ label: 'frame' });
    this.cull.run(enc, views, V);
    this.updateEnv(enc);
    device.queue.writeBuffer(this.clusterU, 0, new Uint32Array([this.lights.count, 0, 0, 0]));
    this.cluster.run(enc, [this.lights.buf, this.clusterBuf, this.clusterU], 6, 4, 6, { frame: FG, ts: this.ts('cluster') });
    for (const f of this.features) f.pre?.(this, enc);
    this.city.render(enc);
    if (this.gi.on) this.gi.update(enc, dt, cut);
    this.shadows.renderSun(enc);
    this.shadows.renderLocal(enc, cut);
    this.shadows.upload();
    S.dirty.length = 0;
    // G-buffer
    const cl = this.chunkLists[0], dv = viewOf(T.depth), gC = this.sceneGroup(true);
    {
      const p = enc.beginRenderPass({ label: 'gbuffer', colorAttachments: [T.a, T.n, T.m, T.v, T.e].map(t => ({ view: viewOf(t), loadOp: 'clear', storeOp: 'store', clearValue: [0, 0, 0, 0] } as any)), depthStencilAttachment: { view: dv, depthClearValue: 0, depthLoadOp: 'clear', depthStoreOp: 'store' }, timestampWrites: this.ts('gbuffer') });
      const base = () => { p.setBindGroup(0, FG); p.setBindGroup(1, gC); this.directDraw(p); };
      SOLID.forEach((k, ci) => { base(); this.drawChunks(p, cl, k, this.pipes['m:' + k]); this.drawBuckets(p, 0, ci, this.pipes['m:' + k]); });
      for (const f of this.features) if (f.gbuffer) { base(); f.gbuffer(this, p); }
      base(); this.drawChunks(p, cl, 'decal', this.pipes['m:decal']); this.drawBuckets(p, 0, CLASSES.indexOf('decal'), this.pipes['m:decal']);
      p.end();
    }
    for (const f of this.features) f.mid?.(this, enc);
    this.cull.buildHiZ(enc);
    this.screen.run(enc, cut);
    // lighting
    const W = this.dummy.white, Z = this.dummy.zero, lit = [this.emptyGroup, this.lg(false, true, true)], full = [this.emptyGroup, this.lg()];
    this.pLight.run(enc, [T.hdr], [T.a, T.n, T.m, T.depth, this.slots.ao ?? this.screen.ao ?? W, this.screen.gi ?? Z, this.slots.refl ?? this.screen.refl ?? Z, T.e], { frame: FG, extra: lit, ts: this.ts('lighting') });
    this.pSky.run(enc, [T.hdr], [T.depth], { frame: FG, extra: full, load: true, ts: this.ts('sky') });
    this.pHaze.run(enc, [T.hdr2], [T.hdr, T.depth], { frame: FG, extra: full, ts: this.ts('haze') });
    for (const f of this.features) f.water?.(this, enc);
    {
      const p = enc.beginRenderPass({ label: 'forward', colorAttachments: [{ view: viewOf(T.hdr2), loadOp: 'load', storeOp: 'store' }], depthStencilAttachment: { view: dv, depthReadOnly: true }, timestampWrites: this.ts('forward') });
      // Vehicles and other features supply their own group 3. Restore the entire
      // glass pipeline layout before each hook, including skinned debris.
      const forwardBase = () => {
        p.setBindGroup(0, FG); p.setBindGroup(1, this.fwdGroup(true)); p.setBindGroup(2, full[1]);
        if (!this.lite) p.setBindGroup(3, this.city.group());
        this.directDraw(p);
      };
      forwardBase();
      this.drawChunks(p, cl, 'glass', this.pipes['m:glass']); this.drawBuckets(p, 0, CLASSES.indexOf('glass'), this.pipes['m:glass'], true);
      for (const f of this.features) if (f.forward) { forwardBase(); f.forward(this, p); }
      p.end();
    }
    let hdr: GPUTexture = T.hdr2;
    for (const f of this.features) hdr = f.hdr?.(this, enc, hdr) || hdr;
    let col = this.sharp = this.temporal.run(enc, hdr, cut);
    for (const f of this.features) col = f.post?.(this, enc, col) || col;
    this.postfx.run(enc, dt, hdr, col, out ? viewOf(out) : this.ctx.getCurrentTexture().createView());
    this.shown = col; this.shownAt = S.ticks;
    // timings
    const rd = this.qs && this.qn.length ? this.qread.find(q => !q.busy) : null, names = this.qn.slice();
    if (rd) { enc.resolveQuerySet(this.qs!, 0, names.length * 2, this.qbuf!, 0); enc.copyBufferToBuffer(this.qbuf!, 0, rd.b, 0, 1024); }
    device.queue.submit([enc.finish()]);
    for (const f of this.later.splice(0)) f();
    if (rd) this.readTimes(rd, names);
    this.cut = false; this.frame++;
    this.stats.cpuRaw = performance.now() - t0; this.stats.cpu = (this.stats.cpu || 0) * .9 + this.stats.cpuRaw * .1;
  }
  private readTimes(rd: { b: GPUBuffer; busy: boolean }, names: string[]) {
    rd.busy = true;
    rd.b.mapAsync(1).then(() => {
      const a = new BigUint64Array(rd.b.getMappedRange()), sum: Record<string, number> = {};
      names.forEach((n, i) => { const ms = Number(a[i * 2 + 1] - a[i * 2]) / 1e6; if (ms >= 0 && ms < 200) sum[n] = (sum[n] ?? 0) + ms; });
      for (const k in this.stats.gpu) if (!(k in sum)) this.stats.gpu[k] *= .9;
      for (const k in sum) this.stats.gpu[k] = (this.stats.gpu[k] ?? sum[k]) * .9 + sum[k] * .1;
      if (names.length) { let lo = 0n, hi = 0n; for (let i = 0; i < names.length; i++) { const x = a[i * 2], y = a[i * 2 + 1]; if (!x || y < x) continue; /* a pass that asked for a slot and was not run */ if (!lo || x < lo) lo = x; if (y > hi) hi = y; } const tot = Number(hi - lo) / 1e6; if (tot > 0 && tot < 500) { this.stats.gpuFrame = this.frame; this.stats.gpuRaw = tot; this.stats.gpuMs = (this.stats.gpuMs ?? tot) * .9 + tot * .1; } }
      rd.b.unmap(); rd.busy = false;
    }).catch(() => { rd.busy = false; });
  }
  private shown: GPUTexture | null = null; private shownAt = -1; /** upscaled picture before lens effects */ private sharp: GPUTexture | null = null;
  /** Last fully rendered frame, before the browser compositor. Intended for offline capture. */
  async readFrame(): Promise<ImageData> {
    const { ow, oh } = this.t, tx = tex2D(ow, oh, this.format, GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.COPY_SRC);
    const bpr = Math.ceil(ow * 4 / 256) * 256, b = device.createBuffer({ size: bpr * oh, usage: 0x1 | 0x8 }), enc = device.createCommandEncoder();
    if (this.shown && this.shownAt === this.scene.ticks) this.postfx.present(enc, this.shown, viewOf(tx)); else this.render(this.view, 0, tx);
    enc.copyTextureToBuffer({ texture: tx }, { buffer: b, bytesPerRow: bpr }, [ow, oh]);
    device.queue.submit([enc.finish()]);
    await b.mapAsync(1);
    const src = new Uint8Array(b.getMappedRange()), px = new Uint8ClampedArray(ow * oh * 4), sw = this.format.startsWith('bgra');
    for (let y = 0; y < oh; y++) for (let x = 0; x < ow; x++) { const i = y * bpr + x * 4, o = (y * ow + x) * 4; px[o] = src[i + (sw ? 2 : 0)]; px[o + 1] = src[i + 1]; px[o + 2] = src[i + (sw ? 0 : 2)]; px[o + 3] = 255; }
    b.unmap(); b.destroy(); tx.destroy();
    return new ImageData(px, ow, oh);
  }
  async capture(type = 'image/png'): Promise<Blob> {
    const image = await this.readFrame();
    const c = new OffscreenCanvas(image.width, image.height);
    c.getContext('2d')!.putImageData(image, 0, 0);
    return c.convertToBlob({ type, quality: .92 });
  }
  /** graphics memory in use (MB): total and the largest owners */
  memory(n = 24): Record<string, number> { const o: Record<string, number> = { total: Math.round(vram.total / 1e6) }; for (const [k, v] of [...vram.by].sort((a, b) => b[1] - a[1]).slice(0, n)) o[k] = +(v / 1e6).toFixed(1); return o; }
  /** spot meter: luminance (nits) at places of the picture given as 0..1 pairs [u, v, u, v, …]; also exposure (display white = 1) and its EV */
  async meter(uv: number[]): Promise<{ nits: number[]; exposure: number; ev: number }> {
    const { w, h, hdr2 } = this.t, n = uv.length >> 1, b = device.createBuffer({ size: 256 * n + 16, usage: 0x1 | 0x8 }), e = device.createCommandEncoder();
    for (let i = 0; i < n; i++) e.copyTextureToBuffer({ texture: hdr2, origin: [clamp(Math.floor(uv[i * 2] * w), 0, w - 1), clamp(Math.floor(uv[i * 2 + 1] * h), 0, h - 1)] }, { buffer: b, offset: 256 * i, bytesPerRow: 256 }, [1, 1]);
    e.copyBufferToBuffer(this.ex, 0, b, 256 * n, 16); device.queue.submit([e.finish()]); await b.mapAsync(1);
    const a = b.getMappedRange(), H = new Uint16Array(a), F = new Float32Array(a, 256 * n, 4), ex = F[0], half = (v: number) => { const s = v & 0x8000 ? -1 : 1, x = (v >> 10) & 31, m = v & 1023; return s * (x ? 2 ** (x - 15) * (1 + m / 1024) : m / 2 ** 24); };
    const nits = Array.from({ length: n }, (_, i) => +((half(H[i * 128]) * .2126 + half(H[i * 128 + 1]) * .7152 + half(H[i * 128 + 2]) * .0722) / ex).toPrecision(3)); b.unmap(); b.destroy();
    return { nits, exposure: ex, ev: Math.log2(1 / ex) };
  }
  /** the last picture before the film curve: linear rgb in nits, averaged over step × step pixels (tests of exposure and tone) */
  async raw(step = 4): Promise<{ w: number; h: number; exposure: number; rgb: Float32Array }> {
    const src = this.sharp ?? this.t.hdr2, W = src.width, H = src.height, bpr = Math.ceil(W * 8 / 256) * 256, b = device.createBuffer({ size: bpr * H + 16, usage: 0x1 | 0x8 }), e = device.createCommandEncoder();
    e.copyTextureToBuffer({ texture: src }, { buffer: b, bytesPerRow: bpr }, [W, H]); e.copyBufferToBuffer(this.ex, 0, b, bpr * H, 16); device.queue.submit([e.finish()]); await b.mapAsync(1);
    const u = new Uint16Array(b.getMappedRange()), exposure = new Float32Array(u.buffer, bpr * H, 4)[1] || 1, T = new Float32Array(65536), w = Math.floor(W / step), h = Math.floor(H / step), rgb = new Float32Array(w * h * 3), k = 1 / (step * step * exposure);
    for (let i = 0; i < 65536; i++) { const x = (i >> 10) & 31, m = i & 1023, v = x ? 2 ** (x - 15) * (1 + m / 1024) : m / 2 ** 24; T[i] = i & 0x8000 ? 0 : v; }
    for (let y = 0; y < h * step; y++) for (let x = 0; x < w * step; x++) { const o = (y * bpr >> 1) + x * 4, q = (Math.floor(y / step) * w + Math.floor(x / step)) * 3; for (let c = 0; c < 3; c++) rgb[q + c] += T[u[o + c]] * k; }
    b.unmap(); b.destroy(); return { w, h, exposure, rgb };
  }
  /** debug: read a GPU buffer back as floats */
  async read(b: GPUBuffer, n = 64): Promise<number[]> {
    const r = device.createBuffer({ size: n * 4, usage: 0x1 | 0x8 }), e = device.createCommandEncoder();
    e.copyBufferToBuffer(b, 0, r, 0, Math.min(n * 4, b.size));
    device.queue.submit([e.finish()]);
    await r.mapAsync(1);
    const o = [...new Float32Array(r.getMappedRange().slice(0))];
    r.destroy();
    return o;
  }
  setScale(scale: number) {
    if (scale === this.scale) return;
    this.scale = scale;
    this.resize(this.t.ow, this.t.oh);
  }
}
