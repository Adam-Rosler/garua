// 3 · Fin de mes. The same shore at dawn. What was put in the envelope walks towards its owner.
import type { ActDef, Spot } from '../../acts';
import type { Body } from '../../cast';
import type { Scr } from '../../script';
import { quiet } from '../../flow';
import type { P3 } from '../../types';
import { T, ahead, d2, floorAt, yawTo } from '../../util';
import { cart } from './cupo';
import { ask, aside, beaten, book, brawl, expect, face, flat, gone, inHand, memo, note, present, ref, say, stage, talk, within, type Fin } from './kit';
import { person } from './people';
import { SEA, Y, at as corner, on as above, raw } from './shore';
import './lines';

const Q: P3 = raw(30, 22, 3), N: P3 = raw(57, 24, 3);
/** On the walk, with the whole beach in view. */
export const BEACH: Spot = { id: 'orilla', pos: raw(-20, -1.5), yaw: yawTo(raw(-20, -1.5), Q) };
const ESCAPE: P3[] = [raw(22, 9), raw(12, 0), raw(0, -2), raw(-14, -2), raw(-28, -2), raw(-42, -2), raw(-56, -2), raw(-70, -2)];
export const BAG = 640;

const on = (s: Scr, p: P3, f = 0, r = 0, u = 0, yaw = SEA) => above(s, p, yaw, f, r, u);
/** The lead comes down from the road; he stands at the water's edge. */
async function arrive(s: Scr) {
  s.shot({ from: on(s, BEACH.pos, -5, .9, 2.1, BEACH.yaw), to: on(s, BEACH.pos, -2.6, .75, 1.75, BEACH.yaw), look: flat(Q, 1.4), fov: 42, fovTo: 32, dur: 6, ease: 'io', hand: .25 });
  s.sfx('gull_call', Q, { gain: .6 });
  await s.wait(3.4);
}

async function signed(s: Scr, quincena: Body): Promise<Fin> {
  const nieves = person(s, 'nieves', on(s, N), yawTo(N, Q));
  await present(s, quincena, nieves);
  const give = s.cine.take(); s.f.defer(give);
  const phone = inHand(s, quincena, 'phone', { bone: 'grip_r', pos: [.012, .012, .012] });
  quincena.a.yaw = SEA; quincena.put(quincena.pos, SEA);
  quincena.a.play({ clip: 'm_cell_phone_talk_01', loop: true, upper: true });
  await s.scene('deuda fin', async t => {
    t.every(() => {
      const a: any = quincena.a;
      if (a.layers && !a.layers.some((l: any) => l.wt > 0 && l.name === 'm_cell_phone_talk_01')) {
        a.play({ clip: 'm_cell_phone_talk_01', loop: true, upper: true, fade: .05 });
      }
    });
    await arrive(t);
    t.shot({ from: on(s, Q, 1.7, -1, 1.55), to: on(s, Q, 1.45, -.8, 1.55), look: quincena.a, fov: 28, dur: 9, ease: 'lin', hand: .3, focus: quincena.a, aperture: .7 });
    const [a, b] = s.g.dialog.ids('deuda_fin_mama');
    await t.say(a);
    nieves.a.gait.speed = 0;
    void nieves.goTo(on(s, Q, -1, -14), { speed: .9, straight: true });
    t.shot({ from: on(s, Q, .8, 1.5, 1.4), look: () => flat(nieves.pos, 1.3), fov: 24, dur: 5, hand: .3, aperture: .6 });
    await t.say(b);
    t.shot(s.cine.single(s.me, null, { close: true, dur: 6 }));
    await say(t, 'fin_duda');
  }, { end: () => { nieves.stop(); } });
  s.shot({ from: on(s, BEACH.pos, -1.1, .55, 1.7, BEACH.yaw), look: flat(Q, 1.1), fov: 26, dur: 16, hand: .3 });
  const n = await ask(s, T('Todavía no la ha visto.', 'He hasn’t seen her yet.'), [
    { ...T('Quedarte callado', 'Say nothing'), mood: 'tense' },
    { ...T('Gritarle que corra', 'Shout at him to run'), mood: 'warm' },
  ], { who: '', label: 'deuda final' });

  if (n === 0) {
    s.music('sad', .5);
    await s.scene('deuda callar', async t => {
      nieves.put(on(s, BEACH.pos, 2.4, .8), SEA);
      t.faceMe(nieves.pos);
      t.shot(s.cine.single(nieves.a, s.me, { close: true, dur: 5 }));
      await say(t, 'fin_pasa');
      void nieves.goTo(on(s, Q, -4), { speed: 1.2 });
      // Only the lead's face. What happens on the beach is never shown.
      const eye = s.me;
      t.shot({ ...s.cine.single(eye, null, { close: true, dur: 10 }), fovTo: 17 });
      s.me.expression = 'sad';
      await t.wait(5.2);
      s.music(null);
      s.g.cast.drop(quincena); s.people.delete('quincena');
      s.sfx('gun_far', Q);
      s.sfx('gull_flock', Q, { delay: .25 });
      s.me.expression = 'scared';
      phone.remove();
      const pyaw = Y + .35;
      const p = on(s, Q, .2, .1);
      const pEnd = ahead(p, pyaw, -.153);
      p[1] = Math.max(p[1], floorAt(s.ctx, pEnd[0], pEnd[2], p[1] + 1)) + .028;
      t.prop('phone_hand', p, pyaw, { solid: false, own: true, pitch: -Math.PI / 2 });
      await t.wait(3.2);
      const pc = ahead(p, pyaw, -.076);
      t.shot({ from: on(s, pc, -.55, .22, .28), to: on(s, pc, -.42, .17, .22), look: flat(pc, .01), fov: 28, dur: 7, ease: 'lin', hand: .1, clear: false, aperture: .8 });
      await t.wait(1.2);
      await t.say('deuda_fin_alo');
      await t.wait(1.5);
      nieves.put(on(s, BEACH.pos, 2, .5), yawTo(on(s, BEACH.pos, 2, .5), s.pos));
      s.music('sad', .5);
      t.shot(s.cine.single(nieves.a, s.me, { dur: 6 }));
      await say(t, 'fin_recado');
      void nieves.goTo(on(s, BEACH.pos, -8, -14), { speed: 1.3 });
      t.shot(s.cine.single(s.me, null, { close: true, dur: 6 }));
      await say(t, 'fin_dejo');
      t.shot({ from: on(s, BEACH.pos, -3, -1.4, 1.8), to: on(s, BEACH.pos, -8, -3, 3.6), look: () => flat(s.pos, 1.3), fov: 38, dur: 8, ease: 'io', hand: .15, subjects: [s.me] });
      await t.wait(4.5);
    }, { end: () => { if (s.people.has('quincena')) { s.g.cast.drop(quincena); s.people.delete('quincena'); } } });
    s.me.expression = undefined;
    s.g.addRep('costaverde', -8, 'deuda');
    return 'firmado';
  }

  give();
  s.music('chase', .85);
  nieves.put(on(s, N), yawTo(N, Q));
  void nieves.goTo(on(s, Q, 0, 2.2), { speed: 1.25, straight: true });
  const shout = aside(s, 'fin_corre');
  const clock = s.countdown(22, T('Nieves llega en', 'Nieves arrives in'), T('Nieves llegó primero. El sobre estaba pagado.', 'Nieves got there first. The envelope was paid for.'));
  await s.goTo(() => quincena.pos, { goal: T('Llega hasta Quincena antes que ella', 'Reach Quincena before she does'), r: 2.6, by: 'foot', h: 6, route: false });
  clock.stop();
  nieves.stop();
  await shout.end();
  await s.scene('deuda arrepentido', async t => {
    phone.remove();
    quincena.a.stop('m_cell_phone_talk_01', .2);
    s.music('sad', .45);
    // the lead ends up between the two of them
    nieves.put(on(s, Q, .2, 3.4), yawTo(on(s, Q, .2, 3.4), Q));
    await t.walkMe(on(s, Q, .1, 1.3), yawTo(Q, on(s, Q, .2, 3.4)), 3);
    face(quincena, nieves.pos);
    quincena.a.play({ clip: 'hands_up', loop: true, fade: .2 });
    t.shot({ from: on(s, Q, -3.6, .4, 1.5), to: on(s, Q, -3.1, .9, 1.5), look: flat(on(s, Q, 0, 1.6), 1.35), fov: 36, dur: 5, ease: 'lin', hand: .4, subjects: [quincena.a, s.me, nieves.a] });
    await t.wait(1.6);
    s.cine.cover([nieves.a, s.me], { wideFirst: false });
    await say(t, 'fin_tarde_nieves');
    await t.say(ref(t, 'fin_tarde'));
    s.sfx('paper', nieves.pos);
    s.sfx('paper', nieves.pos, { delay: .35 });
    void nieves.goTo(on(s, N), { speed: 1.25, straight: true });
    t.shot({ from: on(s, Q, -1.2, -1.6, 1.6), look: () => flat(nieves.pos, 1.2), fov: 30, dur: 4, hand: .3, clear: false });
    await t.wait(2);
    // on the cut she is already well down the beach
    nieves.put(on(s, Q, 1, 14));
    void nieves.goTo(on(s, N), { speed: 1.25, straight: true });
    quincena.a.stop('hands_up', .4);
    face(quincena, s.pos);
    t.faceMe(quincena.pos);
    await talk(t, 'fin_quincena_llora', [quincena, s.me]);
    s.sfx('coins', Q);
    t.shot({ from: on(s, Q, -5, 1, 1.8), to: on(s, Q, -7, 1.6, 2.6), look: flat(on(s, Q, 1, .6), 1.2), fov: 40, dur: 6, ease: 'io', hand: .15, subjects: [quincena.a, s.me] });
    await t.wait(2.6);
  });
  await giveBack(s);
  s.g.addRep('costaverde', 8, 'deuda'); s.g.addRespect(1);
  return 'arrepentido';
}

/** Morning at the cart: the bag goes back to the people who filled it. */
async function giveBack(s: Scr) {
  await s.black(true, .5);
  gone(s, 'quincena', 'fideo', 'nieves');
  s.hour(6.5);
  await s.place(corner(s, -6.1, -1.9), Y, { fade: false });
  cart(s);
  const pocha = person(s, 'pocha', corner(s, -3.75, -1.7), Y + Math.PI);
  s.prop('bag_money', corner(s, -5.2, -3.5, .45), .4, { own: true, solid: false });
  await present(s, pocha);
  await s.wait(.4);
  const give = s.cine.take(); s.f.defer(give);
  await s.scene('deuda devolver', async t => {
    s.music('calm', .5);
    t.shot({ from: corner(s, -11, -3.2, 1.5), to: corner(s, -9.4, -3, 1.5), look: flat(corner(s, -4.6, -1.6), 1.45), fov: 36, dur: 5, ease: 'io', hand: .25, subjects: [pocha.a, s.me] });
    await t.wait(2.2);
    await talk(t, 'fin_devuelve', [pocha, s.me], { side: 1 });
    await t.wait(.8);
  });
  give();
}

async function fight(s: Scr, quincena: Body): Promise<Fin> {
  const M = memo(s.g), fideo = person(s, 'fideo', on(s, Q, -.7, 1.7), SEA + Math.PI);
  const nieves = M.trato === 'vuelo' ? person(s, 'nieves', on(s, Q, -9, 7), SEA) : null;
  await present(s, quincena, fideo, ...(nieves ? [nieves] : []));
  const give = s.cine.take(); s.f.defer(give);
  const mark = on(s, Q, -4.4, .4);
  await s.scene('deuda ajuste', async t => {
    await arrive(t);
    await s.place(mark, SEA, { fade: false });
    face(quincena, s.pos); face(fideo, quincena.pos);
    await talk(t, 'fin_cojudo', [quincena, s.me, fideo], { wide: true });
    if (nieves) {
      face(nieves, s.pos);
      t.shot({ from: ahead(nieves.pos, nieves.a.yaw ?? 0, 2.1, .7, 1.5), look: nieves.a, fov: 28, dur: 4, hand: .3, focus: nieves.a, aperture: .7 });
      await say(t, 'fin_nieves_mira');
    }
    if (nieves || M.cupo === 'labia') {
      t.shot(s.cine.single(fideo.a, quincena.a, { close: true, dur: 4 }));
      await say(t, 'fin_fideo_no');
      quiet(t.go(fideo, on(s, Q, -14, 12), { speed: 1.7 }));
      await t.wait(.8);
    }
  }, { end: async () => { if (d2(s.pos, mark) > 3) await s.place(mark, SEA, { fade: false }); face(quincena, s.pos); face(fideo, s.pos); } });
  give();
  s.music('chase', .7);
  const men = nieves || M.cupo === 'labia' ? [quincena] : [quincena, fideo];
  await brawl(s, men, T('Cierra la cuenta con Quincena', 'Settle the account with Quincena'), { hp: 105, skill: .45 });
  const back = s.cine.take(); s.f.defer(back);
  s.music('night', .35);
  await s.black(true, .25);
  await s.place(on(s, Q, -2.4, .3), SEA, { fade: false });
  s.prop('bag_money', on(s, Q, -.95, -.75), SEA, { own: true, solid: false });
  await s.scene('deuda vencido', async t => {
    beaten(quincena, on(s, Q), s.pos);
    await talk(t, 'fin_vencido', [quincena, s.me], { side: 1 });
  });
  s.shot({ from: on(s, Q, -2.7, -1.5, 1.15), look: flat(on(s, Q, -.6, -.4), .35), fov: 36, dur: 14, hand: .2 });
  const n = await ask(s, T('Seiscientos cuarenta soles, en monedas.', 'Six hundred and forty soles, in coins.'), [
    { ...T('Devolverlos, puesto por puesto', 'Give it back, stall by stall'), mood: 'warm' },
    { ...T('Quedártelos', 'Keep it'), mood: 'tense' },
  ], { who: '', label: 'deuda bolsa' });
  if (n === 0) {
    back();
    await giveBack(s);
    s.g.addRep('costaverde', 10, 'deuda'); s.g.addRespect(1);
  } else {
    await s.scene('deuda quedar', async t => {
      s.sfx('coins', s.pos);
      t.shot(s.cine.single(s.me, null, { close: true, dur: 7 }));
      await say(t, 'fin_queda');
      await t.wait(.8);
    });
    s.g.addMoney(BAG, T('La bolsa de Quincena', 'Quincena’s bag'));
    s.g.addRep('costaverde', -6, 'deuda');
  }
  return 'limpio';
}

async function wired(s: Scr, quincena: Body): Promise<Fin> {
  expect(s, 'f_business_03'); // Tello
  await present(s, quincena);
  const give = s.cine.take(); s.f.defer(give);
  const mark = on(s, Q, -1.9);
  await s.scene('deuda micro', async t => {
    await arrive(t);
    await s.place(mark, SEA, { fade: false });
    t.faceMe(quincena.pos);
    face(quincena, s.pos);
    await talk(t, 'fin_charla', [quincena, s.me], { wide: true });
  }, { end: async () => { if (d2(s.pos, mark) > 2) await s.place(mark, SEA, { fade: false }); s.faceMe(quincena.pos); face(quincena, s.pos); } });
  // Tello needs his own voice on the record. Every wrong question costs trust.
  const rounds = [
    { q: T('Tello está grabando. Que hable.', 'Tello is recording. Get him talking.'), good: T('«Quiero trabajar contigo.»', '“I want to work with you.”'), bad: T('«¿Quién es José?»', '“Who is José?”'), then: 'fin_charla_1' },
    { q: T('Está midiendo cuánto vales.', 'He’s working out what you’re worth.'), good: T('«Más de lo que crees. ¿Y tú, cuántos puestos?»', '“More than you think. How many stalls have you got?”'), bad: T('«¿Para qué quieres saber?»', '“What’s it to you?”'), then: 'fin_charla_2' },
  ];
  let trust = 2;
  for (const [i, r] of rounds.entries()) {
    s.shot(s.cine.single(quincena.a, s.me, { dur: 14 }));
    const order = i ? [r.bad, r.good] : [r.good, r.bad];
    const n = await ask(s, r.q, order.map(o => ({ ...o, mood: 'calm' as const })), { who: 'quincena', label: `deuda charla ${i}` });
    const right = order[n] === r.good;
    if (!right) trust--;
    await s.scene('deuda charla', t => talk(t, right ? r.then : 'fin_charla_mal', [quincena, s.me]));
    if (!trust) break;
  }
  await s.scene('deuda circulina', async t => {
    s.sfx('siren_blip', BEACH.pos, { gain: .5 });
    t.shot(s.cine.single(quincena.a, s.me, { close: true, dur: 4 }));
    await say(t, 'fin_charla_ya');
    void quincena.goTo(ESCAPE[0], { speed: 4.6 });
    await t.wait(.7);
  });
  give();
  s.music('chase', .85);
  quincena.stop();
  if (trust < 2) quincena.put(on(s, ESCAPE[0]));
  await s.pursue(quincena, trust === 2 ? ESCAPE : ESCAPE.slice(1), { tire: trust === 2 ? 14 : 24, goal: T('Alcanza a Quincena', 'Catch Quincena'), lost: T('Quincena se perdió entre los carros.', 'Quincena got lost in the traffic.') });
  const back = s.cine.take(); s.f.defer(back);
  s.music('night', .35);
  await s.scene('deuda tello', async t => {
    within(s, quincena);
    quincena.a.play({ clip: 'kneel', loop: true, fade: .3 });
    const toward = yawTo(quincena.pos, s.pos), side = ahead(quincena.pos, toward, .7, 1.5);
    side[1] = floorAt(s.ctx, side[0], side[2], quincena.pos[1] + .6);
    const tello = t.npc('tello', 'tello', side, yawTo(side, s.pos));
    t.faceMe(tello.pos);
    t.shot({ from: ahead(quincena.pos, toward, 4.4, -1.6, 1.5), to: ahead(quincena.pos, toward, 3.8, -1.2, 1.5), look: flat(ahead(quincena.pos, toward, .6, .6), 1.15), fov: 36, dur: 5, ease: 'lin', hand: .35, subjects: [quincena.a, tello.a, s.me] });
    await t.wait(1.8);
    await talk(t, 'fin_tello', [tello, s.me], { side: 1 });
    await t.wait(.7);
  });
  s.g.addRep('costaverde', 9, 'deuda'); s.g.addRespect(2);
  return 'soplo';
}

async function run(s: Scr) {
  const g = s.g, M = memo(g), deal = M.trato ?? 'limpio';
  s.music('night', .35);
  await stage(s, { hour: 6.1, weather: 'clear', pos: BEACH.pos, yaw: BEACH.yaw });
  const quincena = person(s, 'quincena', on(s, Q), SEA);
  const fin = deal === 'firma' ? await signed(s, quincena) : deal === 'soplo' ? await wired(s, quincena) : await fight(s, quincena);
  M.fin = fin;
  note(book(g).fins, fin);
  s.sting('discovery');
  const last = {
    firmado: T('El lunes viene otro. José ya lo eligió.', 'There’s a new one on Monday. José has already picked him.'),
    arrepentido: T('Quincena se fue. José, no.', 'Quincena is gone. José is not.'),
    limpio: T('Quincena perdió. José puso el precio.', 'Quincena lost. José set the price.'),
    soplo: T('Quincena cayó. Falta la firma: José.', 'Quincena is down. The signature is still out there: José.'),
  }[fin];
  g.hud.toast(last, { title: T('Fin de mes', 'End of the month'), kind: fin === 'firmado' ? 'bad' : 'good' });
}

export const amanecer: ActDef = {
  id: 'deuda_amanecer', kind: 'errand', icon: 'viewpoint', mark: true, r: 2.6,
  title: T('Fin de mes', 'End of the month'),
  desc: T('Quincena cobra al amanecer, en la orilla. Lo que firmaste, o no firmaste, llega a la misma hora.', 'Quincena collects at dawn, by the water. Whatever you signed, or didn’t, arrives at the same time.'),
  label: T('Esperar el amanecer', 'Wait for dawn'),
  unlocked: g => book(g).tratos.length > 0,
  off: g => !memo(g).trato,
  spots: () => [BEACH], run, done: g => book(g).fins.length, total: 4,
  best: g => { const f = memo(g).fin; return f ? ({ firmado: T('Lo dejaste pasar', 'You let it happen'), arrepentido: T('Te arrepentiste', 'You changed your mind'), limpio: T('Cuentas claras', 'Accounts settled'), soplo: T('Tello lo tiene', 'Tello has him') })[f] : undefined; },
};
