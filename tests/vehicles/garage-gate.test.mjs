// The garage entry of the shopping terraces (ramp "INGRESO" on Malecón de la Reserva) ends at a closed gate until the way in is built.
// Before 29 Dec 2026 nothing stood there: whoever drove down fell under the city. Real collision of the ground tile and of the landmark, real cars.
import fs from 'node:fs'; import path from 'node:path';
import { world, root, fine, ok } from './lib.mjs';
import { load } from '../world/lib.mjs';

const [{ parseGBin, maybeGunzip }] = await load('src/core/gbin.ts');
const bin = async f => { const b = fs.readFileSync(path.join(root, 'public/data', f)); return parseGBin(await maybeGunzip(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength))); };
const L = JSON.parse(fs.readFileSync(path.join(root, 'public/data/landmarks.json'), 'utf8')).landmarks.find(l => l.id === 'farallon_plaza');
/** middle of the ramp from the street down to the gate (x, z), and the point behind the gate (data_src/trace/salazar.json, surface 105) */
const RAMP = [[-37.5, 1210.3], [-41.5, 1209.4], [-45, 1206.9], [-47.3, 1203.9], [-48.6, 1201.6]], BEHIND = [-51.4, 1199.4];

let one = null;
async function place() {
  if (one) return one;
  const W = await world({ floor: false }), P = W.P;
  for (const [tx, tz] of [[-1, 9]]) {
    const { meta: m, arr: a } = await bin(`ground/${tx}_${tz}.gbin`), n = a.pos.length / 4, pos = new Float32Array(n * 3), idx = [];
    for (let i = 0; i < n; i++) { pos[i * 3] = a.pos[i * 4] * m.qxz; pos[i * 3 + 1] = m.y0 + a.pos[i * 4 + 1] * m.qy; pos[i * 3 + 2] = a.pos[i * 4 + 2] * m.qxz; }
    for (const g of m.groups) if (g.surface < 40) for (let k = g.start; k < g.start + g.count; k++) idx.push(a.idx[k]);
    P.addMesh(pos, new Uint32Array(idx), { origin: [tx * 128, 0, tz * 128], sync: true });
  }
  const top = (x, z) => P.raycast([x, 200, z], [0, -1, 0], 300, W.LAYER.world)?.point[1] ?? NaN, street = new Map();
  const { arr: a } = await bin('stream/lm/farallon_plaza_w.gbin'), c = Math.cos(L.yaw), s = Math.sin(L.yaw), pos = new Float32Array(a.pos.length);
  for (let i = 0; i < pos.length; i += 3) { const x = a.pos[i], z = a.pos[i + 2]; pos[i] = x * c + z * s; pos[i + 1] = a.pos[i + 1]; pos[i + 2] = -x * s + z * c; }
  P.addMesh(pos, new Uint32Array(a.idx), { origin: L.pos, sync: true });
  // what the game asks its world for: the height of the terrain, here the street above
  W.ctx.world = { groundY: (x, z) => { const k = x.toFixed(1) + z.toFixed(1); if (!street.has(k)) street.set(k, top(x, z)); return street.get(k); }, floorY: (x, y, z) => P.raycast([x, y, z], [0, -1, 0], 60, W.LAYER.world)?.point[1] ?? NaN, ready: () => true, surface: () => W.PS.asphalt };
  await W.run(.1);
  const floor = (x, z, y = 74.4) => P.raycast([x, y, z], [0, -1, 0], 60, W.LAYER.world)?.point[1] ?? NaN;
  return one = { W, P, floor };
}
const yawTo = (a, b) => Math.atan2(b[0] - a[0], b[1] - a[1]), dist = (v, p) => Math.hypot(v.pos[0] - p[0], v.pos[2] - p[1]);
/** steers along the middle of the ramp */
function steer(v, path, gas) {
  let k = 0, best = 1e9; for (let i = 0; i < path.length; i++) { const d = dist(v, path[i]); if (d < best) { best = d; k = i; } }
  const p = path[Math.min(path.length - 1, k + 1)], want = yawTo([v.pos[0], v.pos[2]], p); let e = want - v.yaw; e = Math.atan2(Math.sin(e), Math.cos(e));
  v.ctrl.steer = Math.max(-1, Math.min(1, -e * 2)); v.ctrl.throttle = gas;
}
/** the car is on the ramp or the street, never under it */
const held = (v, floor, what) => { ok(fine(v), what + ': NaN'); ok(v.pos[1] > 70.3, `${what}: below the ramp at ${v.pos.map(q => q.toFixed(1))}`); ok(dist(v, BEHIND) > 1.5 && (dist(v, RAMP[4]) > 3 || v.pos[1] < 72.6), `${what}: went through the opening and was lifted onto the street at ${v.pos.map(q => q.toFixed(1))}`); };

export const tests = {
  async 'the ramp has a floor down to the gate, and the gate is shut over its whole width'() {
    const { W, P, floor } = await place(); let y = 99;
    for (let k = 0; k < RAMP.length - 1; k++) for (let t = 0; t < 1; t += .1) { const h = floor(RAMP[k][0] + (RAMP[k + 1][0] - RAMP[k][0]) * t, RAMP[k][1] + (RAMP[k + 1][1] - RAMP[k][1]) * t); ok(Number.isFinite(h) && h < y + .3, `no floor on the ramp at ${k + t}`); y = h; }
    const d = [BEHIND[0] - RAMP[4][0], BEHIND[1] - RAMP[4][1]], l = Math.hypot(...d), n = [-d[1] / l, d[0] / l]; let free = 0;
    for (let s = -1.55; s <= 1.56; s += .1) for (let h = .15; h < 2.4; h += .25) if (!P.raycast([RAMP[4][0] + n[0] * s, y + h, RAMP[4][1] + n[1] * s], [d[0] / l, 0, d[1] / l], 3.4, W.LAYER.world)) free++;
    ok(!free, `${free} rays pass the gate`);
  },
  async 'cars and a van at speed do not pass the gate'() {
    const { W, floor } = await place(), out = [];
    for (const [id, kmh] of [['sedan_puquio', 60], ['sedan_puquio', 110], ['suv_apu', 110], ['van_rutero', 80]]) {
      const a = RAMP[2], v = await W.spawn(id, [a[0], floor(...a) + .15, a[1]], yawTo(a, RAMP[4]), { mode: 'sim', speed: kmh / 3.6, seed: 5 }); v.engineOn = true; v.owner = {};
      await W.run(4, () => { steer(v, RAMP, 1); held(v, floor, `${id} at ${kmh} km/h`); });
      ok(dist(v, RAMP[4]) < 9, `${id} at ${kmh} km/h is not at the gate`); out.push(`${id} ${kmh} km/h stops ${dist(v, BEHIND).toFixed(1)} m before the garage`); W.clear();
    }
    return '\n' + out.join('\n');
  },
  // the ramp climbs 23 %: in reverse a car needs full throttle
  async 'a car can drive down, stop, back out again and turn its wheels on the ramp without falling'() {
    const { W, floor } = await place(), a = RAMP[1], v = await W.spawn('sedan_puquio', [a[0], floor(...a) + .15, a[1]], yawTo(a, RAMP[2]), { mode: 'sim', seed: 5 }); v.engineOn = true; v.owner = {};
    await W.run(6, () => { steer(v, RAMP, v.speed > 3 ? -.2 : .5); held(v, floor, 'down'); }); const low = v.pos[1], near = dist(v, RAMP[4]);
    for (let k = 0; k < 6; k++) await W.run(1.4, () => { v.ctrl.throttle = k % 2 ? 1 : -1; v.ctrl.steer = k % 2 ? 1 : -1; held(v, floor, 'turning'); });
    const back = [...RAMP].reverse(); await W.run(20, () => { let k = 0, best = 1e9; back.forEach((p, i) => { const d = dist(v, p); if (d < best) { best = d; k = i; } }); const p = back[Math.min(4, k + 1)]; let e = yawTo(p, [v.pos[0], v.pos[2]]) - v.yaw; e = Math.atan2(Math.sin(e), Math.cos(e)); v.ctrl.steer = Math.max(-1, Math.min(1, e * 2)); v.ctrl.throttle = v.speed < -2.5 ? -.3 : -1; held(v, floor, 'backing out'); return dist(v, back[4]) > 2.5; });
    ok(near < 7, `came only within ${near.toFixed(1)} m of the gate`); ok(v.pos[1] > low + 1, `did not come up again: ${low.toFixed(2)} to ${v.pos[1].toFixed(2)}`); const s = `lowest ${low.toFixed(1)}, back up at ${v.pos[1].toFixed(1)}`; W.clear(); return s;
  },
  async 'a car saved under the city comes back up'() {
    const { W } = await place(), g = W.ctx.world.groundY(...BEHIND);
    for (const y of [68, 40]) { const v = await W.spawn('sedan_puquio', [BEHIND[0], y, BEHIND[1]], 0, { mode: 'sim', seed: 5 }); await W.run(3); ok(v.pos[1] > g - .6, `from ${y} it is at ${v.pos[1].toFixed(1)}, street ${g.toFixed(1)}`); W.clear(); }
  },
  async 'no lane of the street network leads onto the ramp'() {
    const { arr: a } = await bin('net/roads.gbin'); let n = 0;
    for (let i = 0; i < a.pt.length; i += 3) for (const p of RAMP.slice(1)) if (Math.hypot(a.pt[i] - p[0], a.pt[i + 2] - p[1]) < 2) { n++; break; }
    ok(!n, `${n} lane points on the ramp`);
  },
};
