// node tests/game/run.mjs routes.test.ts [walk|road x z x z ...]
// The default trip crosses from Miraflores to San Isidro and back. A car
// should snap to the legal approach lane. Walkers can go into the park.
import assert from 'node:assert/strict';
import { mock } from './mock';
import { Path, d2 } from '../../src/game/util';

const [mode, ...raw] = process.argv.slice(2);
const coords = raw.map(Number);
if (mode) {
  assert(mode === 'walk' || mode === 'road', 'choose walk or road');
  assert(coords.length && coords.length % 4 === 0 && coords.every(Number.isFinite),
    'each trip needs four numbers, start x z and finish x z');
}
const { ctx } = await mock({ quiet: true });
const point = (x: number, z: number) => [x, ctx.world.groundY(x, z), z];
const trips = mode ? coords : [-27, -170, -666.3, -2194.8, -666.3, -2194.8, -27, -170];
for (const kind of mode ? [mode] : ['road', 'walk']) {
  for (let i = 0; i < trips.length; i += 4) {
    const p = point(trips[i], trips[i + 1]), q = point(trips[i + 2], trips[i + 3]);
    const route = kind === 'walk' ? ctx.nav.walkRoute(p, q) : ctx.nav.roadRoute(p, q);
    if (!route?.length && mode) { console.log('no route'); continue; }
    assert(route?.length, kind + ' connection to El Olivar is missing');
    const path = new Path(route);
    console.log(kind, trips.slice(i, i + 4).join(' '), '→', route.length, 'points', path.len.toFixed(0), 'm');
    if (mode) {
      console.log(route.map(x => '[' + Array.from(x, k => +k.toFixed(1)).join(',') + ']').join(' '));
    } else {
      const gap = kind === 'walk' ? 2 : 35;
      assert(d2(path.at(0), p) < gap && d2(path.at(path.len), q) < gap, 'route stops short');
      assert(path.len >= d2(p, q) - 2 * gap && path.len <= d2(p, q) * 2, 'invalid cross-district distance');
    }
  }
}
process.exit(0);

