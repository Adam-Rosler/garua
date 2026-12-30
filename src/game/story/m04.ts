// 4 · Novecientas una — tandem over the malecón, along the last flight of Beto. The device sings, the trucks at the cliff bring water instead of taking it away.
import type { MissionDef } from '../mission'; import type { Scr } from '../script'; import type { P3 } from '../types'; import { Cine } from '../cine'; import { T, ahead, d2, d3, yawTo } from '../util'; import { airborne, gates, hover, lift, takeoff, touchdown, wing } from '../flight'; import { drain } from './stagecraft';
/** out along the cliff, in the order Beto swept it */
const OUT: P3[] = [[-992, 82, 556], [-974, 90, 628], [-922, 94, 702], [-862, 95, 770], [-806, 91, 846], [-768, 80, 926]], HOLD: P3 = [-754, 64, 984], BACK: P3[] = [[-812, 74, 890], [-880, 84, 770], [-956, 88, 650], [-985, 84, 560]];
const stand = (m: Scr) => { const r = m.p('para_ramp'), y = m.yaw('para_ramp'); return { r, y, side: m.at(r, y, .3, 1.5) }; };
export const m04: MissionDef = {
  id: 'm04', n: 4, act: 1, title: T('Novecientas una', 'Nine Hundred and One'), brief: T('La última ruta de Beto, desde arriba', 'Beto’s last route, from above'), who: 'teo', giver: 'maca', at: g => g.places.p('para_ramp'), yaw: -.913, need: ['m03'], when: [7, 17], whenText: T('de día, con viento de mar', 'daylight and a sea breeze'), reward: 0, respect: 5, start: T('Preparar la vela', 'Set up the wing'),
  invite: { from: 'maca', text: T('Estoy en la rampa. Tengo el aparato, tengo media hora y no tengo miedo. Apúrate, antes de que cambie una de las tres.', 'I’m at the ramp. I have the device, I have half an hour, and I’m not scared. Hurry up before one of the three changes.'), after: 60 },
  async dress(s) { const q = stand(s); s.wing(s.at(q.r, q.y, -1.5), q.y, 'teo'); if (s.who === 'teo') s.npc('maca', 'maca', q.side, q.y - .4, { gaze: true }); },
  stages: [
    { id: 'reglas', async run(m) {
      const g = m.g, { r, y, side } = stand(m); if (m.resumed) await m.place(r, y); m.weather('clear', 20); m.music('calm', .5); const maca = m.npc('maca', 'maca', side, yawTo(side, r)); if (d2(maca.pos, side) > 2) maca.put(side, yawTo(side, r)); drain(m, { trucks: 2 });
      await m.scene('m04_rules', async s => { s.shot({ from: ahead(r, y, 9, -4, .9), to: ahead(r, y, 6.4, -2.8, 1.5), look: [r[0], r[1] + 1.35, r[2]], fov: 40, dur: 8, clear: false }); s.side('walk to mark', k => k.walkMe(r, yawTo(r, side), 5)); maca.gaze(m.me); const L = g.dialog.ids('m04_rules'); await s.say(L[0]); s.cine.cover([m.me, maca.a], { wideFirst: false }); for (const id of L.slice(1)) await s.say(id); s.shot({ from: ahead(r, y, -9, 1.5, 1.2), to: ahead(r, y, -6, 1.2, 1.7), look: ahead(r, y, 20, 0, 0), fov: 46, dur: 3 }); await s.wait(1.6); });
      await takeoff(m, r, y, maca.a);
    } },
    { id: 'vuelo', nosave: true, async run(m) {
      const g = m.g, { r, y } = stand(m); const maca = m.npc('maca', 'maca', r, y); if (m.resumed) await airborne(m, ahead(r, y, 34, 0, 10), y, { passenger: maca.a }); m.weather('clear', 5); m.music('calm', .75);
      const set = drain(m, { trucks: 2, men: [{ id: 'zubiate', key: 'zubiate', f: 11.5, r: 1.2 }, { id: 'guard1', key: 'g1', f: 6.5, r: -2, yaw: .6 }, { id: 'guard2', key: 'g2', f: 9, r: 9, yaw: -1.4 }] }), z = set.men[0]; z.gaze(m.me); const down = (why: any) => m.fail(why); m.f.defer(m.ctx.events.on('touchdown', (e: any) => { if (e.who !== m.me || m.vars.landing) return; down(e.water ? T('Aterrizaste en el mar. Refresca, pero no sirve.', 'You landed in the sea. Refreshing, but useless.') : T('Aterrizaste antes de tiempo. La ruta sigue allá arriba.', 'You landed too early. The route goes on up there.')); }));
      m.goal('Sigue la ruta que guardó el aparato', 'Follow the route the device recorded'); let talk = 0; const L = (id: string) => g.dialog.ids(id); m.side('words', async s => { await s.wait(2); await s.say('m04_up'); talk = 1; });
      await gates(m, OUT, { r: 15, label: T('La ruta de Beto', 'Beto’s route'), onGate: i => { if (i === 2) m.side('sweep', async s => { await s.until(() => talk >= 1 && !g.dialog.now, 'line'); for (const id of L('m04_track').slice(0, 2)) await s.say(id); talk = 2; }); } });
      m.goal('Quédate aquí, donde Beto se quedó once minutos', 'Stay here, where Beto stayed for eleven minutes'); m.mark({ pos: HOLD, r: 8, kind: 'air', icon: 'photo' }); const up = lift(m, () => HOLD[1] + 2); await m.f.step('hold', m.f.until(() => d3(m.pos, HOLD) < 42, 'hold'), { do: 'reach', pos: () => HOLD, r: 6, by: 'glide', h: 9 }); up(); const free = hover(m, HOLD, 6); await m.until(() => !g.dialog.now, 'line'); await m.say(L('m04_track')[2]); await m.say(L('m04_track')[3]); await m.say('m04_trucks'); m.music('tension', .5);
      const tr = set.trucks[0], mouth = set.mouth, eye = () => { const e = Cine.eye(maca.a); return [e[0], e[1] + .1, e[2]] as P3; };
      await m.photos([{ id: 'truck', pos: () => [tr?.pos[0] ?? mouth[0], (tr?.pos[1] ?? mouth[1]) + 1.3, tr?.pos[2] ?? mouth[2]], size: 3.4, name: T('Camión de agua', 'Water truck'), slack: 9, min: .1 }, { id: 'door', pos: [mouth[0], mouth[1] + 1.4, mouth[2]], size: 3.2, name: T('La puerta del cerro', 'The door in the cliff'), slack: 14, min: .1 }, { id: 'man', pos: () => [z.pos[0], z.pos[1] + 1.1, z.pos[2]], size: 1.8, ent: z.a, name: T('El hombre de lentes', 'The man in glasses'), slack: 6, min: .085 }], { from: eye, yaw: yawTo(HOLD, mouth), pitch: -.45, zoom: [5, 38], canClose: false, hint: T('La cámara de Maca: el camión, la puerta y el hombre de lentes', 'Maca’s camera: the truck, the door and the man in glasses') });
      free(); m.g.flags.drainPhotos = true; z.a.play({ clip: 'take_picture', upper: true, loop: true }); m.music('tension', .8);
      // The last gate is already over the landing site. Give the instruction
      // on the final leg, after the exchange about the binoculars.
      let onApproach = false;
      const calls = m.side('return flight', async s => {
        await s.say('m04_seen');
        await s.until(() => onApproach, 'last leg');
        if (s.ctx.player?.mode === 'glide') await s.say('m04_land');
      });
      m.goal('Vuelve al parque y aterriza', 'Fly back to the park and land'); const W = wing(m); if (W) { W.v[0] = -7; W.v[2] = -4; }
      await gates(m, BACK, {
        r: 20, help: 1.25, label: T('De vuelta al parque', 'Back to the park'),
        onGate: i => { if (i === BACK.length - 2) onApproach = true; },
      });
      m.vars.landing = true; const land = m.p('para_landing'); m.mark({ pos: land, r: 5, kind: 'car', icon: 'paraglider', label: T('Aterrizaje', 'Landing') }); m.goal('Aterriza en el parque: S para frenar justo antes de tocar', 'Land in the park: S to brake just before you touch down'); lift(m, () => d2(m.pos, land) > 90 ? 79 : null); const e = await touchdown(m, land);
      if (e.water) m.fail(T('Aterrizaste en el mar. Refresca, pero no sirve.', 'You landed in the sea. Refreshing, but useless.')); else if (m.pos[1] < 40) m.fail(T('Aterrizaste al pie del acantilado. El parque está setenta metros más arriba.', 'You landed at the foot of the cliff. The park is seventy metres further up.'));
      await m.until(() => !calls.alive, 'landing call');
      m.vars.soft = e.ok;
    } },
    { id: 'aterrizar', async run(m) {
      const p = m.resumed ? m.p('para_landing') : m.pos; if (m.resumed) await m.place(p, 1.6); m.weather('clear', 5); m.music('calm', .6); await m.wait(m.resumed ? .3 : 1.1); const q = m.at(m.pos, m.ctx.player!.yaw, 1.35), maca = m.npc('maca', 'maca', q, m.ctx.player!.yaw + Math.PI); if (maca.a.seat || d2(maca.pos, m.pos) > 4 || (maca.a as any).brain !== 'game') { (maca.a as any).brain = 'game'; maca.put(q, m.ctx.player!.yaw + Math.PI); }
      await m.scene('m04_landed', async s => {
        // Let the landing play in the two-shot. The distance Maca has to
        // walk varies with the wind and can be shorter than a single cut.
        s.cine.cover([maca.a, m.me], { wideFirst: true });
        await s.go(maca, m.at(m.pos, yawTo(m.pos, maca.pos), 1.35), { yaw: yawTo(maca.pos, m.pos), speed: 1 });
        s.faceMe(maca.pos);
        maca.play('f_idle_breathe_02', { loop: true });
        await s.say('m04_landed');
        // Look back along the flight path over both shoulders. HOLD is a
        // bearing, half a kilometre away. Keep the clearance check local.
        const mid: P3 = [(m.pos[0] + maca.pos[0]) / 2, (m.pos[1] + maca.pos[1]) / 2, (m.pos[2] + maca.pos[2]) / 2];
        const bearing = yawTo(mid, HOLD), axis = yawTo(m.pos, maca.pos);
        // A crosswind can leave the pair in line with the coast. Favour
        // the broadside closest to the view out over the water.
        const side = axis + (Math.sin(bearing - axis) < 0 ? -1 : 1) * Math.PI / 2;
        const y = Math.atan2(2 * Math.sin(side) + Math.sin(bearing), 2 * Math.cos(side) + Math.cos(bearing));
        // A short approach can stop inside the arrival radius. A crosswind
        // or a blocked walk can also leave the pair nearly four metres
        // apart. Keep both profiles in frame from the first pullback frame.
        const gap = d2(m.pos, maca.pos), canvas = m.ctx.canvas;
        const distance = gap < 1.35 ? Math.max(.62, gap / 1.35) : Math.max(1, Math.min(2.1, gap / 2.05));
        const widthScale = canvas?.width && canvas.height ? Math.min(1, 16 * canvas.height / (9 * canvas.width)) : 1;
        const scale = Math.max(.47, widthScale * distance);
        s.shot({ from: ahead(mid, y, -3.15 * scale, .21 * scale, 1.78),
          to: ahead(mid, y, -4.65 * scale, .32 * scale, 1.65 + .71 * scale),
          look: ahead(mid, y, 1.6, 0, 1.43), lookTo: ahead(mid, y, 4.4, 0, 1.74),
          subjects: [maca.a, m.me], fov: 42, fovTo: 40, dur: 2.15, hand: .12, ease: 'io' });
        await s.wait(2);
      });
      g_done(m);
    } },
  ],
  after(g) { g.stat('flightsCount', 1); g.flags.flights = 901; g.phone.later('teo', T('Novecientas una. Lo anoté en la pared. Debajo de «no me arrepiento».', 'Nine hundred and one. I wrote it on the wall. Under “no regrets”.'), 90); },
};
function g_done(m: Scr) { m.vars.stats = [{ label: T('Vuelos de Teo', 'Teo’s flights'), value: '901' }]; }
