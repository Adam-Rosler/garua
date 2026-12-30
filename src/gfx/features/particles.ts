import type { Renderer } from '../renderer'; import type { Ctx } from '../../core/types'; import { particles } from '../../fx/particles';
/** GPU particles (area gfx-fx): see src/fx/particles.ts and docs/runtime/gfx-fx.md */
export const order = 200;
export default (gfx: Renderer, ctx: Ctx) => particles(gfx, ctx);
