/** "¿Qué hago ahora?" on the desktop: always there, one suggestion, and the way to it.
 *  Strolling: a place nearby. Between two chapters: the next chapter. In a chapter: its goal once more, with the way drawn on the ground. */
import type { Game } from '../game';
import type { L, P3 } from '../types';
import type { Mark } from '../marks';
import type { Blip } from '../hud';
import { IDEAS, around, cut, far, lead, marks, nextIdea, type Idea } from './ideas';
import { Trail } from './trail';
import { recap } from './recap';
import { T, floorAt } from '../util';
import { LAYER } from '../../core/types';
import { S, isRoad } from '../../world/stream/grid';

/** half the width of somebody walking, and the highest step without a jump, metres */ const BODY = .31, STEP = .38;
interface Aim { id: string; pos: P3; r: number; go: L; here: L | null; idea: Idea | null }
export class Ahora {
  /** what is suggested now */ aim: Aim | null = null;
  private mark: Mark | null = null; private blip: Blip | null = null;
  private trail: Trail; /** seconds the way stays on the ground for a goal of the story */ private help = 0;
  private slow = 0; private since = 0; private was = false; private told = false;
  constructor(private g: Game) {
    this.trail = new Trail(g);
    g.ctx.events.on('gameStart', () => { this.drop(false); this.since = 0; this.help = 0; this.was = false; if (!this.told) { this.told = true; g.after(5, () => this.recap()); } });
  }
  // ------------------------------------------------------------ what has been seen, kept with the saved game
  private get seen(): string[] { const f: any = this.g.flags; return Array.isArray(f.paseo) ? f.paseo : f.paseo = []; }
  private get ui(): any { return this.g.ctx.ui; }
  /** a game with people or a page of its own on top: nothing to suggest */
  private get still() { const g = this.g; return !g.started || g.isLoading || g.cine.active || !!g.downReason || !!g.hud.black || g.holds.size > 0; }
  /** the button may be shown */ get ready() { return !this.still && !(this.g.online as any)?.racing; }
  private open() { return this.g.free && !(this.g.online as any)?.racing; }

  /** The button, the key or the row in the pause menu */
  ask(): void {
    if (!this.ready) return; const g = this.g;
    if (!this.open()) { // a chapter or a job is running: its goal once more, large, and the way
      this.help = 45; const n = this.ui?.hud_?.notes; if (g.goal) n?.again?.();
      else g.hud.toast(T('Escucha y mira. La siguiente meta aparece arriba a la izquierda.', 'Listen and look. The next goal appears at the top left.'));
      return;
    }
    const next = (g as any).roaming ? null : g.story.open()[0];
    if (next && this.aim?.id !== next.id) {
      const p = g.story.pos(next); this.set({ id: next.id, pos: [p[0], p[1], p[2]], r: (next.radius ?? 2.4) + .8, idea: null, here: null,
        go: T(`Sigue la historia: ${next.title.es}`, `Follow the story: ${next.title.en}`) }); return;
    }
    const p = g.pos; this.suggest(nextIdea(p[0], p[2], g.clock.hour, new Set(this.seen), this.aim?.id));
  }
  private suggest(i: Idea) {
    const g = this.g, w = g.ctx.world, y0 = i.id === 'wili' ? g.places.p('wili_front')[1] : NaN, y = Number.isFinite(y0) ? y0 : w?.groundY?.(i.x, i.z) ?? g.pos[1];
    const m = far(Math.hypot(i.x - g.pos[0], i.z - g.pos[2])), long = !/ m$/.test(m[0]);
    this.set({ id: i.id, pos: [i.x, y, i.z], r: i.r, idea: i, here: { es: i.here[0], en: i.here[1] }, go: T(i.go[0] + (long ? `. Son ${m[0]}` : ''), i.go[1] + (long ? `. It takes ${m[1]}` : '')) });
  }
  private set(a: Aim) {
    this.drop(false); this.aim = a; const g = this.g;
    if (a.idea) this.mark = g.marks.add({ pos: a.pos, r: 1.6, kind: 'foot', icon: 'objective', label: a.go, route: true });
    else this.blip = g.hud.blip({ pos: a.pos, icon: 'mission', label: a.go, route: true, prio: 6 });
    g.setGoal(a.go); g.ctx.events.emit('ahora' as any, { id: a.id } as any);
  }
  /** clear = the goal line on the screen is ours and goes as well */
  private drop(clear = true) {
    const a = this.aim; this.aim = null; this.mark?.remove(); this.blip?.remove(); this.mark = this.blip = null;
    if (a && clear && this.g.goal?.es === a.go.es) this.g.setGoal(null);
  }
  /** the player says no thanks */ stop() { this.drop(); this.help = 0; }

  update(dt: number) {
    const g = this.g, I = g.ctx.input, P: any = g.ctx.player;
    if (I?.pressed?.('ahora' as any) && !this.ui?.busy && !this.ui?.paused) this.ask();
    if (this.help > 0) this.help -= dt;
    const free = this.open(); if (free) this.since += dt;
    if (this.aim && !free) this.drop();
    // Somebody else has set a goal, or taken ours away
    if (this.aim && g.goal?.es !== this.aim.go.es) this.drop(false);
    // The first thing to do comes by itself, once in a stroll and never over something else
    if (free && !this.was && (g as any).roaming && !(g as any).visiting && !g.temporaryRoom && this.since > 2.5) { this.was = true; if (!this.seen.length && !g.goal) this.ask(); }
    const a = this.aim;
    if (a && Math.hypot(a.pos[0] - g.pos[0], a.pos[2] - g.pos[2]) < a.r && Math.abs(a.pos[1] - g.pos[1]) < 9 && !P?.vehicle) this.arrive(a);
    if ((this.slow -= dt) > 0) return; this.slow = .2;
    this.trail.show(this.lead(), g.pos, !!this.aim || this.help > 0);
  }
  private arrive(a: Aim) {
    const g = this.g; if (a.idea && !this.seen.includes(a.id)) this.seen.push(a.id);
    this.drop();
    if (a.here) g.hud.toast(a.here, { kind: 'good', title: T('¡Llegaste!', 'You made it!'), dur: 8 });
    g.ctx.events.emit('ahoraDone' as any, { id: a.id, left: IDEAS.length - this.seen.length } as any); void g.save?.(0);
  }
  // ------------------------------------------------------------ the way, for the arrow and the marks on the ground
  private way(): ArrayLike<number> | null { const G = this.ui?.gpsr?.guides?.find((q: any) => q.key === 'goal'); return G?.route?.pts ?? null; }
  private end(): ArrayLike<number> | null {
    const g = this.g, r = this.ui?.blips?.routed; if (r) return typeof r.pos === 'function' ? r.pos() : r.pos; if (!g.story.active && !g.acts.active) return null;
    // a goal a few steps away has a kite but no route: the nearest one
    let best: ArrayLike<number> | null = null, bd = 90; for (const m of (g.marks as any).all as Set<any>) { if (m.hidden || m.o.kind === 'start') continue; const p = m.at(), d = Math.hypot(p[0] - g.pos[0], p[2] - g.pos[2]); if (d < bd) { bd = d; best = p; } } return best;
  }
  /** the same from the feet to the goal, straight across open ground. Looked at anew twice a second; in between only the feet move */
  private lead(): number[] | null {
    const q = this.end(), p = this.g.pos; if (!q) { this.line = null; return null; } const now = performance.now(), L = this.line;
    if (L && now - L.t < 500 && L.x === q[0] && L.z === q[2] && Math.hypot(p[0] - L.w[0], p[2] - L.w[1]) < 3) { L.w[0] = p[0]; L.w[1] = p[2]; return L.w; }
    const w = lead(this.way(), p[0], p[2], q[0], q[2]), go = (a: number, b: number, x: number, z: number, r: number) => this.walkable(a, b, x, z, r);
    const to = (x: number, z: number) => Math.hypot(x - p[0], z - p[2]), same = !!L?.open && L.x === q[0] && L.z === q[2]; let c: number[] | null = null, turns = 0;
    if (to(q[0], q[2]) < 60 && go(p[0], p[2], q[0], q[2], .45)) c = [p[0], p[2], q[0], q[2]];
    // a corner once chosen stays the next one until it is reached: an arrow that changes its mind leads nowhere
    else if (same) {
      const o = L!.w.slice(2); turns = L!.turns; while (turns > 1 && (to(o[0], o[1]) < 1 || go(p[0], p[2], o[2], o[3], .4))) { o.splice(0, 2); turns--; }
      if (o.length > 2 && to(o[0], o[1]) > 1 && go(p[0], p[2], o[0], o[1], BODY)) c = [p[0], p[2], ...o]; else turns = 0;
    }
    if (!c) {
      c = cut(w, (a, b, x, z) => go(a, b, x, z, .45)) ?? cut(w, (a, b, x, z) => go(a, b, x, z, BODY));
      // the route itself runs into something a few steps ahead
      if ((!c || c.length > 4 && to(c[2], c[3]) < 6) && now > this.wait) { const r = around(w, p[1], (x, z, y) => this.stand(x, z, y), (a, b, x, z) => go(a, b, x, z, .36)); if (r) { c = r.w; turns = r.turns; } else this.wait = now + 2500; }
    }
    this.line = { t: now, x: q[0], z: q[2], w: c ?? w, open: !!c, turns }; return this.line.w;
  }
  private wait = 0;
  private line: { t: number; x: number; z: number; w: number[]; /** the first stretch has been looked at and is free */ open: boolean; /** so many of the next points lead round something */ turns: number } | null = null;
  /** the height of the ground where somebody who comes from height y can stand; null = something is there, or a road, or too high a step */
  private stand(x: number, z: number, y: number): number | null {
    const c = this.g.ctx, ph = c.physics!, w: any = c.world, h = floorAt(c, x, z, y + .5); if (!Number.isFinite(h) || h - y > STEP || y - h > .6) return null; const s = w.surface?.(x, z); if (s !== undefined && isRoad(s) && s !== S.bike_lane) return null;
    for (const u of [.8, 1.35]) if (ph.overlap([x, h + u, z], .4, LAYER.world | LAYER.glass).length) return null; return h;
  }
  /** nothing in the way between two points for somebody on foot: no wall, railing, bench or planter, no step too high, no road */
  private walkable(x0: number, z0: number, x1: number, z1: number, r: number): boolean {
    const c = this.g.ctx, ph = c.physics, w: any = c.world, d = Math.hypot(x1 - x0, z1 - z0); if (!ph || !w?.groundY) return false; const n = Math.max(1, Math.ceil(d / 2)), ex = (x1 - x0) / n, ez = (z1 - z0) / n; let y = Math.hypot(x0 - this.g.pos[0], z0 - this.g.pos[2]) < .1 ? this.g.pos[1] : floorAt(c, x0, z0, this.g.pos[1] + .5);
    for (let i = 0; i < n; i++) {
      const x = x0 + ex * i, z = z0 + ez * i, y1 = floorAt(c, x + ex, z + ez, y + .5), l = Math.hypot(ex, y1 - y, ez); if (!Number.isFinite(y1) || y1 - y > STEP || y - y1 > .6) return false;
      const s = w.surface?.(x + ex, z + ez); if (s !== undefined && isRoad(s) && s !== S.bike_lane) return false;
      for (const h of [.62, 1.25]) {
        const dir = [ex / l, (y1 - y) / l, ez / l], hit = ph.sphereCast([x, y + h, z], dir, l, r, LAYER.world | LAYER.glass); if (!hit) continue;
        // Whoever leans against a trunk may walk along it or away from it
        if (i || hit.dist > .05 || hit.normal[0] * dir[0] + hit.normal[2] * dir[2] < -.2 || l < .7) return false;
        if (ph.sphereCast([x + dir[0] * .6, y + h + dir[1] * .6, z + dir[2] * .6], dir, l - .6, r, LAYER.world | LAYER.glass)) return false;
      }
      y = y1;
    }
    return true;
  }
  /** metres along that way when it runs straight across open ground, so that the number fits the arrow; otherwise the length of the route counts */
  get left(): number | undefined { const w = this.lead(); if (!w || !this.line?.open) return; let m = 0; for (let i = 2; i < w.length; i += 2) m += Math.hypot(w[i] - w[i - 2], w[i + 1] - w[i - 1]); return m; }
  /** where to turn to now: a point a few steps along the way, else the place itself; null = nothing to go to */
  get heading(): { x: number; z: number } | null {
    const q = this.end(), w = this.lead(); if (!q || !this.g.goal) return null; if (w && this.line?.open) return { x: w[2], z: w[3] };
    return (w && marks(w, this.g.pos[0], this.g.pos[2], 1, 1, 9)[0]) ?? { x: q[0], z: q[2] };
  }
  /** what was last, for whoever comes back after a while */
  recap(): void {
    const g = this.g; if ((g as any).roaming || !g.story.count) return; const last = [...g.story.defs].reverse().find(d => g.story.passed(d.id)), t = last && recap(last.id);
    if (t) g.hud.toast(t, { icon: 'maca', title: T('En el capítulo anterior', 'In the last chapter'), dur: 11 });
  }
}
