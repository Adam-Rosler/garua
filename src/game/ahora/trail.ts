/** Chalk arrows on the pavement: the next steps of the way, in the same worn amber paint as the ring at the goal. */
import type { Game } from '../game';
import type { Sign } from '../../gfx/signs';
import { quat } from '../../core/math';
import { floorAt } from '../util';
import { marks } from './ideas';
const N = 7, GAP = 3.4, FIRST = 3;
export class Trail {
  private all: { s: Sign; x: number; z: number }[] = [];
  constructor(private g: Game) { }
  clear() { for (const q of this.all) this.g.ctx.signs?.remove(q.s); this.all = []; }
  show(way: ArrayLike<number> | null, p: ArrayLike<number>, on: boolean) {
    const g = this.g, c = g.ctx; if (!on || !way || !c.signs || (c.player as any)?.vehicle || (c.player as any)?.inside || g.cine.active) { if (this.all.length) this.clear(); return; }
    // marks lie on a fixed grid along the way: they stay where they are while one walks past them
    const want = marks(way, p[0], p[2], N * 4, GAP / 4, 0).filter(q => Math.hypot(q.x - p[0], q.z - p[2]) > FIRST * .6), keep: typeof this.all = [], add: typeof want = []; let last: { x: number; z: number } | null = null;
    for (const q of this.all) if (want.some(w => Math.hypot(w.x - q.x, w.z - q.z) < 1)) keep.push(q); else c.signs.remove(q.s);
    for (const w of want) { if (keep.length + add.length >= N) break; if (last && Math.hypot(w.x - last.x, w.z - last.z) < GAP) continue; const near = keep.find(q => Math.hypot(q.x - w.x, q.z - w.z) < GAP * .8); if (near) { last = near; continue; } add.push(w); last = w; }
    for (const w of add) { const y = floorAt(c, w.x, w.z, p[1] + .4); if (!Number.isFinite(y) || Math.abs(y - p[1]) > 4) continue; keep.push({ x: w.x, z: w.z, s: c.signs.add({ pos: [w.x, y + .028, w.z], quat: quat.euler([0, 0, 0, 1], w.yaw + Math.PI, -Math.PI / 2, 0), w: .8, h: 1.5, kind: 'decal', res: 120, dist: 40, paint: arrow }) }); }
    this.all = keep;
  }
}
/** a hand-painted arrow that points along the way (up in the picture); long, because one sees it low over the ground */
function arrow(g: OffscreenCanvasRenderingContext2D, w: number, h: number) {
  g.strokeStyle = '#f2a900'; g.lineWidth = w * .2; g.lineCap = 'round'; g.lineJoin = 'round'; g.beginPath(); g.moveTo(w * .14, h * .4); g.lineTo(w * .5, h * .1); g.lineTo(w * .86, h * .4); g.moveTo(w * .5, h * .14); g.lineTo(w * .5, h * .92); g.stroke();
  g.globalCompositeOperation = 'destination-out'; let s = 11; const r = () => (s = (s * 16807) % 2147483647) / 2147483647; for (let i = 0; i < 70; i++) { g.fillStyle = `rgba(0,0,0,${.12 + r() * .4})`; g.beginPath(); g.arc(r() * w, r() * h, (.008 + r() * r() * .035) * w, 0, 7); g.fill(); } g.globalCompositeOperation = 'source-over';
}
