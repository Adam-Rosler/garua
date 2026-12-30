// Tile grid shared by the main thread and the workers (docs/ARCHITECTURE.md §2).
export const TILE = 128, TX0 = -29, TX1 = 28, TZ0 = -21, TZ1 = 20, NTX = TX1 - TX0 + 1, NTZ = TZ1 - TZ0 + 1, NT = NTX * NTZ;
export const tileOf = (v: number) => Math.floor(v / TILE);
/** dense index of a ground tile, -1 outside the built rectangle */
export const tidx = (tx: number, tz: number) => tx < TX0 || tx > TX1 || tz < TZ0 || tz > TZ1 ? -1 : (tz - TZ0) * NTX + (tx - TX0);
export const tidxAt = (x: number, z: number) => tidx(Math.floor(x / TILE), Math.floor(z / TILE));
export const tname = (tx: number, tz: number) => `${tx}_${tz}`;
/** surface ids (docs/specs/ground.md) */
export const S = { asphalt: 1, asphalt_worn: 2, concrete_road: 3, sidewalk: 4, sidewalk_pavers: 5, kerb: 6, kerb_yellow: 7, grass_verge: 8, grass_park: 9, path_pavers: 10, plaza_stone: 11, soil: 12, sand: 13, pebbles: 14, cliff_rock: 15, cliff_vegetation: 16, bike_lane: 17, median_planted: 18, pitch_grass: 19, court_hard: 20, playground_rubber: 21, parking: 22, lot_paved: 23, lot_garden: 24, huaca_adobe: 25, pool: 26, fountain_water: 27, wood_deck: 28, tactile: 29, steps: 30, retaining_wall: 31, seabed: 32, flowerbed: 33, gravel: 34, paint_white: 40, paint_yellow: 41 } as const;
export const isRoad = (s: number) => s === 1 || s === 2 || s === 3 || s === 17 || s === 22;
export const isWalk = (s: number) => s === 4 || s === 5 || s === 10 || s === 11 || s === 29;
export const isSoft = (s: number) => s === 8 || s === 9 || s === 12 || s === 16 || s === 18 || s === 19 || s === 24 || s === 33;
/** surfaces that sit one kerb (0.15 m) above the road level of height.gbin */
export const isRaised = (s: number) => !(s === 0 || s === 1 || s === 2 || s === 3 || s === 17 || s === 13 || s === 14 || s === 15 || s === 16 || s === 32 || s === 26 || s === 27 || s === 31);
/** cheap value noise, same on every thread */
export function h2(x: number, z: number): number { let h = Math.imul(x | 0, 0x27d4eb2d) ^ Math.imul(z | 0, 0x165667b1); h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d); h = Math.imul(h ^ (h >>> 12), 0x297a2d39); return ((h ^ (h >>> 15)) >>> 0) / 4294967296; }
export function vnoise(x: number, z: number): number { const ix = Math.floor(x), iz = Math.floor(z); let fx = x - ix, fz = z - iz; fx = fx * fx * (3 - 2 * fx); fz = fz * fz * (3 - 2 * fz); const a = h2(ix, iz), b = h2(ix + 1, iz), c = h2(ix, iz + 1), d = h2(ix + 1, iz + 1); return a + (b - a) * fx + (c - a) * fz + (a - b - c + d) * fx * fz; }
export const fbm2 = (x: number, z: number) => vnoise(x, z) * .55 + vnoise(x * 2.03 + 17.1, z * 2.03 - 9.2) * .28 + vnoise(x * 4.1 - 3.7, z * 4.1 + 21.4) * .17;
