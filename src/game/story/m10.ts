// 10 · La ingeniera — a pyramid that echoes, a civil engineer who walks fast with conviction, and a dark red light.
import type { MissionDef } from '../mission'; import type { Scr } from '../script'; import type { P3 } from '../types'; import { T, ahead, d2, yawTo } from '../util'; import { Stealth } from '../stealth'; import { siteBoard, board, carried } from './stagecraft'; import * as S from './sets';
const BLACK = [.012, .013, .015];
/** the path over the pyramid: from the upright adobes up, across the platform and down to the nursery */
function way(m: Scr): P3[] { const a = S.row(m.g, 'huaca', /^a\d+$/), b = S.row(m.g, 'huaca', /^b\d+$/); if (a.length > 30 && b.length > 20) return [...a.slice(7, 30), ...b]; const p = m.p('huaca_adobes'), q = m.p('huaca_exit'); return Array.from({ length: 12 }, (_, i) => { const k = i / 11; return m.at([p[0] + (q[0] - p[0]) * k - Math.sin(k * Math.PI) * 55, 92, p[2] + (q[2] - p[2]) * k], 0, 0); }); }
// Both marks belong on the narrow visitor ramp. A lateral step of 1.5 m
// goes through its side wall to the ground *under* the next terrace.
function seat(m: Scr) {
  const a = m.g.places.at('huaca_adobes'), yaw = yawTo(a.p, way(m)[1]);
  const mark = (f: number, r: number) => {
    const p = ahead(a.p, yaw, f, r);
    const y = m.at(p, yaw, 0)[1];
    if (Math.abs(y - p[1]) < .5) p[1] = y;
    return p;
  };
  return { p: mark(.78, .12), approach: mark(-.82, -.12), yaw };
}
function engineer(m: Scr, at?: P3) { const s = seat(m); return m.npc('noemi', 'noemi', at ?? s.p, s.yaw + Math.PI, { vital: T('Sin Noemí no hay caso. Y además era simpática.', 'Without Noemí there is no case. And she was nice, too.') }); }
/** The lanterns of the night visit, the only light on the faces up here: on the two rail posts beside the ramp, or, where
 *  the path runs along the terrace without a rail, on the adobe step beside it, one level with each of the two. */
function lanterns(m: Scr) {
  const a = m.g.places.at('huaca_adobes');
  if (d2(a.p, [-534.69, 0, -1177.2]) < 3) { carried(m, 'lantern', [-535.83, 96.71, -1178.31], .4); carried(m, 'lantern', [-535.71, 96.98, -1175.97], 2.3); return; }
  const s = seat(m), mid = ahead(s.approach, s.yaw, .8), step = (f: number, side: number): P3 | null => { for (let r = .7; r < 2.4; r += .1) { const p = m.at(mid, s.yaw, f, side * r), up = p[1] - mid[1]; if (up > .15 && up < 1.4) return m.at(mid, s.yaw, f, side * (r + .15)); } return null; };
  [-1.1, 1.1].forEach((f, i) => carried(m, 'lantern', step(f, 1) ?? step(f, -1) ?? m.at(mid, s.yaw, f, .8), i ? 2.3 : .4, 1.6));
}
/** cars at the fence with everything switched on, men with torches between the terraces */
function hunters(m: Scr, W: P3[]) {
  const k = m.g.places.at('huaca_door'), out = m.at(k.p, k.yaw + Math.PI / 2, 13, 2); const cars = [0, 1].map(i => { const v = m.vehicle('fence' + i, 'suv_apu', m.at(out, 0, i * 6.4 - 3, 0), -1.75 + i * .22, { mode: 'parked', paint: BLACK, plate: `F7K-40${i}`, locked: true, seed: 80 + i }); (v as any).headlights = 2; v.engineOn = true; return v; });
  const zub = m.npc('zubiate', 'zubiate', m.at(out, -1.7, 4.5, .4), -1.7); zub.a.play({ clip: 'm_idle_neutral_07', loop: true }); const n = W.length, on = (f: number) => W[Math.min(n - 1, Math.round(f * (n - 1)))], side = (f: number, r: number): P3 => { const i = Math.min(n - 2, Math.round(f * (n - 1))); return m.at(W[i], yawTo(W[i], W[i + 1]), 0, r); };
  const L: [string, string, number, P3[]][] = [['h1', 'guard1', .24, [side(.17, 1), side(.27, -1), side(.27, 7), side(.17, 8)]], ['h2', 'guard2', .47, [side(.42, 8), side(.42, .5), side(.51, .5), side(.51, 9)]], ['h3', 'extra1', .68, [side(.63, -.5), side(.72, .5), side(.72, -9), side(.63, -8)]], ['h4', 'extra2', .86, [side(.82, 9), side(.82, 0), side(.9, 0), side(.9, 10)]]];
  return { cars, zub, men: L.map(([key, id, f, P], i) => ({ b: m.npc(key, id, on(f), i, { model: i > 1 ? 'm_security_01' : undefined, sex: 'm', seed: 7460 + i } as any), patrol: P, torch: true, rest: 2.6 + i * .5, range: 15.5, cone: .7 })) };
}
export const m10: MissionDef = {
  id: 'm10', n: 10, act: 2, title: T('La ingeniera', 'The Engineer'), brief: T('Donde los ladrillos parecen libros', 'Where the bricks look like books'), who: 'maca', giver: 'noemi', at: g => g.places.p('huaca_door'), yaw: -1.6, need: ['m09'], when: [19, 24], whenText: T('la noche, en el último turno', 'the night, on the last shift'), reward: 0, respect: 6, start: T('Entrar a la huaca', 'Enter the huaca'),
  invite: { from: 'teo', text: T('Huaca Pucllana, calle General Borgoño. Entra por el museo, de noche. Lo busqué yo, para que no digas que no ayudo.', 'Huaca Pucllana, General Borgoño street. Go in by the museum, at night. I looked it up myself, so you can’t say I don’t help.'), after: 40 },
  stages: [
    { id: 'adobes', async run(m) {
      lanterns(m);
      const g = m.g, d = g.places.at('huaca_door'), s = seat(m); if (m.resumed) await m.place(d.p, d.yaw); m.weather('haze', 50); m.music('night', .5); const n = engineer(m); await m.cab('huaca_kerb'); m.prop('ph:clipboard', m.at(s.p, s.yaw, .1, .55), .5, { own: true, solid: false }); m.prop('ph:lantern_brass', m.at(s.p, s.yaw, .3, -.7), 0, { own: true, solid: false }); n.a.play({ clip: 'f_documents_check', loop: true, upper: true });
      const g1 = S.row(g, 'huaca', /^g\d+$/), a0 = S.row(g, 'huaca', /^a\d+$/).slice(0, 7); m.goal('Busca a Noemí Arrieta entre los adobes', 'Look for Noemí Arrieta among the adobe walls'); const at = s.approach; if (g1.length > 12) await m.trail([g1[8], g1[15]], { goal: T('Sigue el camino de los visitantes', 'Follow the visitors’ path'), plain: true }); await m.goTo(at, { r: 3.6, by: 'foot', h: 5, goal: T('Habla con la mujer de la linterna', 'Talk to the woman with the lantern'), icon: 'objective' }); void a0;
      await m.converse('m10_noemi', [n, m.me], { wide: true, before: async q => {
        // Resolve the slope once the player has brought the ramp into view.
        const here = seat(m);
        n.stop();
        n.put(here.p, here.yaw + Math.PI);
        n.a.stop?.(undefined, .4); n.gaze(m.me); void n.turnTo(here.approach);
        await q.walkMe(here.approach, yawTo(here.approach, n.pos), 4);
      } });
    } },
    { id: 'escolta', async run(m) {
      lanterns(m);
      const g = m.g, W = way(m), n = engineer(m), s = seat(m); if (m.resumed) { await m.place(s.approach, s.yaw); n.put(s.p, s.yaw + Math.PI); } m.weather('haze', 5); await m.cab('huaca_kerb'); const H = hunters(m, W); m.music('tension', .6); const exit = m.p('huaca_exit'), nur = m.at(exit, yawTo(W[W.length - 2], exit) + Math.PI / 2, 1.6); board(m, nur, yawTo(nur, W[W.length - 3]), 1.1, .7, siteBoard('CUIDADO: LLAMAS', 'Escupen sin previo aviso.'), 1.1);
      await m.scene('m10_lights', async q => { const L = g.dialog.ids('m10_lights'), far = H.cars[0].pos; m.sfx('cardoor_close', far); m.sfx('cardoor_close', far, { delay: .5 }); q.shot({ from: ahead(m.pos, yawTo(m.pos, far) + Math.PI, 3.2, .9, 2), to: ahead(m.pos, yawTo(m.pos, far) + Math.PI, 2.5, .9, 1.9), look: [far[0], far[1] + 2.5, far[2]], fov: 34, dur: 5, clear: false }); n.gaze(H.cars[0]); m.me.lookAt = [far[0], far[1] + 1, far[2]]; await q.wait(.8); await q.say(L[0]); q.cine.cover([n.a, m.me], {}); await q.say(L[1]); await q.say(L[2]); });
      m.crew(n, { dist: 1.5, run: true }); let hunt: any = null; const men = H.men; m.side('eyes', async q => { new Stealth(q, men, { crew: [n], time: 2, seen: w => { g.hud.toast(T('¡Las vieron! Corre hacia el vivero', 'They saw you! Run for the nursery'), { kind: 'bad' }); m.sfx('whistle_police', w.b.pos); m.music('chase', .85); hunt = m.hunt(men.map(x => x.b), { lose: 34, text: T('Los hombres de Farallón las encerraron en la huaca.', 'Farallón’s men trapped you at the huaca.') }); m.vars.seen = true; } }); await q.until(() => false, 'eyes'); });
      const L = g.dialog.ids('m10_escort'), P = [W[Math.floor(W.length * .16)], W[Math.floor(W.length * .38)], W[Math.floor(W.length * .58)], W[Math.floor(W.length * .78)], exit]; for (let i = 0; i < P.length; i++) { await m.goTo(P[i], { r: i < 4 ? 5 : 3, by: 'foot', h: 6, with: [n], goal: i < 2 ? T('Cruza la pirámide con Noemí sin que las vean', 'Cross the pyramid with Noemí, unseen') : T('Baja al vivero', 'Go down to the nursery'), route: false }); if (i === 0) m.talkOver(L[0]); if (i === 1) m.talkOver(L[1], { fx: 'mega' as any }); if (i === 2) m.talkOver(L[2]); if (hunt?.left === 0) hunt = null; }
      hunt?.stop?.(); m.sfx('foot_soil', exit); g.hud.toast(T('Algo grande respira en la oscuridad. Mejor no saludar.', 'Something large is breathing in the dark. Better not say hello.'), { icon: 'question' });
    } },
    { id: 'fuga', nosave: true, async run(m) {
      const g = m.g, cab = await m.cab('huaca_kerb'), n = engineer(m, m.p('huaca_exit')); if (m.resumed) { const e = m.p('huaca_exit'); await m.place(e, yawTo(e, cab.pos)); n.put(m.at(e, 0, 1, 1)); } m.crew(n, { front: true }); m.music('chase', .8); await m.getIn(cab, 0, T('¡Al taxi!', 'To the cab!')); await m.until(() => n.a.seat?.v === cab || d2(n.pos, cab.pos) > 60, 'noemi in'); if (n.a.seat?.v !== cab) n.sitIn(cab, m.guest(cab, true));
      const C = [0, 1].map(i => { const q = m.road(ahead(cab.pos, cab.yaw ?? 0, -46 - i * 14), cab.yaw), v = (m.ctx.traffic?.spawnOnRoad?.('suv_apu', cab.pos, { minRoad: 45 + i * 40, maxRoad: 130 + i * 50, hidden: true, paint: BLACK, seed: 90 + i } as any) ?? m.vehicle('sq' + i, 'suv_apu', q.pos, q.yaw, { paint: BLACK, plate: `F7K-41${i}`, seed: 90 + i })); m.cars.set('sq' + i, v); m.npc('sd' + i, i ? 'guard2' : 'guard1', q.pos, 0).sitIn(v, 0); m.drive(v, { chase: cab, tactic: i ? 'intercept' : 'ram', style: 'race' }); return v; });
      m.side('talk', async s => { const L = g.dialog.ids('m10_chase'); await s.until(() => m.speed > 9, 'fast'); await s.ride(L[0], cab); await s.ride(L[1], cab); await s.wait(9); await s.ride(L[2], cab); await s.ride(L[3], cab); await s.wait(10); await s.ride(L[4], cab); }); m.failIf(() => n.alive && !n.a.seat && !m.inScene && d2(n.pos, m.pos) > 120, T('Dejaste atrás a Noemí.', 'You left Noemí behind.'));
      await m.shake(C, { dist: 165, secs: 4.5, goal: T('Pierde a las dos camionetas negras', 'Lose the two black cars') }); for (const v of C) { m.halt(v); g.later.push(v); m.cars.delete('sq' + C.indexOf(v)); } m.music('calm', .4);
    } },
    { id: 'disco', async run(m) {
      const g = m.g, cab = await m.cab('huaca_back'), n = engineer(m, m.p('huaca_back')); if (m.resumed) { const k = g.places.at('huaca_back'); await m.place(ahead(k.p, k.yaw, 0, -2), k.yaw); await m.takeWheel(cab); } if (!n.a.seat) n.sitIn(cab, m.guest(cab, true)); m.crew(n, { front: true }); m.music('calm', .45); m.goal('Esconde a Noemí donde Doña Elvira', 'Hide Noemí at Doña Elvira’s'); const L = g.dialog.ids('m10_drive'); let said = 0, arrived = false; const talk = m.side('talk', async s => { await s.wait(2.5); for (const id of L) { if (arrived) break; await s.ride(id, cab); said++; } });
      await m.goTo(m.p('bodega_kerb'), { car: cab, r: 10, stop: true, with: [n], label: T('Bodega Doña Elvira', 'Doña Elvira’s shop') }); if (said < L.length) { arrived = true; m.goal('Escucha a Noemí', 'Listen to Noemí'); await m.until(() => !g.dialog.now, 'line'); if (talk.alive) talk.end('arrived'); for (const id of L.slice(said)) if (!g.dialog.log.slice(-L.length).includes(id)) await m.say(id); } await n.alight(); g.flags.sealion = true; g.flags.noemiSafe = true; void n.goTo(m.p('bodega'), { speed: 1.5 }); m.vars.stats = [{ label: T('Siglo quinto', 'Fifth century'), value: T('Intacto', 'Intact') }, { label: T('Semáforos en rojo oscuro', 'Dark red lights'), value: '1' }]; await m.wait(1.2);
    } },
  ],
  after(g) { g.phone.later('noemi', T('Soy Noemí. La señora Elvira me ha puesto a contar latas. Hay catorce de más. Me siento útil otra vez.', 'This is Noemí. Mrs Elvira has put me to counting tins. There are fourteen too many. I feel useful again.'), 160); },
};
