import { unzipAsset } from '../../tools/common/unzip-asset.mjs';
import { tmpdir } from 'node:os';
// The weapon belongs to the hand: real bodies, real models and the real moves, worked out without a screen.
// Run: node tests/mobile/arms.test.mjs
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

import { build } from 'esbuild';
import * as T from 'three';
import { MeshoptDecoder } from 'meshoptimizer/decoder';

const root = resolve(import.meta.dirname, '../..'), tmp = mkdtempSync(tmpdir()+'/garua-arms-test-');
const at = p => pathToFileURL(resolve(root, 'node_modules', p)).href;
const pack = await build({ stdin: { resolveDir: root, loader: 'ts', contents: `
    export { Arms, ArmsBank } from './src/mobile/arms'; export { Motion, MotionLibrary } from './src/mobile/models/motion';
    export { Driver } from './src/mobile/player';
    export { J } from './src/actors/skel';` },
    bundle: true, format: 'esm', write: false, platform: 'neutral', external: ['three', 'meshoptimizer/decoder'], define: { 'import.meta.env': '{}' }, mainFields: ['module', 'main'] });
writeFileSync(tmp + '/a.mjs', pack.outputFiles[0].text.replace(/from\s*"three"/g, `from "${at('three/build/three.module.js')}"`).replace(/from\s*"meshoptimizer\/decoder"/g, `from "${import.meta.resolve('meshoptimizer/decoder')}"`));
const { Arms, ArmsBank, Motion, MotionLibrary, Driver, J } = await import(pathToFileURL(tmp + '/a.mjs').href);
rmSync(tmp, { recursive: true }); await MeshoptDecoder.ready;

const types = { f32: Float32Array, i8: Int8Array, u8: Uint8Array, i16: Int16Array, u16: Uint16Array, u32: Uint32Array };
function gbin(name) {
  let b = readFileSync(resolve(root, 'public/mobile/models', name)); if (b[0] === 31) b = unzipAsset(b);
  const base = 16 + b.readUInt32LE(8), { meta, arrays } = JSON.parse(b.toString('utf8', 16, base)), arr = {};
  for (const [k, d] of Object.entries(arrays)) { const C = types[d.t], bytes = b.subarray(base + d.o, base + d.o + d.n * C.BYTES_PER_ELEMENT); arr[k] = new C(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength)); }
  return { meta, arr };
}
const lib = new MotionLibrary(gbin('cast.gbin')), armsBin = gbin('arms.gbin'); lib.addClips(armsBin); const bank = new ArmsBank(armsBin);
const dt = 1 / 60, P = m => new T.Vector3().setFromMatrixPosition(m), axis = (m, i) => new T.Vector3().setFromMatrixColumn(m, i).normalize();
/** Palm of a hand in metres, seen from the feet. */
const palm = (b, side) => new T.Vector3(.08, .022, 0).applyMatrix4(b.motion.world[side ? J.hand_r : J.hand_l]).multiply(b.root.scale);
const real = (b, m, x = 0, y = 0, z = 0) => new T.Vector3(x, y, z).applyMatrix4(m).multiply(b.root.scale);
function person(sex, joints, size, broad = 1) {
  const rootOf = new T.Group(); rootOf.scale.set(size * broad, size, size * broad);
  const motion = new Motion(lib, sex, joints, .3), b = { root: rootOf, motion, arms: undefined, held: { weapon: 'fists', shots: 0, speed: 0, reach: 9 } };
  b.arms = new Arms(bank, rootOf, motion);
  b.step = (seconds = dt, action, speed = 0) => { for (let t = 0; t < seconds - 1e-6; t += dt) { b.held.speed = speed; motion.advance(dt, speed / size, action ?? (speed > 3 ? 'run' : speed > .24 ? 'walk' : 'idle')); b.arms.update(dt, b.held); } return b; };
  return b.step();
}
// Both leads, and the smallest and largest own characters of either sex.
const people = { Maca: ['f', 54, 1], Teo: ['m', 26, 1], 'small woman': ['f', 26, .86, .95], 'large woman': ['f', 26, 1.08, 1.08], 'small man': ['m', 26, .88, .95], 'large man': ['m', 26, 1.12, 1.08] };
let done = 0; const test = async (name, f) => { await f(); done++; console.log('PASS', name); };
const near = (a, b, d, text) => assert(a.distanceTo(b) <= d, `${text}: ${(a.distanceTo(b) * 100).toFixed(1)} cm apart, allowed ${(d * 100).toFixed(1)}`);
const mesh = (b, id) => b.root.children.find(o => o.name === id);

await test('pistol, stun gun and bat stay in the right palm in real size, whatever the body does', () => {
  for (const [who, spec] of Object.entries(people)) for (const weapon of ['pistol', 'stun', 'bat']) {
    const b = person(...spec); b.held.weapon = weapon; b.step(.5);
    const look = what => {
      near(real(b, b.arms.weapon), palm(b, 1), .001, `${who}, ${weapon}, ${what}`);
      const s = new T.Vector3().setFromMatrixScale(b.arms.weapon).multiplyScalar(b.root.scale.y); assert(Math.abs(s.x - 1) < .001, `${who} ${weapon} size ${s.x}`);
      assert(mesh(b, weapon === 'pistol' ? 'pistol_body' : weapon).visible);
    };
    for (const [what, speed] of [['standing', 0], ['walking', 1.5], ['running', 5.8]]) for (let i = 0; i < 12; i++) { b.step(.07, undefined, speed); look(what); }
    b.held.ready = true; for (let i = 0; i < 10; i++) { b.step(.05); look('ready'); }
    b.held.shots++; for (let i = 0; i < 30; i++) { b.step(dt, weapon === 'bat' ? 'clip:swing_2h_a' : undefined); look('in use'); }
  }
});

await test('a shot is aimed: level, straight ahead, at the height of the shoulders, both hands on the grip', () => {
  for (const [who, spec] of Object.entries(people)) for (const weapon of ['pistol', 'stun']) for (const speed of [0, 1.8]) {
    const b = person(...spec); b.held.weapon = weapon; b.step(2, undefined, speed); b.held.shots++; b.step(.45, undefined, speed);
    const dir = axis(b.arms.weapon, 2), hand = palm(b, 1), shoulder = P(b.motion.world[J.upperarm_r]).multiply(b.root.scale), eye = P(b.motion.world[J.head]).multiply(b.root.scale);
    assert(dir.z > Math.cos(4 * Math.PI / 180), `${who} ${weapon} points ${dir.toArray().map(x => x.toFixed(2))}`);
    assert(hand.y > shoulder.y - .06 && hand.y < eye.y + .1, `${who} hand ${hand.y} shoulder ${shoulder.y}`); assert(hand.z - shoulder.z > .3, who + ' arm stretched');
    near(palm(b, 0), hand, .055, `${who} ${weapon} second hand`);
  }
});

await test('somebody on a computer aims without shooting, and lowers the weapon again', () => {
  const b = person(...people.Teo); b.held.weapon = 'pistol'; b.step(2); assert(axis(b.arms.weapon, 2).z < .9, 'hangs'); b.held.aim = true; b.step(1); assert(axis(b.arms.weapon, 2).z > .99, 'aims'); near(palm(b, 0), palm(b, 1), .055, 'second hand');
  b.held.aim = false; b.step(1.5); assert(axis(b.arms.weapon, 2).z < .9, 'hangs again');
});

await test('arms bend and never stretch', () => {
  for (const spec of Object.values(people)) {
    const b = person(...spec); b.motion.evaluate(); const len = (a, c) => P(b.motion.world[a]).distanceTo(P(b.motion.world[c])), was = [[7, 8], [8, 9], [11, 12], [12, 13]].map(p => len(...p));
    const check = () => [[7, 8], [8, 9], [11, 12], [12, 13]].forEach((p, i) => assert(Math.abs(len(...p) - was[i]) < .0015, 'bone ' + p));
    for (const weapon of ['pistol', 'bat']) { b.held.weapon = weapon; b.held.ready = true; b.step(1); check(); b.held.shots++; for (let i = 0; i < 36; i++) { b.step(dt, weapon === 'bat' ? 'clip:swing_2h_b' : undefined); check(); } }
    b.held.weapon = 'pistol'; b.step(1); for (let u = .02; u < 1; u += .02) { b.held.reload = u; b.step(); check(); }
  }
});

await test('recoil throws the muzzle up and back, half a second later it is on the target again', () => {
  const b = person(...people.Teo); b.held.weapon = 'pistol'; b.step(1); b.held.shots++; b.step(1); const rest = axis(b.arms.weapon, 2).y, z = palm(b, 1).z; assert(Math.abs(rest) < .03);
  b.held.shots++; let up = 0, back = 0, slide = 0; const home = mesh(b, 'pistol_slide');
  for (let i = 0; i < 12; i++) { b.step(); up = Math.max(up, axis(b.arms.weapon, 2).y - rest); back = Math.max(back, z - palm(b, 1).z); const local = b.arms.weapon.clone().invert().multiply(home.matrix); slide = Math.max(slide, .01 - P(local).z); }
  assert(up > .06 && up < .4, 'rise ' + up); assert(back > .008, 'kick ' + back); assert(slide > .015, 'the slide opens ' + slide);
  b.step(.5); assert(Math.abs(axis(b.arms.weapon, 2).y - rest) < .02);
  const flash = b.root.children.filter(o => o.isMesh && o.material.blending === T.AdditiveBlending); assert.equal(flash.length, 2); assert(flash.every(o => !o.visible), 'nothing glows after the shot');
  b.held.shots++; b.step(); assert(flash.every(o => o.visible), 'light at the muzzle');
  const muzzle = real(b, b.arms.weapon, 0, .068, .146); for (const o of flash) near(P(o.matrix).multiply(b.root.scale), muzzle, .002, 'light starts at the muzzle');
});

await test('reloading: magazine out, a new one from the belt, slide forward', () => {
  for (const spec of Object.values(people)) {
    const b = person(...spec); b.held.weapon = 'pistol'; b.held.empty = true; b.step(1);
    const open = () => .01 - P(b.arms.weapon.clone().invert().multiply(mesh(b, 'pistol_slide').matrix)).z, gap = () => P(b.arms.weapon.clone().invert().multiply(mesh(b, 'pistol_mag').matrix)).distanceTo(new T.Vector3(...armsBin.meta.at.mag));
    assert(open() > .03, 'an empty pistol stays open'); assert(gap() < 1e-4);
    let far = 0, low = 9, inside; for (let i = 1; i < 81; i++) { b.held.reload = i / 81; b.step(); far = Math.max(far, gap()); low = Math.min(low, palm(b, 0).y / b.root.scale.y); if (b.held.reload > .7 && inside === undefined) inside = gap(); }
    assert(far > .15, 'the magazine leaves the grip'); assert(inside < 1e-4, 'the new one is in'); assert(low < 1.08, 'the left hand goes to the belt ' + low); assert(open() < .001, 'closed again');
    b.held.reload = 0; b.held.empty = false; b.step(.2); near(palm(b, 0), palm(b, 1), .07, 'left hand back on the grip');
  }
});

await test('drawing, changing and putting away', () => {
  const b = person(...people.Maca), ids = () => b.root.children.filter(o => /pistol|stun|bat/.test(o.name)).map(o => o.name).sort().join();
  assert.equal(ids(), ''); b.held.weapon = 'pistol'; b.step(.1); assert(palm(b, 1).y < 1.12, 'comes up from the hip'); assert.match(ids(), /pistol_body/);
  b.step(1); b.held.weapon = 'bat'; b.step(.05); assert.match(ids(), /pistol_body/); b.step(.4); assert.equal(ids(), 'bat');
  b.held.weapon = 'fists'; b.step(.1); assert.equal(ids(), 'bat', 'it does not vanish at once'); b.step(.4); assert.equal(ids(), ''); assert.equal(b.arms.kind, 'fists');
  b.held.weapon = 'stun'; b.step(1); b.held.busy = true; b.step(.5); assert.equal(ids(), '', 'both hands free for a plate or a dance'); b.held.busy = false; b.step(.5); assert.equal(ids(), 'stun');
  const empty = person(...people.Maca), same = person(...people.Maca); same.arms.dispose(); empty.step(1); same.motion.matrices.forEach((x, i) => assert(Number.isFinite(x), i));
});

await test('running swings the arm with the weapon in it', () => {
  const b = person(...people.Teo); b.held.weapon = 'pistol'; b.step(5, undefined, 5.6); let a = 9, c = -9; for (let i = 0; i < 40; i++) { b.step(dt, undefined, 5.6); a = Math.min(a, palm(b, 1).z); c = Math.max(c, palm(b, 1).z); } assert(c - a > .2, 'swing ' + (c - a));
});

await test('the bat strikes with both hands on the handle and meets the target when the game counts the hit', () => {
  for (const spec of Object.values(people)) for (const first of [0, 1]) {
    const b = person(...spec); b.held.shots = first; b.held.weapon = 'bat'; b.held.ready = true; b.step(1); b.held.shots++; const clip = 'clip:' + Arms.blow(b.held.shots); let best = -1, when = 0;
    for (let i = 1; i <= 33; i++) { b.step(dt, clip); const grip = real(b, b.arms.weapon), dir = axis(b.arms.weapon, 2), l = palm(b, 0).sub(grip), along = l.dot(dir), off = l.addScaledVector(dir, -along).length();
      if (i > 6 && i < 28) { assert(off < .05, `left hand ${off} beside the handle`); assert(along < .02 && along > -.2, 'and below the right one ' + along); }
      if (dir.z > best) { best = dir.z; when = i * dt; } }
    assert(best > .85, 'points at the target ' + best); assert(Math.abs(when - .26) < .06, 'at ' + when);
  }
});

const quiet = new Proxy({}, { get: () => () => {} });
function driver() {
  const seen = [], b = person(...people.Teo), model = { root: b.root, update(d, speed, action) { seen.push(action); b.motion.advance(d, speed, action); }, hold(d, held) { b.arms.update(d, held); return b.arms.kind !== 'fists'; }, dispose() {} };
  const world = { ready: () => true, blocked: () => false, height: () => 5 }, street = { hitCar: () => false, take() {}, drop() {}, strikeTarget: () => null, peekTarget: () => null, exitPoint: () => ({ x: 0, y: 5, z: 0, yaw: 0 }), place() {} };
  const d = new Driver(model, world, street, quiet, () => {}, () => {}); const run = (s, input = { x: 0, y: 0 }) => { for (let t = 0; t < s; t += dt) d.step(dt, input, 0, false, () => false); }; return { d, b, seen, run, street };
}
await test('the player: a shot leaves the legs alone, the car hides nothing outside, weapon and count travel along', () => {
  const { d, b, seen, run, street } = driver(); run(.1); d.gear('pistol'); run(1); seen.length = 0;
  assert(d.attack(0).fired); run(.3); assert(!seen.includes('punch'), 'no punch with a pistol in the hand'); assert.equal(d.held.shots, 1); assert.equal(b.arms.kind, 'pistol'); assert(axis(b.arms.weapon, 2).z > .98);
  d.ammo = 1; run(.5); d.attack(0); assert(d.reloading); run(.4); assert(d.held.reload > 0 && d.held.reload < 1); run(1.2); assert.equal(d.held.reload, 0); assert.equal(d.ammo, 15);
  d.gear('bat'); run(1); seen.length = 0; d.attack(0); run(.2); assert(seen.some(a => a.startsWith('clip:swing_2h')), seen.join()); run(1);
  d.gear('fists'); run(1); seen.length = 0; d.attack(0); run(.2); assert(seen.includes('punch'));
  d.gear('pistol'); run(1); d.gesture = 'clip:carry_box'; run(1); assert.equal(b.arms.kind, 'fists'); d.gesture = undefined; run(1); assert.equal(b.arms.kind, 'pistol');
  const car = { x: 0, y: 5, z: 0, yaw: 0, speed: 0, variant: 0, model: { root: new T.Group() } }; d.enter(car); assert(!b.root.visible, 'nobody and no weapon beside the car'); assert.equal(b.arms.kind, 'fists', 'both hands are free for the wheel or the handlebar'); assert(d.exit()); run(.1); assert(b.root.visible); assert.equal(b.arms.kind, 'pistol');
  street.peekTarget = () => ({}); d.peekTarget(0); run(.1); assert(d.held.ready);
});

console.log(done + ' checks passed');
