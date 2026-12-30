// What is left at the end of the night: blue light, drizzle and the bill.
import type { Body } from '../../cast';
import { LOOKS } from '../../cast';
import type { L } from '../../types';
import { T, yawTo } from '../../util';
import { BOSS, line } from './lines';
import { fill, kerb } from './opening';
import { COLOR, type Heist } from './set';
import { layBy, REST, TAXI } from './stop';
import { carry } from './rescue';
import { thing } from './truck';

export type Ending = 'rescate' | 'devuelto' | 'quedado';
export interface Result { end: Ending; pay: number; stats: { label: L; value: string }[]; title: L; why: L; rep: number }

/** Maca on her feet at a mark, whatever she was doing. */
async function stand(S: Heist, s0: number, r: number, look: number[]) {
  const { s } = S, P: any = s.ctx.player, q = S.C.ground(S.g, s0, r).p;
  if (P.vehicle) { if (P.ride?.drop) P.ride.drop(); if (P.vehicle) await P.exitVehicle?.(); }
  await s.place(q, yawTo(q, look), { fade: false });
}
/** Patrol cars behind the scene, with their lights on and the siren off. */
async function patrol(S: Heist, at: number, r: number, n = 2) {
  for (let i = 0; i < n; i++) {
    S.gone('unit' + i);
    const run = await S.car('unit' + i, i ? 'police_puquio' : 'police_apu', at - i * 7.5, r + i * .6, { seed: 71 + i });
    const v = run.v as any;
    v.siren = true; v.sirenMute = true; v.headlights = 0;
    run.wish = () => ({ speed: 0, r: r + i * .6 });
  }
}
const face = (b: Body, p: ArrayLike<number>) => { b.put(b.pos, yawTo(b.pos, p as any)); };

export async function dinner(S: Heist, o: { tin: boolean; left: number }): Promise<Result> {
  const { s, STOP } = S, at = STOP - TAXI - 3, spot = (d: number, r: number) => S.C.ground(S.g, at + d, REST + r);
  await s.black(true, .5);
  if (!S.get('truck')) await layBy(S);
  const wil = S.s.people.get('wilmer') as Body, A = spot(0, .7).p, B = spot(1.25, 1.1).p, D = spot(.75, -.55).p;
  await stand(S, at, REST + .7, B);
  if (wil.a.seat) wil.leaveSeat();
  wil.stop();
  wil.put(B, yawTo(B, A));
  const tello = s.npc('tello', 'tello', D, yawTo(D, A)), cusi = s.npc('cusi', 'cusi', S.C.ground(S.g, STOP - 5, REST - 1.6).p, S.C.at(STOP).yaw);
  await patrol(S, at - 9, REST - 2.2);
  if (o.tin) carry(S, wil.a);
  S.flames?.grow(2.2);
  const big = s.ctx.fx?.emitter('fire_large', { pos: S.armour.point(0, 1.1, 2.7), scale: .8 });
  s.f.defer(() => big?.stop());
  await s.scene('blindado_dinner', async k => {
    k.music('sad', .35);
    fill(k, B, S.C.at(at).yaw + Math.PI);
    // The truck burns quietly behind them; Cusi fights it with an old extinguisher.
    k.shot({ from: kerb(S, at - 6.5, REST + 1.7, 1.45), to: kerb(S, at - 5.2, REST + 1.3, 1.5), look: () => S.armour.point(0, 1.4, 0), fov: 31, dur: 6, ease: 'lin', hand: .4 });
    let t = 0;
    k.every(dt => {
      if ((t -= dt) > 0) return;
      t = .12;
      const p = cusi.pos, q = S.armour.point(0, 1, 3), y = yawTo(p, q);
      k.ctx.fx?.burst('steam_food', [p[0] + Math.sin(y) * .6, p[1] + 1, p[2] + Math.cos(y) * .6], { dir: [Math.sin(y), .15, Math.cos(y)], scale: 1.6 });
    });
    k.ctx.fx?.burst('embers', S.armour.point(0, 1.6, 2.6), { n: 40, dir: [0, 1, 0] });
    await k.wait(3.6);
    k.cine.cover([k.me, wil.a, tello.a]);
    if (o.tin) wil.a.play({ clip: 'eat', loop: true, upper: true, fade: .3 });
    await k.say(line(o.tin ? 'dinner' : 'sorry'));
    await k.say(line(o.tin ? 'note' : 'memory'));
    await k.say(line('jose'));
    await k.wait(.6);
    // Leave them there, three small figures and the sea.
    k.shot({ from: kerb(S, at - 9, REST - 2.6, 2.6), to: kerb(S, at - 14, REST - 3.4, 5.2), look: () => [B[0], B[1] + 1.3, B[2]], fov: 40, dur: 5 });
    await k.wait(4);
  });
  return {
    end: 'rescate', pay: 600 + (o.tin ? 150 : 0), rep: 6, title: T('Carrera completa', 'Fare complete'),
    why: T('Banco Tumi: recompensa', 'Banco Tumi: reward'),
    stats: [
      { label: T('Chofer', 'Driver'), value: S.g.hud.t(T('a salvo', 'safe')) },
      { label: T('Táper', 'Lunch box'), value: S.g.hud.t(o.tin ? T('tibio', 'warm') : T('perdido', 'lost')) },
      { label: T('Tiempo de sobra', 'Time to spare'), value: Math.round(o.left) + ' s' },
    ],
  };
}

export async function counting(S: Heist, o: { s: number; secs: number }): Promise<Result> {
  const { s, g } = S, at = o.s, w = S.C.width(at) - 1.5, spot = (d: number, r: number) => S.C.ground(g, at + d, r);
  await s.black(true, .5);
  // Everybody is put in order behind black: the pickup slewed across the outer lane.
  S.wipe();
  const pick = await S.car('pickup', 'pickup_runa', at + 6, w - .4, { paint: COLOR.gang, plate: '', seed: 31 });
  pick.stop();
  const P0 = spot(6, w - .6);
  (pick.v as any).teleport?.(P0.p, P0.yaw + .62);
  pick.v.engineOn = false; pick.v.headlights = 1;
  const cab = S.runner(S.cab), C0 = spot(-5.5, w - .3);
  cab?.stop();
  const A = spot(-1.4, w - 1.9).p, B = spot(.4, w - 2.5).p, D = spot(-.9, w - 3.5).p;
  await stand(S, at - 1.4, w - 1.9, B);
  (S.cab as any).toSim?.();
  (S.cab as any).teleport?.(C0.p, C0.yaw);
  const boss = s.npc('boss', BOSS, B, yawTo(B, A), { ...LOOKS.guard1, seed: 8890, palette: { upper: 'black', lower: 'black' }, name: BOSS });
  const M = spot(1.7, w - 1.6).p, man = s.npc('man', 'blindado_man', M, yawTo(M, A), { model: 'm_business_03', sex: 'm', seed: 8891, palette: { upper: 'black', lower: 'black' } });
  const box = [0, 1, 2].map(i => { const q = spot(-2.6 - i * .15, w - .7 + (i % 2) * .72); return thing(s, 'box', [q.p[0], q.p[1] + (i === 2 ? .315 : 0), q.p[2]], q.yaw + .2 * i); });
  for (const b of [boss, man]) b.a.play({ clip: 'hands_up_idle', loop: true, fade: .1 });
  await patrol(S, at - 14, -1.2);
  const tello = s.npc('tello', 'tello', spot(-12, w - 3.4).p, P0.yaw);
  let keep = false;
  await s.scene('blindado_count', async k => {
    k.music('night', .4);
    fill(k, B, S.C.at(at).yaw + Math.PI);
    k.shot({ from: kerb(S, at - 8.4, w - 3.9, 1.5), to: kerb(S, at - 7, w - 3.6, 1.45), look: [B[0], B[1] + 1.1, B[2]], fov: 40, dur: 6, ease: 'lin', hand: .4 });
    await k.wait(2);
    k.cine.cover([k.me, boss.a]);
    await k.say(line('end'));
    const q = spot(-2.7, w - .5).p;
    k.shot({ from: [A[0], A[1] + 1.5, A[2]], look: [q[0], q[1] + .25, q[2]], fov: 40, dur: 3, hand: .5 });
    k.sfx('ui_cash_in', q, { gain: .6 });
    await k.say(line('coins'));
    // The notebook is what they were sent for.
    let n = 0;
    await k.say(line('book'), { onLine: () => { const [a, b] = n++ % 2 ? [boss.a, k.me] : [k.me, boss.a]; k.shot(k.cine.single(a, b, { close: true, dur: 6 })); } });
  }, { end() { tello.put(D, yawTo(D, A)); } });
  await s.scene('blindado_deal', async k => {
    fill(k, A, S.C.at(at).yaw);
    k.shot({ from: kerb(S, at + 1.4, w - 4.4, 1.6), look: [A[0], A[1] + 1.35, A[2]], fov: 34, dur: 8, to: kerb(S, at + .9, w - 4.1, 1.55), ease: 'lin' });
    keep = await k.choice(T('Tello viene contando las cajas. Son tres.', 'Tello is on her way, counting boxes. There are three.'), [
      T('Devolver las tres', 'Hand over all three'), T('Que cuente dos', 'Let her count two'),
    ], { who: 'maca', timeout: 14, fallback: 0, label: 'cajas' }) === 1;
    if (keep) box[2].show(false);
  }, { skip: false });
  face(tello, A);
  await s.scene('blindado_bill', async k => {
    fill(k, A, S.C.at(at).yaw + Math.PI);
    k.cine.cover([k.me, tello.a]);
    await k.say(line(keep ? 'kept' : 'returned'));
    await k.say(line('power'));
    k.shot({ from: kerb(S, at - 5, w - 5, 1.8), to: kerb(S, at - 10, w - 5.6, 5), look: [A[0], A[1] + 1.2, A[2]], fov: 40, dur: 4.5 });
    await k.wait(3.6);
  });
  const time = { label: T('Persecución', 'Chase'), value: Math.round(o.secs) + ' s' };
  return keep
    ? { end: 'quedado', pay: 1500, rep: -8, title: T('El vuelto', 'Keep the change'), why: T('Monedas de diez céntimos', 'Ten-cent coins'), stats: [{ label: T('Cajas entregadas', 'Boxes returned'), value: '2 / 3' }, time] }
    : { end: 'devuelto', pay: 450, rep: 5, title: T('Cuentas claras', 'Clean accounts'), why: T('Banco Tumi: recompensa', 'Banco Tumi: reward'), stats: [{ label: T('Cajas entregadas', 'Boxes returned'), value: '3 / 3' }, time] };
}

/** Pays, remembers the ending and shows the card. Nights after the first of a
 * kind pay a third, so the truck does not become a job. */
export async function pay(S: Heist, r: Result) {
  const { g, s } = S, D = S.saved, ends = D.ends ??= [], first = !ends.includes(r.end);
  const n = first ? r.pay : Math.round(r.pay / 30) * 10;
  if (first) { ends.push(r.end); g.addRespect(1); g.addRep(s.pos, r.rep, r.end === 'quedado' ? 'robo' : 'ayuda'); }
  g.addMoney(n, r.why);
  D.at = undefined; D.armour = undefined;
  // For whoever tells the rest of his story: Maca has read the signature.
  if (!g.flags.joseTumi) {
    g.flags.joseTumi = r.end;
    g.phone.later('Número oculto', r.end === 'rescate'
      ? T('Bonito taxi, señora. El camión era mío. José.', 'Nice taxi, madam. The truck was mine. José.')
      : T('Bonito taxi, señora. El cuaderno es mío. José.', 'Nice taxi, madam. The notebook is mine. José.'), 45);
  }
  await s.black(true, .5);
  s.sting('passed');
  await g.hud.missionEnd({ passed: true, title: r.title, reward: n, stats: [{ label: T('Blindaje', 'Armour'), value: Math.round(S.shield * 100) + ' %' }, ...r.stats, { label: T('Finales', 'Endings'), value: `${ends.length} / 3` }] });
}
