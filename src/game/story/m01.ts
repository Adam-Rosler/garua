// 1 · Cuarenta sonrisas — the last fare of the night. Kennedy → malecón → Bajada Balta → beach.
import { Cine } from '../cine';
import { passengerApproach } from '../cineTaxi';
import type { MissionDef } from '../mission'; import type { Scr } from '../script'; import { T, ahead, d2 } from '../util'; import { LAYER } from '../../core/types'; import { keepClear } from './stagecraft';
/** where a cat fits on the bonnet of this car */
export const bonnet = (m: Scr, v: any): [number, number, number] => { const y = v.yaw ?? 0, p = ahead(v.pos, y, (v.spec?.dims?.[2] ?? 4.4) * .33, .05), h = m.ctx.physics?.raycast?.([p[0], v.pos[1] + 2.4, p[2]], [0, -1, 0], 2.4, LAYER.vehicle); return [p[0], h ? h.point[1] : v.pos[1] + .98, p[2]]; };
export const m01: MissionDef = {
  id: 'm01', n: 1, act: 1, title: T('Cuarenta sonrisas', 'Forty Smiles'), brief: T('La última carrera de la noche', 'The last fare of the night'), who: 'maca', giver: 'wili', at: g => g.places.p('wili_front'), yaw: .978, need: [], reward: 0, respect: 2, start: T('Tomar un emoliente', 'Have an emoliente'),
  stages: [
    { id: 'esquina', async run(m) {
      const g = m.g, at = m.p('wili_front'), y = m.yaw('wili_front');
      if (m.resumed || m.car || d2(m.pos, at) > .35) await m.place(at, y, { fade: false });
      m.ctx.env.setWeather('haze', 0, 3);
      keepClear(m, at);
      const wili = m.npc('wili', 'wili', g.places.floor('wili'), m.yaw('wili'), { gaze: true });
      m.music('calm', .35);
      // Roll down the clear sidewalk towards both faces. The taxi can stream in
      // during this take instead of making the player wait on a black screen.
      const [cab] = await Promise.all([m.cab('wili_taxi'), m.scene('m01_intro', async s => {
        const cart = m.p('wili_cart'), yaw = m.yaw('wili_cart');
        s.shot({ subjects: [s.me, wili.a], from: ahead(cart, yaw, 1.15, 3.3, 1.42), to: ahead(cart, yaw, .8, 2.8, 1.51),
          look: ahead(cart, yaw, 0, 0, 1.17), fov: 36, fovTo: 31, dur: 5.8, hand: .22 });
        void g.hud.card({ title: T('Viernes, 4:40', 'Friday, 4:40 a.m.'), sub: T('Parque Kennedy, Miraflores', 'Parque Kennedy, Miraflores'), kind: 'place', dur: 4 });
        s.faceMe(wili.pos); await s.wait(5.2);
        // Carry the vendor's left-hand position through the first reverse.
        s.cine.cover([wili.a, s.me], { wideFirst: false, side: 1 }); await s.say('m01_intro');
      }, { end: () => {
        wili.gaze(m.me);
        // Face the next objective. The normal over-shoulder view behind the
        // dialogue mark would be across the shopfront on this narrow walk.
        const taxi = m.p('wili_taxi');
        if (m.ctx.camera) {
          m.ctx.camera.yaw = Math.atan2(taxi[0] - m.pos[0], taxi[2] - m.pos[2]);
          m.ctx.camera.pitch = -.1;
        }
        g.stat('smilesOwed', 0); g.economy.add(-2, T('Emoliente de don Wili', 'Don Wili’s emoliente'));
      } })]);
      m.goal('Ve a tu taxi', 'Go to your cab'); const hood = bonnet(m, cab); g.milka.sit(hood, (cab.yaw ?? 0) - 1.2);
      await m.use(hood, T('Hablar con la gata del capó', 'Talk to the cat on the bonnet'), { r: 2.6, icon: 'cat', goal: T('Hay alguien sobre el capó', 'There is somebody on the bonnet') });
      let leaving = false;
      const clearBonnet = () => {
        if (leaving) return;
        leaving = true;
        m.side('milka goes', async k => {
          const exit = (cab.yaw ?? 0) - Math.PI / 2;
          const curb = m.at(hood, exit, 2.2), sidewalk = m.at(hood, exit, 6.5);
          await g.milka.lead(k.f, [hood, curb, sidewalk], { wait: 99, speed: 1.9 });
        });
      };
      await m.scene('m01_milka', async s => {
        const p = hood, a = Math.atan2(s.pos[0] - p[0], s.pos[2] - p[2]);
        // Shoot from the front side of the bonnet, out of the arc of
        // Maca's hands even if she talks to Milka from the other door.
        const side = Math.sin((cab.yaw ?? 0) - a) < 0 ? -1 : 1;
        g.milka.sit(p, a + side * .42);
        const eyes = () => { const q = g.milka.pos; return [q[0], q[1] + .25, q[2]]; };
        s.shot({ from: ahead(p, a + side * 1.06, 1.26, 0, .48), look: eyes, fov: 32, dur: 6, clear: false, aperture: .7, focus: eyes });
        s.faceMe(p);
        let n = 0;
        for (const id of g.dialog.ids('m01_milka')) {
          if (n === 1) s.shot({ from: ahead(p, a + Math.PI - side * .35, .9, 0, .48), look: s.me, fov: 27, dur: 6, clear: false, aperture: .6, focus: s.me });
          if (n === 2) s.shot({ from: ahead(p, a + side * 1.2, 2.6, 0, .75), look: [p[0], p[1] + .35, p[2]], fov: 32, dur: 5 });
          if (n === 3) {
            // Track the leap from the front of the bonnet, keeping the
            // taxi in the background as Milka reaches the pavement.
            const y = cab.yaw ?? 0;
            s.shot({ from: () => ahead(g.milka.pos, y, 2.4, .9, .63), look: eyes, fov: 34, dur: 5, focus: eyes, aperture: 4 });
            clearBonnet();
          }
          await s.say(id); await s.wait(.35); n++;
        }
      }, { end: clearBonnet });
      await m.getIn(cab, 0, T('Sube a Viejito', 'Get into Viejito'));
    } },
    { id: 'rolando', nosave: true, async run(m) {
      const g = m.g, cab = await m.cab('wili_taxi'); if (m.resumed) { m.ctx.env.setTime(4.75); await m.place(ahead(cab.pos, cab.yaw ?? 0, 0, 2), cab.yaw); await m.takeWheel(cab); } const seat = m.guest(cab);
      const approach = passengerApproach(m, cab, 1, 6.25);
      const r = m.npc('rolando', 'rolando', approach.from, approach.yaw, { gaze: true });
      await m.scene('m01_rolando', async s => {
        cab.ctrl.throttle = 0;
        cab.ctrl.brake = 1;
        const y = cab.yaw ?? 0;
        s.shot(approach.shot(r.a));
        const [call, ...lines] = g.dialog.ids('m01_rolando');
        await Promise.all([s.say(call), approach.moving && s.go(r, approach.door, { run: true, straight: true })]);
        // Turn towards the driver on the cut to the windscreen.
        void r.turnTo(s.me.pos);
        r.gaze(s.me);
        s.me.lookAt = [r.pos[0], r.pos[1] + 1.55, r.pos[2]];
        s.shot({ from: ahead(cab.pos, y, 2.7, -.2, 1.35), look: () => {
          const p = Cine.eye(s.me), q = Cine.eye(r.a);
          return [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2 - .08, (p[2] + q[2]) / 2];
        }, subjects: [s.me, r.a], focus: s.me, aperture: .36, fov: 34, dur: 9, clear: false });
        for (const [i, id] of lines.entries()) {
          if (i === 2) s.shot(s.cine.car(cab, s.me, 6));
          if (i === 3) s.shot({ from: ahead(cab.pos, y, 1.95, 1.14, 1.58), look: r.a, focus: r.a, aperture: .45, fov: 30, dur: 6 });
          if (i === 4) s.shot(s.cine.car(cab, s.me, 5));
          await s.say(id);
          await s.wait(.2);
        }
      }, { end: () => { r.sitIn(cab, seat); r.gaze(null); } });
      m.goal('Lleva al señor al parapuerto', 'Take the gentleman to the launch site'); let over = false;
      const ride = g.dialog.ids('m01_ride2');
      await m.any(async s => { await s.goTo(m.p('para_kerb'), { car: cab, r: 14, by: 'car', goal: T('Lleva al señor al parapuerto', 'Take the gentleman to the launch site') }); await s.until(() => over, 'talk'); }, async s => { await s.wait(2.5); await s.ride('m01_ride1', cab); m.drift(5.01, 8); await s.wait(2); const rad: any = m.ctx.audio?.radio; if (rad) rad.on = true; await s.ride('m01_bulletin', cab, { fx: 'radio' }); m.music('tension', .5); await s.ride(ride[0], cab); await s.ride(ride[1], cab); over = true; });
      m.goal('Detente', 'Stop the cab');
      // A quick stop can happen on the first "Pare". Finish the question
      // before paying, and check the cab is still stopped when he gets out.
      const parked = () => Math.hypot(cab.vel?.[0] ?? 0, cab.vel?.[2] ?? 0) < 1.2;
      const stopAndPay = async () => {
        await m.say(ride[2]);
        await m.wait(.18);
        await m.say(ride[3]);
        await m.wait(.24);
        await m.f.until(() => parked() && (m.car === cab || (!m.car && d2(m.pos, cab.pos) < 6)), 'stop');
        g.economy.add(20, T('Carrera de Rolando', 'Rolando’s fare'));
        await m.say(ride[4]);
        if (!parked()) await m.f.until(parked, 'stop');
      };
      await m.f.step('stop', stopAndPay(), { do: 'script', tick: () => {
        cab.ctrl.brake = 1;
        const v = cab.vel;
        if (v) { v[0] = 0; v[2] = 0; }
        if (cab.body !== undefined) m.ctx.physics?.setVel?.(cab.body, [0, 0, 0]);
      } });
      await r.alight();
      const q = r.pos, a = (cab.yaw ?? 0) - Math.PI / 2;
      void r.goTo(m.at(q, a, 26, -14), { run: true });
      await m.say(ride[5]);
      await m.wait(.16);
      await m.say(ride[6]);
      g.cast.dismiss(r);
      m.people.delete('rolando');
      if (m.car === cab) await m.wait(1.4);
    } },
    { id: 'bajada', async run(m) {
      const g = m.g, cab = await m.cab(m.road(m.pos, m.ctx.player!.yaw)); if (m.resumed && m.car !== cab) await m.takeWheel(cab); m.music('tension', .55); m.drift(5.55, 95);
      const crowd = m.p('crowd0'); m.goal('Baja a la playa, donde encontraron la vela', 'Drive down to the beach where they found the wing'); let said = 0;
      m.side('down', async s => { await s.wait(5); for (const id of g.dialog.ids('m01_down')) { await s.until(() => m.car === cab && m.speed > 4, 'driving'); await s.ride(id, cab); said++; await s.wait(said === 1 ? 14 : 9); } }); if (d2(m.pos, crowd) < 420) m.crowd('accident', crowd, 11, 5.5, { yaw: 2.2 }); else m.side('crowd', async s => { await s.until(() => d2(m.pos, crowd) < 360, 'near'); s.crowd('accident', crowd, 11, 5.5, { yaw: 2.2 }); await s.until(() => false, 'stay'); });
      await m.goTo(m.p('beach_kerb'), { car: cab, r: 13, stop: true, label: T('Costa Verde', 'Costa Verde') }); await m.getOut(T('Baja del taxi', 'Get out of the cab')); await m.goTo(m.p('tello0'), { r: 9, by: 'foot', goal: T('Acércate a la cinta', 'Walk up to the tape') });
      // Finish only the line Maca started on the way down. The next
      // driving cue may still be waiting for speed after she leaves the cab.
      const descent = g.dialog.now;
      if (descent && g.dialog.ids('m01_down').includes(descent.line.id)) {
        await m.until(() => g.dialog.now !== descent, 'last descent line');
      }
    } },
  ],
};
