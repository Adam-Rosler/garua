// Road-geometry staging for Bocina using ctx.nav lanes and terrain heights.
// Works both on authored Miraflores avenues (ActDef) and dynamically ahead of the player (BarrioEvent).
import type { V3Like } from '../../../core/types';
import { wrapAngle } from '../../../core/math';
import type { Game } from '../../game';
import type { P3 } from '../../types';
import { ahead, d2, floorAt } from '../../util';
import type { RoadStage } from './types';

export interface AuthoredSpot {
  id: string;
  street: string;
  /** Reference road coordinate verified against Miraflores nav graph. */
  pos: P3;
  /** Fallback heading if nav is unavailable. */
  yaw: number;
}

/** Verified wide, straight Miraflores avenues with clear kerbside sightlines. */
export const BOCINA_SPOTS: AuthoredSpot[] = [
  { id: 'diagonal', street: 'Avenida Diagonal', pos: [-186.4, 84.3, -9.6], yaw: -0.61 },
  { id: 'pardo', street: 'Avenida José Pardo', pos: [-280.0, 85.5, -246.1], yaw: 1.57 },
  { id: 'esperanza', street: 'Calle Esperanza', pos: [88.0, 88.5, -112.4], yaw: 1.55 },
];

const STANDOFF_HALF_GAP = 4.0; // bumper-to-bumper ~3.5m: dramatic nose-to-nose with room to fight
const APPROACH_RUN = 14.0;

function grounded(g: Game, p: V3Like, refY: number): P3 {
  const y = floorAt(g.ctx, p[0], p[2], refY + 1.2);
  return [p[0], Number.isFinite(y) ? y : refY, p[2]];
}

/** Build a clean RoadStage along a known nav lane at arc-length s, or fallback to a straight vector. */
export function buildStageFromPose(
  g: Game,
  center: P3,
  yaw: number,
  street: string,
  width = 3.6,
  laneId = -1,
): RoadStage {
  const c = grounded(g, center, center[1]);
  const rightStop = grounded(g, ahead(c, yaw, -STANDOFF_HALF_GAP, 0), c[1]);
  const wrongStop = grounded(g, ahead(c, yaw, STANDOFF_HALF_GAP, 0), c[1]);
  const rightStart = grounded(g, ahead(c, yaw, -(STANDOFF_HALF_GAP + APPROACH_RUN), 0), c[1]);
  const wrongStart = grounded(g, ahead(c, yaw, STANDOFF_HALF_GAP + APPROACH_RUN, 0), c[1]);
  const sideOffset = Math.max(2.9, width * 0.5 + 1.35);
  const kerb = grounded(g, ahead(c, yaw, -1.6, sideOffset), c[1]);
  const w1 = grounded(g, ahead(c, yaw, 3.2, sideOffset + 0.7), c[1]);
  const w2 = grounded(g, ahead(c, yaw, -4.4, sideOffset + 0.7), c[1]);
  return {
    street,
    center: c,
    yaw,
    width,
    laneId,
    rightStart,
    rightStop,
    wrongStart,
    wrongStop,
    kerb,
    witnesses: [w1, w2],
  };
}

/** Find a clean straight Miraflores carriageway segment near `probe` suitable for a head-on standoff. */
export function findRoadStage(
  g: Game,
  probe: V3Like,
  opts: { fallbackYaw?: number; fallbackStreet?: string; minDistFromPlayer?: number; maxDistFromPlayer?: number } = {},
): RoadStage | null {
  const nav: any = g.ctx.nav;
  const graph = nav?.graph;
  if (nav?.ok && graph) {
    const hit = nav.lane(probe);
    if (hit && hit.id >= 0) {
      const len: number = graph.len?.[hit.id] ?? 0;
      const width: number = hit.width ?? 3.5;
      if (len >= 26 && width >= 2.6) {
        const margin = Math.min(len * 0.35, 16);
        const s = Math.max(margin, Math.min(len - margin, hit.s));
        const pMid = nav.pose(hit.id, s, 0);
        const pBack = nav.pose(hit.id, Math.max(0, s - 10), 0);
        const pFwd = nav.pose(hit.id, Math.min(len, s + 10), 0);
        const bend = Math.abs(wrapAngle(pFwd.yaw - pBack.yaw));
        if (bend < 0.28) {
          const distP = d2(pMid.pos, g.pos);
          if (opts.minDistFromPlayer && distP < opts.minDistFromPlayer) return null;
          if (opts.maxDistFromPlayer && distP > opts.maxDistFromPlayer) return null;
          const wy = g.ctx.world?.waterY?.(pMid.pos[0], pMid.pos[2]) ?? -1e9;
          if (pMid.pos[1] < wy + 1.2) return null;
          const street = hit.name || g.ctx.world?.streets?.nameAt?.(pMid.pos[0], pMid.pos[2]) || opts.fallbackStreet || 'Miraflores';
          const center: P3 = [pMid.pos[0], pMid.pos[1], pMid.pos[2]];
          // Use lane poses for exact road curvature alignment when possible.
          const rStart = nav.pose(hit.id, Math.max(0.5, s - (STANDOFF_HALF_GAP + APPROACH_RUN)), 0);
          const rStop = nav.pose(hit.id, Math.max(0.5, s - STANDOFF_HALF_GAP), 0);
          const wStop = nav.pose(hit.id, Math.min(len - 0.5, s + STANDOFF_HALF_GAP), 0);
          const wStart = nav.pose(hit.id, Math.min(len - 0.5, s + STANDOFF_HALF_GAP + APPROACH_RUN), 0);
          const base = buildStageFromPose(g, center, pMid.yaw, street, width, hit.id);
          return {
            ...base,
            rightStart: grounded(g, rStart.pos, rStart.pos[1]),
            rightStop: grounded(g, rStop.pos, rStop.pos[1]),
            wrongStop: grounded(g, wStop.pos, wStop.pos[1]),
            wrongStart: grounded(g, wStart.pos, wStart.pos[1]),
          };
        }
      }
    }
  }
  if (opts.fallbackYaw !== undefined) {
    return buildStageFromPose(
      g,
      [probe[0], Number.isFinite(probe[1]) ? probe[1] : floorAt(g.ctx, probe[0], probe[2]), probe[2]],
      opts.fallbackYaw,
      opts.fallbackStreet ?? 'Miraflores',
    );
  }
  return null;
}

/** Probe slightly ahead of the player's current heading to stage a spontaneous street encounter. */
export function findSpontaneousStage(g: Game): RoadStage | null {
  const yaw = g.ctx.player?.yaw ?? g.ctx.player?.ent?.yaw ?? 0;
  for (const dist of [32, 42, 24]) {
    const probe = ahead(g.pos, yaw, dist, 0);
    const stage = findRoadStage(g, probe, { minDistFromPlayer: 18, maxDistFromPlayer: 68 });
    if (stage) return stage;
  }
  return null;
}
