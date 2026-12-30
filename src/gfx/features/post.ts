// Camera and lens effects (src/fx/post.ts) as a render feature: on the finished picture, after particles
import type { Renderer } from '../renderer';
import type { Ctx } from '../../core/types';
import { lens } from '../../fx/post';
export const order = 300;
export default (gfx: Renderer, ctx: Ctx) => lens(gfx, ctx);
