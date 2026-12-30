// Where a person can stand: free space for the body and a floor of the same level.
import { LAYER, type Ctx, type V3Like } from '../core/types';
import { inTrunk } from '../player/camera/clearance';
import { copy3, d2, floorAt } from './util';
import type { P3 } from './types';
/** Fit a standing character at the authored mark. Only move blocked marks,
 * on the same floor, so a new tree, gate or parked car cannot trap the cast. */
export function standingMark(c: Ctx, p: V3Like): V3Like { return standingSpot(c, p) ?? p; }
/** The same, but says so (null) when there is no room for a person near the mark. */
export function standingSpot(c: Ctx, p: V3Like): V3Like | null {
  const ph = c.physics;
  if (!ph?.overlap || !Number.isFinite(p[1])) return p;
  const mask = LAYER.world | LAYER.dynamic | LAYER.vehicle | LAYER.glass;
  const trees = c.world?.propsNear?.(p, 3.5)?.filter(t => t.tree) ?? [];
  const blocks = (x: number, y: number, z: number) => {
    if (trees.some(t => inTrunk(t, [x, y, z], .33))) return true;
    for (const h of [.43, .94, 1.44]) if (ph.overlap([x, y + h, z], .305, mask).length) return true;
    return false;
  };
  if (!blocks(p[0], p[1], p[2])) return p;
  const b = c.buildings?.at?.(p[0], p[2]);
  const surface = (x: number, z: number) => {
    const hit = ph.raycast([x, p[1] + .58, z], [0, -1, 0], 1.18, LAYER.world);
    if (!hit || hit.normal[1] < .65 || Math.abs(hit.point[1] - p[1]) > .43) return null;
    const y = hit.point[1];
    return blocks(x, y, z) ? null : [x, y, z];
  };
  const lifted = surface(p[0], p[2]);
  if (lifted) return lifted;
  for (const r of [.34, .66, .98, 1.34, 1.78]) {
    for (let i = 0; i < 12; i++) {
      const a = i * Math.PI / 6, x = p[0] + Math.sin(a) * r, z = p[2] + Math.cos(a) * r;
      const q = surface(x, z);
      if (!q || c.buildings?.at?.(x, z)?.id !== b?.id) continue;
      // Approach the original mark from the clear side. A second wall, well
      // before the obstructed endpoint, means the spot is in a different room.
      if (r > .7 && ph.raycast([x, q[1] + 1.2, z], [-Math.sin(a), 0, -Math.cos(a)], r - .6, LAYER.world | LAYER.glass)) continue;
      return q;
    }
  }
  return null;
}
/** A floor this far above or below somebody is not the floor they stand on. Under the cliff the next floor up is the clifftop, 65 m higher. */
export const LEVEL = 2.5;
/** A place at p for somebody who goes along with `by`: room for the body, a floor within LEVEL of theirs and, close by, no wall between the two. Null when p is no such place. */
export function beside(c: Ctx, by: V3Like, p: V3Like): P3 | null {
  const f = floorAt(c, p[0], p[2], by[1] + .5); if (Math.abs(f - by[1]) > LEVEL) return null;
  const q = standingSpot(c, [p[0], f, p[2]]); if (!q || Math.abs(q[1] - by[1]) > LEVEL) return null;
  const d = d2(by, q); if (d > .5 && d <= 5 && c.physics?.raycast([by[0], by[1] + 1.2, by[2]], [(q[0] - by[0]) / d, (q[1] - by[1]) / d, (q[2] - by[2]) / d], d, LAYER.world | LAYER.glass)) return null;
  return copy3(q);
}
