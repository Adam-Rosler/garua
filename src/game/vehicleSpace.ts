import { obb } from '../ai/traffic/geom';
import { LAYER, type Ctx, type V3Like, type Vehicle } from '../core/types';
import type { Phys } from '../phys/service';
import { S, isRoad } from '../world/stream/grid';
import type { P3 } from './types';
import { ahead, floorAt } from './util';

/** Prepare the actual outline of a vehicle, including angled parking bays.
 * A parked car can still be a distant mesh when a mission stages the pickup.
 * Bring it into the entity list before checking space. */
export function vehicleSpace(c: Ctx, spec: string, mark: V3Like, yaw: number, moving?: Vehicle, allowed?: (p: P3) => boolean): P3 {
  const V = c.vehicles!, ph = c.physics as Phys | undefined;
  const dims = V.specs?.get(spec)?.dims ?? [1.85, 1.5, 4.55];
  const w = dims[0] * .5 + .14, l = dims[2] * .5 + .18;
  const sx = Math.sin(yaw), sz = Math.cos(yaw);
  const rotation = [0,Math.sin(yaw*.5),0,Math.cos(yaw*.5)];
  const parking = V.parking;
  const start: P3 = [mark[0], mark[1], mark[2]];
  const intersects = (p: P3, v: Vehicle) => {
    const [x,y,z] = v.pos, [width,height,length] = v.spec?.dims ?? [1.85,1.5,4.55];
    if (y > p[1] + dims[1] || y + height < p[1]) return false;
    const a = v.yaw ?? 0;
    return obb(p[0],p[2],sx,sz,l,w,x,z,Math.sin(a),Math.cos(a),length*.5,width*.5);
  };
  const clear = (p: P3) => {
    const P = c.player;
    if (P && !P.vehicle && Math.abs(P.pos[1] - p[1]) < 1.6 &&
        obb(p[0],p[2],sx,sz,l,w,P.pos[0],P.pos[2],0,1,.3,.3)) return false;
    if (!ph?.overlapShape) return true;
    // Sweep the entire chassis footprint. Point samples miss bollards
    // between the wheels. Leave the lower 30 cm clear for kerbs and slopes.
    const h = Math.max(.2,(dims[1]-.3)*.5);
    return !ph.overlapShape({ type:'box', half:[w,h,l] }, [p[0],p[1]+.3+h,p[2]], rotation,
      LAYER.world | LAYER.glass | LAYER.dynamic | LAYER.character).length;
  };
  const lane = (x: number, z: number) => {
    const s = c.world?.surface?.(x,z) ?? 0;
    return isRoad(s) && s !== S.bike_lane;
  };
  // Keep the authored lane and heading. If a live car is in the way,
  // move along that lane instead of ejecting a driver or passenger.
  const sides = lane(start[0],start[2]) ? [0,3,-3] : [0];
  for (const side of sides) for (const shift of [0, 1.4, -1.4, 2.8, -2.8, 5, -5, 7.5, -7.5, 10, -10, 13, -13]) {
    const p = shift || side ? ahead(start,yaw,shift,side) : start;
    if (shift || side) {
      if (sides.length > 1 && !lane(p[0],p[2])) continue;
      p[1] = floorAt(c,p[0],p[2],start[1]);
      if (Math.abs(p[1] - start[1]) > .85) continue;
    }
    if (allowed && !allowed(p) || !clear(p)) continue;
    parking?.wakeNear(p,l + 2);
    const nearby = c.ents.near(p,l + 10,'vehicle') as Vehicle[];
    const overlaps = nearby.filter(v => v !== moving && !v.removed && intersects(p,v));
    if (overlaps.some(v => v === c.player?.vehicle || v.script || v.owned || v.driver ||
      v.seats?.some(Boolean) || v.mode === 'rail' || Math.abs(v.speed) > .3)) continue;
    for (const v of overlaps) V.despawn(v);
    return p;
  }
  return start;
}

/** Check a pedestrian landing against the swept rectangles of traffic.
 * A parked car may still be a distant mesh. Wake it before testing the spot
 * so it cannot turn into a solid vehicle under a newly arrived player. */
export function vehicleWillOverlap(c: Ctx, p: V3Like, seconds: number, approach = false): boolean {
  c.vehicles?.parking?.wakeNear(p, 6);
  const half = seconds * .5;
  const near = c.ents?.near?.(p, 23, 'vehicle') ?? [];
  for (const e of near) {
    const v = e as Vehicle;
    if (v.removed) continue;
    const [width, height, length] = v.spec?.dims ?? [1.85, 1.5, 4.55];
    if (v.pos[1] > p[1] + 1.7 || v.pos[1] + height < p[1] - .15) continue;
    const x = p[0] - v.pos[0], z = p[2] - v.pos[2];
    const a = v.yaw ?? 0, sx = Math.sin(a), sz = Math.cos(a);
    const lateral = x*sz - z*sx, along = x*sx + z*sz;
    const vx = v.vel?.[0] ?? 0, vz = v.vel?.[2] ?? 0;
    const fwd = vx*sx + vz*sz || v.speed || 0, drift = vx*sz - vz*sx;
    // A player approaching a parked door, bonnet or boot can stand beside
    // the paint. Travel arrivals and moving traffic need the full buffer.
    const beside = approach && Math.hypot(fwd, drift) < .25;
    const hw = width*.5 + (beside ? .42 : .9), hl = length*.5 + (beside ? .48 : 1.1);
    if (Math.abs(lateral - half*drift) < hw + half*Math.abs(drift) &&
        Math.abs(along - half*fwd) < hl + half*Math.abs(fwd)) return true;
  }
  return false;
}
