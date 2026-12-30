import type { Ctx, V3Like } from '../../core/types'; import type { Lamps } from './lamps'; import type { Landmarks } from './landmarks'; import type { Decks } from './decks';
/** one switched-off area for the far light of the street lamps: dark between r0 and r1 */
export interface Ring { x: number; z: number; r0: number; r1: number }
interface Cut extends Ring { r: number; off: boolean; t: number; L: [number, () => void][] }
/** metres of a ring that switches at once, seconds from ring to ring (same rhythm as the windows, src/world/buildings/stream.ts) */
const STEP = 28, WAIT = .2;
/** Power cuts: event `blackout {pos, r, on}`. Street lamps, lit street furniture, underpasses and landmarks go dark ring by ring from the middle outwards and come back the same way. */
export class Power {
  name = 'power'; cuts: Cut[] = []; constructor(private ctx: Ctx, private lamps: Lamps | null, private places: Landmarks, private decks: Decks) { ctx.events?.on('blackout', (e: any) => { if (e?.pos) this.cut(e.pos, e.r ?? 150, e.on !== false); }); }
  /** off = true: the power is gone */
  cut(p: V3Like, r: number, off: boolean) {
    const L: [number, () => void][] = [], at = (d: number, f: () => void) => L.push([Math.floor(d / STEP) * WAIT + Math.random() * .05, f]), x = p[0], z = p[2]; r = Math.max(5, r);
    this.lamps?.within(x, z, r, (i, d) => at(d, () => this.lamps!.power(i, !off))); for (const l of this.places.list) { const d = Math.hypot(Math.max(l.min[0] - x, x - l.max[0], 0), Math.max(l.min[2] - z, z - l.max[2], 0)); if (d < r) at(d, () => this.places.power(l, !off)); } for (const h of this.decks.lights) { const d = Math.hypot(h.pos[0] - x, h.pos[2] - z); if (d < r) at(d, () => { h.on = !off; }); }
    L.sort((a, b) => b[0] - a[0]); if (!off) for (const c of this.cuts) if (c.off && Math.hypot(c.x - x, c.z - z) < 1) { c.off = false; c.r = Math.max(c.r, r); c.L = L; c.t = 0; return; } if (off) { this.cuts = this.cuts.filter(c => Math.hypot(c.x - x, c.z - z) >= 1); if (this.cuts.length > 3) this.cuts.shift(); this.cuts.push({ x, z, r, r0: 0, r1: 0, off, t: 0, L }); } else this.cuts.push({ x, z, r, r0: 0, r1: 0, off, t: 0, L });
  }
  dark(x: number, z: number) { return this.cuts.some(c => { const d = Math.hypot(c.x - x, c.z - z); return d < c.r1 && d >= c.r0; }); }
  update(dt: number) {
    let done = false; for (const c of this.cuts) { if (!c.L.length && (c.off ? c.r1 >= c.r : c.r0 >= c.r)) { if (!c.off) done = true; continue; } c.t += dt; while (c.L.length && c.L[c.L.length - 1][0] <= c.t) c.L.pop()![1](); const w = Math.min(c.r, (Math.floor(c.t / WAIT) + 1) * STEP); if (c.off) c.r1 = w; else { c.r1 = Math.max(c.r1, 0); c.r0 = Math.min(w, c.r); } }
    if (done) this.cuts = this.cuts.filter(c => c.off || c.L.length || c.r0 < c.r); if (this.lamps) this.lamps.rings = this.cuts;
  }
  stats() { return { cuts: this.cuts.length }; }
}
