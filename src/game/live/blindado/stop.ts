// A burst tyre, thirty seconds of noise, and a door that will not open.
import type { Body } from '../../cast';
import type { Scr } from '../../script';
import { T } from '../../util';
import { beside, dash, driver, kerb, ride } from './opening';
import { COLOR, type Heist } from './set';
import type { Runner } from './runner';
import { line } from './lines';
import { thing, type Thing } from './truck';

/** Where the truck comes to rest: the seaward lane of the lay-by. */
export const REST = 3.1;
const BED = [[.36, -1.35], [-.36, -1.35], [.36, -2.02]];

/** Strongboxes on the bed of the pickup, whatever it does. */
export class Load {
  readonly boxes: Thing[] = [];
  aboard = 0;
  constructor(private S: Heist, private run: Runner) {
    for (let i = 0; i < 3; i++) this.boxes.push(thing(S.s, 'box', [run.v.pos[0], -500, run.v.pos[2]]));
    S.s.f.every(() => { if (run.v.removed) { for (const b of this.boxes) b.remove(); return false; } this.sit(); });
  }
  private sit() {
    const v = this.run.v as any;
    for (let i = 0; i < this.aboard; i++) this.boxes[i].move(v.toWorld?.([0, 0, 0], BED[i][0], .83, BED[i][1]) ?? v.pos, v.rquat ?? v.quat);
  }
  /** one of them goes over the tailgate */
  drop(): number[] {
    const b = this.boxes[--this.aboard], v = this.run.v as any, c = this.S.s.ctx;
    const p = v.toWorld?.([0, 0, 0], .1, 1.05, -2.9) ?? [...v.pos], u = [v.vel[0] * .75, 2.1, v.vel[2] * .75];
    let spin = 0, rest = 0;
    const yaw = v.yaw ?? 0;
    this.S.s.f.every(dt => {
      u[1] -= 9.8 * dt;
      for (let i = 0; i < 3; i++) p[i] += u[i] * dt;
      const floor = c.world?.floorY(p[0], p[1] + .8, p[2]) ?? 0;
      const fast = Math.hypot(u[0], u[2]);
      if (p[1] < floor) {
        p[1] = floor;
        if (u[1] < -.8) { c.fx?.burst('sparks_metal', [p[0], p[1] + .05, p[2]], { dir: [0, 1, 0], n: 26, scale: .8, vel: [u[0] * .5, 0, u[2] * .5] }); this.S.s.sfx('hit_metal_heavy', p, { gain: .8 }); }
        u[1] = u[1] < -1 ? -u[1] * .32 : 0;
        const k = Math.max(0, 1 - 6.4 * dt / Math.max(.4, fast));
        u[0] *= k; u[2] *= k;
      }
      spin += fast * dt * .55;
      b.move(p, [0, Math.sin((yaw + spin) / 2), 0, Math.cos((yaw + spin) / 2)]);
      rest = fast < .2 && u[1] === 0 ? rest + dt : 0;
      return rest > .5 ? false : undefined;
    });
    return p;
  }
}

/** Smoke first, then small flames under the bonnet. */
export function burn(S: Heist, k: Scr) {
  const fx = k.ctx.fx, at = () => S.armour.point(0, 1.25, 2.75), L: any[] = [];
  const e = fx?.emitter('smoke_engine_black', { pos: at(), scale: 1.25 }); if (e) L.push(e);
  const f = fx?.emitter('fire_small', { pos: S.armour.point(.35, .82, 2.95), scale: 1 }); if (f) L.push(f);
  const g = fx?.emitter('fire_small', { pos: S.armour.point(-.4, .7, 2.9), scale: .8 }); if (g) L.push(g);
  const snd = k.sfx('fire_loop', at(), { loop: true, gain: .7 });
  const off = () => { for (const x of L.splice(0)) x.stop(); snd?.stop(.4); };
  k.f.defer(off);
  return { off, grow(n: number) { for (const x of L) x.rate = n; } };
}

/** The state both ways out of the lay-by begin with. */
export async function layBy(S: Heist, o: { pickup?: boolean } = {}) {
  const { STOP } = S;
  const truck = S.get('truck') ?? await S.convoy(STOP, REST);
  truck.place(STOP, REST, 0);
  truck.wish = () => ({ speed: 0, r: REST });
  S.armour.doors = 1;
  S.truck.engineOn = false;
  for (const key of ['suvL', 'suvR', 'suvB', 'unit0', 'unit1']) S.gone(key);
  let pick = S.get('pickup');
  if (o.pickup && !pick) pick = await S.car('pickup', 'pickup_runa', STOP + 60, -1, { paint: COLOR.gang, plate: '', crew: 2, seed: 31 });
  return { truck, pick };
}

export async function stop(S: Heist): Promise<'rescue' | 'getaway'> {
  const { s, STOP } = S;
  let answer = 0;
  await s.scene('blindado_stop', async k => {
    k.music('tension', .9);
    let truck = S.get('truck')!;
    if (!truck) truck = await S.convoy(STOP - 78, .4, 13.5);
    for (const key of [...s.cars.keys()]) if (/^(civil|unit)/.test(key)) S.gone(key);
    const suv = [];
    for (const key of ['suvL', 'suvR', 'suvB']) { const r = S.get(key); if (r) suv.push(r); else S.gone(key); }
    if (!suv.length) suv.push(await S.car('suvB', 'suv_apu', STOP - 100, -1.6, { paint: COLOR.grey, plate: '', crew: 2, seed: 44, speed: 13.5 }));
    for (const extra of suv.splice(1)) { S.gone([...s.cars].find(([, v]) => v === extra.v)![0]); }
    const cab = await S.wheel(STOP - 128, -.6, 13);
    cab.wish = () => ({ speed: Math.min(13, Math.max(0, (STOP - 24 - cab.s) * .55)), r: 1.3 });
    truck.place(STOP - 78, .4, 13.5);
    truck.wish = () => ({ speed: 13.5, r: .4 });
    suv[0].place(STOP - 94, -2.6, 13.5);
    suv[0].wish = beside(truck, () => suv[0], -8, -3);
    const pick = await S.car('pickup', 'pickup_runa', STOP - 60, -4, { paint: COLOR.gang, plate: '', crew: 2, seed: 31, speed: 15 });
    pick.wish = () => ({ speed: 16, r: -4 });
    let shooting = true;
    dash(k, truck.v, 2.62, -.45, 1.9, 16);
    S.fire(suv[0].v, truck.v, () => shooting, k);

    // 1. Low by the front wheel. The tyre goes.
    k.shot(ride(truck.v, [6.4, 3.1, .5], [1.4, .9, .75], { fov: 36, into: [5.4, 2.9, .42], dur: 2.4, hand: 1 }));
    await k.wait(1);
    const V = truck.v as any;
    V.burst?.(1);
    k.sfx('gun_shotgun', truck.v.pos, { gain: .9, pitch: .7 });
    k.sfx('crash_medium', truck.v.pos, { gain: .5 });
    shooting = false;
    let rim = true, tick = 0;
    k.every(dt => {
      if (!rim || truck.speed < .5) return;
      if ((tick -= dt) > 0) return;
      tick = .03;
      const p = S.armour.point(-.98, .06, 2.1);
      k.ctx.fx?.burst('sparks_metal', p, { dir: [0, .6, 0], n: 8 + truck.speed, scale: .75, vel: truck.v.vel.map((x: number) => x * .55) });
    });
    const howl = k.sfx('scrape_metal_loop', truck.v.pos, { follow: truck.v, loop: true, gain: .8 });
    k.f.defer(() => howl?.stop(.1));
    truck.wish = () => ({ speed: Math.max(0, Math.min(13.5, (STOP - truck.s) * .62)), r: REST, brake: 7 });
    k.talkOver(line('tyre'));
    await k.wait(1.3);
    // 2. From the far end of the lay-by it slides towards the lens.
    pick.wish = () => ({ speed: Math.max(0, Math.min(15, (STOP + 9.5 - pick.s) * .9)), r: Math.max(-4, Math.min(1.2, -4 + (pick.s - STOP + 20) * .24)), brake: 9 });
    suv[0].wish = () => ({ speed: Math.max(0, Math.min(13.5, (STOP - 12 - suv[0].s) * .7)), r: -.4, brake: 8 });
    k.shot({ from: kerb(S, STOP + 7.5, 6.7, 1.7), to: kerb(S, STOP + 6.8, 6.9, 1.25), look: () => S.armour.point(-.6, 1.25, 1.8), fov: 26, fovTo: 48, dur: 4, ease: 'lin', clear: false, hand: 1 });
    await k.until(() => truck.speed < .4 && truck.s > STOP - 4, 'truck stops');
    howl?.stop(.15);
    rim = false;
    k.sfx('air_brake', truck.v.pos, { gain: .9 });
    await k.wait(.5);

    // 3. The back doors. A bang, a cloud, two men and three boxes.
    const back = S.armour.point(0, 1.2, -4.2);
    k.shot({ from: kerb(S, truck.s - 11.5, REST - 3.6, 1.55), to: kerb(S, truck.s - 10.2, REST - 2.6, 1.5), look: () => S.armour.point(0, 1.55, -3.9), fov: 38, dur: 5, ease: 'lin', clear: false, hand: .9 });
    await k.wait(.55);
    k.ctx.fx?.burst('smoke_bomb', back, { scale: .7, dir: [0, .4, 0] });
    k.ctx.fx?.burst('sparks_electric', back, { n: 40, dir: [0, .3, 0] });
    k.sfx('hit_metal_heavy', back, { gain: 1 });
    S.armour.doors = 1;
    burnSoon(S, k);
    k.talkOver(line('boxes'));
    const load = S.load = new Load(S, pick);
    const men: Body[] = [];
    for (let i = 0; i < 2; i++) {
      const p = S.C.ground(S.g, truck.s - 6 - i * 1.3, REST - .8 - i * 1.4);
      const b = k.npc('runner' + i, 'blindado_man' + i, p.p, p.yaw, { model: i ? 'm_business_03' : 'm_business_02', sex: 'm', seed: 8890 + i, palette: { upper: 'black', lower: 'black' } });
      men.push(b);
      const carried = load.boxes[i], a = b.a as any;
      const way = [S.C.ground(S.g, truck.s - 5.2, REST - 2.4 - i * .5).p, S.C.ground(S.g, truck.s + 3, REST - 2.7 - i * .5).p];
      const goal = S.C.ground(S.g, STOP + 5.2, -.4 - i * .7).p;
      // Leave the runner's lower body in its normal gait. Both wrists ride
      // the steel edges of the same 62 cm case, including during a turn.
      const left = [0, 0, 0], right = [0, 0, 0];
      const letGo = () => {
        if (a.ikL === left) a.ikL = null;
        if (a.ikR === right) a.ikR = null;
      };
      k.f.defer(letGo);
      let distance = 0, x = b.pos[0], z = b.pos[2];
      void b.goTo(goal, { path: way, speed: 3.4 }).then(() => { if (k.f.alive) load.aboard = Math.max(load.aboard, i + 1); });
      k.every(() => {
        if (load.aboard > i) { letGo(); return false; }
        const y = a.yaw ?? 0, sn = Math.sin(y), cs = Math.cos(y);
        distance += Math.min(.24, Math.hypot(b.pos[0] - x, b.pos[2] - z));
        x = b.pos[0]; z = b.pos[2];
        const bottom = b.pos[1] + .98 + .021 * Math.sin(distance * 6.3 + i);
        carried.move([x + sn * .42, bottom, z + cs * .42], [0, Math.sin(y / 2), 0, Math.cos(y / 2)]);
        left[0] = x + sn * .356 + cs * .322; left[2] = z + cs * .356 - sn * .322;
        right[0] = x + sn * .356 - cs * .322; right[2] = z + cs * .356 + sn * .322;
        left[1] = right[1] = bottom + .054;
        a.ikL = left; a.ikR = right;
      });
    }
    await k.wait(2.7);
    // 4. The window of the cab. A palm on the glass. The runners are out of the
    // picture by now; their way to the pickup leads right past this window.
    load.aboard = 3;
    for (const [i] of men.entries()) s.leave('runner' + i);
    for (const b of men) S.g.cast.drop(b);
    k.shot(ride(truck.v, [3.3, -3.3, 1.5], [2.05, -.5, 2.06], { fov: 28, into: [3, -2.9, 1.55], dur: 4 }));
    await k.say(line('smoke'));
    // 5. The pickup leaves through the drizzle.
    pick.wish = () => ({ speed: 17, r: -.6, push: 5 });
    suv[0].wish = () => ({ speed: 18, r: -3.4, push: 5 });
    k.shot({ from: kerb(S, STOP + 1.5, .7, 2.2), look: () => { const p = pick.v.pos; return [p[0], p[1] + .9, p[2]]; }, fov: 40, fovTo: 28, dur: 3, clear: false, hand: 1 });
    k.sfx('tyre_squeal_asphalt', pick.v.pos, { follow: pick.v, gain: .7 });
    await k.wait(2.6);
  }, { end: async () => { await layBy(S, { pickup: true }); await parkTaxi(S); } });
  S.flames ??= burn(S, s);
  S.saved.at = 'stop';

  // The question belongs to its own scene: skipping the noise must not answer it.
  await s.scene('blindado_choice', async k => {
    const cab = S.get('cab')!, pick = S.get('pickup')!;
    const load = S.load ??= new Load(S, pick);
    load.aboard = 3;
    cab.place(STOP - 40, 1.1, 9);
    cab.wish = () => ({ speed: Math.max(0, Math.min(10, (STOP - TAXI - cab.s) * .7)), r: 1.3 });
    pick.wish = () => ({ speed: pick.s > STOP + 190 ? 0 : 7, r: -.6 });
    dash(k, S.cab, 1.05, -.36, 1.02, 2.6);
    k.shot(driver(S, k, 6));
    await k.say(line('torn'));
    k.shot(ride(S.cab, [-6.2, -1.9, 2], [15, .8, 1.35], { fov: 44, into: [-5.6, -1.6, 1.85], dur: 12 }));
    answer = await k.choice(T('El camión se incendia y la camioneta se lleva las cajas.', 'The truck is catching fire and the pickup is taking the boxes.'), [
      T('Sacar al chofer', 'Get the driver out'),
      T('Perseguir las cajas', 'Go after the boxes'),
    ], { who: 'maca', timeout: 14, fallback: 0, label: 'blindado' });
  }, { skip: false });
  return answer === 1 ? 'getaway' : 'rescue';
}
/** The taxi, a few lengths behind the truck, with the player in it. */
export const TAXI = 22;
export async function parkTaxi(S: Heist) {
  const cab = await S.wheel(S.STOP - TAXI, 1.3, 0);
  cab.wish = () => ({ speed: 0, r: 1.3 });
  return cab;
}
function burnSoon(S: Heist, k: Scr) { k.f.fork('fire', async f => { await f.sleep(1.4); S.flames ??= burn(S, S.s); }); }
