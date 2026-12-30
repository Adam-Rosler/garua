import { device, caps, buffer, BU, bgl, tex2D } from './gpu';
import { GeoPool, RangeAlloc, RecordBuffer, type GeoRange } from './pools';
import type { Materials, MatClass, MatDef } from './materials';
import type { TexturePool } from './textures';
import type { GBin } from '../core/gbin';
import { VSTRIDE, packVertices, bounds, matCells, type MeshData, type PackedMesh, type MatCells } from './pack';
export { packVertices, bounds, type MeshData, type PackedMesh };

export const INST = { STRIDE: 128, W: 32 };
export const IF = { SKIN: 1, DEFORM: 2, FADE: 4, NOSHADOW: 8, DYNAMIC: 16, HIDDEN: 32, OUTLINE: 64, NOMAIN: 128, DYNUV: 256, /** static instances: bone / bonePrev = snorm8 (octahedral xy, strength z) main direction of the baked daylight / lamp light */ AMBDIR: 512, FIRST_PERSON: 1024, FIRST_PERSON_ARMS: 2048 } as const;
/** main camera + up to four sun cascades */
export const MAXVIEWS = 5;
export const CLASSES: MatClass[] = ['opaque', 'masked', 'foliage', 'glass', 'decal'];
const CLSI: Record<MatClass, number> = { opaque: 0, masked: 1, foliage: 2, glass: 3, decal: 4 };

/** one indirect draw per view: all visible instances of one LOD part of one model */
export interface Bucket { model: number; lod: number; cls: MatClass; ci: number; skin: boolean; geo: GeoRange }
export interface ModelHandle {
  name: string; index: number; lods: { cls: MatClass; geo: GeoRange; tris: number }[][]; min: number[]; max: number[]; count: number; /** expected number of instances (hint, optional) */ cap: number; mats: number[]; meta?: any; skin: boolean; radius: number;
  /** far distance of each LOD (m at 62° fov, scale 1) */ dist: number[];
  /** first draw bucket (-1 until the first instance exists), bucket count, start of its range in the visible list */ bucket0: number; nb: number; vis0: number; /** instances the draw lists have space for */ room: number; lodStart: number[]; scMin: number; scMax: number;
  /** farthest point from the model origin */ reach: number; /** texel density per material (texture streaming) */ cells: MatCells[]; /** its nearest shape is still on the way, the next one stands in for it (see deepen) */ lite?: boolean;
}
export interface Chunk {
  slot: number; parts: { cls: MatClass; geo: GeoRange }[]; min: number[]; max: number[]; minDist: number; maxDist: number; shadow: boolean; visible: boolean; mats: number[]; model: number; sort: number; tag?: any; fade: number; fadeDir: number;
  /** what its vertical faces are made of: [material id, share, tint r, g, b]…, used by the light bounce */ wall: number[];
  /** minimum corner in local space, material cells count from here */ base: number[]; cells: MatCells[];
  /** drawn in the main view by a feature with a pipeline of its own (`gfx.ownChunks`); shadows, lamp maps, streaming and the near city map treat it like any other chunk */ own?: boolean;
}
/** static instances are also kept in a coarse grid for CPU culling and for the local shadow maps */
export interface Cell { x: number; z: number; items: number[]; models: Map<number, number>; y0: number; y1: number; r: number; /** counts every change of its instances */ ver: number; /** per view: the buckets its instances may need, for the reference camera of that view */ near: NearList[]; /** the models of `models` as a list, valid for keysAt === ver */ keys: number[]; keysAt: number }
interface NearList { epoch: number; ver: number; b: number[] }

const u8 = (v: number) => Math.min(255, v * 255 + .5) | 0;
const packTint = (c?: ArrayLike<number>) => c ? (u8(Math.sqrt(Math.max(0, c[0]))) | (u8(Math.sqrt(Math.max(0, c[1]))) << 8) | (u8(Math.sqrt(Math.max(0, c[2]))) << 16) | (u8(c[3] ?? 1) << 24)) >>> 0 : 0xffffffff;
/** instance light: day and lamp are stored as square roots (LIGHT_GAMMA), the API is linear */
const packLight = (day: number, lamp: number, em: number, sky: number) => (u8(Math.sqrt(Math.max(0, day))) | (u8(Math.sqrt(Math.max(0, lamp))) << 8) | (u8(em) << 16) | (u8(sky) << 24)) >>> 0;
const MODELW = 24;
export const CELL = 32; /** cells nearer than this are listed instance by instance */ const NEAR = 110;
/** The list of a near cell stays good while the camera and its planes move and turn less than a margin and the lens changes less than LENS.
 * The margin of every view follows its own pace, about AHEAD frames of it, so that a list lasts a few frames on foot, at the wheel and for the
 * wide sun views alike; a wider one would list more draws that stay empty. Smallest and largest: metres of the camera, radians, metres of the planes */
const LENS = .01, AHEAD = 5, LEAST = [.25, .004, .25], MOST = [1.5, .06, 1.5];
const cellKey = (x: number, z: number) => (Math.floor(x / CELL) + 32768) * 65536 + Math.floor(z / CELL) + 32768;
const NONE = 0xffffffff;

/** mean linear albedo of a material (texture average × base colour) */
export function matMean(m: Materials, i: number, out: number[] = [0, 0, 0]): number[] {
  const d = m.defs[i], b = d?.baseColor ?? [1, 1, 1], a = m.sets[i]?.avg ?? (d?.set ? [.5, .5, .5] : [1, 1, 1]);
  if (d?.shading === 'window' || d?.shading === 'glass') { out[0] = out[1] = out[2] = .06; return out; }
  for (let k = 0; k < 3; k++) out[k] = b[k] * a[k];
  return out;
}
/** true when the average colour of a material is final (its textures arrived, or it has none) */
export function matReady(m: Materials, i: number) { const s = m.sets[i]; return !m.defs[i]?.set || s?.state === 'ready' || s?.state === 'failed'; }

/** model-space 3×4 matrix (row-major) of a GMDL node, parents included; null = identity */
export function nodeMat(nodes: any[] | undefined, i: number): number[] | null {
  let M: number[] | null = null;
  for (let k = i ?? -1; nodes && k >= 0 && nodes[k]; k = nodes[k].parent ?? -1) {
    const { t = [0, 0, 0], r = [0, 0, 0, 1], s = [1, 1, 1] } = nodes[k], [x, y, z, w] = r, [a, b, c] = s;
    const L = [
      (1 - 2 * (y * y + z * z)) * a, 2 * (x * y - z * w) * b, 2 * (x * z + y * w) * c, t[0],
      2 * (x * y + z * w) * a, (1 - 2 * (x * x + z * z)) * b, 2 * (y * z - x * w) * c, t[1],
      2 * (x * z - y * w) * a, 2 * (y * z + x * w) * b, (1 - 2 * (x * x + y * y)) * c, t[2]];
    if (!M) { M = L; continue; }
    const B: number[] = M, R: number[] = new Array(12);
    for (let q = 0; q < 3; q++) for (let e = 0; e < 4; e++) R[q * 4 + e] = L[q * 4] * B[e] + L[q * 4 + 1] * B[4 + e] + L[q * 4 + 2] * B[8 + e] + (e === 3 ? L[q * 4 + 3] : 0);
    M = R;
  }
  return M && M.some((v, q) => Math.abs(v - (q % 5 === 0 ? 1 : 0)) > 1e-6) ? M : null;
}
function bakeNode(M: number[] | null, pos: Float32Array, nrm: Int8Array, b: number, n: number) {
  if (!M) return;
  const c = [M[5] * M[10] - M[6] * M[9], M[6] * M[8] - M[4] * M[10], M[4] * M[9] - M[5] * M[8], M[2] * M[9] - M[1] * M[10], M[0] * M[10] - M[2] * M[8], M[1] * M[8] - M[0] * M[9], M[1] * M[6] - M[2] * M[5], M[2] * M[4] - M[0] * M[6], M[0] * M[5] - M[1] * M[4]];
  const sg = Math.sign(M[0] * c[0] + M[1] * c[1] + M[2] * c[2]) || 1;
  for (let i = b; i < b + n; i++) {
    const p = i * 3, x = pos[p], y = pos[p + 1], z = pos[p + 2], o = i * 4, u = nrm[o], v = nrm[o + 1], w = nrm[o + 2];
    pos[p] = M[0] * x + M[1] * y + M[2] * z + M[3]; pos[p + 1] = M[4] * x + M[5] * y + M[6] * z + M[7]; pos[p + 2] = M[8] * x + M[9] * y + M[10] * z + M[11];
    const X = c[0] * u + c[1] * v + c[2] * w, Y = c[3] * u + c[4] * v + c[5] * w, Z = c[6] * u + c[7] * v + c[8] * w, l = 127 * sg / (Math.hypot(X, Y, Z) || 1);
    nrm[o] = Math.round(X * l); nrm[o + 1] = Math.round(Y * l); nrm[o + 2] = Math.round(Z * l);
  }
}

export class Scene {
  /** sizes that depend on the tier, set by the renderer before the scene is made: vertices per geometry page, layers of the runtime atlas */ static budget = { page: 1 << 21, signs: 6 };
  geo = new GeoPool(Scene.budget.page, Scene.budget.page * 3);
  inst = new RecordBuffer(INST.STRIDE, 32768, 'instances');
  models = new RecordBuffer(MODELW * 4, 4096, 'models');
  bones: GPUBuffer; bonesCpu: Float32Array;
  private boneFree: [number, number][]; private boneLo = Infinity; private boneHi = -1;
  /** per view and bucket: list of instance ids written by the culling shader */
  visible: GPUBuffer; visCap = 1 << 19; private visAlloc: RangeAlloc;
  identity: GPUBuffer;
  /** indirect draw arguments, [view][bucket] × 5 u32; argsT = template with zero instance counts */
  args: GPUBuffer; argsT: GPUBuffer; private argsCpu: Uint32Array; bucketCap = 8192;
  buckets: Bucket[] = []; bucketVersion = 0;
  /** draw lists grow by themselves; setting this has no effect any more */ dirtyBuckets = false;
  handles: ModelHandle[] = []; private names = new Map<string, ModelHandle>();
  chunks = new Set<Chunk>();
  /** moving instances (own upload pages, motion vectors) */
  dyn = new Set<number>();
  private moved: number[] = []; private movedFlag = new Uint8Array(1 << 17);
  private modelOf = new Int32Array(1 << 17).fill(-1); private cellOf: (Cell | null)[] = []; private posIn = new Int32Array(1 << 17);
  cells = new Map<number, Cell>(); /** bounding sphere of every fixed instance as cull.wgsl computes it: centre x y z, scale */ private ball = new Float32Array(4 << 17);
  private one = new Float64Array(6);
  private freeSlots: number[][] = [[], []];
  layout: GPUBindGroupLayout; /** without normal/orm maps, for glass on adapters with 16 textures per stage */ layoutLite: GPUBindGroupLayout; private groups: (GPUBindGroup | null)[] = [null, null, null, null]; private gv = '';
  activeInstances = 0;
  /** runtime-drawn textures: signs, plates, posters, screens (rgba8 srgb, 4 mips) */ dyn2: GPUTexture;
  /** boxes [minx,miny,minz,maxx,maxy,maxz, bits: 1 chunk, 2 casts shadows] in which static geometry changed since the last frame (cached shadow maps, bounce field) */
  dirty: number[][] = [];

  constructor(public tex: TexturePool, public mats: Materials) {
    const N = 1 << 18;
    this.bonesCpu = new Float32Array(N * 4);
    this.bones = buffer(N * 16, BU.S, 'bones');
    this.boneFree = [[0, N]];
    this.visAlloc = new RangeAlloc(this.visCap);
    this.visible = buffer(this.visCap * 4, BU.S | BU.V, 'visible');
    const id = new Uint32Array(1 << 17);
    for (let i = 0; i < id.length; i++) id[i] = i;
    this.identity = buffer(id.byteLength, BU.S | BU.V, 'identity', id);
    this.argsCpu = new Uint32Array(this.bucketCap * MAXVIEWS * 5);
    this.args = buffer(this.argsCpu.byteLength, BU.S | BU.IND, 'args');
    this.argsT = buffer(this.argsCpu.byteLength, BU.S | BU.SRC, 'argsT');
    this.dyn2 = tex2D(2048, 2048, 'rgba8unorm-srgb', GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST | GPUTextureUsage.RENDER_ATTACHMENT, { layers: Scene.budget.signs, mips: 4, label: 'dynatlas' });
    // 5 storage buffers, 5 size classes × 3 maps, sampler, runtime atlas. Adapters with 16 textures per stage do without the 2048 px class
    // Model bounds and visible indices are vertex-only here. Exposing models
    // to fragments would require a ninth storage binding for vehicle glass.
    const big = caps.sampled < 32 ? '' : 'ta@f', m = 'ta@f', head = ['r', 'r@v', 'r@v', 'r', 'r@f'];
    this.layout = bgl([...head, big, m, m, big, m, m, big, m, m, 'sf@f', m, m, m, m, m, m, m], 3, 'scene');
    this.layoutLite = bgl([...head, big, m, m, '', '', '', '', '', '', 'sf@f', m, m, m], 3, 'sceneLite');
    this.freeSlots[0].push(this.slot(false)); // creates the first page; record 0 stays hidden
  }

  /** scene bind group. identity = draws whose firstInstance is the instance index itself (chunks, custom direct draws) */
  /** another sampler or texture array: make the bind groups again */ refresh() { this.gv = ''; }
  group(identity: boolean, smp: GPUSampler): GPUBindGroup { return this.makeGroup(identity ? 1 : 0, identity, smp, false); }
  groupLite(identity: boolean, smp: GPUSampler): GPUBindGroup { return this.makeGroup(identity ? 3 : 2, identity, smp, true); }
  private makeGroup(slot: number, identity: boolean, smp: GPUSampler, lite: boolean) {
    const key = `${this.inst.version}/${this.models.version}/${this.mats.rec.version}/${this.bucketVersion}`;
    if (key !== this.gv) { this.groups = [null, null, null, null]; this.gv = key; }
    const view = (t: GPUTexture) => (t as any)._arr ??= t.createView({ dimension: '2d-array' }), T = this.tex.arr;
    return this.groups[slot] ??= device.createBindGroup({
      label: 'scene', layout: lite ? this.layoutLite : this.layout, entries: [
        ...[this.inst.buf, this.models.buf, identity ? this.identity : this.visible, this.bones, this.mats.rec.buf].map((b, k) => ({ binding: k, resource: { buffer: b } })),
        ...(lite ? ['albedo'] as const : ['albedo', 'normal', 'orm'] as const).flatMap((k, q) => T[k].map((t, c) => ({ binding: c < 3 ? 5 + q * 3 + c : 13 + q * 2 + c, resource: view(t) })).slice(caps.sampled < 32 ? 1 : 0)),
        { binding: 14, resource: smp }, { binding: 15, resource: view(this.dyn2) }]
    });
  }

  // ---- instance slots. Moving instances live in their own pages so that only those are uploaded every frame.
  private slot(dynamic: boolean): number {
    const f = this.freeSlots[dynamic ? 1 : 0];
    if (!f.length) {
      const n = 256, base = this.inst.count;
      for (let k = 0; k < n; k++) this.inst.alloc();
      const cap = this.modelOf.length;
      if (base + n > cap) { const g = <T extends Int32Array | Uint8Array>(a: T, fill: number): T => { const b = new (a.constructor as any)(cap * 2).fill(fill); b.set(a); return b; }; this.modelOf = g(this.modelOf, -1); this.posIn = g(this.posIn, 0); this.movedFlag = g(this.movedFlag, 0); this.growIdentity(cap * 2); }
      for (let k = n - 1; k >= 0; k--) { const i = base + k; this.inst.u32[i * INST.W + 28] = NONE; this.inst.u32[i * INST.W + 31] = IF.HIDDEN; if (i) f.push(i); }
      this.inst.touch(base);
    }
    return f.pop()!;
  }
  private growIdentity(n: number) { const id = new Uint32Array(n); for (let i = 0; i < n; i++) id[i] = i; const old = this.identity; this.identity = buffer(id.byteLength, BU.S | BU.V, 'identity', id); setTimeout(() => old.destroy(), 1000); this.bucketVersion++; }

  // ---- models
  private writeModel(h: ModelHandle) {
    const o = h.index * MODELW, f = this.models.f32, u = this.models.u32, d = h.dist;
    f[o] = h.min[0]; f[o + 1] = h.min[1]; f[o + 2] = h.min[2]; f[o + 3] = h.radius;
    f[o + 4] = h.max[0] - h.min[0]; f[o + 5] = h.max[1] - h.min[1]; f[o + 6] = h.max[2] - h.min[2]; u[o + 7] = h.lods.length;
    for (let a = 0; a < 3; a++) f[o + 8 + a] = (h.min[a] + h.max[a]) / 2;
    f[o + 11] = d[Math.max(0, h.lods.length - 1)] ?? 1e6;
    for (let i = 0; i < 4; i++) f[o + 12 + i] = d[i] ?? 1e6;
    for (let i = 0; i < 4; i++) { u[o + 16 + i] = h.bucket0 >= 0 && i < h.lods.length ? h.bucket0 + h.lodStart[i] : 0; u[o + 20 + i] = h.bucket0 >= 0 && i < h.lods.length ? h.lods[i].length : 0; }
    this.models.touch(h.index);
  }
  /** lods: per LOD a list of meshes (one per material class is made automatically). dist: far distance of each LOD in metres. */
  registerModel(name: string, lods: MeshData[][], dist: number[], opt: { skin?: boolean; meta?: any; pad?: number; /** the nearest shape is missing; box of the whole model and the materials of that shape */ lite?: { min: number[]; max: number[]; mats: number[] } } = {}): ModelHandle {
    const ex = this.names.get(name);
    if (ex) return ex.lite && !opt.lite ? this.deepen(ex, lods[0], dist, opt.skin, () => lods) : ex;
    const mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9];
    for (const l of lods) for (const m of l) { const b = bounds(m.pos); for (let a = 0; a < 3; a++) { mn[a] = Math.min(mn[a], b.mn[a]); mx[a] = Math.max(mx[a], b.mx[a]); } }
    if (opt.lite) for (let a = 0; a < 3; a++) { mn[a] = opt.lite.min[a]; mx[a] = opt.lite.max[a]; }
    const pad = opt.pad ?? 0, ext = mn.map((v, a) => Math.max(1e-4, mx[a] - v)), mats = new Set<number>(opt.lite?.mats), index = this.models.alloc();
    const L = lods.slice(0, 4).map(l => this.meshes(l, mn, ext, mats, opt.skin));
    const lodStart: number[] = [];
    let nb = 0;
    for (const l of L) { lodStart.push(nb); nb += l.length; }
    const h: ModelHandle = { name, index, lods: L, min: mn, max: mn.map((v, a) => v + ext[a]), count: 0, cap: 0, mats: [...mats], meta: opt.meta, skin: !!opt.skin, radius: Math.hypot(ext[0], ext[1], ext[2]) / 2 + pad, dist: L.map((_, i) => dist[i] ?? 1e6), bucket0: -1, nb, vis0: -1, room: 0, lodStart, scMin: 1, scMax: 1, reach: Math.hypot(...mn.map((v, a) => Math.max(Math.abs(v), Math.abs(v + ext[a])))) + pad, cells: [] };
    for (const l of lods.slice(0, 4)) { const have = new Set(h.cells.map(e => e.mat)); if (have.size < h.mats.length) h.cells.push(...matCells(l, mn, ext).filter(e => !have.has(e.mat))); }
    this.leafy(h, this.leaf);
    this.writeModel(h);
    if (opt.lite) h.lite = true;
    this.handles[index] = h;
    this.names.set(name, h);
    return h;
  }
  private meshes(l: MeshData[], mn: number[], ext: number[], mats: Set<number>, skin?: boolean) {
    return l.flatMap(m => this.split(m)).map(({ m, cls }) => {
      this.collect(m, mats);
      const v = packVertices(m, mn, ext);
      let sk: Uint8Array | undefined;
      if (skin) { const n = m.pos.length / 3; sk = new Uint8Array(n * 8); for (let i = 0; i < n; i++) { sk.set(m.jnt!.subarray(i * 4, i * 4 + 4), i * 8); sk.set(m.wgt!.subarray(i * 4, i * 4 + 4), i * 8 + 4); } }
      return { cls, geo: this.geo.upload(v, m.idx instanceof Uint32Array ? m.idx : new Uint32Array(m.idx), sk), tris: m.idx.length / 3 };
    });
  }
  /** The nearest shape of a model that was registered without it (tools/pack/first-models.mjs) has arrived: every instance gets it, in the same places of the draw lists. */
  private deepen(h: ModelHandle, first: MeshData[], dist: number[], skin: boolean | undefined, all: () => MeshData[][]): ModelHandle {
    const ext = h.min.map((v, a) => Math.max(1e-4, h.max[a] - v)), mats = new Set(h.mats), l = this.meshes(first, h.min, ext, mats, skin), was = h.lods[0];
    h.lite = false; if (l.length !== was.length || l.some((p, j) => p.cls !== was[j].cls)) { console.warn('[scene] another build of', h.name); for (const p of l) this.geo.free(p.geo); return h; }
    h.lods[0] = l; h.mats = [...mats]; h.dist = h.lods.map((_, i) => dist[i] ?? 1e6); this.leafy(h, this.leaf); h.cells = matCells(first, h.min, ext); if (h.cells.length < h.mats.length) for (const q of all().slice(1, 4)) { const have = new Set(h.cells.map(e => e.mat)); if (have.size < h.mats.length) h.cells.push(...matCells(q, h.min, ext).filter(e => !have.has(e.mat))); }
    if (h.bucket0 >= 0) { l.forEach((p, j) => { this.buckets[h.bucket0 + j].geo = p.geo; }); this.place(h); } else this.writeModel(h);
    for (const p of was) this.geo.free(p.geo); return h;
  }
  model(name: string) { return this.names.get(name); }
  /** Rescue mode: trees and shrubs (up to 37,000 triangles near the camera) change to their lighter shapes sooner. They disappear at the same distance as before. */
  private leaf = 1;
  private leafy(h: ModelHandle, k: number) {
    if (k === 1 || h.lods.length < 2 || !h.lods[0].some(m => m.cls === 'foliage') || h.lods[0].reduce((n, m) => n + m.tris, 0) < 3000) return;
    for (let i = 0; i < h.lods.length - 1; i++) h.dist[i] *= k;
  }
  setLeaf(k: number) {
    const r = k / this.leaf;
    if (r === 1) return;
    this.leaf = k;
    for (const h of this.handles) if (h) { this.leafy(h, r); this.writeModel(h); }
    this.epoch.fill(0);
  }
  /** split a mesh into one sub-mesh per material class */
  private split(m: MeshData): { m: MeshData; cls: MatClass }[] {
    if (typeof m.mat === 'number') return [{ m, cls: this.mats.cls(m.mat) }];
    // same order as ever: classes, triangles and vertices as they first appear. Plain arrays: this runs while one is playing
    const M = m.mat as Uint16Array, ix = m.idx, nv = m.pos.length / 3, cls = new Map<MatClass, number>(), of = new Uint8Array(Math.ceil(ix.length / 3)); let last = -1, k = 0;
    for (let t = 0, q = 0; t < ix.length; t += 3, q++) { const id = M[ix[t]]; if (id !== last) { last = id; const c = this.mats.cls(id); let e = cls.get(c); if (e === undefined) cls.set(c, e = cls.size); k = e; } of[q] = k; }
    if (cls.size === 1) return [{ m, cls: [...cls.keys()][0] }];
    return [...cls].map(([c, e]) => {
      let n = 0, ns = 0; for (let q = 0; q < of.length; q++) if (of[q] === e) n += 3;
      const map = new Int32Array(nv).fill(-1), ni = new Uint32Array(n), list = new Uint32Array(Math.min(nv, n)); n = 0;
      for (let q = 0; q < of.length; q++) if (of[q] === e) for (let t = q * 3; t < q * 3 + 3; t++) { const v = ix[t]; let w = map[v]; if (w < 0) { map[v] = w = ns; list[ns++] = v; } ni[n++] = w; }
      const src = list.subarray(0, ns), pick = (a: any, k: number, C: any) => { if (!a) return undefined; const o = new C(ns * k); for (let i = 0; i < ns; i++) { const s = src[i] * k; for (let j = 0; j < k; j++) o[i * k + j] = a[s + j]; } return o; };
      return { cls: c, m: { pos: pick(m.pos, 3, Float32Array), nrm: m.nrm instanceof Float32Array ? pick(m.nrm, 3, Float32Array) : pick(m.nrm, 4, Int8Array), uv: pick(m.uv, 2, Float32Array), idx: ni, mat: pick(m.mat, 1, Uint16Array), col: pick(m.col, 4, Uint8Array), light: pick(m.light, 4, Uint8Array), jnt: pick(m.jnt, 4, Uint8Array), wgt: pick(m.wgt, 4, Uint8Array) } };
    });
  }
  private collect(m: MeshData, s: Set<number>) { if (typeof m.mat === 'number') s.add(m.mat); else { let last = -1; for (const v of m.mat) if (v !== last) { s.add(v); last = v; } } }

  // ---- draw buckets: every model owns nb consecutive buckets and, per view, nb × cap entries of the visible list
  private place(h: ModelHandle) {
    const cap = Math.max(8, Math.ceil(h.count * 2), Math.min(h.cap, 128));
    if (h.bucket0 < 0) {
      if (this.buckets.length + h.nb > this.bucketCap) this.growBuckets();
      h.bucket0 = this.buckets.length;
      h.lods.forEach((l, lod) => { for (const p of l) this.buckets.push({ model: h.index, lod, cls: p.cls, ci: CLSI[p.cls], skin: h.skin, geo: p.geo }); });
    } else if (h.vis0 >= 0) this.visAlloc.release(h.vis0, h.room * h.nb * MAXVIEWS);
    h.room = cap;
    let at = this.visAlloc.alloc(cap * h.nb * MAXVIEWS);
    if (at < 0) { const old = this.visible, c = this.visCap; this.visCap = Math.max(c * 2, c + cap * h.nb * MAXVIEWS); this.visAlloc.grow(this.visCap); this.visible = buffer(this.visCap * 4, BU.S | BU.V, 'visible'); setTimeout(() => old.destroy(), 1000); this.bucketVersion++; at = this.visAlloc.alloc(cap * h.nb * MAXVIEWS); }
    h.vis0 = at;
    const A = this.argsCpu;
    for (let v = 0; v < MAXVIEWS; v++) {
      const lo = (v * this.bucketCap + h.bucket0) * 5;
      for (let j = 0; j < h.nb; j++) { const b = this.buckets[h.bucket0 + j], o = lo + j * 5; A[o] = b.geo.icount; A[o + 1] = 0; A[o + 2] = b.geo.ibase; A[o + 3] = b.geo.vbase; A[o + 4] = at + (v * h.nb + j) * cap; }
      device.queue.writeBuffer(this.argsT, lo * 4, A.buffer as ArrayBuffer, lo * 4, h.nb * 20);
    }
    this.writeModel(h);
  }
  /** start of the visible list of bucket b in view v */
  visStart(v: number, b: number) { return this.argsCpu[(v * this.bucketCap + b) * 5 + 4]; }
  private growBuckets() {
    const oc = this.bucketCap, nc = oc * 2, A = new Uint32Array(nc * MAXVIEWS * 5);
    for (let v = 0; v < MAXVIEWS; v++) A.set(this.argsCpu.subarray(v * oc * 5, (v + 1) * oc * 5), v * nc * 5);
    const old = [this.args, this.argsT];
    this.argsCpu = A; this.bucketCap = nc;
    this.args = buffer(A.byteLength, BU.S | BU.IND, 'args'); this.argsT = buffer(A.byteLength, BU.S | BU.SRC, 'argsT', A);
    setTimeout(() => old.forEach(b => b.destroy()), 1000);
  }

  // ---- instances
  addInstance(h: ModelHandle, opt: { pos?: ArrayLike<number>; quat?: ArrayLike<number>; scale?: number | ArrayLike<number>; tint?: ArrayLike<number>; light?: [number, number, number, number]; flags?: number; dynamic?: boolean; emissive?: number; bone?: number; bonePrev?: number } = {}): number {
    const i = this.slot(!!opt.dynamic);
    this.modelOf[i] = h.index;
    if (++h.count > h.room) this.place(h);
    if (h.count === 1) for (const m of h.mats) this.mats.use(m);
    const o = i * INST.W, f = this.inst.f32, u = this.inst.u32, l = opt.light ?? [0, 0, 1, 1];
    f[o + 24] = 1; f[o + 25] = opt.emissive ?? 1; u[o + 26] = opt.bone ?? 0; u[o + 27] = opt.bonePrev ?? 0; u[o + 28] = h.index; u[o + 29] = packTint(opt.tint); u[o + 30] = packLight(l[0], l[1], l[2], l[3]);
    u[o + 31] = (opt.flags ?? 0) | (h.skin ? IF.SKIN : 0) | (opt.dynamic ? IF.DYNAMIC : 0);
    if (opt.dynamic) this.dyn.add(i);
    this.cellOf[i] = null;
    this.setTransform(i, opt.pos ?? [0, 0, 0], opt.quat ?? [0, 0, 0, 1], opt.scale ?? 1);
    f.copyWithin(o + 12, o, o + 12);
    if (!opt.dynamic) this.markDirty(i, h);
    this.activeInstances++;
    return i;
  }
  removeInstance(i: number) {
    const m = this.modelOf[i];
    if (m < 0) return;
    const h = this.handles[m], dynamic = this.dyn.delete(i);
    h.count--;
    if (!dynamic) { this.markDirty(i, h); this.uncell(i); }
    this.modelOf[i] = -1;
    this.inst.u32[i * INST.W + 28] = NONE; this.inst.u32[i * INST.W + 31] = IF.HIDDEN;
    this.inst.touch(i);
    this.freeSlots[dynamic ? 1 : 0].push(i);
    this.activeInstances--;
  }
  /** model of an instance (null when the index is free) */
  modelAt(i: number): ModelHandle | null { const m = this.modelOf[i]; return m < 0 ? null : this.handles[m]; }
  /** model index of an instance, -1 when the index is free or a chunk */
  instModel(i: number) { return this.modelOf[i]; }
  private markDirty(i: number, h: ModelHandle) { const o = i * INST.W, f = this.inst.f32, r = h.radius * 2 * Math.max(.2, h.scMax); this.dirty.push([f[o + 3] - r, f[o + 7] - r, f[o + 11] - r, f[o + 3] + r, f[o + 7] + r, f[o + 11] + r, 2]); }
  private uncell(i: number) {
    const c = this.cellOf[i];
    if (!c) return;
    const p = this.posIn[i], last = c.items.pop()!;
    if (last !== i) { c.items[p] = last; this.posIn[last] = p; }
    c.ver++;
    const m = this.modelOf[i], n = (c.models.get(m) ?? 1) - 1;
    if (n > 0) c.models.set(m, n); else c.models.delete(m);
    if (!c.items.length) this.cells.delete(cellKey(c.x + .5, c.z + .5));
    this.cellOf[i] = null;
  }
  private encell(i: number, x: number, y: number, z: number, sc: number) {
    const k = cellKey(x, z);
    let c = this.cells.get(k);
    if (c !== this.cellOf[i] || !c) {
      this.uncell(i);
      c = this.cells.get(k);
      if (!c) this.cells.set(k, c = { x: Math.floor(x / CELL) * CELL, z: Math.floor(z / CELL) * CELL, items: [], models: new Map(), y0: 1e9, y1: -1e9, r: 0, ver: 0, near: [], keys: [], keysAt: -1 });
      const m = this.modelOf[i];
      this.posIn[i] = c.items.length; c.items.push(i); c.models.set(m, (c.models.get(m) ?? 0) + 1);
      this.cellOf[i] = c;
    }
    c.ver++;
    this.sphere(i, sc, this.ball, i * 4);
    const r = this.handles[this.modelOf[i]].radius * 2 * sc;
    if (y - r < c.y0) c.y0 = y - r; if (y + r > c.y1) c.y1 = y + r; if (r > c.r) c.r = r;
  }
  private sphere(i: number, sc: number, out: Float32Array, q: number) {
    const h = this.handles[this.modelOf[i]], f = this.inst.f32, o = i * INST.W, x = (h.min[0] + h.max[0]) / 2, y = (h.min[1] + h.max[1]) / 2, z = (h.min[2] + h.max[2]) / 2;
    out[q] = f[o] * x + f[o + 1] * y + f[o + 2] * z + f[o + 3]; out[q + 1] = f[o + 4] * x + f[o + 5] * y + f[o + 6] * z + f[o + 7]; out[q + 2] = f[o + 8] * x + f[o + 9] * y + f[o + 10] * z + f[o + 11]; out[q + 3] = sc;
  }
  private placed(i: number, sc: number) {
    const m = this.modelOf[i], o = i * INST.W, f = this.inst.f32;
    this.inst.touch(i);
    if (m < 0) return;
    const h = this.handles[m];
    if (sc < h.scMin) h.scMin = sc; if (sc > h.scMax) h.scMax = sc;
    if (this.inst.u32[o + 31] & IF.DYNAMIC) { if (!this.movedFlag[i]) { this.movedFlag[i] = 1; this.moved.push(i); } }
    else { f.copyWithin(o + 12, o, o + 12); this.encell(i, f[o + 3], f[o + 7], f[o + 11], sc); }
  }
  setTransform(i: number, p: ArrayLike<number>, q: ArrayLike<number>, s: number | ArrayLike<number> = 1) {
    const sx = typeof s === 'number' ? s : s[0], sy = typeof s === 'number' ? s : s[1], sz = typeof s === 'number' ? s : s[2];
    const x = q[0], y = q[1], z = q[2], w = q[3], o = i * INST.W, f = this.inst.f32;
    f[o] = (1 - 2 * (y * y + z * z)) * sx; f[o + 1] = 2 * (x * y - z * w) * sy; f[o + 2] = 2 * (x * z + y * w) * sz; f[o + 3] = p[0];
    f[o + 4] = 2 * (x * y + z * w) * sx; f[o + 5] = (1 - 2 * (x * x + z * z)) * sy; f[o + 6] = 2 * (y * z - x * w) * sz; f[o + 7] = p[1];
    f[o + 8] = 2 * (x * z - y * w) * sx; f[o + 9] = 2 * (y * z + x * w) * sy; f[o + 10] = (1 - 2 * (x * x + y * y)) * sz; f[o + 11] = p[2];
    this.placed(i, Math.max(Math.abs(sx), Math.abs(sy), Math.abs(sz)));
  }
  /** m: column-major 4×4 */
  setMatrix(i: number, m: ArrayLike<number>) { const o = i * INST.W, f = this.inst.f32; for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) f[o + r * 4 + c] = m[c * 4 + r]; this.placed(i, Math.max(Math.hypot(m[0], m[1], m[2]), Math.hypot(m[4], m[5], m[6]), Math.hypot(m[8], m[9], m[10]))); }
  /** move without a motion vector (teleports, respawns) */
  cutTransform(i: number) { const o = i * INST.W; this.inst.f32.copyWithin(o + 12, o, o + 12); this.inst.touch(i); }
  setTint(i: number, c: ArrayLike<number>) { this.inst.u32[i * INST.W + 29] = packTint(c); this.inst.touch(i); }
  setLight(i: number, day: number, lamp: number, em: number, sky: number) { const v = packLight(day, lamp, em, sky), o = i * INST.W + 30; if (this.inst.u32[o] !== v) { this.inst.u32[o] = v; this.inst.touch(i); } }
  setEmissive(i: number, e: number) { const o = i * INST.W + 25; if (this.inst.f32[o] !== Math.fround(e)) { this.inst.f32[o] = e; this.inst.touch(i); } }
  setFlag(i: number, f: number, on: boolean) { const o = i * INST.W + 31, v = (on ? this.inst.u32[o] | f : this.inst.u32[o] & ~f) >>> 0; if (v !== this.inst.u32[o]) { this.inst.u32[o] = v; this.inst.touch(i); const c = this.cellOf[i]; if (c && f & (IF.HIDDEN | IF.NOMAIN | IF.NOSHADOW)) c.ver++; } }
  setBones(i: number, a: number, b: number) { this.inst.u32[i * INST.W + 26] = a; this.inst.u32[i * INST.W + 27] = b; this.inst.touch(i); }
  setFade(i: number, v: number) { this.inst.f32[i * INST.W + 24] = v; this.setFlag(i, IF.FADE, v < 1); this.inst.touch(i); }

  // ---- bone / deform memory (vec4f units)
  allocBones(n: number): number { for (let i = 0; i < this.boneFree.length; i++) { const r = this.boneFree[i]; if (r[1] >= n) { const s = r[0]; r[0] += n; r[1] -= n; if (!r[1]) this.boneFree.splice(i, 1); return s; } } throw new Error('bone memory exhausted'); }
  freeBones(s: number, n: number) { this.boneFree.push([s, n]); this.boneFree.sort((a, b) => a[0] - b[0]); for (let i = this.boneFree.length - 1; i > 0; i--) if (this.boneFree[i - 1][0] + this.boneFree[i - 1][1] === this.boneFree[i][0]) { this.boneFree[i - 1][1] += this.boneFree[i][1]; this.boneFree.splice(i, 1); } }
  touchBones(s: number, n: number) { if (s < this.boneLo) this.boneLo = s; if (s + n > this.boneHi) this.boneHi = s + n; }

  // ---- unique streamed geometry
  /** meshes are in local space of `origin` (world metres) */
  addChunk(meshes: MeshData[] | PackedMesh, origin: ArrayLike<number>, opt: { minDist?: number; maxDist?: number; shadow?: boolean; tag?: any; fadeIn?: boolean; tint?: ArrayLike<number>; light?: [number, number, number, number]; quat?: ArrayLike<number>; priority?: number; own?: boolean } = {}): Chunk {
    let P: PackedMesh;
    if (Array.isArray(meshes)) {
      const mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9], mats = new Set<number>(), L = meshes.filter(m => m.idx.length);
      for (const m of L) { const b = bounds(m.pos); for (let a = 0; a < 3; a++) { mn[a] = Math.min(mn[a], b.mn[a]); mx[a] = Math.max(mx[a], b.mx[a]); } }
      const ext = mn.map((v, a) => Math.max(1e-4, mx[a] - v));
      P = { min: mn, ext, parts: L.flatMap(m => this.split(m)).map(({ m, cls }) => { this.collect(m, mats); return { cls, verts: packVertices(m, mn, ext), idx: m.idx instanceof Uint32Array ? m.idx : new Uint32Array(m.idx) }; }), mats: [], cells: matCells(L, mn, ext) };
      P.mats = [...mats];
    } else P = meshes;
    const mn = P.min, ext = P.ext, mats = [...new Set(P.mats)];
    const wall = this.wallOf(P);
    const parts = P.parts.filter(p => p.idx.length).map(p => ({ cls: p.cls as MatClass, geo: this.geo.upload(p.verts, p.idx) }));
    const model = this.models.alloc();
    this.models.f32.set([mn[0], mn[1], mn[2], Math.hypot(ext[0], ext[1], ext[2]) / 2, ext[0], ext[1], ext[2], 0], model * MODELW);
    this.models.touch(model);
    const slot = this.slot(false), o = slot * INST.W, l = opt.light ?? [1, 1, 1, 1], u = this.inst.u32, f = this.inst.f32;
    this.modelOf[slot] = -1; this.cellOf[slot] = null;
    this.setTransform(slot, origin, opt.quat ?? [0, 0, 0, 1]);
    f.copyWithin(o + 12, o, o + 12);
    f[o + 24] = opt.fadeIn ? 0 : 1; f[o + 25] = 1; u[o + 26] = u[o + 27] = 0; u[o + 28] = model; u[o + 29] = packTint(opt.tint); u[o + 30] = packLight(l[0], l[1], l[2], l[3]); u[o + 31] = IF.NOMAIN | (opt.fadeIn ? IF.FADE : 0);
    for (const m of mats) this.mats.use(m, opt.priority ?? 0);
    const w = opt.quat ? Math.hypot(ext[0], ext[1], ext[2]) : 0;
    const c: Chunk = { slot, parts, min: mn.map((v, a) => v + origin[a] - w), max: mn.map((v, a) => v + ext[a] + origin[a] + w), minDist: opt.minDist ?? 0, maxDist: opt.maxDist ?? 1e9, shadow: opt.shadow ?? true, visible: true, mats, model, sort: 0, tag: opt.tag, fade: opt.fadeIn ? 0 : 1, fadeDir: opt.fadeIn ? 1 : 0, wall, base: mn, cells: P.cells ?? mats.map(mat => ({ mat, mpr: 1, cell: 6, c: new Uint8Array(0) })), own: opt.own };
    this.chunks.add(c);
    this.dirty.push([...c.min, ...c.max, c.shadow ? 3 : 1]);
    return c;
  }
  /** estimate what the vertical faces of a chunk look like from a sample of its vertices */
  private wallOf(P: PackedMesh): number[] {
    const acc = new Map<number, number[]>();
    let tot = 0;
    for (const p of P.parts) {
      if (p.cls !== 'opaque' && p.cls !== 'masked') continue;
      const n = p.verts.byteLength / VSTRIDE, step = Math.max(1, Math.floor(n / 160)), i8 = new Int8Array(p.verts.buffer, p.verts.byteOffset, p.verts.byteLength), b = p.verts;
      for (let i = 0; i < n; i += step) {
        const q = i * VSTRIDE;
        if (Math.abs(i8[q + 9]) > 45) continue;
        const m = b[q + 6] | (b[q + 7] << 8);
        let a = acc.get(m);
        if (!a) acc.set(m, a = [0, 0, 0, 0]);
        a[0]++; a[1] += (b[q + 20] / 255) ** 2; a[2] += (b[q + 21] / 255) ** 2; a[3] += (b[q + 22] / 255) ** 2;
        tot++;
      }
    }
    return [...acc].sort((x, y) => y[1][0] - x[1][0]).slice(0, 5).flatMap(([m, a]) => [m, a[0] / tot, a[1] / a[0], a[2] / a[0], a[3] / a[0]]);
  }
  /** mean linear albedo of the vertical faces of a chunk */
  wallAlbedo(c: Chunk, out: number[]): number[] {
    out[0] = out[1] = out[2] = 0;
    let w = 0;
    const t = [0, 0, 0];
    for (let i = 0; i < c.wall.length; i += 5) {
      const d = this.mats.defs[c.wall[i]], s = c.wall[i + 1], glassy = d?.shading === 'window' || d?.shading === 'glass';
      matMean(this.mats, c.wall[i], t);
      for (let k = 0; k < 3; k++) out[k] += s * t[k] * (glassy ? 1 : c.wall[i + 2 + k]);
      w += s;
    }
    if (w > 0) for (let k = 0; k < 3; k++) out[k] = Math.min(.9, out[k] / w); else out[0] = out[1] = out[2] = .4;
    return out;
  }
  removeChunk(c: Chunk, fadeOut = false) {
    if (!this.chunks.has(c)) return;
    if (fadeOut && c.fadeDir >= 0) { c.fadeDir = -1; return; }
    this.chunks.delete(c);
    for (const p of c.parts) this.geo.free(p.geo);
    this.inst.u32[c.slot * INST.W + 28] = NONE; this.inst.u32[c.slot * INST.W + 31] = IF.HIDDEN; this.inst.touch(c.slot);
    this.freeSlots[0].push(c.slot);
    this.models.release(c.model);
    this.dirty.push([...c.min, ...c.max, c.shadow ? 3 : 1]);
  }
  stepFades(dt: number) {
    for (const c of this.chunks) if (c.fadeDir) {
      c.fade += c.fadeDir * dt * 3;
      if (c.fadeDir > 0 && c.fade >= 1) { c.fade = 1; c.fadeDir = 0; }
      if (c.fade <= 0 && c.fadeDir < 0) { this.removeChunk(c); continue; }
      this.inst.f32[c.slot * INST.W + 24] = c.fade;
      this.setFlag(c.slot, IF.FADE, c.fade < 1);
      this.inst.touch(c.slot);
    }
  }

  // ---- per frame
  /** call before gameplay writes new transforms: current → previous for motion vectors */
  /** simulation steps so far (the renderer compares it with what it has drawn) */ ticks = 0;
  beginFrame() {
    this.ticks++;
    const f = this.inst.f32, M = this.moved;
    for (let k = 0; k < M.length; k++) { const i = M[k], o = i * INST.W; f.copyWithin(o + 12, o, o + 12); this.movedFlag[i] = 0; this.inst.touch(i); }
    M.length = 0;
  }
  flush() {
    this.inst.flush(); this.models.flush(); this.mats.rec.flush();
    if (this.boneHi > this.boneLo) { device.queue.writeBuffer(this.bones, this.boneLo * 16, this.bonesCpu.buffer as ArrayBuffer, this.boneLo * 16, (this.boneHi - this.boneLo) * 16); this.boneLo = Infinity; this.boneHi = -1; }
  }

  /** Coarse CPU culling. For every view, lists the buckets that may contain visible instances: lists[view][class] = bucket indices. The GPU then culls the single instances.
   *  P = 6 planes per view (camera-relative), V = [maxDist, lodScale, isShadow, minSize] per view. */
  lists: number[][][] = Array.from({ length: MAXVIEWS }, () => CLASSES.map(() => []));
  private stamp = new Uint32Array(0); private stampN = 0;
  // reference camera, planes and lens of every view, for the lists of the near cells
  private epoch = new Uint32Array(MAXVIEWS); private epochN = 0; private refC = new Float64Array(MAXVIEWS * 3); private refP = new Float32Array(MAXVIEWS * 24); private refV = new Float32Array(MAXVIEWS * 4); private margin = new Float64Array(MAXVIEWS * 3); private refAge = new Uint32Array(MAXVIEWS); private order = new Uint32Array(0); private seenB = new Uint32Array(0); private seenN = 0;
  /** are the lists made for the reference camera of view v still good for this camera? If not, this one becomes the reference */
  private steady(v: number, cam: ArrayLike<number>, P: Float32Array, V: Float32Array) {
    const C = this.refC, Q = this.refP, R = this.refV, M = this.margin, m = v * 3, x = C[m] - cam[0], y = C[m + 1] - cam[1], z = C[m + 2] - cam[2], age = ++this.refAge[v];
    let turn = 0, shift = 0;
    for (let p = 0, o = v * 24; p < 6; p++, o += 4) {
      const a = P[o] - Q[o], b = P[o + 1] - Q[o + 1], c = P[o + 2] - Q[o + 2];
      turn = Math.max(turn, a * a + b * b + c * c);
      shift = Math.max(shift, Math.abs(P[o] * x + P[o + 1] * y + P[o + 2] * z + P[o + 3] - Q[o + 3]));
    }
    const way = Math.sqrt(x * x + y * y + z * z); turn = Math.sqrt(turn);
    if (this.epoch[v] > 0 && way < M[m] && turn < M[m + 1] && shift < M[m + 2] && R[v * 4] === V[v * 4] && Math.abs(V[v * 4 + 1] / R[v * 4 + 1] - 1) < LENS && Math.abs(V[v * 4 + 3] - R[v * 4 + 3]) <= LENS * R[v * 4 + 3]) return;
    // the centre of a wide sun view lies far from the camera and swings with it
    const most = v ? Math.max(MOST[2], V[v * 4] * .03) : MOST[2], k = AHEAD / age;
    M[m] = Math.min(MOST[0], Math.max(LEAST[0], way * k)); M[m + 1] = Math.min(MOST[1], Math.max(LEAST[1], turn * k)); M[m + 2] = Math.min(most, Math.max(LEAST[2], shift * k));
    this.refAge[v] = 0;
    this.epoch[v] = ++this.epochN;
    for (let i = 0; i < 3; i++) C[m + i] = cam[i];
    for (let i = v * 24; i < v * 24 + 24; i++) Q[i] = P[i];
    for (let i = v * 4; i < v * 4 + 4; i++) R[i] = V[i];
  }
  /** Buckets that the instances of a near cell may need in view v while the camera stays close to its reference: the rules of cull.wgsl, with the drift as margin. Pairs of first bucket and number */
  private listCell(c: Cell, v: number, L: NearList) {
    if (this.seenB.length < this.bucketCap) { this.seenB = new Uint32Array(this.bucketCap); this.seenN = 0; }
    const out = L.b, S = this.seenB, now = ++this.seenN, f = this.ball, u = this.inst.u32, C = this.refC, P = this.refP, cx = C[v * 3], cy = C[v * 3 + 1], cz = C[v * 3 + 2], far = this.refV[v * 4], lens = this.refV[v * 4 + 1], small = this.refV[v * 4 + 3], off = v ? IF.HIDDEN | IF.NOMAIN | IF.NOSHADOW : IF.HIDDEN | IF.NOMAIN, drift = this.margin[v * 3], turn = this.margin[v * 3 + 1], shift = this.margin[v * 3 + 2];
    out.length = 0; L.ver = c.ver; L.epoch = this.epoch[v];
    for (const i of c.items) {
      const q = i * 4, x = f[q] - cx, y = f[q + 1] - cy, z = f[q + 2] - cz, sc = f[q + 3], h = this.handles[this.modelOf[i]], r = h.radius * sc * 1.01 + .02, D = Math.sqrt(x * x + y * y + z * z), d = Math.max(0, (Math.max(0, D - r * .3) * .998 - .02) - drift);
      if (d > far || r < d * small * (1 - LENS)) continue;
      const slack = -r - shift - turn * D;
      let ok = true;
      for (let p = 0, o = v * 24; p < 6; p++, o += 4) if (P[o] * x + P[o + 1] * y + P[o + 2] * z + P[o + 3] < slack) { ok = false; break; }
      if (!ok || u[i * INST.W + 31] & off) continue;
      const k = lens / Math.max(.2, sc), a = d * k * (1 - LENS), b = (d + 2 * drift) * k * (1.004 + LENS) + .1;
      for (let l = 0; l < h.lods.length; l++) {
        if (a > h.dist[l]) continue;
        const first = h.bucket0 + h.lodStart[l], n = h.lods[l].length;
        if (n && S[first] !== now) { S[first] = now; out.push(first, n); }
        if (b <= h.dist[l]) break;
      }
    }
  }
  gather(cam: ArrayLike<number>, views: number, P: Float32Array, V: Float32Array, occ?: { hidden(mn: ArrayLike<number>, mx: ArrayLike<number>): boolean }) {
    if (this.stamp.length < this.bucketCap * MAXVIEWS) this.stamp = new Uint32Array(this.bucketCap * MAXVIEWS);
    const st = this.stamp, now = ++this.stampN, B = this.buckets, bc = this.bucketCap;
    for (let v = 0; v < views; v++) for (const l of this.lists[v]) l.length = 0;
    const mark = (v: number, h: ModelHandle, d0: number, d1: number) => {
      const k = V[v * 4 + 1], a = d0 * k / Math.max(.2, h.scMax), b = d1 * k / Math.max(.2, h.scMin);
      if (d0 * V[v * 4 + 3] > h.radius * h.scMax) return;
      for (let l = 0; l < h.lods.length; l++) {
        if (a > h.dist[l]) continue;
        const first = v * bc + h.bucket0 + h.lodStart[l], n = h.lods[l].length;
        if (n && st[first] !== now) { st[first] = now; for (let j = 0; j < n; j++) { const bi = h.bucket0 + h.lodStart[l] + j; this.lists[v][B[bi].ci].push(bi); } }
        if (b <= h.dist[l]) break;
      }
    };
    // Close to the camera a cell of 32 m touches every level of detail of its models, and the draws of all but one stay empty. Each of them
    // still costs the browser and the driver time, so there the instances are looked at one by one, with the rules of cull.wgsl and a little margin.
    const f = this.inst.f32, u = this.inst.u32, near = (v: number, i: number, ball: Float32Array, q: number) => {
      const x = ball[q] - cam[0], y = ball[q + 1] - cam[1], z = ball[q + 2] - cam[2], sc = ball[q + 3], h = this.handles[this.modelOf[i]], r = h.radius * sc * 1.01 + .02, d = Math.max(0, Math.sqrt(x * x + y * y + z * z) - r * .3) * .998 - .02;
      if (d > V[v * 4] || r < d * V[v * 4 + 3]) return;
      for (let p = 0, o = v * 24; p < 6; p++, o += 4) if (P[o] * x + P[o + 1] * y + P[o + 2] * z + P[o + 3] < -r) return;
      if (u[i * INST.W + 31] & (v ? IF.HIDDEN | IF.NOMAIN | IF.NOSHADOW : IF.HIDDEN | IF.NOMAIN)) return;
      const a = d * V[v * 4 + 1] / Math.max(.2, sc), b = a * 1.004 + .1;
      for (let l = 0; l < h.lods.length; l++) {
        if (a > h.dist[l]) continue;
        const first = v * bc + h.bucket0 + h.lodStart[l], n = h.lods[l].length;
        if (n && st[first] !== now) { st[first] = now; for (let j = 0; j < n; j++) { const bi = h.bucket0 + h.lodStart[l] + j; this.lists[v][B[bi].ci].push(bi); } }
        if (b <= h.dist[l]) break;
      }
    };
    for (let v = 0; v < views; v++) if (V[v * 4] >= 0) this.steady(v, cam, P, V);
    const H = this.handles, C2 = CELL / 2, a0 = [0, 0, 0], a1 = [0, 0, 0];
    for (const c of this.cells.values()) {
      const cx = c.x + C2 - cam[0], cy = (c.y0 + c.y1) / 2 - cam[1], cz = c.z + C2 - cam[2], hy = (c.y1 - c.y0) / 2, R = Math.sqrt(2 * C2 * C2 + hy * hy) + c.r, D = Math.sqrt(cx * cx + cy * cy + cz * cz);
      for (let v = 0; v < views; v++) {
        if (V[v * 4] < 0 || D - R > V[v * 4]) continue;
        let ok = true;
        for (let p = 0, o = v * 24; p < 6; p++, o += 4) if (P[o] * cx + P[o + 1] * cy + P[o + 2] * cz + P[o + 3] < -R) { ok = false; break; }
        if (!ok) continue;
        if (!v && occ) { a0[0] = c.x - c.r; a0[1] = c.y0; a0[2] = c.z - c.r; a1[0] = c.x + CELL + c.r; a1[1] = c.y1; a1[2] = c.z + CELL + c.r; if (occ.hidden(a0, a1)) continue; }
        if (D - R < NEAR) {
          const L = c.near[v] ??= { epoch: 0, ver: -1, b: [] }, vb = v * bc, out = this.lists[v];
          if (L.epoch !== this.epoch[v] || L.ver !== c.ver) this.listCell(c, v, L);
          for (let q = 0, l = L.b; q < l.length; q += 2) { const first = l[q]; if (st[vb + first] === now) continue; st[vb + first] = now; for (let bi = first, e = first + l[q + 1]; bi < e; bi++) out[B[bi].ci].push(bi); }
          continue;
        }
        const d0 = Math.max(0, D - R * 1.3), d1 = D + R;
        if (c.keysAt !== c.ver) { c.keysAt = c.ver; c.keys.length = 0; c.models.forEach((_, m) => c.keys.push(m)); }
        const K = c.keys;
        for (let q = 0; q < K.length; q++) mark(v, H[K[q]], d0, d1);
      }
    }
    const one = this.one;
    for (const i of this.dyn) {
      const o = i * INST.W;
      if (u[o + 31] & (IF.HIDDEN | IF.NOMAIN)) continue;
      const h = H[this.modelOf[i]], R = h.radius * 2 * h.scMax, cx = f[o + 3] - cam[0], cy = f[o + 7] - cam[1], cz = f[o + 11] - cam[2], D = Math.sqrt(cx * cx + cy * cy + cz * cz);
      for (let v = 0; v < views; v++) {
        if (V[v * 4] < 0 || D - R > V[v * 4] || (v && (u[o + 31] & IF.NOSHADOW))) continue;
        let ok = true;
        for (let p = 0, q = v * 24; p < 6; p++, q += 4) if (P[q] * cx + P[q + 1] * cy + P[q + 2] * cz + P[q + 3] < -R) { ok = false; break; }
        if (!ok) continue;
        if (!v && occ) { for (let a = 0; a < 3; a++) { a0[a] = f[o + 3 + a * 4] - R; a1[a] = f[o + 3 + a * 4] + R; } if (occ.hidden(a0, a1)) continue; }
        if (D - R < NEAR) {
          // the longest axis, as in the shader: a stretched instance has its own scale
          if (one[4] !== i || one[5] !== now) { one[4] = i; one[5] = now; this.sphere(i, Math.sqrt(Math.max(f[o] ** 2 + f[o + 4] ** 2 + f[o + 8] ** 2, f[o + 1] ** 2 + f[o + 5] ** 2 + f[o + 9] ** 2, f[o + 2] ** 2 + f[o + 6] ** 2 + f[o + 10] ** 2)), one as any, 0); }
          near(v, i, one as any, 0);
        } else mark(v, h, Math.max(0, D - R * 1.3), D + R);
      }
    }
    // fewer state changes: group by skinning and geometry page
    if (this.order.length < B.length) this.order = new Uint32Array(bc);
    const Z = this.order;
    for (let v = 0; v < views; v++) for (const l of this.lists[v]) {
      const n = l.length; if (n < 2) continue;
      for (let i = 0; i < n; i++) Z[i] = B[l[i]].geo.page << 20 | l[i];
      const q = Z.subarray(0, n).sort(); for (let i = 0; i < n; i++) l[i] = q[i] & 0xfffff;
    }
  }

  /** convert a loaded GMDL pack into registered models (one per model, or one per node when `perNode`) */
  loadPack(g: GBin, opt: { prefix?: string; perNode?: boolean; dist?: (m: any) => number[]; matPatch?: (m: MatDef) => void; only?: Set<string> } = {}): Record<string, ModelHandle> {
    const out: Record<string, ModelHandle> = {}, { pos, nrm, uv, idx, col, jnt, wgt } = g.arr, pre = opt.prefix ?? '';
    const ids: number[] = g.meta.materials.map((m: any, i: number) => { const d: MatDef = { ...m, name: `${pre}${m.asset ?? ''}/${m.name}#${i}` }; opt.matPatch?.(d); return this.mats.define(d); });
    for (const m of g.meta.models) {
      if (opt.only && !opt.only.has(m.name)) continue;
      const size = Math.hypot(...m.bounds.max.map((v: number, a: number) => v - m.bounds.min[a]));
      const dist = opt.dist?.(m) ?? m.lods.map((l: any, i: number) => l.maxDist ?? [6, 16, 42, 100][Math.min(3, i + (4 - Math.max(3, m.lods.length)))] * Math.max(.35, size) + 4);
      const groups = opt.perNode ? m.nodes.map((n: any, i: number) => ({ key: pre + m.name + '/' + n.name, f: (p: any) => p.node === i, node: n })) : [{ key: pre + m.name, f: () => true, node: null }];
      for (const gr of groups) {
        const ex = this.names.get(gr.key), short = gr.key.slice(pre.length); if (ex && (!ex.lite || g.meta.lite)) { out[short] = ex; continue; }
        const shape = (l: any) => {
          const prims = l.prims.filter(gr.f);
          if (!prims.length) return null;
          let nv = 0, ni = 0;
          const seen = new Map<string, number>(), key = (p: any) => `${p.baseVertex}/${p.vertexCount}/${p.node ?? -1}/${p.mat}`;
          for (const p of prims) { if (!seen.has(key(p))) { seen.set(key(p), nv); nv += p.vertexCount; } ni += p.indexCount; }
          const M: MeshData = { pos: new Float32Array(nv * 3), nrm: new Int8Array(nv * 4), uv: new Float32Array(nv * 2), idx: new Uint32Array(ni), mat: new Uint16Array(nv), col: col ? new Uint8Array(nv * 4) : undefined, jnt: jnt ? new Uint8Array(nv * 4) : undefined, wgt: wgt ? new Uint8Array(nv * 4) : undefined };
          let io = 0;
          for (const p of prims) {
            const b = seen.get(key(p))!, s = p.baseVertex, n = p.vertexCount;
            M.pos.set(pos.subarray(s * 3, (s + n) * 3), b * 3); (M.nrm as Int8Array).set(nrm.subarray(s * 4, (s + n) * 4), b * 4); M.uv.set(uv.subarray(s * 2, (s + n) * 2), b * 2);
            (M.mat as Uint16Array).fill(ids[p.mat], b, b + n);
            if (col) M.col!.set(col.subarray(s * 4, (s + n) * 4), b * 4);
            if (jnt) { M.jnt!.set(jnt.subarray(s * 4, (s + n) * 4), b * 4); M.wgt!.set(wgt.subarray(s * 4, (s + n) * 4), b * 4); }
            else if (!opt.perNode) bakeNode(nodeMat(m.nodes, p.node), M.pos as Float32Array, M.nrm as Int8Array, b, n);
            for (let k = 0; k < p.indexCount; k++) M.idx[io++] = idx[p.firstIndex + k] + b;
          }
          return [this.compact(M)];
        };
        // only the nearest shape is missing: the others are there already
        if (ex) { const first = shape(m.lods[0]); if (first) { out[short] = this.deepen(ex, first, dist, !!jnt, () => m.lods.map(shape).filter(Boolean)); continue; } }
        const lods = m.lods.map(shape), have = lods.filter(Boolean);
        if (!have.length) continue;
        out[short] = this.registerModel(gr.key, have, dist.slice(0, have.length), { skin: !!jnt, meta: { ...m.meta, node: gr.node, model: m.name }, pad: jnt ? .8 : 0, lite: g.meta.lite ? { ...m.full, mats: m.full.mats.map((i: number) => ids[i]) } : undefined });
      }
    }
    return out;
  }
  /** drop vertices a decimated LOD no longer references */
  private compact(m: MeshData): MeshData {
    const n = m.pos.length / 3, map = new Int32Array(n).fill(-1);
    let c = 0;
    for (const i of m.idx) if (map[i] < 0) map[i] = c++;
    if (c > n * .8) return m;
    const P = (a: any, k: number) => { if (!a) return undefined; const o = new a.constructor(c * k); for (let i = 0; i < n; i++) if (map[i] >= 0) for (let j = 0; j < k; j++) o[map[i] * k + j] = a[i * k + j]; return o; };
    const idx = new Uint32Array(m.idx.length);
    for (let i = 0; i < idx.length; i++) idx[i] = map[m.idx[i]];
    return { pos: P(m.pos, 3), nrm: P(m.nrm, m.nrm instanceof Float32Array ? 3 : 4), uv: P(m.uv, 2), idx, mat: typeof m.mat === 'number' ? m.mat : P(m.mat, 1), col: P(m.col, 4), light: P(m.light, 4), jnt: P(m.jnt, 4), wgt: P(m.wgt, 4) };
  }
}
