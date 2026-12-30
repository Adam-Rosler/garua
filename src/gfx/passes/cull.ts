// Visibility: (1) a horizon around the camera on the CPU, made from the solid heights of the city, hides whole buildings, streets and people behind the
// façades of the street you stand in; (2) a depth pyramid of the last frame hides single instances on the GPU.
import { device, caps, buffer, BU, tex2D, ComputePass, mipView, viewOf } from '../gpu';
import { INST } from '../scene';
import type { Renderer } from '../renderer';

const COLS = 512, NS = 64, FS = 80, STEPS = NS + FS, RN = 4, RF = 8, R1 = NS * RN, STEP = 1.5; // 4 m steps to 256 m, then 8 m steps to 896 m
const HMIPS = 8;

export class Cull {
  hiz!: GPUTexture; private uB: GPUBuffer; private U = new Float32Array(8 + 120 + 20 + 16 + 8); private I: Uint32Array;
  private cCull: ComputePass; private cBase: ComputePass; private cMip: ComputePass; private mipU: GPUBuffer[] = []; private fresh = true;
  // horizon: highest blocked slope per azimuth column after every distance step
  private H = new Float32Array(COLS * NS); /** the same beyond 256 m, without what the near part hides */ private F = new Float32Array(COLS * FS); /** for which position (gen, genF) each column has been measured */ private done = new Uint32Array(COLS); private doneF = new Uint32Array(COLS); private gen = 0; private genF = 0; private atF = [1e9, 1e9, 1e9]; private verF = -1; private sx = new Float32Array(COLS); private sz = new Float32Array(COLS); private at = [1e9, 1e9, 1e9]; private ver = -1; ready = false; stats = { hidden: 0 };
  constructor(private r: Renderer) {
    this.I = new Uint32Array(this.U.buffer);
    this.uB = buffer(this.U.byteLength, BU.U, 'cullU');
    this.cCull = new ComputePass('cull', 'cull.wgsl', ['u', 'r', 'r', 's', 's', 'tu', 'r']);
    this.cBase = new ComputePass('hizbase', 'hiz.wgsl', ['td', 'w:rg32float', '', 'u'], { entry: 'base', defs: { BASE: true } });
    this.cMip = new ComputePass('hizmip', 'hiz.wgsl', ['', 'w:rg32float', 'tu', 'u'], { entry: 'mip' });
    for (let c = 0; c < COLS; c++) { const a = (c + .5) / COLS * Math.PI * 2 - Math.PI; this.sx[c] = Math.sin(a); this.sz[c] = Math.cos(a); }
  }
  resize() {
    // A resized viewport invalidates previous depth even when padding kept
    // the allocation the same size.
    this.fresh = true;
    const { w, h } = this.r.t, S = 1 << (HMIPS - 1), W = Math.ceil(w / 2 / S) * S, H = Math.ceil(h / 2 / S) * S, old = this.hiz;
    if (old && old.width === W && old.height === H) { this.sizes(); return; }
    this.hiz = tex2D(W, H, 'rg32float', GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.STORAGE_BINDING, { mips: HMIPS, label: 'hiz' });
    this.sizes();
    if (old) setTimeout(() => old.destroy(), 300);
  }
  private sizes() { const { w, h } = this.r.t; for (let i = 0; i < HMIPS; i++) { this.mipU[i] ??= buffer(16, BU.U, 'hizU'); device.queue.writeBuffer(this.mipU[i], 0, new Int32Array([w, h, i, 0])); } }

  /** previous camera, for the depth pyramid of the last frame */
  camera(prevVP: Float32Array, prevCam: ArrayLike<number>) {
    const c = this.r.view.pos, U = this.U;
    U.set(prevVP, 148);
    U[164] = c[0] - prevCam[0]; U[165] = c[1] - prevCam[1]; U[166] = c[2] - prevCam[2];
  }
  run(enc: GPUCommandEncoder, views: number, V: Float32Array) {
    const r = this.r, S = r.scene, nb = S.buckets.length, U = this.U, c = r.view.pos;
    if (!nb) return;
    U[0] = c[0]; U[1] = c[1]; U[2] = c[2]; U[3] = 0;
    this.I[4] = S.inst.count; this.I[5] = S.bucketCap; this.I[6] = views; this.I[7] = caps.indirectFirst ? 1 : 0;
    U.set(r.planes.subarray(0, 120), 8); U.set(V.subarray(0, 20), 128);
    U[167] = this.fresh || r.sinceCut < 2 || r.off.has('occ') ? 0 : 1;
    U[168] = r.t.w; U[169] = r.t.h; U[170] = HMIPS; U[171] = r.view.near ?? .08;
    device.queue.writeBuffer(this.uB, 0, U as any);
    for (let v = 0; v < views; v++) enc.copyBufferToBuffer(S.argsT, v * S.bucketCap * 20, S.args, v * S.bucketCap * 20, nb * 20);
    this.cCull.run(enc, [this.uB, S.inst.buf, S.models.buf, S.args, S.visible, viewOf(this.hiz), S.argsT], Math.ceil(S.inst.count / 64), 1, 1, { ts: r.ts('cull') });
  }
  /** one indirect draw of bucket b in view v */
  draw(pass: GPURenderPassEncoder, v: number, b: number) {
    const S = this.r.scene, i = v * S.bucketCap + b;
    if (!caps.indirectFirst) pass.setVertexBuffer(2, S.visible, S.visStart(v, b) * 4);
    pass.drawIndexedIndirect(S.args, i * 20);
  }
  buildHiZ(enc: GPUCommandEncoder) {
    const r = this.r, t = r.t, p = enc.beginComputePass({ label: 'hiz', timestampWrites: r.ts('hiz') });
    this.cBase.run(p, [t.depth, mipView(this.hiz, 0), null, this.mipU[0]], Math.ceil(t.w / 16), Math.ceil(t.h / 16));
    for (let i = 1; i < HMIPS; i++) this.cMip.run(p, [null, mipView(this.hiz, i), mipView(this.hiz, i - 1), this.mipU[i]], Math.ceil(t.w / (16 << i)), Math.ceil(t.h / (16 << i)));
    p.end();
    this.fresh = false;
  }

  // ------------------------------------------------------------------------------------------------ horizon (CPU)
  /** Start a new horizon when the camera moved. A column is only measured once somebody asks about its direction (hidden): what lies behind the camera or beside the picture costs nothing. A step of the camera hardly turns the view of roofs that are hundreds of metres away: the far part stays until it has moved 1.5 m and is measured a little too low meanwhile, so nothing visible is ever hidden. */
  horizon() {
    const C = this.r.city, D = C.data, p = this.r.view.pos, A = this.at, B = this.atF;
    this.stats.hidden = 0;
    if (!D || this.r.off.has('occ')) { this.ready = false; return; }
    const ver = C.occVersion + C.version;
    if (this.ready && this.ver === ver && Math.abs(p[0] - A[0]) < .1 && Math.abs(p[1] - A[1]) < .1 && Math.abs(p[2] - A[2]) < .1) return;
    A[0] = p[0]; A[1] = p[1]; A[2] = p[2]; this.ver = ver; this.ready = true; this.gen++;
    if (this.verF === ver && Math.hypot(p[0] - B[0], p[2] - B[2]) < STEP && Math.abs(p[1] - B[1]) < .4) return;
    B[0] = p[0]; B[1] = p[1]; B[2] = p[2]; this.verF = ver; this.genF++;
  }
  /** measure one direction up to 256 m */
  private column(c: number) {
    this.done[c] = this.gen;
    const C = this.r.city, D = C.data!, p = this.at, occ = C.occ, far = D.occ, fnx = D.onx, fnz = D.onz, m = D.meta, H = this.H, camY = p[1], bx0 = C.bx * 64, bz0 = C.bz * 64, ks = 1 / m.yScale, inv = 1 / (m.cell * 2), sx = this.sx[c], sz = this.sz[c];
    let h = -1e9, open = false, o = c * NS;
    for (let i = 0; i < NS; i++, o++) {
      const d = (i + .5) * RN, x = p[0] + sx * d, z = p[2] + sz * d;
      const fx = Math.floor((x - m.x0) * inv), fz = Math.floor((z - m.z0) * inv);
      let y = -1e9;
      if (fx >= 0 && fz >= 0 && fx < fnx && fz < fnz) { const v = far[fz * fnx + fx]; if (v) y = v * ks + m.y0; }
      if (y > -1e8 && x > bx0 && z > bz0 && x < bx0 + 512 && z < bz0 + 512) { const n = occ[((Math.floor(z / 4) & 127) << 7) | (Math.floor(x / 4) & 127)]; if (n < y) y = n; }
      if (!open) { if (y < camY - .5) open = true; } // leave the building (or the shadow of the roof) the camera is in first
      else { const s = (y - camY) / d; if (s > h) h = s; }
      H[o] = h;
    }
    if (!open) H[o - 1] = 1e9;
  }
  /** the same beyond 256 m */
  private columnF(c: number) {
    this.doneF[c] = this.genF;
    const D = this.r.city.data!, p = this.atF, far = D.occ, fnx = D.onx, fnz = D.onz, m = D.meta, F = this.F, camY = p[1], ks = 1 / m.yScale, inv = 1 / (m.cell * 2), sx = this.sx[c], sz = this.sz[c];
    let h = -1e9;
    for (let i = 0, o = c * FS; i < FS; i++, o++) {
      const d = R1 + (i + .5) * RF, fx = Math.floor((p[0] + sx * d - m.x0) * inv), fz = Math.floor((p[2] + sz * d - m.z0) * inv);
      if (fx >= 0 && fz >= 0 && fx < fnx && fz < fnz) { const v = far[fz * fnx + fx]; if (v) { const y = v * ks + m.y0 - camY - .4, s = y / (y > 0 ? d + STEP : d - STEP); if (s > h) h = s; } }
      F[o] = h;
    }
  }
  /** true when a box is completely behind buildings as seen from the camera */
  hidden(mn: ArrayLike<number>, mx: ArrayLike<number>): boolean {
    if (!this.ready) return false;
    const p = this.at, dx = Math.max(mn[0] - p[0], 0, p[0] - mx[0]), dz = Math.max(mn[2] - p[2], 0, p[2] - mx[2]), d0 = Math.hypot(dx, dz);
    if (d0 < 10) return false;
    const k = (d0 < R1 ? Math.floor(d0 / RN) : Math.min(STEPS, NS + Math.floor((d0 - R1) / RF))) - 1;
    if (k < 1) return false;
    const cx = (mn[0] + mx[0]) / 2 - p[0], cz = (mn[2] + mx[2]) / 2 - p[2], a0 = Math.atan2(cx, cz), l = Math.hypot(cx, cz), ux = cx / l, uz = cz / l;
    let lo = 0, hi = 0, far = 0;
    for (let i = 0; i < 4; i++) { const x = (i & 1 ? mx[0] : mn[0]) - p[0], z = (i & 2 ? mx[2] : mn[2]) - p[2], f = x * ux + z * uz, s = x * uz - z * ux, a = Math.atan2(s, f), e = x * x + z * z; if (a < lo) lo = a; if (a > hi) hi = a; if (e > far) far = e; }
    const top = mx[1] - p[1], slope = top > 0 ? top / d0 : top / Math.sqrt(far), K = COLS / (Math.PI * 2), H = this.H;
    const c0 = Math.floor((a0 + lo + Math.PI) * K - .5) - 1, c1 = Math.ceil((a0 + hi + Math.PI) * K - .5) + 1;
    for (let c = c0; c <= c1; c++) {
      const i = ((c % COLS) + COLS) % COLS;
      if (this.done[i] !== this.gen) this.column(i);
      if (k < NS - 1) { if (H[i * NS + k] < slope + .004) return false; continue; }
      const near = H[i * NS + NS - 1];
      if (k >= NS && near <= 1e8 && this.doneF[i] !== this.genF) this.columnF(i);
      if (near > 1e8 || Math.max(near, k < NS ? near : this.F[i * FS + k - NS]) < slope + .004) return false; // 1e9 = under a roof as far as the near part reaches: nothing is known
    }
    this.stats.hidden++;
    return true;
  }
}
