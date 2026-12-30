// Thin WebGPU helpers: device creation, WGSL includes, compact bind-group descriptions, pipeline caching, fullscreen passes.
const SRC = import.meta.glob('./shaders/**/*.wgsl', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
const EXTRA: Record<string, string> = {};
export function registerShader(name: string, code: string) { EXTRA[name] = code; }

export interface Caps {
  bc: boolean; indirectFirst: boolean; timestamps: boolean; rg11: boolean; f32filter: boolean; bgraStorage: boolean; info: string; maxTex: number;
  /** granted limits that decide between code paths */ sampled: number; storage: number; colorBytes: number;
}
export let device: GPUDevice;
export let caps: Caps;
/** why the graphics card is gone, '' while it works: nothing that talks to it makes sense any more */
export let gone = '';
/** called once when the GPU device is lost for a reason we did not cause. core = the renderer stops, tells everybody (window event `garua-gpu-lost`) and shows a plain page unless f is set; f = page of the user interface */
export const onDeviceLost: { core: (reason: string) => void; f: ((reason: string) => void) | null } = { core: () => { }, f: null };
const lost = (why: string) => { if (gone) return; gone = why; onDeviceLost.core(why); onDeviceLost.f?.(why); };

/** graphics memory: bytes in use, in total and by label (digits are dropped from labels). `gfx.memory()` prints the largest */
export const vram = { total: 0, by: new Map<string, number>() };
function account(d: GPUDevice) {
  const TB: Record<string, number> = { r8unorm: 1, r8uint: 1, rg8unorm: 2, r16float: 2, r16uint: 2, rgba16float: 8, rgba32float: 16, rg32float: 8, 'bc1-rgba-unorm': .5, 'bc4-r-unorm': .5 }, note = (o: { destroy(): void }, label: string | undefined, bytes: number) => {
    const k = (label || 'unnamed').replace(/[\d_./:-]+/g, ' ').trim().split(' ')[0] || 'unnamed', add = (n: number) => { vram.total += n; vram.by.set(k, (vram.by.get(k) ?? 0) + n); }, kill = o.destroy.bind(o); let live = true;
    add(bytes); o.destroy = () => { if (live) { live = false; add(-bytes); } kill(); };
  };
  const cb = d.createBuffer.bind(d), ct = d.createTexture.bind(d);
  d.createBuffer = q => { const b = cb(q); note(b, q.label, q.size); return b; };
  d.createTexture = q => { const t = ct(q), f = q.format as string, bpp = TB[f] ?? (/^bc/.test(f) ? 1 : 4), l = t.mipLevelCount, D = t.dimension === '3d'; let n = 0; for (let i = 0; i < l; i++) n += Math.max(1, t.width >> i) * Math.max(1, t.height >> i) * (D ? Math.max(1, t.depthOrArrayLayers >> i) : t.depthOrArrayLayers); note(t, q.label, n * bpp * (t.sampleCount || 1)); return t; };
}

/** compat = behave like the weakest supported adapter (default limits, no optional features except BC) – used for tests */
export async function createDevice(compat = false): Promise<GPUDevice> {
  if (!navigator.gpu) throw new Error(self.isSecureContext ? 'WebGPU is not available in this browser. Use a recent desktop Chrome, Edge or Safari.' : 'WebGPU needs a secure page (https or localhost).');
  const ad = await navigator.gpu.requestAdapter({ powerPreference: 'high-performance' });
  if (!ad) throw new Error('No WebGPU adapter was found. Check that hardware acceleration is switched on in the browser settings.');
  const f: GPUFeatureName[] = [];
  const opt = (n: string, keep = false) => { if (ad.features.has(n as any) && (!compat || keep)) { f.push(n as any); return true; } return false; };
  const want: [string, number][] = [['maxBufferSize', 1 << 30], ['maxStorageBufferBindingSize', 1 << 30], ['maxTextureArrayLayers', 2048], ['maxColorAttachmentBytesPerSample', 64], ['maxTextureDimension2D', 8192], ['maxStorageBuffersPerShaderStage', 10], ['maxSampledTexturesPerShaderStage', 48], ['maxStorageTexturesPerShaderStage', 8], ['maxComputeWorkgroupStorageSize', 32768], ['maxComputeInvocationsPerWorkgroup', 512], ['maxComputeWorkgroupSizeX', 512]];
  const lim: any = {}, L = ad.limits as any;
  for (const [k, v] of want) lim[k] = Math.min(L[k], v);
  if (compat) { lim.maxStorageBuffersPerShaderStage = 8; lim.maxSampledTexturesPerShaderStage = 16; lim.maxStorageTexturesPerShaderStage = 4; lim.maxColorAttachmentBytesPerSample = Math.min(64, lim.maxColorAttachmentBytesPerSample); lim.maxComputeWorkgroupStorageSize = 16384; lim.maxComputeInvocationsPerWorkgroup = 256; lim.maxComputeWorkgroupSizeX = 256; }
  caps = {
    bc: opt('texture-compression-bc', true), indirectFirst: opt('indirect-first-instance'), timestamps: opt('timestamp-query'), rg11: opt('rg11b10ufloat-renderable'), f32filter: opt('float32-filterable'), bgraStorage: opt('bgra8unorm-storage'),
    info: `${ad.info?.vendor} ${ad.info?.architecture}`, maxTex: L.maxTextureDimension2D, sampled: lim.maxSampledTexturesPerShaderStage, storage: lim.maxStorageBuffersPerShaderStage, colorBytes: lim.maxColorAttachmentBytesPerSample
  };
  if (!caps.bc) throw new Error('This GPU does not support BC texture compression, which the game needs.');
  if (caps.colorBytes < 36) throw new Error('This GPU cannot draw into enough render targets at once, which the game needs.');
  // The browser words a refusal in its own way. ui/fatal.ts knows it by "adapter": a computer that gives no device cannot run the city.
  device = await ad.requestDevice({ requiredFeatures: f, requiredLimits: lim }).catch(e => { throw new Error('The WebGPU adapter gave no device: ' + (e?.message ?? e)); });
  account(device);
  device.lost.then(i => { if (i.reason !== 'destroyed') { if (!gone) console.error('[gpu] device lost', i.message); lost(i.message || 'unknown'); } });
  // a full card does not lose the device: from then on whole frames are dropped and the picture stays black. That is the end as well
  let n = 0, full = false, bad = 0;
  device.addEventListener('uncapturederror', (e: any) => {
    if (n++ < 12) console.error('[gpu]', e.error.message);
    if (e.error.constructor?.name === 'GPUOutOfMemoryError') full = true; else if (full && /CommandBuffer/.test(e.error.message) && ++bad === 60) lost('out of memory');
  });
  return device;
}

/** #include "x.wgsl", #if DEF / #if !DEF / #else / #endif, ${DEF} */
export function preprocess(name: string, defs: Record<string, any> = {}, seen = new Set<string>()): string {
  const src = EXTRA[name] ?? SRC['./shaders/' + name];
  if (src === undefined) throw new Error('shader not found: ' + name);
  if (seen.has(name)) return '';
  seen.add(name);
  const out: string[] = [], st: boolean[] = [];
  for (const line of src.split('\n')) {
    let m;
    if ((m = line.match(/^\s*#if\s+(!?)(\w+)/))) { st.push(!!defs[m[2]] !== !!m[1]); continue; }
    if (/^\s*#else/.test(line)) { st.push(!st.pop()); continue; }
    if (/^\s*#endif/.test(line)) { st.pop(); continue; }
    if (st.includes(false)) continue;
    if ((m = line.match(/^\s*#include\s+"([^"]+)"/))) { out.push(preprocess(m[1], defs, seen)); continue; }
    out.push(line.replace(/\$\{(\w+)\}/g, (_, k) => { if (!(k in defs)) throw new Error(`define ${k} missing in ${name}`); return String(defs[k]); }));
  }
  return out.join('\n');
}
const modCache = new Map<string, GPUShaderModule>();
export function shader(name: string, defs: Record<string, any> = {}): GPUShaderModule {
  // code paths for weak adapters are chosen here, so that every shader in the project gets them
  if (!caps.indirectFirst) defs = { ...defs, INSTVB: true };
  if (caps.sampled < 32) defs = { ...defs, T16: true };
  const key = name + JSON.stringify(defs);
  let m = modCache.get(key);
  if (m) return m;
  const code = preprocess(name, defs);
  m = device.createShaderModule({ label: name, code });
  modCache.set(key, m);
  m.getCompilationInfo().then(i => { const ls = code.split('\n'); for (const x of i.messages) if (x.type === 'error') console.error(`[wgsl ${name}] ${x.message}\n  ${x.lineNum}: ${ls.slice(Math.max(0, x.lineNum - 2), x.lineNum + 1).join('\n  ')}`); }).catch(() => { });
  return m;
}

/** Binding codes: u uniform · ud uniform with dynamic offset · r read-only storage · s storage · t float tex · tu unfilterable · td depth · ta 2d-array · tua unfilterable array · t3 3d · tc cube · tda depth array · ti uint tex · sf/sn/sc samplers ·
 *  w:fmt / w3:fmt / wa:fmt write-only storage textures (2d, 3d, array) · rw:fmt read-write (r32* only). Suffix @v @f @c restricts the stages, e.g. 'r@v'. '' leaves the binding number unused. */
export type Bind = string;
const V = 1, F = 2, C = 4;
export function bgl(kinds: Bind[], vis = V | F | C, label = ''): GPUBindGroupLayout {
  const entries: GPUBindGroupLayoutEntry[] = [];
  kinds.forEach((k, binding) => {
    if (!k) return;
    const [body, stages] = k.split('@'), [a, fmt] = body.split(':');
    let v = vis;
    if (stages) v = (stages.includes('v') ? V : 0) | (stages.includes('f') ? F : 0) | (stages.includes('c') ? C : 0);
    const e: any = { binding, visibility: v };
    switch (a) {
      case 'u': e.buffer = { type: 'uniform' }; break;
      case 'ud': e.buffer = { type: 'uniform', hasDynamicOffset: true }; break;
      case 'r': e.buffer = { type: 'read-only-storage' }; break;
      case 's': e.buffer = { type: 'storage' }; e.visibility = v & ~V; break;
      case 't': e.texture = {}; break;
      case 'tu': e.texture = { sampleType: 'unfilterable-float' }; break;
      case 'td': e.texture = { sampleType: 'depth' }; break;
      case 'ta': e.texture = { viewDimension: '2d-array' }; break;
      case 'tua': e.texture = { sampleType: 'unfilterable-float', viewDimension: '2d-array' }; break;
      case 't3': e.texture = { viewDimension: '3d' }; break;
      case 'tc': e.texture = { viewDimension: 'cube' }; break;
      case 'tda': e.texture = { sampleType: 'depth', viewDimension: '2d-array' }; break;
      case 'ti': e.texture = { sampleType: 'uint' }; break;
      case 'sf': e.sampler = {}; break;
      case 'sn': e.sampler = { type: 'non-filtering' }; break;
      case 'sc': e.sampler = { type: 'comparison' }; break;
      case 'w': case 'w3': case 'wa': case 'rw': e.storageTexture = { access: a === 'rw' ? 'read-write' : 'write-only', format: fmt, viewDimension: a === 'w3' ? '3d' : a === 'wa' ? '2d-array' : '2d' }; e.visibility = v & ~V; break;
      default: throw new Error('bind kind ' + k);
    }
    entries.push(e);
  });
  return device.createBindGroupLayout({ label, entries });
}

export type Res = GPUBuffer | GPUTextureView | GPUSampler | GPUTexture | GPUBufferBinding | null;
const vw = new WeakMap<GPUTexture, GPUTextureView>();
export const viewOf = (t: GPUTexture) => { let v = vw.get(t); if (!v) vw.set(t, v = t.createView()); return v; };
let uid = 1;
const UID = Symbol('uid');
const idOf = (o: any): number => o[UID] ??= uid++;
const KEY = new Float64Array(64);
/** bind groups by resource identity; null entries are skipped (unused binding numbers) */
export class BindCache {
  private m = new Map<number, { k: Float64Array; g: GPUBindGroup }[]>(); private n = 0;
  constructor(public layout: GPUBindGroupLayout, private label = '') { }
  get(res: Res[]): GPUBindGroup {
    // asked about sixty times a frame: a number as key, and no text or list is made for a group that exists
    const n = res.length;
    let hash = n;
    for (let i = 0; i < n; i++) {
      const r = res[i] as any, b = r?.buffer, id = !r ? 0 : idOf(b ?? r), at = b ? r.offset ?? 0 : 0;
      KEY[i * 2] = id; KEY[i * 2 + 1] = at;
      hash = Math.imul(hash ^ id, 0x9e3779b1) + at | 0;
    }
    let L = this.m.get(hash);
    if (L) for (const e of L) { let same = e.k.length === n * 2; for (let i = 0; same && i < n * 2; i++) same = e.k[i] === KEY[i]; if (same) return e.g; }
    if (this.n > 96) { this.clear(); L = undefined; }
    const entries: GPUBindGroupEntry[] = [];
    res.forEach((r: any, binding) => { if (r) entries.push({ binding, resource: r instanceof GPUBuffer ? { buffer: r } : r instanceof GPUTexture ? viewOf(r) : r }); });
    const g = device.createBindGroup({ label: this.label, layout: this.layout, entries }), e = { k: KEY.slice(0, n * 2), g };
    if (L) L.push(e); else this.m.set(hash, [e]);
    this.n++;
    return g;
  }
  clear() { this.m.clear(); this.n = 0; }
}

// ---- pipelines are compiled in the background (all cores) and only fall back to a blocking compile when they are used before that is done
const pending = new Set<Promise<any>>();
/** resolves when every pipeline requested so far has been compiled */
export async function pipelinesReady() { while (pending.size) await Promise.all([...pending]); }
/** Pipelines that no first picture uses, by label (recorded on Low, Medium and High). They do not stand in the line of those the first picture waits for.
 *  Whoever needs one before its turn gets it at once. */
/** smoke and dust: needed a few seconds after the start. Compiled as soon as the first picture has what it needs */
const SMOKE = /^fx-(count|sums|scan|spread|scatter|clear|deposit|resolve|light-vol|vol|sharp|down|up|haze|occ|shade|put)$/;
/** only by chance or in scenes: compiled while somebody plays, in this order */
const REST = [/^rain/, /^underwater$/, /^dof-/, /^fur$/, /^debug$/];
/** The renderer's own sky. The sky feature replaces it before the first picture (skyview2, cloudsh2, envcap2, sh2, sky2); only a run without that feature asks for it */
const SPARE = /^(skyview|cloudsh|envcap|sh|sky)$/;
const smoke: LazyPipe<any>[] = [], rest: LazyPipe<any>[] = []; let smokeOn = false, restOn = false, smokeRun = 0, restRun = 0;
const work = async (L: LazyPipe<any>[], n: (d: number) => void) => { n(1); try { for (let p; p = L.shift();) { await p.start(); await new Promise(r => setTimeout(r, 15)); } } finally { n(-1); } };
/** true while late pipelines are being compiled: pictures may take longer then, which says nothing about the computer */
export const lateBusy = () => smokeRun + restRun > 0;
/** false only while the smoke pipelines are on their way: smoke is left out for that moment, because waiting for them would stop the whole picture */
export const smokeReady = () => !smokeRun;
/** the first picture has everything it needs: now smoke and dust */
export function smokeGo() { if (smokeOn) return; smokeOn = true; for (let i = 0; i < 3; i++) void work(smoke, d => { smokeRun += d; }); }
/** somebody plays: now the rest */
export function lateGo() { smokeGo(); if (restOn) return; restOn = true; const turn = (p: LazyPipe<any>) => REST.findIndex(r => r.test(p.label)); rest.sort((a, b) => turn(a) - turn(b)); void (async () => { restRun++; try { while (smokeRun) await new Promise(r => setTimeout(r, 100)); await Promise.all([0, 1].map(() => work(rest, d => { restRun += d; }))); } finally { restRun--; } })(); }
/** these late ones belong to the first picture after all (rain): compile them now, resolves when they are there */
export async function lateNow(which: RegExp) { await Promise.all(rest.filter(p => which.test(p.label)).map(p => p.start())); }
export class LazyPipe<T extends GPURenderPipeline | GPUComputePipeline> {
  private p: T | null = null; private job: Promise<void> | null = null;
  constructor(private desc: any, private kind: 'render' | 'compute') {
    const l = desc.label ?? ''; if (SPARE.test(l)) return; if (!smokeOn && SMOKE.test(l)) { smoke.push(this); return; } if (!restOn && REST.some(r => r.test(l))) { rest.push(this); return; }
    const job = this.start().finally(() => pending.delete(job)); pending.add(job);
  }
  /** compile in the background */
  start(): Promise<void> {
    if (this.p) return Promise.resolve(); const { desc, kind } = this;
    return this.job ??= ((kind === 'render' ? device.createRenderPipelineAsync(desc) : device.createComputePipelineAsync(desc)) as Promise<any>).then(p => { this.p ??= p; }).catch(e => { if (!this.p) console.error(`[pipeline ${desc.label}]`, e?.message ?? e); });
  }
  get label(): string { return this.desc.label ?? ''; }
  get ready() { return !!this.p; }
  get(): T { return this.p ??= (this.kind === 'render' ? device.createRenderPipeline(this.desc) : device.createComputePipeline(this.desc)) as T; }
}

export const FSQ = 'fsq.wgsl';
/** Fullscreen fragment pass. group(0)=frame (optional), next groups = extra, last group = own bindings. */
export class ScreenPass {
  private lazy: { get(): GPURenderPipeline }; cache: BindCache; private gi: number;
  get pipe() { return this.lazy.get(); } set pipe(p: GPURenderPipeline) { this.lazy = { get: () => p }; }
  constructor(public name: string, file: string, kinds: Bind[], targets: (GPUTextureFormat | GPUColorTargetState)[], opt: { frame?: GPUBindGroupLayout; extra?: GPUBindGroupLayout[]; defs?: any; entry?: string; depth?: GPUDepthStencilState } = {}) {
    const l = bgl(kinds, F, name);
    this.cache = new BindCache(l, name);
    const ls = [...(opt.frame ? [opt.frame] : []), ...(opt.extra ?? []), l];
    this.gi = ls.length - 1;
    this.lazy = new LazyPipe({ label: name, layout: device.createPipelineLayout({ bindGroupLayouts: ls }), vertex: { module: shader(FSQ), entryPoint: 'vs' }, fragment: { module: shader(file, opt.defs), entryPoint: opt.entry ?? 'fs', targets: targets.map(t => typeof t === 'string' ? { format: t } : t) }, primitive: { topology: 'triangle-list' }, depthStencil: opt.depth }, 'render');
  }
  /** draw into an already open pass */
  draw(p: GPURenderPassEncoder, res: Res[], opt: { frame?: GPUBindGroup; extra?: GPUBindGroup[] } = {}) { p.setPipeline(this.pipe); let g = 0; if (opt.frame) p.setBindGroup(g++, opt.frame); for (const e of opt.extra ?? []) p.setBindGroup(g++, e); p.setBindGroup(this.gi, this.cache.get(res)); p.draw(3); }
  run(enc: GPUCommandEncoder, out: (GPUTexture | GPUTextureView)[], res: Res[], opt: { frame?: GPUBindGroup; extra?: GPUBindGroup[]; load?: boolean; ts?: any; viewport?: [number, number] } = {}) {
    const p = enc.beginRenderPass({ label: this.name, colorAttachments: out.map(t => ({ view: t instanceof GPUTexture ? viewOf(t) : t, loadOp: opt.load ? 'load' : 'clear', storeOp: 'store', clearValue: [0, 0, 0, 0] } as any)), timestampWrites: opt.ts });
    if (opt.viewport) p.setViewport(0, 0, opt.viewport[0], opt.viewport[1], 0, 1);
    this.draw(p, res, opt);
    p.end();
  }
}
export class ComputePass {
  private lazy: { get(): GPUComputePipeline }; cache: BindCache; private gi: number;
  get pipe() { return this.lazy.get(); } set pipe(p: GPUComputePipeline) { this.lazy = { get: () => p }; }
  constructor(public name: string, file: string, kinds: Bind[], opt: { frame?: GPUBindGroupLayout; extra?: GPUBindGroupLayout[]; defs?: any; entry?: string; layout?: GPUBindGroupLayout } = {}) {
    const l = opt.layout ?? bgl(kinds, C, name);
    this.cache = new BindCache(l, name);
    const ls = [...(opt.frame ? [opt.frame] : []), ...(opt.extra ?? []), l];
    this.gi = ls.length - 1;
    this.lazy = new LazyPipe({ label: name, layout: device.createPipelineLayout({ bindGroupLayouts: ls }), compute: { module: shader(file, opt.defs), entryPoint: opt.entry ?? 'cs' } }, 'compute');
  }
  run(enc: GPUCommandEncoder | GPUComputePassEncoder, res: Res[], x: number, y = 1, z = 1, opt: { frame?: GPUBindGroup; extra?: GPUBindGroup[]; ts?: any } = {}) {
    const own = enc instanceof GPUCommandEncoder, p = own ? (enc as GPUCommandEncoder).beginComputePass({ label: this.name, timestampWrites: opt.ts }) : enc as GPUComputePassEncoder;
    p.setPipeline(this.pipe);
    let g = 0;
    if (opt.frame) p.setBindGroup(g++, opt.frame);
    for (const e of opt.extra ?? []) p.setBindGroup(g++, e);
    p.setBindGroup(this.gi, this.cache.get(res));
    p.dispatchWorkgroups(x, y, z);
    if (own) p.end();
  }
}
export function buffer(size: number, usage: number, label = '', data?: ArrayBufferView): GPUBuffer { const b = device.createBuffer({ label, size: Math.max(16, (size + 3) & ~3), usage: usage | GPUBufferUsage.COPY_DST }); if (data) device.queue.writeBuffer(b, 0, data as any); return b; }
export const BU = { V: 0x20, I: 0x10, U: 0x40, S: 0x80, IND: 0x100, SRC: 0x4, DST: 0x8 };
export function tex2D(w: number, h: number, format: GPUTextureFormat, usage = GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING, opt: { mips?: number; layers?: number; label?: string; dim?: GPUTextureDimension } = {}) { return device.createTexture({ label: opt.label, size: [Math.max(1, w | 0), Math.max(1, h | 0), opt.layers ?? 1], format, usage, mipLevelCount: opt.mips ?? 1, dimension: opt.dim ?? '2d' }); }
/** one mip of one layer (for writing) */
export const mipView = (() => { const m = new WeakMap<GPUTexture, Map<number, GPUTextureView>>(); return (t: GPUTexture, mip: number, dim: GPUTextureViewDimension = '2d', layer = 0): GPUTextureView => { let c = m.get(t); if (!c) m.set(t, c = new Map()); const k = mip * 64 + layer + (dim === '2d' ? 0 : dim === '2d-array' ? 4096 : 8192); let v = c.get(k); if (!v) c.set(k, v = t.createView(dim === '3d' ? { dimension: '3d', baseMipLevel: mip, mipLevelCount: 1 } : { dimension: dim, baseMipLevel: mip, mipLevelCount: 1, baseArrayLayer: layer, arrayLayerCount: 1 })); return v; }; })();
