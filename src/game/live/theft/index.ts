// Street thefts: two activities in the agenda and three things that may simply happen. Adults only, never near a school, nothing here shows how it is done.
import type { Game } from '../../game';
import type { BarrioModule } from '../barrio';
import { arrebato, mySite } from './moto';
import { lunas, standing } from './luna';
import { llantas } from './llanta';
import { celular } from './mission';
import { ronda } from './ronda';
import { awayFromSchools, findSite, type SiteOpt } from './site';

/** free roaming in a street where nobody is looking for the player */
const calm = (g: Game) => {
  const P: any = g.ctx.player, s = P?.ent; if (!s || !g.free || (g.ctx.police?.level ?? 0) > 0 || s.ragdoll || (g.dialog as any).now) return false;
  if (P.vehicle ? Math.hypot(s.vel?.[0] ?? 0, s.vel?.[2] ?? 0) > 9 || !/car|truck|moto|bicycle/.test(P.vehicle.type) : P.mode !== 'foot') return false;
  return !g.ctx.interiors?.at?.(s.pos);
};
const room = (g: Game, o: SiteOpt) => !!findSite(g, g.pos, { hidden: true, ahead: g.pos, ...o });
const scr = (g: Game) => { const v = g.ctx.player?.vehicle ?? null; return { g, pos: g.pos, car: v, speed: v ? Math.hypot(v.vel?.[0] ?? 0, v.vel?.[2] ?? 0) : 0 }; };
export const theft: BarrioModule = {
  activities: () => [celular, ronda],
  events: [
    { id: 'arrebato', weight: 1, eligible: g => calm(g) && !g.ctx.player?.vehicle && (room(g, { min: 15, max: 62 }) || !!mySite(scr(g))), run: arrebato },
    { id: 'lunas', weight: .8, eligible: g => calm(g) && (standing(scr(g)) ? g.money >= 20 && awayFromSchools(g, g.pos) : room(g, { min: 15, max: 60, before: 22, after: 18, free: 8 })), run: lunas },
    { id: 'llantas', weight: .7, eligible: g => calm(g) && room(g, { min: 20, max: 66, before: 24, after: 24, free: 11 }), run: llantas },
  ],
};
