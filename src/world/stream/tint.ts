import { NTX, NTZ, S, TILE } from './grid';
/** What the ground tells the tone pass and how a measured colour becomes a factor on a texture (used by the workers, the far ground and the palette).
 *  Materials of the ground are variants "g:<name>" with HEAD times the base colour, so that a vertex colour (0 … 1, squared by the shader) can also make them brighter. */
/** every texture of the ground: palette.ts makes "g:<name>" for the ground and "p:<name>" for loose pieces of it (same colours, not touched by the tone pass, texture fixed to the piece) */
export const GROUND_NAMES = ['asphalt_worn', 'asphalt_patched', 'asphalt_cracked', 'concrete_road', 'sidewalk_slab', 'sidewalk_slab_old', 'sidewalk_scored', 'pavers_grey', 'pavers_red', 'pavers_herringbone', 'plaza_granite', 'kerb_concrete', 'kerb_yellow', 'tactile_yellow', 'soil', 'sand', 'pebbles', 'w:cliff_rock', 'w:cliff_dirt', 'bike_lane', 'turf_synthetic', 'court_green', 'rubber_playground', 'parking_asphalt', 'lot_concrete', 'adobe_plaster', 'pool_tile', 'wood_deck', 'concrete_smooth', 'concrete_weathered', 'mulch', 'gravel', 'grass_lawn', 'grass_wild'];
export const HEAD = 1.6; export const HB = 255 / Math.sqrt(HEAD);
/** shading id 13 = "ground": lit like any surface, coloured by the tone pass. The kind of ground is written into the byte for the visible sky (250 … 254, as good as open sky) */
export const SH_GROUND = 13, CODE = { road: 254, walk: 253, rock: 252, lawn: 251, bare: 250, none: 255 } as const;
export function codeOf(s: number, ny: number): number { switch (s) {
  case S.asphalt: case S.asphalt_worn: case S.concrete_road: case S.parking: case S.bike_lane: return CODE.road;
  case S.sidewalk: case S.sidewalk_pavers: case S.kerb: case S.kerb_yellow: case S.path_pavers: case S.plaza_stone: case S.lot_paved: case S.tactile: case S.steps: return CODE.walk;
  case S.cliff_rock: return CODE.rock; case S.cliff_vegetation: return ny > .93 ? CODE.lawn : CODE.rock; case S.soil: return ny < .80 ? CODE.rock : CODE.bare;
  case S.grass_verge: case S.grass_park: case S.median_planted: case S.lot_garden: return CODE.lawn; case S.sand: case S.pebbles: case S.gravel: case S.seabed: case S.flowerbed: return CODE.bare; } return CODE.none; }
/** mean colour of every ground texture (linear), from the manifest of the texture library */
export const MEAN: Record<string, number[]> = {}; export function setMeans(m: Record<string, number[]>) { Object.assign(MEAN, m); }
const lin = new Float32Array(64); for (let i = 0; i < 64; i++) { const c = i / 63; lin[i] = c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4; }
/** RGB565 (sRGB) → linear */
export function unpack565(v: number, o: number[]) { const r = v >> 11, g = v >> 5 & 63, b = v & 31; o[0] = lin[(r * 63 / 31 + .5) | 0]; o[1] = lin[g]; o[2] = lin[(b * 63 / 31 + .5) | 0]; return o; }
/** brightness of the usual pavement in the measured colours (soft shade included) */
const USUAL = .19; const T3 = [0, 0, 0];
/** paved surfaces take the measured colour, painted and natural ones keep their own */
export const tintable = (s: number) => s === S.sidewalk || s === S.sidewalk_pavers || s === S.path_pavers || s === S.plaza_stone || s === S.kerb || s === S.lot_paved || s === S.steps || s === S.concrete_road || s === S.asphalt || s === S.asphalt_worn || s === S.parking || s === S.bike_lane || s === S.retaining_wall || s === S.court_hard || s === S.playground_rubber || s === S.gravel;
/** The aerial photo exaggerates coloured paving. Measured on every solved photograph of the city (42 pairs of photo and paving, 2011-2024, same ground in both): where the stored colour has red 1.4 to 3.6 times green, eye level and
 *  drone photos show 1.1 to 1.25 and blue at .85 to .95 of green; grey paving agrees. Same brightness, hue kept, greys (red below 1.06 times green) stay as they are. */
export function eyeLevel(c: number[]) {
  const g = Math.max(.004, c[1]), r = c[0] / g, b = c[2] / g; if (r <= 1.06) return;
  const L = c[0] * .2126 + c[1] * .7152 + c[2] * .0722, w = Math.min(1, (r - 1.06) / .12);
  const R = Math.min(1.22, 1.06 * (r / 1.06) ** .4), B = b + (.88 * (Math.max(.1, b) / .88) ** .15 - b) * w, q = L / (R * .2126 + .7152 + B * .0722); c[0] = R * q; c[1] = q; c[2] = B * q;
}
/** vertex colour (bytes for a "g:" material) of a face with the measured colour v on the texture `name`; v = 0: the texture as it is */
export function tintOf(name: string, s: number, v: number, o: number[]): number[] {
  const M = MEAN[name];
  if (!v || !M || !tintable(s)) { o[0] = o[1] = o[2] = HB; return o; }
  unpack565(v, T3); if (s === S.sidewalk || s === S.sidewalk_pavers || s === S.path_pavers) eyeLevel(T3);
  // Red cycle lanes (Larco): the aerial colours lean to blue and turn pink. Worn brick red paint of the street photos, only the brightness is measured
  if (s === S.bike_lane && T3[0] > 1.15 * T3[1] && T3[0] > .7 * T3[2]) { const l = Math.min(.15, T3[0] * .2126 + T3[1] * .7152 + T3[2] * .0722) / .469; T3[0] = l; T3[1] = l * .33; T3[2] = l * .28; }
  // The aerial survey sometimes assigns the colour of synthetic turf or
  // water to a concrete apron. Reject only strong cyan casts on this
  // material. Painted courts, pools and turf use their own surface types.
  const green = T3[1], blue = T3[2];
  if (s === S.lot_paved && name === 'lot_concrete' &&
      Math.min(green,blue) > 2.7*T3[0] && Math.abs(green-blue) < .24*Math.max(green,blue)) {
    o[0] = o[1] = o[2] = HB;
    return o;
  }
  const L = Math.max(.012, T3[0] * .2126 + T3[1] * .7152 + T3[2] * .0722);
  const lm = M[0] * .2126 + M[1] * .7152 + M[2] * .0722;
  const road = s === S.asphalt || s === S.asphalt_worn || s === S.parking || s === S.bike_lane;
  const k = Math.max(.6, Math.min(1.5, (L / (road ? .125 : USUAL)) ** .55));
  for (let i = 0; i < 3; i++) {
    const c = Math.max(.55, Math.min(1.7, (T3[i] / L) / (M[i] / lm)));
    o[i] = Math.min(255, 255 * Math.sqrt(k * c / HEAD));
  }
  return o;
}
/** texture of a paved face by its measured colour: reddish clay or concrete pavers, pale stone, grey slabs */
export function byColour(s: number, name: string, v: number, h: number): string { if (v && s === S.bike_lane) return 'asphalt_worn'; /* a measured colour on the green lane texture turns purple: painted lanes are paint on asphalt */ if (!v || !(s === S.sidewalk || s === S.sidewalk_pavers || s === S.path_pavers || s === S.plaza_stone)) return name; unpack565(v, T3); const L = T3[0] * .2126 + T3[1] * .7152 + T3[2] * .0722, red = T3[0] / Math.max(.004, T3[2]), warm = T3[0] / Math.max(.004, T3[1]); if (red > 2.0 && warm > 1.28) return h < .5 ? 'pavers_red' : 'pavers_herringbone'; if (s === S.sidewalk) return name; if (name.startsWith('pavers_red') || name === 'pavers_herringbone') return 'pavers_grey'; if (L > .33 && red < 1.5) return 'plaza_granite'; return name; }
/** measured numbers of the ground (tools/world/tones.py): cells per tile and along the whole area, 4 m */
export const TC = 32, TNX = NTX * TC, TNZ = NTZ * TC;
/** bilinear value (0 … 255) of a crop (Tone.crop: 34 × 34 × roadway, paving, ground, dry, cover); x, z in metres inside the tile; k = channel */
export function cropAt(c: Uint8Array, x: number, z: number, k: number): number { const n = TC + 2, fx = Math.min(n - 1.001, Math.max(0, x * TC / TILE + .5)), fz = Math.min(n - 1.001, Math.max(0, z * TC / TILE + .5)), i = fx | 0, j = fz | 0, u = fx - i, v = fz - j, a = (j * n + i) * 5 + k, w = n * 5; return (c[a] * (1 - u) + c[a + 5] * u) * (1 - v) + (c[a + w] * (1 - u) + c[a + w + 5] * u) * v; }
