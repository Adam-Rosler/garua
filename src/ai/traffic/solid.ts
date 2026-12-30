// What stands beside the road and does not give way: poles, trees, benches, bins, kiosks. Taken from ctx.world; without a world (tests) there is nothing.
import type { Ctx } from '../../core/types';
const P = [0, 0, 0], R: any[] = [];
/** Calls put for every standing thing within r metres of (x, z) at about the height y: its place, half its thickness at the foot in m (a mast with a long arm counts as its pole), and whether it is a broad thing (a kiosk, a shelter) */
export function solids(ctx: Ctx, x: number, y: number, z: number, r: number, put: (q: any, thick: number, broad: boolean) => void) {
  const W: any = ctx.world; if (!W?.propsNear) return; P[0] = x; P[1] = y; P[2] = z; W.propsNear(P, r, R); for (const q of R) { if (q.state !== 'up' || q.height < .3 || Math.abs(q.pos[1] - y) > 1.6) continue; const s = q.def?.size, k = q.scale || 1, t = q.tree ? q.tree.trunkRadius + .08 : s ? Math.min(s[0], s[2]) / 2 * k : .15; put(q, Math.max(.08, t), !q.tree && t >= .7); } R.length = 0; }
