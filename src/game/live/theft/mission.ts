// "El celular de Yesenia": the snatch as a small story of its own. Two ways to follow the phone, two ways to talk to whoever has it, the clock runs from the moment it is gone.
import type { Vehicle } from '../../../core/types';
import type { Game } from '../../game';
import type { ActDef, Spot } from '../../acts';
import { award, MEDAL, medalOf } from '../../acts/common';
import { LOOKS, type Body } from '../../cast';
import { Fail, type Scr } from '../../script';
import type { L, P3 } from '../../types';
import { T, ahead, d2, d3, lapTime, yawTo } from '../../util';
import { Loot } from './loot';
import { missionMedal } from './rules';
import { bikeBay, findSite, off, pass, type Site } from './site';
import { gang, hunt, quietStreet, snatch, spill, type Gang } from './moto';
import { afoot, clearFor, face, onFoot, recover, say, shout, slink, type Thief, type Words } from './crew';
import { W } from './lines';

export const ID = 'celular';
LOOKS.yesenia ??= { model: 'f_adult_04', sex: 'f', seed: 9261, palette: { upper: 'mustard', lower: 'mid_denim' }, idle: 'f_idle_waiting_01' };
const NAME = 'Yesenia', LOST = T('Se te fueron. El celular ya debe estar en otro distrito.', 'They got away. The phone must be in another district by now.');
/** kerbs of quiet blocks without a school in earshot */
export const SPOTS: Spot[] = [
  { id: 'porta', pos: [-253.4, NaN, 193.9], yaw: 2.707, mark: true }, { id: 'sandiego', pos: [627.1, NaN, -285.2], yaw: 1.634, mark: true },
];
/** metres before Yesenia where the two set off */
export const FROM = 60;
export const siteAt = (g: Game, p: ArrayLike<number>, o = {}): Site | null => findSite(g, [p[0], 0, p[2]], { max: 45, before: 42, after: 25, free: 9, ride: FROM, ...o });

/** quiet corner where the two of them look at what they got */
function hideout(g: Game, from: P3, k: Site): Site | null { for (const [min, max] of [[150, 240], [110, 320]]) { const h = findSite(g, from, { min, max, before: 16, after: 14, free: 6 }); if (h && h.lane !== k.lane) return h; } return null; }

/** the one behind jumps off with the phone, the driver leaves him there */
async function bail(s: Scr, G: Gang) {
  const v = G.moto; s.halt(v); (v as any).toSim?.(); let t = 0; await s.f.poll(dt => { t += dt; v.ctrl.throttle = 0; v.ctrl.brake = 1; return Math.hypot(v.vel?.[0] ?? 0, v.vel?.[2] ?? 0) < 2.2 || t > 2.4 || G.hand.out; }, 'brake'); v.ctrl.brake = 0;
  if (G.hand.out || !G.hand.b.a.seat) return; shout(s, G.driver, 'Choro', W.yesenia_bajate); G.hand.b.leaveSeat(); s.drive(v, { flee: s.me, style: 'race' }); s.g.later.push(v); s.cars.delete('choros');
}
/** on two wheels behind them */
async function byBike(s: Scr, G: Gang, loot: Loot, bike: Vehicle): Promise<Thief> {
  bike.locked = false; s.g.setGoal(T('Sube a la moto del primo y persíguelos', 'Take her cousin\'s bike and go after them')); s.blip({ pos: () => bike.pos, icon: 'moto', label: T('Moto prestada', 'Borrowed bike') });
  shout(s, s.people.get('yesenia') ?? null, NAME, W.yesenia_moto); s.music('chase', .85);
  s.side('mount', async q => { await q.f.step('mount', q.f.until(() => !!s.car || G.moto.removed, 'mount'), { do: 'enter', v: () => bike, seat: 0 }); if (s.car && !G.hand.out) s.g.setGoal(T('Persíguelos y recupera el celular', 'Chase them and get the phone back')); });
  const r = await hunt(s, G, loot, { keep: true, patience: 170 }); if (r === 'lost') throw new Fail(LOST);
  if (r === 'dropped') await bail(s, G); return G.hand;
}
/** the signal of the phone on the map, its battery on the clock */
async function byApp(s: Scr, G: Gang, loot: Loot, k: Site): Promise<Thief> {
  const g = s.g, h = hideout(g, k.stand, k); if (!h) return byBike(s, G, loot, s.cars.get('prestada')!);
  s.side('gone', async q => { G.rail.stop(); q.drive(G.moto, { flee: s.me, style: 'race' }); });
  shout(s, s.people.get('yesenia') ?? null, NAME, W.yesenia_senal);
  const clock = s.countdown(165, T('Batería del celular', 'Phone battery'), T('Se apagó el celular. Sin señal, no hay rastro.', 'The phone died. No signal, no trail.')); s.music('tension', .7);
  // The dot jumps from fix to fix, the way these apps do.
  const spot: P3 = [G.moto.pos[0], G.moto.pos[1], G.moto.pos[2]], goal = off(g, h, 0, .8); let ping = 0, parked = false; const b = s.blip({ pos: () => spot, icon: 'phone', color: 'amber', label: T('Última señal', 'Last signal'), route: true });
  s.f.every(dt => { if ((ping -= dt) > 0) return; ping = 4.5; const at = parked ? goal : G.moto.pos; for (let i = 0; i < 3; i++) spot[i] = at[i] + (i === 1 || parked ? 0 : (Math.random() - .5) * 14); s.sfx('ui_objective', undefined, { gain: .3 }); });
  g.setGoal(T('Sigue la señal del celular', 'Follow the signal of the phone'));
  const left = s.f.t; await s.f.until(() => (d2(G.moto.pos, s.pos) > 75 || s.f.t - left > 14) && !g.inView(G.moto.pos, 90), 'out of sight'); s.halt(G.moto);
  const py = h.yaw, by = off(g, h, 0, -.75); (G.moto as any).toSim?.(); for (const t of [G.driver, G.hand]) t.b.leaveSeat(); (G.moto as any).teleport?.(by, py); (G.moto as any).park?.(); G.moto.engineOn = false;
  G.hand.b.put(off(g, h, .7, .75), py + 2.2); G.driver.b.put(off(g, h, -.6, 1), py + 1); G.hand.a.play({ clip: 'm_cell_phone_textmessage', upper: true, loop: true } as any); G.driver.b.gaze(G.hand.b.a); parked = true; ping = 0;
  await s.goTo(goal, { r: 24, h: 8, goal: T('Sigue la señal del celular', 'Follow the signal of the phone'), icon: 'phone' }); b.remove();
  const near = () => d3(G.hand.pos, s.pos), i = await s.choice(T('Ahí están los dos, mirando el celular.', 'There they are, both looking at the phone.'), [T('Hacer que timbre', 'Make it ring'), T('Acercarte tranquilo', 'Walk up calmly')], { label: 'celular.approach', timeout: 12, fallback: 0 });
  if (i === 0) {
    clock.stop(); for (let n = 0; n < 3; n++) s.g.after(n * 1.1, () => { if (s.f.alive && loot.where === 'hand') s.sfx('phone_ring', G.hand.pos, { gain: 1.3 }); }); await s.wait(.9);
    G.hand.b.gaze(null); shout(s, G.hand, 'Choro', W.yesenia_apagalo); G.hand.a.stop(undefined, .15); await s.wait(.5);
  } else {
    g.setGoal(T('Camina hacia ellos, sin correr', 'Walk up to them, do not run')); let hasty = false; await s.f.step('walk up', s.f.until(() => { hasty ||= onFoot(s) ? s.speed > 3.1 && near() < 20 : near() < 13; return near() < 3.6 || hasty || G.hand.hits > 0 || G.hand.out; }, 'walk up'), { do: 'reach', pos: () => G.hand.pos, r: 3.2, by: 'foot' }); clock.stop();
    if (!hasty && !G.hand.out && !G.hand.hits) {
      G.hand.b.gaze(s.me); void G.hand.b.turnTo(s.pos); await say(s, G.hand, 'Choro', W.yesenia_que_miras);
      const poor = g.money < 20, c = await s.choice(T('¿Qué le dices?', 'What do you say?'), [{ ...T('Ese celular tiene dueña. El serenazgo ya viene.', 'That phone has an owner. The patrol is on its way.'), mood: 'tense' }, { ...T('Te doy S/ 20 por él y me voy.', 'S/ 20 for it and I am gone.'), mood: 'calm', disabled: poor }], { label: 'celular.talk', timeout: 14, fallback: 0 });
      if (c === 1) { g.addMoney(-20, T('Rescate de un celular', 'Ransom for a phone')); G.hand.a.stop(undefined, .2); await say(s, G.hand, 'Choro', W.yesenia_trato); loot.toss([G.hand.pos[0], G.hand.pos[1] + 1.1, G.hand.pos[2]], [(s.pos[0] - G.hand.pos[0]) * .8, 1.6, (s.pos[2] - G.hand.pos[2]) * .8]); s.vars.deal = true; return G.hand; }
      await say(s, G.hand, 'Choro', W.yesenia_serenazgo);
    }
  }
  if (G.driver.b.alive && !G.driver.out) void G.driver.b.goTo(ahead(G.driver.pos, yawTo(s.pos, G.driver.pos), 80), { speed: 4.7 }); return G.hand;
}

async function run(s: Scr, at: Spot) {
  const g = s.g; if (!onFoot(s)) throw new Fail(T('Acércate a pie.', 'Come on foot.'));
  const k = await clearFor(s, () => siteAt(g, at.pos)); if (!k) throw new Fail(T('Hay mucho carro estacionado. Vuelve en un rato.', 'Too many cars parked here. Come back in a while.'));
  const y = s.npc('yesenia', 'yesenia', k.stand, k.yaw + .9, { vital: T('Yesenia está herida. Esto se acabó.', 'Yesenia is hurt. This is over.'), name: NAME }); y.a.name = NAME; quietStreet(s, k);
  const bike = await s.car2('prestada', 'moto_400', bikeBay(g, k, pass(g, k, Math.min(FROM, k.s - 1), 25).path), k.yaw, { mode: 'parked', seed: 42, paint: [.03, .12, .2], locked: true }); const loot = new Loot(s, 'phone');
  g.setGoal(T('Habla con Yesenia', 'Talk to Yesenia')); loot.hold(y.a, 'r'); y.gaze(s.me);
  if (d2(s.pos, y.pos) > 2.6) await s.talk(y); void y.turnTo(s.pos);
  await say(s, y, NAME, W.yesenia_mapa);
  y.gaze(null); await s.go(y, k.stand, { speed: 1.7 }); y.stop(); void y.turnTo(k.yaw + .95); y.a.play({ clip: 'f_cell_phone_textmessage', upper: true, loop: true, fade: .25 });
  const G = await gang(s, k, { before: Math.min(FROM, k.s - 1), after: 25, speed: 10 }); s.music('tension', .5);
  await say(s, y, NAME, W.yesenia_derecha);
  let t0 = 0; const how = await snatch(s, G, { loot, prey: y.a.ragdoll ? null : y, after: x => { t0 = s.f.t; if (x === 'taken') { shout(s, y, NAME, W.yesenia_grito, 'scream'); g.setGoal(T('¡Jálalo de la moto si pasan junto a ti!', 'Pull him off the bike if they pass you!')); } } });
  if (how === 'spoiled') throw new Fail(T('Se asustaron y se fueron. Prueba otra vez.', 'They got scared and left. Try again.'));
  face(y, 'scared'); let th = G.hand;
  if (how === 'taken') {
    const i = await s.choice(T('¿Cómo lo recuperas?', 'How do you get it back?'), [{ ...T('¡Préstame la moto!', 'Lend me the bike!'), mood: 'tense' }, { ...T('Rastreemos la señal', 'Let us track the signal'), mood: 'calm' }], { label: 'celular.how', timeout: 7, fallback: 0 });
    th = i === 0 ? await byBike(s, G, loot, bike) : await byApp(s, G, loot, k);
  } else { slink(s, G.driver); g.hud.toast(T('¡Qué reflejos!', 'What reflexes!'), { kind: 'good' }); }
  if (loot.where === 'hand') {
    s.music('chase', .85); if (!th.out && !th.hits && await afoot(s, th, { goal: T('¡Se baja y corre! Alcánzalo', 'He is running! Catch him'), breath: s.vars.deal ? 5 : 13 }) === 'lost') throw new Fail(LOST);
    if (loot.where === 'hand') loot.toss([th.pos[0], th.pos[1] + 1, th.pos[2]], [Math.sin(th.a.yaw ?? 0) * 1.4, 1.8, Math.cos(th.a.yaw ?? 0) * 1.4]); if (!th.out) th.fall([0, 40, 0]);
  }
  if (!s.vars.deal && d2(th.pos, s.pos) < 12) {
    await th.rise(s, 1.6); th.b.stop(); th.a.play({ clip: 'hands_up_idle', loop: true, fade: .25 } as any); void th.b.turnTo(s.pos); await say(s, th, 'Choro', W.yesenia_jose);
    const i = await s.choice(T('Lo tienes. ¿Y ahora?', 'You have him. Now what?'), [{ ...T('Lárgate. Y búscate otra chamba.', 'Get lost. And find another job.'), mood: 'warm' }, { ...T('Te quedas hasta que llegue el serenazgo.', 'You stay until the patrol arrives.'), mood: 'calm' }], { label: 'celular.mercy', timeout: 10, fallback: 0 });
    th.a.stop(undefined, .2); if (i === 1) { s.sfx('whistle_police', s.pos, { gain: .9 }); th.a.play({ clip: 'hands_up_idle', loop: true } as any); g.addRep(s.pos, 3, 'vecino'); g.hud.toast(T('El serenazgo ya está en la esquina.', 'The patrol is already at the corner.'), { icon: 'police' }); s.vars.held = true; }
    else { shout(s, th, 'Choro', W.yesenia_perdon); void th.b.goTo(ahead(th.pos, yawTo(s.pos, th.pos), 60), { speed: 3.4 }); }
  }
  s.music('tension', .35); if (await recover(s, loot, y, { goal: T('Llévale el celular a Yesenia', 'Bring Yesenia her phone'), far: 900 }) !== 'back') throw new Fail(T('Te fuiste con el celular de Yesenia. Eso no se hace.', 'You left with Yesenia\'s phone. That is not done.'));
  s.music(null); const sec = s.f.t - t0, m = Math.max(1, missionMedal(sec)); y.a.play({ clip: 'cheer_01', upper: true, fade: .2 });
  await say(s, y, NAME, W.yesenia_gracias);
  const tip = await s.choice(T('Yesenia te quiere dar S/ 40.', 'Yesenia wants to give you S/ 40.'), [{ ...T('Gracias, me salva el día.', 'Thanks, that saves my day.'), mood: 'warm' }, { ...T('Guárdalo. Y guarda el celular también.', 'Keep it. And keep that phone in your pocket.'), mood: 'funny' }], { label: 'celular.tip', timeout: 12, fallback: 0 });
  if (tip === 0) g.addMoney(40, T('Yesenia, por su celular', 'Yesenia, for her phone')); else { g.addRep(s.pos, 5, 'vecino'); await say(s, y, NAME, W.yesenia_gaseosa); }
  g.addRep(s.pos, 6, 'vecino'); const best = g.acts.record(ID, sec, false); award(g, ID, m, [20, 30, 50], T('Rescate de celular', 'Phone rescue')); s.sting('passed');
  g.hud.toast(T(`${lapTime(sec)}${best ? ' · tu mejor tiempo' : ''}`, `${lapTime(sec)}${best ? ' · your best time' : ''}`), { title: MEDAL[m], icon: 'phone', kind: 'good' }); await s.wait(1.2);
}
const resolved = new WeakMap<Game, Spot[]>();
/** Snap Yesenia's host spots onto the live city's kerb site so marker, idle host, and mission start match in both surveys. */
function resolveSpots(g: Game): Spot[] {
  const cached = resolved.get(g);
  if (cached) return cached;
  const out = SPOTS.map(s => {
    const k = siteAt(g, s.pos) ?? findSite(g, [s.pos[0], 0, s.pos[2]], { max: 45, before: 12, after: 12, free: 4 });
    return k ? { ...s, pos: [k.stand[0], k.stand[1], k.stand[2]] as P3, yaw: k.yaw } : s;
  });
  resolved.set(g, out);
  return out;
}
export const celular: ActDef = {
  id: ID, kind: 'errand', icon: 'phone', r: 2.2, mark: true, title: T('El celular de Yesenia', 'Yesenia\'s phone'), label: T('Hablar con Yesenia', 'Talk to Yesenia'),
  desc: T('Dos en moto, un arranchón y nueve por ciento de batería. Recupera el celular a tu manera.', 'Two on a motorcycle, one snatch and nine per cent of battery. Get the phone back your way.'),
  host: { id: 'yesenia', clip: 'f_idle_waiting_01' }, spots: resolveSpots, run, total: 3, done: g => medalOf(g, ID), best: g => g.acts.best[ID] ? T(lapTime(g.acts.best[ID]), lapTime(g.acts.best[ID])) : undefined,
};
export type { L, Body }; export { spill };
