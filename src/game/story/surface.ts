/** What the player sees, where the collision shapes say something else.
 * A blanket and cushions are thicker than the box somebody lies on, and the
 * tanks, vents and air conditioners on the roofs have no collision at all. */
import type { Scr } from '../script';
import type { P3 } from '../types';
import type { Body } from '../cast';
import { LAYER } from '../../core/types';
import { ahead, d3 } from '../util';

type Box = { u: number; v: number; hw: number; hd: number; yaw: number };
export interface RoomFloor { y: number; yaw: number; /** the middle of the room */ mid: P3; /** a circle of radius r on the floor with no furniture on it or reaching over it */ free(x: number, z: number, r: number): boolean }
/** The floor of the room around a point with the furniture that stands on it.
 * Reads the plan: the furniture itself is only solid near the player. */
export function roomFloor(m: Scr, bldg: string, level: number, near: ArrayLike<number>): RoomFloor | null {
  const I: any = m.ctx.interiors, id = (q: any) => typeof q?.room === 'object' && q.room ? q.room.id : q?.room;
  try {
    const home = id(I?.at?.(near)), R = I?.roomRT?.(bldg, level, home), L = R?.L, O = L?.origin, f = L?.o?.f; if (!O || !f) return null;
    const boxes: Box[] = [
      ...R.o.solids.filter((q: any) => q.c[1] + q.h[1] > .06 && q.c[1] - q.h[1] < 1.9).map((q: any) => ({ u: q.c[0], v: q.c[2], hw: q.h[0], hd: q.h[2], yaw: q.yaw })),
      ...R.o.items.filter((q: any) => q.k !== 'w' && !q.off && q.p[1] < 1.2).map((q: any) => ({ u: q.p[0], v: q.p[2], hw: q.hw ?? .1, hd: q.hd ?? .1, yaw: q.yaw ?? 0 })),
    ];
    const free = (x: number, z: number, h: number) => {
      for (const [a, b] of [[0, 0], [h, 0], [-h, 0], [0, h], [0, -h]]) if (id(I.at([x + a, O[1] + .1, z + b])) !== home) return false;
      const dx = x - O[0], dz = z - O[2], u = dx * f.c - dz * f.s, v = dx * f.s + dz * f.c;
      return !boxes.some(q => { const s = Math.sin(q.yaw), c = Math.cos(q.yaw), a = u - q.u, b = v - q.v; return Math.hypot(Math.max(0, Math.abs(a * c - b * s) - q.hw), Math.max(0, Math.abs(a * s + b * c) - q.hd)) < h; });
    };
    const bb = R.o.bb, mid = L.w((bb.u0 + bb.u1) / 2, 0, (bb.v0 + bb.v1) / 2) as P3;
    return { y: O[1], yaw: f.r, mid, free };
  } catch (e) { console.warn('[game] room floor', bldg, level, e); return null; }
}
/** points around a place, the nearest first */
function* around(p: ArrayLike<number>, reach: number, step = .12): Generator<[number, number]> {
  for (let k = 0; ; k++) { const r = step * Math.sqrt(k), a = k * 2.39996; if (r > reach) return; yield [p[0] + Math.sin(a) * r, p[2] + Math.cos(a) * r]; }
}
/** Free floor for something flat, `size` metres across, near a point: with a
 * hand's breadth around it, or it would lie under a blanket or half inside a
 * sofa. Null when there is none. */
export function floorSpot(m: Scr, bldg: string, level: number, near: ArrayLike<number>, size: number, o: { reach?: number; not?: P3[] } = {}): P3 | null {
  const F = roomFloor(m, bldg, level, near); if (!F) return null;
  for (const [x, z] of around(near, o.reach ?? 2.4)) if (!(o.not ?? []).some(q => Math.hypot(q[0] - x, q[2] - z) < .7) && F.free(x, z, size / 2 + .2)) return [x, F.y + .02, z];
  return null;
}
/** A free place `size` metres across on a desk, near a point on its top: the
 * desks of the city come with screens, cups and paper. The point itself when
 * the room is not there or everything is taken. */
export function deskSpot(m: Scr, bldg: string, level: number, near: P3, size: number, reach = .3): P3 {
  const I: any = m.ctx.interiors;
  try {
    const q = I?.at?.([near[0], near[1] + .1, near[2]])?.room, R = I?.roomRT?.(bldg, level, typeof q === 'object' && q ? q.id : q), L = R?.L, O = L?.origin, f = L?.o?.f; if (!O || !f) return near;
    const on = R.o.items.filter((i: any) => i.k === 's' && !i.off && Math.abs(O[1] + i.p[1] - near[1]) < .08);
    for (const [x, z] of around(near, reach, .02)) {
      const dx = x - O[0], dz = z - O[2], u = dx * f.c - dz * f.s, v = dx * f.s + dz * f.c;
      if (!on.some((i: any) => Math.hypot(i.p[0] - u, i.p[2] - v) < Math.hypot(i.hw ?? .1, i.hd ?? .1) + size / 2)) return [x, near[1], z];
    }
  } catch (e) { console.warn('[game] desk', bldg, level, e); }
  return near;
}
/** The free floor nearest to a mark in a furnished room, and not where somebody
 * of the scene stands already (`gap` metres apart); the mark itself while the room is not there. */
export function freeMark(m: Scr, bldg: string, level: number, mark: P3, taken: ArrayLike<number>[] = [], gap = .8): P3 {
  // In the room of the first of them. The mark can lie behind a wall.
  const room = (p: ArrayLike<number>) => roomFloor(m, bldg, level, [p[0], p[1] + .1, p[2]]), F = (taken[0] && room(taken[0])) ?? room(mark); if (!F) return mark;
  for (const [x, z] of around(mark, 2.2)) if (!taken.some(q => Math.hypot(q[0] - x, q[2] - z) < gap) && F.free(x, z, .3)) return [x, F.y, z];
  return mark;
}
/** Two people face to face, `gap` metres apart, and the others around them, all
 * on free floor of one room. `others`: metres in front of and to the right of
 * the first one, and the room each needs. The camera gets free floor behind
 * the second. Null when the room is too full. */
export function gathering(m: Scr, bldg: string, level: number, near: ArrayLike<number>, gap: number, others: [number, number, number][]): { base: P3; yaw: number; me: P3; rest: P3[] } | null {
  const F = roomFloor(m, bldg, level, near); if (!F) return null;
  for (const [x, z] of around(F.mid, 5, .3)) for (let q = 0; q < 8; q++) {
    const base: P3 = [x, F.y, z], yaw = F.yaw + q * Math.PI / 4, me = ahead(base, yaw, gap) as P3;
    if (!F.free(x, z, .42) || !F.free(me[0], me[2], .42)) continue;
    // nothing between the two, and a step of floor on the lens side
    if (![.33, .66].every(k => { const p = ahead(base, yaw, gap * k); return F.free(p[0], p[2], .3); })) continue;
    if (![.7, 1.4].every(k => { const p = ahead(me, yaw, k, .5); return F.free(p[0], p[2], .25); })) continue;
    const taken: P3[] = [base, me], rest: P3[] = [];
    for (const [f, r, w] of others) {
      const want = ahead(base, yaw, f, r); let got: P3 | null = null;
      for (const [a, b] of around(want, 2.2)) if (F.free(a, b, w) && !taken.some(t => Math.hypot(t[0] - a, t[2] - b) < .45 + w)) { got = [a, F.y, b]; break; }
      if (!got) break; rest.push(got); taken.push(got);
    }
    if (rest.length === others.length) return { base, yaw, me, rest };
  }
  return null;
}

/** The direction from somebody's head in which a lens `far` metres away sees
 * the face, nearest to the wanted one: she may stand in a corner or beside a
 * wardrobe, wherever the last thing she did has left her. */
export function openSide(m: Scr, at: ArrayLike<number>, yaw: number, far: number, h: number): number {
  const ph = m.ctx.physics, solid = LAYER.world | LAYER.dynamic | LAYER.glass, head = [at[0], at[1] + h, at[2]];
  if (!ph) return yaw;
  for (let k = 0; k < 12; k++) for (const s of k ? [1, -1] : [1]) {
    const a = yaw + s * k * .26, eye = ahead(head, a, far + .15);
    if (ph.overlap(eye, .12, solid).length) continue;
    const clear = [-.16, 0, .16].every(r => { const p = ahead(head, a, 0, r), q = ahead(eye, a, 0, r), d = d3(p, q); return !ph.raycast(p, q.map((v, i) => (v - p[i]) / d), d, solid); });
    if (clear) return a;
  }
  return yaw;
}

/** The first of some places [ahead, right] that can be reached on level floor: not over the pews. */
export function levelWalk(m: Scr, from: ArrayLike<number>, yaw: number, ways: [number, number][]): P3 {
  const ph = m.ctx.physics, to = ([f, r]: [number, number], k = 1) => ahead(from, yaw, f * k, r * k) as P3;
  // A ray, since the map of floors leaves out furniture.
  const level = (p: P3) => Math.abs((ph?.raycast([p[0], from[1] + 1.5, p[2]], [0, -1, 0], 1.9, LAYER.world)?.point[1] ?? from[1]) - from[1]) < .2;
  return to(ways.find(q => [.25, .4, .55, .7, .85, 1, 1.12].every(k => level(to(q, k)))) ?? [0, 0]);
}

/** width across and height of the roof objects that can hide a person */
const ROOF: Record<string, [number, number]> = { ac_roof: [1.9, 1.39], water_tank_black: [1.23, 1.44], water_tank_blue: [1.09, 1.2], water_tank_concrete: [2.7, 2.46], vent_turbine: [.55, .8], skylight: [1.6, .53], pergola: [4.4, 2.87], umbrella_patio: [2.93, 2.57], antenna_cell: [1.6, 6.1], ac_split: [.9, .7] };
export interface Bulk { x: number; y: number; z: number; r: number; h: number }
export function roofObjects(m: Scr, at: ArrayLike<number>, r = 12): Bulk[] {
  const out: Bulk[] = [];
  try {
    for (const b of (m.ctx.buildings as any)?.stream?.around?.(at, r) ?? []) for (const p of b.near?.m?.props ?? []) {
      const S = ROOF[p.id]; if (!S || Math.hypot(p.p[0] - at[0], p.p[2] - at[2]) > r || Math.abs(p.p[1] - at[1]) > 6) continue;
      const s = Array.isArray(p.s) ? p.s : [p.s ?? 1, p.s ?? 1, p.s ?? 1];
      out.push({ x: p.p[0], y: p.p[1], z: p.p[2], r: S[0] / 2 * Math.max(s[0], s[2]), h: S[1] * s[1] });
    }
  } catch (e) { console.warn('[game] roof objects', e); }
  return out;
}
/** is one of them between two points, or around the first? */
export function hiddenBy(L: Bulk[], a: ArrayLike<number>, b: ArrayLike<number>, room = .12): boolean {
  const dx = b[0] - a[0], dz = b[2] - a[2], n = dx * dx + dz * dz || 1;
  return L.some(o => {
    const k = Math.max(0, Math.min(1, ((o.x - a[0]) * dx + (o.z - a[2]) * dz) / n)), y = a[1] + (b[1] - a[1]) * k;
    return Math.hypot(a[0] + dx * k - o.x, a[2] + dz * k - o.z) < o.r + room && y > o.y - .3 && y < o.y + o.h + room;
  });
}
const flat = (a: ArrayLike<number>, b: ArrayLike<number>) => Math.hypot(a[0] - b[0], a[2] - b[2]);
/** Two people walk up to two marks beside the player's mark `me`, while the player comes from `from` (or stands there already). Tries who takes which mark, on which side he goes round
 *  the player and who starts first, and takes the quickest way on which nobody comes nearer than `gap` to anybody, also when one of them walks a little faster than the other. */
export function comeUp(men: ArrayLike<number>[], marks: P3[], me: P3, from: ArrayLike<number>, gap = .7): { to: P3; way: P3[]; wait: number }[] {
  const pace = 1.35, len = (a: ArrayLike<number>, w: P3[]) => w.reduce((n, q, i) => n + flat(i ? w[i - 1] : a, q), 0);
  const ways = (a: ArrayLike<number>, b: P3): P3[][] => { const x = b[0] - a[0], z = b[2] - a[2], n = Math.hypot(x, z) || 1, side = (k: number): P3 => [me[0] - z / n * k, b[1], me[2] + x / n * k]; return [[b], ...[1.25, -1.25, 1.9, -1.9].map(k => [side(k), b])]; };
  const on = (a: ArrayLike<number>, w: P3[], s: number): ArrayLike<number> => { let p = a; for (const q of w) { const d = flat(p, q); if (s < d) return [p[0] + (q[0] - p[0]) * s / d, q[1], p[2] + (q[2] - p[2]) * s / d]; s -= d; p = q; } return p; };
  let best = { cost: 1e9, near: 0, go: [] as { to: P3; way: P3[]; wait: number }[] };
  for (const to of [marks, [marks[1], marks[0]]]) for (const u of ways(men[0], to[0])) for (const v of ways(men[1], to[1])) for (const w of [[0, 0], [0, .8], [.8, 0], [0, 1.6], [1.6, 0], [0, 2.4], [2.4, 0]]) {
    const end = Math.max(len(men[0], u) / pace + w[0], len(men[1], v) / pace + w[1]); if (best.near >= gap && end >= best.cost) continue;
    let near = 9; for (const [i, j] of [[1, 1], [1.1, .94], [.94, 1.1]]) for (let t = 0; t <= end + .6 && (near >= gap || best.near < gap); t += .15) { const p = on(men[0], u, Math.max(0, t - w[0]) * pace * i), q = on(men[1], v, Math.max(0, t - w[1]) * pace * j), m = on(from, [me], t * pace); near = Math.min(near, flat(p, q), flat(p, m), flat(q, m)); }
    const cost = end + (near < gap ? 1000 + (gap - near) * 100 : 0); if (cost < best.cost) best = { cost, near, go: [{ to: to[0], way: u, wait: w[0] }, { to: to[1], way: v, wait: w[1] }] };
  }
  return best.go;
}
/** walk a way found by comeUp() */
export async function walkUp(s: Scr, b: Body, go: { to: P3; way: P3[]; wait: number }, yaw: number): Promise<void> { if (go.wait) await s.wait(go.wait); for (const q of go.way.slice(0, -1)) await s.go(b, q); await s.go(b, go.to, { yaw }); }
