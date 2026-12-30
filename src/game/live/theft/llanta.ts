// (c) Three nuts, four bricks, one wheel less. A team at work on a parked car while its owner is on the phone a few metres away.
import { calledAs } from '../../../player/identity';
import type { Vehicle } from '../../../core/types';
import type { Scr } from '../../script';
import type { P3 } from '../../types';
import { T, ahead, d2, d3, floorAt } from '../../util';
import { findSite, off, type Site } from './site';
import { quietStreet } from './moto';
import { Tyre } from './tyre';
import { own as theirs, Quit, close, count, face, incident, neighbour, onFoot, pick, player, reach, reward, say, shout, slink, thief, wheels, type Words } from './crew';
import { W } from './lines';

const REAR_RIGHT = 3;
/** bricks under the sill, one after the other */
function bricks(s: Scr, v: Vehicle, t: Tyre) {
  const hub = t.hub, y = v.yaw ?? 0, w = v.spec?.wheels?.[REAR_RIGHT]?.pos ?? [-.75, .31, -1.3], base = ahead(hub, y, .56, w[0] < 0 ? -.2 : .2), g = floorAt(s.ctx, base[0], base[2], v.pos[1] + .4);
  const put = (i: number) => { const row = Math.floor(i / 2), p = ahead([base[0], g + row * .0905, base[2]], y, row % 2 ? 0 : (i % 2 - .5) * .14, row % 2 ? (i % 2 - .5) * .14 : 0); s.prop('brick_single', p, y + (row % 2 ? 0 : Math.PI / 2) + (i % 3 - 1) * .04, { own: true, solid: false }); s.sfx('brick_drop', p, { gain: .55, pitch: .95 + i * .03 }); };
  return { put, at: base };
}
/** hands on the nuts: a slow circle round the hub, click after click */
function wrench(s: Scr, a: any, t: Tyre): () => void {
  let k = 0, click = 0; const sd = Math.sign((t.v.spec?.wheels?.[t.i]?.pos?.[0] ?? -1)), y = (t.v.yaw ?? 0) + sd * Math.PI / 2;
  const off = s.f.every(dt => { k += dt; const h = t.hub, nut = Math.floor(k / 1.1) % 5 * 2.51, sw = Math.sin(k * 7) * .5, r = .055, o = ahead(h, y, .14, Math.cos(nut) * r, Math.sin(nut) * r); a.ikR = ahead(o, y, .04, Math.cos(sw) * .13, Math.sin(sw) * .13); a.ikL = ahead(h, y, .07, -.15, .1); a.lookAt = h; if ((click -= dt) <= 0) { click = .45; s.sfx('hit_metal', h, { gain: .28, pitch: 1.35 + (k * 7 % 3) * .06 }); } });
  return () => { off(); a.ikL = a.ikR = null; a.lookAt = null; };
}
export async function llantaScene(s: Scr, k: Site, o: { armed?: boolean } = {}): Promise<'back' | 'lost' | 'left' | 'saved'> {
  const g = s.g, c = s.ctx, n = Math.floor(Math.random() * 3), v = await s.car2('victima', ['suv_apu', 'sedan_puquio', 'hatch_chasca'][n], k.berth, k.yaw, { mode: 'parked', locked: true, seed: 640 + n, paint: [[.6, .6, .58], [.04, .04, .045], [.03, .09, .26]][n] });
  const bay = off(g, k, 7.6, -1.12), car = await s.car2('fuga', 'old_sedan', bay, k.yaw, { mode: 'parked', engine: true, seed: 660 + n, wear: .7, dirt: .7, paint: [.2, .035, .03] }); quietStreet(s, k);
  const tyre = new Tyre(s, v, REAR_RIGHT), look = thief(s, 'campana', bay, k.yaw, n + 1, 'mask', [car, 0]), at = tyre.place, man = thief(s, 'llantero', at.pos, at.yaw, n, 'mask'), own = neighbour(s, 'dueno', off(g, k, -19, 1.8), k.yaw + Math.PI + .5), A: any = man.b.a;
  own.a.play({ clip: `${own.a.sex}_cell_phone_talk_01`, upper: true, loop: true, fade: .2 }); const B = bricks(s, v, tyre);
  A.play({ clip: `${A.sex}_crouch_idle`, loop: true, fade: .15 }); man.b.puppet = true; let stop = wrench(s, A, tyre);
  if (!o.armed) { let t = 0; const seen = await s.f.poll<string>(dt => { t += dt; const d = d2(v.pos, s.pos); return t > 80 || d > 95 ? 'no' : d < 15 || d < 40 && g.inView(v.pos, 45) ? 'yes' : null; }, 'audience'); if (seen === 'no') throw new Quit('nobody watched'); }
  // From here on the player may step in at any moment.
  let alarm = false; const caught = () => alarm || man.hits > 0 || man.out || look.hits > 0 || onFoot(s) && d3(man.pos, s.pos) < 3.4;
  const cry = reach(s, T('¡Oe! Gritarles', 'Hey! Shout at them'), () => !alarm && onFoot(s) && d2(man.pos, s.pos) < 16, () => { alarm = true; shout(s, null, calledAs(s.ctx), W.llanta_oe); });
  const until = (sec: number) => s.f.race(f => f.sleep(sec), f => f.until(caught, 'caught')).then(r => r[0] === 1);
  const up = () => { stop(); man.b.puppet = false; A.stop?.(undefined, .25); };
  let scared = false; for (let i = 0; i < 6 && !scared; i++) { scared = await until(.62); if (!scared) B.put(i); }
  scared ||= await until(1.5);
  const run = async (q: Scr) => { if (man.out) { await man.rise(q); } if (!man.b.alive) return; const ok = await man.b.board(car, 1, () => q.f.alive); if (ok || car.driver) q.drive(car, { flee: s.me, style: 'race' }); };
  const flee = (w: Words) => { shout(s, look, 'Campana', w); car.horn = true; g.after(.7, () => { car.horn = false; }); up(); if (!look.out && look.b.a.seat) s.side('getaway', async q => { const r = await q.f.race(() => run(q), f => f.sleep(14)); void r; q.drive(car, { flee: s.me, style: 'race' }); }); else slink(s, look); };
  if (scared) { cry.off(); flee(W.llanta_agua); if (own.alive) { await s.wait(1.4); void own.goTo(off(g, k, -4.4, 1.2), { speed: 3 }); await s.wait(2.6); await close(s, own, W.llanta_salvo); } reward(s, 15, 5, T('Gracias por avisar', 'Thanks for the warning')); g.later.push(car); s.cars.delete('fuga'); return 'saved'; }
  // Off it comes, into the arms, along the pavement to the other car.
  stop(); s.sfx('hit_metal_ring', tyre.hub, { gain: .9 }); tyre.take(); A.play({ clip: 'lift_box', fade: .12, speed: 1.25 }); tyre.carry(man.b.a); await s.wait(.75); up();
  s.ctx.police?.crime('theft', v.pos, 2, man.b.a); own.a.stop?.(undefined, .2); face(own, 'surprised'); s.side('owner', async q => { shout(q, own, own.a.name ?? '', theirs(own, [W.llanta_grito_0, W.llanta_grito_1]), 'scream'); await q.wait(.5); face(own, 'angry'); await Promise.resolve(own.goTo(off(g, k, -3.6, 1.1), { speed: 3.8 })); own.a.play({ clip: `${own.a.sex}_gestic_talk_angry_01`, upper: true, loop: true, fade: .25 }); });
  g.setGoal(T('¡Córtales el paso antes de que carguen la llanta!', 'Cut them off before they load the wheel!'));
  const doorAt = (): P3 => { const p = [0, 0, 0]; car.doorPos(Math.min(3, car.seats.length - 1), p); return [p[0], p[1], p[2]]; }; void man.b.goTo(doorAt(), { speed: 2.3, stop: .45, straight: true });
  const load = await s.f.race<any>(f => f.until(() => d2(man.pos, doorAt()) < .8, 'load'), f => f.until(caught, 'caught')); cry.off();
  let loose = load[0] === 1;
  if (!loose) { const i = Math.min(3, car.seats.length - 1); man.b.stop(); (car as any).openDoor?.(i, true); if (await until(.8)) loose = true; else { tyre.stow(car); s.sfx('box_drop', car.pos, { gain: .9 }); await s.wait(.45); } (car as any).openDoor?.(i, false); }
  if (loose) {
    const y = man.a.yaw ?? 0; tyre.drop([Math.sin(y) * 1.6, 1, Math.cos(y) * 1.6]); s.sfx('box_drop', man.pos, { gain: .9 }); flee(W.llanta_bota); g.later.push(car); s.cars.delete('fuga');
  } else {
    if (await s.f.race(f => s.on(f).any(async () => { await man.b.board(car, 1, () => f.alive); }, async q => { await q.wait(5); })).then(() => !look.b.a.seat)) { tyre.drop([0, 1, 0]); }
    else {
      s.music('chase', .75); const r = await wheels(s, car, [look], why => { const y = car.yaw ?? 0; tyre.drop([(car.vel?.[0] ?? 0) * .6 - Math.cos(y) * 2.4, 1.8, (car.vel?.[2] ?? 0) * .6 + Math.sin(y) * 2.4], ahead(car.pos, y, -.6, 1.35, 1)); if (why === 'nerves') shout(s, man, 'Choro', W.llanta_deja); }, { goal: T('Persigue el sedán rojo y recupera la llanta', 'Chase the red sedan and get the wheel back'), patience: 130, bark: [W.llanta_nervio_0, W.llanta_nervio_1] });
      if (r === 'lost') { g.hud.toast(T('Se fueron con la llanta. El dueño ya llamó a la grúa.', 'They are gone with the wheel. The owner has called a tow truck.'), { icon: 'garage' }); return 'lost'; }
      if (r === 'dropped') { s.drive(car, { flee: s.me, style: 'race' }); g.later.push(car); s.cars.delete('fuga'); }
    }
  }
  return bring(s, tyre, own);
}
/** pick the wheel up, carry it home, put it on */
async function bring(s: Scr, t: Tyre, own: ReturnType<typeof neighbour>): Promise<'back' | 'left'> {
  const g = s.g, P = player(s), gone = (f: any, r: number) => { let x = 0; return f.poll((dt: number) => { x = d2(t.pos, s.pos) > r && d2(t.v.pos, s.pos) > r ? x + dt : 0; return x > 8; }, 'gone'); };
  g.setGoal(T('Recoge la llanta', 'Pick up the wheel')); if ((await s.f.race<any>(f => s.on(f).use(() => t.pos, T('Cargar la llanta', 'Lift the wheel'), { r: 1.9, clip: 'lift_box', icon: 'garage', priority: 9, enabled: () => onFoot(s) }), f => gone(f, 170)))[0]) return 'left';
  t.carry(s.me); P.setSlow?.('llanta', .7); s.f.defer(() => P.setSlow?.('llanta', null)); s.me.play({ clip: 'carry_box', upper: true, loop: true, fade: .2 } as any); s.f.defer(() => s.me.stop?.('carry_box', .3));
  // Into a car with it: it rides on the back seat. Out again: back into the arms.
  s.f.every(() => { if (t.on) return false; if (s.car && t.by === s.me) { t.stow(s.car); P.setSlow?.('llanta', null); s.me.stop?.('carry_box', .2); } else if (!s.car && t.by && t.by !== s.me && onFoot(s)) { t.carry(s.me); P.setSlow?.('llanta', .7); s.me.play({ clip: 'carry_box', upper: true, loop: true, fade: .2 } as any); } });
  g.setGoal(T('Lleva la llanta al carro', 'Bring the wheel to the car')); if ((await s.f.race<any>(f => s.on(f).use(() => t.place.pos, T('Poner la llanta', 'Fit the wheel'), { r: 1.8, hold: 1.2, icon: 'garage', priority: 9, enabled: () => onFoot(s) }), f => gone(f, 200)))[0]) return 'left';
  P.setSlow?.('llanta', null); s.me.stop?.('carry_box', .3); s.sfx('hit_metal_ring', t.hub, { gain: .8 }); t.fit(); s.sfx('hit_metal', t.hub, { gain: .6, pitch: 1.4 });
  if (own.alive) { own.a.stop?.(undefined, .3); face(own, 'happy'); void own.goTo(ahead(t.place.pos, t.place.yaw + Math.PI, 1.1), { speed: 2 }); await s.wait(.8); await say(s, own, own.a.name ?? '', theirs(own, [W.llanta_gracias_0, W.llanta_gracias_1])); }
  reward(s, 40 + Math.round(Math.random() * 4) * 5, 7, T('Propina por una llanta', 'Tip for a wheel')); return 'back';
}
export async function llantas(s: Scr) {
  await incident(s, async q => {
    if (q.car && q.speed > 9) throw new Quit('too fast'); const k = findSite(q.g, q.pos, { min: 20, max: 66, before: 24, after: 24, free: 11, hidden: true, ahead: q.pos }); if (!k) throw new Quit('no kerb');
    const r = await llantaScene(q, k); if (r === 'back' || r === 'saved') count(q, 'llanta');
  });
}
