// The player's part: put the taxi between the armour and the people shooting
// at it, and push them off the road before the doors give way.
import { clamp } from '../../../core/math';
import type { Vehicle } from '../../../core/types';
import type { Scr } from '../../script';
import type { L } from '../../types';
import { T, d2 } from '../../util';
import { beside, lineUp } from './opening';
import { COLOR, type Heist } from './set';
import type { Runner } from './runner';

export interface Raider { run: Runner; v: Vehicle; side: number; hp: number; out: boolean; cool: number; stay: number; pressing: number }

/** Knocks by the player's taxi, with a short pause so one long scrape is not
 * ten hits. `on` gets how hard it was, 0…1. */
export function knocks(S: Heist, s: Scr, who: () => { v: Vehicle; cool: number; out: boolean }[], on: (r: any, k: number) => void) {
  const off = s.ctx.events.on('vehicleCrash', (e: any) => {
    if (e.v !== S.cab && e.other !== S.cab) return;
    const v = e.v === S.cab ? e.other : e.v, r = who().find(x => x.v === v);
    if (!r || r.out || r.cool > 0) return;
    const speed = e.speed ?? 0;
    if (speed < .9) return;
    r.cool = .7;
    on(r, clamp(speed / 9, .16, 1));
  });
  s.f.defer(off);
  // Leaning on somebody counts too: side by side, touching, for a moment.
  const rub = new Map<object, number>();
  s.every(dt => {
    for (const r of who()) {
      r.cool = Math.max(0, r.cool - dt);
      if (r.out || r.v.removed || S.cab.removed) continue;
      const q = (r.v as any).toLocal?.([0, 0, 0], S.cab.pos);
      const touching = q && Math.abs(q[0]) < 2.1 && Math.abs(q[2]) < ((r.v.spec?.dims?.[2] ?? 4.6) + (S.cab.spec?.dims?.[2] ?? 4.5)) / 2 + .4 && Math.abs(q[1]) < 1.5;
      const t = touching ? (rub.get(r) ?? 0) + dt : 0;
      rub.set(r, t);
      if (t > .4 && r.cool <= 0) { rub.set(r, 0); r.cool = .7; on(r, .25); }
    }
  });
}

/** Off the road: locked wheels, a spin, smoke from the bonnet. */
export function spin(S: Heist, s: Scr, run: Runner, side: number) {
  const v = run.v as any;
  run.stop();
  v.toSim?.();
  v.ctrl.handbrake = 1; v.ctrl.brake = .2; v.ctrl.throttle = 0; v.ctrl.steer = side;
  const c = s.ctx, smoke = c.fx?.emitter('smoke_engine_white', { pos: v.pos, follow: v, scale: 1.1, offset: [0, 1, 1.7] } as any);
  S.s.f.defer(() => smoke?.stop());
  s.sfx('tyre_skid_asphalt', v.pos, { follow: v, gain: .9 });
  c.fx?.burst('sparks_metal', [v.pos[0], v.pos[1] + .5, v.pos[2]], { dir: [0, 1, 0], n: 40, scale: 1, vel: [...v.vel] });
  c.fx?.burst('glass_shards', [v.pos[0], v.pos[1] + 1.1, v.pos[2]], { dir: [0, 1, 0], n: 18, vel: [...v.vel] });
  let t = 0;
  S.s.f.every(dt => {
    if (v.removed) return false;
    t += dt;
    if (t > 1.3) v.ctrl.steer *= .9;
    if (t > 2.4) {
      // Whoever is in the taxi's way limps off instead of holding it there.
      const a = S.cab.pos, away = [v.pos[0] - a[0], v.pos[2] - a[2]], jam = Math.hypot(away[0], away[1]) < 7 && Math.abs(S.cab.speed ?? 0) < 3;
      const f = away[0] * Math.sin(v.yaw) + away[1] * Math.cos(v.yaw);
      v.indicators = 2;
      v.ctrl.steer = 0;
      v.ctrl.handbrake = jam ? 0 : 1; v.ctrl.brake = jam ? 0 : 1; v.ctrl.throttle = jam ? (f > 0 ? .75 : -.75) : 0;
    }
    if (t > 14) { v.ctrl.throttle = 0; v.ctrl.brake = 1; v.engineOn = false; smoke?.stop(); return false; }
  });
}

export async function pursuit(S: Heist, s: Scr, miss: (why: L) => void, fresh: boolean): Promise<void> {
  const g = S.g, end = S.STOP - 105;
  if (!fresh) await lineUp(S);
  await S.civils([[S.GO + 150, 1, 9.5], [S.GO + 270, -1, 9], [S.GO + 400, 1, 9.5], [S.GO + 520, -1, 9]]);
  if (g.hud.black) await s.black(false, .4);
  S.hands();
  const truck = S.runner(S.truck)!;
  for (const r of S.runners) r.loose();
  let armour = 1, gone = 0, stood = 0, wave = 0, on = true;
  const raid: Raider[] = [];
  const join = (key: string, side: number) => {
    const run = S.get(key);
    if (!run) return;
    const r: Raider = { run, v: run.v, side, hp: 1, out: false, cool: 0, stay: 0, pressing: 0 };
    raid.push(r);
    /** something in the outer lane ahead? then tuck in behind the truck */
    const blocked = () => {
      for (const o of S.runners) {
        if (o === run || o === truck) continue;
        const d = o.s - run.s;
        if (d > -4 && d < 34 && Math.abs(o.r - side * 3.2) < 1.7 && o.speed < truck.speed - 1) return true;
      }
      // The taxi has taken the place beside the truck.
      const cab = S.me(), d = cab.s - run.s;
      return d > 1 && d < 16 && Math.abs(cab.r - side * 3.2) < 1.6;
    };
    run.wish = () => {
      const tuck = blocked(), along = r.stay > 0 ? -15 : tuck ? -10.5 : -2.5 - side * 2.4;
      const lean = r.pressing > 0 ? 2.25 : S.C.width(run.s) - 1.6;
      const gap = truck.s + along - run.s, near = Math.abs(gap) < 7;
      return { speed: Math.max(4, truck.speed + clamp(gap * .55, -5, 6.5)), r: tuck && !near ? truck.r + side * .9 : tuck ? truck.r + side * .5 : truck.r * .4 + side * lean };
    };
    const b = s.blip({ pos: () => run.v.pos, icon: 'enemy', color: 'coral' });
    s.every(() => { if (r.out) { b.remove(); return false; } });
    S.fire(run.v, S.truck, () => on && !r.out && r.stay <= 0 && Math.abs(truck.s - run.s) < 13, s);
  };
  join('suvL', -1); join('suvR', 1);
  const up = () => raid.filter(r => !r.out);

  knocks(S, s, () => raid, (r: Raider, k) => {
    r.hp -= .3 + k * .45;
    r.stay = 2 + k * 1.8;
    r.pressing = 0;
    s.ctx.fx?.burst('sparks_metal', [r.v.pos[0], r.v.pos[1] + .7, r.v.pos[2]], { n: 22, scale: .8, dir: [0, 1, 0], vel: [...r.v.vel] });
    if (r.hp > 0) { S.bark('hit', 7, s); return; }
    r.out = true;
    const mine = S.me();
    spin(S, s, r.run, mine.r > r.run.r ? -1 : 1);
    s.sfx('crash_medium', r.v.pos, { gain: .8 });
    const left = up().length;
    if (left) S.bark('one', 5, s);
    else if (wave === 0) void s.say('blindado_two').catch(() => { });
    slow(S, s, .4, .55);
  });

  truck.wish = () => {
    const cab = S.me(), gap = truck.s - cab.s;
    const speed = 14.4 - clamp((gap - 26) / 50, 0, 1) * 7 + clamp((-gap) / 20, 0, 1) * 2;
    return { speed, r: Math.sin(s.f.t * .7) * .3 };
  };
  s.blip({ pos: () => S.truck.pos, icon: 'objective', label: T('Blindado', 'Armoured truck') } as any);
  s.goal('Saca a las camionetas de encima del blindado', 'Knock the trucks off the armoured truck');
  s.music('chase', .95);
  let lean = 4;
  s.f.defer(() => g.hud.bar(null));

  await s.f.step('blindado chase', s.f.poll(dt => {
    const cab = S.me(), gap = truck.s - cab.s, busy = up().filter(r => r.stay <= 0 && r.cool <= 0 && Math.abs(truck.s - r.run.s) < 11).length;
    for (const r of raid) { r.stay = Math.max(0, r.stay - dt); r.pressing = Math.max(0, r.pressing - dt); }
    armour = Math.max(0, armour - dt * busy * .0105);
    g.hud.bar({ v: armour, danger: armour < .4, ...T('Blindaje', 'Armour') });
    // Every few seconds one of them leans on the truck.
    if ((lean -= dt) < 0) {
      lean = 5 + Math.random() * 3;
      const r = up().find(x => x.stay <= 0 && Math.abs(truck.s - x.run.s) < 5);
      if (r) { r.pressing = 1.3; s.f.fork('grind', async f => { await f.sleep(.55); if (!r.out && Math.abs(r.run.r - truck.r) < 2.9) { S.grind(S.truck, -r.side, .8, s); armour -= .012; } }); }
    }
    if (armour < .45) S.bark('weak', 11, s);
    if (gap > 70) S.bark('far', 9, s);
    gone = gap > 150 || s.car !== S.cab && gap > 60 ? gone + dt : 0;
    stood = truck.speed < 1.5 ? stood + dt : 0;
    if (gone > 4) miss(T('Se te perdió el blindado en la garúa.', 'You lost the truck in the drizzle.'));
    if (S.sunk(dt)) miss(T('Viejito no sabe nadar.', 'Viejito cannot swim.'));
    if (armour <= 0) miss(T('Abrieron el blindado como lata de atún.', 'They opened the truck like a can of tuna.'));
    if (stood > 9) miss(T('El blindado quedó atravesado en la vía.', 'The truck got stuck across the road.'));
    if (S.cab.hp <= 0 || (S.cab as any).wreck) miss(T('Viejito dijo basta.', 'Viejito said enough.'));
    // Relief for the raiders halfway, and for the player two patrol cars.
    if (wave === 0 && (truck.s > S.GO + 330 || !up().length && truck.s > S.GO + 160)) {
      wave = 1;
      s.f.fork('wave', async () => {
        const back = S.me().s - 46, k = up().some(r => r.side < 0) ? 1 : -1;
        const run = await S.car('suvB', 'suv_apu', Math.max(10, back), k * 1.8, { paint: COLOR.grey, plate: '', crew: 2, seed: 44, speed: 19 });
        run.loose();
        join('suvB', k);
      });
    }
    if (wave === 1 && truck.s > S.GO + 520) { wave = 2; void units(S, s, truck); }
    return truck.s > end;
  }, 'chase'), { do: 'script', tick: autopilot(S, raid, truck) });
  on = false;
  S.shield = armour;
}

/** Two patrol cars join from behind, lights and sirens. */
async function units(S: Heist, s: Scr, truck: Runner) {
  try {
    for (let i = 0; i < 2; i++) {
      const at = Math.min(S.me().s, truck.s) - 62 - i * 11;
      const run = await S.car('unit' + i, i ? 'police_puquio' : 'police_apu', at, i ? 1.7 : -1.7, { seed: 71 + i, speed: 19 });
      S.seat('officer' + i, run.v, 0, i ? 'blindado_officer' : 'tello', i ? { model: 'm_police_04', sex: 'm', seed: 7707 } : {});
      run.v.siren = true;
      run.wish = beside(truck, () => run, -48 - i * 12, i ? 1.7 : -1.7, 7);
      run.loose();
    }
    await s.say('blindado_units');
  } catch { /* the stage ended meanwhile */ }
}

/** A breath of slow motion when somebody goes off the road. */
export function slow(S: Heist, s: Scr, k: number, secs: number) {
  const P: any = s.ctx.player, off = () => P.setSlow?.('blindado', null);
  P.setSlow?.('blindado', k);
  S.s.f.defer(off);
  S.s.f.fork('slow', async f => { try { await f.sleep(secs * k); } finally { off(); } });
}

/** What a test driver does: keep up and strike whoever is alongside. */
export function autopilot(S: Heist, foes: { run: Runner; v: Vehicle; out: boolean; cool: number }[], lead: Runner) {
  let t = 0;
  return (dt: number) => {
    if (!S.g.testing) return;
    t += dt;
    const o = S.C.ground(S.g, Math.max(0, lead.s - 14), 0);
    if (S.me().s < lead.s - 20) S.g.bot.move(o.p, o.yaw);
    if (t < 6) return;
    t = 0;
    const r = foes.find(x => !x.out && d2(x.v.pos, S.cab.pos) < 60);
    if (r) S.s.ctx.events.emit('vehicleCrash', { v: S.cab, other: r.v, pos: r.v.pos, speed: 7 } as any);
  };
}
