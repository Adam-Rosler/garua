// 14 · Flagrancia — an honest captain, a bridge in the mist, and three men who still carry their badges.
import { Cancelled } from '../flow';
import { widen } from '../cineFraming';
import type { MissionDef } from '../mission';
import { standingMark, type Scr } from '../script';
import type { Body } from '../cast';
import type { Actor, Vehicle } from '../../core/types';
import { lerp, smooth } from '../../core/math';
import type { Service as Actors } from '../../actors';
import type { Player } from '../../player/player';
import type { Combat } from '../../combat/hub';
import type { Traffic } from '../../ai/traffic';
import type { P3 } from '../types';
import { keepClear, lamp } from './stagecraft';
import { T, ahead, d2, yawTo } from '../util';

const BLACK = [.012, .013, .015];
const FALL: P3 = [-748.22, 71.57, 680.9];
const LINE = .563;
const pavement = (m: Scr): P3 => m.g.places.anchor('puente_villena', 's7')?.p ?? FALL;
// s7 is on the west sidewalk. With LINE pointing away from Parque del Amor,
// positive right offsets point out to sea and can project into the ravine.
const lostCaptain = T('Tello era la única policía honesta que tenías.', 'Tello was the only honest officer you had.');
const captain = (m: Scr, at: P3) => m.at(at, LINE, 1.43, .44);
const engineer = (m: Scr, at: P3) => m.at(at, LINE, -.97, .57);
/** The headlights in the mist are all behind them: without a light from the
 * road side, where the lens is, three black shapes talk to each other. */
const faces = (m: Scr, at: P3) => { const p = ahead(at, LINE, .1, -2.1) as P3; lamp(m, [p[0], at[1] + 2.6, p[2]], 9, 6.5); };

// Scr.npc can return someone already dressed on the road underneath the
// bridge. Keep their current action and position if they are on this level.
function onDeck(m: Scr, actor: Body, mark: P3, yaw: number) {
  if (Math.abs(actor.pos[1] - mark[1]) > 1.5) {
    actor.stop();
    actor.put(standingMark(m.ctx, mark), yaw);
  }
  return actor;
}

/** Reserve only the seaward carriageway. A route closure prevents new
 * arrivals, but drivers already on this long link can still enter the shot
 * head-on. Give those drivers a stop line at the ends of the set as well. */
async function reserveBridge(m: Scr) {
  // Once the player has taken one of the SUVs, the ordinary hard cleanup
  // for an abandoned mission must not pull them out or remove their car.
  m.f.defer(() => {
    for (const [key, v] of m.cars) {
      if (v.removed || m.g.garage.owns(v) || (v !== m.car && !v.seats?.includes(m.me))) continue;
      m.cars.delete(key);
      m.g.later.push(v);
    }
  });
  const traffic: Traffic | undefined = m.ctx.traffic;
  if (!traffic?.block || m.g.testing) return;
  const center = ahead(pavement(m), LINE, 0, -5);
  const fx = Math.sin(LINE), fz = Math.cos(LINE);
  const reserve = () => {
    const sim = traffic.sim;
    if (!m.f.alive || !sim) return;
    // A polygon would also close Bajada Balta, 39 metres below the set.
    // Select only lanes travelling along this deck at its midpoint.
    const g = sim.g;
    for (const lane of g.around(center[0], center[2], 6)) {
      if (g.kind[lane]) continue;
      const q = g.project(lane, center[0], center[2]);
      if (q.d > 4.35 || Math.abs(q.y - center[1]) > 2 || q.tx * fx + q.tz * fz < .8) continue;
      const closure = traffic.block({ lane });
      m.f.defer(() => closure.remove());
    }
    for (const f of [-63, 63]) {
      const [x, y, z] = ahead(center, LINE, f);
      // Traffic perception only. No collider in the playable world.
      const stop = sim.addBody({ x, y, z, tx: -fz, tz: fx, hl: 4.4, hw: .3 });
      sim.put(stop);
      m.f.defer(() => sim.removeBody(stop));
    }
  };
  if (!traffic.sim) {
    void traffic.ready.then(reserve);
    return;
  }
  reserve();
  const sim = traffic.sim;
  // A warm start can already have cars between the two stop lines.
  // Leave missions, owned cars, cyclists and occupied rides alone.
  const protectedRider = (e?: Actor | null) => e && (e === m.me || e.kind === 'player' || e.script);
  const occupants = () => [...traffic.all].filter(a => {
    const v = a.veh;
    if (!a.own || a.task || a.path || a.ride || a.errand || a.free || a.halting) return false;
    if (a.crew?.some(r => protectedRider(r.actor))) return false;
    if (v && (v.script || v.removed || v === m.car || m.g.garage.owns(v) || v.seats?.some(protectedRider))) return false;
    const dx = (v?.pos[0] ?? a.x) - center[0], dz = (v?.pos[2] ?? a.z) - center[2];
    return Math.abs((v?.pos[1] ?? a.y) - center[1]) < 2 &&
      Math.abs(dx * fx + dz * fz) < 63 && Math.abs(dz * fx - dx * fz) < 4.35;
  });
  if (!occupants().length) return;
  const hud = m.g.hud;
  const visible = () => d2(m.pos, center) < 200 || d2(m.ctx.view.pos, center) < 200;
  const fade = !hud.black && visible() ? m.black(true, .2) : null;
  const serial = hud.fadeSerial;
  try {
    if (fade) await fade;
    // A retry or load may have taken ownership while our fade was running.
    if (m.f.alive && serial === hud.fadeSerial && (hud.black || !visible())) {
      for (const a of occupants()) sim.remove(a, 'Villena closure');
    }
  } finally {
    if (fade) void hud.releaseFade(serial, .25);
  }
}
/** Tello, her old sedan at the kerb, the cab behind it */
async function meet(m: Scr) {
  // On a cold checkpoint the ravine can be resident before the bridge.
  // Keep the deck until the cast, cars and checkpoint transfer are complete.
  const anchor = pavement(m);
  const world = m.ctx.world;
  // Request the two uniforms while the bridge streams. On a cold start a
  // newly spawned fighter can otherwise be shooting before his mesh arrives.
  const cast = (m.ctx.actors as Actors | undefined)?.cast;
  if (cast) for (const id of ['guard1', 'guard2']) {
    const model = m.g.look(id)?.model, av = model && cast.by.get(model);
    if (av) cast.need(av);
  }
  const hold = world?.retain?.(anchor);
  if (hold) m.f.defer(hold);
  // The automated route also uses the real floor query. Let the deck
  // stream before resolving any marks or it can return the road below.
  if (world?.whenReady) {
    const controller = new AbortController();
    m.f.defer(() => controller.abort());
    await world.whenReady(anchor, 66, 0, controller.signal);
    if (!m.f.alive) throw new Cancelled(m.f.why);
  }
  const at = anchor, tp = captain(m, at), yaw = yawTo(tp, at);
  const t = onDeck(m, m.npc('tello', 'tello', tp, yaw, { tough: false }), tp, yaw);
  // Returning cast members survive the previous stage's cleanup, their
  // vital checks do not. A dead captain cannot collect the badges.
  m.failIf(() => !t.alive, lostCaptain);
  const road = m.road(ahead(at, LINE, 0, -3.5), LINE);
  const car = m.vehicle('tcar', 'old_sedan', ahead(road.pos, road.yaw, 3), road.yaw, {
    mode: 'parked', paint: [.16, .19, .21], plate: 'EGC-114', locked: true, seed: 31,
  });
  car.headlights = 3;
  if (!m.cars.has('cab')) await m.cab({ pos: ahead(road.pos, road.yaw, -5.5), yaw: road.yaw }, false);
  return { at, tp, t, road, car };
}
function noemi(m: Scr, q: P3, yaw: number) {
  const witness = m.npc('noemi', 'noemi', q, yaw, { vital: T('Sin la firma de Noemí no hay caso.', 'Without Noemí’s signature there is no case.') });
  return onDeck(m, witness, q, yaw);
}
// Start with the wheels at rest. An instantaneous jump to highway speed
// pitched the lead SUV into the deck, switching it to uncontrolled physics.
function approach(s: Scr, v: Vehicle, to: P3, yaw: number, seconds: number) {
  const from = [...v.pos], rot = [0, Math.sin(yaw / 2), 0, Math.cos(yaw / 2)];
  const d = to.map((x, i) => x - from[i]);
  let t = 0;
  s.f.every(dt => {
    t = Math.min(1, t + dt / seconds);
    const u = t * t * (3 - 2 * t), speed = 6 * t * (1 - t) / seconds;
    v.setRail(from.map((x, i) => x + d[i] * u), rot, d.map(x => x * speed), 0);
    return t < 1;
  });
}

// Run on both the last cut and a skip. A skipped shot must never send a
// moving car the length of the remaining rail in a single physics step.
function stop(v: Vehicle, at: P3, yaw: number) {
  if (v.teleport) v.teleport(at, yaw);
  else v.setRail(at, [0, Math.sin(yaw / 2), 0, Math.cos(yaw / 2)], [0, 0, 0], 0);
  v.park?.('ambush');
  v.headlights = 2;
}

function defend(m: Scr, k: Awaited<ReturnType<typeof meet>>, witness: Actor) {
  const cb = m.ctx.combat as Combat | undefined;
  if (!cb?.makeFighter || m.g.testing) return;
  const me = m.me, captain = k.t.a, faction = captain.faction;
  const kit = cb.loadout(me), owned = kit.items.find(i => i.id === 'service_pistol');
  const reserve = kit.ammo['9mm'] ?? 0;
  cb.give(me, 'service_pistol', 45);
  if (owned && !owned.mag) {
    owned.mag = cb.weapons.service_pistol.mag;
    kit.ammo['9mm'] -= owned.mag;
  }
  cb.equip(me, 'service_pistol');
  m.f.defer(() => {
    // The loan ends on a retry or an abandoned stage as well.
    if (!owned) cb.take(me, 'service_pistol');
    kit.ammo['9mm'] -= Math.min(45, Math.max(0, kit.ammo['9mm'] - reserve));
  });
  k.t.stop();
  // makeFighter recruits an existing actor, so spawn-only HP and armor
  // options do not apply. She must be a live police ally for both squads.
  captain.hp = captain.maxHp = 260;
  captain.armor = 60;
  const ally = cb.makeFighter(captain, {
    role: 'police', faction: 'police', weapon: 'service_pistol', squad: 'm14:tello',
    roe: 'shoot', skill: .5, guard: [...captain.pos],
  });
  ally.squad.fearless = true;
  // The regular police AI treats a near miss from a different faction as
  // a provocation. Here Maca is firing from the same hood as Tello. Keep
  // suppression and physical damage, but never make an ally a target.
  const squad = ally.squad, previous = squad.spare;
  squad.spare = e => e === me || e === witness || !!previous?.(e);
  squad.forgive(me);
  squad.forgive(witness);
  const release = squad.on('hostile', ({ who }) => {
    if (who === me || who === witness) squad.forgive(who);
  });
  cb.equip(captain, 'service_pistol');
  m.f.defer(() => {
    release();
    squad.spare = previous;
    cb.release(captain);
    cb.holster(captain);
    captain.faction = faction;
  });
  return ally;
}

export const m14: MissionDef = {
  id: 'm14', n: 14, act: 2, title: T('Flagrancia', 'In the Act'), brief: T('La capitana Tello, un puente y una blusa nueva', 'Captain Tello, a bridge and a new blouse'), who: 'maca', giver: 'tello', at: g => g.places.p('villena'), yaw: 2.1, need: ['m13'], when: [20, 26], whenText: T('la noche, cuando baja la neblina', 'the night, when the mist comes down'), reward: 0, respect: 7, start: T('Hablar con la capitana', 'Talk to the captain'),
  invite: { from: 'tello', text: T('Puente Villena, vereda del mar. Traiga a la ingeniera y no traiga flores.', 'Villena bridge, the pavement on the sea side. Bring the engineer and don’t bring flowers.'), after: 80 },
  async dress(s) { const a = pavement(s), q = captain(s, a); s.npc('tello', 'tello', q, yawTo(q, a), {}); keepClear(s, a); },
  stages: [
    { id: 'puente', async run(m) {
      await reserveBridge(m);
      const k = await meet(m), n = noemi(m, m.at(k.at, LINE, -1.3, .3), yawTo(k.at, k.tp));
      // The pavement is narrow: nobody walks home through the conversation.
      keepClear(m, k.at);
      faces(m, k.at);
      // The road below has the same map coordinates. A walk instruction
      // alone can report arrival there without ever reaching the pavement.
      if (m.resumed || Math.abs(m.pos[1] - k.at[1]) > 1.5)
        await m.place(k.at, yawTo(k.at, k.tp), { fade: m.resumed });
      m.weather('fog', 45); m.music('tension', .3);
      n.a.play({ clip: 'read', loop: true, upper: true });
      await m.converse('m14_tello', [k.t, m.me, n], { wide: true, before: async s => {
        await s.walkMe(m.at(k.tp, yawTo(k.tp, k.at), 1.5), yawTo(k.at, k.tp), 4);
        void n.goTo(engineer(m, k.at), { yaw: yawTo(n.pos, k.tp), speed: 1.2 });
      } });
    } },
    { id: 'emboscada', nosave: true, async run(m) {
      await reserveBridge(m);
      const g = m.g, c = m.ctx, k = await meet(m), n = noemi(m, engineer(m, k.at), 0);
      if (m.resumed) await m.place(k.at, yawTo(k.at, k.tp));
      faces(m, k.at);
      m.weather('fog', 4);
      (c.police as any)?.suspend?.(true);
      m.f.defer(() => (c.police as any)?.suspend?.(false));
      const zone = { x: k.at[0], z: k.at[2], r: 70 };
      const clear = (c.peds as any)?.block?.(zone);
      m.f.defer(() => clear?.remove?.());

      // The median separates two decks. Use the same carriageway as the
      // cab for every mark, including the reinforcement with the SMG.
      const lane = (f: number, r: number) => m.at(k.road.pos, LINE, f, r);
      const a1 = lane(-24, -1.4), b1 = lane(26, -3.4), reverse = LINE + Math.PI;
      const A = m.vehicle('va', 'suv_apu', lane(-48, -1.4), LINE, { paint: BLACK, plate: 'F7K-430', seed: 140, mode: 'rail' });
      const B = m.vehicle('vb', 'suv_apu', lane(50, -3.4), reverse, { paint: BLACK, plate: 'F7K-431', seed: 141, mode: 'rail' });
      for (const v of [A, B]) { v.headlights = 2; v.engineOn = true; }
      // The pavement is directly in the second squad's line of fire. Cross
      // through the gap and crouch behind the captain's sedan instead.
      const lead = lane(-20, 0), shelter = m.at(k.car.pos, LINE, .25, -1.45);
      // Her conversation mark is directly behind Maca, exactly where the
      // shoulder camera moves when the player raises the pistol. Step around
      // Maca into the gap between the two parked cars before handing back.
      const support = lane(-2.45, 1.55);
      const south = () => ahead(A.pos, LINE, 1.86, .46, .96);
      const north = () => ahead(B.pos, reverse, 1.86, -.46, .96);
      await m.scene('m14_ambush', async s => {
        const L = g.dialog.ids('m14_ambush');
        // Look past the parked cars from just ahead of each stop line. The
        // two angles stay on the seaward side so the approaches oppose one
        // another on screen. Keep focus on the moving grille through braking.
        // Preserve both headlights when a portrait display narrows the view.
        const canvas = s.ctx.canvas;
        const field = (fov: number) => widen(fov, canvas?.width ? Math.max(1, 1.18 * canvas.height / canvas.width) : 1);
        approach(s, A, a1, LINE, 3.6);
        s.shot({ from: ahead(a1, LINE, 11, 2.5, 1.38), to: ahead(a1, LINE, 12.8, 3.3, 1.56),
          look: south, focus: south, aperture: 4, fov: field(14.5), fovTo: field(18), hand: .12, dur: 3.6, clear: false });
        k.t.gaze(A);
        m.me.lookAt = ahead(a1, LINE, 0, 0, 1);
        await s.wait(1.5);
        void k.t.goTo(support, { speed: 3.1, path: [lane(.5, 1.65)], yaw: yawTo(support, m.pos), stop: .08 });
        await s.say(L[0]);
        approach(s, B, b1, reverse, 3.4);
        s.shot({ from: ahead(b1, LINE, -8.8, 4.3, .54), to: ahead(b1, LINE, -10.6, 3.35, .84),
          look: north, focus: north, aperture: 4, fov: field(13.8), fovTo: field(20.5), hand: .14, dur: 3.4, clear: false });
        m.sfx('tyre_squeal_asphalt', b1);
        await s.say(L[1]);
        // Noemí runs through the usual reverse angle to reach cover. Stay
        // just inside her path so the captain can deliver the line in place.
        s.shot({ from: () => ahead(k.t.pos, LINE, 1.08, .32, 1.38), to: () => ahead(k.t.pos, LINE, .99, .39, 1.47),
          look: k.t.a, focus: k.t.a, fov: 37.4, dur: 3.8, hand: .28, aperture: 2.7 });
        // Both sets of headlights are behind her: without this she is a black shape.
        const off = lamp(m, ahead(support, LINE, 1.3, .35, 2.1) as P3, 320, 4.5);
        void n.goTo(shelter, { run: true, path: [lane(-.15, -1.45)], stop: .12 });
        s.faceMe(lead);
        await s.say(L[2]);
        off();
        await s.wait(.4);
      }, { end() {
        stop(A, a1, LINE);
        stop(B, b1, reverse);
        // A skip parks both vehicles between rig updates. Finish the
        // current approach in the same tick before handing control back.
        const view = m.cine.shotNow;
        if (view?.focus === south || view?.focus === north) m.shot({ ...view, dur: 0, hand: 0 });
        k.t.stop();
        if (d2(k.t.pos, support) > .2) k.t.put(support, yawTo(support, lead));
        n.stop();
        if (d2(n.pos, shelter) > .45) n.put(shelter, yawTo(shelter, lead));
        // A skip can bypass the entire turn on Tello's closeup.
        const player = c.player as Player;
        if (Math.cos(player.yaw - yawTo(m.pos, lead)) < .98) player.warp(m.pos, yawTo(m.pos, lead));
      } });

      const ally = defend(m, k, n.a);
      m.toast('Tello te pasa su arma de respaldo. «Con recibo», dice.', 'Tello hands you her backup gun. “I want a receipt,” she says.', { icon: 'police', dur: 6 });
      const style = n.style;
      n.style = 'crouch';
      n.a.gait.crouch = 1;
      m.f.defer(() => { n.a.gait.crouch = 0; n.style = style; });
      m.music('chase', .85);
      const L = g.dialog.ids('m14_fight');
      // 'agent' belongs to the police faction. That made the other two men
      // attack their own gunman. All corrupt officers fight on one side.
      const wave = (yaw: number, tag: string, members: [P3, string][]): Actor[] => {
        const foes = m.foes(members.map(([pos, weapon], i) => ({
          pos, yaw, role: i ? 'thug' : 'soldier', weapon, hp: 85, armor: i ? 0 : 45,
          skill: .38 + i * .06, hostile: ['player', 'police'], id: ['guard2', 'guard1'][i],
        })), tag);
        ally?.squad.provoke(foes[0], foes[0].pos);
        return foes;
      };
      const w1 = wave(LINE, 'a', [[lead, 'service_pistol'], [lane(-19, -1.7), 'bat'], [lane(-18, -3.4), 'baton']]);
      if (ally) {
        // Take the pavement side of the hood, leaving Maca the other
        // one. A random sidestep while looking for cover could otherwise
        // block the player's approach. A missing or shifted taxi leaves
        // Tello free to find another position through her normal AI.
        const [x, y, z] = lane(-3.1, .78), cover = ally.hub.roster.cover;
        const spot = cover.probe(x, y, z, [lead[0], lead[1] + 1.5, lead[2]]);
        if (spot?.veh && spot.veh === m.cars.get('cab')) {
          cover.take(spot, ally);
          ally.spot = spot;
          ally.phase = 'run';
          ally.m.go(spot.pos, { speed: 3.2, near: .15, partial: false, face: null });
        }
      }
      // Set the initial sightline exactly once. Account for the follow
      // camera's right shoulder so raising the pistol keeps the target.
      if (c.camera) {
        const target = w1[0].pos, d = Math.max(1, d2(m.pos, target)), first = (c.player as Player).cam?.footView === 'first';
        c.camera.yaw = yawTo(m.pos, target) + (first ? 0 : Math.asin(.4 / d));
        c.camera.pitch = Math.atan2(target[1] + 1.22 - m.pos[1] - (first ? 1.6 : 1.53), d + (first ? 0 : 1.56));
        c.camera.snap();
      }
      m.talkOver(L[0]);
      m.side('never', async s => { await s.wait(3.4); await s.say(L[1]); });
      await m.beat(w1, T('Defiende a Tello y a Noemí. X para cubrirte', 'Defend Tello and Noemí. X to take cover'));
      m.talkOver(L[2]);
      const w2 = wave(reverse, 'b', [[lane(22, -.3), 'service_pistol'], [lane(21, -2), 'service_pistol'], [lane(20, -3.7), 'crowbar']]);
      const w3 = m.foes([{ pos: lane(28, 0), yaw: reverse, role: 'gunman', weapon: 'smg', hp: 90, skill: .4, hostile: ['player', 'police'] }], 'c');
      m.side('vests', async s => { await s.wait(9); await s.say(L[3]); });
      await m.beat([...w2, ...w3], T('¡Vienen por el otro lado!', 'They are coming from the other side!'));
      m.music('sad', .3);
      await m.wait(1.4);
      m.toast('Tello recupera su arma. Cuenta las balas. Suspira.', 'Tello takes her gun back. Counts the rounds. Sighs.', { icon: 'police' });
    } },
    { id: 'placas', async run(m) {
      await reserveBridge(m);
      const g = m.g, k = await meet(m), n = noemi(m, m.at(k.car.pos, LINE, 1, 2.4), 0);
      if (m.resumed) await m.place(k.at, yawTo(k.at, k.tp));
      m.weather('fog', 4);
      m.music('sad', .35);
      n.a.gait.crouch = 0;
      const regroup = m.resumed ? [] : [m.at(k.road.pos, LINE, -.15, -1.45)];
      void n.goTo(m.at(k.at, LINE, -2.4), { speed: 1.3, path: regroup });
      // The captain takes cover during the assault. Bring her back onto
      // the pavement before the pickup, away from the cars and the rail.
      // Street routing may walk to the far end of the divided bridge.
      // If she's on the traffic side, cross through the gap in the cars.
      const dx = k.t.pos[0] - k.at[0], dz = k.t.pos[2] - k.at[2];
      const side = dz * Math.sin(LINE) - dx * Math.cos(LINE);
      const path: P3[] = [];
      if (side < -3.3) path.push(m.at(k.road.pos, LINE, -1.2, -1.9));
      if (side < -1.6) path.push(m.at(k.at, LINE, -1.2, -.75));
      m.goal('Reagrúpate en la vereda.', 'Regroup on the pavement.');
      keepClear(m, k.at);
      faces(m, k.at);
      await m.go(k.t, k.tp, { speed: 2.4, path, stop: .18 });
      k.t.stop();
      void k.t.turnTo(k.at);
      if (!m.resumed) await m.wait(.75);
      await m.goTo(k.at, { r: 2.5, by: 'foot', goal: T('Habla con la capitana', 'Talk to the captain'), icon: 'police' });
      await m.scene('m14_badges', async s => {
        const L = g.dialog.ids('m14_badges'), q = k.t.pos;
        // The player can return from either lane. Keep the captain facing
        // the evidence until her hand clears it, then turn for the dialogue.
        const yaw = yawTo(q, k.at);
        const badge = (f: number, r: number, angle: number) => {
          const p = s.at(q, yaw, f, r);
          p[1] += .004; // half the leather thickness above the paving
          return { p, item: s.item('badge', p, angle) };
        };
        const picked = badge(.295, .035, yaw);
        badge(.34, -.14, 2.1);
        badge(.2, -.31, 4.2);
        // Keep her attention on the paving ahead of her as she bends.
        // The ambient gaze can otherwise track a passer-by behind her.
        k.t.gaze(ahead(q, yaw, .8));
        s.f.defer(() => k.t.gaze(null));
        k.t.a.play({ clip: 'pickup_floor', loop: false });
        const fingers = [0, 0, 0], held = [0, 0, 0];
        if (!g.testing) s.f.every(() => {
          // pickup_floor's fingers start closing 4 frames before the grab
          // marker at frame 17. Follow the posed fingers as the hand rises.
          const t = s.f.t - 17 / 30;
          if (t < -4 / 30) return;
          if (t > .88) { picked.item.remove(); return false; }
          k.t.a.bonePos('middle3_r', fingers);
          const u = Math.min(1, (t + 4 / 30) * 12);
          for (let i = 0; i < 3; i++) held[i] = picked.p[i] + (fingers[i] - picked.p[i]) * u;
          held[1] = Math.max(picked.p[1], held[1] - .01);
          picked.item.move(held, yaw);
        });
        // Hold the badges inside the matte until the fingers close at 17/30.
        // Finish the tilt on the captain just before her first word at 1.6 s.
        const detail = ahead(picked.p, yaw, 0, -.09, .115), face = ahead(q, LINE, -.08, 0, 1.41);
        s.shot({ from: ahead(q, LINE, -.9, -1.42, .43), to: ahead(q, LINE, -1.08, -1.56, 1.29),
          look: () => {
            const u = smooth(16 / 30, 1.53, s.f.t);
            return detail.map((v, i) => lerp(v, face[i], u));
          }, fov: 30, fovTo: 37, dur: 1.6, aperture: 4.8, hand: .16, clear: false });
        s.faceMe(q);
        await s.wait(1.6);
        k.t.gaze(m.me);
        void k.t.turnTo(m.pos);
        await s.say(L[0]);
        s.cine.cover([k.t.a, m.me], { wideFirst: false });
        for (const id of L.slice(1)) await s.say(id);
        await s.wait(.5);
      });
      void k.t.goTo(m.at(k.at, LINE, 14), { speed: 1.4, straight: true });
      m.vars.stats = [{ label: T('Expediente en la mesa de la capitana', 'Case files on the captain’s desk'), value: '3' }];
      await m.wait(1.5);
    } },
  ],
  after(g) { g.phone.meet('tello'); g.phone.later('tello', T('En el informe puse que me tropecé. Siete veces. Mi cuñado me cree.', 'In the report I wrote that I tripped. Seven times. My brother-in-law believes me.'), 260); },
};
