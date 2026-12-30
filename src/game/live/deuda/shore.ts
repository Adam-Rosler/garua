// Where it all happens: an unnamed stretch of the shore walk, sand on the cliff side, pebbles and sea on the
// other. No shops, no landmarks, nobody's address; schools are up on the cliff, more than 350 m away.
import type { V3Like } from '../../../core/types';
import type { Scr } from '../../script';
import type { P3 } from '../../types';
import { ahead, floorAt } from '../../util';

/** Two metres to the sea side of the middle of the walk; yaw looks along it, away from the city. */
export const O: P3 = [-432.2, 4.9, 1166.7], Y = 1.025;
/** Looking straight out to sea. */
export const SEA = Y - Math.PI / 2;
/** A point `f` metres along the walk and `r` metres towards the sea (the middle of the walk is r −2). */
export const raw = (f: number, r: number, y = 4.9): P3 => { const p = ahead(O, Y, f, r); p[1] = y; return p; };
export const at = (s: Scr, f: number, r: number, u = 0): P3 => {
  const p = ahead(O, Y, f, r);
  p[1] = floorAt(s.ctx, p[0], p[2], O[1] + 1) + u;
  return p;
};
/** Like `ahead`, on the ground. The shore falls towards the water, so look for the floor a little higher. */
export const on = (s: Scr, p: V3Like, yaw: number, f = 0, r = 0, u = 0): P3 => {
  const q = ahead(p, yaw, f, r);
  q[1] = floorAt(s.ctx, q[0], q[2], p[1] + 1.4) + u;
  return q;
};
