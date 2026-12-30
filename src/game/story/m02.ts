// 2 · La vela roja — tape, a tired captain, buckles that are open and not broken, and somebody else's flight recorder.
import type { MissionDef } from '../mission'; import type { Scr } from '../script'; import type { P3 } from '../types'; import { carried } from './stagecraft'; import { T, ahead, d2, yawTo } from '../util';
/** the beach at dawn; built again whenever a stage needs it */
function beach(m: Scr) {
  const g = m.g, e = m.p('evidence'), ey = m.yaw('evidence'), sail = m.p('sail'); const tello = m.npc('tello', 'tello', m.p('tello0'), m.yaw('tello0'), { gaze: true }), cusi = m.npc('cusi', 'cusi', m.p('cusi'), m.yaw('cusi'));
  m.prop('paraglider_canopy', [sail[0], sail[1] - .35, sail[2]], m.yaw('sail'), { own: true, solid: false, pitch: 1.15, roll: .2, tint: [1, .16, .1] }); m.prop('ph:table_rustic', e, ey); const top = (f: number, r: number) => { const q = ahead(e, ey, f, r); q[1] = e[1] + .8; return q; };
  const helmet = top(.06, .55), harness = m.at(e, ey, .1, 1.5);
  m.item('helmet', helmet, ey + .6); m.item('envelope', top(-.1, .15), ey + .2); m.item('device', top(.05, -.12), ey - .4); m.prop('ph:boots', top(-.12, -.55), ey + 2, { own: true, solid: false }); m.prop('paraglider_harness_pack', harness, ey + .4); /* the lamps of the police: a small one for the table, two for the tape. Before sunrise nobody has a face without them */ const F = [m.at(e, ey, -1.6, -1.9), m.at([-790.5, e[1], 904.5], 0, 0), m.at([-799.5, e[1], 901.5], 0, 0)] as P3[]; carried(m, 'flood', F[0], yawTo(F[0], e), .04); carried(m, 'flood', F[1], yawTo(F[1], [-794.6, e[1], 896.5]), .25); carried(m, 'flood', F[2], yawTo(F[2], [-793.8, e[1], 896.4]), .25); const T0 = m.p('tello0'), k = yawTo(sail, T0); m.tape([m.at(T0, k + 1.57, 9, 1.4), m.at(T0, k + 1.57, 4.6, .6), m.at(T0, k - 1.57, 1.9, .6), m.at(T0, k - 1.57, 6.5, 1.2)]);
  const pc = g.places.at('police_car'); m.vehicle('police', 'police_apu', pc.p, pc.yaw, { mode: 'parked', locked: true }); const v = m.cars.get('police'); if (v) { (v as any).lightbar = true; v.indicators = 2; } return { tello, cusi, e, ey, helmet, harness };
}
const clue = (m: Scr) => { const e = m.p('evidence'), y = m.yaw('evidence'); return { buckles: () => m.at(e, y, .75, 1.35), helmet: () => m.at(e, y, .8, .45), prints: () => m.p('prints') }; };
export const m02: MissionDef = {
  id: 'm02', n: 2, act: 1, auto: true, title: T('La vela roja', 'The Red Wing'), brief: T('Playa La Estrella, seis menos veinte', 'The beach, twenty to six'), who: 'maca', giver: 'tello', at: g => g.places.p('tello0'), yaw: .7, need: ['m01'], reward: 0, respect: 3, start: T('Acercarse a la cinta', 'Walk up to the tape'),
  stages: [
    { id: 'cinta', async run(m) {
      // The beach is at dawn, also when the chapter is played again at another hour.
      if (!m.g.clock.within(5.2, 6.6)) m.hour(5.67);
      const tape = m.p('tello0');
      // A direct start can still be across town. Stream the beach before
      // the sail reveal, retaining the normal walk from the taxi.
      if (m.resumed || d2(m.pos, tape) > 20) {
        const mark = m.at(tape, yawTo(tape, m.p('crowd0')), 3.4);
        await m.place(mark, yawTo(mark, tape), { fade: m.resumed });
      } m.ctx.env.setWeather('haze', 20, 3); m.crowd('accident', m.p('crowd0'), 11, 5.5, { yaw: 2.2 }); const b = beach(m); m.music('sad', .4); const me = m.me;
      await m.scene('m02_tello', async s => { const sail = m.p('sail'); s.shot({ from: [sail[0] - 9, sail[1] + 1.1, sail[2] + 7], to: [sail[0] - 6.5, sail[1] + 1.5, sail[2] + 3], look: [sail[0], sail[1] + 1.1, sail[2]], lookTo: b.tello.a, fov: 38, dur: 6.5, hand: .4 }); const spot = ahead(b.tello.pos, yawTo(b.tello.pos, m.p('crowd0')), 1.35); await s.walkMe(spot, yawTo(spot, b.tello.pos), 7); await s.wait(1.2); s.cine.cover([b.tello.a, me], { wideFirst: true }); await s.say('m02_tello'); });
      const k = await m.choice(T('La capitana espera.', 'The captain is waiting.'), [{ es: '«Un minuto. Sé mirar.»', en: '“One minute. I know how to look.”', mood: 'calm' }, { es: '«¿Así consuela a todas las familias?»', en: '“Is this how you comfort every family?”', mood: 'tense' }], { who: 'Maca', timeout: 12, fallback: 0, label: 'm02_tello' }); m.vars.sharp = k === 1; await m.scene('m02_answer', async s => { s.cine.cover([b.tello.a, me], { wideFirst: false }); await s.say(k === 1 ? 'm02_sharp' : 'm02_polite'); });
    } },
    { id: 'pistas', async run(m) {
      if (m.resumed) await m.place(ahead(m.p('tello0'), .74, 1.4), 3.6); m.crowd('accident', m.p('crowd0'), 9, 5.5, { yaw: 2.2 }); const b = beach(m); m.music('sad', .3); m.goal('Mira bien: arnés, casco, arena', 'Look closely: harness, helmet, sand'); const c = clue(m); m.vars.clues = 0;
      await m.collect([{ id: 'm02_buckles', pos: c.buckles, label: T('Revisar el arnés', 'Examine the harness'), r: 1.5 }, { id: 'm02_helmet', pos: c.helmet, label: T('Revisar el casco', 'Examine the helmet'), r: 1.3 }, { id: 'm02_prints', pos: c.prints, label: T('Mirar las huellas', 'Look at the footprints'), r: 2 }], async (id, s) => {
        // Both table prompts can already be accepted in the same tick.
        // Give each item its own insert and time for the whole line.
        while (s.inScene) await s.f.until(() => !s.inScene, 'previous clue shot');
        m.vars.clues++;
        await s.scene(id, async q => {
          const print = id === 'm02_prints', pack = id === 'm02_buckles';
          const target = print ? c.prints() : pack ? b.harness : b.helmet;
          const y = print ? m.ctx.player!.yaw + Math.PI + .5 : b.ey;
          // The harness lies beside the table. The helmet is on top,
          // half a metre to the right of the envelope and recorder.
          const look = ahead(target, y, 0, 0, print ? .02 : pack ? .29 : .14);
          const from = print ? ahead(target, y, 1.7, .4, 1.5)
            : pack ? ahead(target, y, -.62, 1.15, 1.08) : ahead(target, y, -.9, .58, .72);
          q.shot({ from, look, fov: 34, fovTo: 31, dur: 6, aperture: .5, focus: look });
          q.me.play({ clip: `${q.me.sex}_gestic_listen_neutral_01`, upper: true, loop: true, fade: .4 });
          await q.say(id);
          await q.wait(.2);
        });
      });
      m.goal(null); await m.wait(.8); await m.say('m02_alive'); m.g.flags.betoAlive = true;
    } },
    { id: 'aparato', async run(m) {
      const e = m.p('evidence'), ey = m.yaw('evidence'); if (m.resumed) await m.place(m.at(e, ey, 4, 2), ey + Math.PI); const b = beach(m); const boards = m.p('boards'); m.crowd('accident', m.p('crowd0'), 9, 5.5, { yaw: 2.2 }); m.prop('surfboard', [boards[0], boards[1] + .1, boards[2]], .7, { own: true, solid: false, pitch: 1.45 }); const surfers = [m.npc('surferA', 'surfer1', m.at(boards, 1, 1.1, .5), 2, { sex: 'm', seed: 8801 }), m.npc('surferB', 'surfer2', m.at(boards, 1, .4, -1), -1, { sex: 'm', seed: 8802 })]; void surfers; m.music('tension', .35);
      m.goal('Hay un aparato en la mesa. El sereno no le quita los ojos', 'There is a device on the table. The guard will not take his eyes off it'); let away = false; const table = () => m.at(e, ey, .8, -.15); m.side('guard', async s => { await s.until(() => d2(m.pos, b.cusi.pos) < 7, 'near'); await s.wait(.8); if (!away) await s.say('m02_guard'); });
      const emo = m.ctx.player!.inventory; if (!m.vars.gotCup && !(emo?.has?.('emoliente'))) { m.ctx.player!.give('emoliente', 1); m.vars.gotCup = true; m.toast('Todavía tienes el emoliente de don Wili.', 'You still have Don Wili’s emoliente.', { icon: 'food' }); }
      // Resolve the action before opening a conversation. Racing the
      // conversations themselves could play both and consume the drink.
      const trick = await m.any(
        s => s.use(() => b.cusi.pos, T('Hablarle de la tabla', 'Mention the surfboard'), { r: 2.4, icon: 'person', plain: true, enabled: () => !away }),
        s => s.use(() => ahead(b.cusi.pos, b.cusi.a.yaw ?? 0, .9, -.6), T('Ofrecerle el emoliente', 'Offer him the emoliente'), { r: 1.9, icon: 'food', plain: true, priority: 4, enabled: () => !away && !!m.ctx.player!.inventory?.has?.('emoliente') })
      );
      away = true;
      if (trick === 0) {
        await m.converse('m02_trick_board', [b.cusi, m.me], { before: async shot => {
          // This prompt is centred on Cusi. If Maca reached his exact
          // position, step back to the same side as the drink exchange.
          if (d2(shot.pos, b.cusi.pos) >= .8) return;
          const p = shot.at(b.cusi.pos, b.cusi.a.yaw ?? 0, .9, -.6);
          await shot.walkMe(p, yawTo(p, b.cusi.pos), 1.5);
        } });
        m.vars.trick = 'board';
        const h = m.at(boards, 1, 1.8); void b.cusi.goTo(h, { run: true });
        for (const k of surfers) void k.goTo(m.at(boards, 2.6, 26, k === surfers[0] ? 3 : -2), { run: true });
        await m.until(() => d2(b.cusi.pos, e) > 9, 'guard leaves');
      } else {
        m.ctx.player!.inventory.take('emoliente', 1);
        await m.converse('m02_trick_drink', [b.cusi, m.me]);
        m.vars.trick = 'drink';
        void b.cusi.goTo(m.p('caseta'), { speed: 2.3 });
        await m.until(() => d2(b.cusi.pos, e) > 9, 'guard leaves');
      }
      await m.use(table, T('Tomar el aparato', 'Take the device'), { r: 1.4, hold: .5, goal: T('Ahora. Toma el aparato', 'Now. Take the device'), clip: `${m.me.sex}_gestic_talk_neutral_02` }); m.g.flags.vario = true; await m.scene('m02_vario', async s => { const p = m.pos, y = m.ctx.player!.yaw; s.shot({ from: ahead(p, y, .62, .12, 1.62), look: m.me, fov: 34, dur: 7, aperture: .7, focus: m.me, clear: false }); await s.say('m02_vario'); });
      const t = b.tello; void t.goTo(m.at(m.pos, yawTo(m.pos, t.pos), 1.5), { speed: 1.5 }); await m.wait(1.3); await m.converse('m02_farewell', [t, m.me], { before: async s => { await s.go(t, m.at(m.pos, yawTo(m.pos, t.pos), 1.5), {}); t.gaze(m.me); s.faceMe(t.pos); } }); m.vars.stats = [{ label: T('Pistas', 'Clues'), value: '3 / 3' }];
    } },
  ],
  after: g => { g.phone.meet('tello'); g.phone.later('tello', T('Soy Tello. Este es mi número. Úselo antes de hacer una tontería, no después.', 'This is Tello. This is my number. Use it before you do something stupid, not after.'), 40); g.after(70, () => { g.phone.chat('jaloo_hola', 0); }); },
};
