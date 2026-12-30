// peds: the people of the city. Contract: docs/runtime/peds.md
import type { Ctx, System } from '../../core/types'; import { Peds } from './hub'; import { PedService } from './service';
export default (ctx: Ctx): System => { const P = new Peds(ctx), S = new PedService(P); (ctx as any).peds = S; return { name: 'peds', async init() { await P.init(); S.start(); }, update(dt: number) { P.update(dt); }, lateUpdate(dt: number) { P.late(dt); } }; };
export type { Agent } from './agent'; export type { PersonCard } from './person'; export { PedService };
