import { LAYER, type Ctx } from '../../../core/types';
import type { CameraRig } from '../../../player/camera';
import { exteriorLimit, inTrunk } from '../../../player/camera/clearance';
import { v3 } from '../../../core/math';
import type { Entrance } from './entrance';

/** Brief view from the pavement while the vehicle is held at the stop. Leave
 * the driver's own view alone if they have chosen one or moved the camera.
 * A pole, wall or parked car may rule out the shot altogether. */
export function fromCurb(c: Ctx, entry: Entrance, onLook: () => void) {
  const cam = c.camera as CameraRig | undefined, v = entry.v;
  if (!cam?.script || c.freeCam || cam.mode !== 'vehicle' || cam.shots?.active || cam.fresh < .8 ||
      !['near', 'far'].includes(cam.carView) || cam.back || !cam.motion || c.player?.vehicle !== v) return;
  const z = entry.lane, target = v.toWorld([], -1.1, entry.van ? 1.2 : 1.38, z - .24);
  const forward = [0, 0, 0];
  const clear = (p: number[]) => {
    v3.sub(forward, target, p);
    const len = v3.len(forward);
    v3.norm(forward, forward);
    if (exteriorLimit(c, target, p) < .999) return false;
    if (c.physics?.sphereCast?.(p, forward, len, .17, LAYER.world | LAYER.vehicle | LAYER.glass | LAYER.dynamic, v.body ?? 0)) return false;
    return !c.world?.propsNear?.(p, 1)?.some(t => t.tree && inTrunk(t, p, .24));
  };
  const eye = [[-4.72, 1.69, -.91], [-4.15, 1.86, -.45], [-3.70, 1.77, .11]]
    .map(([x, y, dz]) => v.toWorld([], x, y, z + dz)).find(clear);
  if (!eye) return;
  let active = true, recheck = .25;
  cam.script((t, view) => {
    const i = c.input;
    const look = Math.abs(i.lookX) + Math.abs(i.lookY) > .018 || i.held('lookBack') || i.pressed('camera') || i.pressed('cinematic');
    if (look) onLook();
    if (!active || look || t > 7.8 || !entry.aboard || c.freeCam || !cam.motion || v.removed || c.player?.vehicle !== v || Math.abs(v.speed) > .6) return false;
    if (t >= recheck) {
      if (!clear(eye)) return false;
      recheck = t + .25;
    }
    view.pos = eye;
    view.fwd = forward;
    view.fov = .82;
    return true;
  });
  // Let the callback end itself. Never clear a different scene's camera.
  return () => { active = false; };
}
