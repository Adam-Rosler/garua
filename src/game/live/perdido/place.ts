// Where the lost mototaxi stands, where the district ends and which streets the patrol watches. Real positions, survey city.
import type { V3Like } from '../../../core/types';
import { wrapAngle } from '../../../core/math';
import type { Game } from '../../game';
import type { P3 } from '../../types';
import { ahead, d2 } from '../../util';
import { occupied } from '../theft/site';

import { BEYOND, CORNER, EDGE, isAvenue, type Spot } from './rules';

export { BEYOND, CORNER, EDGE, type Spot };
export const onAvenue = (g: Game, p: V3Like) => isAvenue((g.ctx.nav as any)?.streetAt?.(p));

/** a free piece of lane behind somebody, in his direction, that the player does not see */
export function behind(g: Game, p: V3Like, yaw: number): { pos: P3; yaw: number } | null {
  const n: any = g.ctx.nav;
  for (const back of [58, 46, 72, 88]) {
    const L = n?.lane?.(ahead(p, yaw, -back), yaw); if (!L) continue;
    const pos: P3 = [L.pos[0], L.pos[1], L.pos[2]], d = d2(pos, p);
    if (d < 34 || d > 110 || Math.abs(pos[1] - p[1]) > 8 || Math.abs(wrapAngle(L.yaw - yaw)) > .7) continue;
    if (occupied(g, pos, 3.2) || g.inView(pos, 150)) continue;
    return { pos, yaw: L.yaw };
  }
  return null;
}
