import { hash32 } from '../../../core/rng';
import { PT } from '../../../ai/nav/ped';
import type { Game } from '../../game';
import type { P3 } from '../../types';
import { ahead, d2, yawTo } from '../../util';
import type {
  ChangeSpot,
  ClownSpot,
  DogCrossSpot,
  FlowerSpot,
  NightArequipaSpot,
} from './types';
import {
  SCHOOL_CLEARANCE_M,
  groundPoint,
  isClearWalkPath,
  isSafeFromSchools,
  isSafeSidewalkSpot,
  nearestSchoolDistance,
} from './validate';

export interface DiscoveredSpots {
  clowns: ClownSpot[];
  flowers: FlowerSpot[];
  change: ChangeSpot[];
  dogs: DogCrossSpot[];
  arequipaNight: NightArequipaSpot[];
}

/** Iconic busy Lima intersections where traffic-light clowns work the red lights. */
const PREFERRED_CLOWN_JUNCTIONS = [
  /larco.*cantuarias/i,
  /larco.*schell/i,
  /diagonal.*olaya/i,
  /óvalo.*arequipa|ovalo.*arequipa/i,
  /larco.*benavides/i,
  /arequipa.*2 de mayo/i,
  /arequipa.*domingo el/i,
  /arequipa.*arambur/i,
  /diagonal.*schell/i,
  /ricardo palma.*su/i,
];

/** Lively commercial street-corner anchor zones (real Miraflores / San Isidro coordinates, no fictional names). */
const FLOWER_ANCHORS: readonly [number, number][] = [
  [-32, -8],     // Parque Kennedy / Av. Larco corner
  [-118, -50],   // Av. Diagonal corner
  [-24, 152],    // Av. Larco / Calle Schell
  [-44, -248],   // Óvalo de Miraflores corner
  [-56, 330],    // Av. Larco / Av. Benavides
  [-170, 140],   // Calle Schell / Calle Los Pinos
  [-155, -252],  // Av. José Pardo / Calle Atahualpa
  [-210, -1350], // Av. Arequipa mid-corridor
  [-74, 710],    // Av. Larco south
  [145, -252],   // Av. Ricardo Palma
];

const CHANGE_ANCHORS: readonly [number, number][] = [
  [-58, -42],    // Parque Kennedy north-east corner
  [-86, 22],     // Parque Kennedy south-west corner
  [-28, -118],   // Av. Larco mid-block
  [-260, 118],   // Av. Diagonal / Calle Schell
  [-18, -210],   // Av. Larco / Óvalo edge
  [-62, 378],    // Av. Larco / south of Benavides
  [-142, -960],  // Av. Arequipa / Calle Domingo Elías
  [-320, 168],   // Av. Diagonal / Calle José Gálvez
];

const DOG_CROSS_ANCHORS: readonly [number, number][] = [
  [-28, -14],    // Av. Larco / Cantuarias crossing
  [-142, -62],   // Av. Diagonal / Olaya crossing
  [-34, 168],    // Av. Larco / Schell crossing
  [-40, -258],   // Óvalo / Av. Arequipa crossing
  [-58, 344],    // Av. Larco / Benavides crossing
  [-168, 146],   // Schell / Los Pinos crossing
  [-136, -965],  // Av. Arequipa / Domingo Elías crossing
  [-232, -1508], // Av. Arequipa / Scipión Llona crossing
  [-85, 804],    // Av. Larco / Gonzales crossing
  [-270, 120],   // Av. Diagonal / Schell crossing
];

const IS_CROSSING = (t: number) =>
  t === PT.crossing_signal || t === PT.crossing_zebra || t === PT.crossing_unmarked;

const IS_SIDEWALK = (t: number) =>
  t === PT.sidewalk || t === PT.plaza || t === PT.promenade || t === PT.path;

/** Resolve a nearby clean sidewalk point pulled safely away from walls and carriageway lanes. */
function snapToSafeSidewalk(
  g: Game,
  targetX: number,
  targetZ: number,
  searchR = 28,
  pullBackFromRoad = 1.15,
): { pos: P3; yaw: number; street: string } | null {
  const ctx = g.ctx;
  const nav: any = ctx.nav;
  if (!nav?.ok || !nav.ped) return null;

  const ep = nav.ped.nearest(targetX, targetZ, searchR, (e: number) => IS_SIDEWALK(nav.ped.type[e]));
  if (!ep) return null;

  // Compute normal away from nearest road lane
  const roadHit = nav.graph?.nearest?.(ep.x, ep.z, { r: 28 });
  let nx = -ep.tz, nz = ep.tx;
  if (roadHit) {
    const awayX = ep.x - roadHit.x;
    const awayZ = ep.z - roadHit.z;
    const len = Math.hypot(awayX, awayZ);
    if (len > 0.25) {
      nx = awayX / len;
      nz = awayZ / len;
    }
  }

  const street = nav.streetAt?.([ep.x, ep.y, ep.z]) || 'Lima';
  const offsets = [0, pullBackFromRoad * 0.55, pullBackFromRoad, -0.45, 0.45];
  const alongOffsets = [0, 1.4, -1.4, 2.8, -2.8];

  for (const al of alongOffsets) {
    for (const off of offsets) {
      const cx = ep.x + ep.tx * al + nx * off;
      const cz = ep.z + ep.tz * al + nz * off;
      const p = groundPoint(ctx, [cx, ep.y, cz], ep.y);
      if (isSafeSidewalkSpot(ctx, p, { minRoadMargin: 0.65 })) {
        // Face out toward the street / roadHit if present, else perpendicular to sidewalk
        const yaw = roadHit ? yawTo(p, [roadHit.x, p[1], roadHit.z]) : Math.atan2(-nx, -nz);
        return { pos: p, yaw, street };
      }
    }
  }
  return null;
}

/** Extract the two world endpoints of a pedestrian graph edge. */
function pedEdgeEnds(ped: any, e: number): [P3, P3] | null {
  const a = ped.eo[e], b = ped.eo[e + 1];
  if (b - a < 2) return null;
  const pt = ped.pt;
  const p0: P3 = [pt[a * 3], pt[a * 3 + 1], pt[a * 3 + 2]];
  const p1: P3 = [pt[(b - 1) * 3], pt[(b - 1) * 3 + 1], pt[(b - 1) * 3 + 2]];
  return [p0, p1];
}

export function discoverClownSpots(g: Game): ClownSpot[] {
  const ctx = g.ctx;
  const nav: any = ctx.nav;
  if (!nav?.ok || !nav.signals?.J?.length || !nav.ped || !nav.graph) return [];

  const junctions: any[] = nav.signals.J;
  const chosen: any[] = [];
  const usedIds = new Set<number>();

  // 1. Prioritize iconic Lima intersections first
  for (const re of PREFERRED_CLOWN_JUNCTIONS) {
    const match = junctions.find(j => !usedIds.has(j.id) && j.groups?.length >= 2 && re.test(j.name || ''));
    if (match) {
      chosen.push(match);
      usedIds.add(match.id);
    }
  }

  // 2. Fill additional well-spaced major junctions if fewer than 8 found
  for (const j of junctions) {
    if (chosen.length >= 10) break;
    if (usedIds.has(j.id) || (j.groups?.length ?? 0) < 2 || (j.ped?.length ?? 0) < 1) continue;
    if (chosen.some(c => d2(c.pos, j.pos) < 140)) continue;
    chosen.push(j);
    usedIds.add(j.id);
  }

  const out: ClownSpot[] = [];
  for (const j of chosen) {
    // Pick a vehicle group with at least 1 real lane and find an associated crosswalk edge
    let bestSpot: ClownSpot | null = null;
    for (let gi = 0; gi < j.groups.length && !bestSpot; gi++) {
      const grp = j.groups[gi];
      const lanes: number[] = grp?.lanes ?? [];
      if (!lanes.length) continue;

      // Find the pedestrian crossing edge closest to the end of one of these lanes
      const laneId = lanes[0];
      const laneLen = nav.graph.len?.[laneId] ?? 20;
      const stopPose = nav.pose(laneId, Math.max(0, laneLen - 2.5), 0);
      const approachPose = nav.pose(laneId, Math.max(0, laneLen - 11.5), 0);
      const laneFwdX = Math.sin(stopPose.yaw);
      const laneFwdZ = Math.cos(stopPose.yaw);

      // Find a crosswalk edge near the stop line
      const ped = nav.ped;
      let bestCross = -1;
      let bestDist = 26;
      let bestPedGrp = 0;

      for (let pg = 0; pg < (j.ped?.length ?? 0); pg++) {
        for (const e of j.ped[pg].edges ?? []) {
          const ends = pedEdgeEnds(ped, e);
          if (!ends) continue;
          const mid: P3 = [(ends[0][0] + ends[1][0]) * 0.5, (ends[0][1] + ends[1][1]) * 0.5, (ends[0][2] + ends[1][2]) * 0.5];
          const d = d2(mid, stopPose.pos);
          if (d < bestDist) {
            bestDist = d;
            bestCross = e;
            bestPedGrp = pg;
          }
        }
      }

      // Compute perform position (just ahead of stop line, facing stopped cars) and safe curb staging spot
      let performPos: P3 = groundPoint(ctx, [stopPose.pos[0] + laneFwdX * 1.4, stopPose.pos[1], stopPose.pos[2] + laneFwdZ * 1.4], stopPose.pos[1]);
      let stagePos: P3 | null = null;
      let altStagePos: P3 | undefined;

      if (bestCross >= 0) {
        const ends = pedEdgeEnds(ped, bestCross)!;
        const mid: P3 = [(ends[0][0] + ends[1][0]) * 0.5, (ends[0][1] + ends[1][1]) * 0.5, (ends[0][2] + ends[1][2]) * 0.5];
        // Project stopPose onto the crosswalk line so the clown performs directly in front of the stopped lane
        const ex = ends[1][0] - ends[0][0];
        const ez = ends[1][2] - ends[0][2];
        const eLen = Math.hypot(ex, ez) || 1;
        const ux = ex / eLen, uz = ez / eLen;
        const proj = Math.max(0.22 * eLen, Math.min(0.78 * eLen, (stopPose.pos[0] - ends[0][0]) * ux + (stopPose.pos[2] - ends[0][2]) * uz));
        performPos = groundPoint(ctx, [ends[0][0] + ux * proj, mid[1], ends[0][2] + uz * proj], mid[1]);

        // Try extending both ends of the crosswalk onto their safe sidewalk curbs.
        // Keep the opposite end as `altStagePos` so ClownAgent can switch curbs once streamed hedges/walls load.
        const endCands: { pos: P3; clear: boolean }[] = [];
        for (const endIdx of [0, 1] as const) {
          const end = ends[endIdx];
          const dir = endIdx === 0 ? -1 : 1;
          let endBest: { pos: P3; clear: boolean } | null = null;
          for (const pull of [0.55, 0.95, 1.45, 2.2]) {
            const cand = groundPoint(ctx, [end[0] + ux * dir * pull, end[1], end[2] + uz * dir * pull], end[1]);
            if (!isSafeSidewalkSpot(ctx, cand, { minRoadMargin: 0.55 })) continue;
            const clear = isClearWalkPath(ctx, cand, performPos);
            if (!endBest || (clear && !endBest.clear)) endBest = { pos: cand, clear };
            if (clear) break;
          }
          if (endBest) endCands.push(endBest);
        }
        endCands.sort((a, b) => Number(b.clear) - Number(a.clear));
        if (endCands[0]) stagePos = endCands[0].pos;
        if (endCands[1]) altStagePos = endCands[1].pos;
      }

      if (!stagePos) {
        // Fallback: snap to nearest safe sidewalk beside stopPose
        const snapped = snapToSafeSidewalk(ctx.game as Game, stopPose.pos[0] + Math.cos(stopPose.yaw) * 4.5, stopPose.pos[2] - Math.sin(stopPose.yaw) * 4.5, 22, 1.2);
        if (snapped) stagePos = snapped.pos;
      }

      if (!stagePos) continue;

      const performYaw = yawTo(performPos, approachPose.pos);
      const stageYaw = yawTo(stagePos, performPos);
      bestSpot = {
        id: `clown_${j.id}_${gi}`,
        kind: 'clown',
        junctionId: j.id,
        groupIdx: gi,
        pedGroup: bestPedGrp,
        junctionName: j.name || 'Esquina con semáforo',
        stagePos,
        stageYaw,
        altStagePos,
        altStageYaw: altStagePos ? yawTo(altStagePos, performPos) : undefined,
        performPos,
        performYaw,
        approachPos: groundPoint(ctx, approachPose.pos, approachPose.pos[1]),
        seed: hash32(9101, j.id, gi),
      };
    }
    if (bestSpot) out.push(bestSpot);
  }
  return out;
}

export function discoverFlowerSpots(g: Game, avoid: readonly P3[] = []): FlowerSpot[] {
  const out: FlowerSpot[] = [];
  for (let i = 0; i < FLOWER_ANCHORS.length; i++) {
    const [ax, az] = FLOWER_ANCHORS[i];
    const snap = snapToSafeSidewalk(g, ax, az, 34, 1.1);
    if (!snap) continue;
    if (avoid.some(p => d2(p, snap.pos) < 12)) continue;
    if (out.some(s => d2(s.pos, snap.pos) < 75)) continue;
    out.push({
      id: `flower_${i}`,
      kind: 'flower',
      pos: snap.pos,
      yaw: snap.yaw,
      street: snap.street,
      seed: hash32(9201, i, Math.round(snap.pos[0])),
    });
  }
  return out;
}

export function discoverChangeSpots(g: Game, avoid: readonly P3[] = []): ChangeSpot[] {
  const out: ChangeSpot[] = [];
  for (let i = 0; i < CHANGE_ANCHORS.length; i++) {
    const [ax, az] = CHANGE_ANCHORS[i];
    const snap = snapToSafeSidewalk(g, ax, az, 34, 1.55);
    if (!snap) continue;
    if (avoid.some(p => d2(p, snap.pos) < 16)) continue;
    if (out.some(s => d2(s.pos, snap.pos) < 75)) continue;
    out.push({
      id: `change_${i}`,
      kind: 'change',
      pos: snap.pos,
      yaw: snap.yaw,
      seated: i % 3 !== 2,
      street: snap.street,
      seed: hash32(9301, i, Math.round(snap.pos[2])),
    });
  }
  return out;
}

export function discoverDogSpots(g: Game, busy: readonly P3[] = []): DogCrossSpot[] {
  const ctx = g.ctx;
  const nav: any = ctx.nav;
  if (!nav?.ok || !nav.ped) return [];

  const ped = nav.ped;
  const out: DogCrossSpot[] = [];
  const usedEdges = new Set<number>();

  for (let i = 0; i < DOG_CROSS_ANCHORS.length; i++) {
    const [ax, az] = DOG_CROSS_ANCHORS[i];
    const ep = ped.nearest(ax, az, 55, (e: number) => IS_CROSSING(ped.type[e]) && !usedEdges.has(e) && ped.len[e] >= 5.5 && ped.len[e] <= 24);
    if (!ep) continue;
    const ends = pedEdgeEnds(ped, ep.e);
    if (!ends) continue;

    const ex = ends[1][0] - ends[0][0];
    const ez = ends[1][2] - ends[0][2];
    const len = Math.hypot(ex, ez);
    if (len < 5) continue;
    const ux = ex / len, uz = ez / len;
    const px = -uz, pz = ux; // along the sidewalk curb, perpendicular to crossing

    const pullEnd = (end: P3, dir: number): P3 => {
      let fallback: P3 | null = null;
      for (const lateral of [0, 2.6, -2.6, 4.0, -4.0]) {
        for (const pull of [1.5, 2.2, 0.9, 0.3]) {
          const cand = groundPoint(ctx, [end[0] + ux * dir * pull + px * lateral, end[1], end[2] + uz * dir * pull + pz * lateral], end[1]);
          if (!isSafeSidewalkSpot(ctx, cand, { minRoadMargin: 0.45 })) continue;
          if (!fallback) fallback = cand;
          if (busy.every(b => d2(b, cand) >= 3.2)) return cand;
        }
      }
      return fallback ?? groundPoint(ctx, [end[0] + ux * dir * 1.1, end[1], end[2] + uz * dir * 1.1], end[1]);
    };

    const curbA = pullEnd(ends[0], -1);
    const curbB = pullEnd(ends[1], 1);
    const midPos = groundPoint(ctx, [(ends[0][0] + ends[1][0]) * 0.5, (ends[0][1] + ends[1][1]) * 0.5, (ends[0][2] + ends[1][2]) * 0.5], ep.y);
    if (out.some(s => d2(s.midPos, midPos) < 85)) continue;

    usedEdges.add(ep.e);
    out.push({
      id: `dog_cross_${i}`,
      kind: 'dog',
      curbA,
      curbB,
      midPos,
      crossYaw: yawTo(curbA, curbB),
      signalJunction: ped.sig?.[ep.e] ?? -1,
      pedGroup: ped.pg?.[ep.e] ?? -1,
      roadDir: [-uz, ux],
      street: nav.streetAt?.(midPos) || 'Lima',
      seed: hash32(9401, i, ep.e),
    });
  }
  return out;
}

/**
 * Sparse night spots strictly along Avenida Arequipa, strictly >= 150m from EVERY
 * school, kindergarten, language academy, and university POI.
 */
/** Schools and nurseries beside the avenue that the open map does not list (x, z, to the nearest 10 m).
 * The night spots keep the same distance from them as from the listed ones. */
const UNLISTED_SCHOOLS: readonly [number, number][] = [[-210, -1210], [-180, -880], [-80, -450], [-20, -800]];
const clearOfUnlisted = (p: readonly number[]) => UNLISTED_SCHOOLS.every(([x, z]) => Math.hypot(p[0] - x, p[2] - z) >= SCHOOL_CLEARANCE_M + 10);

export function discoverArequipaNightSpots(g: Game): NightArequipaSpot[] {
  const ctx = g.ctx;
  const nav: any = ctx.nav;
  if (!nav?.ok || !nav.graph || !nav.ped) return [];

  const graph = nav.graph;
  const pois = g.pois?.list ?? [];
  const candidates: { x: number; y: number; z: number; tx: number; tz: number; schoolDist: number }[] = [];

  const laneCount = graph.n ?? graph.len?.length ?? 0;
  for (let l = 0; l < laneCount; l++) {
    const name = graph.street?.(l) ?? '';
    if (!/avenida arequipa/i.test(name)) continue;
    const len = graph.len?.[l] ?? 0;
    if (len < 12) continue;
    const pose = nav.pose(l, len * 0.5, 0);
    const p = pose.pos;
    if (!isSafeFromSchools(p, pois, SCHOOL_CLEARANCE_M) || !clearOfUnlisted(p)) continue;
    candidates.push({
      x: p[0],
      y: p[1],
      z: p[2],
      tx: Math.sin(pose.yaw),
      tz: Math.cos(pose.yaw),
      schoolDist: nearestSchoolDistance(p, pois),
    });
  }

  // Sort along Arequipa south -> north (higher z to lower z) and pick sparse spots (>= 140m apart)
  candidates.sort((a, b) => b.z - a.z);
  const out: NightArequipaSpot[] = [];

  for (let i = 0; i < candidates.length && out.length < 6; i++) {
    const c = candidates[i];
    if (out.some(s => d2(s.pos, [c.x, c.y, c.z]) < 140)) continue;

    // Offset to the sidewalk beside Avenida Arequipa (alternate right/left sides along corridor)
    const side = out.length % 2 === 0 ? 1 : -1;
    const sideX = c.x - c.tz * side * 9.5;
    const sideZ = c.z + c.tx * side * 9.5;
    const snap = snapToSafeSidewalk(g, sideX, sideZ, 26, 1.0);
    if (!snap) continue;
    if (!isSafeFromSchools(snap.pos, pois, SCHOOL_CLEARANCE_M) || !clearOfUnlisted(snap.pos)) continue;

    // Short 4m sidewalk stroll along the avenue under the streetlamps
    const alongA = ahead(snap.pos, snap.yaw + Math.PI / 2, 2.2);
    const alongB = ahead(snap.pos, snap.yaw - Math.PI / 2, 2.2);
    const pA = groundPoint(ctx, alongA, snap.pos[1]);
    const pB = groundPoint(ctx, alongB, snap.pos[1]);
    const patrolA = isSafeSidewalkSpot(ctx, pA, { minRoadMargin: 0.55 }) ? pA : snap.pos;
    const patrolB = isSafeSidewalkSpot(ctx, pB, { minRoadMargin: 0.55 }) ? pB : snap.pos;

    out.push({
      id: `arequipa_night_${out.length}`,
      kind: 'arequipa_night',
      pos: snap.pos,
      yaw: snap.yaw,
      patrolA,
      patrolB,
      street: 'Avenida Arequipa',
      nearestSchoolDist: Math.round(nearestSchoolDistance(snap.pos, pois)),
      seed: hash32(9501, out.length, Math.round(snap.pos[2])),
    });
  }

  return out;
}

export function discoverAllSpots(g: Game): DiscoveredSpots {
  const clowns = discoverClownSpots(g);
  const clownBusy = clowns.map(c => c.stagePos);
  const flowers = discoverFlowerSpots(g, clownBusy);
  const change = discoverChangeSpots(g, [...clownBusy, ...flowers.map(f => f.pos)]);
  const busyAll = [...clownBusy, ...flowers.map(f => f.pos), ...change.map(c => c.pos)];
  const dogs = discoverDogSpots(g, busyAll);
  const arequipaNight = discoverArequipaNightSpots(g);
  return { clowns, flowers, change, dogs, arequipaNight };
}
