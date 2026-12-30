// node tests/game/run.mjs way.test.ts [x,z x,z …] [step=120]
// With no arguments, check a real route via Óvalo, José Larco and Venecia.
import assert from 'node:assert/strict';
import { mock } from './mock';
import { Path } from '../../src/game/util';
import { notesOf } from '../../src/game/pace';

const args = process.argv.slice(2);
const step = +(args.find(a => a.startsWith('step='))?.slice(5) ?? 120);
assert(Number.isFinite(step) && step > 0, 'step needs a positive distance in metres');
const argsXY = args.filter(a => !a.startsWith('step='));
const points = argsXY.length ? argsXY : ['-27,-170', '-51.2,352.7', '-854,511'];
assert(points.length >= 2, 'provide at least two x,z coordinate pairs');
const { ctx } = await mock({ quiet: true });
const positions = points.map(s => {
  const xy = s.split(',');
  assert(xy.length === 2 && xy.every(a => a.trim() && Number.isFinite(+a)), 'expected x,z, got ' + s);
  const [x, z] = xy.map(Number);
  return [x, ctx.world.groundY(x, z), z];
});
const route: ArrayLike<number>[] = [];
for (let i = 1; i < positions.length; i++) {
  const part = ctx.nav.roadRoute(positions[i - 1], positions[i]);
  assert(part?.length, 'no route from ' + points[i - 1] + ' to ' + points[i]);
  route.push(...part);
}
const path = new Path(route);
assert(Number.isFinite(path.len) && path.len > 0, 'route must span a nonzero distance');
console.log('n', route.length, 'len', path.len.toFixed(0));
let last = '';
for (let s = 0; s <= path.len; s += step) {
  const pos = path.at(s), name = ctx.nav.streetAt(pos), yaw = path.yaw(s, 6);
  assert([...pos, yaw].every(Number.isFinite), 'invalid sample at ' + s);
  console.log(s, pos.map(v => v.toFixed(1)).join(' '), 'yaw', yaw.toFixed(2), name === last ? '' : name);
  last = name;
}
const notes = notesOf(path);
if (!argsXY.length) assert(notes.some(n => n.side === 1) && notes.some(n => n.side === -1));
for (const n of notes) {
  assert(n.s >= 0 && n.e >= n.s && n.e <= path.len && n.r > 0 && Number.isFinite(n.turn));
  console.log(`${n.s.toFixed(0)}–${n.e.toFixed(0)} ${n.side < 0 ? 'L' : 'R'}${n.sev} r ${n.r.toFixed(0)} turn ${n.turn.toFixed(2)}${n.long ? ' long' : ''}${n.tight ? ' tight' : ''}`);
}
process.exit(0);

