// Player system: ctx.player and ctx.camera. Contract: docs/runtime/player.md
import type { Ctx, System } from '../core/types';
import { CameraRig } from './camera';
import { Player } from './player';
export { Player } from './player'; export { CameraRig } from './camera';
export default (ctx: Ctx): System => {
  const p = new Player(ctx), cam = new CameraRig(ctx, p); p.cam = cam; p.ladders.bind(p); ctx.player = p as any; ctx.camera = cam as any;
  return { name: 'player', init: () => p.init(), fixedUpdate: dt => p.fixedUpdate(dt), update: dt => { p.update(dt); p.glide.after(dt); }, lateUpdate: dt => cam.late(dt) };
};
