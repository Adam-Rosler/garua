import type { PedGraph } from '../nav/ped';
interface Ground { groundY?(x: number, z: number): number; floorY?(x: number, y: number, z: number): number }
/** Floor under a place. hint: the height somebody expects there; it can come from far away (the middle of a park, the place where a walk begins) and be on another level.
 *  tests/world/people-floor.test.mjs runs it over every place of the city. */
export function levelAt(w: Ground | undefined, ped: Pick<PedGraph, 'nearest'> | null | undefined, x: number, z: number, hint: number, near = 2.2): number {
  const g0 = w?.groundY?.(x, z); if (g0 === undefined || Math.abs(g0 - hint) < near) return g0 ?? hint;
  const fl = (y: number) => w!.floorY?.(x, y, z) ?? hint, g = fl(g0); // over a landmark's opening groundY can be the coarse height grid, in the air: g is the floor below it
  let f = fl(hint); if (Math.abs(f - hint) < .6) return f; // a bridge, a terrace, an upper floor
  if (f > hint + .36) f = g; // nothing below the hint: floorY fell back on groundY
  const e = ped?.nearest(x, z, 30); if (!e) return f;
  if (e.d < 1.2 && Math.abs(e.y - hint) < .6) return hint; // on a footpath whose bridge is not loaded yet
  if (Math.abs(g - e.y) < 2.2) return g; const k = fl(e.y); // the level of the footpath next to it
  return Math.abs(k - e.y) < 2.2 ? k : f; // else whatever carries: nobody hangs in the air
}
