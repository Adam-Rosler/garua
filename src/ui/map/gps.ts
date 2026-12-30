/** Road and footpath guidance: keeps up to two routes (mission goal, own waypoint) current while the player moves. */
import type { Ctx } from '../../core/types';
import type { HudState } from '../state';
import { posOf } from '../state';
import { sfx } from '../core/sound';
import { along, type Carto, type Route, type Turn } from './data';
import type { Blips } from './blips';
import { sane } from './straight';
export interface Guide { key: 'goal' | 'way'; to: [number, number]; route: Route | null; s: number; i: number; busy: boolean; t: number; off: number; walk: boolean }
export class Gps {
  guides: Guide[] = []; way: [number, number] | null = null; target: ArrayLike<number> | null = null; onArrive: () => void = () => { }; private acc = 0; turn: { turn: Turn; dist: number; name: string } | null = null; left = -1; time = 0;
  constructor(private c: Ctx, private map: Carto, private blips: Blips) { }
  setWay(p: [number, number] | null) { this.way = p; this.acc = 1; if (!p) this.drop('way'); }
  private drop(k: string) { this.guides = this.guides.filter(g => g.key !== k); }
  private want(key: 'goal' | 'way', p: ArrayLike<number> | null) { if (!p) { this.drop(key); return; } const x = p[0], z = p.length > 2 ? p[2] : p[1]; let g = this.guides.find(q => q.key === key); if (!g) { g = { key, to: [x, z], route: null, s: 0, i: 0, busy: false, t: 9, off: 0, walk: true }; this.guides.push(g); } else if (Math.hypot(g.to[0] - x, g.to[1] - z) > 18) { g.to = [x, z]; g.t = Math.max(g.t, 9); } }
  update(dt: number, s: HudState) {
    if ((this.acc += dt) < .1) return; const step = this.acc; this.acc = 0; const b = this.blips.routed; this.want('goal', b ? posOf(b.pos) : this.target); this.want('way', this.way); const walk = s.mode !== 'vehicle';
    if (this.way && Math.hypot(this.way[0] - s.p[0], this.way[1] - s.p[2]) < (walk ? 9 : 20)) { this.setWay(null); sfx(this.c, 'pin'); this.onArrive(); }
    for (const g of this.guides) {
      g.t += step; const direct = Math.hypot(g.to[0] - s.p[0], g.to[1] - s.p[2]); if (g.route) { const a = along(g.route, s.p[0], s.p[2], g.i); g.s = a.s; g.i = a.i; g.off = a.d; }
      /* the straight way can open later: a gate, a fence taken away, ground that has just loaded */ if (walk && g.route && !g.busy && g.t > 2 && !s.inside && direct > 4) { const q = sane(this.c, s.p, g.to, walk, g.route); if (q !== g.route) { g.route = q; g.s = g.i = g.off = 0; } g.t = 1.2; }
      const goalMoved = g.route ? Math.hypot(g.route.goal[0] - g.to[0], g.route.goal[1] - g.to[1]) > 18 : true; const need = !g.route || goalMoved || g.walk !== walk || (g.off > (walk ? 24 : 32) && direct > 30); if (need && !g.busy && !s.inside && s.mode !== 'glide' && g.t > (g.route ? 1.1 : .25) && this.map.ready) { g.busy = true; g.t = 0; const to = g.to, from = [s.p[0], s.p[1], s.p[2]]; void this.map.route([s.p[0], s.p[2]], to, walk).then(q => { g.busy = false; const r = sane(this.c, from, to, walk, q); if (r) { g.route = r; g.walk = walk; g.s = 0; g.i = 0; } else if (!g.route) g.t = -4; }); }
    }
    // the own waypoint speaks first
    const g = this.guides.find(q => q.key === 'way' && q.route) ?? this.guides.find(q => q.route); this.turn = null; this.left = -1; if (!g?.route) return; const tail = Math.hypot(g.to[0] - g.route.pts[g.route.pts.length - 2], g.to[1] - g.route.pts[g.route.pts.length - 1]); this.left = Math.max(0, g.route.len - g.s) + tail; this.time = g.route.time * Math.max(0, 1 - g.s / (g.route.len || 1)); for (const q of g.route.steps) if (q.s > g.s + 4) { this.turn = { turn: q.turn, dist: q.s - g.s, name: q.name }; break; }
  }
}
