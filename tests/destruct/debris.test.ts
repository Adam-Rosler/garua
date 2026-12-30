import { deepStrictEqual, equal, ok } from 'node:assert/strict';
import { Batch, Debris } from '../../src/destruct/debris';

function setup() {
  const added: any[] = [], removed: number[] = [];
  const physics = {
    n: 1,
    add(o: any) { added.push(o); return added.length; },
    remove(id: number) { removed.push(id); },
    raycast() { return { normal: [0, 1, 0], point: [0, 0, 0] }; },
    cookShapes: async () => [{ ptr: 1 }],
    freeShape() {}
  };
  const ctx: any = {
    settings: { q: { debris: 120 } }, physics,
    gfx: { addFeature() {}, scene: { bonesCpu: new Float32Array(4096) } }
  };
  return { d: new Debris(ctx), physics, added, removed };
}

function make(xs: number[]) {
  const b = new Batch({ origin: [0, 0, 0], quat: [0, 0, 0, 1] }, {
    skin: {} as any, frags: xs.map(x => ({
      mass: .2, r: .11, com: [x, 0, 0],
      pts: new Float32Array([-.1, 0, 0, .1, 0, 0, 0, .1, 0, 0, 0, .1])
    }))
  });
  b.chunk = {} as any;
  b.state.fill(2); // REST
  xs.forEach((x, i) => b.pose.set([x, 0, 0, 0, 0, 0, 1], i * 7));
  return b;
}

export const tests = {
  budget() {
    const { d } = setup();
    d.bodies = d.max + 60;
    equal((d as any).room(400), 0, 'a saturated scene cannot reserve 24 more bodies for every new mesh');
  },

  async nearest() {
    const { d, removed, added } = setup(), b = make([15, 10, 1, .1]);
    d.freeze(b);
    await Promise.resolve();
    ok(b.block > 0);
    d.thaw(b, [40, 0, 0], 2);
    deepStrictEqual(removed, [], 'a miss leaves the frozen heap intact');
    const hit: number[] = [];
    d.bodies = d.max + 59;
    d.thaw(b, [0, 0, 0], 2, (i, _, v) => { hit.push(i); v[0] = 1; return true; });
    await Promise.resolve();
    equal(d.bodies, d.max + 60);
    equal(b.live, 1);
    deepStrictEqual(hit, [3]);
    deepStrictEqual(added.filter(o => o.motion !== 'static').map(o => o.user.piece), [3]);
    ok(b.block > 0, 'the other pieces retain collision');
  },

  shatter() {
    const { d } = setup(), parent = make([0]), crumbs = make([0]);
    parent.pose[1] = .06;
    parent.kids = new Map([[0, [{ b: crumbs, i: 0 }]]]);
    crumbs.state[0] = 6; // HIDDEN, as created by a pane with child fragments
    crumbs.hidden = 1;
    (d as any).fling(parent, 0, [2, -4, 0], [0, 0, 0]);
    (d as any).ballistic(parent, 1 / 60);
    equal(parent.alive(0), false, 'glass must still break on landing after running out of bodies');
    equal(parent.flying, 0);
    equal(crumbs.hidden, 0);
    equal(crumbs.flying, 1);
    equal(crumbs.alive(0), true);
    ok(crumbs.fly!.every(Number.isFinite));
    ok(crumbs.fly![1] > 0);
  }
};
