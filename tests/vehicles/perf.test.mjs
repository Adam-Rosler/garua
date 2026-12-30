// What a busy street costs on the main thread. Prints numbers (medians, the machine may be shared); fails only when something is far off.
import { world, fine, ok } from './lib.mjs';
const med = a => a.slice().sort((x, y) => x - y)[a.length >> 1], p = (a, q) => a.slice().sort((x, y) => x - y)[Math.floor(a.length * q)], f = x => x.toFixed(2);
export const tests = {
  async street() {
    const W = await world(), V = W.V, ids = ['sedan_puquio', 'hatch_chasca', 'suv_apu', 'city_wawa', 'van_rutero', 'taxi_puquio', 'pickup_runa', 'moto_125', 'bus_costanero', 'minibus']; await V.preload(ids); const rail = [], sim = [];
    for (let i = 0; i < 45; i++) { const lane = i % 4, z = -260 + Math.floor(i / 4) * 24 + lane * 5, x = lane * 3.4 - 5; const v = V.spawn(ids[i % ids.length], [x, 0, z], 0, { mode: 'rail', seed: i }); v.headlights = 1; rail.push({ v, x, z, s: 9 + lane }); }
    for (let i = 0; i < 8; i++) { const v = V.spawn(ids[i], [24 + i * 5, 0, -120], 0, { mode: 'sim', seed: 70 + i, speed: 12 }); v.owner = {}; v.engineOn = true; v.headlights = 1; sim.push(v); }
    for (let i = 0; i < 40; i++) V.spawn(ids[i % 7], [-14 - (i & 1) * 3, 0, -120 + i * 6], 0, { mode: 'parked', seed: 200 + i });
    const A = [], B = [], C = []; const q = [0, 0, 0, 1]; await W.run(1); const fu = V.fixedUpdate.bind(V), up = V.update.bind(V); V.fixedUpdate = d => { const t = performance.now(); fu(d); A.push(performance.now() - t); }; V.update = d => { const t = performance.now(); up(d); B.push(performance.now() - t); };
    await W.run(10, t => { const t0 = performance.now(); for (const r of rail) { r.z += r.s / 60; if (r.z > 260) r.z -= 520; if (r.v.mode === 'rail') r.v.setRail([r.x, 0, r.z], q, [0, 0, r.s], 0); } C.push(performance.now() - t0); for (const v of sim) { v.ctrl.throttle = .4; v.ctrl.steer = Math.sin(t * .8) * .2; ok(fine(v), 'NaN'); } });
    const st = V.stat; ok(med(A) < 12, 'fixedUpdate ' + f(med(A)) + ' ms'); return `45 on rails, 8 driven, 40 parked: fixed tick ${f(med(A))} ms (90 % ${f(p(A, .9))}), setRail ${f(med(C))}, frame ${f(med(B))} ms (90 % ${f(p(B, .9))}); awake ${st.awake}`; },
};
