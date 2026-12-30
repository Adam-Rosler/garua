// One mototaxi in all of Miraflores, and it should not be there. It waits at one fixed corner, marked nowhere, and very rarely turns up elsewhere.
import type { Flow } from '../../flow';
import type { Game } from '../../game';
import { Scr } from '../../script';
import { T } from '../../util';
import type { BarrioModule, BarrioService } from '../barrio';
import { awayFromSchools, findSite } from '../theft/site';
import { CORNER, EDGE, type Spot } from './place';
import { AGAIN, FAR, NEAR, PERDIDO_FIRST_TOAST } from './rules';
import { perdido, room, type Book, type End } from './scene';
/** the clock of a new game starts below zero */
export const bookOf = (g: Game): Book => g.acts.data.perdido ??= { home: 0, met: 0, next: -1e9 };
const clear = (g: Game) => !g.story.active && !g.acts.active && !g.online?.active && !g.visiting && !g.isLoading && !g.downReason && !g.travel.busy;

/** the one who keeps him: a mototaxi exists once or not at all */
export class Lost implements BarrioService {
  private t = 1; private flow: Flow | null = null; private lead: unknown = null; last: End | null = null;
  constructor(private g: Game) { }
  get here() { return !!this.flow?.alive; }
  /** due, and not on the road already */ get due() { return !this.here && this.g.clock.minutes >= bookOf(this.g).next; }
  update(dt: number) {
    if ((this.t -= dt) > 0) return; this.t = 1; const g = this.g;
    if (this.flow?.alive) { if (!clear(g) || this.lead !== g.ctx.player?.ent) this.clear(); return; }
    const p = g.pos, d = Math.hypot(p[0] - CORNER.berth[0], p[2] - CORNER.berth[2]);
    if (d > NEAR || g.testing || !this.due || !g.free || !clear(g) || d < 55 || d < 95 && g.inView(CORNER.berth, 95)) return;
    this.place(CORNER);
  }
  /** `far`: he gives up when the player is further away than this without having talked to him */
  place(k: Spot, far = FAR): boolean {
    if (this.here) return false; const g = this.g, book = bookOf(g); this.lead = g.ctx.player?.ent;
    this.flow = g.spawnFlow('perdido', async f => {
      const s = new Scr(g, 'perdido', f), goal = g.goal, met = book.met; let end: End = 'left';
      f.defer(() => { if (this.flow === f) this.flow = null; if (end === 'left' && book.met > met) end = 'parted'; this.last = end; const n = AGAIN[end]; if (n) book.next = g.clock.minutes + n; if (g.goal !== goal) g.setGoal(null); s.cleanup(true); });
      if (room(s, k)) end = await perdido(s, k, book, far);
      if (end === 'home' && book.home === 1) g.hud.toast(T(PERDIDO_FIRST_TOAST[0], PERDIDO_FIRST_TOAST[1]), { icon: 'car', dur: 7 });
    });
    return true;
  }
  clear() { this.flow?.end('scene changed'); this.flow = null; this.t = 1; }
  reset() { this.clear(); }
  dispose() { this.clear(); }
}
const keepers = new WeakMap<Game, Lost>();
export const lostOf = (g: Game) => keepers.get(g);
const site = (g: Game) => findSite(g, g.pos, { min: 22, max: 66, before: 16, after: 16, free: 6, hidden: true, ahead: g.pos });

export const perdidoModule: BarrioModule = {
  mount(g) { const k = new Lost(g); keepers.set(g, k); return k; },
  events: [{
    // Once he has found his way home from the corner, he may turn up in any quiet street, far more rarely than every other street scene.
    id: 'perdido', weight: .12,
    eligible: g => { const k = lostOf(g); return !!k?.due && bookOf(g).home > 0 && Math.hypot(g.pos[0] - EDGE[0], g.pos[2] - EDGE[2]) > 600 && !!site(g); },
    async run(s) { const k = site(s.g); if (k && awayFromSchools(s.g, k.stand)) lostOf(s.g)?.place({ berth: k.berth, stand: k.stand, yaw: k.yaw }, 130); },
  }],
};
