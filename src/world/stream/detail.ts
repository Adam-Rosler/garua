import type { Ctx } from '../../core/types'; import type { Chunk } from '../../gfx/scene'; import { NT, TILE, tidx } from './grid'; import type { Ground } from './ground'; import type { Props } from './props'; import type { Roads } from './roads'; import type { Slicer } from './slicer'; import type { Layer, Streamer, Tile } from './stream';
const KIND: Record<string, number> = { ficus: 0, molle_costeno: 0, tipa: 2, jacaranda: 1, ponciana: 3, bougainvillea: 3, ceibo: 0, grevillea: 0, eucalyptus: 0, olive: 0, tecoma: 2, hibiscus: 3 };
/** Traces of use on the ground around the camera (decal meshes made in workers). */
export class Detail {
  name = 'detail'; lay!: Layer; ch: (Chunk[] | null)[] = new Array(NT).fill(null); tris = 0; private kind: number[] = []; private bs = -1;
  constructor(private ctx: Ctx, private S: Streamer, private Q: Slicer, private G: Ground, private R: Roads, private P: Props) { }
  start() { const P = this.P, r = this.ctx.settings.q.nearDist; this.kind = P.types.map(t => KIND[t] ?? 9); this.bs = P.types.indexOf('sign_bus_stop'); this.lay = this.S.add({ name: 'detail', rIn: r * .85, rOut: r * 1.15, max: 2, start: t => this.load(t), stop: t => this.drop(t) }); }
  /** how many people walk here, 0..1 */
  private busy(x: number, z: number) { const d = Math.hypot(x + 60, z - 60), r = this.R.nearest(x, z, 50); return Math.min(1, .12 + .8 * Math.exp(-d / 420) + (r && /^Avenida/.test(r.name) ? .18 : 0)); }
  private async load(t: Tile) {
    const P = this.P, tr: number[] = [], st: number[] = [], x0 = t.tx * TILE, z0 = t.tz * TILE, man = P.lib.man, k = this.lay.token[t.i]; for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const q = tidx(t.tx + a, t.tz + b); if (q < 0 || !P.n) continue; for (let i = P.off[q]; i < P.off[q + 1]; i++) { const x = P.X[i], z = P.Z[i]; if (x < x0 - 8 || z < z0 - 8 || x > x0 + 136 || z > z0 + 136) continue; const c = this.kind[P.T[i]]; if (c < 9) tr.push(x, z, c, (man.get('veg:' + P.types[P.T[i]])?.crownRadius ?? 2) * P.SC[i]); else if (P.T[i] === this.bs) st.push(x, z); } }
    const segs = this.R.segs(t.tx, t.tz, 24, true), trees = new Float32Array(tr), stops = new Float32Array(st), q = this.ctx.settings.q; const r: any[] = await this.ctx.jobs.run('world.detail', { tx: t.tx, tz: t.tz, segs, trees, stops, busy: this.busy(t.cx, t.cz), density: q.tier === 'low' ? .6 : q.tier === 'medium' ? .85 : 1 }, { priority: 500 - t.pr, transfer: [segs.buffer as ArrayBuffer, trees.buffer, stops.buffer] });
    while (!this.G.t[t.i]) { await new Promise(f => setTimeout(f, 40)); if (!this.S.alive(this.lay, t, k)) return; }
    await new Promise<void>(res => this.Q.push(480 - t.pr, () => { if (this.S.alive(this.lay, t, k)) { const g = this.G.t[t.i], L: Chunk[] = []; for (const p of r) { if (!p) continue; const c = this.ctx.gfx.scene.addChunk(p, [x0, 0, z0], { shadow: false, tag: 'detail', fadeIn: this.ctx.time.frame > 30, priority: 300 - t.pr }); if (g?.chunk) c.max[1] = Math.min(c.max[1], g.chunk.max[1]); L.push(c); this.tris += p.parts[0].idx.length / 3; } this.ch[t.i] = L; } res(); }));
  }
  private drop(t: Tile) { const L = this.ch[t.i]; if (L) for (const c of L) { for (const p of c.parts) this.tris -= p.geo.icount / 3; this.ctx.gfx.scene.removeChunk(c, true); } this.ch[t.i] = null; }
  stats() { return { tris: this.tris }; }
}
