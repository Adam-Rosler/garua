// The forged leg is six seconds long. Let the player test the claim with
// the real wing, the city clock and the phone camera.
import { clamp } from '../../../core/math';
import type { Player } from '../../../player/player';
import type { Spot } from '../../acts';
import { airborne, gates, hover, lift, wing } from '../../flight';
import { Cancelled } from '../../flow';
import { Fail, type Scr } from '../../script';
import { hold } from '../../story/stagecraft';
import type { P3 } from '../../types';
import { T, ahead, d2, yawTo } from '../../util';
import { actor, callback, decide, dialogue, onFoot, say, type Result } from './kit';
import { line } from './lines';
import { evidence } from './paper';

export const start: P3 = [-971, 89, 552];
export const route: P3[] = [[-1050, 92, 477], [-1124, 95, 409], [-1199, 96, 347]];
export const finish: P3 = [-1264, 96, 297];
const course = yawTo(start, route[0]), speed = 10.8, maxCrab = .94;
const clue = T('Faro La Marina', 'La Marina lighthouse');
const crosswind = (wind: number[]) => wind[0] * Math.cos(course) - wind[2] * Math.sin(course);

// Sail into the crosswind during the cut. The player should see the first
// ring ahead of their ground track when control returns, even in a breeze.
export function bearing(wind: number[]) {
  return course - Math.asin(clamp(crosswind(wind) / speed, -maxCrab, maxCrab));
}

// A cliff gust can exceed the wing's sideways airspeed even while the
// breeze measured at sea level is below the game's normal launch limit.
export function canLaunch(breeze: number, wind: number[]) {
  return breeze <= 11.5 && Math.abs(crosswind(wind)) <= speed * maxCrab;
}

// The launch skips the run-up animation. Keep the normal launch wind
// limit, with the option to wait for the weaker early-morning breeze.
async function waitForWind(s: Scr) {
  const air = (s.ctx.player as Player).glide?.air;
  if (!air) return [0, 0, 0];
  await air.load();
  if (!s.f.alive) throw new Cancelled(s.f.why);
  const wind = () => air.at(start[0], start[1], start[2], 60, [0, 0, 0]);
  const current = wind();
  if (canLaunch(air.speed(), current)) return current;
  const reason = T('Demasiado viento para volar.', 'Too windy to fly.');
  let leave = 1;
  await s.scene('teo_termica_viento', async q => {
    q.shot(q.cine.single(q.me, null, { dur: 4 }));
    leave = await q.choice(reason, [T('Esperar hasta las 7:30', 'Wait until 7:30 am'), T('Volver luego', 'Come back later')],
      { label: 'teo_wind', who: 'Ada', fallback: 1 });
  }, { skip: false });
  if (leave) throw new Cancelled('postponed');
  if (!await s.g.passTime(7.5, T('Llegó la brisa de la mañana.', 'The morning breeze is here.')))
    throw new Fail(reason);
  if (!s.f.alive) throw new Cancelled(s.f.why);
  const dawn = wind();
  if (!canLaunch(air.speed(), dawn)) throw new Fail(reason);
  return dawn;
}

// The normal ring assist handles sinking air. Soften a strong updraft
// above the course as well, or the thermal can carry the pilot more than
// 60 m above the photo target. Leave turns and horizontal airspeed alone.
export function settleLift(s: Scr) {
  return s.every(dt => {
    const glider = wing(s), excess = s.pos[1] - finish[1] - 9;
    if (excess <= 0 || glider?.phase !== 'fly') return;
    const sink = Math.max(-2.2, -.28 * excess);
    const strength = Math.min(6.4, .65 * excess);
    if (glider.v[1] > sink) glider.v[1] -= Math.min(glider.v[1] - sink, dt * strength);
  });
}

async function retrace(s: Scr, at: Spot, wind: number[]) {
  const P = s.ctx.player as Player, me = s.me;
  const restore = () => {
    if (P !== s.ctx.player || P.ent !== me || P.mode !== 'glide') return;
    // End only this chapter's solo flight. Never drop a pilot out of the
    // air at the current position when the player abandons the activity.
    if (P.go && P.foot) P.go(P.foot, { speed: 0 });
    else P.land?.();
    void s.g.teleport(at.pos, at.yaw);
    s.ctx.camera?.snap?.();
  };
  s.f.defer(restore);
  await airborne(s, start, bearing(wind), { speed });
  if (!s.f.alive) { restore(); throw new Cancelled(s.f.why); }
  if (P.mode !== 'glide') throw new Fail(T('Se cerró la vela. Vuelve al malecón.', 'The wing folded. Return to the promenade.'));
  let flying = true, elapsed = 0, told = false, last = '', passed = 0;
  s.failIf(() => flying && P.mode !== 'glide', T('Hay que llegar al faro en el aire.', 'Stay airborne until you reach the lighthouse.'));
  const off = s.every(dt => {
    if (!flying) return false;
    elapsed += dt;
    if (s.inScene || s.g.lens.on) return;
    if (elapsed >= 6 && !told && !s.g.dialog.now) {
      told = true;
      s.talkOver(line('expired'), { fx: 'radio' });
    }
    const time = elapsed.toFixed(1);
    if (time === last) return;
    last = time;
    const count = passed + '/' + route.length;
    const es = 'Tu vuelo ' + time.replace('.', ',') + ' s', en = 'Your flight ' + time + ' s';
    s.g.hud.bar(elapsed < 6 ? { v: elapsed / 6, ...T(es + ' · Bitácora 6 s', en + ' · Logbook 6 s') }
      : { v: passed / route.length, ...T(es + ' · Aros ' + count, en + ' · Rings ' + count) });
  });
  s.f.defer(() => s.g.hud.bar(null));
  await s.scene('teo_termica_aire', async q => {
    lift(q, () => 92);
    const cam = (f: number, r: number, u: number) => () => ahead(q.pos, course, f, r, u);
    q.shot({ from: cam(9, -18.5, 2.8), to: cam(-12, -16, 6.4), look: cam(.4, 0, 3.45),
      ease: 'lin', dur: 5.4, fov: 39, fovTo: 43, hand: .12, clear: false });
    await q.wait(1.3);
    await q.say(line('up'), { gestures: false });
    await q.wait(1.4);
  });
  s.goal('Sigue los aros al faro. Revisa el tiempo de la bitácora.', 'Follow the rings to the lighthouse. Check the logbook time.');
  const settle = settleLift(s);
  const n = await gates(s, route, { r: 22, help: 1.35, label: clue, onGate: (_, hit) => { if (hit) passed++; } });
  const up = lift(s, () => finish[1], 1.3);
  await s.goTo(finish, { r: 45, h: 36, by: 'glide', icon: 'photo', route: false,
    goal: T('Entra en la térmica junto al faro', 'Enter the thermal beside the lighthouse') });
  up();
  settle();
  off();
  s.g.hud.bar(null);
  const steady = hover(s, finish, 4);
  const top = s.g.places.p('faro_top'), target: P3 = [top[0], top[1] - 5, top[2]];
  s.goal('Fotografía las franjas del faro', 'Photograph the lighthouse stripes');
  await s.scene('teo_termica_franjas', async q => {
    q.shot({ from: () => ahead(q.pos, yawTo(q.pos, top), -9, 6, 3.5),
      look: top, dur: 3, fov: 38, fovTo: 29, hand: .18, clear: false });
    await say(q, 'framed');
  });
  await s.photos([{ id: 'teo_faro', pos: target, size: 17, min: .14, slack: 14, name: clue }], {
    from: () => [s.pos[0], s.pos[1] + 1.3, s.pos[2]], yaw: yawTo(s.pos, top), pitch: -.24,
    zoom: [15, 60], canClose: false, hint: T('Incluye la torre en la foto', 'Frame the lighthouse tower'),
  });
  steady();
  flying = false;
  s.goal(null);
  await s.place(at.pos, at.yaw);
  // Test doubles have a teleport without the production state transition.
  restore();
  return { hits: n, seconds: elapsed };
}

export async function termica(s: Scr, at: Spot): Promise<Result> {
  const p = at.pos, y = at.yaw, r = s.p('para_ramp');
  const ada = actor(s, 'teo_ada', s.at(p, y, 1.75, .17), p);
  hold(s, ada, 'ph:clipboard', { bone: 'grip_l' });
  const canopy = s.wing(s.at(r, s.yaw('para_ramp'), -.3), s.yaw('para_ramp'));
  await s.scene('teo_termica_libro', async q => {
    q.faceMe(ada.pos);
    q.shot({ from: q.off(p, y, -2.2, 5, 1.12), to: q.off(p, y, .2, 3.2, 1.44),
      look: q.off(p, y, .8, 0, 1.27), dur: 3.6, subjects: [q.me, ada.a], hand: .22, fov: 37 });
    await q.wait(1.6);
    await callback(q, [ada], 'teo_termica');
    await dialogue(q, [ada], 'log');
    await dialogue(q, [ada], 'test');
  });
  await s.use(r, T('Iniciar el vuelo cronometrado', 'Start the timed flight'), {
    r: 3.2, hold: .32, priority: 5, icon: 'paraglider', enabled: () => onFoot(s),
    goal: T('Ve a la rampa y activa el cronómetro', 'Go to the ramp and start the stopwatch') });
  s.goal(null);
  const wind = await waitForWind(s);
  canopy.remove();
  const { hits, seconds } = await retrace(s, at, wind);
  if (d2(ada.pos, p) > 4) ada.put(s.at(p, y, 1.7), y + Math.PI);
  await s.scene('teo_termica_copia', async q => {
    q.faceMe(ada.pos);
    evidence(q, 'teo_termica', seconds);
    await dialogue(q, [ada], 'copied');
  });
  const choice = await decide(s, 'teo_termica', ada, T('¿Qué va con la foto?', 'What goes with the photo?'),
    T('Firmar una denuncia', 'Sign a statement'), T('Proteger a los demás pilotos', 'Protect the other pilots'));
  const ending = choice ? 'protect' : 'testify';
  await s.scene('teo_termica_firma', q => dialogue(q, [ada], ending));
  return { ending, score: hits };
}
