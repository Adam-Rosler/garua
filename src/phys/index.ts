// Physics system: ctx.physics. See docs/runtime/physics.md
import type { Ctx, System } from '../core/types';
import { Phys } from './service';
export { Phys } from './service';
export default (ctx: Ctx): System => {
  const p = new Phys(ctx); ctx.physics = p;
  return { name: 'physics', init: async () => { await p.init(); const d = ctx.params.get('physdebug'); if (d !== null) await p.debug(d); }, fixedUpdate: dt => p.step(dt), update: () => p.present() };
};
