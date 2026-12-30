// 2 · Se hace trámite. An office on the beach: a desk, a lamp, a stamp and Miss Nieves.
import { displayName, ownOf } from '../../../player/identity';
import type { ActDef, Spot } from '../../acts';
import type { AskOption } from '../../hud';
import type { Scr } from '../../script';
import { quiet } from '../../flow';
import type { P3 } from '../../types';
import { T, ahead, floorAt, soles, yawTo } from '../../util';
import { ask as pick, aside, book, brawl, face, flat, gone, inHand, lamp, memo, note, pay, present, say, stage, talk, type Trato } from './kit';
import { person } from './people';
import { O, on } from './shore';
import './lines';

/** On the dry edge above the pebbles (2022 aerial photo: the pebbles begin right in front of it); yaw looks out over the water to the lights across the bay. */
const D: P3 = [-344, 4.44, 1218], Y = .55, BACK = Y + Math.PI;
export const DESK: Spot = { id: 'mesa', pos: ahead(D, Y, -4.6, 0), yaw: Y };
/** Back along the beach towards the cart. */
export const WAY: P3[] = [14, 30, 45, 60, 76, 90].map(d => ahead(D, yawTo(D, O), d));
export const BASE = 900;
/** What the fortnight did to the bill. */
export const discount = { puno: 150, plata: 150, labia: 150 } as const;

const at = (s: Scr, f: number, r: number, u = 0): P3 => on(s, D, Y, f, r, u);

function office(s: Scr) {
  const top = .76;
  s.prop('desk_home', at(s, 0, 0), BACK, { own: true });
  s.prop('ph:chair_carved', at(s, .85, .02), BACK, { own: true, solid: false });
  s.prop('ph:lantern_brass', at(s, .06, -.4, top), BACK, { own: true, solid: false });
  s.prop('ph:notebook_open', at(s, .1, .12, top), BACK, { own: true, solid: false });
  s.prop('ph:pencil_cup', at(s, .18, .42, top), BACK, { own: true, solid: false });
  const mine = s.item('envelope', at(s, -.18, .2, top + .004), BACK + .12), blank = s.item('envelope', at(s, -.18, -.12, top + .004), BACK - .08);
  // the name on the first envelope
  const name = ownOf(s.ctx) ? displayName(s.ctx).toUpperCase() : s.who === 'teo' ? 'T. ZÁRATE' : 'M. HUAMÁN';
  const label = s.sheet(at(s, -.18, .2, top + .0135), BACK + .12, .17, .075, (c, w, h) => {
    c.fillStyle = '#e6dcc0'; c.fillRect(0, 0, w, h);
    c.fillStyle = '#16202e'; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.font = `600 ${h * .36}px "Garua Press", Georgia, serif`;
    c.fillText(name, w / 2, h * .54, w * .88);
  }, { kind: 'matte', res: 1600, pitch: -Math.PI / 2 });
  const flame = lamp(s, at(s, -.02, -.4, top + .3), [30, 20, 11], 8), fill = lamp(s, at(s, -.9, 1.9, 2.5), [30, 29, 30], 7), backFill = lamp(s, at(s, -.8, -1.6, 2.2), [22, 18, 14], 7);
  return { mine: { remove() { mine.remove(); label.remove(); } }, blank, dark: () => { flame(); fill(); backFill(); }, top };
}

async function run(s: Scr) {
  const g = s.g, M = memo(g), who = s.who, teo = who === 'teo';
  s.music('tension', .35);
  await stage(s, { hour: 23.2, weather: 'garua', pos: at(s, -6, .1), yaw: Y });
  const desk = office(s);
  const notario = person(s, 'notario', at(s, .85, 0), BACK);
  const nieves = person(s, 'nieves', at(s, .9, 1.75), BACK - .35);
  // A cutscene hands its people back standing and idle. These two never stop doing what they do.
  const settle = () => {
    notario.sit(at(s, .8, 0), BACK, 'm_sit_table_idle_neutral_01', .47);
    notario.gaze(s.me);
    nieves.a.play({ clip: 'f_idle_finger_nail_01', loop: true });
  };
  const act: Scr['scene'] = async (id, body, o) => { settle(); await s.scene(id, body, o); settle(); };
  const ask: typeof pick = async (...a) => { const n = await pick(...a); settle(); return n; };
  settle();
  await present(s, notario, nieves);
  const give = s.cine.take(); s.f.defer(give);
  const seat = at(s, -1.05, 0), cast = [notario.a, s.me, nieves.a];

  await act('deuda notario', async t => {
    t.shot({ from: at(s, -13, -1.4, 1.15), to: at(s, -9.6, -1.1, 1.35), look: flat(at(s, 0, .3), 1.3), fov: 36, fovTo: 30, dur: 7, ease: 'io', hand: .25 });
    s.sfx('amb_ocean_near', D, { gain: .35 });
    const walk = t.walkMe(seat, Y, 9);
    quiet(walk);
    await t.wait(3.6);
    t.shot({ from: at(s, -.75, -.95, 1.02), to: at(s, -.65, -.8, .98), look: at(s, .05, -.1, .82), fov: 32, dur: 5, ease: 'lin', hand: .15, focus: at(s, -.1, .1, .8), aperture: .7 });
    await t.wait(2.1);
    t.shot({ from: at(s, -.35, 1.1, 1.5), to: at(s, -.2, 1.15, 1.5), look: nieves.a, fov: 28, dur: 4, ease: 'lin', hand: .25, focus: nieves.a, aperture: .7 });
    await t.wait(1.9);
    await walk;
    await talk(t, 'trato_hola', [notario, s.me], { side: 1, gap: .5 }); // deadpan needs air
    await t.wait(1.4);
    const [uno, dos] = s.g.dialog.ids('deuda_trato_sobres');
    s.cine.cover([notario.a, s.me], { wideFirst: false, side: 1 });
    await t.say(uno);
    // the man who signs and the woman who files, in one picture
    t.shot({ from: at(s, -1.15, -.8, 1.28), to: at(s, -.95, -.68, 1.25), look: at(s, .57, .43, 1.2), fov: 38, fovTo: 34, dur: 8, ease: 'io', hand: .2, clear: false });
    await t.say(dos);
    t.shot({ from: at(s, -.62, .12, 1.2), look: at(s, -.18, .2, desk.top), fov: 26, dur: 3, hand: .15 });
    s.sfx('paper', D);
    await t.wait(.9);
    await talk(t, 'trato_mil', [s.me, notario], { side: 1 });
    t.shot({ from: at(s, -.5, -.42, 1.12), look: at(s, -.18, -.12, desk.top), fov: 26, dur: 5, hand: .15 });
    await say(t, 'trato_vacio');
  }, { end: async () => { await s.place(seat, Y, { fade: false }); } });

  // ---- haggling: the last chapter is on the table too
  let price = BASE;
  if (M.cupo) {
    price -= discount[M.cupo];
    await act('deuda fama', t => talk(t, 'trato_fama_' + M.cupo, [notario, s.me], { side: 1 }));
  }
  s.shot(s.cine.single(notario.a, s.me, { dur: 14 }));
  const first = await ask(s, T('El Notario espera. No hay prisa: la prisa es de usted.', 'The Notary waits. He is in no hurry. You are.'), [
    { ...T('«¿Y quién hace el trabajo?»', '“And who does the work?”'), mood: 'calm' },
    { ...T('Enseñarle de dónde salió esa plata', 'Show him where that money came from'), mood: 'tense' },
  ], { who: 'notario', label: 'deuda pregunta' });
  await act('deuda regateo', async t => {
    if (first === 0) {
      price -= 100;
      const [a, b, c] = s.g.dialog.ids('deuda_trato_quien');
      t.shot(s.cine.single(notario.a, s.me, { dur: 4 }));
      await t.say(a);
      t.shot({ from: at(s, -.6, .9, 1.52), to: at(s, -.35, 1.05, 1.52), look: nieves.a, fov: 24, dur: 4, ease: 'lin', hand: .2, focus: nieves.a, aperture: .75 });
      await t.wait(.5);
      await t.say(b);
      t.shot(s.cine.single(s.me, notario.a, { close: true, dur: 2 }));
      await t.wait(.9);
      t.shot(s.cine.single(notario.a, s.me, { close: true, dur: 5 }));
      await t.say(c);
    } else {
      price -= 200;
      inHand(t, notario, 'ph:notebook_closed');
      await talk(t, 'trato_plata', cast, { side: 1 });
    }
    t.shot(s.cine.single(notario.a, s.me, { close: true, dur: 5 }));
    await say(t, 'trato_precio');
  });

  const half = Math.round(price / 20) * 10, worth = g.economy.worth;
  s.shot({ from: at(s, -2.5, -1.25, 1.62), look: flat(at(s, .2, .35), 1.12), fov: 38, dur: 14, hand: .25, subjects: cast });
  const options: AskOption[] = [
    { ...T(`Poner a Quincena en el sobre: ${soles(price)}`, `Put Quincena in the envelope: ${soles(price)}`), mood: 'tense', disabled: worth < price },
    { ...T(`Comprar tu propio papel y quemarlo: ${soles(half)}`, `Buy your own paper and burn it: ${soles(half)}`), mood: 'calm', disabled: worth < half },
    teo ? { ...T('Ofrecer un vuelo al amanecer', 'Offer a flight at dawn'), mood: 'funny' }
      : { ...T('«Tello está escuchando.»', '“Captain Tello is listening.”'), mood: 'tense' },
    { ...T('No firmar nada', 'Sign nothing'), mood: 'warm' },
  ];
  const n = await ask(s, T('¿Qué ponemos en el sobre?', 'What goes in the envelope?'), options, { who: 'notario', label: 'deuda sobre' });
  const deal: Trato = n === 0 ? 'firma' : n === 1 ? 'limpio' : n === 2 && teo ? 'vuelo' : 'soplo';
  const burn = async (t: Scr) => {
    desk.mine.remove();
    const p = at(s, -.3, .15, desk.top + .02), fx: any = (s.ctx as any).fx;
    const page = t.item('envelope', p, BACK + .1), fire = fx?.emitter?.('fire_small', { pos: p, scale: .22, rate: .6 });
    t.f.defer(() => fire?.stop?.());
    s.sfx('lighter', p);
    s.sfx('paper', p, { delay: .5 });
    t.shot({ from: at(s, -1, -.5, 1.18), to: at(s, -.8, -.35, 1.1), look: flat(p, .04), fov: 27, dur: 4, ease: 'lin', hand: .15, aperture: .6 });
    await t.wait(2.4);
    page.remove(); fire?.stop?.();
    await t.wait(.7);
  };

  if (deal === 'firma') {
    pay(s, price, 'Un trámite', 'Some paperwork');
    await act('deuda firma', async t => {
      s.music('sad', .45);
      const [a, b, c, d] = s.g.dialog.ids(`deuda_trato_firma_${who}`);
      t.shot(s.cine.single(s.me, notario.a, { close: true, dur: 5 }));
      await t.say(a);
      s.me.play({ clip: 'give_item', loop: false, fade: .2, upper: true });
      t.shot({ from: at(s, -.55, -.5, 1.15), look: at(s, -.18, -.1, desk.top), fov: 26, dur: 3, hand: .15 });
      t.prop('cash_bundle', at(s, -.2, -.1, desk.top), BACK, { own: true, solid: false });
      s.sfx('paper', D);
      await t.wait(1.5);
      nieves.a.stop('f_idle_finger_nail_01', .5);
      t.shot({ from: at(s, -.75, .85, 1.5), to: at(s, -.5, 1, 1.5), look: nieves.a, fov: 23, dur: 4, ease: 'lin', hand: .2, focus: nieves.a, aperture: .75 });
      await t.wait(.5);
      await t.say(b);
      t.shot(s.cine.single(s.me, nieves.a, { close: true, dur: 5 }));
      await t.wait(.6);
      await t.say(c);
      t.shot(s.cine.single(nieves.a, s.me, { close: true, dur: 4 }));
      await t.say(d);
      t.shot(s.cine.single(notario.a, s.me, { close: true, dur: 5 }));
      await say(t, 'trato_permiso');
      t.shot(s.cine.single(s.me, notario.a, { close: true, dur: 2 }));
      await t.wait(1.3);
      t.shot(s.cine.single(notario.a, s.me, { close: true, dur: 5 }));
      await say(t, 'trato_firmado');
      s.sfx('paper', D);
      t.shot({ from: at(s, -3, -1.5, 1.6), to: at(s, -5.4, -2, 1.9), look: flat(at(s, .1, .2), 1.2), fov: 38, dur: 5, hand: .2 });
      await t.wait(1.8);
    });
  } else if (deal === 'limpio' || deal === 'vuelo') {
    if (deal === 'limpio') pay(s, half, 'Tu propio nombre', 'Your own name');
    await act('deuda papel', async t => {
      if (deal === 'vuelo') await talk(t, 'trato_vuelo', cast, { side: 1 });
      else {
        const [a, b] = s.g.dialog.ids(`deuda_trato_compra_${who}`);
        t.shot(s.cine.single(s.me, notario.a, { close: true, dur: 6 }));
        await t.say(a);
        await burn(t);
        t.shot(s.cine.single(notario.a, s.me, { close: true, dur: 6 }));
        await t.say(b);
        return;
      }
      await burn(t);
      t.shot(s.cine.single(nieves.a, s.me, { close: true, dur: 3 }));
      nieves.a.expression = 'smile';
      await t.wait(1.6);
      nieves.a.expression = undefined;
    });
  } else {
    await act('deuda no', async t => {
      if (n === 2) await talk(t, 'trato_soplo', cast, { side: 1 });
      else await talk(t, 'trato_nada', cast, { side: 1 });
      s.sfx('lighter', D);
      desk.dark();
      t.shot({ from: at(s, -6.2, -.9, 1.5), look: flat(at(s, 0, .4), 1.2), fov: 38, dur: 3, hand: .5 });
      await t.wait(1);
      // Up close they are always a little faster than you: in the dark you already have a few metres on them.
    }, { end: async () => { const home = yawTo(D, O), p = ahead(D, home, 12); p[1] = floorAt(s.ctx, p[0], p[2], D[1] + 1.4); await s.place(p, home, { fade: false }); } });
  }
  give();

  // ---- the way back is part of the bill
  if (deal === 'soplo') {
    s.music('chase', .8);
    notario.standUp();
    nieves.a.stop(undefined, .2);
    const man = person(s, 'cobra2', at(s, 1.6, -1.4), BACK, { name: 'El ayudante' });
    man.a.name = 'El ayudante';
    face(nieves, s.pos);
    s.goal('¡Corre! Vuelve al paseo', 'Run! Back to the shore walk');
    await s.wait(2.2); // time to find the sprint key: sprinting gets you home, jogging does not
    const chase = s.hunt([nieves, man], { text: T('Te alcanzaron en la playa.', 'They caught you on the beach.'), hold: 1.1, lose: 60 });
    let head = 1.5;
    const shout = aside(s, 'trato_corre', { when: () => (head -= s.ctx.time.dt) <= 0 });
    s.goal('¡Corre! Vuelve al paseo', 'Run! Back to the shore walk');
    await s.goTo(WAY[5], { goal: T('¡Corre! Vuelve al paseo', 'Run! Back to the shore walk'), r: 3, by: 'foot', h: 5 });
    chase.stop();
    gone(s, 'nieves', 'notario', 'cobra2');
    await shout.end();
    s.music('night', .35);
    await s.scene('deuda salvo', async t => {
      s.me.play({ clip: `${s.me.sex}_cell_phone_talk_01`, upper: true, loop: true, fade: .3 });
      t.shot(s.cine.single(s.me, null, { close: true, dur: 9 }));
      await t.say('deuda_trato_salvo');
      await say(t, 'trato_salvo');
    });
  } else {
    s.music('night', .3);
    const meet = WAY[0], q = M.cupo;
    const id = q === 'puno' ? 'ladrillo' : 'fideo', man = person(s, id, meet, Y);
    await s.goTo(ahead(meet, Y, 2.6), { goal: T('Vuelve por la playa', 'Walk back along the beach'), r: 3.2, by: 'foot', h: 5 });
    gone(s, 'nieves', 'notario');
    face(man, s.pos);
    await s.scene('deuda vuelta', async t => {
      t.faceMe(man.pos);
      lamp(t, on(s, meet, Y, 1.3, 2.2, 2.6), [20, 21, 24], 7); // a little of the road's light, or both are silhouettes
      await talk(t, q === 'puno' ? 'trato_revancha' : 'trato_aviso', [man, s.me], { wide: true });
    });
    if (q === 'puno') {
      s.music('chase', .6);
      await brawl(s, [man], T('Ladrillo quiere la revancha', 'Ladrillo wants a rematch'), { hp: 110, skill: .45 });
      s.music('night', .3);
      await s.say('deuda_trato_revancha_fin');
    } else { void man.goTo(WAY[2], { speed: 4 }); await s.wait(1.2); }
  }
  M.trato = deal;
  note(book(g).tratos, deal);
  s.sting('discovery');
  s.toast('Quincena cobra al amanecer, en la orilla.', 'Quincena collects at dawn, by the water.', { title: T('Se hace trámite', 'Paperwork'), kind: 'good' });
}

export const notario: ActDef = {
  id: 'deuda_notario', kind: 'errand', icon: 'book', mark: true, r: 2.6,
  title: T('Se hace trámite', 'Paperwork'),
  desc: T('En la playa hay un escritorio, una lámpara y un sobre con tu nombre.', 'On the beach there is a desk, a lamp and an envelope with your name in it.'),
  label: T('Presentarse ante el Notario', 'Report to the Notary'),
  unlocked: g => book(g).cupos.length > 0,
  spots: () => [DESK], run, done: g => book(g).tratos.length, total: 4,
  best: g => { const t = memo(g).trato; return t ? ({ firma: T('Firmaste', 'You signed'), limpio: T('Papel quemado', 'Paper burnt'), vuelo: T('Un vuelo pendiente', 'One flight owed'), soplo: T('Tello escuchó', 'Tello heard it') })[t] : undefined; },
};
