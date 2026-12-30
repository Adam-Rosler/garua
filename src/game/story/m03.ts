// 3 · Cuarenta y dos Teos — a pilot with too many details, a tail across Santa Cruz, a car wash that washes everything, and a foot chase that ends in a deal.
import type { MissionDef } from '../mission'; import { type Scr, standingMark } from '../script'; import { T, ahead, d2, yawTo } from '../util';
import { untangle } from './knot';
// The first left into Calle Venecia needs a full lane change. Leave Teo
// room to merge from the kerb and follow the curve of Malecón Cisneros.
const startAt = (m: Scr, behind: number) => {
  const k = m.g.places.at('para_kerb');
  return m.road(ahead(k.p, k.yaw, -behind), k.yaw);
};
const bikeAt = (m: Scr) => startAt(m, 12);
// Cisneros has a paved shoulder outside the active traffic lanes. Leave
// Viejito there with space for the driver's door through both conversations.
const cabAt = (m: Scr) => {
  const { pos, yaw } = startAt(m, 24);
  return { pos: m.at(pos, yaw, -5.2, 1.86), yaw };
};
const flaca = (m: Scr, at: { pos: ArrayLike<number>; yaw: number }) => m.vehicle('flaca', 'moto_400', at.pos as any, at.yaw, { paint: [.62, .03, .03], plate: 'T7-0900', wear: .5, seed: 900 });
/** Chato in front of his business, hose in hand */
function wash(m: Scr) { const g = m.g, d = m.p('wash'), y = m.yaw('wash') + Math.PI, c = m.npc('chato', 'chato', m.at(d, y, .3, .7), y); const side = y + Math.PI / 2; for (const [f, r] of [[1.2, 5.6], [1.2, 6.9], [2.4, 6.3]]) m.prop('water_tank_blue', m.at(d, y, f, -r), side); m.prop('ph:drum_a', m.at(d, y, 1, 3.4), .4); void g; return { c, d, y }; }
/** behind the tanks: far enough not to be seen, close enough to hear */ const spy = (m: Scr) => { const d = m.p('wash'), y = m.yaw('wash') + Math.PI; return m.at(d, y, 1.4, -8.6); };
export const m03: MissionDef = {
  id: 'm03', n: 3, act: 1, title: T('Cuarenta y dos Teos', 'Forty-two Teos'), brief: T('El dueño del aparato', 'The owner of the device'), who: 'maca', giver: 'teo', at: g => g.places.p('para_walk'), yaw: -.913, need: ['m02'], when: [7.5, 16.5], whenText: T('la mañana, cuando hay viento y turistas', 'the morning, when there is wind and tourists'), reward: 0, respect: 4, start: T('Buscar al piloto', 'Look for the pilot'),
  invite: { from: 'jaloo', text: T('Tu viaje al Parapuerto quedó sin calificar. El pasajero dejó un comentario: «maneja callada, llega viva».', 'Your trip to the launch site has not been rated. The passenger left a comment: “drives in silence, arrives alive”.'), after: 25 },
  async dress(s) { const p = s.p('para_pilot'), c = s.p('para_client'), y = s.yaw('para_pilot'); s.wing(ahead(p, y, -1.3), y, 'teo'); const t = s.npc('teo', 'teo', p, yawTo(p, c)), q = ahead(p, yawTo(p, c), 1.6), gr = s.npc('gringo', 'gringo', q, yawTo(q, p), { gaze: false }); t.gaze(gr.a); gr.gaze(t.a); t.play(t.clip('gestic_talk_relaxed_01'), { loop: true, upper: true }); },
  stages: [
    { id: 'piloto', async run(m) {
      const g = m.g, path = m.p('para_walk');
      if (m.resumed || d2(m.pos, path) > 20) await m.place(path, m.yaw('para_walk'), { fade: m.resumed });
      m.weather('haze'); const p = m.p('para_pilot'), c = m.p('para_client'), y = m.yaw('para_pilot'), k = yawTo(p, c); m.wing(ahead(p, y, -1.3), y, 'teo'); const teo = m.npc('teo', 'teo', p, k), q = ahead(p, k, 1.6), gr = m.npc('gringo', 'gringo', q, k + Math.PI); await m.cab(cabAt(m)); const bike = flaca(m, bikeAt(m)); m.music('calm', .5); g.flags.vario = true;
      const spot = ahead(p, k + Math.PI / 2, 2.1, .4), me = m.me;
      const toward = yawTo(spot, p), entrance = m.at(spot, toward, -3.4, .55);
      await m.scene('m03_pitch', async s => {
        s.shot({ from: ahead(p, y, -9, 11, 2.4), to: ahead(p, y, -7, 8.4, 2), look: ahead(p, y, -5.2, 0, .8), lookTo: ahead(p, y, -1.6, 0, 1.05), fov: 48, fovTo: 40, dur: 9, hand: .3 }); teo.gaze(gr.a); gr.gaze(teo.a); s.side('walk to mark', k => k.walkMe(entrance, toward, 8)); const L = g.dialog.ids('m03_pitch'); await s.say(L[0]); s.cine.cover([teo.a, gr.a], { wideFirst: false }); for (const id of L.slice(1)) await s.say(id);
        // The public path starts nearly 30 m away, behind the hedge. If
        // Maca could not get through, pick her up on the runway during
        // Teo's last single. Keep the final approach in real time.
        if (d2(s.pos, entrance) > 1.2) await s.place(entrance, toward, { fade: false });
        await s.wait(.5); void teo.play(teo.clip('gestic_talk_cool'));
      });
      await m.scene('m03_meet', async s => {
        void gr.goTo(m.p('para_kiosk'), { speed: 1.2 });
        // Meet Maca at Teo's shoulder. The previous reverse ends on the
        // departing tourist and cannot see her walk up to the pilot.
        if (d2(s.pos, spot) > 5) await s.place(entrance, toward, { fade: false }); // pitch skipped
        s.shot({ from: ahead(spot, toward, 1.8, -.65, 1.46), to: ahead(spot, toward, 1.4, -.98, 1.54),
          look: me, focus: me, fov: 34, fovTo: 30, dur: 3.1, hand: .18, aperture: 3.4 });
        await s.walkMe(spot, toward, 6);
        void teo.turnTo(spot);
        s.cine.cover([teo.a, me], { wideFirst: true });
        const L = g.dialog.ids('m03_meet');
        for (let i = 0; i < L.length; i++) {
          // Hold on the pilot recognising the device. A hand insert used
          // to take ownership for the entire remainder of the conversation.
          if (i === 3) s.shot(s.cine.single(teo.a, me, { close: true, dur: 3.5 }));
          if (i === 4) s.cine.cover([teo.a, me], { wideFirst: false });
          await s.say(L[i]);
        }
        // Leave a clear lane across the picture for his dash to the bike.
        s.shot(s.cine.pan(ahead(p, yawTo(p, bike.pos), 5.8, 3.8, 1.47), teo.a, 34, 31, 4));
        void teo.goTo(ahead(bike.pos, bike.yaw ?? 0, 0, -1), { run: true });
        await s.wait(2.6);
      }, { end: () => { m.leave('gringo'); } });
      if (!teo.busy) void teo.goTo(ahead(bike.pos, bike.yaw ?? 0, 0, -1), { run: true }); m.goal('Se te va. Ve a tu taxi', 'He is leaving. Get to your cab'); const cab = m.cars.get('cab')!; m.side('teo leaves', async s => {
        const at = () => d2(teo.pos, bike.pos) < 2.4, taken = () => !!bike.seats[0] && bike.seats[0] !== teo.a;
        await s.until(() => at() || !teo.busy, 'at the bike');
        // Maca can sit on it first, ride it off or pull him down again: he goes after it and gets on as soon as it is free.
        for (; ;) {
          await s.until(() => !taken() && Math.abs(bike.speed ?? 0) < 1.5 && !teo.a.ragdoll, 'bike free');
          if (!teo.a.seat && !at() && d2(teo.pos, bike.pos) < 60) { void teo.goTo(ahead(bike.pos, bike.yaw ?? 0, 0, -1), { run: true }); await s.until(() => at() || !teo.busy || taken(), 'back at the bike'); }
          if (!teo.sitIn(bike, 0)) { await s.wait(.3); continue; }
          bike.engineOn = true; await s.until(() => teo.a.seat?.v !== bike, 'off the bike');
        }
      }); m.failIf(() => bike.wreck, T('Rompiste la moto de Teo. Ya no va a ninguna parte.', 'You wrecked Teo’s bike. He is not going anywhere now.')); await m.getIn(cab, 0, T('Ve a tu taxi', 'Get to your cab')); await m.until(() => teo.a.seat?.v === bike, 'teo on the bike');
    } },
    { id: 'cola', nosave: true, async run(m) {
      const g = m.g, cab = await m.cab(cabAt(m)), bike = flaca(m, bikeAt(m)), teo = m.npc('teo', 'teo', bikeAt(m).pos, bikeAt(m).yaw); if (m.resumed) { await m.place(m.at(cab.pos, cab.yaw ?? 0, 0, 3.7), cab.yaw); await m.takeWheel(cab); } if (teo.a.seat?.v !== bike) teo.sitIn(bike, 0); m.music('tension', .5); m.goal('Sigue a Teo sin que te vea', 'Follow Teo without being seen'); const end = m.g.places.at('wash_kerb'), w = m.drive(bike, { target: end.p, style: 'normal', speed: 12, stopDist: 1 }); m.side('start line', async s => { await s.wait(1.4); await s.ride('m03_tail_start', cab); });
      m.rider(teo, bike, T('Lo tumbaste. Así nadie te lleva a ningún lado.', 'You knocked him down. Nobody leads you anywhere like that.')); let slow = 0, mood = 'normal'; m.f.every(dt => { slow = d2(bike.pos, m.pos) > 60 ? slow + dt : 0; const k = slow > 1 ? 'calm' : 'normal'; if (k !== mood) { mood = k; w.set({ target: end.p, style: k, speed: k === 'calm' ? 9 : 12, stopDist: 1 }); } return d2(bike.pos, end.p) > 25 ? undefined : false; });
      untangle(m, bike, () => w.done || d2(bike.pos, end.p) < 16);
      await m.tail(bike, { min: 13, max: 95, until: () => w.done || d2(bike.pos, end.p) < 16, barks: { close: 'm03_tail_close', far: 'm03_tail_far', mid: 'm03_tail_mid' }, lost: T('Perdiste a Teo entre las calles de Santa Cruz.', 'You lost Teo in the streets of Santa Cruz.'), seen: T('Teo te vio por el espejo.', 'Teo saw you in the mirror.') });
      await m.until(() => w.done || d2(bike.pos, end.p) < 6, 'parks'); m.halt(bike); await teo.alight(); const { c, d, y } = wash(m); void teo.goTo(m.at(d, y, 1.9, .4), { yaw: yawTo(m.at(d, y, 1.9, .4), c.pos) }); m.goal('Estaciónate cerca y acércate a pie', 'Park nearby and walk up'); await m.getOut(T('Estaciónate y baja', 'Park and get out'));
    } },
    { id: 'lavadero', async run(m) {
      if (m.resumed) {
        // Arrive on the clear strip of pavement, looking along it toward
        // the tanks. Let the street load before staging people and vehicles.
        const p = m.p('wash'), yaw = m.yaw('wash') + Math.PI, from = m.at(p, yaw, 1.4, -30);
        await m.place(from, yawTo(from, spy(m)));
        await m.cab(m.road(m.at(p, yaw, 6, -36)));
      }
      const g = m.g, { c, d, y } = wash(m), at = m.at(d, y, 1.9, .4);
      flaca(m, { pos: m.p('wash_kerb'), yaw: m.yaw('wash_kerb') });
      const teo = m.npc('teo', 'teo', at, yawTo(at, c.pos));
      // The incoming route can double back past the parked cars after he
      // reaches the wash. Cancel it before setting his conversation mark.
      teo.stop();
      if (d2(teo.pos, at) > .45) teo.put(at, yawTo(at, c.pos));
      teo.gaze(c.a); c.gaze(teo.a);
      c.a.play({ clip: c.clip('gestic_talk_relaxed_01'), loop: true, upper: true });
      m.music('tension', .35);
      const hide = spy(m); m.f.every(() => { if (m.inScene) return; if (d2(m.pos, c.pos) < 5 && !m.vars.near) { m.vars.near = true; } }); await m.any(async s => { await s.goTo(hide, { r: 1.5, by: 'foot', goal: T('Escucha desde detrás de los tanques', 'Listen from behind the tanks'), icon: 'question' }); }, async s => { await s.until(() => d2(m.pos, c.pos) < 4.2 || m.vars.near, 'walks right in'); });
      const near = !!m.vars.near; const by = near ? m.at(d, y, 3.2, -1.2) : hide;
      await m.scene('m03_wash', async s => {
        const L = g.dialog.ids('m03_wash');
        if (!near) { await s.walkMe(hide, yawTo(hide, c.pos), 3); s.crouch(); }
        s.faceMe(c.pos);
        // Keep the blue tanks low in the frame as the view rises over them.
        const look = [(teo.pos[0]+c.pos[0])*.5, Math.max(teo.pos[1],c.pos[1])+1.34, (teo.pos[2]+c.pos[2])*.5];
        s.shot({ from:ahead(hide, yawTo(hide, at), .65, .18, 1.48), to:ahead(hide, yawTo(hide, at), .84, .35, 1.66),
          look, fov:25, dur:8, aperture:.6, focus:at, hand:.8, clear:false });
        await s.say(L[0]);
        s.cine.cover([c.a, teo.a], { wideFirst:false });
        for (const id of L.slice(1, 7)) await s.say(id);
        // The tanks can move her stopping point. Reverse from the mark
        // she reached and follow her head through the crouch.
        const reverse = near ? ahead(c.pos, yawTo(c.pos, m.pos), .7, .4, 1.6)
          : ahead(m.pos, yawTo(m.pos, c.pos), 1.86, 1.27, 1.3);
        s.shot({ from:reverse, look:m.me, focus:m.me, fov:32, dur:5, aperture:2.2, hand:.24 });
        await s.say(L[7]);
        s.shot(s.cine.single(teo.a, null, { close:true }));
        await s.say(L[8]);
        void teo.turnTo(by);
        await s.wait(.3);
      });
    } },
    { id: 'persecucion', nosave: true, async run(m) {
      const g = m.g, entrance = m.p('wash');
      if (m.resumed) {
        const hide = spy(m);
        await m.place(hide, yawTo(hide, entrance));
      }
      const { c, d, y } = wash(m), at = m.at(d, y, 1.9, .4);
      flaca(m, { pos: m.p('wash_kerb'), yaw: m.yaw('wash_kerb') });
      const teo = m.npc('teo', 'teo', at, y);
      if (d2(teo.pos, at) > 4) teo.put(at, y);
      void c.play(c.clip('gestic_laugh_loud'));
      // The closest navigation nodes run through perpendicular parking and
      // double back past the tanks. Clear the bays, then cross to the far walk.
      const corner = m.at(d, y, 1.7, 12.85), across = m.at(d, y, 16.5, 12.7);
      const pavement = m.at(d, y, 16.5, -21), goal = m.at([-1386, d[1], -684], 0, 0);
      const route = m.ctx.nav?.walkRoute?.(pavement, goal);
      const escape = [corner, across, pavement, ...(route && route.length > 1 ? route.slice(1) : [goal])];
      m.music('chase', .8); m.talkOver(g.dialog.ids('m03_chase')[0]);
      m.side('shout', async s => { await s.wait(4); await s.say(g.dialog.ids('m03_chase')[1]); });
      await m.pursue(teo, escape, { tire: 40, goal: T('¡Alcanza a Teo!', 'Catch Teo!'), lost: T('Teo desapareció entre las quintas.', 'Teo vanished among the back alleys.') }); m.music('calm', .4);
      await m.scene('m03_caught', async s => {
        // Frame their approach while Maca slows down. At a full sprint she
        // otherwise barrels into Teo before he can turn back to speak.
        if (d2(teo.pos, m.pos) < .76) {
          // A catch on the exact same pavement mark needs a little room
          // before the first reverse. Keep Teo ahead on the running line.
          const heading = m.me.yaw ?? 0;
          const stop = standingMark(m.ctx, m.at(m.pos, heading, 1.13, .16));
          teo.put(stop, yawTo(stop, m.pos));
          s.shot(s.cine.single(teo.a, m.me, { close: true }));
        } else s.cine.cover([teo.a, m.me], { wideFirst: true });
        await s.wait(.56);
        const f = yawTo(m.pos, teo.pos), q = m.at(m.pos, f, 1.55);
        s.faceMe(q);
        await s.go(teo, q, { yaw: f + Math.PI, speed: 1.2 });
        void teo.play(teo.clip('idle_breathe_02'), { loop: true });
        s.cine.cover([teo.a, m.me], { wideFirst: true });
        await s.say('m03_caught');
        await s.wait(.4);
      });
    } },
  ],
  after(g) {
    g.flags.duo = true; g.phone.meet('teo'); const P: any = g.ctx.player; if (P?.leads) P.leads.unlocked = true; const k = g.places.at('wash_kerb'); if (!g.garage.byId('flaca')) g.garage.add('moto_400', { id: 'flaca', name: 'La Flaca', pos: [...k.p] as any, yaw: k.yaw, paint: [.62, .03, .03], plate: 'T7-0900', seed: 900, wear: .5, hp: 82, price: 14500, who: 'teo' });
    g.after(6, () => { g.hud.toast(T('Ahora son dos. Presiona T para ver la ciudad con los ojos de Teo.', 'There are two of you now. Press T to see the city through Teo’s eyes.'), { icon: 'teo', dur: 9 }); }); g.phone.later('teo', T('Soy Teo. Zárate. El número uno de los cuarenta y dos. Cuando quieras ver la ruta: rampa del parapuerto, con viento de mar.', 'It’s Teo. Zárate. Number one of the forty-two. Whenever you want to see the route: the launch ramp, with a sea breeze.'), 45); g.phone.chat('vuela_hola', 420);
  },
};
