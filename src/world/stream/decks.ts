import type { Ctx } from '../../core/types'; import type { Floors, FloorSet } from './floor'; import type { Slicer } from './slicer'; import type { LightHandle } from '../../gfx/lights';
interface Deck { id: string; kind: 'road' | 'foot' | 'tunnel'; name: string; level: number; landmark?: string; box: number[]; o: number[]; lines: number[][]; body: number; floor: FloorSet | null }
/** Bridges, footbridges and underpasses (public/data/decks.gbin): few and light, so all of them stay resident with collision and floors. */
export class Decks {
  name = 'decks'; list: Deck[] = []; lights: LightHandle[] = []; ready = false; constructor(private ctx: Ctx, private Q: Slicer, private F: Floors) { }
  /** skip = landmarks that bring their own model of the bridge */
  async start(skip: string[]) {
    const { ctx } = this, r = await ctx.jobs.run<any[]>('world.decks', { skip }, { priority: 4000 }); let left = r.length; if (!left) this.ready = true;
    for (const d of r) this.Q.push(3000, () => { ctx.gfx.scene.addChunk(d.pack, d.o, { tag: { deck: d.id, span: d.kind !== 'tunnel' /* one can stand under it: the city height map must not fill the space below */ }, shadow: true }); const D: Deck = { id: d.id, kind: d.kind, name: d.name, level: d.level, landmark: d.landmark, box: d.box, o: d.o, lines: d.lines, body: 0, floor: this.F.add(d.floor, d.o, 'deck:' + d.id) }; if (ctx.physics) D.body = (ctx.physics as any).addCooked(d.col, { origin: d.o, user: { world: 'deck', id: d.id } }); this.list.push(D); if (d.lamps?.length) this.tunnel(d.lamps); if (--left === 0) this.ready = true; });
  }
  /** lamps of underpasses burn day and night */
  private tunnel(l: number[]) { for (let i = 0; i < l.length; i += 3) this.lights.push(this.ctx.gfx.lights.add({ pos: [l[i], l[i + 1] - .1, l[i + 2]], color: [430, 370, 280], range: 12, spot: true, dir: [0, -1, 0], inner: .75, outer: 1.42, radius: .2, importance: .8, shadow: false })); }
  at(x: number, z: number, pad = 0): Deck | null { for (const d of this.list) if (x > d.box[0] - pad && x < d.box[3] + pad && z > d.box[2] - pad && z < d.box[5] + pad) return d; return null; }
  /** 0 in the open … 1 deep in an underpass */
  inside(p: ArrayLike<number>): number {
    let r = 0; for (const d of this.list) { if (d.kind !== 'tunnel') continue; const b = d.box; if (p[0] < b[0] || p[0] > b[3] || p[2] < b[2] || p[2] > b[5]) continue;
      for (const L of d.lines) { let best = 1e9, along = 0, total = 0, half = 0, floor = 0; for (let i = 0; i + 5 < L.length; i += 5) { const ex = L[i + 5] - L[i], ez = L[i + 7] - L[i + 2], len = Math.hypot(ex, ez); if (len < 1e-3) continue; const t = Math.max(0, Math.min(1, ((p[0] - L[i]) * ex + (p[2] - L[i + 2]) * ez) / (len * len))), q = Math.hypot(L[i] + ex * t - p[0], L[i + 2] + ez * t - p[2]); if (q < best) { best = q; along = total + t * len; half = Math.max(L[i + 3], L[i + 4]); floor = L[i + 1] + (L[i + 6] - L[i + 1]) * t; } total += len; }
        if (best > half + .5 || p[1] < floor - 1 || p[1] > floor + 5.2) continue; const t = Math.max(0, Math.min(1, (Math.min(along, total - along) - 2) / 14)); r = Math.max(r, t * t * (3 - 2 * t)); } } return r;
  }
  stats() { return { decks: this.list.length, lights: this.lights.length }; }
}
