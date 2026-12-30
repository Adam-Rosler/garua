// A chapter that waits for a car the city drives must not depend on the
// traffic of the day: at a busy crossing the cars can end up waiting for each
// other in a ring, and then nobody moves again.
import type { Vehicle } from '../../core/types';
import type { Scr } from '../script';
import { d2 } from '../util';

/** longer than the longest red light with its queue */
export const PATIENT = 48;
/** by then a car that vanishes in the picture is better than a chapter that stands still */
export const TIRED = 62;

export interface Standing { pos: ArrayLike<number>; v: number; seen: boolean; mine: boolean }

/** which of the cars around `at` leaves next: standing traffic only, nearest first, the ones in the picture last */
export function whoLeaves<T extends Standing>(at: ArrayLike<number>, L: T[], still: number): T | null {
  if (still < PATIENT) return null;
  const C = L.filter(c => !c.mine && c.v < .4 && d2(c.pos, at) < 24 && (!c.seen || still >= TIRED));
  C.sort((a, b) => +a.seen - +b.seen || d2(a.pos, at) - d2(b.pos, at));
  return C[0] ?? null;
}

/** opens the knot of traffic `v` stands in, one car every three seconds, until it drives again */
export function untangle(m: Scr, v: Vehicle, until: () => boolean): void {
  const c = m.ctx; let still = 0, next = 0, from = [v.pos[0], v.pos[1], v.pos[2]];
  m.f.every(dt => {
    if (until() || v.removed) return false;
    if (m.inScene) return;
    if (d2(v.pos, from) > 3) { from = [v.pos[0], v.pos[1], v.pos[2]]; still = 0; return; }
    if ((still += dt) < PATIENT || (next -= dt) > 0) return;
    next = 3;
    const L = [...c.ents.near(v.pos, 24, 'vehicle')].map((e: any) => ({
      e, pos: e.pos, v: Math.hypot(e.vel?.[0] ?? 0, e.vel?.[2] ?? 0), seen: m.g.inView(e.pos, 90),
      mine: e === v || !!e.script || e.mode === 'parked' || e === c.player?.vehicle || m.g.garage?.owns(e) || !!e.seats?.some((s: any) => s && s === c.player?.ent),
    }));
    const out = whoLeaves(v.pos, L, still);
    if (out) c.vehicles?.despawn(out.e);
  });
}
