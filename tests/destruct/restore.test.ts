import { deepStrictEqual, equal } from 'node:assert/strict';
import { Destruct } from '../../src/destruct';
import { due } from '../../src/destruct/panels';
import { runs } from '../../src/destruct/wall';

function setup() {
  const restored: string[] = [];
  const ctx: any = {
    env: { hours: 0 }, settings: { q: { debris: 120 } }, time: { frame: 1 },
    view: { pos: [0, 0, 0] }, gfx: { addFeature() {} }, jobs: {}, events: { emit() {} },
    world: { restoreProp(key: string) { restored.push(key); } }
  };
  const d = new Destruct(ctx);
  ctx.destruct = d;
  return { d, ctx, restored };
}

function gate() {
  let resolve!: (x: any) => void;
  const promise = new Promise<any>(r => resolve = r);
  return { promise, resolve };
}

const settled = () => new Promise<void>(r => setTimeout(r, 0));
const pose = { t: 0, o: [0, 0, 0], p: [1, 2, 3, 0, 0, 0, 120] };
const wall = { ...pose, w: {
  k: 'b1|0|ext|0', s: { g: runs([]), f: runs([]), d: [], x: [] },
  c: runs([]), f: runs([]), b: {}, o: {}, j: 0
} };
const prop = { ...pose, m: 'crate', key: '1_1#0', at: { o: pose.o, q: [0, 0, 0, 1], s: 1 } };
const model = { parts: { frags: [{}] } };

export const tests = {
  async wallReload() {
    const { d, ctx } = setup(), first = gate(), second = gate();
    let spawned = 0, calls = 0;
    ctx.jobs.run = () => (calls++ ? second : first).promise;
    d.panels.get = () => ({ def: {}, info: { o: pose.o }, q: prop.at.q, light: [[1, 0, 0], [0, 0, 1]] } as any);
    d.debris.spawn = () => { spawned++; return null; };
    const save = { ...d.save(), heaps: [wall] };
    for (let i = 0; i < 2; i++) {
      d.load(save);
      d.memory.update(.01);
      equal(calls, i + 1);
      deepStrictEqual(d.save().heaps, [wall]);
    }
    first.resolve({ batches: [model.parts] });
    await settled();
    equal(spawned, 0);
    deepStrictEqual(d.save().heaps, [wall]);
    second.resolve({ batches: [model.parts] });
    await settled();
    equal(spawned, 1);
  },

  async propReload() {
    const { d } = setup(), loading = gate(), p = d.props as any;
    let spawned = 0, calls = 0;
    p.kindOf = () => ({ id: prop.m, rec: { mode: 'tree' } });
    p.need = () => { calls++; return loading.promise; };
    d.debris.spawn = () => { spawned++; return null; };
    d.load({ ...d.save(), heaps: [prop] });
    d.memory.update(.01);
    equal(calls, 1);
    deepStrictEqual(d.save().heaps, [prop]);
    d.load(null);
    loading.resolve(model);
    await settled();
    equal(spawned, 0);
    deepStrictEqual(d.save().heaps, []);
  },

  async propWakeSnapshot() {
    const { d } = setup(), loading = gate(), p = d.props as any;
    p.kindOf = () => ({ id: prop.m, rec: { mode: 'tree' } });
    p.need = () => loading.promise;
    // A new batch exists as soon as spawn returns, one microtask before the
    // restore promise's completion handler can remove its pending record.
    d.debris.spawn = () => {
      d.debris.batches.add({ tag: { prop: prop.key } } as any);
      return null;
    };
    (d.memory as any).record = () => prop;
    d.load({ ...d.save(), heaps: [prop] });
    d.memory.update(.01);
    loading.resolve(model);
    await loading.promise;
    equal(d.debris.batches.size, 1);
    deepStrictEqual(d.save().heaps, [prop]);
    await settled();
    deepStrictEqual(d.save().heaps, [prop]);
  },

  async discardedImpact() {
    const { d } = setup(), p = d.props as any, first = gate(), second = gate(), e: any = {};
    let calls = 0, bursts = 0;
    p.need = () => (calls++ ? second : first).promise;
    p.burst = () => { bursts++; };
    p.go(e, {}, {});
    equal(e._dxBusy, true);
    d.load(null);
    equal(e._dxBusy, false);
    p.go(e, {}, {});
    first.resolve(model);
    await settled();
    equal(e._dxBusy, true);
    equal(bursts, 0);
    second.resolve(model);
    await settled();
    equal(bursts, 1);
  },

  async queues() {
    const { d } = setup(), rams = d.rams as any, blasts = d.blasts as any, arrival = due();
    let hits = 0;
    rams.plans.push({ due: arrival });
    rams.due.push({});
    blasts.later.push({ t: 0 });
    blasts.walls = () => { hits++; };
    d.load(null);
    equal(arrival.landed, true);
    await arrival.hit;
    equal(rams.due.length + rams.plans.length, 0);
    blasts.update(1);
    equal(hits, 0);
  },

  offscreenDamage() {
    const { d, ctx } = setup();
    const glass = [['b0|0|1|2|0', 1, [[.5, .3, 400, .2, 1]]]];
    const frame = [['b0', [[0, 1, .25]]]];
    d.load({ ...d.save(), glass, frame });
    deepStrictEqual(d.save().glass, glass);
    deepStrictEqual(d.save().frame, frame);
    ctx.buildings = { planNow: () => null };
    d.glass.restore();
    deepStrictEqual(d.save().glass, glass);
    d.load(null);
    deepStrictEqual(d.save().glass, []);
    deepStrictEqual(d.save().frame, []);
  },

  fuel() {
    const { d, ctx } = setup();
    const fire = { charred: ['cabinet'], fires: [[[9.33, 2, -23], .95, 18.2]] };
    let sounds = 0;
    ctx.audio = { play() { sounds++; } };
    d.load({ ...d.save(), fire });
    deepStrictEqual(d.save().fire, fire);
    equal(d.fires.all.length, 1);
    equal(sounds, 0);
    d.load(null);
    equal(d.fires.all.length, 0);
  },

  streetRepair() {
    const { d, ctx, restored } = setup(), key = '-3_2#13';
    d.load({ ...d.save(), gone: [[key, 0, 3, 0, 0]] });
    ctx.env.hours = 73;
    d.memory.update(1);
    deepStrictEqual(restored, []);
    ctx.view.pos[0] = 400;
    d.memory.update(1);
    d.memory.update(1);
    deepStrictEqual(restored, [key]);
    deepStrictEqual(d.save().gone, []);
  }
};
