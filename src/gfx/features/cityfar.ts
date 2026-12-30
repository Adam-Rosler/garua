import type { Renderer } from '../renderer'; import type { Ctx } from '../../core/types';
/** The map of the whole city (public/data/city_height.gbin: sun shadows beyond the cascades, bounce light, openness of the sky, occlusion) belongs to the real world.
 *  Test scenes stand on their own floor at y = 0, 85 m below Miraflores: with the map they would lie at the bottom of a pit, so it is only used where the ground of the running world agrees with it. */
export default (r: Renderer, ctx: Ctx) => {
  let asked = false; const w = () => ctx.world as any;
  return { name: 'cityfar', pre() {
    if (asked || !(ctx.buildings || typeof w()?.groundY === 'function')) return;
    asked = true;
    r.city.load(ground => {
      const p = ctx.view.pos, g = w()?.groundY; let n = 0;
      if (typeof g !== 'function') return !!ctx.buildings && p[1] > ground(p[0], p[2]) - 9;
      for (const [x, z] of [[0, 0], [60, 0], [-60, 0], [0, 60], [0, -60]]) if (Math.abs(ground(p[0] + x, p[2] + z) - g.call(w(), p[0] + x, p[2] + z)) < 3) n++; // cliffs are finer than the map
      return n > 1;
    });
  } };
};
