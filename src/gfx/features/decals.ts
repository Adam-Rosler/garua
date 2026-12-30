// Decals (src/fx/decals.ts) as a render feature: between ambient occlusion and lighting
import type { Renderer } from '../renderer'; import type { Ctx } from '../../core/types'; import { decals } from '../../fx/decals';
export const order = 10; export default (gfx: Renderer, ctx: Ctx) => decals(gfx, ctx);
