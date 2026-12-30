// Finds a stretch of kerb where an incident can be played: straight street, free kerb, open pavement, no school in earshot.
import type { V3Like, Vehicle } from '../../../core/types';
import type { Game } from '../../game';
import type { P3 } from '../../types';
import { wrapAngle } from '../../../core/math';
import { standingMark } from '../../script';
import { Path, d2, floorAt } from '../../util';

export interface Site {
  lane: number; /** metres along the lane */ s: number; yaw: number;
  /** metres right of the lane centre where the pavement starts */ kerb: number; width: number;
  /** on the pavement, a step behind the kerb */ stand: P3; /** middle of a car parked at the kerb */ berth: P3;
}
export interface SiteOpt {
  min?: number; max?: number; /** clear metres of the same lane behind and in front of the place */ before?: number; after?: number;
  /** metres of kerb without parked cars, to both sides */ free?: number;
  /** prefer places further along the lane than this person */ ahead?: V3Like; /** nobody may see the place */ hidden?: boolean; /** metres before the place from which a motorcycle comes; its whole line has to be free of standing cars */ ride?: number;
}
export const SCHOOL = ['school', 'kindergarten'];
/** the start of a theft never lies within earshot of a school */
export const awayFromSchools = (g: Game, p: V3Like, r = 130) => !g.pois?.near?.(p, r, SCHOOL).length;

const right = (p: V3Like, yaw: number, r: number): P3 => [p[0] - Math.cos(yaw) * r, p[1], p[2] + Math.sin(yaw) * r];
/** the step up from the road, looked for from the lane outwards */
export function kerbAt(g: Game, p: V3Like, yaw: number, width: number): number {
  const w = g.ctx.world, h = (r: number) => { const q = right(p, yaw, r); return w?.groundY(q[0], q[2]) ?? 0; };
  for (let r = width / 2 - .4; r < width / 2 + 4.4; r += .1) if (h(r + .15) - h(r) > .065) return r + .1;
  return width / 2 + .35;
}
/** parked or standing vehicles near a point */
export function occupied(g: Game, p: V3Like, r: number): boolean {
  const P: any = (g.ctx.vehicles as any)?.parking;
  if (P?.near) for (const i of P.near(p, r + 3, [])) if (P.occupied(i) && Math.hypot(P.pos[i * 3] - p[0], P.pos[i * 3 + 2] - p[2]) < r + 2.1) return true;
  for (const v of g.ctx.ents.near(p, r + 3, 'vehicle')) if (d2(v.pos, p) < r + 2.1) return true;
  return false;
}
function clearKerb(g: Game, at: (ds: number) => P3, half: number) { for (let ds = -half; ds <= half; ds += 3) if (occupied(g, at(ds), .4)) return false; return true; }

/** a vehicle on the line of a ride */
export function blocked(g: Game, path: Path, which: (v: Vehicle) => boolean = () => true, upTo = path.len): boolean {
  for (let x = 3; x < upTo; x += 3) { const p = path.at(x); for (const v of g.ctx.ents.near(p, 4.4, 'vehicle')) if (d2(v.pos, p) < 2.1 && which(v as unknown as Vehicle)) return true; }
  return false;
}
/** scores of all places in reach, best first; expensive tests run on the front runners only */
export function findSite(g: Game, p: V3Like, o: SiteOpt = {}): Site | null {
  const n: any = g.ctx.nav, G = n?.graph;
  if (!G || !n.pose) return null;
  const min = o.min ?? 0, max = o.max ?? 60, before = o.before ?? 44, after = o.after ?? 26, free = o.free ?? 9;
  const bad = 1 | 2 | 4 | 8 | 256 | 16384 | 32768; // bridge tunnel ring bus private edge aisle
  const L: { l: number; s: number; yaw: number; pos: P3; k: number }[] = [];
  for (const l of G.around(p[0], p[2], max + 12)) {
    if (G.kind[l] || G.level[l] || G.flags[l] & bad || G.right?.[l] >= 0 || G.len[l] < before + after) continue;
    for (let s = before; s <= G.len[l] - after; s += 5) {
      const q = n.pose(l, s, 0), d = d2(q.pos, p);
      if (d < min || d > max || p[1] && Math.abs(q.pos[1] - p[1]) > 5) continue;
      let bend = 0;
      for (const t of [s - before, s - before / 2, s + after]) bend = Math.max(bend, Math.abs(wrapAngle(n.pose(l, t, 0).yaw - q.yaw)));
      if (bend > .16) continue;
      let k = d * .35 + bend * 60;
      if (o.ahead) { const f = (p[0] - q.pos[0]) * Math.sin(q.yaw) + (p[2] - q.pos[2]) * Math.cos(q.yaw), r = -(p[0] - q.pos[0]) * Math.cos(q.yaw) + (p[2] - q.pos[2]) * Math.sin(q.yaw); k += f < 0 ? 26 : 0; k += r < 0 ? 9 : 0; }
      L.push({ l, s, yaw: q.yaw, pos: [q.pos[0], q.pos[1], q.pos[2]], k });
    }
  }
  L.sort((a, b) => a.k - b.k);
  for (const c of L.slice(0, 40)) {
    if (o.hidden && g.inView(c.pos, 70)) continue;
    if (!awayFromSchools(g, c.pos)) continue;
    const width = G.w[c.l], kerb = kerbAt(g, c.pos, c.yaw, width), at = (ds: number, r: number): P3 => { const q = n.pose(c.l, c.s + ds, r); return [q.pos[0], q.pos[1], q.pos[2]]; };
    if (!clearKerb(g, ds => at(ds, kerb - 1), free)) continue;
    const stand = at(0, kerb + .42); stand[1] = floorAt(g.ctx, stand[0], stand[2], c.pos[1] + 1);
    if (g.ctx.buildings?.at?.(stand[0], stand[2])) continue;
    const m = standingMark(g.ctx, stand); if (d2(m, stand) > .5) continue;
    const berth = at(0, kerb - 1.12); berth[1] = floorAt(g.ctx, berth[0], berth[2], c.pos[1] + 1);
    const site: Site = { lane: c.l, s: c.s, yaw: c.yaw, kerb, width, stand: [m[0], m[1], m[2]], berth };
    if (o.ride && blocked(g, pass(g, site, Math.min(o.ride, c.s - 1), after).path, v => Math.hypot(v.vel?.[0] ?? 0, v.vel?.[2] ?? 0) < .5)) continue;
    return site;
  }
  return null;
}
/** a point of the site: f metres along the street, r metres to the pavement side of the kerb */
export function off(g: Game, k: Site, f: number, r: number): P3 { const q = (g.ctx.nav as any).pose(k.lane, k.s + f, k.kerb + r), p: P3 = [q.pos[0], q.pos[1], q.pos[2]]; p[1] = floorAt(g.ctx, p[0], p[2], p[1] + 1); return p; }
/** where a borrowed bike waits: on the edge of the pavement, never on the line of the ride, clear of trees and posts */
export function bikeBay(g: Game, k: Site, line: Path): P3 {
  let best = off(g, k, -7, .6), top = -1;
  for (const f of [-7, -8.5, 6.5, 8, -10, 10, -5.5, 5]) for (const r of [.6, .8]) {
    const p = off(g, k, f, r); let room = Infinity; for (let x = 0; x < line.len; x += .5) room = Math.min(room, d2(line.at(x), p));
    const free = [-.8, 0, .8].every(d => { const q = off(g, k, f + d, r); return Math.abs(q[1] - p[1]) < .12 && d2(standingMark(g.ctx, q), q) < .05; }) && !occupied(g, p, .3) && !g.ctx.buildings?.at?.(p[0], p[2]);
    if (free && room > 1.1) return p; if (room + (free ? 9 : 0) > top) { top = room + (free ? 9 : 0); best = p; }
  }
  return best;
}
/** line of the motorcycle: down the lane, close to the kerb at the place, back into the lane */
export function pass(g: Game, k: Site, before: number, after: number, gap = .62): { path: Path; at: number } {
  const n: any = g.ctx.nav, pts: P3[] = [], lane = Math.min(k.width / 2 - 1, .7); let at = 0;
  for (let ds = -before; ds <= after; ds += 1.5) {
    const a = Math.abs(ds + .5), t = Math.max(0, Math.min(1, (a - 3) / 15)), e = t * t * (3 - 2 * t), q = n.pose(k.lane, k.s + ds, (k.kerb - gap) * (1 - e) + lane * e);
    pts.push([q.pos[0], floorAt(g.ctx, q.pos[0], q.pos[2], q.pos[1] + 1), q.pos[2]]);
  }
  const path = new Path(pts); at = path.near(k.stand).s;
  return { path, at };
}
