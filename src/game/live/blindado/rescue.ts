// A jammed door, a man, and his wife's lunch box.
import type { Body } from '../../cast';
import type { Scr } from '../../script';
import type { L } from '../../types';
import { T } from '../../util';
import type { Heist } from './set';
import { burn, layBy, parkTaxi, REST, TAXI } from './stop';
import { thing } from './truck';

/** Seconds until nobody can stand next to the cab any more. */
const LIMIT = 80;

export async function rescue(S: Heist, s: Scr, miss: (why: L) => void, fresh: boolean): Promise<{ tin: boolean; left: number }> {
  const { g, STOP } = S, safe = S.C.ground(g, STOP - TAXI - 3, REST + .5).p;
  if (!fresh || !S.get('truck')) {
    await layBy(S);
    await parkTaxi(S);
    S.flames = burn(S, S.s);
  }
  const away = S.get('pickup');
  if (away) { away.wish = () => ({ speed: 17, r: -.6 }); }
  S.hands();
  if (g.hud.black) await s.black(false, .4);
  s.music('tension', .85);
  const wil = S.s.people.get('wilmer') as Body;
  let out = false;
  const clock = s.countdown(LIMIT, T('Fuego', 'Fire'), () => miss(out
    ? T('El calor ya no te dejó acercarte.', 'The heat would not let you get any closer.')
    : T('La puerta se trabó del todo. Cusi tuvo que sacarlo por la ventana.', 'The door jammed for good. Cusi had to pull him out through the window.')));
  s.every(() => { S.flames?.grow(1 + (1 - clock.left / LIMIT) * 1.6); });
  s.every(() => { if (!out) S.bark('smoke', 15, s); });

  const door = () => S.armour.point(1.55, .1, 1.85), room = () => { const p = door(); p[1] = S.C.ground(g, STOP, REST).p[1]; return p; };
  await s.use(room, T('Jalar la puerta', 'Pull the door'), { r: 2.1, hold: 1.6, icon: 'person', goal: T('Saca a don Wilmer del camión', 'Get Don Wilmer out of the truck') });
  s.sfx('hit_metal_heavy', door(), { gain: .8 });
  s.ctx.fx?.burst('sparks_metal', S.armour.point(1.12, 1.3, 1.5), { n: 14, dir: [0, .4, 0] });
  void S.say('pull', s).catch(() => { });
  await s.use(room, T('¡Con ganas!', 'Harder!'), { r: 2.1, hold: 2.3, icon: 'person' });
  s.sfx('door_heavy', door(), { gain: 1 });
  s.ctx.fx?.burst('smoke_bomb', S.armour.point(.9, 1.7, 1.9), { scale: .45, dir: [0, .5, 0] });
  S.truck.locked = false;
  await wil.alight();
  if (wil.a.seat) wil.leaveSeat();
  out = true;
  wil.gaze(s.me);
  s.sfx('cough_m', wil.pos);
  await S.say('out', s);

  const back = await s.choice(T('El táper sigue en la cabina.', 'The lunch box is still in the cab.'), [
    T('Ir por el táper', 'Go back for it'), T('Dejarlo', 'Leave it'),
  ], { who: 'maca', timeout: 8, fallback: 1, label: 'taper' });
  let tin = false;
  if (back === 0) {
    void S.say('go', s).catch(() => { });
    void wil.goTo(safe, { speed: 2.2 });
    await s.use(room, T('Sacar el táper', 'Grab the lunch box'), { r: 2.1, hold: 1.4, icon: 'delivery', goal: T('Saca el táper antes de que se caliente más', 'Grab the lunch box before it gets any warmer') });
    tin = true;
    s.sfx('ui_pickup', s.pos, { gain: .8 });
    carry(S, s.me);
  } else {
    void S.say('leave', s).catch(() => { });
    wil.follow(s.me, 1.8, true);
  }
  s.f.fork('hurry', async f => { await f.sleep(2.5); S.bark('hurry', 40, s); });
  await s.goTo(safe, { r: 3, by: 'foot', goal: T('Aléjate del camión con don Wilmer', 'Get away from the truck with Don Wilmer'), with: tin ? undefined : [wil] });
  const left = clock.left;
  clock.stop();
  return { tin, left };
}

/** The lunch box in somebody's hand. */
const held = new WeakMap<Heist, { remove(): void }>();
export function carry(S: Heist, a: any) {
  // There is one lunch box: whoever takes it, the other hand is empty.
  held.get(S)?.remove();
  const model = thing(S.s, 'tin', [a.pos[0], -500, a.pos[2]]).model;
  if (!model || !a.attach) return { remove() { } };
  const h = a.attach(model, 'grip_r', [0, -.05, .02]);
  let on = true;
  const own = { remove() { if (on) { on = false; h.remove(); } } };
  held.set(S, own);
  S.s.f.defer(() => own.remove());
  return own;
}
