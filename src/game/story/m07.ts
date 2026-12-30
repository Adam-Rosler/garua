// 7 · Lavado completo — a black car that must not get a scratch, a valet with a girlfriend, and stones in the boot that are worth a cliff.
import { keepClear } from './stagecraft'; import { comeUp, walkUp } from './surface'; import type { MissionDef } from '../mission'; import type { Scr } from '../script'; import { T, ahead, d2, yawTo } from '../util'; import { page } from '../dressing'; import { BEACH, lunch, onBeach } from './jose';
const BLACK = [.012, .013, .015] as const;
const wash = (m: Scr) => { const d = m.p('wash'), y = m.yaw('wash') + Math.PI; const c = m.npc('chato', 'chato', m.at(d, y, .5, .8), y), r = m.npc('rolando', 'rolando', m.at(d, y, 1.1, 2.3), y + .5); return { d, y, c, r }; };
/** the last of the cars on the paved strip beside the coast road */
const suvAt = (m: Scr) => ({ pos: onBeach(m, 0, -2.4), yaw: BEACH.yaw });
const VALET = [15.8, 1] as const;
/** the lid of the crate with the drill cores (30.1 cm high): the sheet lies on it */ const LID = .306;
const suv = (m: Scr, at: { pos: ArrayLike<number>; yaw: number }) => m.vehicle('suv', 'suv_apu', at.pos as any, at.yaw, { paint: BLACK as any, plate: 'ZBT-001', seed: 71, dirt: .45, wear: .04 });
export const m07: MissionDef = {
  id: 'm07', n: 7, act: 2, title: T('Lavado completo', 'Full Wash'), brief: T('Cera, aspirado y una miradita a la maletera', 'Wax, vacuum and a little look in the boot'), who: 'teo', giver: 'chato', at: g => { const p = g.places.p('wash'), y = g.places.yaw('wash') + Math.PI; return ahead(p, y, 2.2, -.4); }, yaw: 0, need: ['m06'], when: [10.5, 14], whenText: T('el mediodía', 'around noon'), reward: 0, respect: 5, start: T('Hablar con Chato', 'Talk to Chato'),
  invite: { from: 'chato', text: T('Hermanito. Tu deuda te extraña. Ven al lavadero antes de la una, y ven con ganas de manejar.', 'Little brother. Your debt misses you. Come to the car wash before one, and come in a driving mood.'), after: 120 },
  async dress(s) { const w = wash(s); w.c.gaze(w.r.a); w.r.gaze(w.c.a); },
  stages: [
    { id: 'deuda', async run(m) {
      const w = wash(m), at = ahead(w.d, w.y, 2.4, .6), g = m.g; if (m.resumed) await m.place(m.at(w.d, w.y, 5, 1), w.y + Math.PI); m.weather('clear', 30); m.music('calm', .45); const fl = g.garage.byId('flaca'); if (fl) { const k = g.places.at('wash_kerb'); await g.garage.bring('flaca', k.p, k.yaw, () => m.f.alive); }
      await m.converse('m07_debt', [w.c, m.me, w.r], { wide: true, before: async s => { await s.walkMe(m.at(at, 0, 0), yawTo(at, w.c.pos), 4); w.c.gaze(m.me); w.r.gaze(m.me); } }); m.goal('Ve a la playa, en la Costa Verde', 'Go to the beach on the Costa Verde'); m.hour(Math.max(12.4, Math.min(13.2, g.clock.hour)));
      await m.goTo(onBeach(m, ...VALET), { r: 14, by: 'any', stop: true, label: T('Playa', 'Beach') });
    } },
    { id: 'valet', async run(m) {
      const g = m.g, V = { p: onBeach(m, ...VALET), yaw: BEACH.yaw + Math.PI / 2 }, v = m.npc('valet', 'valet', V.p, V.yaw, { gaze: true }); if (m.resumed) await m.place(ahead(V.p, V.yaw, 6), V.yaw + Math.PI); const car = suv(m, suvAt(m)); car.locked = true; m.vehicle('guest0', 'hatch_chasca', onBeach(m, 12, -2.4), BEACH.yaw, { mode: 'parked', seed: 12, locked: true }); m.vehicle('guest1', 'old_sedan', onBeach(m, 19.5, -2.4), BEACH.yaw, { mode: 'parked', seed: 31, locked: true }); m.prop('ph:hand_truck', m.at(V.p, V.yaw, -1, 1.6), 1); const table = lunch(m); m.music('calm', .5); if (m.car) await m.getOut(T('Baja y habla con el valet', 'Get out and talk to the valet'));
      await m.talk(v, T('Hablar con el valet', 'Talk to the valet'), { goal: T('Convence al valet', 'Win over the valet') }); const both = [v, m.me]; // Seen from down the coast, with the black car behind them and the pier behind the lens.
      await m.converse('m07_valet', both, { side: 1, before: async s => { const q = m.at(V.p, V.yaw, 1.4); await s.walkMe(q, yawTo(q, v.pos), 3); } });
      const k = await m.choice(T('«¿Su ticket, señor?»', '“Your ticket, sir?”'), [{ es: 'Encanto', en: 'Charm', mood: 'funny' }, { es: 'Mentira con autoridad', en: 'A lie with authority', mood: 'tense' }], { who: 'Teo', fallback: 0, label: 'm07_valet' }); await m.converse(k === 0 ? 'm07_valet_charm' : 'm07_valet_bluff', both, { side: 1 }); m.vars.valet = k === 0 ? 'charm' : 'bluff'; if (k === 0) g.flags.owesFlight = true; car.locked = false; void v.goTo(m.at(V.p, V.yaw, -6, 3)); m.sfx('keys', car.pos); car.indicators = 2; g.after(1.2, () => { car.indicators = 0; });
      // Whose major, whose geologist, whose tower: Teo gets a look at the bill.
      await table?.play(); m.music('calm', .5);
      await m.getIn(car, 0, T('La camioneta negra del fondo', 'The black car at the back'));
    } },
    { id: 'volante', nosave: true, async run(m) {
      const g = m.g;
      // On a retry, stream the beach before the car is put there.
      if (m.resumed) {
        const at = suvAt(m);
        await m.place(ahead(at.pos, at.yaw, 0, 2), at.yaw);
      }
      const car = suv(m, suvAt(m));
      if (m.resumed) { car.locked = false; await m.takeWheel(car); }
      m.music('tension', .5); m.failIf(() => car.wreck, T('Esto ya no se arregla con cera.', 'Wax will not fix this.')); const L = g.dialog.ids('m07_driving'); let n = 0;
      const st = m.delicate(car, { name: T('Pintura de Zubiate', 'Zubiate’s paintwork'), soft: 99, crash: 2.1, onHit: l => { n++; m.bark('m07_scratch', 5); void l; }, onZero: T('Un rasguño más y es otro color. Chato no lo acepta.', 'One more scratch and it is a different colour. Chato will not take it.') }); m.vars.paint = 100; m.f.defer(() => { m.vars.paint = Math.round(st.v * 100); });
      const goal = m.p('wash_kerb'); m.goal('Lleva la camioneta al lavadero sin un rasguño', 'Take the car to the car wash without a scratch'); m.side('call', async s => { await s.until(() => m.speed > 5, 'rolls'); await s.wait(6); await s.ride(L[0], car); await s.ride(L[1], car); await s.ride(L[2], car); await s.wait(8); await s.ride(L[3], car); await s.ride(L[4], car); });
      // The pavement at the car wash empties while he is still on the way there.
      m.side('kerb', async s => { await s.until(() => d2(m.pos, goal) < 110, 'near the car wash'); keepClear(m, goal, 6.5); });
      const wash = { car, r: 9, stop: true, label: T('Car Wash El Chato', 'El Chato’s car wash') }, far = (s: Scr) => s.until(() => d2(m.pos, suvAt(m).pos) > 420 && m.car === car, 'far');
      // Arriving counts only once the pickup is gone: whoever stops here with it behind them has to lose it and come back.
      await m.any(async s => { await s.goTo(goal, wash); await far(s); }, far);
      const b = m.road(ahead(car.pos, car.yaw ?? 0, -70), car.yaw); const t = (m.ctx.traffic?.spawnOnRoad?.('pickup_runa', car.pos, { minRoad: 70, maxRoad: 170, hidden: true, paint: [.05, .05, .055] } as any) ?? m.vehicle('tail', 'pickup_runa', b.pos, b.yaw, { paint: [.05, .05, .055], plate: 'F2R-318' })); m.cars.set('tail', t); m.npc('t1', 'guard1', b.pos, 0).sitIn(t, 0); m.drive(t, { chase: car, tactic: 'follow', style: 'hurry' }); m.music('chase', .7); await m.shake([t], { dist: 140, secs: 4, goal: T('Alguien te sigue. Piérdelo antes de llegar', 'Somebody is following you. Lose him before you arrive') }); m.halt(t); m.cars.delete('tail'); g.later.push(t); m.music('tension', .4); m.goal('Lleva la camioneta al lavadero sin un rasguño', 'Take the car to the car wash without a scratch'); await m.goTo(goal, wash);
      m.vars.paint = Math.round(st.v * 100); m.vars.hits = n;
    } },
    { id: 'maletera', async run(m) {
      const g = m.g, w = wash(m), k = m.g.places.at('wash_kerb'), car = suv(m, { pos: k.p, yaw: k.yaw }); if (m.resumed) await m.place(m.at(w.d, w.y, 3, 1), w.y + Math.PI); m.music('tension', .3); if (m.car) await m.getOut(T('Baja', 'Get out')); const y = car.yaw ?? 0, back = -((car.spec?.dims?.[2] ?? 4.8) / 2 + .9), b = m.at(car.pos, y, back); m.prop('ph:crate_equipment', m.at(car.pos, y, back + .1, .2), y + .2, { own: true }); const label = m.at(car.pos, y, back + .1, .2); m.sheet([label[0], label[1] + LID, label[2]], y + Math.PI + .2, .34, .2, page(['PARQUE DEL AMOR', 'Prof. 22 m', 'Saturación 81 %', 'G. FARALLÓN · GEOTECNIA'], { size: .15 }), { pitch: -Math.PI / 2, res: 900, dist: 16 });
      const c0 = m.at(b, y, -.6, 1.05), r0 = m.at(b, y, -.6, -1.05), me = m.at(b, y, -1.6, 0); /* the boot is open to the pavement: nobody walks through the three of them */ keepClear(m, me, 5); await m.goTo(me, { r: 3.4, by: 'foot', goal: T('Abre la maletera', 'Open the boot'), route: false }); m.sfx('hood', car.pos);
      await m.converse('m07_boot', [w.c, m.me, w.r], { wide: true, before: async s => { /* the car may stand any way round: nobody walks through another */ const go = comeUp([w.c.pos, w.r.pos], [c0, r0], me, m.me.pos); await Promise.all([walkUp(s, w.c, go[0], yawTo(go[0].to, me)), walkUp(s, w.r, go[1], yawTo(go[1].to, me)), s.walkMe(me, yawTo(me, b), 4)]); /* over their shoulders, the right way up */ s.shot({ from: ahead(b, y, -.62, .1, 1.35), to: ahead(b, y, -.4, .12, 1.1), look: [label[0], label[1] + LID, label[2]], fov: 27, dur: 4, clear: false, aperture: .5 }); await s.wait(2.4); } }); g.flags.sample81 = true; m.vars.stats = [{ label: T('Pintura', 'Paintwork'), value: `${m.vars.paint ?? 100} %` }]; if ((m.vars.paint ?? 100) >= 97) { m.vars.bonus = 150; m.toast('Ni un rayón. Chato suelta S/ 150 y una lágrima.', 'Not a scratch. Chato lets go of S/ 150 and one tear.', { kind: 'good' }); } const s = m.cars.get('suv'); if (s) g.later.push(s);
    } },
  ],
  after(g) { g.phone.later('chato', T('Hermanito. Lo que te conté. No duermo. Bueno, sí duermo, pero mal.', 'Little brother. About what I told you. I can’t sleep. Well, I do sleep, but badly.'), 260); g.phone.chat('chato_oferta', 600); g.phone.chat('maca_auto', 1500); },
};
