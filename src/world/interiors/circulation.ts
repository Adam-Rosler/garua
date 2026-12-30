import { area, clipRect, R, rarea, type P2, type Rect } from './geo';
import { VOID, type Mosaic } from './mosaic';
import { isHall, isWet } from './rooms';
import type { LC } from './lc';
import type { Layout, Room, Unit } from './types';

/** Trimming tiny mosaic cells sometimes leaves a gap between two rooms
 * instead of a usable wall for their door. Extend the floor on one side.
 * A ragged boundary in the same unit may be straightened by up to .2 m².
 * The usual wall and door fitter must still produce a real connection. */
export function fillPassages(m: Mosaic, polygon: P2[], rooms: Room[], units: Unit[], old: number[], seen: Set<number>) {
  const usable = (r: Room) => r.core < 0 && r.type !== 'well';
  const start = rooms.filter(r => seen.has(r.id) && usable(r));
  const end = rooms.filter(r => !seen.has(r.id) && usable(r));
  if (!start.length || !end.length) return;
  const fills: { r: Rect; into: number; to: number; trim: boolean; cost: number }[] = [];
  for (const b of end) for (const a of start) {
    if (a.unit !== b.unit && units[a.unit]?.kind !== 'common' && units[b.unit]?.kind !== 'common') continue;
    for (const p of a.clear) for (const q of b.clear) {
      const x = Math.min(p.u1, q.u1) - Math.max(p.u0, q.u0);
      const z = Math.min(p.v1, q.v1) - Math.max(p.v0, q.v0);
      const span = Math.max(x, z), gap = -Math.min(x, z);
      if (span < .66 || gap < .01 || gap > 5) continue;
      const mid = x > z ? Math.max(p.u0, q.u0) + span / 2 : Math.max(p.v0, q.v0) + span / 2;
      const half = Math.min(.5, span / 2);
      const r = x > z ?
        R(mid - half, Math.min(p.v1, q.v1) - .07, mid + half, Math.max(p.v0, q.v0) + .07) :
        R(Math.min(p.u1, q.u1) - .07, mid - half, Math.max(p.u0, q.u0) + .07, mid + half);
      if (m.areaIn(r, VOID) < .01) continue;
      const lane = x > z ? R(mid - .315, r.v0, mid + .315, r.v1) : R(r.u0, mid - .315, r.u1, mid + .315);
      if (Math.abs(area(clipRect(polygon, lane))) < rarea(lane) - .001) continue;
      const edge = m.areaIn(r, old[b.id]);
      if (m.areaIn(r) - m.areaIn(r, old[a.id]) - edge > .001) continue;
      const cost = gap + (isWet(a.type) || isWet(b.type) ? 2 : 0) + (isHall(a.type) ? 0 : .5);
      const trim = a.unit === b.unit && b.area > 2.5 && edge <= .2;
      fills.push({ r, into: old[a.id], to: b.id, trim, cost });
    }
  }
  if (!fills.length) return;
  const result = m.clone(), covered = new Set<number>();
  for (const f of fills.sort((a, b) => a.cost - b.cost)) {
    if (covered.has(f.to)) continue;
    result.paint(f.r, f.into, id => id === VOID || f.trim && id === old[f.to]);
    covered.add(f.to);
  }
  return result;
}

/** Check the doors in the finished replacement, not construction-time
 * room links. No former route can disappear in exchange for a new one. */
export function improved(l: Layout, previous: Set<number>, lc: LC) {
  const seen = new Set<number>();
  if (l.level === 0) {
    for (const d of l.doors) if (d.win && d.role !== 'balcony') seen.add(Math.max(d.a, d.b));
  } else for (const r of l.rooms) if (r.type === 'stairs' && lc.cores[r.core]?.c.from < l.level) seen.add(r.id);
  for (const i of seen) for (const k of l.rooms[i].doors) {
    const d = l.doors[k], other = d.a === i ? d.b : d.a;
    if (other >= 0) seen.add(other);
  }
  return seen.size > previous.size && [...previous].every(i => seen.has(i));
}
