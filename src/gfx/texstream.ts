import { INST, IF, type Chunk, type ModelHandle, type Scene } from './scene';
import type { Materials } from './materials';
import type { TexturePool } from './textures';
import type { MatCells } from './pack';

/** Texture demand is measured against the output pixels, including behind the camera.
 * Keep the last complete set of requests live while gathering the next one. */
export class TexStream {
  private near = new Float32Array(4096);
  private at = new Float32Array(4096 * 4);
  private want = new Float32Array(4096);
  private i = 0;
  private chunks?: Iterator<Chunk>;
  private chunkBudget = 0;
  private cam = [0, 0, 0];
  private K = 0;
  private sets = 0;
  private calm = 0;
  private next = 0;
  private idle = 0;
  private lp = [0, 0, 0];
  cycles = 0;
  /** least time between the starts of two scans while the camera moves, ms. After 3 m the next one begins at once */
  pace = 0;
  ms = 0;
  constructor(private scene: Scene, private mats: Materials, private tex: TexturePool, /** 1 = one texel per output pixel */ public bias: number) { }

  tick(view: { pos: ArrayLike<number>; fov: number }, height: number, slice = 24000) {
    const t = performance.now(), p = view.pos, S = this.scene, T = this.tex;
    const d = Math.hypot(p[0] - this.cam[0], p[1] - this.cam[1], p[2] - this.cam[2]);
    const k = height * this.bias / (2 * Math.tan(view.fov / 2));
    // A cut, a zoom or a new material needs the whole answer immediately. Walking
    // and driving share the work over three frames, also at a low frame rate: a
    // full scan in every slow frame would make it slower still. At rest, check for
    // approaching characters and vehicles ten times a second.
    const urgent = d > 20 || Math.abs(k - this.K) > .08 * this.K || T.sets.size !== this.sets || this.mats.rec.count > this.want.length;
    if (d > 20) this.calm = 0;
    T.burst = this.calm++ < 90;
    const busy = this.i > 0 || !!this.chunks;
    let done = false;
    if (urgent || busy || (d > .18 && t >= this.next - Math.max(100, this.pace) + this.pace) || d > 3 || t >= this.next) {
      if (urgent || !busy) {
        this.i = 0;
        this.chunks = undefined;
        this.cam[0] = p[0]; this.cam[1] = p[1]; this.cam[2] = p[2]; this.K = k;
        this.next = t + Math.max(100, this.pace);
        const n = S.models.cap;
        if (this.near.length < n) { this.near = new Float32Array(n); this.at = new Float32Array(n * 4); }
        this.near.fill(1e9);
        if (this.want.length < this.mats.rec.count) this.want = new Float32Array(this.mats.rec.cap);
        this.want.fill(0);
      }
      const gatherChunks = !!this.chunks || urgent;
      if (!this.chunks) {
        const end = urgent ? S.inst.count : Math.min(S.inst.count, this.i + slice);
        this.instances(this.i, end);
        this.i = end;
        if (end >= S.inst.count) {
          for (let m = 0; m < S.handles.length; m++) {
            const h = S.handles[m];
            if (h && this.near[m] < 1e8) this.model(h, m);
          }
          this.chunks = S.chunks.values();
          this.chunkBudget = Math.max(1, Math.ceil(S.chunks.size / 2));
        }
      }
      if (this.chunks && gatherChunks) {
        // The second part takes everything that is left, even if scenery was
        // added to the live Set while iterating it.
        const count = urgent ? Infinity : this.chunkBudget;
        this.chunkBudget = Infinity;
        for (let i = 0; i < count; i++) {
          const item = this.chunks.next();
          if (item.done) {
            this.publish();
            this.chunks = undefined; this.i = 0;
            this.cycles++; this.sets = T.sets.size;
            done = true;
            break;
          }
          this.chunk(item.value);
        }
      }
    }
    // Texture uploads and promotions continue at full speed between scans.
    // Sharing out the layers again is only worth it now and then while files arrive.
    if (done || (++this.idle >= (T.burst ? 1 : 3) && T.pending)) { this.idle = 0; T.plan(T.burst ? 16 : 8); }
    this.ms += (performance.now() - t - this.ms) * .05;
  }
  /** camera in the local space of an instance record */
  private local(o: number): number {
    const f = this.scene.inst.f32, c = this.cam, x = c[0] - f[o + 3], y = c[1] - f[o + 7], z = c[2] - f[o + 11];
    const s2 = f[o] * f[o] + f[o + 4] * f[o + 4] + f[o + 8] * f[o + 8] || 1, L = this.lp;
    L[0] = (f[o] * x + f[o + 4] * y + f[o + 8] * z) / s2;
    L[1] = (f[o + 1] * x + f[o + 5] * y + f[o + 9] * z) / s2;
    L[2] = (f[o + 2] * x + f[o + 6] * y + f[o + 10] * z) / s2;
    return Math.sqrt(s2);
  }
  private instances(a: number, b: number) {
    const S = this.scene, f = S.inst.f32, u = S.inst.u32, [cx, cy, cz] = this.cam, near = this.near, L = this.lp;
    for (let i = a, o = a * INST.W; i < b; i++, o += INST.W) {
      const m = u[o + 28];
      if (m === 0xffffffff || u[o + 31] & (IF.HIDDEN | IF.NOMAIN)) continue;
      const h = S.handles[m]; if (!h) continue;
      const x = f[o + 3] - cx, y = f[o + 7] - cy, z = f[o + 11] - cz, r = near[m] + h.reach;
      if (x * x + y * y + z * z >= r * r) continue;
      const s = this.local(o), ex = Math.max(h.min[0] - L[0], L[0] - h.max[0], 0), ey = Math.max(h.min[1] - L[1], L[1] - h.max[1], 0), ez = Math.max(h.min[2] - L[2], L[2] - h.max[2], 0);
      const d = Math.sqrt(ex * ex + ey * ey + ez * ez) * s;
      if (d < near[m]) { near[m] = d; const q = m * 4; this.at[q] = L[0]; this.at[q + 1] = L[1]; this.at[q + 2] = L[2]; this.at[q + 3] = s; }
    }
  }
  private cells(e: MatCells, min: number[], x: number, y: number, z: number): number {
    const c = e.c, g = e.cell, h = g * .5;
    x -= min[0] + h; y -= min[1] + h; z -= min[2] + h;
    let best = 1e18;
    for (let i = 0; i < c.length; i += 3) {
      const dx = Math.max(0, Math.abs(c[i] * g - x) - h);
      const dy = Math.max(0, Math.abs(c[i + 1] * g - y) - h);
      const dz = Math.max(0, Math.abs(c[i + 2] * g - z) - h);
      best = Math.min(best, dx * dx + dy * dy + dz * dz);
      if (!best) break;
    }
    return Math.sqrt(best);
  }
  private need(e: MatCells, d: number, base: number[], s: number, x: number, y: number, z: number) {
    const i = e.mat;
    if (!this.mats.sets[i] || !e.mpr) return;
    const px = this.K * e.mpr * (this.mats.defs[i]?.metres || 1);
    if (s && e.c.length) {
      // A material cell contains a point of the mesh and extends by at most its
      // diagonal beyond the bounds. Skip this search only if it cannot win.
      if (this.want[i] * Math.max(.4, d - Math.sqrt(3) * e.cell * s) >= px) return;
      d = this.cells(e, base, x, y, z) * s;
    }
    const w = px / Math.max(d, .4);
    if (w > this.want[i]) this.want[i] = w;
  }
  private model(h: ModelHandle, m: number) {
    const d = this.near[m], q = m * 4, A = this.at, s = d < 120 ? A[q + 3] : 0;
    for (const e of h.cells) this.need(e, d, h.min, s, A[q], A[q + 1], A[q + 2]);
  }
  private chunk(c: Chunk) {
    const [x, y, z] = this.cam, ex = Math.max(c.min[0] - x, x - c.max[0], 0), ey = Math.max(c.min[1] - y, y - c.max[1], 0), ez = Math.max(c.min[2] - z, z - c.max[2], 0);
    const d = Math.sqrt(ex * ex + ey * ey + ez * ez);
    if (d > c.maxDist * 1.3) return;
    const s = d < 90 && c.cells[0]?.c.length ? this.local(c.slot * INST.W) : 0, L = this.lp;
    for (const e of c.cells) this.need(e, d, c.base, s, L[0], L[1], L[2]);
  }
  private publish() {
    const M = this.mats, T = this.tex;
    for (const s of T.sets.values()) s.want = 0;
    for (let i = 0; i < M.rec.count; i++) {
      const s = M.sets[i], w = this.want[i];
      if (s && w > s.want) { s.want = w; s.last = T.frame; if (s.state === 'none') T.request(s.path); }
    }
  }
}
