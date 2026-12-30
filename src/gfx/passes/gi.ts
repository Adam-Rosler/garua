// Dynamic global illumination: two nested irradiance volumes (SH-L1 per colour channel + directional sky visibility). A few thousand probes per
// frame shoot rays through the 2.5-D city (passes/city.ts); hits are lit by the sun (swept shadow map), by lamps and by the volume of the previous frame.
import { device, buffer, BU, ComputePass, bgl } from '../gpu';
import type { Renderer } from '../renderer';
import type { City } from './city';

export const GIN = { X: 64, Y: 24, Z: 64, COUNT: 64 * 24 * 64 };
/** probes in view that are traced three times after a cut before the others get their first turn */
const SEEN = 12288;
const LAMPS = 255, LG = { X: 64, Y: 8, Z: 64, CELL: 4 };
const TIER = { low: { fresh: 600, a: 500, b: 250, rays: 1 }, medium: { fresh: 1200, a: 1000, b: 500, rays: 1 }, high: { fresh: 1800, a: 1600, b: 700, rays: 2 }, ultra: { fresh: 2400, a: 2200, b: 1000, rays: 2 } };

interface Level { cell: number; o: number[]; tex: GPUTexture[]; views: GPUTextureView[]; cur: number; cursor: number; fresh: Uint32Array; fn: number; fi: number; /** > 0: the head of the list repeats every `rep` entries */ rep: number }

export class GI {
  levels: Level[]; private probes: GPUBuffer; private state: GPUBuffer; private list: GPUBuffer; private par: GPUBuffer; private listCpu = new Uint32Array(4096);
  private cTrace: ComputePass; private cResolve: ComputePass; private cLamps: ComputePass; private lampBuf: GPUBuffer; private lampTex: GPUTexture; private lampU: GPUBuffer; private lampF = new Float32Array((LAMPS + 1) * 16); private lampN = 0; private lampO = [1e9, 0, 1e9]; private lampV = -1; private lampAt = -999;
  private uRes: GPUBuffer[] = []; on = true; private wipe = false; private sky = [0, 0, 0, 0, 0, 0]; private boost = 1; stats = { probes: 0, fresh: 0 };
  constructor(private r: Renderer, private city: City) {
    const mk = (cell: number, name: string): Level => {
      const tex = [0, 1].map(i => device.createTexture({ label: `gi${name}${i}`, size: [GIN.X, GIN.Y * 4, GIN.Z], dimension: '3d', format: 'rgba16float', usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.STORAGE_BINDING | GPUTextureUsage.COPY_SRC }));
      return { cell, o: [1e8, 1e8, 1e8], tex, views: tex.map(t => t.createView({ dimension: '3d' })), cur: 0, cursor: 0, fresh: new Uint32Array(GIN.COUNT + 2 * SEEN), fn: 0, fi: 0, rep: 0 };
    };
    this.levels = [mk(2, 'fine'), mk(8, 'coarse')];
    this.probes = buffer(GIN.COUNT * 2 * 32, BU.S, 'giProbes');
    this.state = buffer(GIN.COUNT * 2 * 4, BU.S, 'giState');
    this.list = buffer(16384, BU.U, 'giList');
    this.par = buffer(64, BU.U, 'giPar');
    this.lampBuf = buffer(this.lampF.byteLength, BU.S, 'giLamps');
    this.lampU = buffer(32, BU.U, 'giLampU');
    this.lampTex = device.createTexture({ label: 'giLampGrid', size: [LG.X, LG.Y, LG.Z], dimension: '3d', format: 'rgba16float', usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.STORAGE_BINDING });
    const FR = { frame: r.frameLayout };
    this.cTrace = new ComputePass('gitrace', 'gi_trace.wgsl', ['s', 's', 'u', 'u', 't3', 't3', 'tc', 't3', 'r'], { ...FR, extra: [city.layout], defs: { CG: 1 } });
    this.cResolve = new ComputePass('giresolve', 'gi_resolve.wgsl', ['r', 's', 'w3:rgba16float', 't3', 't3', 'u', 'r'], { ...FR, extra: [city.layout], defs: { CG: 1 } });
    this.cLamps = new ComputePass('gilamps', 'gi_lamps.wgsl', ['r', 'w3:rgba16float', 'u'], { ...FR, extra: [city.layout], defs: { CG: 1 } });
    for (let i = 0; i < 4; i++) this.uRes.push(buffer(48, BU.U, 'giResU'));
  }
  view(l: number) { const L = this.levels[l]; return L.views[L.cur]; }

  /** everything is new: what the camera sees comes first and three times over (a clean picture after some ten frames), scattered, so that it fills evenly */
  private refill(L: Level, n: number[], cam: ArrayLike<number>, f: ArrayLike<number>) {
    const F = L.fresh, c = L.cell, X = GIN.X, Y = GIN.Y, Z = GIN.Z, N = GIN.COUNT, near = c > 4 ? 170 : 44, md = (v: number, m: number) => ((v % m) + m) % m; let a = 0, b = F.length;
    for (let i = 0; i < N; i++) {
      const k = i * 48611 % N, wx = n[0] + k % X, wy = n[1] + (k / X | 0) % Y, wz = n[2] + (k / (X * Y) | 0), dx = wx * c - cam[0], dy = wy * c - cam[1], dz = wz * c - cam[2], d = Math.sqrt(dx * dx + dy * dy + dz * dz), id = md(wx, X) + X * (md(wy, Y) + Y * md(wz, Z));
      if (a < SEEN && (d < c * 2.5 || (d < near && dy < c * 5 && dx * f[0] + dy * f[1] + dz * f[2] > d * .55))) F[a++] = id; else F[--b] = id;
    }
    F.copyWithin(a, 0, a); F.copyWithin(a * 2, 0, a); F.copyWithin(a * 3, b, F.length); // the rest stands behind the third round
    L.rep = a; L.fi = 0; L.fn = a * 3 + F.length - b;
  }

  /** scroll the volumes with the camera and fill the frame uniform (before it is uploaded) */
  prepare(cut: boolean, jump = false) {
    const cam = this.r.view.pos, f = this.r.fwd;
    if (jump) { this.wipe = true; for (const L of this.levels) if (L.o[0] < 1e7) this.refill(L, L.o, cam, f); }
    this.levels.forEach((L, l) => {
      const c = L.cell, ahead = l ? 6 : 5;
      // the volume sits a little ahead of the camera and more above than below it
      const w = [Math.floor(cam[0] / c + f[0] * ahead) - GIN.X / 2, Math.floor(cam[1] / c + (l ? 5 : 4)) - GIN.Y / 2, Math.floor(cam[2] / c + f[2] * ahead) - GIN.Z / 2], o = [...L.o], n = [...L.o], D = [GIN.X, GIN.Y, GIN.Z];
      for (let a = 0; a < 3; a++) if (Math.abs(w[a] - o[a]) > (l ? 1 : 2)) n[a] = w[a];
      if (n[0] === o[0] && n[1] === o[1] && n[2] === o[2]) return;
      if (cut || Math.abs(n[0] - o[0]) >= D[0] || Math.abs(n[1] - o[1]) >= D[1] || Math.abs(n[2] - o[2]) >= D[2]) { L.fn = L.fi = L.rep = 0; }
      const F = L.fresh, md = (v: number, m: number) => ((v % m) + m) % m;
      // keep the unprocessed rest, then append the probes that entered
      if (L.fi) { F.copyWithin(0, L.fi, L.fn); L.fn -= L.fi; L.fi = 0; }
      if (L.fn > GIN.COUNT) L.fn = GIN.COUNT;
      const all = L.fn === 0 && (n[0] - o[0] >= D[0] || o[0] > 1e7 || cut);
      if (all) this.refill(L, n, cam, f);
      else for (let z = 0; z < D[2]; z++) for (let y = 0; y < D[1]; y++) {
        const wz = n[2] + z, wy = n[1] + y, zy = wz >= o[2] && wz < o[2] + D[2] && wy >= o[1] && wy < o[1] + D[1];
        for (let x = 0; x < D[0]; x++) {
          const wx = n[0] + x;
          if (zy && wx >= o[0] && wx < o[0] + D[0]) { if (wx < o[0] + D[0] - 1) x = Math.max(x, Math.min(o[0] + D[0], n[0] + D[0]) - n[0] - 1); continue; }
          if (L.fn < F.length) F[L.fn++] = md(wx, D[0]) + D[0] * (md(wy, D[1]) + D[1] * md(wz, D[2]));
        }
      }
      L.o = n;
    });
    const A = this.levels[0], B = this.levels[1], on = this.on ? 1 : 0;
    this.r.put('gi', [A.o[0] * A.cell, A.o[1] * A.cell, A.o[2] * A.cell, A.cell * on]);
    this.r.put('gi1', [B.o[0] * B.cell, B.o[1] * B.cell, B.o[2] * B.cell, B.cell * on]);
  }

  private lamps(enc: GPUCommandEncoder) {
    const r = this.r, cam = r.view.pos, S = LG.CELL * 4, o = [Math.round(cam[0] / S) * S - LG.X * LG.CELL / 2, Math.floor((cam[1] - 10) / 4) * 4, Math.round(cam[2] / S) * S - LG.Z * LG.CELL / 2];
    if (o[0] === this.lampO[0] && o[2] === this.lampO[2] && Math.abs(o[1] - this.lampO[1]) < 9 && (r.lights.version === this.lampV || r.frame - this.lampAt < 30)) return;
    this.lampO = o; this.lampV = r.lights.version; this.lampAt = r.frame;
    const L: { h: any; d: number }[] = [];
    r.lights.near(cam, 128, h => { if (h.box || Math.max(h.color[0], h.color[1], h.color[2]) < 60) return; const d = Math.hypot(h.pos[0] - cam[0], h.pos[2] - cam[2]); if (d < 140) L.push({ h, d }); });
    L.sort((a, b) => a.d - b.d);
    this.lampN = Math.min(LAMPS, L.length);
    const f = this.lampF, u = new Uint32Array(f.buffer);
    for (let i = 0; i < this.lampN; i++) { const h = L[i].h, q = i * 16; f[q] = h.pos[0]; f[q + 1] = h.pos[1]; f[q + 2] = h.pos[2]; f[q + 3] = h.range; f[q + 4] = h.color[0]; f[q + 5] = h.color[1]; f[q + 6] = h.color[2]; u[q + 7] = (h.spot ? 1 : 0) | (h.night ? 16 : 0) | (h.road ? 64 : 0); f[q + 8] = h.dir[0]; f[q + 9] = h.dir[1]; f[q + 10] = h.dir[2]; f[q + 11] = h.cosO; f[q + 12] = h.cosI; }
    if (this.lampN) device.queue.writeBuffer(this.lampBuf, 0, f as any, 0, this.lampN * 16);
    device.queue.writeBuffer(this.lampU, 0, new Float32Array([o[0], o[1], o[2], LG.CELL, this.lampN, 0, 0, 0]));
    this.cLamps.run(enc, [this.lampBuf, this.lampTex, this.lampU], LG.X / 4, LG.Y / 4, LG.Z / 4, { frame: r.frameGroup, extra: [this.city.group()] });
  }

  private turn = 0; private late = 0;
  update(enc: GPUCommandEncoder, dt: number, cut: boolean) {
    const r = this.r, T = TIER[r.q.tier], FG = r.frameGroup, X = [this.city.group()], e = r.env;
    // The bounce changes over seconds: at rescue level it is worked on in every second frame.
    if (r.q.rescue && !cut && !this.wipe && !this.late && r.sinceCut > 30) { this.late = dt; return; }
    dt += this.late; this.late = 0;
    this.lamps(enc);
    if (this.wipe) { enc.clearBuffer(this.state); this.wipe = false; } // the light jumped: forget everything
    const warm = cut || this.levels.some(L => L.fn - L.fi > 30000);
    /** accumulated probes → display texture. u = uniform block (one per call of a frame) */
    const step = (l: number, u = l) => {
      const L = this.levels[l], src = L.views[L.cur], dst = L.views[1 - L.cur], po = (L as any).po ?? L.o;
      const k = cut || warm ? .5 : 1 - Math.exp(-dt * 2 * 7);
      device.queue.writeBuffer(this.uRes[u], 0, new Float32Array([l, k, 0, 0, L.o[0] - po[0], L.o[1] - po[1], L.o[2] - po[2], 0]));
      this.cResolve.run(enc, [this.probes, this.state, dst, src, l ? this.view(1) : this.view(1), this.uRes[u], r.sh], GIN.X / 4, GIN.Y / 4, GIN.Z / 4, { frame: FG, extra: X, ts: r.ts('giresolve') });
      (L as any).po = [...L.o]; L.cur = 1 - L.cur;
    };
    // the rays read the display textures for the next bounce: after a cut they must not find the light of the old place or of the old hour there (a night lit by the noon before)
    if (cut) { step(1, 3); step(0, 2); }
    // faster convergence while the light itself changes (sunrise, clouds rolling in, a cut)
    const now = [e.sunLux[1] * Math.max(0, e.sunDir[1]), e.skyLux[1], e.sunDir[0], e.sunDir[1], e.sunDir[2], e.lamps], p = this.sky;
    const ch = Math.abs(now[0] - p[0]) / (Math.max(now[0], p[0]) + 50) + Math.abs(now[1] - p[1]) / (Math.max(now[1], p[1]) + 5) + Math.hypot(now[2] - p[2], now[3] - p[3], now[4] - p[4]) * 6 + Math.abs(now[5] - p[5]);
    this.boost = cut ? 1 : Math.min(1, Math.max(this.boost * Math.exp(-dt * .35), ch * 14));
    this.sky = now;
    const A = this.listCpu;
    let n = 0;
    const push = (l: number, id: number) => { A[n++] = id + l * GIN.COUNT; };
    const kf = warm ? 4096 : T.fresh, cap = warm ? 4096 : 4000;
    this.stats.fresh = 0;
    for (let l = 1; l >= 0; l--) { const L = this.levels[l], q = Math.min(l ? Math.ceil(kf * .5) : kf - n, L.rep || 1e9 /* never the same probe twice in one go */); for (let i = 0; i < q && L.fi < L.fn && n < cap; i++) { push(l, L.fresh[L.fi++]); this.stats.fresh++; } if (L.fi >= L.rep * 3) L.rep = 0; if (L.fi >= L.fn) L.fi = L.fn = L.rep = 0; }
    this.levels.forEach((L, l) => { const m = Math.min(l ? T.b : T.a, cap - n); for (let i = 0; i < m; i++) { push(l, L.cursor * 48611 % GIN.COUNT); L.cursor = (L.cursor + 1) % GIN.COUNT; } });
    this.stats.probes = n;
    if (this.on && n) {
      device.queue.writeBuffer(this.list, 0, A, 0, (n + 3) & ~3);
      device.queue.writeBuffer(this.par, 0, new Float32Array([n, .06 + .3 * this.boost, T.rays, r.frame % 65536, ...this.lampO, LG.CELL]));
      this.cTrace.run(enc, [this.probes, this.state, this.list, this.par, this.view(0), this.view(1), r.envCube, this.lampTex, r.sh], n, 1, 1, { frame: FG, extra: X, ts: r.ts('gi') });
    }
    // one level per frame is shown, both after a cut
    if (warm) { step(1); step(0); } else step(this.turn++ & 1);
  }
}
