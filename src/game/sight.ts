// The picture opens on a finished view: what stands around the CAMERA (not around the player) has arrived in its near version.
import type { Ctx } from '../core/types';
/** longest wait before the picture opens anyway, ms. The far copies stand in for whatever is still on its way */
export const LIMIT = 4000;
/** everything one sees from here is there: landmarks, houses, plants, furniture, and their textures are no smears */
export function clear(c: Ctx): boolean {
  const p = c.view?.pos, w: any = c.world, t: any = c.gfx?.tex; if (!p) return true;
  if (w?.complete && !w.complete(p)) return false;
  if ((c.buildings as any)?.ready && !(c.buildings as any).ready(p, 25)) return false;
  return !(t && (t.visibleMissing || t.smeared));
}
/** waits until the view is clear. `cut`: the camera has been put somewhere else, the renderer first has to say what it needs there */
export async function sight(c: Ctx, cut: () => boolean, valid: () => boolean = () => true, limit = LIMIT): Promise<void> {
  const t0 = performance.now(), n = c.time?.frame ?? 0; let good = 0;
  while (valid() && performance.now() - t0 < limit) {
    // Two looks in a row: a model that has just arrived asks for its textures one frame later.
    good = clear(c) ? good + 1 : 0;
    if (good >= 2 && (c.time?.frame ?? 0) - n >= (cut() ? 4 : 2)) return;
    await new Promise(r => setTimeout(r, 16));
  }
}
