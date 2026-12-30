// (b) A car that stands, something on the seat, one blow at the glass. Seen from the pavement, or from behind the wheel.
import { calledAs } from '../../../player/identity';
import type { Vehicle } from '../../../core/types';
import type { Scr } from '../../script';
import type { P3 } from '../../types';
import { T, ahead, d2, d3, floorAt, yawTo } from '../../util';
import { Loot, NAME } from './loot';
import { awayFromSchools, findSite, off, type Site } from './site';
import { quietStreet } from './moto';
import { own, Quit, afoot, close, count, face, incident, neighbour, onFoot, pick, reach, recover, reward, robbed, say, shout, slink, soles, thief, type Thief, type Words } from './crew';
import { LUNA_ABORT_SPEED, LUNA_BREATH, LUNA_CREEP_LIMIT, LUNA_CUE_DIST, LUNA_MIN_CASH, LUNA_STAND_SPEED, LUNA_WAIT_SECS } from './rules';
import { W } from './lines';

const SEAT = 1, CRY: Words[] = [W.luna_grito_0, W.luna_grito_1];
const at = (v: Vehicle, x: number, y: number, z: number): P3 => { const o = [0, 0, 0]; const V: any = v; if (V.toWorldNow) V.toWorldNow(o, x, y, z); else { const w = ahead(v.pos, v.yaw ?? 0, z, -x, y); return w; } return [o[0], o[1], o[2]]; };
const seatTop = (v: Vehicle): P3 => { const s = (v.spec?.seats?.[SEAT]?.pos ?? [-.36, .59, -.2]) as number[]; return at(v, s[0], s[1] - .06, s[2] + .12); };
export const glassPlace = (v: Vehicle): { pos: P3; yaw: number } => { const o = [0, 0, 0]; v.doorPos(SEAT, o); const yaw = (v as any).doorYaw?.(SEAT) ?? (v.yaw ?? 0) + Math.PI / 2; return { pos: [o[0], o[1], o[2]], yaw }; };

/** elbow, glass, hand through the frame. `ok` may call it off until the blow lands */
export async function smash(s: Scr, th: Thief, v: Vehicle, loot: Loot, ok: () => boolean, onGlass: () => void): Promise<boolean> {
  const p = glassPlace(v), a: any = th.b.a; th.b.stop(); th.b.puppet = true; const x0 = [...th.pos], y0 = a.yaw ?? 0; let t = 0;
  try {
    await s.f.until(() => { t = Math.min(1, t + s.ctx.time.dt * 5); const w = Math.atan2(Math.sin(p.yaw - y0), Math.cos(p.yaw - y0)); for (const i of [0, 2]) a.pos[i] = x0[i] + (p.pos[i] - x0[i]) * t; a.pos[1] = floorAt(s.ctx, a.pos[0], a.pos[2], p.pos[1] + .3); a.yaw = y0 + w * t; a.quat[0] = a.quat[2] = 0; a.quat[1] = Math.sin(a.yaw / 2); a.quat[3] = Math.cos(a.yaw / 2); a.gait.speed = 0; s.ctx.ents.moved(a); return t >= 1; }, 'square up');
    if (!ok()) return false; a.play({ clip: 'car_break_window', fade: .1, speed: 1.15 }); await s.wait(.46); if (!ok() || th.out) return false;
    v.locked = true; const V: any = v; if (V.breakIn) V.breakIn(SEAT, a); s.sfx('punch', p.pos, { gain: .7 }); onGlass(); await s.wait(.34); if (th.out) return false;
    // through the frame, down to the seat, out again with the loot
    const seat = seatTop(v), rim = at(v, -(v.spec?.dims?.[0] ?? 1.75) / 2 - .02, 1.12, (v.spec?.seats?.[SEAT]?.pos?.[2] ?? -.2) + .1); let k = 0;
    await s.f.until(() => { k += s.ctx.time.dt / .34; const e = Math.min(1, k); a.ikR = rim.map((m, i) => m + (seat[i] - m) * e); a.lookAt = seat; return k >= 1; }, 'reach in');
    loot.hold(a, 'r'); s.sfx('bag_rustle', p.pos, { gain: 1 }); k = 0;
    await s.f.until(() => { k += s.ctx.time.dt / .26; const e = Math.min(1, k); a.ikR = seat.map((m, i) => m + (rim[i] + (i === 1 ? .1 : 0) - m) * e); return k >= 1 || th.out; }, 'pull out');
    return true;
  } finally { a.ikR = null; a.lookAt = null; th.b.puppet = false; }
}

export async function lunaScene(s: Scr, k: Site, o: { armed?: boolean } = {}): Promise<'back' | 'lost' | 'kept' | 'saved'> {
  const g = s.g, n = Math.floor(Math.random() * 3), v = await s.car2('victima', ['sedan_puquio', 'hatch_chasca', 'suv_apu'][n], k.berth, k.yaw, { mode: 'parked', seed: 610 + n, locked: true, engine: true, paint: [[.5, .5, .48], [.05, .13, .3], [.33, .03, .03]][n] });
  v.indicators = 2; const drv = neighbour(s, 'chofer', k.berth, k.yaw, { sex: 'f', seat: [v, 0] }), loot = new Loot(s, 'purse', pick(['red', 'tan'])); loot.put([seatTop(v)[0], seatTop(v)[1] + .36, seatTop(v)[2]], (v.yaw ?? 0) + 1.2); quietStreet(s, k);
  drv.a.play({ clip: `${drv.a.sex}_cell_phone_textmessage`, upper: true, loop: true, fade: .2 });
  const from = off(g, k, -15, 1.5), th = thief(s, 'luna', from, k.yaw, n, 'mask');
  if (!o.armed) { let t = 0; const seen = await s.f.poll<string>(dt => { t += dt; const d = d2(v.pos, s.pos); return t > 75 || d > 95 || v.hp < 70 || drv.a.seat?.v !== v ? 'no' : d < 12 || d < 38 && g.inView(v.pos, 45) ? 'yes' : null; }, 'audience'); if (seen === 'no') throw new Quit('nobody watched'); }
  let warned = false; const near = () => d3(th.pos, s.pos) < 9 && onFoot(s), ok = () => !warned && !th.out && !th.hits;
  const eye = reach(s, T('¡Oe! Gritarle', 'Hey! Shout at him'), () => near() && !warned && loot.where === 'put', () => { warned = true; shout(s, null, calledAs(s.ctx), W.luna_oe); });
  // He looks round like somebody who waits for a bus, then crosses the last metres fast.
  void th.b.goTo(off(g, k, -7, 1.3), { speed: 1.35 }); await s.f.until(() => !th.b.busy || !ok(), 'stroll');
  if (ok()) { th.b.play('idle_look_around_01', { speed: 1.4, fade: .25 }); await s.f.race(f => f.sleep(1.5), f => f.until(() => !ok())); th.a.stop(undefined, .2); }
  const p = glassPlace(v); if (ok()) { void th.b.goTo(p.pos, { speed: 3.4, stop: .5 }); await s.f.until(() => d2(th.pos, p.pos) < .75 || !ok() || !th.b.busy, 'rush'); }
  const got = ok() && await smash(s, th, v, loot, ok, () => { face(drv, 'scared'); drv.a.stop(undefined, .08); (drv.a as any).flinch?.('head', [Math.cos(v.yaw ?? 0), 0, -Math.sin(v.yaw ?? 0)], .9); (s.ctx.audio as any)?.speech?.cry?.(drv.a, 'scream'); v.horn = true; g.after(1.1, () => { v.horn = false; }); s.ctx.police?.crime('theft', v.pos, 2, th.b.a); s.ctx.peds?.panic?.(v.pos, 9, th.b.a); (s.ctx.camera as any)?.shake?.(.12, .2); });
  eye.off();
  if (!got) { // scared off
    if (th.out || th.hits) slink(s, th, W.luna_ya); else { shout(s, th, 'Choro', pick<Words>([W.luna_nada, W.luna_sapo])); void th.b.goTo(ahead(th.pos, yawTo(s.pos, th.pos), 70), { speed: 4.6 }); }
    if (loot.where === 'hand') loot.toss([th.pos[0], th.pos[1] + 1, th.pos[2]], [0, .5, 0]); else { await s.wait(1.2); await say(s, drv, drv.a.name ?? '', W.luna_salvo); reward(s, 10, 5, T('Gracias por avisar', 'Thanks for the warning')); return 'saved'; }
  }
  shout(s, drv, drv.a.name ?? '', own(drv, CRY)); s.side('driver', async q => { await q.wait(.7); await drv.alight(); face(drv, 'angry'); void drv.goTo(ahead(drv.pos, yawTo(drv.pos, th.pos), 5), { speed: 3 }).then(() => { drv.a.play({ clip: 'point', upper: true, fade: .2 }); }); });
  if (loot.where === 'hand') {
    s.music('chase', .7); const r = await afoot(s, th, { goal: T('Alcanza al choro y recupera la cartera', 'Catch the thief and get the purse back'), from: v.pos });
    if (r === 'lost') { g.hud.toast(T('Se metió por un pasaje. Lo perdiste.', 'He slipped into an alley. You lost him.'), { icon: 'shop' }); return 'lost'; }
    const y = th.a.yaw ?? 0; if (loot.where === 'hand') loot.toss([th.pos[0], th.pos[1] + 1, th.pos[2]], [Math.sin(y) * 2, 1.6, Math.cos(y) * 2]); if (!th.out) th.fall([0, 30, 0]);
    slink(s, th, W.luna_llevatela);
  }
  const r = await recover(s, loot, drv); if (r !== 'back') { if (r === 'kept') g.addRep(s.pos, -3, 'vecino'); return 'kept'; }
  await close(s, drv, own(drv, [W.luna_gracias_0, W.luna_gracias_1]));
  reward(s, 30 + Math.round(Math.random() * 4) * 5, 6, T('Propina por un rescate', 'Tip for a rescue')); return 'back';
}

/** the player stands at the wheel of a car with money on the seat */
export const standing = (s: { car: Vehicle | null; speed: number }) => { const v = s.car; return !!v && (v.type === 'car' || v.type === 'truck') && s.speed < LUNA_STAND_SPEED && (v.spec?.seats?.length ?? 0) > 1 && !v.seats.slice(1).some(Boolean) && !v.siren; };
export async function lunaOnMe(s: Scr): Promise<void> {
  const g = s.g, v = s.car!, n = Math.floor(Math.random() * 4), y = v.yaw ?? 0, spots = [[-17, 3.2], [-14, 4.4], [15, 3.6]].map(([f, r]) => { const p = ahead(v.pos, y, f, r); p[1] = floorAt(s.ctx, p[0], p[2], v.pos[1] + 1); return p; });
  const from = spots.find(p => !g.inView(p, 60) && !s.ctx.buildings?.at?.(p[0], p[2])); if (!from) throw new Quit('no way to come close unseen');
  const loot = new Loot(s, 'wallet'), th = thief(s, 'luna', from, yawTo(from, v.pos), n, 'mask'); let t = 0; const ok = () => s.car === v && s.speed < LUNA_ABORT_SPEED && !th.out && !th.hits && d2(th.pos, v.pos) < 32;
  s.side('cue', async q => { await q.until(() => d2(th.pos, v.pos) < LUNA_CUE_DIST, 'close'); shout(q, null, 'Ambulante', W.luna_aviso); g.hud.toast(T('Arranca antes de que llegue a tu luna.', 'Drive off before he reaches your window.'), { icon: 'car', dur: 4 }); });
  const go = () => { const p = glassPlace(v); void th.b.goTo(p.pos, { speed: 2.9, stop: .5 }); return p; }; go();
  await s.f.until(() => { t += s.ctx.time.dt; return d2(th.pos, glassPlace(v).pos) < .8 || !ok() || t > LUNA_CREEP_LIMIT; }, 'creep');
  let bill: ReturnType<typeof robbed> | null = null; const got = ok() && t <= LUNA_CREEP_LIMIT && await smash(s, th, v, loot, ok, () => { s.ctx.police?.crime('theft', v.pos, 2, th.b.a); (s.ctx.audio as any)?.speech?.cry?.(s.me, 'gasp'); (s.ctx.camera as any)?.shake?.(.35, .35); });
  if (!got) { void th.b.goTo(ahead(th.pos, yawTo(v.pos, th.pos), 60), { speed: 4.4 }); if (s.car === v && s.speed > 1.5) { reward(s, 0, 1, T('Buenos reflejos', 'Good reflexes')); g.hud.toast(T('Se quedó con las ganas.', 'He is left standing there.'), { kind: 'good' }); } return; }
  bill = robbed(s); s.music('chase', .7);
  const r = await afoot(s, th, { goal: T('¡Te sacaron la billetera! Bájate y corre', 'They took your wallet! Get out and run'), from: v.pos, breath: LUNA_BREATH });
  if (r !== 'lost') { if (loot.where === 'hand') loot.toss([th.pos[0], th.pos[1] + 1, th.pos[2]], [0, 1.6, 0]); if (!th.out) th.fall([0, 30, 0]); slink(s, th, W.luna_toma); }
  if (r === 'lost' || await recover(s, loot, null, { mine: true }) !== 'back') { const lost = bill.gone(); g.hud.toast(T(`Perdiste ${soles(lost)} y una luna.`, `You lost ${soles(lost)} and a window.`), { kind: 'bad' }); return; }
  bill.back(); reward(s, 0, 3, T('Recuperaste lo tuyo', 'You got it back')); g.hud.toast(T(`Recuperaste ${NAME.wallet.es}.`, `You got ${NAME.wallet.en} back.`), { kind: 'good' });
}
export async function lunas(s: Scr) {
  await incident(s, async q => {
    if (standing(q)) { if (q.g.money < LUNA_MIN_CASH || !awayFromSchools(q.g, q.pos)) throw new Quit('nothing to take'); let t = 0; await q.f.poll(dt => { if (!standing(q)) throw new Quit('drove on'); return (t += dt) > LUNA_WAIT_SECS; }, 'stands'); return lunaOnMe(q); }
    if (q.car && q.speed > 9) throw new Quit('too fast'); const k = findSite(q.g, q.pos, { min: 15, max: 60, before: 22, after: 18, free: 8, hidden: true, ahead: q.pos }); if (!k) throw new Quit('no kerb');
    const r = await lunaScene(q, k); if (r === 'back' || r === 'saved') count(q, 'luna');
  });
}
