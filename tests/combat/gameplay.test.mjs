import { unzipAsset } from '../../tools/common/unzip-asset.mjs';
// Input → intent → combat → motor/weapon, using the animation data shipped with the game.
// Run with node tests/combat/gameplay.test.mjs [-v].
import { readFileSync } from 'node:fs';

import { load, world, ok, near, done, ROOT } from './world.mjs';
const M = await load('tests/combat/gameplay.ts');
const raw = unzipAsset(readFileSync(ROOT + '/public/anim/core.gbin'));
const bank = JSON.parse(raw.subarray(16, 16 + raw.readUInt32LE(8))).meta.clips;
const clips = new Map(bank.map(meta => [meta.name, { meta, dur: meta.dur, fps: meta.fps, events: Object.entries(meta.events ?? {}).flatMap(([name, frame]) => [].concat(frame).map(f => ({ name, t: f / meta.fps }))) }]));
const dt = 1 / 60;
function make() {
  const scene = world(M), { ctx } = scene;
  const played = [], swings = [], rounds = [], thrown = [], trips = [], fades = [];
  const a = scene.person([0, 0, 0], { kind: 'player', gait: { crouch: 0 }, play: p => played.push(p) });
  const foot = { name: 'foot' };
  const P = ctx.player = { ctx, ent: a, who: 'maca', mode: 'foot', state: foot, foot, control: true, grounded: true, pos: a.pos, yaw: 0, cam: { controlYaw: 0, death() {}, reset() {}, impulse() {} },
    ride: { cancel() {}, phase: 'drive' }, locked: false, lock() { this.locked = true; }, unlock() { this.locked = false; }, go(s) { this.state = s; }, setSlow() {}, play() {}, inventory: { confiscate() {} },
    async teleport(p) { trips.push(p); this.go(foot); }, lunge(v, face) { this.push = [...v]; if (face != null) a.yaw = face; } };
  const gear = { whole: new Map(), of: () => null, loaded: false };
  let keys = [], before = [];
  ctx.actors = { clips };
  ctx.input = { held: k => keys.includes(k), pressed: k => keys.includes(k) && !before.includes(k), released: k => !keys.includes(k) && before.includes(k),
    axis: (neg, pos) => +keys.includes(pos) - +keys.includes(neg), down: new Set(), lookX: 0, lookY: 0, lastDevice: 'kb' };
  ctx.settings.user.holdToggle = {};
  ctx.ui = { fade: async (to, sec) => fades.push([to, sec]) };
  ctx.time.raw = dt; ctx.env.tod = 12;
  const C = ctx.combat = Object.create(M.Combat.prototype);
  C.ctx = ctx; C.hud = M.newHud(); C.clips = new M.Clips(ctx); C.rules = new M.damage.DamageRules(ctx, C.clips);
  C.melee = new M.Melee(ctx, C.clips, { swing: (_, kind) => swings.push(kind) }); C.relation = () => 'neutral';
  C.thrown = new M.Throwables(ctx, gear, {}); C.pickups = new M.Pickups(ctx, gear, () => w);
  const w = new M.Wielder(a, ctx, gear, { spawn: (...r) => rounds.push(r) }, {}, C.clips, { shot() {}, thrown: (...r) => thrown.push(r), mag() {} });
  C.all = new Map([[a.id, w]]); C.hands = new M.PlayerHands(ctx, C);
  P.intent = new M.Intent(P); P.vitals = new M.Vitals(P);
  const frame = (k = [], count = 1, step = dt) => {
    while (count-- > 0) {
      before = keys; keys = k;
      ctx.time.now += step; ctx.time.dt = ctx.time.raw = step;
      P.intent.sample(); P.intent.fixed(step);
      C.hands.update(step); w.update(step); C.melee.step(step); C.rules.step(step);
    }
  };
  const equip = id => { w.give(id); w.equip(id, true); frame(); };
  frame();
  return { ...scene, a, P, C, w, f: C.melee.of(a), H: C.hud, gear, played, swings, rounds, thrown, trips, fades, frame, equip };
}
// Keep the real cover probes and state transitions, integrating the requested
// character movement on level pavement just as a free approach would do.
function hood(distance) {
  const { P, add, boxes } = make();
  const id = add({ a: [-1, 0, distance], b: [1, .93, distance + 2], layer: M.LAYER.vehicle });
  Object.assign(P, {
    char: { pos: [0, 0, 0], grounded: true, body: 899, setHeight: () => true,
      move(v, step) { for (let i = 0; i < 3; i++) this.pos[i] += v[i] * step; } },
    p: [0, 0, 0], v: [0, 0, 0], wish3: [], act: [], plat: [], y0: 0, y1: 0, crouchK: 0, bodyScale: 1,
    gait() {}, play(name) { this.ent.act = { name, t: 0 }; }, unplay() { this.ent.act = null; }, base() {},
    go(s) { this.state.end?.(); this.state = s; s.begin?.(); }
  });
  P.cam.yaw = 0;
  const cover = new M.CoverState(P);
  const run = n => { while (n-- && P.state === cover) { P.y0 = P.y1; cover.fixed(dt); } };
  return { P, cover, run, remove: () => { boxes[id].a[0] = 5; boxes[id].b[0] = 7; }, add };
}
{
  const { P, cover, run, remove } = hood(2.26);
  ok(cover.enter(), 'a deliberate tap acquires a low vehicle within approach range');
  run(72);
  ok(P.state === cover && cover.info.low && P.crouching, 'the hood stays selected while walking up from over two metres');
  near(P.p[2], 2.26 - .31, .01, 'cover settles against the hood without teleporting');
  P.aiming = true; run(24);
  ok(!P.ent.act && cover.info?.peek === 2 && cover.info.ready, 'a quick peek interrupts the entry clip and clears the hood');
  remove(); run(20);
  ok(P.state === P.foot, 'removing the vehicle releases cover');
}
{
  const { P, cover, run } = hood(.32);
  P.y0 = P.y1 = Math.PI;
  cover.enter(); run(1);
  ok(P.ent.act?.name === 'cover_enter', 'back against a low vehicle starts cover entry');
  P.intent.taps.add('cover'); run(1);
  ok(P.state === P.foot && !P.ent.act && !P.crouching, 'a fast second tap releases the body and cancels the queued cover idle');
}
{
  const { P, cover, run, remove, add } = hood(1.52);
  cover.enter(); remove();
  // A different body materializing at the same distance cannot attract us from far away.
  add({ a: [-1, 0, 1.52], b: [1, 3, 1.68] });
  run(20);
  ok(P.state === P.foot && P.p[2] === 0, 'the approach probe cannot jump to a different distant body');
}
{
  const { f, a, played, frame, swings, person } = make();
  const hits = [];
  const target = person([0, 0, 1], { yaw: Math.PI, damage: d => hits.push(d), play() {} });
  frame(['right', 'fire']);
  ok(f.attack === 'light' && f.move && played[0].clip === 'punch_l', 'a click starts a jab on press');
  ok(f.target === target && Math.abs(f.face) < .02, 'strafing does not redirect a punch away from the crosshair');
  near(f.hitT, 6 / 30 / f.speed, 1e-6, 'jab timing comes from the animation');
  near(f.reach, .8, .001, 'jab reach comes from its metadata');
  frame(); frame(['fire']); frame([], 20);
  ok(swings.join() === 'light,light' && played.some(p => p.clip === 'punch_r'), 'an early second tap chains the authored right hand');
  ok(!played.some(p => p.clip.includes('sit')), 'cross alias never plays a sitting pose');
  frame([], 35);
  ok(hits.length === 2 && hits.every(h => h.source === a), 'two deliberate presses land exactly two blows');
}
{
  const { frame, swings, a, C, f, person } = make();
  const far = person([0, 0, 2.65]);
  frame(['fire'], 75);
  ok(swings.join() === 'light,heavy', 'holding attack follows with one heavy blow');
  frame([], 60);
  C.melee.attack(a, 'light', { target: far });
  ok(!f.target && Math.hypot(...f.push) < 1, 'an unreachable opponent does not pull the player across the street');
}
for (const dir of ['fwd', 'back', 'left', 'right']) {
  const { frame, f, played } = make();
  frame(['aim', 'jump', dir]);
  const action = played.find(p => p.clip === f.dodgeClip);
  const d = clips.get(action.clip).meta.rootEnd;
  ok(d[0] * f.push[0] + d[2] * f.push[2] > 0, dir + ' dodge animation moves with the motor');
  ok(action.loop === false && action.root === 'none', dir + ' dodge cannot loop or apply a second displacement');
}
{
  const { frame, P, H, f, ctx } = make();
  frame(['aim', 'jump']);
  ok(f.dodge > 0 && P.intent.jumpT > 1 && H.guardHeld, 'simultaneous guard and jump reserves a dodge even without a target');
  ok(Math.hypot(...f.push) <= 4, 'dodge speed is bounded');
  frame(['aim'], 18);
  ok(P.push.every(v => v === 0) && H.face === 0, 'dodge brakes before releasing the feet and retains facing');
  frame([], 14); frame(['jump']);
  ok(P.intent.jumpT < .05, 'a plain jump still reaches the foot motor');
  ctx.settings.user.holdToggle.aim = true;
  frame(['aim']); frame([], 5);
  ok(H.guard && H.parry, 'toggle guard persists and exposes the parry window');
  frame([], 14);
  ok(H.guard && !H.parry, 'parry window closes while the guard stays up');
  frame(['jump']);
  ok(f.dodge > 0 && P.intent.jumpT > 1, 'toggle guard also reserves jump');
  frame([], 32); frame(['aim']); frame();
  ok(!H.guardHeld && !H.guard, 'second toggle leaves guard');
  frame(['crouch']);
  ok(P.intent.crouchHeld === true, 'hold crouch engages');
  frame();
  ok(P.intent.crouchHeld === false, 'hold crouch releases');
  ctx.settings.user.holdToggle.crouch = true; frame(['crouch']);
  ok(P.intent.crouchHeld === null && P.intent.crouchTap, 'toggle crouch uses the tapped action');
}
{
  const { frame, H, ctx, person, add } = make();
  const first = person([0, 0, 2]);
  frame(['aim']);
  ok(H.lock === first, 'guard locks a visible opponent');
  person([.1, 0, .9]); ctx.input.lookX = .055; frame(['aim']);
  ok(H.lock === first, 'a small camera correction leaves the lock alone');
  ctx.input.lookX = 0;
  add({ a: [-2, 0, .25], b: [2, 3, .42], surf: M.PS.concrete });
  frame(['aim'], 10);
  ok(!H.lock, 'lock breaks when a wall cuts off sight');
}
{
  const { ctx, frame, a, P, f, H, swings } = make();
  for (const patch of [{ locked: true }, { control: false }, { arrested: true }, { carrying: true }]) {
    const k = Object.keys(patch)[0], old = P[k]; Object.assign(P, patch);
    frame(['aim', 'fire', 'melee']); frame(); P[k] = old;
    ok(!f.move && !H.guardHeld, 'no attack under ' + k);
  }
  ctx.police = { surrendered: true }; frame(['fire']); frame();
  ctx.police = { cuffing: true }; frame(['melee']); frame();
  P.ride.busy = true; frame(['melee']); frame(); P.ride.busy = false;
  ctx.police = {}; frame(['wheel', 'fire', 'melee']); frame();
  ok(!swings.length, 'surrender, handcuffs, vehicle entry and wheel suppress combat');
  frame(['fire']); frame(); frame(['fire']);
  ok(!!f.queued, 'queued follow-up exists before interruption');
  P.locked = true; frame(['fire']); P.locked = false; frame(['fire'], 55);
  ok(swings.length === 1 && !f.move && !f.queued && !a.wield.handsOff, 'a cutscene cancels a pending blow and held input cannot leak through');
}
{
  const { frame, equip, w, rounds, H, ctx, P } = make();
  equip('service_pistol');
  frame(['fire']); frame([], 17);
  ok(rounds.length === 1, 'a short trigger tap fires once after the pistol rises');
  ctx.settings.user.holdToggle.aim = true;
  frame(['aim']); frame([], 18);
  ok(w.aim && H.aim > .8, 'toggle aim persists after release');
  frame(['aim']); frame();
  ok(!w.aim, 'toggle aim clears on the next press');
  frame(['reload']); ok(w.reloading, 'reload starts when a round is missing');
  const mag = w.item.mag;
  P.locked = true; frame([], 150);
  ok(!w.reloading && mag === w.item.mag && !w.reload(), 'a stowed weapon cannot reload invisibly');
}
{
  // A partner taking the other corner of the same bonnet must not attract
  // the pistol merely because there is open sky behind their shoulder.
  const { frame, equip, person, ctx, C, w } = make();
  ctx.view.pos = [0, 1.35, -1.7];
  const partner = person([.5, 0, .65]);
  const foe = person([0, 0, 16]);
  equip('service_pistol');
  frame(['aim'], 24);
  ok(C.hands.aimEnt === foe && w.point[2] > 15, 'a nearby ally outside the reticle cannot redirect a shot');
  partner.pos[0] = 0;
  frame(['aim'], 8);
  ok(C.hands.aimEnt === partner && w.point[2] < .7, 'an ally physically on the sightline still intercepts it');
}
{
  // At a counter the reticle can be just beyond the character's wrists.
  // The barrel and the bullet must still use the physical obstruction.
  const { frame, equip, w, a, ctx, boxes } = make();
  boxes.push({ a: [-1, 0, .78], b: [1, 2, .85], surf: M.PS.concrete });
  ctx.camera = { mode: 'first', yaw: 0, pitch: 0 };
  ctx.view.pos = [0, 1.6, 0];
  equip('service_pistol');
  frame(['aim'], 45);
  near(w.point[2], .78, .001, 'first-person aim still traces the close surface');
  ok(a.aimAt[2] > 10 && a.aimAt[1] === ctx.view.pos[1], 'the arms follow the eye ray at a counter');
  ctx.camera.mode = 'follow';
  frame(['aim'], 5);
  near(a.aimAt[2], .78, .001, 'third-person aim returns to the actual surface');
}
{
  const { frame, equip, rounds, P, w } = make();
  equip('service_pistol');
  P.cover = { ready: false };
  frame(['fire']); frame([], 10);
  ok(!rounds.length && w.aim, 'firing from cover raises the gun before consuming ammunition');
  P.cover.ready = true; frame([], 16);
  ok(rounds.length === 1, 'a queued shot goes off once the shoulder clears');
  P.cover.ready = false; frame(['fire']); frame([], 40); P.cover.ready = true; frame([], 10);
  ok(rounds.length === 1, 'blocked shots expire while hidden behind a tall wall');
}
{
  // The cover controller is already upright, but a slower animation may not be.
  for (const depth of [.28, .96]) {
    const { frame, equip, P, rounds, add, boxes } = make();
    equip('service_pistol'); P.cover = { ready: true };
    add({ a: [-2, 0, depth], b: [2, 1.8, depth + .1], surf: M.PS.concrete });
    frame(['fire']); frame([], 10);
    ok(!rounds.length, depth < .5 ? 'a muzzle clipping through the wall cannot fire' : 'a muzzle still below cover cannot fire');
    boxes.pop(); frame([], 14);
    ok(rounds.length === 1, 'the tap survives until the animated weapon clears');
  }
}
{
  const { frame, equip, a, ctx, P, w, rounds } = make();
  equip('service_pistol'); P.mode = 'vehicle'; ctx.input.lastDevice = 'pad';
  a.seat = { i: 0, v: { type: 'moto', body: 25 } };
  frame(['fire', 'aim'], 52);
  ok(!w.aim && !rounds.length, 'driver triggers stay dedicated to pedals');
  frame(['jump'], 35); frame();
  ok(rounds.length === 1, 'the driver button raises and fires a pistol');
  a.seat.i = 1;
  frame(['fire'], 18);
  ok(rounds.length === 2, 'passengers can use the normal trigger');
}
{
  const { a, frame, P, equip, rounds } = make();
  const broken = [];
  const side = { c: [1, 1.1, 0], n: [1, 0, 0], u: [0, 0, 1], w: 1.4, h: .55 };
  const v = { type: 'car', body: 20, spec: { seats: [{ pos: [0, .6, 0] }] }, model: { mesh: { data: { panes: [side] } } }, toLocal: (_, p) => p, smash: i => broken.push(i) };
  const seat = { i: 0, v };
  ok(M.driveByPane(seat, [5, 1.1, 0]) === 0, 'side shot crosses its actual window');
  ok([[5, -2, 0], [0, 10, 0], [0, 1, 4]].every(p => M.driveByPane(seat, p) === -1), 'door, roof and solid front stop drive-by aim');
  equip('service_pistol'); P.mode = 'vehicle'; a.seat = seat;
  frame(['fire'], 24); frame();
  ok(!rounds.length && !broken.length, 'solid cabin blocks the shot without spending a round');
  P.ctx.view.fwd = [1, 0, 0]; frame(['fire'], 20);
  ok(rounds.length === 1 && broken.join() === '0', 'the shot smashes only the crossed window');
  P.ctx.view.fwd = [0, 1, 0]; frame(['fire'], 10);
  P.ctx.view.fwd = [1, 0, 0]; frame(['fire'], 20);
  ok(rounds.length === 1, 'sweeping past a roof pillar cannot rearm a held pistol trigger');
  frame(); frame(['fire'], 10);
  ok(rounds.length === 2, 'releasing and pressing again fires a second shot');
  frame(); equip('smg');
  frame(['fire'], 16);
  const beforePillar = rounds.length;
  P.ctx.view.fwd = [0, 1, 0]; frame(['fire'], 15);
  ok(beforePillar > 3 && rounds.length === beforePillar, 'automatic fire stops at the pillar');
  P.ctx.view.fwd = [1, 0, 0]; frame(['fire'], 15);
  ok(rounds.length > beforePillar + 1, 'automatic fire resumes when the held weapon clears the pillar');
}
{
  const { equip, frame, w, P, thrown } = make();
  equip('rock'); frame(['fire']); frame([], 10);
  near(w.relT, 18 / 30 / 1.5, 1e-6, 'throw release uses authored frame at playback speed');
  ok(!thrown.length, 'throw waits for hand release');
  P.locked = true; frame([], 45); P.locked = false; frame();
  ok(!thrown.length && w.item.n === 1 && !w.handsOff, 'stowing during windup cancels throw without consuming it');
  frame(['fire']); frame([], 28);
  ok(thrown.length === 1, 'one projectile is released on a completed throw');
  P.locked = true; frame(); P.locked = false; frame();
  ok(!w.has('rock') && w.def.id === 'fists', 'interruption after release retires the empty stack');
}
{
  const { C, a, H, frame, person } = make();
  const attacker = person([0, 0, .86], { yaw: Math.PI, play() {} });
  frame(['aim'], 3);
  C.melee.attack(attacker, 'light', { target: a });
  frame(['aim'], 12);
  ok(H.counter && a.hp === 100, 'a timed block opens the visible counter window');
  frame(['aim', 'fire']);
  ok(C.melee.of(a).attack === 'counter' && !H.counter, 'the next punch spends the counter window');
}
{
  const { frame, add, heard } = make();
  let dents = 0;
  add({ a: [-1, 0, .35], b: [1, 1.7, .7], layer: M.LAYER.vehicle, surf: M.PS.metal, entity: { kind: 'vehicle', damage() { dents++; } } });
  frame(['fire']); frame([], 33);
  ok(dents === 0 && !heard.some(([e]) => e === 'crime'), 'brushing a car with an unarmed jab does not trigger vandalism');
  frame(['melee']); frame([], 42);
  ok(dents === 1 && heard.some(([e]) => e === 'crime'), 'a deliberate kick can still damage a car');
}
{
  const { person, frame, f } = make();
  let hits = 0, humanMotion = false;
  person([0, 0, .8], { kind: 'animal', height: .48, damage() { hits++; }, play() { humanMotion = true; } });
  frame(['fire']);
  ok(f.move?.clip === 'kick_low', 'a low target routes the attack to an appropriate animation');
  frame([], 42);
  ok(hits === 1 && !humanMotion, 'animals never receive a human hit reaction');
}
{
  const { C, ctx, a, w } = make();
  ctx.ents.add = e => e;
  ctx.ents.addInteraction = it => it;
  ctx.ents.removeInteraction = ctx.ents.remove = () => {};
  ctx.physics.add = () => -1;
  const bat = C.pickups.spawn('bat', [0, 0, .2]);
  ok(bat.it.enabled(), 'first bat is available');
  w.give('bat');
  ok(!bat.it.enabled() && !C.pickups.take(bat, a), 'a duplicate club has no unusable pickup prompt');
  const rocks = C.pickups.spawn('rock', [0, 0, .4]);
  w.give('rock', 80);
  ok(!rocks.it.enabled() && !C.pickups.take(rocks, a), 'full stacks do not consume another pickup');
}
{
  const { C, ctx, person, a, add } = make();
  ctx.ents.add = e => e; ctx.ents.moved = ctx.ents.remove = () => {};
  const end = [0, 1.05, 1.9]; let hits = 0, rebound;
  Object.assign(ctx.physics, {
    add: () => 17, remove() {}, has: () => true, onContact: () => () => {}, pose: (_, p) => Object.assign(p, end),
    vel: (_, v) => Object.assign(v, [0, 0, 13]), setPose() {}, setVel: (_, v) => { rebound = v; }
  });
  person([0, 0, 1.15], { damage: () => hits++ });
  const launch = id => C.thrown.launch(a, id, [0, 1.05, .2], [0, 0, 13]);
  launch('rock'); C.thrown.update(.1); C.thrown.update(.1);
  ok(hits === 1 && rebound?.[2] < 0, 'a fast rock sweeps through an animated body once and rebounds');
  C.thrown.clear(); launch('bottle_glass'); C.thrown.update(.1);
  ok(hits === 2 && !C.thrown.live.length, 'an impact bottle breaks at the animated target');
  add({ a: [-1, 0, .55], b: [1, 2, .65], surf: M.PS.concrete });
  launch('rock'); C.thrown.update(.1);
  ok(hits === 2, 'throwable sweeps cannot pass through a wall');
}
{
  const sim = new M.Sim({ y: () => 0 });
  const ped = { actor: { shoved: [3.8, 0, 0], wounds: { stagger: .42 } }, id: 1, mobile: true, yaw: 0, face: null, vx: 0, vz: 0, wx: -1, wz: 0, x: 0, y: 0, z: 0 };
  sim.move(ped, dt);
  ok(ped.x > .05 && ped.vx === 0, 'civilian steering yields to a shove during stagger');
  for (let i = 0; i < 60; i++) sim.move(ped, dt);
  near(ped.x, 3.8 / 6.5, .01, 'external impulse decays over time');
}
{
  const { C, P, a } = make();
  let min;
  P.knock = (_, __, duration) => { min = duration; };
  C.rules.down(a, { dir: [0, 0, 1], type: 'impact', amount: 1, impulse: 12 }, 'spine3', 2.3);
  ok(min === 2.3 && a.stun === 2.3, 'shock duration reaches the player knockdown controller');
  P.p = P.pp = a.pos; P.spotNear = () => null;
  a.wounds.bleed = .2;
  P.vitals.down.up();
  ok(a.stun === 0 && a.wounds.stun === 0 && a.wounds.bleed === .2 && C.melee.attack(a, 'light'), 'accelerated get-up restores control without treating unrelated wounds');
}
// Schedule the clinic delay explicitly, to exercise cancellation at the same
// boundaries as a real save load, without a wall-clock timeout in the suite.
{
  const old = globalThis.setTimeout, waits = [];
  globalThis.setTimeout = callback => { waits.push(callback); return waits.length; };
  const flush = () => new Promise(resolve => setImmediate(resolve));
  const advance = async () => { waits.shift()(); await flush(); };
  try {
    const { C, a, P, f, frame, fades, trips, w, heard } = make();
    frame(['fire']); frame(); frame(['fire']);
    const d = { amount: 200, type: 'bullet', point: [0, 1, 0], dir: [0, 0, 1] };
    C.rules.kill(a, d, 'head', null);
    ok(P.vitals.dead && !a.alive && a.ragdoll, 'lethal damage reaches the death flow');
    Object.assign(M.damage.wounds(a), { stun: 1e9, pain: .9, bleed: 3, stagger: 1, ko: true });
    w.suppress = 3;
    await P.vitals.respawn([2, 3, 4]);
    await advance();
    ok(a.alive && !a.ragdoll && a.hp === 100 && !a.stun && !a.wounds.stun && !a.wounds.bleed && !a.wounds.ko, 'respawn clears actor and damage state together');
    ok(!f.move && !f.queued && w.suppress === 0 && f.stamina === 1, 'respawn clears combat buffers');
    ok(trips.length === 1 && trips[0][0] === 2 && fades.length === 0, 'an early retry cancels the later forced trip');
    frame(); frame(['fire']);
    ok(!!f.move, 'combat is immediately usable after a death');
    P.vitals.die('hit');
    P.vitals.holdRespawn = Promise.resolve({ pos: [7, 8, 9] });
    await advance();
    ok(trips.length === 2 && trips[1][0] === 7 && fades.map(x => x[0]).join() === '1,0', 'the regular retry path fades in and reveals the world');
    const fail = P.teleport;
    P.teleport = async () => { P.go(P.hold); throw new Error('deliberate stream failure'); };
    P.hold = { name: 'hold' };
    P.vitals.bust();
    const warn = console.warn;
    try { console.warn = () => {}; await advance(); } finally { console.warn = warn; }
    ok(!P.vitals.busted && !P.locked && P.state === P.foot && fades.at(-1)[0] === 0 && heard.some(([n, e]) => n === 'respawn' && e.place === 'recovery'), 'failed custody travel releases the lock and clears black');
    P.teleport = fail;
    let release;
    P.ctx.ui.fade = async to => { fades.push([to]); if (to) await new Promise(r => { release = r; }); };
    P.vitals.die('hit'); await advance();
    await P.vitals.respawn([15, 16, 17]); release(); await flush();
    ok(fades.at(-1)[0] === 0 && trips.length === 3 && trips.at(-1)[0] === 15, 'a retry during the fade reveals the scene and invalidates the old callback');
    const hud = P.ctx.game = { hud: {
      fadeSerial: 0, shown: 0,
      async fade(_, to) { this.fadeSerial++; this.shown = to; },
      async releaseFade(serial) { if (this.fadeSerial === serial) this.shown = 0; }
    } };
    P.teleport = async () => { await hud.hud.fade(null, 1); };
    P.vitals.die('hit'); await advance();
    ok(hud.hud.shown === 1 && hud.hud.fadeSerial === 2, 'a newer scene owns its own fade after a superseded respawn');
  } finally { globalThis.setTimeout = old; }
}
done('combat gameplay');
