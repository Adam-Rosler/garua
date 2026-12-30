// A pickup with three strongboxes and a taxi that does not give up.
import { clamp } from '../../../core/math';
import type { Scr } from '../../script';
import type { L } from '../../types';
import { T } from '../../util';
import { autopilot, knocks, slow, spin, type Raider } from './pursuit';
import { COLOR, type Heist } from './set';
import { Load } from './stop';

export async function getaway(S: Heist, s: Scr, miss: (why: L) => void, fresh: boolean): Promise<{ s: number; secs: number }> {
  const { g, STOP } = S;
  void fresh;
  // Both cars are put down again, already moving, whichever way we got here.
  const pick = S.get('pickup') ?? await S.car('pickup', 'pickup_runa', STOP + 62, -.6, { paint: COLOR.gang, plate: '', crew: 2, seed: 31 });
  S.load ??= new Load(S, pick);
  S.load.aboard = 3;
  pick.place(STOP + 62, -.6, 15);
  const cab = await S.wheel(STOP + 14, .8, 14);
  void cab;
  const tail = S.get('suvB') ?? await S.car('suvB', 'suv_apu', STOP + 44, 2.4, { paint: COLOR.grey, plate: '', crew: 2, seed: 44, speed: 15 });
  tail.place(STOP + 44, 2.4, 15);
  await S.civils([[STOP + 230, 1, 9.5], [STOP + 390, -1, 9], [STOP + 560, 1, 9.5], [STOP + 730, -1, 9], [STOP + 900, 1, 9.5], [STOP + 1060, -1, 9]]);
  if (g.hud.black) await s.black(false, .4);
  S.hands();
  pick.loose(); tail.loose();
  s.music('chase', 1);

  const boss: Raider = { run: pick, v: pick.v, side: 0, hp: 1, out: false, cool: 0, stay: 0, pressing: 0 };
  const shield: Raider = { run: tail, v: tail.v, side: 1, hp: .75, out: false, cool: 0, stay: 0, pressing: 0 };
  const all = [boss, shield], mine = () => S.me();
  let on = true, lost = 0, stood = 0, t = 0, boxes = 3;
  /** the lane with the most room in the next 45 metres */
  const open = (at: number, from: number) => {
    let best = from, score = -1e9;
    const w = S.C.width(at + 20) - 1.7;
    for (const r of [-w, 0, w]) {
      let room = 45;
      for (const o of S.runners) { const d = o.s - at; if (o !== pick && o !== tail && d > -3 && d < 45 && Math.abs(o.r - r) < 2) room = Math.min(room, d); }
      const v = room - Math.abs(r - from) * 2.2;
      if (v > score) { score = v; best = r; }
    }
    return best;
  };
  let lane = 0, think = 0;
  pick.wish = dt => {
    const gap = pick.s - mine().s;
    if ((think -= dt) < 0) { think = .5; lane = open(pick.s, lane); }
    const speed = 17.2 + clamp((14 - gap) / 14, 0, 1) * 2.6 - clamp((gap - 30) / 40, 0, 1) * 5 - (1 - boss.hp) * 2.2;
    return { speed: boss.stay > 0 ? speed * .82 : speed, r: lane + Math.sin(t * 1.15) * .7, push: 5 };
  };
  tail.wish = () => {
    // Stays between the two and leans over whenever the taxi comes level.
    const cab = mine(), gap = cab.s + 9 - tail.s;
    const speed = cab.s > pick.s - 6 ? 13 : pick.speed + clamp(gap * .5, -5, 5);
    return { speed: shield.stay > 0 ? speed * .7 : speed, r: clamp(Math.abs(gap) < 7 ? cab.r : open(tail.s, tail.r), -S.C.width(tail.s) + 1.5, S.C.width(tail.s) - 1.5), push: 5 };
  };
  for (const r of all) {
    const b = s.blip({ pos: () => r.v.pos, icon: r === boss ? 'target' : 'enemy', color: 'coral' });
    s.every(() => { if (r.out) { b.remove(); return false; } });
  }
  // Warning shots at the taxi: bonnet and bumper, never the glass.
  S.fire(pick.v, S.cab, () => on && !boss.out && Math.abs(pick.s - mine().s) < 34 && Math.sin(t * .8) > .1, s);

  knocks(S, s, () => all, (r: Raider, k) => {
    r.hp -= .06 + k * .3;
    r.stay = 1 + k;
    if (r === boss) {
      while (boxes > Math.ceil(Math.max(0, r.hp) * 3) && boxes > 1) { boxes--; S.load?.drop(); S.bark('drop', 8, s); }
      S.bark(Math.random() < .5 ? 'taxi' : 'hit', 6, s);
    } else if (r.hp > 0) S.bark('hit', 7, s);
    if (r.hp > 0) return;
    r.out = true;
    spin(S, s, r.run, mine().r > r.run.r ? -1 : 1);
    s.sfx('crash_heavy', r.v.pos, { gain: .8 });
    slow(S, s, .35, r === boss ? 1.1 : .5);
  });

  s.goal('Embiste la camioneta hasta que se detenga', 'Ram the pickup until it stops');
  void S.say('cusi', s).catch(() => { });
  s.f.defer(() => g.hud.bar(null));
  await s.f.step('blindado getaway', s.f.poll(dt => {
    t += dt;
    const gap = pick.s - mine().s;
    for (const r of all) r.stay = Math.max(0, r.stay - dt);
    g.hud.bar({ v: Math.max(0, boss.hp), danger: gap > 90, ...T('Camioneta', 'Pickup') });
    lost = gap > 150 || s.car !== S.cab && gap > 60 ? lost + dt : 0;
    stood = pick.speed < 1.2 && !boss.out ? stood + dt : 0;
    if (gap > 85) S.bark('far', 9, s);
    if (lost > 4 || pick.s > S.END) miss(T('Salieron a Chorrillos con las cajas.', 'They made it to Chorrillos with the boxes.'));
    if (S.sunk(dt)) miss(T('Viejito no sabe nadar.', 'Viejito cannot swim.'));
    if (S.cab.hp <= 0 || (S.cab as any).wreck) miss(T('Viejito dijo basta.', 'Viejito said enough.'));
    // Wedged against a kerb by the player: that counts as stopped.
    if (stood > 5) { boss.hp = 0; boss.out = true; spin(S, s, pick, 1); }
    return boss.out;
  }, 'getaway'), { do: 'script', tick: autopilot(S, all.slice(0, 1), pick) });
  on = false;
  await s.wait(2.4);
  return { s: clamp(pick.s, STOP + 60, S.END), secs: t };
}
