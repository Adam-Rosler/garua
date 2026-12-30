// Things the story and the activities cannot do without: a cart, the chess tables, the goals, the shelter. Normally the city data has them; what is missing at the known place is put there while the player is near.
import type { Game } from './game'; import type { PropHandle } from './props'; import { d2, floorAt } from './util';
interface Fix { id: string; model: string; h: PropHandle | null; checked: number }
export class Fixtures {
  private list: Fix[] | null = null; private t = 0; constructor(private g: Game) { }
  update(dt: number) {
    if ((this.t -= dt) > 0) return; this.t = 1; const g = this.g, W: any = g.ctx.world; if (!g.places.loaded || !W) return; this.list ??= Object.entries(g.places.raw).filter(([, r]) => r.m).map(([id, r]) => ({ id, model: r.m!, h: null, checked: 0 })); let done = false;
    for (const f of this.list) {
      const place = g.places.at(f.id), p = place.p, d = d2(p, g.pos);
      if (f.h && !g.props.all.has(f.h)) { f.h = null; f.checked = 0; }
      if (d > 260) { f.h?.remove(); f.h = null; f.checked = 0; continue; }
      if (d > 200 || f.checked > 2) continue;
      // Authored fixtures have no counterpart in the streamed tiles. Start
      // loading them before the first shot, even while nearby tiles are busy.
      if (place.own) {
        // The final sidewalk and park surfaces sit above the height grid.
        // Recheck once the tile arrives, before anyone sits at the table.
        const ready = W.ready?.(p,6) ?? true;
        if (f.h && !ready) continue;
        const floor = ready ? floorAt(g.ctx,p[0],p[2],p[1]) : p[1];
        const y = Math.abs(floor-p[1]) < .5 ? floor : p[1];
        if (f.h && Math.abs(f.h.pos[1]-y) > .04) { f.h.remove(); f.h = null; }
        f.h ??= g.props.place(f.model, [p[0],y,p[2]], place.yaw, { solid:true });
        if (ready) f.checked = 9;
        continue;
      }
      if (f.h || done || !W.ready?.(p, 6)) continue;
      done = true;
      let there = false;
      try {
        for (const r of W.propsNear?.(p, 3) ?? []) if (r.model === f.model) {
          there = true;
          if (r.state === 'gone' && !g.stats.collapsed) W.restoreProp?.(r.key);
        }
      } catch { }
      f.checked = there ? 9 : f.checked + 1;
      if (!there && f.checked > 1) f.h = g.props.place(f.model, [p[0], floorAt(g.ctx, p[0], p[2], p[1] + 1), p[2]], place.yaw, { solid: true });
    }
  }
  clear() { this.t = 0; for (const f of this.list ?? []) { f.h?.remove(); f.h = null; f.checked = 0; } }
}
