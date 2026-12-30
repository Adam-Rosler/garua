// System factory of the game area. The service is published at once; everything that needs the other systems happens in init() and later.
import type { Ctx, System } from '../core/types'; import { Game } from './game';
export default (ctx: Ctx): System => { const g = new Game(ctx); ctx.game = g as any; return { name: 'game', async init() { await g.init(); g.bind(); g.snapshot(); }, fixedUpdate(dt) { g.fixed(dt); }, update(dt) { g.update(dt); g.bot.update(dt); } }; };
export type { Game };
