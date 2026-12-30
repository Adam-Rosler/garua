// Sun cascades + shadow atlas of the nearest local lights. Both live in one depth texture array: layers 0..n-1 = cascades, then one or two layers of
// cached fixed casters and the same number of layers with moving casters on top.
import { device, buffer, BU, tex2D, bgl, shader } from '../gpu';
import { IF, INST, type Chunk } from '../scene';
import type { LightHandle } from '../lights';
import type { Renderer } from '../renderer';
import { DEPTH } from '../formats';
import { v3, clamp, type V3 } from '../../core/math';
import type { MatClass } from '../materials';

export const MAXLOCAL = 32;
/** size of the uniform SU in lights.wgsl: 4 matrices, 4 vectors, then MAXLOCAL × (matrix, rect, params) */
const SU_FLOATS = 80 + MAXLOCAL * 24;
const CASTERS: MatClass[] = ['opaque', 'masked', 'foliage'];

interface Cascade { vp: Float32Array; cam: number[]; texel: number; range: number; last: number }
interface Slot {
  light: LightHandle | null; /** fixed casters must be drawn again */ dirty: boolean; fade: number; near: number; half: number; vp: Float32Array; /** world position and direction the maps were drawn for */ at: number[];
  /** moving casters were drawn into the second layer */ live: boolean; drawn: boolean; u: Float32Array; group: GPUBindGroup; planes: Float32Array;
}

export class Shadows {
  tex!: GPUTexture; view!: GPUTextureView; private layers: GPUTextureView[] = [];
  su: GPUBuffer; U = new Float32Array(SU_FLOATS);
  private casc: Cascade[] = []; private passU: GPUBuffer[] = []; private groups: GPUBindGroup[] = [];
  far: number[] = []; due: boolean[] = [];
  slots: Slot[] = []; private slotU!: GPUBuffer;
  private slotData = new Float32Array(64 * MAXLOCAL);
  tile = 512; private staticLayers = 1;
  private copyPipe: GPURenderPipeline; private copyLayout: GPUBindGroupLayout; private copyGroups: GPUBindGroup[] = [];
  stats = { slots: 0, fixed: 0, live: 0 };

  constructor(private r: Renderer) {
    this.su = buffer(SU_FLOATS * 4, BU.U, 'shadowU');
    this.copyLayout = bgl(['tda'], 2, 'shadowcopy');
    const m = shader('shadowcopy.wgsl');
    this.copyPipe = device.createRenderPipeline({ label: 'shadowcopy', layout: device.createPipelineLayout({ bindGroupLayouts: [this.copyLayout] }), vertex: { module: m, entryPoint: 'vs' }, fragment: { module: m, entryPoint: 'fs', targets: [] }, primitive: { topology: 'triangle-list' }, depthStencil: { format: DEPTH, depthWriteEnabled: true, depthCompare: 'always' } });
    this.make();
  }
  /** other number, size or reach of the maps while the game runs */
  rebuild() {
    for (let i = 0; i < this.slots.length; i++) this.release(i);
    const old = [...this.passU, this.slotU];
    this.make();
    setTimeout(() => old.forEach(b => b.destroy()), 400);
  }
  private make() {
    const q = this.r.q, n = q.cascades, res = q.shadowRes, N = Math.min(MAXLOCAL, q.shadowLights ?? 16);
    this.staticLayers = Math.max(1, Math.ceil(N / 16));
    this.tile = res / 4;
    const old = this.tex as GPUTexture | undefined; if (old) setTimeout(() => old.destroy(), 400);
    this.tex = tex2D(res, res, DEPTH, GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING, { layers: n + this.staticLayers * 2, label: 'shadow' });
    this.view = this.tex.createView({ dimension: '2d-array' });
    this.layers = Array.from({ length: n + this.staticLayers * 2 }, (_, i) => this.tex.createView({ dimension: '2d', baseArrayLayer: i, arrayLayerCount: 1 }));
    const D = q.shadowDist;
    this.far = n === 3 ? [9, D * .2, D, 0] : [7.5, 28, D * .27, D];
    this.passU = []; this.groups = []; this.casc = [];
    for (let i = 0; i < n; i++) {
      this.passU.push(buffer(80, BU.U, 'passU'));
      this.groups.push(device.createBindGroup({ layout: this.r.passLayout, entries: [{ binding: 0, resource: { buffer: this.passU[i] } }] }));
      this.casc.push({ vp: new Float32Array(16), cam: [0, 0, 0], texel: 1, range: 1, last: -99 });
    }
    this.slotU = buffer(256 * N, BU.U, 'slotU');
    this.slots = Array.from({ length: N }, (_, i) => ({ light: null, dirty: true, fade: 0, near: .2, half: 1, vp: new Float32Array(16), at: [], live: false, drawn: false, u: this.slotData.subarray(i * 64, i * 64 + 20), planes: new Float32Array(24), group: device.createBindGroup({ layout: this.r.passLayout, entries: [{ binding: 0, resource: { buffer: this.slotU, offset: 256 * i, size: 80 } }] }) }));
    this.copyGroups = Array.from({ length: this.staticLayers }, (_, i) => device.createBindGroup({ layout: this.copyLayout, entries: [{ binding: 0, resource: this.tex.createView({ dimension: '2d-array', baseArrayLayer: n + i, arrayLayerCount: 1 }) }] }));
  }
  group(c: number) { return this.groups[c]; }
  texel(c: number) { return this.casc[c].texel; }

  /** fit the cascades, decide which are redrawn this frame, upload all shadow matrices */
  update(fovY: number, aspect: number, cut: boolean) {
    const r = this.r, S = r.env.sunDir, n = r.q.cascades, cam = r.view.pos, f = r.fwd, res = r.q.shadowRes;
    const z = v3.norm([0, 0, 0], S), up: V3 = Math.abs(z[1]) > .97 ? [0, 0, 1] : [0, 1, 0], x = v3.norm([0, 0, 0], v3.cross([0, 0, 0], up, z)), y = v3.cross([0, 0, 0], z, x);
    const th = Math.atan(Math.tan(fovY / 2) * Math.hypot(1, aspect));
    this.due.length = 0;
    for (let c = 0; c < n; c++) {
      const C = this.casc[c], every = (r.q.rescue ? [1, 2, 6, 8] : [1, 1, 2, 4])[c];
      if (!cut && r.frame - C.last < every && r.frame !== C.last) { this.due.push(false); continue; }
      this.due.push(true); C.last = r.frame;
      const fr = this.far[c], nr = c ? this.far[c - 1] * .84 * Math.cos(th) : 0;
      let best = 1e9, bt = 0;
      for (let k = 0; k <= 24; k++) { const t = fr * k / 24, q = Math.max(fr - t, Math.hypot(fr * Math.sin(th), fr * Math.cos(th) - t), Math.hypot(nr * Math.tan(th), nr - t)); if (q < best) { best = q; bt = t; } }
      const rad = best * (1 + 4 / res) + (c > 1 ? 2 : .05), tx = 2 * rad / res, wc = [cam[0] + f[0] * bt, cam[1] + f[1] * bt, cam[2] + f[2] * bt];
      const sx = Math.round(v3.dot(wc, x) / tx) * tx, sy = Math.round(v3.dot(wc, y) / tx) * tx, sz = v3.dot(wc, z);
      const cx = sx - v3.dot(cam, x), cy = sy - v3.dot(cam, y), cz = sz - v3.dot(cam, z), near = rad + 380, farR = rad + 60, range = near + farR, m = C.vp;
      // clip = scale * (dot(axis, rel) - centre); depth: 1 at the sun side, 0 at the far side
      const a = 1 / rad, d = 1 / range;
      m[0] = x[0] * a; m[4] = x[1] * a; m[8] = x[2] * a; m[12] = -cx * a;
      m[1] = y[0] * a; m[5] = y[1] * a; m[9] = y[2] * a; m[13] = -cy * a;
      m[2] = z[0] * d; m[6] = z[1] * d; m[10] = z[2] * d; m[14] = (farR - cz) * d;
      m[3] = m[7] = m[11] = 0; m[15] = 1;
      C.cam = [cam[0], cam[1], cam[2]]; C.texel = tx; C.range = range;
      const u = new Float32Array(20);
      u.set(m); u[16] = 1; u[17] = c;
      device.queue.writeBuffer(this.passU[c], 0, u);
    }
    const U = this.U;
    for (let c = 0; c < n; c++) {
      const C = this.casc[c], m = C.vp, d = [cam[0] - C.cam[0], cam[1] - C.cam[1], cam[2] - C.cam[2]];
      U.set(m, c * 16);
      for (let i = 0; i < 3; i++) U[c * 16 + 12 + i] = m[12 + i] + m[i] * d[0] + m[4 + i] * d[1] + m[8 + i] * d[2];
      r.setPlanes(1 + c, U.subarray(c * 16, c * 16 + 16) as any, true);
      U[64 + c] = this.far[c]; U[68 + c] = C.texel; U[76 + c] = C.range;
    }
    const on = Math.max(...r.env.sunLux) > .01;
    U[72] = on ? n : 0; U[73] = res; U[74] = this.tile / res; U[75] = r.q.tier === 'low' ? 0 : r.q.tier === 'medium' ? 1 : 2;
    if (!on) this.due.fill(false);
  }

  /** draw the cascades that are due */
  renderSun(enc: GPUCommandEncoder) {
    const r = this.r;
    for (let c = 0; c < r.q.cascades; c++) {
      if (!this.due[c]) continue;
      const p = enc.beginRenderPass({ label: 'shadow' + c, colorAttachments: [], depthStencilAttachment: { view: this.layers[c], depthClearValue: 0, depthLoadOp: 'clear', depthStoreOp: 'store' }, timestampWrites: r.ts('shadow' + c) });
      p.setBindGroup(0, r.frameGroup); p.setBindGroup(2, this.groups[c]);
      CASTERS.forEach((k, i) => r.drawBuckets(p, 1 + c, i, r.pipes['s:' + k]));
      p.setBindGroup(1, r.sceneGroup(true));
      for (const k of CASTERS) r.drawChunks(p, r.chunkLists[1 + c], k, r.pipes['s:' + k]);
      for (const f of r.features) if (f.shadow) { p.setBindGroup(0, r.frameGroup); p.setBindGroup(1, r.sceneGroup(true)); p.setBindGroup(2, this.groups[c]); r.directDraw(p); f.shadow(r, p, c); }
      p.end();
    }
  }

  // ------------------------------------------------------------------------------------------------ local lights
  /** choose which lights own a shadow map. Runs after LightList.pick and before its upload */
  assign(lights: LightHandle[], dt: number, cut: boolean) {
    const S = this.slots, maxD = this.r.q.shadowDist * .16 + 14, cand: LightHandle[] = [];
    for (const h of lights) {
      if (!h.shadow || h.range < 2 || h.camDist > maxD + (h.dynamic ? 10 : 0) || (h.box && h.camDist > 16)) { if (h.slot) this.release(h.slot - 1); continue; }
      h.score = Math.sqrt(Math.max(h.color[0], h.color[1], h.color[2])) * Math.min(h.range, 30) * h.importance / (6 + h.camDist) * (h.slot ? 1.35 : 1) * (h.spot ? 1 : .8);
      cand.push(h);
    }
    cand.sort((a, b) => b.score - a.score);
    const keep = new Set(cand.slice(0, S.length));
    S.forEach((s, i) => { if (s.light && (!keep.has(s.light) || !s.light.on)) this.release(i); });
    for (const h of keep) if (!h.slot) {
      const i = S.findIndex(s => !s.light);
      if (i < 0) break;
      const s = S[i];
      s.light = h; h.slot = i + 1; s.dirty = true; s.fade = cut ? 1 : 0; s.at = []; s.live = false; s.drawn = false;
    }
    // boxes in which fixed geometry changed since the last frame
    const D = this.r.scene.dirty;
    if (D.length) for (const s of S) if (s.light && !s.dirty) {
      const p = s.light.pos, R = s.light.range;
      for (const b of D) if ((b[6] & 2) && b[0] < p[0] + R && b[3] > p[0] - R && b[1] < p[1] + R && b[4] > p[1] - R && b[2] < p[2] + R && b[5] > p[2] - R) { s.dirty = true; break; }
    }
    for (const s of S) if (s.light && s.drawn) s.fade = Math.min(1, s.fade + dt * 4);
  }
  private release(i: number) { const s = this.slots[i]; if (s.light) s.light.slot = 0; s.light = null; s.drawn = false; s.fade = 0; }

  private fit(s: Slot) {
    const L = s.light!, d = L.dir, o = [L.pos[0], L.pos[1], L.pos[2], d[0], d[1], d[2], L.range];
    const moved = s.at.length ? Math.hypot(o[0] - s.at[0], o[1] - s.at[1], o[2] - s.at[2]) + Math.hypot(o[3] - s.at[3], o[4] - s.at[4], o[5] - s.at[5]) * 3 : 1e9;
    if (moved < 1e-3) return false;
    s.at = o;
    // spots use their cone, everything else one wide downward view (ceiling and hanging lamps); above that view the light is unshadowed
    s.half = L.shadowHalf || (L.road ? 1.26 : L.spot ? Math.min(1.36, Math.acos(clamp(L.cosO, -1, 1)) + .03) : 1.36);
    s.near = L.dynamic ? .3 : L.box ? .08 : .2;
    const f = L.spot ? [d[0], d[1], d[2]] : [0, -1, 0], up = Math.abs(f[1]) > .95 ? [1, 0, 0] : [0, 1, 0];
    const x = v3.norm([0, 0, 0], v3.cross([0, 0, 0], f as V3, up as V3)), y = v3.cross([0, 0, 0], x, f as V3), k = 1 / Math.tan(s.half), m = s.vp;
    m[0] = x[0] * k; m[4] = x[1] * k; m[8] = x[2] * k; m[12] = 0;
    m[1] = y[0] * k; m[5] = y[1] * k; m[9] = y[2] * k; m[13] = 0;
    m[2] = m[6] = m[10] = 0; m[14] = s.near;
    m[3] = f[0]; m[7] = f[1]; m[11] = f[2]; m[15] = 0;
    // side planes of the pyramid (inside positive), relative to the light
    const P = s.planes, c = Math.cos(s.half), n = Math.sin(s.half);
    [[x, 1], [x, -1], [y, 1], [y, -1]].forEach(([a, sg]: any, i) => { for (let j = 0; j < 3; j++) P[i * 4 + j] = f[j] * n + a[j] * sg * c; P[i * 4 + 3] = 0; });
    return true;
  }
  private inside(s: Slot, x: number, y: number, z: number, R: number) {
    if (x * x + y * y + z * z > (s.light!.range + R) ** 2) return false;
    const P = s.planes;
    for (let i = 0; i < 16; i += 4) if (P[i] * x + P[i + 1] * y + P[i + 2] * z < -R) return false;
    return true;
  }
  /** collect the draws of one light: fixed chunks + fixed instances, or the moving instances */
  private draws: CasterDraw[] = []; private spare: CasterDraw[] = [];
  private push(key: number, cls: number, skin: boolean, g: { page: number; icount: number; ibase: number; vbase: number }, first: number) {
    const d = this.spare.pop() ?? {} as CasterDraw;
    d.key = key; d.cls = cls; d.skin = skin; d.page = g.page; d.icount = g.icount; d.ibase = g.ibase; d.vbase = g.vbase; d.first = first;
    this.draws.push(d);
  }
  // Each lamp looks at the same transforms. Compute bounds for the moving
  // casters once and reuse them for every spotlight and streetlight this frame.
  private moving = new Float64Array(6 * 1024);
  private movingEnd = 0;
  private movingFrame = -1;
  private caster(i: number, out: Float64Array, at: number): boolean {
    const scene = this.r.scene, h = scene.modelAt(i), o = i * INST.W, f = scene.inst.f32;
    if (!h || (scene.inst.u32[o + 31] & (IF.HIDDEN | IF.NOSHADOW))) return false;
    const scale = Math.sqrt(f[o] ** 2 + f[o + 4] ** 2 + f[o + 8] ** 2), R = h.radius * scale;
    if (R < .03) return false;
    const x = (h.min[0] + h.max[0]) * .5, y = (h.min[1] + h.max[1]) * .5, z = (h.min[2] + h.max[2]) * .5;
    out[at] = i;
    out[at + 1] = f[o] * x + f[o + 1] * y + f[o + 2] * z + f[o + 3];
    out[at + 2] = f[o + 4] * x + f[o + 5] * y + f[o + 6] * z + f[o + 7];
    out[at + 3] = f[o + 8] * x + f[o + 9] * y + f[o + 10] * z + f[o + 11];
    out[at + 4] = R; out[at + 5] = scale;
    return true;
  }
  private fixedCaster = new Float64Array(6);
  private gather(s: Slot, fixed: boolean, moving: boolean) {
    const r = this.r, S = r.scene, L = s.light!, D = this.draws, f = S.inst.f32, p = L.pos, cam = r.view.pos;
    while (D.length) this.spare.push(D.pop()!);
    const inst = (a: Float64Array, k: number) => {
      const x = a[k + 1] - p[0], y = a[k + 2] - p[1], z = a[k + 3] - p[2], R = a[k + 4];
      if (!this.inside(s, x, y, z, R)) return;
      const d = Math.sqrt(x * x + y * y + z * z);
      if (L.dynamic && d < R * .95) return; // the lamp's own carrier
      if (R < d * .006) return;
      const i = a[k], o = i * INST.W, h = S.modelAt(i)!;
      const ex = f[o + 3] - cam[0], ey = f[o + 7] - cam[1], ez = f[o + 11] - cam[2], cd = Math.sqrt(ex * ex + ey * ey + ez * ez) / Math.max(.2, a[k + 5]);
      let l = 0;
      while (l < h.lods.length - 1 && cd * 1.4 + 3 > h.dist[l]) l++;
      for (const q of h.lods[l]) { const ci = CASTERS.indexOf(q.cls); if (ci >= 0) this.push(ci * 4096 + (h.skin ? 2048 : 0) + q.geo.page, ci, h.skin, q.geo, i); }
    };
    if (fixed) {
      const R = L.range;
      for (const c of S.cells.values()) if (c.x < p[0] + R + c.r && c.x + 32 > p[0] - R - c.r && c.z < p[2] + R + c.r && c.z + 32 > p[2] - R - c.r) for (const i of c.items) if (this.caster(i, this.fixedCaster, 0)) inst(this.fixedCaster, 0);
      for (const c of S.chunks) {
        if (!c.visible || !c.shadow || c.min[0] > p[0] + R || c.max[0] < p[0] - R || c.min[1] > p[1] + R || c.max[1] < p[1] - R || c.min[2] > p[2] + R || c.max[2] < p[2] - R) continue;
        const cd = boxDist(c, cam);
        if (cd < c.minDist || cd >= c.maxDist) continue;
        const e = [(c.max[0] - c.min[0]) / 2, (c.max[1] - c.min[1]) / 2, (c.max[2] - c.min[2]) / 2];
        if (!this.inside(s, c.min[0] + e[0] - p[0], c.min[1] + e[1] - p[1], c.min[2] + e[2] - p[2], Math.hypot(e[0], e[1], e[2]))) continue;
        for (const q of c.parts) { const ci = CASTERS.indexOf(q.cls); if (ci >= 0) this.push(ci * 4096 + q.geo.page, ci, false, q.geo, c.slot); }
      }
    }
    if (moving) {
      if (this.movingFrame !== r.frame) {
        this.movingFrame = r.frame;
        if (this.moving.length < S.dyn.size * 6) this.moving = new Float64Array(S.dyn.size * 12);
        this.movingEnd = 0;
        // Hundreds of people and cars move far from the few lamps that have a map.
        // Most are ruled out by their position alone.
        let R = 0;
        for (const q of this.slots) if (q.light) R = Math.max(R, q.light.camDist + q.light.range);
        R = (R + 30) ** 2;
        for (const i of S.dyn) {
          const o = i * INST.W, x = f[o + 3] - cam[0], y = f[o + 7] - cam[1], z = f[o + 11] - cam[2];
          if (x * x + y * y + z * z < R && this.caster(i, this.moving, this.movingEnd)) this.movingEnd += 6;
        }
      }
      for (let j = 0; j < this.movingEnd; j += 6) inst(this.moving, j);
    }
    D.sort((a, b) => a.key - b.key);
    return D.length;
  }
  private drawGathered(p: GPURenderPassEncoder, s: Slot, x: number, y: number) {
    const r = this.r, G = r.scene.geo.pages, t = this.tile;
    p.setViewport(x, y, t, t, 0, 1); p.setScissorRect(x, y, t, t);
    p.setBindGroup(0, r.frameGroup); p.setBindGroup(1, r.sceneGroup(true)); p.setBindGroup(2, s.group); r.directDraw(p);
    let key = -1, page = -1;
    for (const d of this.draws) {
      if (d.key !== key) {
        key = d.key;
        const P = r.pipes['s:' + CASTERS[d.cls]];
        p.setPipeline(d.skin ? P.skin : P.stat);
        if (d.page !== page) { page = d.page; p.setVertexBuffer(0, G[page].vb); p.setIndexBuffer(G[page].ib, 'uint32'); if (d.skin) p.setVertexBuffer(1, G[page].sb!); }
      }
      p.drawIndexed(d.icount, 1, d.ibase, d.vbase, d.first);
      r.stats.draws++;
    }
  }

  /** redraw what changed in the atlas and write the light matrices */
  renderLocal(enc: GPUCommandEncoder, cut: boolean) {
    const r = this.r, S = this.slots, n = r.q.cascades, t = this.tile, cam = r.view.pos, U = this.U, res = r.q.shadowRes;
    const pos = (i: number) => [(i & 3) * t, ((i & 15) >> 2) * t, i >> 4];
    const fixed: number[] = [], live: number[] = [];
    let budget = cut ? 99 : r.q.tier === 'ultra' ? 4 : 2, moving = 0;
    this.stats.slots = 0;
    S.forEach((s, i) => {
      const L = s.light;
      if (!L) return;
      this.stats.slots++;
      if (L.dynamic) { // the light itself moves: everything is drawn every frame, directly into the live layer
        if (moving++ < (r.q.tier === 'low' ? 1 : 4)) { this.fit(s); live.push(i); }
        return;
      }
      if (this.fit(s)) s.dirty = true;
      if (s.dirty && budget > 0) { budget--; fixed.push(i); }
      if (s.drawn || fixed.includes(i)) live.push(i);
    });
    this.stats.fixed = fixed.length;
    // matrices: positions are relative to the camera in the shaders, so the light offset is part of the matrix
    const write = (s: Slot, i: number) => {
      const p = s.light!.pos, d = [cam[0] - p[0], cam[1] - p[1], cam[2] - p[2]], m = s.vp, u = s.u;
      u.set(m);
      for (let k = 0; k < 4; k++) u[12 + k] = m[12 + k] + m[k] * d[0] + m[4 + k] * d[1] + m[8 + k] * d[2];
      u[16] = 0; u[17] = 16 + i;
    };
    if (this.stats.slots) {
      S.forEach((s, i) => { if (s.light && s.at.length) write(s, i); });
      device.queue.writeBuffer(this.slotU, 0, this.slotData, 0, S.length * 64);
    }
    // fixed casters, one pass per atlas layer. The old content of other tiles is kept
    for (let l = 0; l < this.staticLayers; l++) {
      const list = fixed.filter(i => i >> 4 === l);
      if (!list.length) continue;
      const p = enc.beginRenderPass({ label: 'lamps fixed', colorAttachments: [], depthStencilAttachment: { view: this.layers[n + l], depthLoadOp: cut ? 'clear' : 'load', depthClearValue: 0, depthStoreOp: 'store' }, timestampWrites: r.ts('lampFix') });
      for (const i of list) {
        const s = S[i], [x, y] = pos(i);
        p.setViewport(x, y, t, t, 0, 1); p.setScissorRect(x, y, t, t);
        p.setPipeline(this.clearPipe()); p.draw(3);
        this.gather(s, true, false);
        this.drawGathered(p, s, x, y);
        s.dirty = false; s.drawn = true;
      }
      p.end();
    }
    this.stats.live = 0;
    // moving shadows under lamps farther away than this are drawn 30 times a second
    const calm = r.q.rescue ? 0 : r.q.tier === 'low' ? 14 : r.q.tier === 'medium' ? 24 : 40;
    for (let l = 0; l < this.staticLayers; l++) {
      let p: GPURenderPassEncoder | undefined;
      for (const i of live) {
        if (i >> 4 !== l) continue;
        const s = S[i], own = s.light!.dynamic;
        if (!own && s.light!.camDist > calm && (r.frame + i) % 2 && s.live && !fixed.includes(i)) continue;
        // Gather once, then draw that same list. Start the pass only for a live tile.
        const count = this.gather(s, own, true);
        if (!own && !count && !r.features.some(f => f.lamp?.(r, s.light!.pos, s.light!.range))) { s.live = false; continue; }
        p ??= enc.beginRenderPass({ label: 'lamps live', colorAttachments: [], depthStencilAttachment: { view: this.layers[n + this.staticLayers + l], depthLoadOp: 'load', depthStoreOp: 'store' }, timestampWrites: r.ts('lampDyn') });
        const [x, y] = pos(i);
        p.setViewport(x, y, t, t, 0, 1); p.setScissorRect(x, y, t, t);
        if (own) { p.setPipeline(this.clearPipe()); p.draw(3); } else { p.setPipeline(this.copyPipe); p.setBindGroup(0, this.copyGroups[l]); p.draw(3); }
        this.drawGathered(p, s, x, y);
        for (const f of r.features) if (f.lamp?.(r, s.light!.pos, s.light!.range)) { p.setBindGroup(0, r.frameGroup); p.setBindGroup(1, r.sceneGroup(true)); p.setBindGroup(2, s.group); r.directDraw(p); f.lamp(r, s.light!.pos, s.light!.range, p); }
        s.live = true; s.drawn = true; this.stats.live++;
      }
      p?.end();
    }
    S.forEach((s, i) => {
      const o = 80 + i * 24;
      if (!s.light || !s.drawn) { U[o + 23] = 0; return; }
      const [x, y, l] = pos(i), h = Math.tan(s.half);
      U.set(s.u.subarray(0, 16), o);
      U[o + 16] = x / res; U[o + 17] = y / res; U[o + 18] = t / res; U[o + 19] = n + l + (s.live ? this.staticLayers : 0);
      U[o + 20] = s.near; U[o + 21] = 2 * h / t; U[o + 22] = Math.max(.02, s.light.radius); U[o + 23] = s.fade;
    });
    r.scene.dirty.length = 0;
  }
  /** sets a tile to "far away" before it is redrawn */
  private clr: GPURenderPipeline | null = null;
  private clearPipe() {
    if (!this.clr) { const m = shader('shadowcopy.wgsl'); this.clr = device.createRenderPipeline({ label: 'shadowclear', layout: device.createPipelineLayout({ bindGroupLayouts: [] }), vertex: { module: m, entryPoint: 'vsClear' }, primitive: { topology: 'triangle-list' }, depthStencil: { format: DEPTH, depthWriteEnabled: true, depthCompare: 'always' } }); }
    return this.clr;
  }
  upload() { device.queue.writeBuffer(this.su, 0, this.U as any); }
}
interface CasterDraw { key: number; cls: number; skin: boolean; page: number; icount: number; ibase: number; vbase: number; first: number }
export const boxDist = (c: Chunk, p: ArrayLike<number>) => { const x = Math.max(c.min[0] - p[0], 0, p[0] - c.max[0]), y = Math.max(c.min[1] - p[1], 0, p[1] - c.max[1]), z = Math.max(c.min[2] - p[2], 0, p[2] - c.max[2]); return Math.sqrt(x * x + y * y + z * z); };
