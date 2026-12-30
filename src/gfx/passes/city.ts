// 2.5-D picture of the city for everything that needs to look around corners: light bounce, reflections of things that are not on screen,
// far sun shadows, occlusion culling. Two maps:
//  near  1024² texels of 0.5 m around the camera, drawn from above from the real chunks (so demolished buildings disappear), addressed toroidally
//  far   the whole city at 4 m from public/data/city_height.gbin (tools/gfx/cityheight.py), optional
import { device, buffer, BU, tex2D, ComputePass, ScreenPass, mipView, viewOf, bgl, BindCache, shader } from '../gpu';
import { loadGBin, type GBin } from '../../core/gbin';
import { INST, IF, CELL, matReady, type Chunk } from '../scene';
import type { Renderer } from '../renderer';
import { DEPTH } from '../formats';
import { boxDist } from './shadow';

export const NEAR = { SIZE: 512, TEX: 1024, CELL: .5, BLOCK: 64, NB: 8, Y0: -64, YR: 512 };
const MIPS = 8;            // near pyramid 0.5 m … 64 m
const CAN = 256;           // near canopy map, 2 m texels
const SWN = 512, SWNP = 9; // near sun sweep: 1 m texels, 9 doubling steps
interface FarData { meta: any; nx: number; nz: number; top: Uint16Array; occ: Uint16Array; onx: number; onz: number }

export class City {
  // near
  nearH: GPUTexture; nearC: GPUTexture; private nearD: GPUTexture; canopy: GPUTexture; nearS: GPUTexture; private nearS2: GPUTexture;
  // far
  farH: GPUTexture; farC: GPUTexture; farS: GPUTexture; private farS2: GPUTexture; private farBase: GPUTexture;
  data: FarData | null = null;
  layout: GPUBindGroupLayout; private cache: BindCache;
  /** min corner of the valid near square in blocks */ bx = 1e9; bz = 1e9;
  private want = new Map<number, { bx: number; bz: number; again: number; t: number }>();
  private valid = new Uint8Array(NEAR.NB * NEAR.NB); private uBlock: GPUBuffer; private uGroup: GPUBindGroup;
  private pTop: { get(): GPURenderPipeline }; private pBase: ScreenPass; private cCopy: ComputePass; private cMip: ComputePass; private cSweep: ComputePass; private cSweepF: ComputePass;
  private uMip: GPUBuffer[] = []; private uSweep: GPUBuffer[] = []; private uSweepF: GPUBuffer[] = [];
  private canCpu = new Uint16Array(CAN * CAN * 4); private canDirty = new Set<number>();
  private sweepKey = ''; private farStep = -1; private farKey = [9, 9, 9]; farReady = false; version = 0;
  // CPU copy of solid heights for occlusion culling: 4 m cells of the near square, minimum over the cell, -1e9 = unknown or open
  occ = new Float32Array(128 * 128).fill(-1e9); private cOcc: ComputePass; private occBuf: GPUBuffer; private occRead: { b: GPUBuffer; busy: boolean }[] = [];
  private occQ: [number, number][] = []; occVersion = 0;
  stats = { blocks: 0, draws: 0 };

  constructor(private r: Renderer) {
    const TB = GPUTextureUsage.TEXTURE_BINDING, RA = GPUTextureUsage.RENDER_ATTACHMENT, ST = GPUTextureUsage.STORAGE_BINDING, CD = GPUTextureUsage.COPY_DST, N = NEAR.TEX;
    this.nearH = tex2D(N, N, 'r32float', TB | ST, { mips: MIPS, label: 'cityNearH' });
    this.nearC = tex2D(N, N, 'rgba8unorm', TB | RA, { layers: 2, label: 'cityNearC' });
    this.nearD = tex2D(N, N, DEPTH, TB | RA, { label: 'cityNearD' });
    this.canopy = tex2D(CAN, CAN, 'rgba16float', TB | CD, { label: 'cityCanopy' });
    this.nearS = tex2D(SWN, SWN, 'rgba16float', TB | ST, { label: 'citySweepN' });
    this.nearS2 = tex2D(SWN, SWN, 'rgba16float', TB | ST, { label: 'citySweepN2' });
    this.farH = tex2D(1, 1, 'r32float', TB | CD | ST, { label: 'cityFarH' });
    this.farC = tex2D(1, 1, 'rgba8unorm', TB | CD, { layers: 2, label: 'cityFarC' });
    this.farBase = tex2D(1, 1, 'rgba16float', TB | CD, { label: 'cityFarBase' });
    this.farS = tex2D(1, 1, 'rgba16float', TB | ST, { label: 'citySweepF' }); this.farS2 = tex2D(1, 1, 'rgba16float', TB | ST);
    this.layout = bgl(['tu', 'ta', 't', 't', 'tu', 'ta', 't'], 6, 'city');
    this.cache = new BindCache(this.layout, 'city');
    // block rendering: one draw state per frame and block, dynamic data through the pass uniform (vp + wall/default colours)
    this.uBlock = buffer(80 * 1, BU.U, 'cityBlock');
    this.uGroup = device.createBindGroup({ layout: r.passLayout, entries: [{ binding: 0, resource: { buffer: this.uBlock } }] });
    this.pTop = r.geoPipe({ label: 'citytop', module: shader('cityrender.wgsl'), targets: [{ format: 'rgba8unorm' }, { format: 'rgba8unorm' }], layouts: [r.frameLayout, r.scene.layout, r.passLayout], cull: 'none' });
    this.pBase = new ScreenPass('citybase', 'citybase.wgsl', ['tu', 'ta'], ['rgba8unorm', 'rgba8unorm'], { frame: r.frameLayout, depth: { format: DEPTH, depthWriteEnabled: true, depthCompare: 'always' } });
    this.cCopy = new ComputePass('citycopy', 'citymip.wgsl', ['w:r32float', '', 'td', 'u'], { entry: 'copy', defs: { COPY: true } });
    this.cMip = new ComputePass('citymip', 'citymip.wgsl', ['w:r32float', 'tu', '', 'u'], { entry: 'mip' });
    this.cSweep = new ComputePass('citysweep', 'citysweep.wgsl', ['w:rgba16float', 't', 'tu', 't', 'u'], { frame: r.frameLayout, entry: 'near' });
    this.cSweepF = new ComputePass('citysweepf', 'citysweep.wgsl', ['w:rgba16float', 't', 'tu', 't', 'u'], { frame: r.frameLayout, entry: 'far' });
    this.cOcc = new ComputePass('cityocc', 'cityocc.wgsl', ['tu', 's', 'u']);
    this.occBuf = buffer(256 * 4 + 16, BU.S | BU.SRC, 'cityOcc');
    for (let i = 0; i < 3; i++) this.occRead.push({ b: device.createBuffer({ size: 1024, usage: 0x1 | 0x8 }), busy: false });
    for (let i = 0; i < 16; i++) { this.uMip.push(buffer(32, BU.U, 'cityMipU')); this.uSweep.push(buffer(32, BU.U, 'citySweepU')); this.uSweepF.push(buffer(32, BU.U, 'citySweepFU')); }
    for (let k = 0; k < SWNP; k++) device.queue.writeBuffer(this.uSweep[k], 0, new Float32Array([2 ** k, k, SWNP, 0]));
  }

  group() { return this.cache.get([this.nearH, this.nearCv, this.nearS, this.canopy, this.farH, this.farCv, this.farS]); }
  private get nearCv() { return (this.nearC as any)._a ??= this.nearC.createView({ dimension: '2d-array' }); }
  private get farCv() { return (this.farC as any)._a ??= this.farC.createView({ dimension: '2d-array' }); }

  /** map of the whole city (optional). Without a check it is used at once; with one it is fetched and waits until ok(x, z, ground) says that the ground of the running world is the real one (features/cityfar.ts) */
  async load(ok?: (ground: (x: number, z: number) => number) => boolean) {
    let g: GBin;
    try { g = await loadGBin('data/city_height.gbin', 2); } catch { return false; }
    const q = g.meta, G0 = g.arr.ground as Uint16Array, ground = (x: number, z: number) => { const i = Math.floor((x - q.x0) / (q.cell * 2)), j = Math.floor((z - q.z0) / (q.cell * 2)); return i < 0 || j < 0 || i >= q.cnx || j >= q.cnz ? NaN : G0[j * q.cnx + i] / q.yScale + q.y0; };
    while (ok && !ok(ground)) await new Promise(f => setTimeout(f, 400));
    this.install(g); return true;
  }
  private install(g: GBin) {
    const m = g.meta, TB = GPUTextureUsage.TEXTURE_BINDING, ST = GPUTextureUsage.STORAGE_BINDING, CD = GPUTextureUsage.COPY_DST;
    const top = g.arr.top as Uint16Array, nx = m.nx, nz = m.nz, W = Math.ceil(nx / 128) * 128, H = Math.ceil(nz / 128) * 128;
    const old = [this.farH, this.farC, this.farBase, this.farS, this.farS2];
    this.farH = tex2D(W, H, 'r32float', TB | CD | ST, { mips: MIPS, label: 'cityFarH' });
    const f = new Float32Array(W * H).fill(-1000);
    for (let z = 0; z < nz; z++) for (let x = 0; x < nx; x++) f[z * W + x] = top[z * nx + x] / m.yScale + m.y0;
    device.queue.writeTexture({ texture: this.farH }, f, { bytesPerRow: W * 4 }, [W, H]);
    const cw = W / 2, ch = H / 2, C = new Uint8Array(cw * ch * 4), put = (src: Uint16Array, layer: number) => {
      for (let z = 0; z < m.cnz; z++) for (let x = 0; x < m.cnx; x++) { const v = src[z * m.cnx + x], o = (z * cw + x) * 4; C[o] = (v >> 11) * 255 / 31; C[o + 1] = ((v >> 5) & 63) * 255 / 63; C[o + 2] = (v & 31) * 255 / 31; C[o + 3] = 255; }
      device.queue.writeTexture({ texture: this.farC, origin: [0, 0, layer] }, C, { bytesPerRow: cw * 4 }, [cw, ch]);
    };
    this.farC = tex2D(cw, ch, 'rgba8unorm', TB | CD, { layers: 2, label: 'cityFarC' });
    put(g.arr.ctop, 0); put(g.arr.cwall, 1);
    // base of the sweep at 8 m: solid height, canopy top, ground, openness
    this.farBase = tex2D(cw, ch, 'rgba16float', TB | CD, { label: 'cityFarBase' });
    const half = new Uint16Array(cw * ch * 4), G = g.arr.ground as Uint16Array, K = g.arr.canopy as Uint8Array, O = g.arr.open as Uint8Array;
    for (let z = 0; z < ch; z++) for (let x = 0; x < cw; x++) {
      const o = (z * cw + x) * 4;
      if (x >= m.cnx || z >= m.cnz) { half[o] = f16(-1000); half[o + 1] = f16(-1000); half[o + 2] = 0; half[o + 3] = f16(1); continue; }
      const i = z * m.cnx + x, X = Math.min(nx - 1, x * 2), Z = Math.min(nz - 1, z * 2), X1 = Math.min(nx - 1, X + 1), Z1 = Math.min(nz - 1, Z + 1), gy = G[i] / m.yScale + m.y0;
      const avg = (top[Z * nx + X] + top[Z * nx + X1] + top[Z1 * nx + X] + top[Z1 * nx + X1]) / 4 / m.yScale + m.y0;
      half[o] = f16(avg); half[o + 1] = f16(K[i * 2 + 1] > 40 ? gy + K[i * 2] / 4 : -1000); half[o + 2] = f16(gy); half[o + 3] = f16(O[i] / 255);
    }
    device.queue.writeTexture({ texture: this.farBase }, half, { bytesPerRow: cw * 8 }, [cw, ch]);
    this.farS = tex2D(cw, ch, 'rgba16float', TB | ST, { label: 'citySweepF' }); this.farS2 = tex2D(cw, ch, 'rgba16float', TB | ST, { label: 'citySweepF2' });
    this.data = { meta: m, nx, nz, top, occ: g.arr.occ, onx: m.cnx, onz: m.cnz };
    setTimeout(() => old.forEach(t => t.destroy()), 500);
    const enc = device.createCommandEncoder(), p = enc.beginComputePass({ label: 'cityfar mips' });
    for (let k = 1; k < MIPS; k++) { const u = buffer(32, BU.U, 'u', new Int32Array([0, 0, W >> k, H >> k, k, 0, 0, 0])); this.cMip.run(p, [mipView(this.farH, k), mipView(this.farH, k - 1), null, u], Math.ceil((W >> k) / 8), Math.ceil((H >> k) / 8)); }
    p.end();
    device.queue.submit([enc.finish()]);
    this.farStep = 0; this.farReady = false; this.version++;
    for (let i = 0; i < 64; i++) this.request(this.bx + (i & 7), this.bz + (i >> 3), 0);
  }
  /** ground height of the coarse city map, NaN outside */
  private key(bx: number, bz: number) { return (bx + 4096) * 8192 + bz + 4096; }
  private request(bx: number, bz: number, again: number) { const k = this.key(bx, bz); if (!this.want.has(k)) this.want.set(k, { bx, bz, again, t: this.r.frame }); }

  /** CPU part, before scene.flush(): scroll, collect changed blocks, refresh wall colours */
  private jobs: { bx: number; bz: number; again: number; chunks: Chunk[] }[] = [];
  prepare(cut: boolean) {
    const cam = this.r.view.pos, B = NEAR.BLOCK, nb = NEAR.NB, S = this.r.scene;
    const fx = cam[0] / B - nb / 2, fz = cam[2] / B - nb / 2;
    // scroll with half a block of hysteresis
    let nx = this.bx, nz = this.bz;
    if (Math.abs(fx - nx) > .75) nx = Math.round(fx); if (Math.abs(fz - nz) > .75) nz = Math.round(fz);
    if (nx !== this.bx || nz !== this.bz) {
      for (let i = 0; i < nb; i++) for (let j = 0; j < nb; j++) {
        const x = nx + i, z = nz + j;
        if (x >= this.bx && x < this.bx + nb && z >= this.bz && z < this.bz + nb) continue;
        this.valid[(z & 7) * 8 + (x & 7)] = 0; this.voidOcc(x, z); this.request(x, z, 0); this.clearCanopy(x, z);
      }
      this.bx = nx; this.bz = nz; this.version++; this.sweepKey = '';
      for (const [k, w] of this.want) if (w.bx < nx || w.bx >= nx + nb || w.bz < nz || w.bz >= nz + nb) this.want.delete(k);
    }
    for (const d of S.dirty) {
      const x0 = Math.max(nx, Math.floor(d[0] / B)), x1 = Math.min(nx + nb - 1, Math.floor(d[3] / B)), z0 = Math.max(nz, Math.floor(d[2] / B)), z1 = Math.min(nz + nb - 1, Math.floor(d[5] / B));
      for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) if (d[6] & 1) this.request(x, z, 0); else this.canDirty.add((x + 4096) * 8192 + z + 4096);
    }
    this.jobs.length = 0;
    if (this.want.size) {
      const L = [...this.want.values()].filter(w => this.r.frame >= w.t);
      const pr = (w: { bx: number; bz: number }) => Math.hypot((w.bx + .5) * B - cam[0], (w.bz + .5) * B - cam[2]) + (this.valid[(w.bz & 7) * 8 + (w.bx & 7)] ? 60 : 0);
      L.sort((a, b) => pr(a) - pr(b));
      const n = cut ? 64 : this.r.q.tier === 'low' ? 1 : 2, tmp: number[] = [0, 0, 0];
      for (const w of L.slice(0, n)) {
        this.want.delete(this.key(w.bx, w.bz));
        const x0 = w.bx * B, z0 = w.bz * B, chunks: Chunk[] = [];
        let pend = false;
        for (const c of S.chunks) {
          if (c.min[0] >= x0 + B || c.max[0] <= x0 || c.min[2] >= z0 + B || c.max[2] <= z0 || !c.visible || c.fadeDir < 0) continue;
          const d = boxDist(c, cam);
          if (d < c.minDist || d >= c.maxDist) continue;
          chunks.push(c);
          S.wallAlbedo(c, tmp);
          const o = c.model * 24 + 12, f = S.models.f32;
          if (f[o] !== Math.fround(tmp[0]) || f[o + 1] !== Math.fround(tmp[1])) { f[o] = tmp[0]; f[o + 1] = tmp[1]; f[o + 2] = tmp[2]; S.models.touch(c.model); }
          if (!pend && w.again < 3) for (const m of c.mats) if (!matReady(this.r.mats, m)) { pend = true; break; }
        }
        this.jobs.push({ bx: w.bx, bz: w.bz, again: w.again, chunks });
        // average colours arrive with the textures: draw such blocks once more a little later
        if (pend) this.want.set(this.key(w.bx, w.bz), { bx: w.bx, bz: w.bz, again: w.again + 1, t: this.r.frame + 90 });
      }
    }
    this.updateCanopy(cut ? 64 : 1);
    this.stats.blocks = this.jobs.length;
  }

  private voidOcc(bx: number, bz: number) { for (let v = 0; v < 16; v++) this.occ.fill(-1e9, ((bz & 7) * 16 + v) * 128 + (bx & 7) * 16, ((bz & 7) * 16 + v) * 128 + (bx & 7) * 16 + 16); }
  // ------------------------------------------------------------------------------------------------ tree crowns (from foliage instances)
  private clearCanopy(bx: number, bz: number) { this.canDirty.add((bx + 4096) * 8192 + bz + 4096); }
  private updateCanopy(n: number) {
    if (!this.canDirty.size) return;
    const S = this.r.scene, H = S.handles, f = S.inst.f32, B = NEAR.BLOCK, tb = CAN / NEAR.NB, tx = B / tb;
    for (const k of this.canDirty) {
      if (n-- <= 0) break;
      this.canDirty.delete(k);
      const bx = Math.floor(k / 8192) - 4096, bz = (k % 8192) - 4096;
      if (bx < this.bx || bx >= this.bx + 8 || bz < this.bz || bz >= this.bz + 8) continue;
      const top = new Float32Array(tb * tb).fill(-1000), bot = new Float32Array(tb * tb).fill(1000), den = new Float32Array(tb * tb), x0 = bx * B, z0 = bz * B, seen = new Set<number>();
      for (let cx = x0 - 16; cx <= x0 + B + 16; cx += CELL) for (let cz = z0 - 16; cz <= z0 + B + 16; cz += CELL) {
        const c = S.cells.get((Math.floor(cx / CELL) + 32768) * 65536 + Math.floor(cz / CELL) + 32768);
        if (!c) continue;
        for (const i of c.items) {
          if (seen.has(i)) continue;
          seen.add(i);
          const h = H[S.instModel(i)];
          if (!h || h.radius < 1.2 || !h.lods[0].some(p => p.cls === 'foliage')) continue;
          const o = i * INST.W;
          if (S.inst.u32[o + 31] & IF.HIDDEN) continue;
          const sc = Math.hypot(f[o + 1], f[o + 5], f[o + 9]), hh = (h.max[1] - h.min[1]) * sc, rr = Math.max(h.max[0] - h.min[0], h.max[2] - h.min[2]) * .46 * sc, px = f[o + 3], py = f[o + 7] + h.min[1] * sc, pz = f[o + 11];
          if (hh < 2) continue;
          const y1 = py + hh, y0 = py + hh * (hh > 5 ? .38 : .2), cy = (y0 + y1) / 2, ry = (y1 - y0) / 2;
          for (let v = Math.max(0, Math.floor((pz - rr - z0) / tx)); v < Math.min(tb, Math.ceil((pz + rr - z0) / tx)); v++) for (let u = Math.max(0, Math.floor((px - rr - x0) / tx)); u < Math.min(tb, Math.ceil((px + rr - x0) / tx)); u++) {
            const dx = (x0 + (u + .5) * tx - px) / rr, dz = (z0 + (v + .5) * tx - pz) / rr, q = 1 - dx * dx - dz * dz;
            if (q <= 0) continue;
            const e = Math.sqrt(q) * ry, j = v * tb + u;
            if (cy + e > top[j]) top[j] = cy + e; if (cy - e < bot[j]) bot[j] = cy - e;
            den[j] = Math.min(.55, den[j] + .30 * Math.min(1, 6 / Math.max(rr, 1)));
          }
        }
      }
      const out = new Uint16Array(tb * tb * 4);
      for (let j = 0; j < tb * tb; j++) { out[j * 4] = f16(top[j]); out[j * 4 + 1] = f16(bot[j]); out[j * 4 + 2] = f16(den[j]); out[j * 4 + 3] = 0; }
      device.queue.writeTexture({ texture: this.canopy, origin: [(bx & 7) * tb, (bz & 7) * tb] }, out, { bytesPerRow: tb * 8 }, [tb, tb]);
      this.sweepKey = '';
    }
  }

  /** GPU part: redraw blocks, rebuild their mips, sweep sun shadows */
  render(enc: GPUCommandEncoder) {
    const r = this.r, S = r.scene, G = S.geo.pages, N = NEAR, T = N.BLOCK / N.CELL, cam = r.view.pos;
    this.stats.draws = 0;
    for (const j of this.jobs) {
      const tx = (j.bx & 7) * T, tz = (j.bz & 7) * T, x0 = j.bx * N.BLOCK, z0 = j.bz * N.BLOCK;
      // camera-relative world → block clip space, depth = (y - Y0) / YR
      const s = 2 / N.BLOCK, u = new Float32Array(20);
      u[0] = s; u[12] = (cam[0] - x0) * s - 1; u[9] = -s; u[13] = 1 - (cam[2] - z0) * s; u[6] = 1 / N.YR; u[14] = (cam[1] - N.Y0) / N.YR; u[15] = 1;
      const own = buffer(80, BU.U, 'cityBlockU', u), bg = device.createBindGroup({ layout: r.passLayout, entries: [{ binding: 0, resource: { buffer: own } }] });
      const p = enc.beginRenderPass({ label: 'cityblock', colorAttachments: [0, 1].map(l => ({ view: mipView(this.nearC, 0, '2d', l), loadOp: 'load', storeOp: 'store' } as any)), depthStencilAttachment: { view: viewOf(this.nearD), depthLoadOp: 'load', depthStoreOp: 'store' }, timestampWrites: r.ts('cityblock') });
      p.setViewport(tx, tz, T, T, 0, 1); p.setScissorRect(tx, tz, T, T);
      this.pBase.draw(p, [this.farH, this.farCv], { frame: r.frameGroup });
      p.setPipeline(this.pTop.get()); p.setBindGroup(0, r.frameGroup); p.setBindGroup(1, r.sceneGroup(true)); p.setBindGroup(2, bg); r.directDraw(p);
      let page = -1;
      for (const c of j.chunks) for (const q of c.parts) {
        if (q.cls !== 'opaque' && q.cls !== 'masked') continue;
        if (q.geo.page !== page) { page = q.geo.page; p.setVertexBuffer(0, G[page].vb); p.setIndexBuffer(G[page].ib, 'uint32'); }
        p.drawIndexed(q.geo.icount, 1, q.geo.ibase, q.geo.vbase, c.slot);
        this.stats.draws++;
      }
      p.end();
      const cp = enc.beginComputePass({ label: 'citymips' }), tmp: GPUBuffer[] = [];
      for (let k = 0; k < MIPS; k++) {
        const n = Math.max(1, T >> k), um = buffer(32, BU.U, 'cityMipU', new Int32Array([tx >> k, tz >> k, n, n, k, 0, 0, 0]));
        tmp.push(um);
        if (!k) this.cCopy.run(cp, [mipView(this.nearH, 0), null, this.nearD, um], T / 8, T / 8); else this.cMip.run(cp, [mipView(this.nearH, k), mipView(this.nearH, k - 1), null, um], Math.ceil(n / 8), Math.ceil(n / 8));
      }
      cp.end();
      this.occQ.push([j.bx, j.bz]);
      r.after(() => { own.destroy(); for (const u of tmp) u.destroy(); });
      this.valid[(j.bz & 7) * 8 + (j.bx & 7)] = 1;
      this.sweepKey = '';
    }
    const rd = this.occQ.length ? this.occRead.find(q => !q.busy) : null;
    if (rd) {
      const [bx, bz] = this.occQ.shift()!, u = buffer(16, BU.U, 'occU', new Int32Array([(bx & 7) * T, (bz & 7) * T, 0, 0]));
      this.cOcc.run(enc, [mipView(this.nearH, 0), this.occBuf, u], 1);
      enc.copyBufferToBuffer(this.occBuf, 0, rd.b, 0, 1024);
      rd.busy = true;
      r.after(() => {
        u.destroy();
        rd.b.mapAsync(1).then(() => {
          const a = new Float32Array(rd.b.getMappedRange());
          for (let v = 0; v < 16; v++) for (let q = 0; q < 16; q++) this.occ[((bz & 7) * 16 + v) * 128 + (bx & 7) * 16 + q] = a[v * 16 + q];
          rd.b.unmap(); rd.busy = false; this.occVersion++;
        }).catch(() => { });
      });
    }
    this.sweep(enc);
  }

  /** height of the sun's shadow boundary above every texel, by step doubling: S(p) = max over t of H(p + t·dir) - t·tan(elevation) */
  private sweep(enc: GPUCommandEncoder) {
    const r = this.r, d = r.env.sunDir, key = `${d[0].toFixed(3)},${d[1].toFixed(3)},${d[2].toFixed(3)}`;
    const FG = r.frameGroup;
    if (key !== this.sweepKey && this.bx < 1e8 && (r.frame % 4 === 0 || !this.sweepKey)) {
      this.sweepKey = key;
      const p = enc.beginComputePass({ label: 'citysweep', timestampWrites: r.ts('sweep') });
      for (let k = 0; k < SWNP; k++) { const a = (SWNP - k) & 1 ? this.nearS : this.nearS2, b = a === this.nearS ? this.nearS2 : this.nearS; this.cSweep.run(p, [a, b, this.nearH, this.canopy, this.uSweep[k]], SWN / 8, SWN / 8, 1, { frame: FG }); }
      p.end();
    }
    // the far map changes slowly: one step per frame, the finished result is swapped in at the end
    if (this.data && (this.farStep >= 0 || Math.hypot(d[0] - this.farKey[0], d[1] - this.farKey[1], d[2] - this.farKey[2]) > .004)) {
      const steps = 9;
      if (this.farStep < 0) this.farStep = 0;
      if (!this.farReady) this.farStep = 0;
      if (this.farStep === 0) { this.farKey = [d[0], d[1], d[2]]; for (let k = 0; k < steps; k++) device.queue.writeBuffer(this.uSweepF[k], 0, new Float32Array([2 ** k, k, steps, 0, d[0], d[1], d[2], 0])); }
      const w = this.farBase.width, h = this.farBase.height, p = enc.beginComputePass({ label: 'cityfarsweep' });
      const W = (this as any).farW ??= [0, 1].map(() => tex2D(w, h, 'rgba16float', GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.STORAGE_BINDING, { label: 'citySweepW' })) as GPUTexture[];
      do {
        const k = this.farStep, last = k === steps - 1, dst = last ? this.farS2 : W[k & 1], src = k ? W[(k - 1) & 1] : this.farBase;
        this.cSweepF.run(p, [dst, src, this.farH, this.farBase, this.uSweepF[k]], Math.ceil(w / 8), Math.ceil(h / 8), 1, { frame: FG });
        this.farStep = last ? -1 : k + 1;
        if (last) { const t = this.farS; this.farS = this.farS2; this.farS2 = t; this.farReady = true; }
      } while (this.farStep > 0 && !((this as any).farOnce));
      (this as any).farOnce = true;
      p.end();
    }
  }
  /** frame uniform fields */
  uniforms() {
    const m = this.data?.meta;
    this.r.put('near', [this.bx * NEAR.BLOCK, this.bz * NEAR.BLOCK, NEAR.SIZE, this.bx < 1e8 ? 1 : 0]);
    this.r.put('far', m ? [m.x0, m.z0, m.cell, this.farReady ? 1 : 0] : [0, 0, 4, 0]);
  }
}
const fb = new Float32Array(1), ib = new Uint32Array(fb.buffer);
/** float → half float bits */
export function f16(v: number): number {
  fb[0] = v;
  const x = ib[0], s = (x >> 16) & 0x8000, e = ((x >> 23) & 255) - 112, m = x & 0x7fffff;
  if (e <= 0) return e < -10 ? s : s | (((m | 0x800000) >> (1 - e)) + 0x1000 >> 13);
  if (e >= 31) return s | 0x7bff;
  return (s | (e << 10) | (m >> 13)) + ((m >> 12) & 1);
}
