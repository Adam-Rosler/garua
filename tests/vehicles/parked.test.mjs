// Parked cars: slots of the photo, the whole city from public/data/net, taking and leaving cars.
import { world, fine, ok, near } from './lib.mjs';
const sleep = ms => new Promise(r => setTimeout(r, ms)); const r = (x, k = 100) => Math.round(x * k) / k;
const table = L => ({ pos: L.flatMap(s => [s.x, 0, s.z]), yaw: L.map(s => s.yaw), len: L.map(s => s.len ?? 5.2), w: L.map(() => 2.1), type: L.map(() => 0), day: L.map(s => s.p ?? 255), night: L.map(s => s.p ?? 255), cls: L.map(s => s.cls ?? 0), col: L.flatMap(s => s.col ?? [128, 128, 128]), clen: L.map(s => s.l ?? 0) });
export const tests = {
  async loading() {
    const W = await world({ floor: false }), K = W.V.parking;
    await K.init();
    ok(K.slots > 0, 'missing city parking table');
    const p = Array.from(K.pos.slice(0, 3)), yaw = K.yaw[0];
    K.use(table([]));
    const v = await W.spawn('sedan_puquio', p, yaw, { mode: 'parked' });
    K.occupy(0, v);
    ok(K.occupied(0), 'a car already there must block a second driver before loading');
    ok(!K.occupied(1));
    await K.init();
    ok(!v.removed && K.take(0) === v, 'initialising the table should preserve the parked car');
    K.vacate(0);
    ok(!K.occupied(0));
  },
  async reserved() {
    const W = await world(), K = W.V.parking;
    K.use(table([{x: 0, z: 0, yaw: 0}, {x: 0, z: 6.5, yaw: 0}]));
    W.ctx.nav = { parking: { n: 2, reserved: i => i === 0 } };
    ok(!K.occupied(0) && K.occupied(1), 'leave a reserved bay empty for its arriving driver');
    await W.run(.5);
    ok(!K.occupied(0) && K.occupied(1), 'streaming the block must preserve the reservation');
  },
  /** what the aerial photo shows stands there: class, colour, exact pose */
  async photo() { const W = await world(), K = W.V.parking; const L = [{ x: 10, z: 0, yaw: .3, cls: 1, l: 4.45, col: [250, 250, 248] }, { x: 10, z: 7, yaw: .31, cls: 1, l: 3.5, col: [190, 40, 50] }, { x: 10, z: 14, yaw: -2.8, cls: 2, l: 4.5, col: [40, 45, 52] }, { x: 10, z: 21, yaw: .3, cls: 8, l: 7.2, col: [230, 230, 230] }, { x: 10, z: 30, yaw: .3, cls: 9, l: 2, col: [30, 30, 30] }, { x: 10, z: 40, yaw: .3, cls: 5, l: 4.4, col: [225, 170, 30] }]; K.use(table(L)); const want = [/^(sedan|ev|old|hatch)/, /^(city|hatch)/, /^(suv|pickup)/, /^truck/, /^moto/, /^taxi/]; const out = []; for (let i = 0; i < L.length; i++) { const v = K.take(i); ok(v, 'slot ' + i + ' empty'); await W.V.preload([v.vid]); await W.run(.3); ok(want[i].test(v.vid), i + ': ' + v.vid); near(v.pos[0], L[i].x, .012, 'x' + i); near(v.pos[2], L[i].z, .012, 'z' + i); const d = Math.atan2(Math.sin(v.yaw - L[i].yaw), Math.cos(v.yaw - L[i].yaw)); near(d, 0, .02, 'yaw' + i); out.push(v.vid + ' ' + v.style.name); } ok(/lanc/.test(out[0]), out[0]); ok(/ají|Vino/.test(out[1]), out[1]); ok(/oche|gris|Gris/.test(out[2]), out[2]); return out.join(', '); },
  /** a ride through the real city: how many stand there, what it costs, the same car again after coming back */
  async city() { const W = await world({ floor: false }), V = W.V, K = V.parking; await K.init(); if (!K.slots) return 'no parking data'; for (let i = 0; i < 40 && K.slots === 0; i++) await sleep(50); const c = W.ctx.view.pos, P = K.pos; /* densest corner of the city */ let best = 0, at = 0; for (let i = 0; i < K.slots; i += 97) { const n = K.near([P[i * 3], 0, P[i * 3 + 2]], 120).length; if (n > best) { best = n; at = i; } } const x0 = P[at * 3], y0 = P[at * 3 + 1], z0 = P[at * 3 + 2]; c[0] = x0 - 400; c[1] = y0 + 2; c[2] = z0; const ids = ['sedan_puquio', 'hatch_chasca', 'suv_apu', 'city_wawa', 'pickup_runa', 'old_sedan']; await V.preload(ids); let worst = 0, sum = 0, n = 0, most = 0, real = 0; const seen = new Map(); const go = async k => { for (let i = 0; i < 480; i++) { c[0] += k * 800 / 480; const t = performance.now(); K.update(1 / 60, new Map()); const d = performance.now() - t; worst = Math.max(worst, d); sum += d; n++; most = Math.max(most, K.drawn); real = Math.max(real, K.live); if (i % 60 === 30) { for (const s of K.near(c, 60)) { const q = K.load(s); const w = q ? q.id + q.plate : '-'; if (k > 0) seen.set(s, w); else if (seen.has(s)) ok(seen.get(s) === w, 'slot ' + s + ' changed from ' + seen.get(s) + ' to ' + w); } await null; } } }; await go(1); await go(-1); ok(most > 50, 'only ' + most + ' drawn'); return `${K.slots} slots, up to ${most} drawn and ${real} real at once, ${r(sum / n, 1e3)} ms average, worst ${r(worst)} ms, ${seen.size} slots looked at twice`; },
  /** steal one, leave it elsewhere, save, load */
  async take() { const W = await world(), V = W.V, K = V.parking; K.use(table([{ x: 0, z: 0, yaw: 0, cls: 1, l: 4.4 }, { x: 0, z: 6.5, yaw: 0, cls: 1, l: 4.4 }, { x: 0, z: 13, yaw: 0, p: 0 }])); await V.preload(['sedan_puquio', 'hatch_chasca', 'city_wawa', 'ev_qori', 'old_sedan', 'sports_relampago', 'pickup_runa']); ok(K.occupied(0) && !K.occupied(2), 'occupancy'); const v = V.nearest([2, 0, 0], 4); ok(v && v.slot === 0, 'nearest finds the slot'); await W.run(.5); ok(v.mode === 'parked' && v.asleep !== undefined, v.mode); const what = v.vid, plate = v.plate; v.locked = false; v.toSim(); v.owner = {}; v.engineOn = true; await W.run(6, () => { v.ctrl.throttle = -.8; v.ctrl.steer = .25; ok(fine(v), 'NaN'); }); ok(Math.hypot(v.pos[0], v.pos[2]) > 8, 'drove ' + v.pos); v.owner = null; v.ctrl.throttle = 0; v.ctrl.steer = 0; v.park(); await W.run(1); for (let i = 0; i < 4; i++) K.update(1, new Map()); ok(!K.occupied(0), 'slot still taken'); ok(K.load(1) && K.load(1).plate !== plate, 'the neighbour changed'); const s = JSON.parse(JSON.stringify(V.save())); ok(s.cars.length === 1 && s.parking.gone.length === 1, JSON.stringify(s).slice(0, 200)); W.clear(); K.gone.clear(); V.load(s); await W.run(1); await sleep(50); await W.run(1); const u = [...V.all].find(q => q.plate === plate); ok(u && u.vid === what, 'car is gone after loading'); near(u.pos[2], v.pos[2], .05, 'z'); ok(!K.occupied(0), 'slot filled again after loading'); return `${what} ${plate} went to ${v.pos.map(x => r(x, 10))}`; },
};
