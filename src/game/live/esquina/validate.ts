import { LAYER, type Ctx, type V3Like } from '../../../core/types';
import type { Poi } from '../../pois';
import type { P3 } from '../../types';
import { d2, floorAt } from '../../util';
import type { AdultAvatarSpec } from './types';

/** Educational POI categories and name tokens that night spots must strictly stay clear of. */
export const SCHOOL_CATEGORIES = new Set(['school', 'kindergarten', 'language', 'university']);
const SCHOOL_NAME_RE = /colegio|nido|escuela|school|kinder|jard[ií]n|cuna|educat|academia|instituto|universidad/i;

/** Minimum clearance (metres) from any school/kindergarten/academy/university for night spots. */
export const SCHOOL_CLEARANCE_M = 150;

/** Strictly adult-only avatar specifications (years >= 24, scale >= 0.90, no children/teens). */
export const CLOWN_AVATARS: readonly AdultAvatarSpec[] = [
  { model: 'm_adult_08', sex: 'm', age: 'adult', years: 30, palette: { upper: 'yellow', lower: 'royal', hair: [2.4, 0.35, 0.15], scale: 1.0, build: 0.25 } },
  { model: 'm_adult_10', sex: 'm', age: 'adult', years: 24, palette: { upper: 'red', lower: 'yellow', hair: [0.2, 0.7, 2.2], scale: 0.98, build: -0.2 } },
  { model: 'f_adult_03', sex: 'f', age: 'adult', years: 26, palette: { upper: 'fuchsia', lower: 'yellow', hair: [2.4, 0.4, 0.8], scale: 0.95, build: 0.0 } },
  { model: 'm_adult_12', sex: 'm', age: 'adult', years: 30, palette: { upper: 'mint', lower: 'coral', hair: [2.5, 1.3, 0.1], scale: 0.99, build: 0.1 } },
];

export const FLOWER_AVATARS: readonly AdultAvatarSpec[] = [
  { model: 'f_adult_02', sex: 'f', age: 'adult', years: 39, palette: { upper: 'coral', lower: 'navy', scale: 0.93, build: 0.35 } },
  { model: 'f_adult_09', sex: 'f', age: 'old', years: 47, palette: { upper: 'terracotta', lower: 'charcoal', hair: [1.5, 1.45, 1.4], scale: 0.92, build: 0.45 } },
  { model: 'f_adult_14', sex: 'f', age: 'adult', years: 42, palette: { upper: 'plum', lower: 'slate', scale: 0.92, build: 0.3 } },
  { model: 'm_adult_13', sex: 'm', age: 'adult', years: 48, palette: { upper: 'mustard', lower: 'indigo_denim', scale: 0.96, build: 0.3 } },
  { model: 'f_adult_05', sex: 'f', age: 'adult', years: 36, palette: { upper: 'forest', lower: 'black_denim', scale: 0.94, build: 0.15 } },
];

export const CHANGE_AVATARS: readonly AdultAvatarSpec[] = [
  { model: 'm_adult_03', sex: 'm', age: 'old', years: 66, palette: { upper: 'slate', lower: 'charcoal', hair: [2.3, 2.3, 2.35], scale: 0.95, build: -0.45 } },
  { model: 'm_adult_05', sex: 'm', age: 'adult', years: 55, palette: { upper: 'brown', lower: 'charcoal', hair: [1.8, 1.8, 1.85], scale: 0.96, build: -0.35 } },
  { model: 'f_adult_09', sex: 'f', age: 'old', years: 47, palette: { upper: 'grey_melange', lower: 'navy', hair: [2.1, 2.1, 2.15], scale: 0.91, build: -0.15 } },
  { model: 'm_adult_14', sex: 'm', age: 'adult', years: 52, palette: { upper: 'khaki', lower: 'brown', scale: 0.95, build: -0.2 } },
  { model: 'f_adult_14', sex: 'f', age: 'adult', years: 42, palette: { upper: 'olive', lower: 'charcoal', scale: 0.92, build: -0.1 } },
];

/** Clothed, tasteful adult female evening attire along Avenida Arequipa (years >= 24). */
export const NIGHT_AREQUIPA_AVATARS: readonly AdultAvatarSpec[] = [
  { model: 'f_party_02', sex: 'f', age: 'adult', years: 25, palette: { upper: 'burgundy', lower: 'black', scale: 0.96, build: -0.1 } },
  { model: 'f_adult_08', sex: 'f', age: 'adult', years: 24, palette: { upper: 'plum', lower: 'black_denim', scale: 0.95, build: -0.05 } },
  { model: 'f_adult_04', sex: 'f', age: 'adult', years: 29, palette: { upper: 'rose', lower: 'black', scale: 0.96, build: -0.1 } },
  { model: 'f_adult_07', sex: 'f', age: 'adult', years: 33, palette: { upper: 'navy', lower: 'black_denim', scale: 0.97, build: 0.0 } },
  { model: 'f_adult_17', sex: 'f', age: 'adult', years: 25, palette: { upper: 'terracotta', lower: 'charcoal', scale: 0.95, build: -0.05 } },
  { model: 'f_adult_15', sex: 'f', age: 'adult', years: 34, palette: { upper: 'royal', lower: 'black', scale: 0.96, build: 0.0 } },
];

/** Strictly adult slim stray dog models (never puppies/young animals). */
export const STRAY_DOG_MODELS: readonly { model: 'dog_viringo' | 'dog_mestizo'; coat?: string; scale: number }[] = [
  { model: 'dog_mestizo', coat: '0', scale: 0.92 },
  { model: 'dog_viringo', coat: '0', scale: 0.94 },
  { model: 'dog_mestizo', coat: '1', scale: 0.90 },
  { model: 'dog_mestizo', coat: '2', scale: 0.95 },
];

export function isAdultAvatarSpec(spec: AdultAvatarSpec): boolean {
  if (!Number.isInteger(spec.years) || spec.years < 21) return false;
  if (spec.age !== 'adult' && spec.age !== 'old') return false;
  if (/child|infant|pupil|teen|kid|boy|girl/i.test(spec.model)) return false;
  if (spec.palette.scale !== undefined && spec.palette.scale < 0.88) return false;
  return true;
}

export function isSchoolPoi(p: Pick<Poi, 'cat' | 'name'>): boolean {
  return SCHOOL_CATEGORIES.has(p.cat) || SCHOOL_NAME_RE.test(p.name ?? '');
}

/** The schools among the places, looked up once per list: hundreds of candidate spots ask, and there are thousands of places. */
const known = new WeakMap<readonly Poi[], { n: number; schools: Poi[] }>();
function schoolsOf(pois: readonly Poi[]): readonly Poi[] {
  let k = known.get(pois);
  if (!k || k.n !== pois.length) known.set(pois, k = { n: pois.length, schools: pois.filter(isSchoolPoi) });
  return k.schools;
}

/** Distance in metres from (x, z) to the nearest school/kindergarten/academy/university POI. */
export function nearestSchoolDistance(pos: V3Like, pois: readonly Poi[]): number {
  let best = Infinity;
  for (const p of schoolsOf(pois)) {
    const d = Math.hypot(p.x - pos[0], p.z - pos[2]);
    if (d < best) best = d;
  }
  return best;
}

export function isSafeFromSchools(pos: V3Like, pois: readonly Poi[], minDist = SCHOOL_CLEARANCE_M): boolean {
  return nearestSchoolDistance(pos, pois) >= minDist;
}

export function isNightHours(hour: number): boolean {
  const h = ((hour % 24) + 24) % 24;
  return h >= 21 || h < 5;
}

export function isDayVendorHours(hour: number): boolean {
  const h = ((hour % 24) + 24) % 24;
  return h >= 7 && h < 21;
}

export function isClownHours(hour: number): boolean {
  const h = ((hour % 24) + 24) % 24;
  return h >= 8 && h < 21.5;
}

/** Checks that a candidate standing/prop spot is not inside a building, tree trunk, wall collider, or carriageway lane. */
export function isSafeSidewalkSpot(
  ctx: Ctx,
  pos: V3Like,
  opts: { allowRoad?: boolean; clearance?: number; minRoadMargin?: number } = {},
): boolean {
  const x = pos[0], z = pos[2];
  if (!Number.isFinite(x) || !Number.isFinite(z)) return false;

  // Never inside a building footprint
  try {
    if ((ctx.buildings as any)?.at?.(x, z)) return false;
  } catch { /* ignore */ }

  // Keep sidewalk spots out of active vehicle lanes
  if (!opts.allowRoad) {
    const nav: any = ctx.nav;
    if (nav?.ok && nav.graph) {
      const hit = nav.graph.nearest(x, z, { r: 24 });
      if (hit) {
        const halfW = (nav.graph.w?.[hit.l] ?? 3.2) * 0.5;
        const margin = opts.minRoadMargin ?? 0.55;
        if (hit.d < halfW + margin) return false;
      }
    }
  }

  // Keep clear of solid world obstacles, parked vehicles, and tree trunks
  const y = Number.isFinite(pos[1]) ? pos[1] : floorAt(ctx, x, z);
  const ph: any = ctx.physics;
  const r = opts.clearance ?? 0.34;
  if (ph?.overlap) {
    const mask = LAYER.world | LAYER.dynamic | LAYER.vehicle | LAYER.glass | LAYER.foliage;
    for (const h of [0.45, 0.95, 1.45]) {
      const hits = ph.overlap([x, y + h, z], r, mask);
      if (hits && hits.length > 0) return false;
    }
  }

  // Keep clear of tree trunks and low street hedges/planters/fences if world prop query is loaded
  try {
    const props = (ctx.world as any)?.propsNear?.([x, y, z], 2.2) ?? [];
    for (const pr of props) {
      if (!pr?.pos) continue;
      if (pr.tree && d2(pr.pos, [x, y, z]) < 0.85) return false;
      const name = String(pr.model ?? pr.name ?? (pr.kind !== 'prop' ? pr.kind : '') ?? pr.id ?? '');
      if (/hedge|bush|shrub|planter|fence|barrier|bollard|guardrail|bike_rack/i.test(name) && d2(pr.pos, [x, y, z]) < 1.15) return false;
    }
  } catch { /* ignore */ }

  // Keep clear of any vehicle currently occupying that space
  const vehs: Iterable<any> | undefined = (ctx.vehicles as any)?.all;
  if (vehs) {
    for (const v of vehs) {
      if (!v || v.removed || !v.pos) continue;
      if (d2(v.pos, [x, y, z]) < 2.4) return false;
    }
  }

  return true;
}

/** Checks that a straight walking corridor between `from` and `to` is free of walls, hedges, planters, and fences. */
export function isClearWalkPath(ctx: Ctx, from: V3Like, to: V3Like): boolean {
  const dx = to[0] - from[0], dz = to[2] - from[2];
  const dist = Math.hypot(dx, dz);
  if (dist < 0.25) return true;
  const nx = dx / dist, nz = dz / dist;
  const baseY = Math.min(from[1], to[1]);
  const ph: any = ctx.physics;
  if (ph?.raycast) {
    const mask = LAYER.world | LAYER.dynamic | LAYER.foliage;
    for (const h of [0.35, 0.70, 1.15]) {
      try {
        const hit = ph.raycast([from[0], baseY + h, from[2]], [nx, 0, nz], dist - 0.15, mask);
        if (hit && hit.dist < dist - 0.25) return false;
      } catch { /* ignore */ }
    }
  }
  try {
    const steps = Math.max(2, Math.ceil(dist / 1.0));
    for (let i = 1; i < steps; i++) {
      const u = i / steps;
      const sx = from[0] + dx * u, sz = from[2] + dz * u;
      const props = (ctx.world as any)?.propsNear?.([sx, baseY, sz], 1.55) ?? [];
      for (const pr of props) {
        if (!pr?.pos) continue;
        const name = String(pr.model ?? pr.name ?? (pr.kind !== 'prop' ? pr.kind : '') ?? pr.id ?? '');
        if ((pr.tree || /hedge|bush|shrub|planter|fence|barrier|bollard|guardrail|bike_rack/i.test(name)) && d2(pr.pos, [sx, baseY, sz]) < 1.15) {
          return false;
        }
      }
    }
  } catch { /* ignore */ }
  return true;
}

/** Check if any moving vehicle threatens a crosswalk / street position. */
export function hasVehicleThreat(
  ctx: Ctx,
  pos: V3Like,
  opts: { radius?: number; minSpeed?: number; hardRadius?: number } = {},
): boolean {
  const vehs: Iterable<any> | undefined = (ctx.vehicles as any)?.all;
  if (!vehs) return false;
  const radius = opts.radius ?? 11.5;
  const minSpeed = opts.minSpeed ?? 1.25;
  const hardRadius = opts.hardRadius ?? 2.8;
  for (const v of vehs) {
    if (!v || v.removed || !v.pos) continue;
    const dx = pos[0] - v.pos[0];
    const dz = pos[2] - v.pos[2];
    const dist = Math.hypot(dx, dz);
    if (dist > radius) continue;
    if (dist < hardRadius) return true;
    const vx = v.vel?.[0] ?? 0;
    const vz = v.vel?.[2] ?? 0;
    const spd = Math.hypot(vx, vz) || Math.abs(v.speed ?? 0);
    if (spd < minSpeed) continue;
    // Check if the vehicle is heading roughly toward pos
    const forwardDot = (vx * dx + vz * dz) / (Math.max(0.01, Math.hypot(vx, vz)) * Math.max(0.01, dist));
    if (forwardDot > 0.28 || dist < 4.8) return true;
  }
  return false;
}

/** Ground a 2D/3D point onto the real walkable floor at (x, z), preferring live physics surface. */
export function groundPoint(ctx: Ctx, p: V3Like, hintY?: number): P3 {
  const x = p[0], z = p[2];
  const baseY = floorAt(ctx, x, z, hintY ?? (Number.isFinite(p[1]) ? p[1] + 0.5 : undefined));
  const ph: any = ctx.physics;
  if (ph?.raycast) {
    try {
      const hit = ph.raycast([x, baseY + 2.2, z], [0, -1, 0], 4.5, LAYER.world);
      if (hit?.point && (hit.normal?.[1] ?? 1) >= 0.7) {
        return [x, hit.point[1], z];
      }
    } catch { /* fallback to floorAt */ }
  }
  return [x, baseY, z];
}
