// Eating on the street: the plate in one hand, the skewer or fork in the other, bite after bite, and health that comes back with every bite.
import type { Actor } from '../../../core/types';
import { clamp, quat } from '../../../core/math';
import type { Game } from '../../game';
import type { Scr } from '../../script';
import { ITEMS } from '../../items';
import { T, ahead } from '../../util';
import { thing } from '../../acts/shapes';
import { DISH, serving, type Dish } from './menu';
import { effect, good, nourish } from './food';
import { model, type SaborModel } from './models';

const OURS = /^(plate_|hand_|skewer_|fork|brush|takeaway|thermal_box)/;
export const handle = (g: Game, id: string): any => OURS.test(id) ? model(g, id as SaborModel) : id;
export function attach(g: Game, a: Actor, id: string, bone: string, pos: number[] = [0, 0, 0], q?: number[], scale = 1): { remove(): void } { const h = handle(g, id); if (!h) return { remove() { } }; let r: any = null; try { r = (a as any).attach?.(h, bone, pos, q, scale); } catch (e) { console.warn('[sabor] attach', id, e); } return { remove() { try { r?.remove?.(); } catch { } r = null; } }; }
/** plate held level in front of the chest by the left hand, fork or skewer in the right one. For people who stand or sit still */
export function cutlery(g: Game, a: Actor, d: Dish, sit = false): { remove(): void } {
  if (d.plate === 'cup') return attach(g, a, 'cup', 'grip_r', [0, -.04, 0]);
  if (d.hand) return attach(g, a, d.plate, 'grip_r', [0, .01, .03]);
  const y = a.yaw ?? 0, k = (a.height ?? 1.7) / 1.72, h = (sit ? .8 : 1.13) * k, p = ahead(a.pos, y, sit ? .34 : .31, -.1, h), ours = OURS.test(d.plate), t = ours ? thing(g, handle(g, d.plate), p, quat.euler([0, 0, 0, 1], y, 0, 0)) : null, w = ours ? null : g.props.place(d.plate, p, y, { own: true, solid: false }); const tool = d.tool ? attach(g, a, d.tool, 'grip_r', d.tool === 'fork' ? FORK.pos : STICK.pos, d.tool === 'fork' ? FORK.q : STICK.q) : null, hand = ahead(p, y, -.01, -.02, -.03); a.ikL = hand;
  // the plate lies on the palm wherever the arm really ends up, and stays level
  const B: number[] = [0, 0, 0], q = quat.euler([0, 0, 0, 1], y, 0, 0), bone = (a as any).bonePos ? () => { try { (a as any).bonePos('grip_l', B); return Math.hypot(B[0] - hand[0], B[1] - hand[1], B[2] - hand[2]) < .3; } catch { return false; } } : null; const carry = t && bone ? g.spawnFlow('sabor plate', async f => { f.every(() => { if (bone()) t.set([B[0], B[1] + .03, B[2]], q); }); await f.until(() => false); }) : null;
  // fingers: the fork or stick stays in a closed hand whatever the arm is doing, the other hand lies flat under the plate
  const G: (string | null)[] | undefined = (a as any).grasp, had = G ? [G[0], G[1]] : []; if (G) { G[0] = 'flat'; if (tool) G[1] = 'pinch'; }
  return { remove() { carry?.end('eaten'); t?.remove(); w?.remove(); tool?.remove(); if (a.ikL === hand) a.ikL = null; if (G) { if (G[0] === 'flat') G[0] = had[0] ?? null; if (tool && G[1] === 'pinch') G[1] = had[1] ?? null; } } };
}
const FORK: { pos: number[]; q?: number[] } = { pos: [0, 0, .03] }, STICK: { pos: number[]; q?: number[] } = { pos: [0, 0, 0], q: [0, .7071, 0, .7071] };

/** the lead eats `id` where they stand. A blow or a thief knocks the plate down and frees the hands at once: what was eaten stays, the rest lies on the pavement. Returns the health that came back */
export async function eat(s: Scr, id: string, o: { yapa?: boolean; free?: boolean } = {}): Promise<number> {
  const g = s.g, P: any = s.ctx.player, item = ITEMS[id]; if (!P?.ent || !item) return 0; const d = DISH[id] ?? { item: id, name: item.name, list: 0, floor: 0, secs: 7, ...serving(id, item.kind === 'drink') }; const drink = item.kind === 'drink'; let healed = 0, spilt = false;
  await s.f.run('eat', async f => {
    const q = s.on(f), things = cutlery(g, P.ent, d); f.defer(() => things.remove()); P.lock?.('sabor_eat'); f.defer(() => P.unlock?.('sabor_eat')); P.play?.(drink ? ['drink', '$_drink_drinking'] : d.hand ? ['eat', 'eat_sandwich', 'eat_stand'] : ['eat_stand', 'eat'], { upper: true, loop: true, fade: .3 }); f.defer(() => P.unplay?.(.35)); f.defer(() => { P.ent.expression = undefined; });
    const secs = d.secs, steam = d.hot ? s.ctx.fx?.emitter?.('steam_food', { pos: [P.pos[0], P.pos[1] + 1.2, P.pos[2]], scale: .35, follow: P.ent }) : null; f.defer(() => steam?.stop()); let u = 0, given = 0, bite = .6, was = P.ent.hp ?? 100; f.defer(s.ctx.events.on('robbed' as any, () => { spilt = true; })); const from = was, steps = Math.max(1, good(item).hp + (o.yapa ? 10 : 0));
    await f.step('eat', f.poll(dt => { u += dt; const k = clamp(u / secs, 0, 1); if ((P.ent.hp ?? 100) < was - .5) spilt = true; if (spilt) return true; if ((k - given) * steps >= 1 || k >= 1) { nourish(P, item, k - given, o.yapa); given = k; } was = P.ent.hp ?? 100; if ((bite -= dt) <= 0) { bite = drink ? 1.6 : 2.1; q.sfx(drink ? 'drink' : 'eat', P.pos, { gain: .5 }); if (u > secs * .3) P.ent.expression = 'happy'; } return u >= secs; }, 'eat'));
    healed = Math.max(0, was - from); if (spilt) { q.sfx('dishes', P.pos, { gain: .8 }); return; } g.stat('meals', 1); s.ctx.events.emit('itemUsed', { id, table: true } as any);
  });
  if (spilt) { g.hud.toast(SPILT, { kind: 'bad', icon: 'food' }); return healed; } const e = effect(item, o.yapa); g.hud.toast(T(`${item.name.es}: ${e.es}`, `${item.name.en}: ${e.en}`), { kind: 'good', icon: 'food' }); return healed;
}
export const SPILT = T('¡Se te cayó el plato! Lo comido no te lo quita nadie.', 'You dropped the plate! Nobody can take what you already ate.');
