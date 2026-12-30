// 1 · La quincena. A cart on the shore walk, a man in a good blazer, and who pays for the next fortnight.
import { displayName, ownOf } from '../../../player/identity';
import type { ActDef, Spot } from '../../acts';
import type { Scr } from '../../script';
import { quiet } from '../../flow';
import type { P3 } from '../../types';
import { T, ahead, d2, yawTo } from '../../util';
import { adultsOnly, aside, ask, beaten, book, brawl, face, flat, gone, inHand, lamp, memo, note, pay, present, ref, say, stage, talk, within, type Cupo } from './kit';
import { person } from './people';
import { Y, at, raw } from './shore';
import './lines';

export const CART: Spot = { id: 'paseo', pos: raw(-8.6, -2), yaw: Y };
const BEACH_WALK: P3[] = [4, 12, 20, 26, 33, 42, 52, 62, 76, 90, 104, 118, 132, 146].map(f => raw(f, -2, 5.1));
export const PRICE = 200;

/** Tía Pocha's cart, lit and smoking. */
export function cart(s: Scr) {
  const p = at(s, -4.9, -1.7);
  s.prop('cart_anticucho', p, Y + Math.PI, { own: true });
  s.prop('ph:stool_wood', at(s, -5.2, -3.5), Y + .3);
  s.prop('ph:crate_plastic_b', at(s, -3.6, -.5), Y + .1, { solid: false });
  const fx: any = (s.ctx as any).fx;
  const steam = fx?.emitter?.('steam_food', { pos: flat(p, 1.15), scale: .8, rate: .8 });
  s.f.defer(() => steam?.stop?.());
  lamp(s, at(s, -5.7, -2.2, 2.2), [32, 25, 16], 8);
  lamp(s, at(s, -6, -7.2, 3.1), [25, 23, 20], 9);
  s.sfx('fryer_loop', p, { loop: true, gain: .25 });
  return p;
}
/** The page everybody is on, lying on the stool. */
function ledger(s: Scr) {
  const p = at(s, -5.2, -3.5, .45), lead = ownOf(s.ctx) ? displayName(s.ctx) : s.who === 'teo' ? 'Teo, el de la cometa' : 'Maca, la del taxi';
  s.prop('ph:notebook_open', p, Y + .3, { solid: false, own: true });
  s.sheet(flat(p, .021), Y + .3, .33, .18, (c, w, h) => {
    const line = h * .123, x = w * .07;
    c.fillStyle = '#e9e1cb'; c.fillRect(0, 0, w, h);
    c.fillStyle = 'rgba(60,90,130,.28)';
    for (let i = 1; i < 8; i++) c.fillRect(0, line * (i + .28), w, h * .004);
    c.fillStyle = '#1d2c44';
    c.font = `700 ${h * .1}px "Garua Text", sans-serif`;
    c.fillText('SEGUNDA QUINCENA', x, line * 1.05);
    c.font = `italic ${h * .092}px "Garua Press", Georgia, serif`;
    const rows: [string, string][] = [['Señora del jugo', '200'], ['Zapatero', '150'], ['Pocha, anticuchos', '500'], [lead, 'al Notario']];
    rows.forEach(([a, b], i) => {
      c.fillStyle = i === 3 ? '#9b1f16' : '#1d2c44';
      c.textAlign = 'left'; c.fillText(a, x, line * (2.05 + i));
      c.textAlign = 'right'; c.fillText(b, w * .93, line * (2.05 + i));
    });
    c.textAlign = 'left'; c.fillStyle = '#1d2c44';
    c.font = `${h * .075}px "Garua Text", sans-serif`;
    c.fillText('Conforme:', w * .4, line * 7.05);
    c.font = `italic 700 ${h * .2}px "Garua Press", Georgia, serif`;
    c.fillText('José', w * .6, line * 7.15);
    c.fillRect(w * .58, line * 7.42, w * .33, h * .009);
  }, { kind: 'matte', res: 1400, pitch: -Math.PI / 2 });
  return p;
}

async function run(s: Scr) {
  const g = s.g, M = memo(g);
  s.music('night', .35);
  const meStart = at(s, -6.2, -3.1), pochaPos = at(s, -3.75, -1.7);
  await stage(s, { hour: 21.2, weather: 'clear', pos: meStart, yaw: yawTo(meStart, pochaPos) });
  const stall = cart(s);
  const pocha = person(s, 'pocha', pochaPos, Y + Math.PI);
  const quincena = person(s, 'quincena', at(s, -14.5, -10.5), Y);
  const fideo = person(s, 'fideo', at(s, -15.6, -10), Y);
  const ladrillo = person(s, 'ladrillo', at(s, -15.4, -11.6), Y);
  pocha.a.play({ clip: 'cook_stir', loop: true, upper: true });
  await present(s, pocha, quincena, fideo, ladrillo);
  const give = s.cine.take();
  s.f.defer(give);

  // ---- the cart, before anybody ruins the evening
  await s.scene('deuda cupo', async t => {
    t.shot({ from: at(s, -12.6, -3.1, 1.35), to: at(s, -9.7, -2.9, 1.5), look: flat(at(s, -4.6, -1.6), 1.45), fov: 40, fovTo: 34, dur: 6.5, ease: 'io', hand: .3, subjects: [pocha.a] });
    await t.wait(2.6);
    t.shot({ from: at(s, -6.1, -.2, 1.42), to: at(s, -6, -.6, 1.38), look: flat(stall, 1.08), fov: 30, dur: 4, ease: 'lin', hand: .35, focus: flat(stall, 1.05), aperture: .6 });
    await t.wait(1.9);
    await talk(t, 'cupo_hola', [pocha, s.me], { side: 1 });
    // they come out of the dark, in step, in no hurry
    s.music('tension', .5);
    const walk = [t.go(quincena, at(s, -6.7, -4.3), { speed: 1.3, yaw: Y + 1.1 }), t.go(fideo, at(s, -8, -4.9), { speed: 1.35, yaw: Y + .9 }), t.go(ladrillo, at(s, -7.4, -6), { speed: 1.25, yaw: Y + 1 })];
    const arrived = Promise.all(walk);
    quiet(arrived);
    t.shot({ from: at(s, -4.9, -3.3, 1.05), to: at(s, -4.7, -3, 1.2), look: () => flat(quincena.pos, 1.3), fov: 27, dur: 5, ease: 'lin', hand: .5, clear: false });
    t.sfx('foot_wood', quincena.pos, { gain: .5 });
    await t.wait(2.2);
    t.shot(s.cine.single(pocha.a, quincena.a, { close: true, dur: 3 }));
    pocha.a.stop('cook_stir', .3);
    pocha.a.expression = 'scared';
    await t.wait(1.5);
    await arrived;
    t.faceMe(quincena.pos);
    t.shot({ from: at(s, -11.8, -1.3, 1.55), to: at(s, -11.1, -1.1, 1.5), look: flat(at(s, -5.4, -3), 1.25), fov: 40, dur: 4, ease: 'lin', hand: .3, subjects: [quincena.a, pocha.a, s.me] });
    await t.wait(1.4);
    await talk(t, 'cupo_cobro', [quincena, pocha, fideo, s.me], { side: -1 });
  }, { end: () => {
    pocha.a.stop('cook_stir', .1);
    quincena.put(at(s, -6.7, -4.3), Y + 1.1); fideo.put(at(s, -8, -4.9), Y + .9); ladrillo.put(at(s, -7.4, -6), Y + 1);
  } });

  s.shot(s.cine.single(quincena.a, s.me, { dur: 12 }));
  const n = await ask(s, T('Piden quinientos por dejarla trabajar.', 'They want five hundred to let her work.'), [
    { ...T('«Con ella no te metas.»', '“Leave her alone.”'), mood: 'tense' },
    { ...T(`Pagar tú: S/ ${PRICE}`, `Pay it yourself: S/ ${PRICE}`), mood: 'warm', disabled: g.economy.worth < PRICE },
    ownOf(s.ctx) ? { ...T('«Sonrían. Los estoy grabando.»', '“Smile. I am recording you.”'), mood: 'funny' }
      : s.who === 'teo' ? { ...T('«Ya le debo a Chato. Haz tu cola.»', '“I already owe Chato. Get in line.”'), mood: 'funny' }
      : { ...T('«Sonrían. Mi taxi graba.»', '“Smile. My cab is recording.”'), mood: 'funny' },
  ], { who: 'quincena', label: 'deuda cupo' });
  const way: Cupo = (['puno', 'plata', 'labia'] as const)[n] ?? 'puno';

  if (way === 'puno') {
    await s.scene('deuda puño', async t => {
      await talk(t, 'cupo_puno', [quincena, s.me], { side: 1 });
      t.shot({ from: ahead(ladrillo.pos, ladrillo.a.yaw ?? 0, 1.5, .25, .95), look: ladrillo.a, fov: 36, dur: 3, hand: .5 });
      await say(t, 'cupo_ladrillo');
      quiet(t.go(quincena, at(s, -9.8, -9.6), { speed: 1.7 }));
      await t.wait(.7);
    });
    give();
    s.music('chase', .6);
    fideo.stop();
    await brawl(s, [ladrillo, fideo], T('Saca a los cobradores del puesto', 'Run the collectors off the stall'));
    s.music('night', .35);
    const back = s.cine.take(); s.f.defer(back);
    await s.scene('deuda puño fin', async t => {
      quincena.put(at(s, -9.8, -8), Y + 1);
      const me = at(s, -6.4, -2.6), mark = at(s, -7.7, -4.6);
      await s.place(me, Y + 1.9, { fade: false });
      beaten(ladrillo, mark, me); beaten(fideo, at(s, -9, -3.6), me);
      face(quincena, me);
      t.shot({ from: at(s, -6, -3.6, .95), look: ladrillo.a, fov: 34, dur: 5, hand: .4, focus: ladrillo.a, aperture: .55, clear: false });
      await t.wait(.5);
      await t.say(s.g.dialog.ids('deuda_cupo_puno_fin')[0]);
      t.shot(s.cine.single(quincena.a, null, { close: true, dur: 5 }));
      quincena.a.play({ clip: 'point', loop: false, fade: .2, upper: true });
      await t.say(s.g.dialog.ids('deuda_cupo_puno_fin')[1]);
      s.sfx('paper', quincena.pos);
      await t.wait(.4);
    });
    g.addRespect(1);
  } else if (way === 'plata') {
    pay(s, PRICE, 'El cupo de la tía', 'Auntie’s protection money');
    await s.scene('deuda plata', async t => {
      inHand(t, quincena, 'cash_bundle', { scale: .8 });
      s.sfx('paper', quincena.pos);
      t.shot({ from: ahead(quincena.pos, quincena.a.yaw ?? 0, .95, .3, 1.35), look: flat(ahead(quincena.pos, quincena.a.yaw ?? 0, .3), 1.12), fov: 30, dur: 3, hand: .3, aperture: .6 });
      quincena.a.play({ clip: 'pay_counter', loop: false, fade: .2, upper: true });
      await t.wait(1.2);
      await talk(t, 'cupo_plata', [s.me, quincena, pocha], { side: 1 });
      for (const b of [quincena, fideo, ladrillo]) quiet(t.go(b, at(s, -13, -8 - 1.2 * Math.random()), { speed: 1.3 }));
      t.shot({ from: at(s, -4.2, -.2, 1.65), look: quincena.a, fov: 30, dur: 4, hand: .5, clear: false });
      await t.wait(2);
    });
    give();
    await shadow(s, quincena, fideo, ladrillo);
  } else {
    await s.scene('deuda labia', async t => {
      await talk(t, 'cupo_labia', [quincena, s.me, fideo], { side: 1 });
      inHand(t, fideo, 'ph:oil_tin');
      s.sfx('coins', stall);
      void fideo.goTo(BEACH_WALK[1], { speed: 4.6 });
      t.shot({ from: at(s, -8.8, -.6, .5), look: fideo.a, fov: 34, dur: 3, hand: .9, clear: false });
      await t.wait(1.1);
    }, { end: () => { fideo.put(BEACH_WALK[1]); } });
    give();
    s.leave('quincena'); s.leave('ladrillo');
    inHand(s, fideo, 'ph:oil_tin');
    s.music('chase', .75);
    const shout = aside(s, 'cupo_corre', { gap: 5 });
    await s.pursue(fideo, BEACH_WALK.slice(2), { tire: 20, goal: T('Alcanza a Fideo: lleva la lata de la tía', 'Catch Fideo: he has auntie’s tin'), lost: T('Fideo se esfumó con la lata.', 'Fideo vanished with the tin.') });
    s.music('night', .35);
    fideo.stop();
    face(fideo, s.pos);
    fideo.a.play({ clip: 'kneel', loop: true, fade: .3 });
    await shout.end();
    await s.scene('deuda fideo', async t => {
      within(s, fideo);
      t.faceMe(fideo.pos);
      fideo.a.play({ clip: 'kneel', loop: true, fade: .3 });
      s.cine.cover([fideo.a, s.me], { wideFirst: true });
      await t.wait(.5);
      await say(t, 'cupo_fideo');
    });
    s.sfx('coins', fideo.pos);
  }

  // ---- the page
  await s.black(true, .45);
  gone(s, 'quincena', 'fideo', 'ladrillo');
  await s.place(at(s, -6.3, -2.9), Y - .7, { fade: false });
  adultsOnly(s);
  pocha.put(at(s, -4.3, -3.6), Y + Math.PI - .35);
  const p = ledger(s);
  const last = s.cine.take(); s.f.defer(last);
  await s.scene('deuda cuaderno', async t => {
    s.music('sad', .4);
    t.shot({ from: ahead(p, Y + .3 + Math.PI, -.34, .1, .52), to: ahead(p, Y + .3 + Math.PI, -.26, .02, .4), look: p, fov: 34, fovTo: 27, dur: 7.5, ease: 'io', hand: .2, clear: false });
    s.sfx('paper', p);
    await t.wait(1.4);
    const [a, b] = s.g.dialog.ids(ref(s, 'cupo_cuaderno'));
    await t.say(a);
    t.shot(s.cine.single(s.me, pocha.a, { close: true, dur: 5 }));
    await t.say(b);
    await talk(t, 'cupo_notario', [pocha, s.me], { side: -1 });
    t.shot({ from: at(s, -10.4, -4.4, 1.6), to: at(s, -13.5, -4.6, 2.3), look: flat(at(s, -3, -1.6), 1.7), fov: 38, dur: 6, ease: 'io', hand: .2, subjects: [s.me, pocha.a] });
    await say(t, 'cupo_cierre');
    await t.wait(.9);
  });
  last();
  M.cupo = way;
  note(book(g).cupos, way);
  g.addRep('costaverde', way === 'plata' ? 3 : 5, 'deuda');
  s.sting('discovery');
  s.toast('El Notario atiende de noche, en la playa.', 'The Notary sees people at night, on the beach.', { title: T('La quincena', 'Fortnight'), kind: 'good' });
}

/** Behind the collectors to the motorbike, then one hand in the bag while they argue. */
async function shadow(s: Scr, quincena: any, fideo: any, ladrillo: any) {
  s.leave('ladrillo');
  const stop = BEACH_WALK[7], bike = await s.car2('moto', 'moto_400', at(s, 63, -.4), Y + 1.2, { mode: 'parked', locked: true });
  let there = false;
  quincena.put(BEACH_WALK[2]); fideo.put(at(s, 19, -1.2));
  void quincena.goTo(stop, { path: BEACH_WALK.slice(3, 7), speed: 1.35 }).then(() => { there = true; });
  fideo.follow(quincena.a, 1.1, false);
  s.goal('Sigue a los cobradores sin que te vean', 'Follow the collectors without being seen');
  const gossip = aside(s, 'cupo_sigue', { when: () => d2(quincena.pos, s.pos) < 32 });
  await s.tail(quincena.a, { min: 6, max: 48, until: () => there || d2(quincena.pos, stop) < 1.6, seen: T('Quincena te vio la cara.', 'Quincena saw your face.'), lost: T('Se fueron con la plata.', 'They got away with the money.') });
  quincena.stop(); fideo.stop();
  // they step down to the water to share a cigarette; the notebook stays on the bike
  void quincena.goTo(at(s, 68, 13), { speed: 1.2, straight: true }).then(() => quincena.a.play({ clip: 'smoke_stand', loop: true }));
  void fideo.goTo(at(s, 69.4, 12.4), { speed: 1.2, straight: true });
  s.prop('ph:notebook_closed', [bike.pos[0], bike.pos[1] + .86, bike.pos[2]], -.4, { solid: false, own: true });
  await s.wait(1.5);
  await s.use(() => bike.pos, T('Llevarte el cuaderno', 'Take the notebook'), { goal: T('Llévate el cuaderno de la moto', 'Take the notebook off the motorbike'), r: 2.1, hold: .8, clip: 'pickup_table' });
  s.sfx('paper', s.pos);
  await gossip.end();
  s.sting('discovery');
  await s.wait(.6);
}

export const cupo: ActDef = {
  id: 'deuda_cupo', kind: 'errand', icon: 'person', mark: true, r: 2.4,
  title: T('La quincena', 'Fortnight'),
  desc: T('Tía Pocha vende anticuchos en el paseo de la playa. Alguien vende la tranquilidad de Tía Pocha.', 'Auntie Pocha sells skewers on the shore walk. Somebody else sells Auntie Pocha her peace and quiet.'),
  label: T('Saludar a Tía Pocha', 'Say hello to Auntie Pocha'),
  spots: () => [CART], run, done: g => book(g).cupos.length, total: 3,
  best: g => { const c = memo(g).cupo; return c ? ({ puno: T('A puño limpio', 'With your fists'), plata: T('Pagaste tú', 'You paid'), labia: T('Con pura labia', 'All talk') })[c] : undefined; },
};
