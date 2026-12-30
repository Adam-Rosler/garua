import { Why } from '../../src/ai/traffic/agent';
import assert from 'node:assert/strict';
import { Ride } from '../../src/player/ride';
import { Interact } from '../../src/player/interact';
import { Intent } from '../../src/player/intent';
import { Wheel } from '../../src/game/drive';
import { specOf } from './rig';

const dt = 1 / 60;
function setup() {
  const yaw = -.49, spec = specOf('taxi_puquio');
  const v: any = {
    type: 'car', mode: 'parked', pos: [-629.55, 46.47, 576.78], yaw,
    quat: [0, Math.sin(yaw / 2), 0, Math.cos(yaw / 2)], spec, hp: 100,
    vel: [0, 0, 0], speed: 0, locked: true, engineOn: false, seats: spec.seats.map(() => null),
    get driver() { return this.seats[0]; },
    ctrl: { throttle: 0, brake: 0, steer: 0, handbrake: 0 },
    toSim() { this.mode = 'sim'; },
    doorOf() { return this.open ? 1 : 0; },
    openDoor(_i: number, open: boolean) { this.open = open; }
  };
  const path: number[][] = [], events: string[] = [], foot = { name: 'foot', sp: 0 };
  const P: any = {
    ctx: {
      time: { now: 0, raw: dt }, env: { state: {} },
      events: { on() {}, emit(n: string, e: any) { events.push(n === 'crime' ? e.kind : n); } },
      input: { synthetic: {}, get: () => 0, axis: () => 0, held: () => false },
      ents: { interactions: [], moved() {} },
      vehicles: { nearest(_p: number[], _r: number, cb: Function) { cb(v); } },
    },
    state: foot, foot, who: 'maca', p: [-631, 46.57, 576], y1: 0, pp: [0, 0, 0],
    pos: [0, 0, 0], act: [0, 0, 0], plat: [0, 0, 0], vel: [0, 0, 0],
    ent: { pos: [0, 0, 0], vel: [0, 0, 0], quat: [0, 0, 0, 1], stub: true },
    leads: { spec: () => ({}) }, bodyScale: 1, cam: { yaw: 0, trauma() {} }, waterY: -100,
    vitals: { dead: false, damage() { events.push('damage'); } },
    go(state: any, arg?: any) { this.state.end?.(); this.state = state; state.begin?.(arg); },
    floorAt: () => v.pos[1], gait() {}, unplay() {}, play() {}, setSlow() {}, clip: () => null, tap: () => false,
    place(x: number, y: number, z: number, yaw: number) { this.p = [x, y, z]; this.y1 = yaw; },
    warp(p: number[], yaw: number) { this.p = p.slice(); this.pp = p.slice(); this.y1 = yaw; },
    intent: {
      mag: 0, held: true, hold() {}, take() {}, enterHeld: 0, useHeld: 0,
      // Stop inside the requested radius, as the walking controller does.
      async drive(q: number[], { stop }: { stop: number }) {
        path.push(q.slice());
        const dx = P.p[0] - q[0], dz = P.p[2] - q[2], t = Math.min(1, .97 * stop / Math.hypot(dx, dz));
        P.p = [q[0] + dx * t, q[1], q[2] + dz * t];
        return true;
      },
      cancel() {}
    }
  };
  const ride = P.ride = new Ride(P), interact = P.interact = new Interact(P);
  const step = (seconds: number) => {
    for (let i = 0; i < Math.round(60 * seconds) && P.state === ride; i++) ride.fixed(dt);
  };
  return { v, P, ride, interact, events, path, step };
}

export const tests = {
  async 'passenger-side approach to locked taxi on Hernando de Lavalle'() {
    const { v, P, ride, path, events, step } = setup();
    P.intent.mag = 1;
    await ride.enter(v);
    assert.equal(path.length, 3, 'two corners and a handle');
    assert.equal(P.state, ride);
    step(10);
    assert.ok(ride.driving && v.engineOn && v.driver === P.ent);
    assert.equal(events.filter(n => n === 'vehicleTheft').length, 1);
    assert.equal(events.filter(n => n === 'vehicleEnter').length, 1);
    const exit = ride.leave();
    assert.equal(ride.driving, false, 'an exit is already in progress');
    step(6);
    await exit;
    assert.equal(P.state, P.foot);
    assert.equal(v.seats[0], null);
    assert.equal(P.ent.seat, null);
  },
  async 'Diagonal curb corner leaves the taxi handle reachable from the driver side'() {
    const { P, v, ride, step, path } = setup();
    v.pos = [0, 0, 0]; v.quat = [0, 0, 0, 1]; v.body = 30; v.locked = false;
    P.p = [1.3, 0, 0];
    // The wall ends a handspan behind the handle. A full walk around the car
    // would take Maca into the adjacent lane.
    P.ctx.physics = {
      overlap: ([x, , z]: number[], r: number) => x > 1 && z - r < -.65 ? [31] : [],
      mass: () => Infinity, raycast: () => null, sphereCast: () => null,
    };
    await ride.enter(v);
    assert.equal(ride.a.seat, 0);
    assert(ride.a.stand[1] > -.42 && ride.a.stand[1] <= ride.a.handle[2]);
    assert.equal(path.length, 0);
    step(7);
    assert(ride.driving && v.driver === P.ent);
  },
  async 'the whole driver side blocked still requires crossing from the other door'() {
    const { P, v, ride, step } = setup();
    v.pos = [0, 0, 0]; v.quat = [0, 0, 0, 1]; v.body = 30; v.locked = false;
    P.p = [-1.3, 0, 0];
    P.ctx.physics = {
      overlap: ([x]: number[]) => x > 0 ? [31] : [],
      mass: () => Infinity, raycast: () => null, sphereCast: () => null,
    };
    await ride.enter(v);
    assert.equal(ride.a.seat, 1);
    step(7);
    assert(ride.driving && v.driver === P.ent);
  },
  async 'rear corner blocked by the tunnel workbench routes around the nose with an occupied passenger seat'() {
    const { v, P, ride, path, step } = setup();
    const passenger = v.seats[1] = { id: 113 };
    const yaw = -1.5663;
    v.pos = [-602.92, 2.86, 892.29]; v.quat = [0, Math.sin(yaw / 2), 0, Math.cos(yaw / 2)];
    v.body = 30; v.locked = false;
    P.p = [-600.08, 2.85, 891.68];
    P.ctx.physics = {
      overlap: () => [], raycast: () => null,
      sphereCast(p: number[], dir: number[], d: number, r: number, _mask: number, ignore: number) {
        assert.equal(ignore, v.body);
        for (let t = 0; t < d; t += .04) {
          const x = p[0] + dir[0] * t, z = p[2] + dir[2] * t;
          if (x > -600.35 - r && x < -599.4 + r && z > 893.35 - r) return { body: 31 };
        }
        return null;
      },
    };
    await ride.enter(v);
    assert.equal(P.state, ride);
    assert.equal(path.length, 4);
    assert(path[0][2] < 891 && path[1][0] < -605 && path[2][2] > 893, 'clear route around the nose');
    step(6);
    assert(ride.driving && v.driver === P.ent);
    assert.equal(v.seats[1], passenger);
  },
  async 'scripted boarding from the park allows enough time to reach the kerb'() {
    const { P, v, ride, path, step } = setup();
    P.p = [-60, 86.14, -10];
    const yaw = 3.10254;
    v.pos = [-15.75, 86.48, -3.59]; v.quat = [0, Math.sin(yaw / 2), 0, Math.cos(yaw / 2)];
    v.locked = false;
    const walk = P.intent.drive;
    P.intent.drive = (to: number[], options: any) => {
      const distance = Math.hypot(P.p[0] - to[0], P.p[2] - to[2]);
      assert.ok(options.timeout > distance / options.speed + 1, 'time budget is shorter than the walk');
      return walk(to, options);
    };
    await ride.enter(v);
    step(8);
    assert.ok(ride.driving && v.driver === P.ent);
    assert.equal(path.length, 1);
  },
  async 'a blocked approach can use the other front door without losing the driver seat'() {
    const { P, v, ride, step } = setup();
    const walk = P.intent.drive;
    let blocked = true;
    P.intent.drive = async (q: number[], opts: any) => {
      if (blocked) { blocked = false; return false; }
      return walk(q, opts);
    };
    await ride.enter(v);
    assert.equal(ride.a.seat, 1);
    step(10);
    assert.ok(ride.driving);
    assert.equal(v.driver, P.ent);
    assert.equal(v.seats[1], null);
    assert.equal(P.ent.seat.i, 0);
  },
  async 'instant placement cannot silently overwrite a seated NPC'() {
    const { P, v, ride } = setup();
    const driver = v.seats[0] = { seat: { v, i: 0 } };
    await ride.enter(v, 0, { instant: true });
    assert.equal(P.state, P.foot);
    assert.equal(v.driver, driver);
    assert.equal(driver.seat.v, v);
  },
  async 'cancelling a walk to a car cancels its pending board'() {
    const { v, P, ride } = setup();
    let done: (ok: boolean) => void;
    P.intent.drive = () => new Promise<boolean>(r => { done = r; });
    P.intent.cancel = () => done(false);
    const board = ride.enter(v);
    assert.equal(ride.busy, true);
    ride.cancel();
    await board;
    assert.equal(ride.busy, false);
    assert.equal(P.state, P.foot);
    assert.equal(ride.v, null);
  },
  async 'exit requested during entry completes even without another keypress'() {
    const { v, P, ride, step } = setup();
    await ride.enter(v);
    for (let i = 0; i < 600 && ride.phase !== 'in'; i++) step(dt);
    assert.equal(ride.phase, 'in');
    let done = false;
    void ride.leave().then(() => { done = true; });
    step(9);
    await Promise.resolve();
    assert.ok(done);
    assert.equal(P.state, P.foot);
  },
  async 'passenger keeps AI driver and automatically exits following stop request'() {
    const { v, P, ride, step, events } = setup();
    v.mode = 'rail'; v.seats[0] = {};
    const driver = v.driver;
    v.ctrl.throttle = .2;
    await ride.enter(v, 2, { instant: true });
    assert.equal(v.mode, 'rail');
    assert.equal(v.driver, driver);
    v.speed = 6;
    P.intent.enterHeld = 1;
    step(.6);
    assert.equal(ride.phase, 'drive', 'held boarding key must not bail');
    P.intent.enterHeld = 0; P.intent.enterTap = true;
    step(.6);
    assert.equal(events.filter(e => e === 'passengerStop').length, 1);
    v.speed = 0;
    step(6);
    assert.equal(P.state, P.foot);
    assert.equal(v.ctrl.throttle, .2);
    assert.equal(v.driver, driver);
  },
  async 'fast travel clears velocity history and driver input without crash damage'() {
    const { v, P, ride, step, events } = setup();
    await ride.enter(v, 0, { instant: true });
    v.vel = [0, 0, 26]; v.speed = 26;
    step(.4);
    v.pos = [700, 2, 600]; v.vel.fill(0); v.speed = 0;
    v.ctrl.handbrake = 1; v.ctrl.throttle = -1;
    ride.moved();
    assert.deepEqual(P.p, P.pp);
    assert.ok(Math.abs(P.p[0] - 700) < 1);
    assert.equal(v.ctrl.handbrake, 0);
    assert.equal(v.ctrl.throttle, 0);
    step(.2);
    assert.ok(!events.includes('damage'));
    v.vel[2] = 26;
    step(.2);
    assert.ok(events.includes('damage'), 'real impacts must still register');
  },
  'F and E are separate and a press keeps its original vehicle'() {
    const { v, P, interact } = setup();
    const entries: any[] = [];
    P.ride.enter = (car: any, i: number) => entries.push([car, i]);
    P.intent.useTap = true;
    interact.frame(dt);
    assert.equal(entries.length, 0);
    P.intent.useTap = false; P.intent.enterTap = true; P.intent.enterHeld = dt;
    interact.frame(dt);
    P.ride.nearest = () => ({ ...v });
    P.intent.enterHeld = 0;
    interact.frame(dt);
    assert.equal(entries.length, 1);
    assert.equal(entries[0][0], v);
    assert.equal(entries[0][1], 0);
  },
  'a slow frame before F cannot turn a tap into a passenger request'() {
    const { v, P, interact } = setup();
    v.spec = specOf('sedan_puquio'); v.seats[0] = {};
    P.ctx.settings = { user: {} };
    P.ctx.input.down = new Set();
    const I = P.intent = new Intent(P);
    const seats: number[] = [];
    P.ride.enter = (_: any, i: number) => seats.push(i);
    function frame(raw: number, down: boolean, press = false) {
      P.ctx.time.raw = raw;
      P.ctx.input.pressed = (key: string) => key === 'enter' && press;
      P.ctx.input.held = (key: string) => key === 'enter' && down;
      I.sample(); I.fixed(dt); interact.frame(dt);
    }
    frame(.25, true, true);
    frame(.2, true);
    assert.deepEqual(seats, [], 'only 200 ms have elapsed since key-down');
    frame(.02, false);
    assert.deepEqual(seats, [0]);
    frame(.25, true, true); frame(.2, true); frame(.23, true); frame(.02, false);
    assert.equal(seats.length, 2);
    assert(seats[1] > 0, 'a genuine hold still takes a passenger seat');
    assert.match(interact.current?.label.en, /hold to ride/i);
  },
  'long press still drives an empty taxi and a busy taxi is never sold as a free ride'() {
    const { v, P, interact } = setup();
    const seats: number[] = [];
    P.ride.enter = (_: any, i: number) => seats.push(i);
    P.intent.enterTap = true; P.intent.enterHeld = .5;
    interact.frame(dt);
    assert.deepEqual(seats, [0]);
    v.seats[0] = {}; v.locked = false;
    P.ctx.traffic = { taxis: { canBoard: () => false } };
    P.intent.enterTap = true;
    interact.frame(dt);
    assert.equal(interact.current?.label.en, 'Pull the driver out');
    assert.deepEqual(seats, [0]);
    P.ctx.traffic.taxis.canBoard = () => true;
    P.intent.enterTap = true; P.intent.enterHeld = 0;
    interact.frame(dt);
    assert.equal(interact.current?.label.en, 'Take the taxi');
    assert.ok(seats[1] > 0);
    P.aiming = true;
    interact.frame(.2);
    assert.equal(interact.current?.label.en, 'Pull the driver out');
  },
  'ineligible vehicles never offer a dead F prompt'() {
    const { v, ride } = setup();
    assert.equal(ride.nearest(), v);
    v.speed = 3;
    assert.equal(ride.nearest(), null);
    v.speed = 0; v.onFire = true;
    assert.equal(ride.nearest(), null);
    v.onFire = false; v.enterable = () => 'flipped';
    assert.equal(ride.nearest(), null);
  },
  'scripted physical car finishes reversing and yields its controls to the player'() {
    const { v, P } = setup();
    v.mode = 'sim'; v.pos = [0, 0, 30]; v.yaw = 0;
    const wheel = new Wheel({ ctx: { player: P } } as any, v, { route: [[0, 0, 0], [0, 0, 100]], rail: true });
    for (let i = 0; i < 150; i++) wheel.fixed(dt);
    assert.ok(v.ctrl.throttle < 0);
    for (let i = 0; i < 108; i++) { v.pos[2] -= .05; wheel.fixed(dt); }
    assert.ok(v.ctrl.throttle > 0);
    v.seats[0] = P.ent;
    v.ctrl.throttle = .36;
    wheel.fixed(dt);
    assert.equal(wheel.stopped, true);
    assert.equal(v.ctrl.throttle, .36);
  },
  'scripted vehicles wait through a red light and its queue, then pull away'() {
    const { v } = setup();
    v.mode = 'sim';
    const first = { why: Why.signal }, second = { why: Why.leader, block: first };
    const a = { why: Why.leader, block: second, gap: 1.3 };
    let stops = 0;
    const task = { a, stuck: 0, stop() { stops++; } };
    const traffic = { drive: () => task, sim: { blocker: (car: any) => car.block } };
    const wheel = new Wheel({ ctx: { traffic } } as any, v, { target: [0, 0, 100] });
    // The road driver reports a long stop after 30 s regardless of cause.
    for (let i = 0; i < 60 * 51; i++) {
      task.stuck = Math.max(0, i * dt - 30);
      wheel.fixed(dt);
    }
    assert.equal(wheel.stuck, 0);
    first.why = Why.react;
    for (let i = 0; i < 75; i++) wheel.fixed(dt);
    a.why = Why.free;
    for (let i = 0; i < 35; i++) wheel.fixed(dt);
    v.vel[2] = 4;
    wheel.fixed(dt);
    assert.equal(stops, 0);
    assert.equal(wheel.stuck, 0);
  },
  'a blocked merge still recovers when the adjacent lane stops moving'() {
    const { v } = setup();
    v.mode = 'sim';
    const passing = { v: 5 }, a = { why: Why.merge, chgWant: -1, still: 0 };
    let stops = 0;
    const task = { a, stuck: 0, stop() { stops++; } };
    const traffic = { drive: () => task, sim: { blocker: () => passing } };
    const wheel = new Wheel({ ctx: { traffic } } as any, v, { target: [0, 0, 100] });
    for (let i = 0; i < 60 * 21; i++) {
      task.stuck = a.still += dt;
      wheel.fixed(dt);
    }
    assert.equal(stops, 0);
    passing.v = 0;
    for (let i = 0; !stops && i < 60 * 15; i++) {
      task.stuck = a.still += dt;
      wheel.fixed(dt);
    }
    assert.equal(stops, 1);
  },
  'a circular queue is still detected as an obstruction'() {
    const { v } = setup();
    v.mode = 'sim';
    const a = { why: Why.leader, gap: 1 };
    const b = { why: Why.body };
    let stops = 0;
    const task = { a, stop() { stops++; } };
    const traffic = { drive: () => task, sim: { blocker: (car: any) => car === a ? b : a } };
    const wheel = new Wheel({ ctx: { traffic } } as any, v, { target: [0, 0, 100] });
    for (let i = 0; !stops && i < 60 * 27; i++) wheel.fixed(dt);
    assert.equal(stops, 1);
  },
  'scripted steering reads the physics ray distance'() {
    const { v } = setup();
    v.mode = 'rail'; v.pos = [0, 0, 0]; v.yaw = 0;
    const ph = { raycast: () => ({ normal: [0, 0, -1], point: [0, 0, 2], dist: 1.6 }) };
    const wheel = new Wheel({ ctx: { physics: ph } } as any, v, { target: [0, 0, 100] });
    const free = (wheel as any).wall((wheel as any).path, 0, 20, 1);
    assert.ok(Math.abs(free - 2) < .01);
  }
};
