// What a player with a keyboard gets from the physics: a motorbike that answers quickly and does not fall, and a brake that ends in a stop, not in reverse.
import assert from 'node:assert/strict';
import { Rig } from './rig';
import { Ride } from '../../src/player/ride';
import { Input } from '../../src/core/input';

const DT = 1 / 60;
const g: any = globalThis;
g.addEventListener ??= () => {}; g.document ??= { addEventListener() {}, pointerLockElement: null, exitPointerLock() {} };
if (!g.navigator?.getGamepads) Object.defineProperty(g, 'navigator', { value: { getGamepads: () => [] }, configurable: true });

function seat(id: string, kmh: number) {
  const input: any = new Input({} as any), rig: any = new Rig(id, undefined, 0), d = rig.d;
  d.engineOn = true; d.gear = Math.max(1, Math.min(d.spec.gears.length, Math.ceil(kmh / 22))); d.v[2] = kmh / 3.6; d.roll(kmh / 3.6);
  const ctx = { input, events: { on() {}, emit() {} }, time: { scale: 1, frame: 0, now: 0 }, settings: { q: { tier: 'low' }, user: {} }, physics: { overlap: () => [], sphereCast: () => null, raycast: () => null } };
  const P: any = { ctx, intent: { steps: 0 }, cam: { yaw: 0 }, ent: { stub: true, pos: [0, 0, 0] }, tap: () => false, leads: { spec: () => ({}) }, waterY: -999, p: [0, 0, 0], pos: [0, 0, 0] };
  const ride: any = P.state = P.ride = new Ride(P), v: any = ride.v = { type: d.spec.type, ctrl: rig.c, spec: d.spec, quat: d.q, pos: d.p, vel: d.v, speed: kmh / 3.6, wheelsOnGround: 4 };
  ride.phase = 'drive'; ride.seat = 0; const down = new Set<string>();
  return { d, rig,
    key(k: string, on: boolean) { if (on && !down.has(k)) { down.add(k); input.press(k); } else if (!on && down.has(k)) { down.delete(k); input.release(k); } },
    step(n = 1) { for (let i = 0; i < n; i++) { input.begin(); ride.frame?.(DT); ride.controls(DT); rig.tick(); v.speed = d.speed; } } };
}
const lean = (q: ArrayLike<number>) => Math.acos(Math.max(-1, Math.min(1, 1 - 2 * (q[0] * q[0] + q[2] * q[2])))) * 180 / Math.PI;
export const tests: Record<string, () => string | void> = {
  'a motorbike answers the keys quickly and turns well': () => {
    const out = [];
    for (const id of ['moto_400', 'moto_125', 'moto_125_delivery']) {
      const k = seat(id, 50); k.key('KeyW', true); k.step(20); let y = k.rig.yaw; const R: number[] = [];
      const run = (n: number) => { for (let i = 0; i < n; i++) { k.step(); R.push(Math.abs(Math.atan2(Math.sin(k.rig.yaw - y), Math.cos(k.rig.yaw - y)) / DT)); y = k.rig.yaw; } };
      k.key('KeyD', true); run(60); const end = R[59], g = end * k.d.speed / 9.81; k.key('KeyD', false); run(60); const back = R.slice(60).findIndex(w => w < end * .37) / 60;
      out.push(`${id} ${g.toFixed(2)} g, straight again after ${back.toFixed(2)} s`); assert(g > .34, `${id} turns with ${g.toFixed(2)} g only`); assert(back > 0 && back < .3, `${id} takes ${back.toFixed(2)} s to straighten up`);
    }
    return out.join('; ');
  },
  'quick left and right with the keys never throws the rider': () => {
    let most = 0;
    for (const id of ['moto_400', 'moto_125']) for (const kmh of [30, 50, 80, 110]) for (const beat of [15, 30, 54]) {
      const k = seat(id, kmh); k.key('KeyW', true);
      for (let i = 0; i < 480; i++) { const right = Math.floor(i / beat) % 2 === 1; k.key('KeyD', right); k.key('KeyA', !right); k.step(); const l = lean(k.d.q); most = Math.max(most, l); assert(l < 65, `${id} fell at ${kmh} km/h`); }
    }
    return `largest lean ${most.toFixed(0)} degrees`;
  },
  'S brakes to a stop and stands half a second before it reverses': () => {
    const k = seat('sedan_puquio', 40); k.step(5); assert(k.d.speed > 9, 'the car moves'); k.key('KeyS', true); let n = 0; while (k.d.speed > .15 && n++ < 600) k.step();
    const z = k.d.p[2]; k.step(60); assert(Math.abs(k.d.p[2] - z) < .35, `rolled ${(z - k.d.p[2]).toFixed(2)} m back`); k.step(120); assert(k.d.speed < -1.5, 'S still reverses when it stays down');
  },
};
