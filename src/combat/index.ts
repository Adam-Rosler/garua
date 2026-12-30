// combat + police + emergency services. Contract: docs/runtime/combat.md
import type { Ctx, System } from '../core/types'; import { Combat } from './hub'; import { Police } from './police/index'; import { Emergency } from './rescue/index';
export type { Combat } from './hub'; export type { Police } from './police/index'; export type { Emergency } from './rescue/index';
export default (ctx: Ctx): System & { hub: Combat; police: Police; emergency: Emergency } => {
  const hub = new Combat(ctx); ctx.combat = hub as any; const police = new Police(ctx, hub); ctx.police = police as any; const emergency = new Emergency(ctx, hub); (ctx as any).emergency = emergency;
  return { name: 'combat', hub, police, emergency, init: () => { void hub.gear.ready; }, fixedUpdate: dt => { hub.fixed(dt); emergency.fixed(dt); }, update: dt => { hub.update(dt); police.update(dt); emergency.update(dt); } } as any;
};
