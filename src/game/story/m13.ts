// 13 · Piso quince — nobody looks at the people who clean. A key shaped like a sea lion, a man who sits in the dark, and a terrace with no way down but one.
import type { Player } from '../../player/player';
import type { MissionDef } from '../mission'; import { LAYER } from '../../core/types'; import type { Scr } from '../script'; import type { P3 } from '../types'; import { T, ahead, d2, yawTo } from '../util'; import { lerp, quat, smooth } from '../../core/math'; import { Stealth } from '../stealth'; import { airborne, chopper, flyer, gates, lift, takeOn, touchdown, wing } from '../flight'; import { carried, elevator } from './stagecraft'; import * as S from './sets';
/** The reception at night: one lamp on the counter between the guard and whoever comes in, the two screens turned down as anybody does who sits in front of them for twelve hours. */
function nightDesk(m: Scr, r: { p: P3 }) {
  const W: any = m.ctx.world, S0: any = m.ctx.gfx?.scene;
  carried(m, 'desk', [-143.72, 76.09, 1027.42], .35);
  const dim = (k: number) => { for (const q of W?.propsNear?.(r.p, 6) ?? []) if (q.model === 'monitor' && Math.abs(q.pos[1] - r.p[1]) < 2 && q.inst >= 0) S0?.setEmissive?.(q.inst, k); };
  // They stream in with the lobby, on the way across the street.
  let t = 0; m.f.every(dt => { t -= dt; if (t <= 0) { t = 1; dim(.06); } return true; }); m.f.defer(() => dim(1));
}
const spot = (m: Scr, id: string) => S.at(m.g, 'tower', id); const CEIL = 121;
/** down to the sea edge, round the building, out of the mist over the bridge */
const ROUTE: P3[] = [[-208, 126, 1078], [-264, 120, 1096], [-330, 113, 1090], [-398, 105, 1072], [-458, 98, 1024], [-526, 95, 974], [-606, 93, 908], [-694, 93, 826], [-776, 92, 742], [-848, 91, 650], [-902, 86, 566]];
const SMOCK = { id: 'limpieza', name: T('Uniforme de limpieza', 'Cleaner’s uniform'), palette: { top: '#6f9a93', bottom: '#38454f', shoes: '#d9d6cf' }, owned: true, tags: ['work', 'cleaner'] };
/** key, white model, the glow of a computer nobody switched off */
function office(m: Scr) {
  const k = spot(m, 'key'), q = spot(m, 'maquette'); const key = m.item('key', k.p, k.yaw); if (!q.real) m.item('maquette', q.p, q.yaw); const d = spot(m, 'desk'); if (!d.real) { m.prop('desk_office', m.at(d.p, d.yaw, 1.4), d.yaw, { own: true, solid: true }); m.prop('office_chair', m.at(d.p, d.yaw, 2.4), d.yaw + Math.PI, { own: true, solid: true }); } const L: any = m.ctx.gfx?.lights; try { const h = L?.add?.({ pos: [k.p[0], k.p[1] + .5, k.p[2]], color: [9, 13, 17], range: 5, radius: .15, importance: 2 }, true); m.f.defer(() => { try { L.remove?.(h); } catch { } }); } catch { } return { k, key, d };
}
async function smock(m: Scr) { const w = (m.ctx.player as any)?.wardrobe; if (!w?.add || m.g.testing) return; try { w.add('maca', SMOCK); if (w.current !== SMOCK.id) { m.vars.wore = w.current; await w.wear(SMOCK.id, { quiet: true }); } } catch (e) { console.warn('[m13]', e); } }
async function undress(m: Scr) { const w = (m.ctx.player as any)?.wardrobe; if (w?.current === SMOCK.id) try { await w.wear((m.vars.wore as string) || 'casual', { quiet: true }); } catch { } }
/** The terrace is only 2.5 m deep. The end mark sits in the gap between
 * the last chair and the planter, 1.5 m inside the 1.15 m glass rail.
 * Work in metres out to sea, then along the rail towards the first gate. */
function terraceFlight(end: ReturnType<typeof spot>) {
  const at = (out: number, along: number, height = 0) => ahead(end.p, end.yaw, out, along, height);
  const catchAt = 3.72;
  // The wing has an 11 m span. Bank away from the parapet on the way
  // in, flare for the catch and accelerate towards the first ring.
  const pilot = (t: number) => {
    const d = t - catchAt, turn = Math.max(0, d), approach = Math.min(0, d);
    const lateral = 8.6 * d - .45 + .65 * turn * turn;
    const offset = 6.1 + .22 * approach * approach + 2.6 * turn * turn;
    const yaw = end.yaw - Math.atan2(8.6 + 1.3 * turn, .44 * approach + 5.2 * turn);
    const p = at(offset, lateral, -.98 - .55 * d + .18 * approach * approach);
    return { p, yaw, bank: .23 + .09 * smooth(-1, .65, d) };
  };
  return { at, pilot, catchAt };
}

async function jump(m: Scr, end: ReturnType<typeof spot>) {
  const { at, pilot, catchAt } = terraceFlight(end), start = pilot(0);
  const teo = m.npc('teo', 'teo', start.p, start.yaw);
  const lines = m.g.dialog.ids('m13_roof');
  await m.scene('m13_jump', async s => {
    const wing = flyer(s, teo, 'teo'), player = s.ctx.player as Player, maca = s.me;
    const run = at(.08, 0), rail = end.yaw;
    const takeoff = catchAt - 1.04;
    let time = 0, vault = false, caught = false;
    wing.set(start.p, start.yaw, start.bank);
    m.sfx('paraglider_wind_loop', at(6, 0), { gain: .9 });
    s.side('takeoff mark', p => p.walkMe(run, rail + .65, 1.35));
    const pose = (actor: typeof maca, p: P3, yaw: number, roll = 0) => {
      for (let j = 0; j < 3; j++) actor.pos[j] = p[j];
      actor.yaw = yaw;
      quat.euler(actor.quat, yaw, 0, roll);
      s.ctx.ents.moved(actor);
    };
    const until = (t: number) => s.until(() => time >= t, 'flight');
    s.f.every(dt => {
      time += dt;
      const f = pilot(time);
      wing.set(f.p, f.yaw, f.bank);
      // The wing hangs from a spreader .12 m forward, 1.12 m high.
      // Keep both seated hips on their own side of it as the wing banks.
      const seat = (forward: number, drop: number) => ahead(f.p, f.yaw,
        .12 + forward, drop * Math.sin(f.bank), 1.12 - drop * Math.cos(f.bank));
      pose(teo.a, seat(-.25, .79), f.yaw, -f.bank);
      if (!vault) return;
      const u = time - takeoff;
      const front = seat(.36, .84);
      if (!caught && u > .78) {
        caught = true;
        maca.play({ clip: 'glide_passenger', loop: true, fade: .23 });
      }
      // The vault reaches the rail on frame 11. Carry the momentum
      // through the far side into free fall, then settle in the harness.
      const fall = Math.max(0, u - .4);
      const p = at(.08 + 3.65 * u + 3.9 * fall * fall, 0,
        .37 * smooth(.02, .31, u) + .9 * fall - 4.905 * fall * fall);
      const k = smooth(.74, 1.04, u);
      for (let j = 0; j < 3; j++) p[j] = lerp(p[j], front[j], k);
      pose(maca, p, lerp(rail, f.yaw, smooth(.46, 1.04, u)), -f.bank * k);
    });

    // Look along the outside of the balcony so the approaching canopy
    // clears the office glazing and Maca stays in the foreground.
    s.shot({ from: at(3.45, 4.25, 1.7), to: at(3.05, 3.65, 1.53),
      look: at(1.35, -4.6, 2.35), fov: 47, dur: 1.55, hand: .1 });
    await until(1.23);
    m.talkOver(lines[3], { gestures: false });
    await until(1.56);
    s.shot({ from: () => ahead(teo.pos, rail, 2.58, 1.3, 1.81),
      look: () => ahead(teo.pos, rail, 0, 0, .98), fov: 34, hand: .08 });
    // Match the last stride to the rail while the camera is on Teo.
    // Restore a safe footing on skip, cancellation or control transfer.
    if (player?.puppet) {
      player.puppet(true);
      s.f.defer(() => {
        if (player.ent !== maca || player.state !== player.puppetS) return;
        pose(maca, run, rail);
        maca.stop(undefined, .1);
        player.puppet(false);
      });
      pose(maca, run, rail);
      maca.gait.speed = maca.gait.strafe = 0;
    }
    await until(2.34);
    s.shot({ subjects: [maca], from: at(3.95, 4.5, 1.87), to: at(4.45, 5.8, 1.46),
      look: () => ahead(maca.pos, rail, .67, 0, 1.05),
      fov: 37, fovTo: 45, dur: 1.36, hand: .1 });
    m.talkOver(lines[4], { gestures: false });
    await until(takeoff);
    vault = true;
    // The script moves the root along the arc, so only play the vault pose.
    player.play?.('vault', { speed: 1.02, fade: .085, root: 'none' });
    await until(3.60);
    m.sfx('canopy_open', at(6, 0), { delay: .25 });
    s.shot({ from: at(17.5, 6.4, 2.7), to: at(21.5, 9.1, 3.8),
      look: () => ahead(teo.pos, rail, 0, 0, 3.53),
      fov: 55, fovTo: 61, dur: 1.45, hand: .08 });
    await until(4.72);
  });
}

function launchMark(m: Scr) {
  const end = spot(m, 'terrace_end');
  return terraceFlight(end).at(10.8, 12, end.real ? -1.8 : 60);
}

const loadWind = (m: Scr) => (m.ctx.player as Player | undefined)?.glide?.air?.load();

function prepareLaunch(m: Scr, a: P3) {
  // The swap checks a 60 m radius at every height from the roof down
  // to street level. A sphere centred on the pilot misses the far side
  // of the block. Stream the buildings halfway down and the street below.
  const street = m.ctx.world?.groundY?.(a[0], a[2]) ?? a[1];
  const ground = m.ctx.world?.retain?.([a[0], street, a[2]]);
  const block = m.ctx.buildings?.retain?.([a[0], (a[1] + street) / 2, a[2]]);
  if (ground) m.f.defer(ground);
  if (block) m.f.defer(block);
  return loadWind(m);
}

/** Keep a moving view out over the coast while the pilot takes control.
 * The lead swap and the flight rig can finish on different render frames. */
async function joinFlight(m: Scr, a: P3) {
  const wind = prepareLaunch(m, a), y = yawTo(a, ROUTE[0]);
  const g = m.g, serial = g.hud.fadeSerial, start = g.time;
  m.f.defer(m.cine.take());
  // Match the launch speed, then ease out over the same stretch of coast.
  // An unbounded move could get hundreds of metres ahead of the glider
  // while the new lead and flight assets were being prepared.
  const eye = () => {
    const age = g.time - start, t = 2.2 * age / (age + 2.2);
    return ahead(a, y, 1 + 9 * t, .85 * t, 1.5 - .8 * t);
  };
  m.shot({ from: eye, look: () => ahead(eye(), y, 35, 0, -6), fov: 61, fovTo: 58, dur: 7, hand: .1, clear: false });
  void g.hud.releaseFade(serial, .22);
  await undress(m);
  if (!m.f.alive) return;
  if (m.who !== 'teo') await g.asLead('teo', a, y);
  // The switch returns on foot, 58 m above the road. Keep the pilot
  // suspended even on a cold start or a retry of the airflow request.
  const player = m.ctx.player as Player;
  const onMark = () => d2(m.pos, a) < .05 && Math.abs(m.pos[1] - a[1]) < .05;
  if (player?.puppet && player.state === player.foot && m.who === 'teo' && (m.f.alive || onMark())) {
    const pilot = player.ent;
    player.puppet(true);
    // defer also runs immediately if the swap outlived this stage.
    m.f.defer(() => {
      if (player.ent !== pilot || player.state !== player.puppetS) return;
      player.puppet(false);
      if (onMark()) {
        const rail = spot(m, 'terrace_end');
        player.warp(rail.p, rail.yaw);
      }
    });
  }
  if (!m.f.alive) return;
  // Quitting should also return control when the network has stalled.
  if (wind) await Promise.race([wind, new Promise<void>(resolve => m.f.defer(resolve))]);
  if (!m.f.alive) return;
  for (const k of ['s0', 's1', 's2', 'renzo', 'teo']) m.leave(k);
  const maca = m.npc('maca', 'maca', a, y);
  const tandem = { passenger: maca.a, speed: 11 };
  if (player.puppetS && player.state === player.puppetS && onMark()) {
    // The switch already put Teo here. A second teleport would wait
    // for scenery under the pilot again, even though he is in mid-air.
    await player.launchGlider({ ...tandem, air: true, yaw: y });
    m.ctx.camera?.snap?.();
  } else await airborne(m, a, y, tandem);
  if (!m.f.alive) return;
  if (!wing(m)?.passenger) takeOn(m, maca);
  await m.frame();
}

/** Where the first look at Renzo comes from: metres in front of and beside his
 * chair. The key does not lie at the same end of the desk in every model of
 * the office, and Maca must not stand between him and the lens. */
function pastMaca(m: Scr, chair: P3, yaw: number): [number, number] {
  const from = ([f, r]: [number, number]) => ahead(chair, yaw, f, r, 1.25);
  const open = (v: [number, number]) => {
    const e = from(v), dx = e[0] - chair[0], dz = e[2] - chair[2], k = Math.max(0, Math.min(1, ((m.pos[0] - chair[0]) * dx + (m.pos[2] - chair[2]) * dz) / (dx * dx + dz * dz)));
    if (Math.hypot(chair[0] + dx * k - m.pos[0], chair[2] + dz * k - m.pos[2]) < .75) return false;
    const eye = [chair[0], chair[1] + 1.2, chair[2]], v3 = e.map((q, i) => q - eye[i]), n = Math.hypot(...v3);
    return !m.ctx.physics?.raycast(e, v3.map(q => -q / n), n - .5, LAYER.world);
  };
  const L: [number, number][] = [[3.4, 1.3], [3.4, -1.3], [2.8, 2], [2.8, -2], [2, 2.2], [2, -2.2], [3.6, 0]];
  return L.find(open) ?? L[0];
}
export const m13: MissionDef = {
  id: 'm13', n: 13, act: 2, title: T('Piso quince', 'Fifteenth Floor'), brief: T('Nadie mira a los que limpian', 'Nobody looks at the people who clean'), who: 'maca', giver: 'noemi', at: g => S.pos(g, 'tower', 'street'), yaw: -1.5, need: ['m12'], when: [19, 23], whenText: T('la noche, turno de limpieza', 'the night, the cleaning shift'), reward: 0, respect: 8, start: T('Empezar el turno', 'Start the shift'),
  invite: { from: 'noemi', text: T('Turno de noche en la torre Farallón. Uniforme de limpieza, tarjeta de la señora Charo, cara de cansancio. La cara ya la tiene.', 'Night shift at the Farallón tower. Cleaner’s uniform, Charo’s card, a tired face. You already have the face.'), after: 70 },
  stages: [
    { id: 'limpieza', async run(m) {
      // Start the shared wind request before the office and its props.
      void loadWind(m);
      const g = m.g, st = spot(m, 'street'), lo = spot(m, 'lobby'), r = spot(m, 'reception'), lf = spot(m, 'lift'), up = spot(m, 'lift_top'); if (m.resumed) await m.place(st.p, yawTo(st.p, lo.p)); m.weather('garua', 60); m.music('night', .45); const w = m.npc('w', 'guard2', r.p, r.yaw, { gaze: true }); w.a.play({ clip: 'idle_yawn_01', loop: true }); nightDesk(m, r); await m.black(true, .5); await smock(m); await m.black(false, .6); m.goal('Habla con Noemí', 'Talk to Noemí'); await m.call('noemi', 'm13_plan'); g.hud.toast(T('Uniforme de limpieza: invisible en veinte pisos a la redonda.', 'Cleaner’s uniform: invisible for twenty floors around.'), { icon: 'clothes' });
      const at = m.at(r.p, yawTo(r.p, lo.p), 1.9); await m.goTo(at, { r: 2.2, by: 'foot', h: 3, goal: T('Entra y saluda como si trabajaras aquí', 'Go in and say hello as if you worked here') }); await m.converse('m13_lobby', [w, m.me], { wide: true, before: async s => { await s.walkMe(at, yawTo(at, r.p), 3); } }); m.sfx('turnstile', lf.p); await elevator(m, lf, up, { goal: T('Sube con la tarjeta de Charo', 'Go up with Charo’s card'), label: T('Pasar la tarjeta', 'Swipe the card'), secs: 3 });
    } },
    { id: 'maqueta', async run(m) {
      if (m.resumed) void loadWind(m);
      const g = m.g, up = spot(m, 'lift_top'), ga = spot(m, 'gallery'), of = spot(m, 'office'); if (m.resumed) { await m.restart(up.p, up.yaw, 'maca'); } await smock(m); m.weather('garua', 5); m.music('tension', .35); const { k, key, d } = office(m); const w1 = m.npc('p1', 'extra1', ga.p, ga.yaw, { model: 'm_security_01', sex: 'm', seed: 7321 } as any), far = m.at(ga.p, yawTo(ga.p, up.p), Math.min(6, d2(ga.p, up.p) + 1));
      let mop = false, tip = false; m.f.every(() => { const on = m.ctx.input.held('use') && m.speed < .4 && !m.inScene && !m.car; if (on && !mop) { mop = true; m.me.play({ clip: 'wipe_window', loop: true, upper: true, fade: .2 }); } else if (!on && mop) { mop = false; m.me.stop('wipe_window', .3); } }); let caught = false;
      new Stealth(m, [{ b: w1, patrol: [m.at(ga.p, ga.yaw, .5, .4), far], rest: 4.2, range: 10, cone: .75, torch: true }], { time: 2.4, excuse: () => { if (mop && !tip) { tip = true; m.toast('Funciona. Eres parte del mueble.', 'It works. You are part of the furniture.', { icon: 'star', kind: 'good' }); } return mop; }, label: T('Te mira raro. Limpia algo', 'He is giving you a look. Wipe something'), over: () => caught, seen: () => { caught = true; m.fail(T('«¿Y usted qué limpia, señorita?» No supiste qué contestar.', '“And what is it you are cleaning, miss?” You had no answer.')); } });
      g.hud.toast(T('Si el vigilante te mira, quédate quieta y mantén E: limpias.', 'If the guard looks at you, stand still and hold E: you are cleaning.'), { icon: 'question', dur: 7 } as any); await m.goTo(of.p, { r: 2.6, by: 'foot', h: 2.5, goal: T('Llega a la oficina del fondo', 'Reach the office at the far end'), route: false }); await m.use(k.p, T('Tomar la llave', 'Take the key'), { r: 1.9, icon: 'question', goal: T('La llave está junto a la maqueta', 'The key is beside the scale model') }); caught = true; key.remove(); m.sfx('keys', k.p); await m.say('m13_key'); g.flags.seaLionKey = true;
      const b = spot(m, 'desk_back'), ren = m.npc('renzo', 'renzo', b.p, b.yaw); ren.sit(b.p, b.yaw, 'm_sit_chair_idle_neutral_01'); m.leave('p1'); m.music('sad', .3); let i = 0;
      await m.scene('m13_renzo', async s => { m.faceMe(ren.pos); const [f, r] = pastMaca(m, b.p, b.yaw); s.shot({ from: ahead(b.p, b.yaw, f, r, 1.25), to: ahead(b.p, b.yaw, f * .8, r * .8, 1.22), look: [b.p[0], b.p[1] + 1.12, b.p[2]], fov: 33, dur: 8, clear: true, aperture: .4 }); await s.wait(1.1); const L = g.dialog.ids('m13_renzo'); await s.say(L[0]); s.shot(s.cine.single(m.me, ren.a, { close: true })); await s.say(L[1]); s.cine.cover([ren.a, m.me], { wideFirst: false }); for (const id of L.slice(2)) await s.say(id);
        // She can already be in close-up, listening to Renzo. Keep the
        // same expression and camera through the decision and her answer.
        if (s.cine.shotNow?.focus !== m.me) s.shot(s.cine.single(m.me, ren.a, { close: true }));
        i = await s.choice(T('Balarezo quiere un número', 'Balarezo wants a number'), [T('Darle un número', 'Give him a number'), T('Hablarle de tu mamá', 'Tell him about your mother')], { who: 'maca', timeout: 14, fallback: 0, label: 'renzo' }); s.cine.cover([m.me, ren.a], { wideFirst: false }); await s.say(i ? 'm13_mother' : 'm13_number'); await s.wait(.5);
        if (s.cine.shotNow?.focus !== ren.a) s.shot(s.cine.single(ren.a, m.me, { close: true }));
        const D = g.dialog.ids('m13_done'); ren.a.play({ clip: 'phone', upper: true, loop: true }); await s.say(D[0]); s.shot(s.cine.single(m.me, ren.a, { close: true })); await s.say(D[1]); }); ren.a.stop('phone', .4); g.flags.renzoMother = !!i; void d;
    } },
    { id: 'terraza', nosave: true, async run(m) {
      void prepareLaunch(m, launchMark(m));
      const g = m.g, of = spot(m, 'office'), te = spot(m, 'terrace'), mid = spot(m, 'terrace_mid'), end = spot(m, 'terrace_end'), up = spot(m, 'lift_top'); void m.ctx.vehicles?.preload?.(['paraglider_tandem'])?.catch(() => {}); if (m.resumed) await m.restart(of.p, yawTo(of.p, te.p), 'maca'); await smock(m); m.weather('fog', 25); office(m).key.remove(); m.music('chase', .85); const b = spot(m, 'desk_back'); (m.people.get('renzo') ?? m.npc('renzo', 'renzo', b.p, b.yaw)).sit(b.p, b.yaw, 'm_sit_chair_idle_neutral_01'); const men = [0, 1, 2].map(i => m.npc('s' + i, i ? 'extra' + (i + 1) : 'guard1', m.at(up.p, yawTo(up.p, of.p), i * .8, (i - 1) * .7), yawTo(up.p, of.p), i ? { model: 'm_security_01', sex: 'm', seed: 7322 + i } as any : {})); m.sfx('elevator_ding', up.p); const h = m.hunt(men, { lose: 70, hold: .9, text: T('Te bajaron por el ascensor, como a todos.', 'They took you down in the lift, like everybody else.') });
      m.side('radio', async s => { const L = g.dialog.ids('m13_roof'); for (const line of L.slice(0, 3)) await s.say(line, { gestures: false }); }); await m.goTo(te.p, { r: 2.4, by: 'foot', h: 2.5, goal: T('¡A la terraza!', 'Out to the terrace!'), route: false }); m.sfx('door_sliding_open', te.p); if (d2(mid.p, end.p) > 3) await m.goTo(mid.p, { r: 2.6, by: 'foot', h: 2.5, goal: T('Corre hasta que ya no haya piso', 'Run until there is no more floor'), route: false }); await m.goTo(end.p, { r: 1.3, by: 'foot', h: 2.5, goal: T('Corre hasta que ya no haya piso', 'Run until there is no more floor'), route: false }); h.stop(); for (const q of men) q.stop();
      await jump(m, end);
    } },
    { id: 'neblina', nosave: true, async run(m) {
      const g = m.g, a = launchMark(m);
      await m.f.run('flight handoff', f => joinFlight(m.on(f), a));
      if (!m.f.alive) return;
      m.weather('fog', 3); m.music('chase', .75); const land = m.p('para_landing'); let landing = false; m.f.defer(m.ctx.events.on('touchdown', (e: any) => { if (e.who === m.me && !landing) m.fail(e.water ? T('El mar estaba más cerca de lo que decía la neblina.', 'The sea was closer than the mist let on.') : T('Bajaron antes de tiempo, encima de la gente equivocada.', 'You came down too early, on top of the wrong people.')); })); m.failIf(() => !landing && (m.ctx.player as any).mode === 'swim', T('El mar estaba más cerca de lo que decía la neblina.', 'The sea was closer than the mist let on.'));
      const heli = chopper(m, [a[0] + 70, a[1] + 26, a[2] - 85], { ceil: CEIL, grace: 11, text: T('El helicóptero los alumbró hasta la playa. Ahí los esperaban.', 'The helicopter lit you all the way to the beach. They were waiting there.') }); const H = g.dialog.ids('m13_helicopter'), M = g.dialog.ids('m13_mist'); m.side('talk', async s => { await s.wait(1.4); for (const id of H) await s.say(id); }); m.goal('Métete en la neblina y sigue la voz de Maca', 'Get into the mist and follow Maca’s voice');
      const hit = await gates(m, ROUTE, { r: 13, help: 1.05, label: T('La voz de Maca', 'Maca’s voice'), onGate: i => { if (i === 1) m.talkOver(M[0]); if (i === 3) m.talkOver(M[1]); if (i === 5) m.talkOver(M[2]); if (i === 7) { heli.leave(); m.toast('El motor se aleja hacia el mar.', 'The engine fades out over the sea.', { icon: 'heli', kind: 'good' }); m.music('calm', .5); } } }); landing = true; m.mark({ pos: land, r: 5, kind: 'car', icon: 'paraglider', label: T('Aterrizaje', 'Landing') }); m.goal('Aterriza en el parque: S para frenar justo antes de tocar', 'Land in the park: S to brake just before you touch down'); lift(m, () => d2(m.pos, land) > 90 ? 80 : null); const e = await touchdown(m, land); if (e.water || m.pos[1] < 40) m.fail(T('El mar estaba más cerca de lo que decía la neblina.', 'The sea was closer than the mist let on.')); await m.frame(); heli.stop(); m.vars.stats = [{ label: T('Vuelos de Teo', 'Teo’s flights'), value: '902' }, { label: T('Indicaciones obedecidas', 'Directions obeyed'), value: `${hit} / ${ROUTE.length}` }]; if (hit >= ROUTE.length - 1) m.vars.bonus = 80;
    } },
    { id: 'suelo', async run(m) {
      const g = m.g; if (m.resumed) await m.restart(m.p('para_landing'), 1.6, 'teo'); m.music('calm', .5); await m.wait(m.resumed ? .3 : 1); const y = m.ctx.player!.yaw, q = m.at(m.pos, y, 1.35), maca = m.npc('maca', 'maca', q, y + Math.PI); if (maca.a.seat || d2(maca.pos, m.pos) > 4 || (maca.a as any).brain !== 'game') { (maca.a as any).brain = 'game'; maca.put(q, y + Math.PI); } await m.scene('m13_landed', async s => { maca.gaze(m.me); maca.play('f_idle_breathe_02', { loop: true }); s.cine.cover([m.me, maca.a], { wideFirst: true }); await s.say('m13_landed'); await s.wait(.4); s.shot({ from: ahead(m.pos, y, -4, 1.2, 1.6), to: ahead(m.pos, y, -6.5, 1.8, 2.6), look: [m.pos[0], m.pos[1] + 1.3, m.pos[2]], fov: 40, dur: 4 }); await s.wait(1.6); });
    } },
  ],
  after(g) { g.stat('flightsCount', 1); g.flags.flights = 902; g.flags.seaLionKey = true; g.phone.later('elvira', T('Hijita, dicen en la radio que alguien saltó de una torre. Dime que tú no conoces a nadie así.', 'Sweetheart, the radio says somebody jumped off a tower. Tell me you do not know anybody like that.'), 200); },
};
