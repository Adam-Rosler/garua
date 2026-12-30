// Chooses the room template: household rooms by unit style, shops by category, everything else by room type. Deterministic per room.
import type { RoomG } from './roomgeo'; import type { Layout } from './types'; import type { LC } from './lc'; import type { Item, Art, LampOut, Solid, Spot, Act } from './items'; import type { Box } from './bake'; import { MeshB, type Pane } from './mesh'; import { Fit, type Job } from './place'; import { Rng, hash32 } from '../../core/rng'; import { base, isShop } from './rooms'; import { home } from './fhome'; import { shopRoom, workRoom } from './fshop'; import { works } from './fceil'; import { tell } from './stories'; import { Ways, keepNumbers } from './ways';
/** off = rooms as they were before blocked ones were arranged again (tests compare both) */ export const REPAIR = { on: true };
export interface Furn { items: Item[]; /** items from here on belong to the resident's story: level.ts puts them after everything else, saved games remember items by number */ n0: number; /** where the story itself begins; between n0 and n1 stand things of a room that was arranged again */ n1: number; /** the room was arranged again: glass and mirrors it had at first, for their numbers */ panes0?: Pane[]; arts: Art[]; lamps: LampOut[]; solids: Solid[]; spots: Spot[]; acts: Act[]; boxes: Box[]; lampAt: [number, number][]; jobs: Job[]; /** built-in pieces that are gone (wreck.ts) */ dead?: Set<number>; noLamp?: (p: number[]) => boolean; build(mb: MeshB): void }
const HOME = new Set(['living', 'dining', 'family', 'kitchen', 'laundry', 'bedroom', 'master', 'kids', 'study', 'bath', 'halfbath', 'closet', 'storage', 'hall', 'foyer', 'service_bed', 'service_bath', 'studio', 'gallery', 'garage', 'patio', 'playroom', 'gymroom']);
/** the things of the room itself, without its resident's story */
function arrange(g: RoomG, L: Layout, lc: LC, strict: boolean): { f: Fit; ways: Ways | null } {
  const f = new Fit(g, L, lc, new Rng(hash32(L.seed, g.id, 77, g.room.type.length))), t = base(g.room.type), U = g.unit;
  const ways = f.doorPts.length > 1 ? new Ways(f) : null; if (strict) { f.strict = ways; f.airy = new Ways(f, false, true); }
  if (HOME.has(t) && !isShop(g.room.type)) { const types = new Set<string>(); for (const i of U?.rooms ?? []) types.add(base(L.rooms[i].type)); home(f, t, types); } else if (isShop(g.room.type)) shopRoom(f, g.room.type); else workRoom(f, g.room.type); if (!HOME.has(t) || isShop(g.room.type) || t === 'garage') works(f);
  return { f, ways };
}
export function furnish(g: RoomG, _all: RoomG[], L: Layout, lc: LC): Furn {
  let { f, ways } = arrange(g, L, lc, false); const t = base(g.room.type), U = g.unit;
  // Nobody gets from one door to another any more: arrange the room once more, this time with an eye on every way.
  // All other rooms stay exactly as they are.
  // (a coarse look first, and only if that finds something an exact one)
  let cut = REPAIR.on && ways ? ways.cut() : 0, own = -1, panes0: Pane[] | undefined; const real = cut ? new Ways(f, true).cut() : 0; if (!real) cut = 0;
  if (cut) { const was = f.items, again = arrange(g, L, lc, true); if (again.ways!.cut() < cut || new Ways(again.f, true).cut() < real) { const jobs = f.jobs; f = again.f; ways = again.ways; keepNumbers(f, was); own = was.length; const mb = new MeshB(); mb.panes = panes0 = []; for (const j of jobs) j(mb); } }
  // Quick travel and stand-in staff need a clear, furnished position, not the door sill.
  // Do this last so the point avoids both furniture and reserved door swings.
  const homeEntry = U?.kind === 'flat' && (g.room.doors.includes(U.entry) || /^(living|studio)$/.test(t));
  const shopEntry = (isShop(g.room.type) || /^(lobby|reception|waiting|exhibition|nave)$/.test(t)) &&
    !f.spots.some(s => s.role === 'clerk');
  if ((homeEntry || shopEntry) && !f.spots.some(s => s.type === 'stand')) {
    const d = U && L.doors[U.entry], x = d ? d.ax ? d.c : d.pos : (g.bb.u0 + g.bb.u1) / 2;
    const z = d ? d.ax ? d.pos : d.c : (g.bb.v0 + g.bb.v1) / 2;
    const q = f.spot(.64, .64, 1.82, { walk: false, standing: true, score: (u, v) => -Math.abs(1.6 - Math.hypot(u - x, v - z)) });
    if (q) f.spots.push({ type: 'stand', room: g.id, p: [q.u, 0, q.v],
      yaw: homeEntry ? Math.atan2(q.u - x, q.v - z) : Math.atan2(x - q.u, z - q.v) });
  }
  const n1 = f.items.length, n0 = own < 0 ? n1 : own, j0 = f.jobs.length; if (HOME.has(t) && !isShop(g.room.type)) tell(f, L, t, ways?.cut() ? new Ways(f, true) : ways); // where the coarse look sees a way closed already, it cannot tell whether a new thing closes it
  return { n0, n1, panes0, items: f.items, arts: f.arts, lamps: f.lamps, solids: f.solids, spots: f.spots, acts: f.acts, boxes: f.boxes, lampAt: f.lampAt, jobs: f.jobs, build(mb) { const P = mb.panes; f.jobs.forEach((j, i) => { if (i === j0) mb.panes = null; if (this.dead?.has(i)) return; mb.lit = 2 + i; j(mb); mb.bake = 0; mb.emis = 0; mb.ao = 1; }); mb.panes = P; mb.lit = 0; } }; }
