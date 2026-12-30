// Collision shapes as flat float programs (decoded by tools/phys/{garua,cook}.cpp) and the physical constants of every surface.
import type { Shape, V3Like, Q4Like } from '../core/types';
import { PS } from '../core/types';

/** everything `add`, `makeShape`, `castShape`… accept: the shapes of types.ts plus a few extras */
export type ShapeX = Shape
  | { /** shape made by makeShape() / a cooked shape; shared, costs nothing per body */ type: 'ref'; ptr: number }
  | { /** tapered capsule along Y: h = half height, r1 = top radius, r2 = bottom radius */ type: 'taper'; h: number; r1: number; r2: number }
  | { /** shifts the centre of mass by `offset` (low = stable vehicles, heavy base of a lamp) */ type: 'com'; offset: V3Like; shape: ShapeX }
  | { /** scale: one number or one per axis */ type: 'scaled'; scale: V3Like | number; shape: ShapeX }
  | { type: 'compound'; parts: PartX[] };
export interface PartX { shape: ShapeX; pos?: V3Like; quat?: Q4Like; surface?: number }

/** three numbers out of a vector, one number for all, or nothing */
const three = (v: V3Like | number | undefined, d: number): V3Like => typeof v === 'number' ? [v, v, v] : v ?? [d, d, d];
const OP = { box: 1, sphere: 2, capsule: 3, cylinder: 4, hull: 5, compound: 6, ref: 7, taper: 8, com: 9, scaled: 10, empty: 11 } as const;
/** writes the program of `s` at word o; returns the word after it */
export function encode(s: ShapeX, F: Float32Array, U: Uint32Array, o: number): number {
  switch (s.type) {
    case 'box': F[o] = OP.box; F[o + 1] = Math.abs(s.half[0]); F[o + 2] = Math.abs(s.half[1]); F[o + 3] = Math.abs(s.half[2]); return o + 4;
    case 'sphere': F[o] = OP.sphere; F[o + 1] = s.r; return o + 2;
    case 'capsule': F[o] = OP.capsule; F[o + 1] = s.h; F[o + 2] = s.r; return o + 3;
    case 'cylinder': F[o] = OP.cylinder; F[o + 1] = s.h; F[o + 2] = s.r; return o + 3;
    case 'taper': F[o] = OP.taper; F[o + 1] = s.h; F[o + 2] = s.r1; F[o + 3] = s.r2; return o + 4;
    case 'hull': { const p = s.pts, n = Math.floor(p.length / 3); F[o] = OP.hull; F[o + 1] = n; for (let i = 0; i < n * 3; i++) F[o + 2 + i] = p[i]; return o + 2 + n * 3; }
    case 'compound': {
      const parts = s.parts as PartX[]; F[o] = OP.compound; F[o + 1] = parts.length; o += 2;
      for (const p of parts) { F[o] = p.surface ?? 0; const t = p.pos, q = p.quat; F[o + 1] = t ? t[0] : 0; F[o + 2] = t ? t[1] : 0; F[o + 3] = t ? t[2] : 0; F[o + 4] = q ? q[0] : 0; F[o + 5] = q ? q[1] : 0; F[o + 6] = q ? q[2] : 0; F[o + 7] = q ? q[3] : 1; o = encode(p.shape, F, U, o + 8); }
      return o;
    }
    case 'ref': F[o] = OP.ref; U[o + 1] = s.ptr; return o + 2;
    case 'com': { const c = three(s.offset, 0); F[o] = OP.com; F[o + 1] = c[0]; F[o + 2] = c[1]; F[o + 3] = c[2]; return encode(s.shape, F, U, o + 4); }
    case 'scaled': { const c = three(s.scale, 1); F[o] = OP.scaled; F[o + 1] = c[0]; F[o + 2] = c[1]; F[o + 3] = c[2]; return encode(s.shape, F, U, o + 4); }
    default: F[o] = OP.empty; return o + 1;
  }
}
/** words `encode` will need */
export function words(s: ShapeX): number { switch (s.type) { case 'box': case 'taper': return 4; case 'sphere': case 'ref': return 2; case 'capsule': case 'cylinder': return 3; case 'hull': return 2 + s.pts.length; case 'compound': { let n = 2; for (const p of s.parts as PartX[]) n += 8 + words(p.shape); return n; } case 'com': case 'scaled': return 4 + words(s.shape); default: return 1; } }

/** kg/m³ of a solid piece. Hollow things (furniture, appliances, bins) must pass their mass */
export const DENSITY = new Float32Array(32).fill(700);
/** Coulomb friction of one side; a pair uses sqrt(a·b) */
export const FRICTION = new Float32Array(32).fill(.6);
/** bounce of one side; a pair uses the livelier side, damped by a soft partner */
export const BOUNCE = new Float32Array(32).fill(.1);
const T: [number, number, number, number][] = [
  [PS.asphalt, 2300, .85, .12], [PS.concrete, 2300, .75, .14], [PS.tile, 2200, .5, .16], [PS.stone, 2500, .65, .16], [PS.brick, 1750, .72, .12], [PS.plaster, 1100, .6, .06], [PS.wood, 620, .55, .26], [PS.metal, 2700, .42, .24], [PS.glass, 2500, .35, .12],
  [PS.grass, 1100, .75, .02], [PS.soil, 1500, .8, .02], [PS.sand, 1600, .85, .0], [PS.gravel, 1700, .75, .03], [PS.water, 1000, .3, 0], [PS.carpet, 350, .8, .02], [PS.fabric, 220, .7, .03], [PS.plastic, 480, .42, .32], [PS.flesh, 985, .6, .02], [PS.foliage, 260, .6, .04], [PS.ceramic, 1900, .45, .16], [PS.paper, 300, .5, .03], [PS.rubber, 1100, 1.0, .72], [PS.adobe, 1500, .75, .04]];
for (const [s, d, f, b] of T) { DENSITY[s] = d; FRICTION[s] = f; BOUNCE[s] = b; }
/** brittle / loud / soft: used to rate impacts */
export const HARD = new Set<number>([PS.asphalt, PS.concrete, PS.tile, PS.stone, PS.brick, PS.metal, PS.glass, PS.ceramic, PS.wood, PS.plastic]);

/** volume of a simple shape (m³) without asking Jolt; hulls by their bounding box × 0.6 */
export function volume(s: ShapeX): number {
  switch (s.type) {
    case 'box': return 8 * s.half[0] * s.half[1] * s.half[2]; case 'sphere': return 4.18879 * s.r ** 3; case 'capsule': return Math.PI * s.r * s.r * 2 * s.h + 4.18879 * s.r ** 3; case 'cylinder': return Math.PI * s.r * s.r * 2 * s.h; case 'taper': { const r = (s.r1 + s.r2) / 2; return Math.PI * r * r * 2 * s.h + 4.18879 * r ** 3; }
    case 'hull': { let a = [1e9, 1e9, 1e9], b = [-1e9, -1e9, -1e9]; for (let i = 0; i < s.pts.length; i++) { const v = s.pts[i], k = i % 3; if (v < a[k]) a[k] = v; if (v > b[k]) b[k] = v; } return .6 * Math.max(0, (b[0] - a[0]) * (b[1] - a[1]) * (b[2] - a[2])); }
    case 'compound': { let v = 0; for (const p of s.parts as PartX[]) v += volume(p.shape); return v; } case 'com': return volume(s.shape); case 'scaled': { const c = three(s.scale, 1); return volume(s.shape) * Math.abs(c[0] * c[1] * c[2]); } default: return 0;
  }
}
