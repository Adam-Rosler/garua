// Passenger walk-ins at a stopped taxi. The driver's arrival angle varies,
// so stage the walk and its camera together on the actual door side.
import { LAYER, type Entity, type Vehicle } from '../core/types';
import { standingMark, type Scr } from './script';
import { ahead, d2, yawTo } from './util';
import type { Shot } from './cine';

export function passengerApproach(m: Scr, cab: Vehicle, seat: number, metres: number) {
  const p = [0, 0, 0];
  cab.doorPos(seat, p);
  const door = standingMark(m.ctx, p);
  const yaw = cab.yaw ?? 0, side = (p[2] - cab.pos[2]) * Math.sin(yaw) - (p[0] - cab.pos[0]) * Math.cos(yaw) < 0 ? -1 : 1;
  // A street route can loop round the block or pass behind a row of
  // cars. Find a short walk on the kerb with room for shoulders and feet.
  const mask = LAYER.world | LAYER.dynamic | LAYER.glass | LAYER.vehicle;
  const approach = () => {
    for (const distance of [metres, metres * .7, 2.15]) {
      for (const lateral of [.92, .35, 1.65]) {
        const start = m.at(door, yaw, distance, lateral * side);
        if (Math.abs(start[1] - door[1]) > .65 || d2(standingMark(m.ctx, start), start) > .1) continue;
        const n = Math.hypot(start[0] - door[0], start[1] - door[1], start[2] - door[2]);
        const u = [(start[0] - door[0]) / n, (start[1] - door[1]) / n, (start[2] - door[2]) / n];
        if ([.46, 1.34].some(h => m.ctx.physics?.sphereCast?.([door[0], door[1] + h, door[2]], u, n, .27, mask))) continue;
        return start;
      }
    }
    return door;
  };
  const from = approach(), facing = yawTo(door, cab.pos), moving = d2(from, door) > .25;
  const shot = (person: Entity): Shot => ({
    from: ahead(door, yaw, -1.62, side * 1.45, 1.39),
    look: person, focus: person, fov: moving ? 25 : 32, fovTo: 32, dur: 2.85,
    hand: .23, aperture: 2.5,
  });
  return { door, from, moving, yaw: moving ? yawTo(from, door) : facing, shot };
}
