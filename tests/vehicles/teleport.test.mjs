import { world, ok, near } from './lib.mjs';

export const tests = {
  async 'a tyre beyond a tunnel kerb cannot teleport a supported taxi to the cliff top'() {
    const W = await world({floor:false});
    const v = await W.spawn('taxi_puquio', [0, 5.5, 0], 0, {mode:'sim'});
    W.ctx.world = {groundY:()=>67, floorY:()=>67, ready:()=>true, surface:()=>W.PS.asphalt};
    const d = {n:v.spec.wheels.length, hit:[], gb:[], gone:[]};
    const pad = W.box([.24, .35, 3.6], [0, 5.1, 0]);
    ok(W.V.hollow(v.pos)===0 && W.V.hollow([.8, 5.5, 0])===2, 'expected a deck under the cabin only');
    ok(!v.gap(d) && v.pos[1] < 6, 'centre line of the deck ignored');
    W.P.remove(pad);
    const ledge = W.box([.33, .35, 3.6], [.8, 5.1, 0]);
    ok(!v.gap(d) && v.pos[1] < 6, 'partial wheel support ignored');
    d.hit[d.n-1]=1; d.gb[d.n-1]=ledge;
    W.P.remove(ledge);
    ok(!v.gap(d) && v.pos[1] < 6, 'last suspension contact ignored');
    d.hit[d.n-1]=0; d.gb[d.n-1]=0;
    ok(v.gap(d) && v.pos[1] >= 67, 'actual fall through unloaded ground should still recover');
  },
  async 'a taxi that crosses spatial cells is discoverable at pickup'() {
    const W = await world();
    const v = await W.spawn('taxi_puquio', [0, 0, 0], 0, { mode: 'rail' });
    for (let i = 1; i <= 60; i++) {
      v.setRail([0, 0, i], [0, 0, 0, 1], [0, 0, 9], 0);
      await W.run(1 / 60);
    }
    v.setRail([0, 0, 60], [0, 0, 0, 1], [0, 0, 0], 0);
    await W.run(.3);
    ok(W.V.nearest([1.4, 0, 60], 7.5) === v, 'taxi invisible to F at its new position');
    ok(!W.ctx.ents.near([0, 0, 0], 7.5, 'vehicle').includes(v), 'stale spawn entry');
  },
  async 'reversing then moving a taxi resets the drivetrain without a collision'() {
    const W = await world();
    const v = await W.spawn('taxi_puquio', [0, 0, 0], 0, { mode: 'sim' });
    v.owner = {};
    v.engineOn = true;
    await W.run(2.5, () => { v.ctrl.throttle = -1; v.ctrl.steer = .4; });
    ok(v.gear === -1 && v.speed < -2, 'S did not engage reverse');
    v.ctrl.throttle = v.ctrl.steer = 0;
    const hp = v.hp;
    W.log.length = 0;
    v.teleport([115, 0, -295], 1.1);
    ok(!v.dyn.reverseWanted && v.gear === 1, 'reverse request survived teleport');
    ok(v.dyn.steer === 0 && v.dyn.thr === 0, 'old input survived teleport');
    await W.run(.4);
    near(v.speed, 0, .1);
    near(v.hp, hp, .01);
    ok(!W.log.some(([event]) => event === 'vehicleCrash'), 'teleport counted as a crash');
    await W.run(2, () => { v.ctrl.throttle = 1; });
    ok(v.speed > 2 && v.gear > 0, 'could not drive away');
  },
  async 'skipping a taxi journey replaces the previous AI pose'() {
    const W = await world();
    const v = await W.spawn('taxi_chasca', [0, 0, 0], 0, { mode: 'rail' });
    v.setRail([0, 0, .2], [0, 0, 0, 1], [0, 0, 14], .2);
    v.teleport([200, 0, 300], -.4);
    await W.run(.15);
    near(v.pos[0], 200, .1);
    near(v.pos[2], 300, .1);
    near(v.speed, 0, .1);
  }
};
