// Measures of "La Garza Dorada", an invented gaming hall. f = metres into the hall, r = metres to the right of somebody who comes in, h = height.
import type { Block, HallLamp, V } from './mesh';

export const HALL = { deep: 16, half: 7, high: 7.2, gallery: 3.6, edge: 13.2, gap: 1.3, foot: 7.4, steps: 20 };
export const RISE = HALL.gallery / HALL.steps, TREAD = (HALL.edge - HALL.foot) / (HALL.steps - 1);
/** hall measures → metres of the model: the hall always looks along +z, where right is −x */
export const at = (f: number, r: number, h = 0): V => [-r, h, f];
/** steps on a place of the stairs, 0 = still on the floor of the hall, 20 = on the gallery */
const stepAt = (f: number) => Math.max(0, Math.min(HALL.steps, Math.floor((f - HALL.foot) / TREAD + 1e-6) + 1));
/** the floor under a place: hall, the tread of the stairs there, gallery */
export const levelAt = (f: number, r: number, h = 9): number => {
  if (h > HALL.gallery - .6 && f > HALL.edge - .02) return HALL.gallery;
  return Math.abs(r) > HALL.gap + .06 || f > HALL.edge ? 0 : stepAt(f) * RISE;
};
const STAND = .185;
/** where somebody who looks down the stairs stands on the tread nearest to `f`: heels and toes both on it */
export const treadAt = (f: number): number => HALL.foot + TREAD * Math.max(0, Math.min(HALL.steps - 2, Math.round((f - HALL.foot - STAND) / TREAD))) + STAND;
export interface Machine { f: number; r: number; /** where its screen looks: +1 to the right, −1 to the left */ to: 1 | -1; stool: boolean }
const PITCH = .74;
/** the one somebody took apart */
export const OPEN = { f: 6.5, r: -6.3 };
export const MACHINES: Machine[] = [
  ...Array.from({ length: 15 }, (_, i) => ({ f: 1.32 + PITCH * i, r: -6.62, to: 1 as const, stool: i < 9 })).filter(m => Math.abs(m.f - OPEN.f) > .3),
  ...Array.from({ length: 5 }, (_, i) => ({ f: 5.3 + PITCH * i, r: 6.62, to: -1 as const, stool: true })),
  ...[-1, 1].flatMap(s => [-1, 1].flatMap(t => Array.from({ length: 6 }, (_, i) => ({ f: 8.37 + PITCH * i, r: s * 4.6 + t * .345, to: t as 1 | -1, stool: t !== s })))),
];
export const ROULETTE = [{ f: 4.5, r: -3 }, { f: 4.5, r: 3 }], CARDS = [{ f: 1.9, r: -3.3 }, { f: 1.9, r: 3.3 }];
export const CAGE = { f0: 9, f1: 11.5, r: 5.98 }, BAR = { f0: 1.5, f1: 4.5, r: 5.55 };
export const PLINTH = .1;

/** a box from measures: f from–to, r from–to, h from–to */
const B = (f0: number, f1: number, r0: number, r1: number, h0: number, h1: number): Block => [-(r0 + r1) / 2, (h0 + h1) / 2, (f0 + f1) / 2, Math.abs(r1 - r0) / 2, (h1 - h0) / 2, (f1 - f0) / 2];
const { deep, half, high, gallery, edge, gap, foot } = HALL;
/** what stands in the way of people */
export const SOLID: Block[] = [
  // shell
  B(-.4, 0, -half - .4, half + .4, -.3, high + .3), B(deep, deep + .4, -half - .4, half + .4, -.3, high + .3), B(-.4, deep + .4, -half - .4, -half, -.3, high + .3), B(-.4, deep + .4, half, half + .4, -.3, high + .3), B(-.4, deep + .4, -half - .4, half + .4, high, high + .4),
  // gallery with its rail
  B(edge, deep, -half, half, gallery - .3, gallery - .02), B(edge - .02, edge + .08, -half, -gap, gallery, gallery + 1.05), B(edge - .02, edge + .08, gap, half, gallery, gallery + 1.05),
  // under the stairs, in steps that stay below the slope; the wall beside the upper part
  ...Array.from({ length: 9 }, (_, i) => B(foot + .9 + i * .54, edge, -gap - .06, gap + .06, i ? .335 * i + .12 : 0, .335 * (i + 1) + .12)),
  ...[-1, 1].flatMap(s => Array.from({ length: 8 }, (_, i) => { const f0 = foot + i * (edge - foot) / 8, f1 = f0 + (edge - foot) / 8, y = (f1 - foot) / TREAD * RISE; return B(f0, f1, s * (gap + .02), s * (gap + .1), 0, y + 1); })),
  // columns
  ...[-1, 1].flatMap(s => [1.62, 4.6].map(r => B(edge + .02, edge + .34, s * r - .16, s * r + .16, 0, gallery - .3))),
  // rows of machines
  B(.95, 6.05, -half, -6.29, 0, 1.86), B(6.95, 12.05, -half, -6.29, 0, 1.86), B(4.92, 8.66, 6.29, half, 0, 1.86), ...[-1, 1].map(s => B(8, 12.44, s * 4.6 - .68, s * 4.6 + .68, 0, 1.86)),
  B(OPEN.f - .33, OPEN.f + .33, OPEN.r - .33, OPEN.r + .33, 0, 1.76),
  // tables
  ...ROULETTE.map(t => B(t.f - 1.27, t.f + 1.27, t.r - .64, t.r + .64, 0, 1)), ...CARDS.map(t => B(t.f - 1.05, t.f + 1.05, t.r - .62, t.r + .62, 0, .95)),
  // cashier and bar
  B(CAGE.f0, CAGE.f1, CAGE.r, CAGE.r + .42, 0, 2.6), B(CAGE.f0 - .06, CAGE.f0 + .06, CAGE.r, half, 0, 2.6), B(CAGE.f1 - .06, CAGE.f1 + .06, CAGE.r, half, 0, 2.6),
  B(BAR.f0, BAR.f1, BAR.r, BAR.r + .5, 0, 1.12), B(BAR.f0 - .02, BAR.f1 + .02, 6.62, half, 0, 2.6),
];
export const STOOLS: { f: number; r: number }[] = [...MACHINES.filter(m => m.stool).map(m => ({ f: m.f, r: m.r + m.to * .74 })), ...[1.95, 2.65, 3.35, 4.05].map(f => ({ f, r: BAR.r - .42 }))];

/** for collision only */
export const SMALL_THINGS: Block[] = [
  // the treads themselves: feet stand on the marble, not on a slope over it
  ...Array.from({ length: HALL.steps - 1 }, (_, i) => B(foot + TREAD * i, edge, -gap - .06, gap + .06, RISE * i - (i ? .02 : 0), RISE * (i + 1))),
  ...STOOLS.map(s => B(s.f - .16, s.f + .16, s.r - .16, s.r + .16, 0, .69))];

/** what throws the shadows of the baked light */
const low = (b: Block, top: number): Block => b[1] + b[4] <= top ? b : [b[0], (b[1] - b[4] + top) / 2, b[2], b[3], (top - b[1] + b[4]) / 2, b[5]];
export const SHADE: Block[] = SOLID.filter((_, i) => i === 5 || i > 7 && i < 17 || i > 36).map((b, i, a) => i < a.length - 5 || i === a.length - 2 ? b : low(b, i < a.length - 2 ? 1 : 2.4)).map(b => [b[0], b[1] - .02, b[2], Math.max(.02, b[3] - .05), Math.max(.02, b[4] - .02), Math.max(.02, b[5] - .05)] as Block);

const GOLD: V = [1, .72, .38], WARM: V = [1, .78, .5];
export const CROWN = { f: 8.9, r: 0, h: 5.75 }, SMALL = [{ f: 4.5, r: -3.7, h: 5.35 }, { f: 4.5, r: 3.7, h: 5.35 }, { f: 10.4, r: -4.6, h: 5.2 }, { f: 10.4, r: 4.6, h: 5.2 }];
export const LAMPS: HallLamp[] = [
  { p: at(CROWN.f, 0, CROWN.h - .1), cd: 420, up: .3, c: GOLD, range: 13, radius: .5, shadow: true },
  ...SMALL.map(s => ({ p: at(s.f, s.r, s.h), cd: 72, up: .3, c: GOLD, range: 8, radius: .25, shadow: true })),
  ...[...ROULETTE, ...CARDS].map(t => ({ p: at(t.f, t.r, 7.05), cd: 3600, c: WARM, range: 9, cone: [.13, .27] as [number, number], radius: .08, shadow: true })),
  // over the gallery and on the stairs
  { p: at(14.3, 0, 7), cd: 210, c: WARM, range: 5, cone: [.35, .8], radius: .1, shadow: true }, { p: at(14.6, -4.6, 6.3), cd: 16, c: GOLD, range: 5, radius: .1 }, { p: at(14.6, 4.6, 6.3), cd: 16, c: GOLD, range: 5, radius: .1 },
  // below the gallery
  ...[-4.6, -2.6, 2.6, 4.6].map(r => ({ p: at(14.7, r, 3.2), cd: 22, c: WARM, range: 4.5, radius: .05 })),
  // bar and cashier
  { p: at(3, 6.3, 2.35), cd: 42, c: GOLD, range: 4, radius: .1 }, { p: at(10.25, 6.6, 2.4), cd: 36, c: WARM, range: 3.6, radius: .1 },
];
/** what the walls give back, dimmer at the edges of the hall and under the gallery */
export function bounce(x: number, y: number, z: number, n: V | null): number { const under = z > edge && y < gallery - .2, e = Math.max(0, 1 - Math.hypot(x / 6.6, (z - 7.8) / 9)); let v = (under ? 1.4 : 1 + 7.5 * e * e) * (y > 3 ? Math.max(.3, 1 - (y - 3) * .2) : 1); if (n) v *= .82 + .18 * n[1] * (y > 4 ? -1 : 1); return v; }
