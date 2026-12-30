// The order for somebody else: a courier, a cold wind and a bag with the wrong name on it.
import type { BarrioEvent } from '../barrio';
import type { Game } from '../../game';
import { T, ahead, d2, floorAt } from '../../util';
import { recorded } from '../spoken';
import { ASKS, EATEN, FOUND } from './lines';
import { attach, eat } from './eat';
import { BAG, BOX } from './delivery';

/** set by index.ts: is an order of your own on its way? */
export const own = { busy: (_g: Game) => false };
export const wrong: BarrioEvent = {
  id: 'sabor_wrong', weight: 1, eligible: g => g.free && !own.busy(g) && !g.ctx.player?.vehicle && !(g.ctx.player as any)?.inside && g.clock.within(12, 23),
  run: async s => {
    const g = s.g, P: any = s.ctx.player; let at: number[] | null = null; for (let i = 0; i < 10 && !at; i++) { const p = ahead(P.pos, (P.yaw ?? 0) + Math.PI + (i - 5) * .35, 16 + i); p[1] = floorAt(s.ctx, p[0], p[2], P.pos[1] + .8); if (Math.abs(p[1] - P.pos[1]) < 1.2 && !g.inView(p, 40)) at = p; } if (!at) return;
    const b = s.npc('lost', 'sabor_lost', at, P.yaw ?? 0, { model: 'm_adult_13', sex: 'm', age: 'adult', seed: 9451, palette: { upper: 'orange', lower: 'black_denim' }, name: 'Repartidor' } as any), box = attach(g, b.a, 'thermal_box', 'spine3', BOX.pos, BOX.q), bag = attach(g, b.a, 'takeaway', 'grip_r', BAG.pos, BAG.q); s.f.defer(() => { box.remove(); bag.remove(); }); b.follow(P.ent, 1.6, true, true); const T0 = s.f.t; await s.f.poll(() => d2(b.pos, P.pos) < 2.2 || s.f.t - T0 > 30 || P.vehicle || !b.alive, 'finds you'); if (d2(b.pos, P.pos) > 2.6 || P.vehicle || !b.alive) return; b.stop(); b.gaze(P.ent);
    const say = (L: any) => g.dialog.speak(s.f, b.a, g.hud.t(T('Repartidor', 'Courier')), L, { id: recorded('repartidor', L.es) }); await say(ASKS);
    const k = await s.choice(T('No eres Karina.', 'You are not Karina.'), [T('Se equivocó. Llámela, debe estar esperando.', 'Wrong person. Call her, she must be waiting.'), T('Sí, soy yo. Karina. La de siempre.', 'Yes, that’s me. Karina. As ever.')], { who: g.hud.t(T('Repartidor', 'Courier')), label: 'sabor:wrong', timeout: 15, fallback: 0 });
    if (k === 1) { b.a.play({ clip: 'give_item', upper: true }); bag.remove(); await say(EATEN); P.give?.('lomo', 1); g.addRep(P.pos, -2, 'sabor_wrong'); g.hud.toast(T('Lomo saltado en la mochila. Sin cebolla, con culpa.', 'Stir-fried beef in your bag. No onion, some guilt.'), { icon: 'food' }); }
    else { await say(FOUND); b.a.play({ clip: 'give_item', upper: true }); g.addRep(P.pos, 2, 'sabor_wrong'); await eat(s, 'chicha'); }
    b.gaze(null); const out = ahead(b.pos, (P.yaw ?? 0) + 2.2, 30); void b.goTo(out, { speed: 2.4 }); await s.wait(6);
  },
};
