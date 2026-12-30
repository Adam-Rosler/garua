import assert from 'node:assert/strict';
import { Taxis, Ride } from '../../src/ai/traffic/taxi';
import { Mode } from '../../src/ai/traffic/agent';

function trip() {
  const me = { pos: [0, 0, 0] }, driver = { pos: [0, 0, 0] };
  const v = { pos: [0, 0, 0], seats: [driver, me], speed: 4, mode: 'rail', removed: false };
  const a: any = {
    kind: { role: 'taxi' }, mode: Mode.drive, veh: v, pos: v.pos,
    S: 10, v: 4, L: 4, horizon: 12, fare: 0, crew: [{ i: 0, off: false }]
  };
  const fades: number[] = [], charges: number[] = [], states: string[] = [];
  const T: any = {
    ctx: {
      player: { ent: me, vehicle: v },
      events: { on(n: string, f: Function) { if (n === 'passengerStop') T.requestStop = () => f({ v, who: me }); } },
      ui: { async fade(level: number) { fades.push(level); } },
      game: { addMoney(n: number) { charges.push(n); } }
    },
    ok: true, sim: { time: 1, g: {} }, nav: { ends: () => [] }, of: () => a,
    emit(_n: string, e: any) { states.push(e.state); }, people: { driver: () => driver },
  };
  const taxis = new Taxis(T);
  const ride = new Ride(taxis, a, me.pos, [0, 0, 1000], false, me);
  const task: any = {
    o: { target: ride.to }, planT: 1, eta: 45, dist: 500, stuck: 0, replans: 0,
    set() { this.stuck = 0; this.replans++; }, end() { this.done = true; }, stop() { this.over = true; }
  };
  ride.k = task;
  ride.fare = 20; ride.dist = 500; ride.total = 1000; ride.lineT = 1e6;
  ride.state = 'riding'; a.ride = ride;
  taxis.rides.push(ride);
  taxis.listen();
  const tick = () => { T.sim.time += 1; taxis.update(1); };
  return { T, taxis, v, me, a, ride, task, fades, charges, states, tick };
}

export const tests = {
  'booked and occupied taxis are distinguished from free street taxis'() {
    const { taxis, v, me, a, ride } = trip();
    ride.state = 'waiting';
    assert.equal(taxis.canBoard(v, me), true);
    assert.equal(taxis.canBoard(v, {}), false);
    taxis.rides.length = 0;
    assert.equal(taxis.canBoard(v, me), true);
    a.fare = 5;
    assert.equal(taxis.canBoard(v, me), false);
    a.fare = 0;
    a.crew.push({ i: 4, off: false });
    assert.equal(taxis.canBoard(v, me), false);
    a.crew[1].off = true;
    assert.equal(taxis.canBoard(v, me), true);
  },
  'a passenger stop without a free kerb has a fixed deadline and one prorated fare'() {
    const { T, a, ride, task, tick, charges } = trip();
    T.requestStop();
    for (let i = 0; i < 9; i++) tick();
    assert.ok(task.done);
    assert.equal(a.stopWhy, 'task');
    assert.equal(ride.state, 'riding', 'the vehicle is still moving');
    assert.deepEqual(charges, []);
    a.v = 0;
    tick(); tick();
    assert.equal(ride.state, 'arrived');
    assert.deepEqual(charges, [-10]);
  },
  'a jam triggers replanning without pretending the trip finished'() {
    const { task, ride, tick, charges } = trip();
    task.stuck = 13;
    tick();
    assert.equal(task.replans, 1);
    task.stuck = 76;
    tick();
    assert.equal(ride.state, 'cancelled');
    assert.deepEqual(charges, []);
  },
  async 'declining the ride gets the passenger out without a second keypress'() {
    const { T, ride, v, a, tick, charges } = trip();
    ride.to = null; v.speed = a.v = 0;
    let exits = 0;
    T.ctx.player.exitVehicle = () => { exits++; };
    T.ctx.ui.ask = async ({ options }: any) => options.length - 1;
    tick();
    await new Promise(r => setImmediate(r));
    assert.equal(ride.state, 'cancelled');
    assert.equal(exits, 1);
    assert.deepEqual(charges, []);
  },
  async 'skip with no usable destination restores visibility and leaves the ride active'() {
    const { ride, fades, charges, states } = trip();
    await ride.skip();
    assert.deepEqual(fades, [1, 0]);
    assert.equal(ride.busy, false);
    assert.equal(ride.state, 'riding');
    assert.deepEqual(charges, []);
    assert.deepEqual(states, []);
  },
  async 'loss of the taxi during a fade cannot charge a fare'() {
    const { T, v, ride, charges, fades, tick } = trip();
    T.ctx.ui.fade = async (level: number) => { fades.push(level); v.removed = true; };
    await ride.skip();
    tick();
    assert.deepEqual(fades, [1, 0]);
    assert.equal(ride.state, 'cancelled');
    assert.deepEqual(charges, []);
    assert.equal(ride.busy, false);
  },
};
