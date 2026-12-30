// 12 · Función de medianoche — a proposal without a bride, three umbrellas, somebody's dentures, and a hard disk with a kitten on it.
import type { MissionDef } from '../mission'; import type { Scr } from '../script'; import type { P3 } from '../types'; import { T, ahead, d2, floorAt, yawTo } from '../util'; import { Stealth, type Watcher } from '../stealth'; import * as S from './sets'; import { rings } from './jose'; import { keepClear, lamp } from './stagecraft';
const BLACK = [.012, .013, .015]; const spot = (m: Scr, id: string) => S.at(m.g, 'plaza', id);
/** height of whatever stands there: a counter, a desk */
const top = (m: Scr, p: P3, y0: number, max = 1.35) => { const y = floorAt(m.ctx, p[0], p[2], y0 + max); return y > y0 + .5 ? y : y0; };
/** lost property: counter, bored man, what a cinema finds under its seats */
function counter(m: Scr) {
  const c = spot(m, 'cinema'); if (!c.real) m.prop('counter_shop', m.at(c.p, c.yaw, .95), c.yaw + Math.PI, { own: true, solid: true }); const k = m.npc('clerk', 'clerk', c.real ? ahead(c.p, c.yaw, 1.85) : m.at(c.p, c.yaw, 1.85), c.yaw + Math.PI, { gaze: false }); const put = (f: number, r: number): P3 => { const p = ahead(c.p, c.yaw, f, r); p[1] = c.real ? top(m, p, c.p[1]) : c.p[1] + 1.09; return p; };
  { const q = ahead(c.p, c.yaw, .9); lamp(m, [q[0], c.p[1] + 2.4, q[2]], 14); }
  m.item('dentures', put(.88, .34), c.yaw + 2.6); for (let i = 0; i < 3; i++) m.prop('umbrella_closed', put(1.02, -.38 - i * .1), c.yaw + 1.3 + i * .12, { own: true, solid: false, roll: Math.PI / 2 }); m.prop('ph:cheese_box', put(.95, .62), c.yaw + .3, { own: true, solid: false }); return { c, k };
}
/** the room with the screens; the disk lies beside the keyboard */
function control(m: Scr) {
  const c = spot(m, 'control'); let p = ahead(c.p, c.yaw, .85, .28) as P3; if (!c.real) { const d = m.at(c.p, c.yaw, 1); m.prop('desk_office', d, c.yaw + Math.PI, { own: true, solid: true }); for (let i = -1; i < 2; i++) m.prop('monitor', [ahead(d, c.yaw, .18, i * .5)[0], d[1] + .745, ahead(d, c.yaw, .18, i * .5)[2]], c.yaw + Math.PI + i * -.25, { own: true, solid: false }); m.prop('office_chair', m.at(c.p, c.yaw, .1, .7), c.yaw + .8, { own: true, solid: true }); p[1] = c.p[1] + .75; } else { let y = top(m, p, c.p[1], 1.05); if (y <= c.p[1]) for (let a = 0; a < 16 && y <= c.p[1]; a++) { const q = ahead(c.p, c.yaw + a * Math.PI / 8, .95, 0); y = top(m, q as P3, c.p[1], 1.05); if (y > c.p[1]) p = q as P3; } p[1] = y > c.p[1] ? y : c.p[1] + .02; }
  { const q = ahead(c.p, c.yaw, .3, -.5); lamp(m, [q[0], c.p[1] + 2.2, q[2]], 14); }
  return { c, p };
}
/** men of the basement: fewer when Teo is good */
function patrols(m: Scr, n: number): Watcher[] {
  const a = spot(m, 'stairs_down'), d = spot(m, 'control_door'), k = spot(m, 'dock_door'); const L: Watcher[] = []; const mid = (p: P3, q: P3, t: number, r: number): P3 => { const y = yawTo(p, q), l = d2(p, q); return m.at([p[0], p[1], p[2]], y, l * t, r); };
  L.push({ b: m.npc('w1', 'guard2', m.at(d.p, d.yaw, .6, 1.4), d.yaw + Math.PI), sweep: .75, range: 12, cone: .62 }); if (n > 1) L.push({ b: m.npc('w2', 'extra4', mid(a.p, d.p, .55, .8), 0, { model: 'm_security_01', sex: 'm', seed: 7311 } as any), patrol: [mid(a.p, d.p, .35, .8), mid(a.p, d.p, .8, .9)], rest: 3.4, range: 11.5, cone: .68 }); if (n > 2) L.push({ b: m.npc('w3', 'extra5', mid(d.p, k.p, .6, 0), 0, { model: 'm_security_01', sex: 'm', seed: 7312 } as any), patrol: [mid(d.p, k.p, .15, 0), mid(d.p, k.p, .85, .5)], rest: 2.8, range: 11.5, cone: .68 }); return L;
}
interface Round { q: { es: string; en: string }; a: [string, string, number][]; ref: string; fall: number }
const SHOW: Round[] = [
  { q: T('La gente espera. ¿Con qué empiezas?', 'They are waiting. How do you start?'), ref: 'm12_show1', fall: 0, a: [['Cuenta cómo la conociste', 'Tell them how you met', .3], ['Pide un suegro prestado', 'Ask to borrow a father-in-law', .24], ['Canta', 'Sing', -.12]] },
  { q: T('El jefe de seguridad mira su reloj', 'The head of security checks his watch'), ref: 'm12_show2', fall: 1, a: [['Dale el anillo', 'Give him the ring', .34], ['Sortea un vuelo', 'Raffle a flight', .22], ['Habla del amor', 'Speak about love', .08]] },
  { q: T('Alguien pregunta: ¿y la novia?', 'Somebody asks: where is the bride?'), ref: 'm12_show3', fall: 0, a: [['Llámala por teléfono', 'Phone her', .26], ['Arma una barra', 'Start a chant', .34], ['Señala a cualquiera', 'Point at somebody', -.05]] }];
export const m12: MissionDef = {
  id: 'm12', n: 12, act: 2, title: T('Función de medianoche', 'Late Show'), brief: T('Objetos perdidos, un paraguas y una novia que no existe', 'Lost property, an umbrella and a bride who does not exist'), who: 'teo', giver: 'maca', at: g => S.pos(g, 'plaza', 'street'), yaw: 2.6, need: ['m11'], when: [20.5, 24], whenText: T('la última función', 'the late show'), reward: 0, respect: 6, start: T('Ir a la última función', 'Go to the late show'),
  invite: { from: 'maca', text: T('Centro comercial del malecón, a la hora de la última función. Trae ropa de novio. No preguntes.', 'The mall on the malecón, in time for the late show. Dress like a groom. Don’t ask.'), after: 60 },
  async dress(s) { const q = spot(s, 'street'); s.npc('maca', 'maca', s.at(q.p, q.yaw, 1.6, .9), q.yaw + Math.PI, { gaze: true }); },
  stages: [
    { id: 'plan', async run(m) {
      const q = spot(m, 'street'), p = m.at(q.p, q.yaw, 1.6, .9), n = m.npc('maca', 'maca', p, q.yaw + Math.PI, { gaze: true }); if (m.resumed) await m.place(q.p, q.yaw); m.weather('haze', 40); m.music('calm', .5); /* the square is dark on this side: a little light on both faces */ lamp(m, ahead(p, yawTo(p, m.pos), .7, 0, 2.7) as P3, 45, 5); /* nobody strolls through between the two and the lens */ const clear = keepClear(m, m.at(p, yawTo(p, m.pos), .7), 5); await m.converse('m12_plan', [n, m.me], { wide: true, before: async s => { const a = m.at(p, yawTo(p, m.pos), 1.35); await s.walkMe(a, yawTo(a, p), 4); } }); clear(); n.gaze(null); void n.goTo(spot(m, 'cinema').p, { speed: 1.6 });
    } },
    { id: 'propuesta', async run(m) {
      const g = m.g, t = spot(m, 'terrace'), st = spot(m, 'street'); if (m.resumed) await m.place(m.at(st.p, yawTo(st.p, t.p), 2), yawTo(st.p, t.p)); const y = yawTo(t.p, st.p), stage = t.p; keepClear(m, m.at(stage, y, 1.1), 2.5); keepClear(m, m.at(stage, y, 3.3, -2.2), 1.3); const C = m.crowd('show', m.at(stage, y, 5.2), 26, 4.6, { yaw: y + Math.PI, face: stage }); const boss = m.npc('boss', 'guard2', m.at(stage, y, 3.6, -2.4), y + Math.PI + .5), g1 = m.npc('g1', 'guard1', m.at(stage, y, 5.4, 3.4), y + Math.PI - .5); m.music('calm', .65); m.prop('ph:candle_single', m.at(stage, y, .7, -.9), 0, { own: true, solid: false }); m.prop('ph:candle_single', m.at(stage, y, .7, .9), 0, { own: true, solid: false }); /* the shops light the audience and the guard from behind: a lamp over the stage shows their faces */ lamp(m, ahead(stage, y, 2.2, 0, 3.4) as P3, 110, 11);
      await m.use(stage, T('Pedir un minuto de atención', 'Ask for a minute of their attention'), { r: 2.2, icon: 'star', goal: T('Ponte en medio de la terraza', 'Stand in the middle of the terrace') }); let love = .4; const react = (k: number) => { if (k > .2) { m.sfx('applause', stage, { gain: .8 }); m.sfx('crowd_cheer', stage, { gain: .5, delay: .4 }); } else if (k > 0) m.sfx('applause', stage, { gain: .35 }); else m.sfx('crowd_gasp', stage, { gain: .7 }); for (const a of C.slice(0, 14)) if (!a.removed) { const clip = k > .2 ? 'cheer' : k > 0 ? 'clap' : 'shake_head'; g.after(Math.abs(Math.sin(a.id)) * .8, () => { if (!a.removed) a.play({ clip, upper: true, loop: k > .1, fade: .3 }); }); g.after(3.2, () => { if (!a.removed) a.stop?.(undefined, .6); }); } };
      const wide = (s: Scr) => s.shot({ /* over the heads of the audience */ from: ahead(stage, y - .32, 9.4, 0, 3), to: ahead(stage, y - .2, 8.2, 0, 2.8), look: [stage[0], stage[1] + 1.35, stage[2]], fov: 36, dur: 9, clear: false }), mine = (s: Scr) => s.shot({ from: ahead(stage, y + .42, 2.35, 0, 1.55), look: m.me, fov: 27, dur: 9, clear: false, aperture: .5, focus: m.me });
      const them = (s: Scr) => {
        const audience = ahead(stage, y, 5, 0, 1.35);
        s.shot({ from: ahead(stage, y + Math.PI, 1.6, .8, 1.75),
          to: ahead(stage, y + Math.PI, 1.43, 1.05, 1.82), look: audience, focus: audience,
          fov: 44, fovTo: 41, dur: 3.6, hand: .2, aperture: 3.6, clear: false });
      };
      await m.scene('m12_show', async s => { await s.walkMe(stage, y, 3); wide(s); m.me.play({ clip: 'present', loop: false, fade: .3 }); const L = g.dialog.ids('m12_show'); await s.say(L[0]); them(s); react(.3); await s.say(L[1]); mine(s); await s.say(L[2]); s.shot(s.cine.single(boss.a, m.me, { close: true })); boss.a.play({ clip: 'think', upper: true, loop: false }); await s.say(L[3]); wide(s); react(.3); await s.say(L[4]); await s.wait(.5); });
      for (const r of SHOW) {
        m.goal('Que nadie mire hacia el cine', 'Keep every eye off the cinema');
        await m.scene(r.ref, async s => {
          mine(s);
          g.hud.bar({ v: love, danger: love < .3, ...T('Público', 'Audience') });
          const i = await s.choice(r.q, r.a.map(o => T(o[0], o[1])), { who: 'teo', timeout: 9, fallback: r.fall, label: 'show' });
          m.me.play({ clip: i === 2 ? 'sing' : 'talk_excited', upper: true, loop: true, fade: .3 });
          await s.say(g.dialog.ids(r.ref)[i]);
          m.me.stop?.(undefined, .4);
          // Cut on the end of the spoken answer and let the audience react
          // in this shot before returning to Teo for the next choice.
          them(s);
          await s.wait(.2);
          love = Math.max(.05, Math.min(1, love + r.a[i][2]));
          react(r.a[i][2]);
          g.hud.bar({ v: love, danger: love < .3, ...T('Público', 'Audience') });
          await s.wait(1.7);
        }, { skip: false });
      }
      m.vars.love = love; m.vars.watch = love > .92 ? 1 : love > .55 ? 2 : 3; await m.scene('m12_show_end', async s => { const L = g.dialog.ids('m12_show_end'); s.shot(s.cine.single(boss.a, m.me, { close: false })); boss.a.play({ clip: 'phone', upper: true, loop: true }); await s.say(L[0], { fx: 'radio' as any }); mine(s); m.me.play({ clip: 'phone', upper: true, loop: true }); await s.say(L[1]); }); g.hud.bar(null); m.vars.stats = [{ label: T('Pedidas de mano sin novia', 'Proposals without a bride'), value: '1' }, { label: T('Público conquistado', 'Audience won over'), value: `${Math.round(love * 100)} %` }]; if (love > .92) m.vars.bonus = 60; void g1;
    } },
    { id: 'objetos', async run(m) {
      const g = m.g, at = spot(m, 'cinema'); /* she comes first: the building has to be there before the clerk and his things find its floor */ if (m.resumed) await m.restart(at.p, at.yaw, 'maca'); else await m.lead('maca', { pos: m.at(at.p, at.yaw, -2.2, .4), yaw: at.yaw }); const { c, k } = counter(m); m.music('calm', .35); m.hour(Math.max(21, m.ctx.env.tod)); k.a.play({ clip: 'lean_look', loop: true }); await m.goTo(c.p, { r: 1.5, by: 'foot', goal: T('Pregunta en objetos perdidos', 'Ask at lost property'), icon: 'question' }); await m.scene('m12_clerk', async s => {
        await s.walkMe(c.p, c.yaw, 3); /* from the customers' side of the counter: the wall beside it is drawn but has no collision, so the automatic two-shot stood behind it */
        s.shot({ from: ahead(c.p, c.yaw, -.2, -2.5, 1.62), to: ahead(c.p, c.yaw, 0, -2.35, 1.62), look: ahead(c.p, c.yaw, .72, 0, 1.45), fov: 36, dur: 6, hand: .23 }); const L = g.dialog.ids('m12_clerk'); await s.wait(.35); await s.say(L[0]);
        s.cine.cover([k.a, m.me], { wideFirst: false, side: 1 }); for (const id of L.slice(1)) await s.say(id); await s.wait(.25);
      }); g.flags.dentures = true; m.ctx.player!.give?.('dentadura', 1); m.toast('El del cine insistió. Ahora tienes una dentadura.', 'The man at the cinema insisted. You now own a set of dentures.', { icon: 'question' });
    } },
    { id: 'sotano', async run(m) {
      const g = m.g, c = spot(m, 'cinema'); if (m.resumed) await m.restart(c.p, c.yaw + Math.PI, 'maca'); counter(m); m.music('tension', .5); const st = spot(m, 'stairs_down'), dr = spot(m, 'control_door'), K = control(m), n = (m.vars.watch as number) || 2, W = patrols(m, n); const op = m.npc('op', 'guard1', m.at(K.c.p, K.c.yaw, .15, -.75), K.c.yaw, {}); op.a.play({ clip: 'type_sit', loop: true, upper: true }); const disk = m.item('disk', K.p, K.c.yaw + .4); if (n === 1) m.toast('Arriba siguen aplaudiendo. Abajo queda un solo vigilante.', 'They are still clapping upstairs. Only one guard is left down here.', { icon: 'star', kind: 'good' });
      let quietly = true; new Stealth(m, W, { time: 1.9, over: () => !quietly, seen: w => { quietly = false; w.b.gaze(m.me); m.sfx('whistle_police', w.b.pos); m.fail(T('Te sacaron del brazo, como a una tía en un matrimonio.', 'They walked you out by the arm, like an aunt at a wedding.')); } });
      await m.goTo(st.p, { r: 2.6, by: 'foot', h: 3, goal: T('Baja al sótano sin que te vean', 'Go down to the basement, unseen'), route: false }); await m.goTo(dr.p, { r: 2.4, by: 'foot', h: 2.6, goal: T('Acércate al cuarto de control', 'Get close to the control room'), route: false }); m.goal('Escucha', 'Listen'); await m.say('m12_control'); op.a.stop?.(undefined, .4); m.sfx('door_heavy', dr.p); const kd = spot(m, 'dock_door'); void op.goTo(kd.p, { speed: 1.9 }); await m.until(() => d2(op.pos, K.c.p) > 5 || op.task.k === 'idle', 'he leaves', { do: 'wait' } as any);
      await m.use(K.p, T('Tomar el disco duro', 'Take the hard drive'), { r: 1.9, icon: 'question', goal: T('Toma el disco de Beto', 'Take Beto’s disk'), hold: .5 }); disk.remove(); m.sfx('keys', K.p, { gain: .5 }); quietly = false; g.flags.disk = true; m.sting('discovery');
    } },
    { id: 'salida', nosave: true, async run(m) {
      const g = m.g, K = control(m), dr = spot(m, 'control_door'), kd = spot(m, 'dock_door'), dk = spot(m, 'dock'); if (m.resumed) await m.restart(K.c.p, yawTo(K.c.p, dr.p), 'maca'); for (const k of ['w1', 'w2', 'w3', 'op']) m.leave(k); const cab = await m.cab({ pos: dk.p, yaw: dk.yaw }), teo = m.npc('teo', 'teo', m.at(dk.p, dk.yaw, -1, 2), dk.yaw); teo.sitIn(cab, m.guest(cab, true)); cab.engineOn = true; const y = yawTo(K.c.p, dr.p), z = m.npc('zubiate', 'zubiate', m.at(dr.p, y, -.3), y + Math.PI), a = m.npc('ga', 'guard1', m.at(dr.p, y, .6, -.8), y + Math.PI), b = m.npc('gb', 'guard2', m.at(dr.p, y, .6, .8), y + Math.PI);
      await m.scene('m12_caught', async s => { const L = g.dialog.ids('m12_caught'); m.sfx('door_heavy', dr.p); m.music('tension', .8); s.shot({ from: ahead(K.c.p, y + Math.PI, 1.9, -.7, 1.7), look: z.a, fov: 34, dur: 6, clear: false }); m.faceMe(z.pos); await s.say(L[0]); s.shot(s.cine.single(m.me, z.a, { close: true })); await s.say(L[1]); s.shot(s.cine.single(z.a, m.me, { close: true })); m.sfx('crowd_gasp', dr.p); await s.say(L[2], { fx: 'mega' as any }); z.a.play({ clip: 'look_around', loop: false, upper: true }); m.sfx('crowd_cheer', dr.p, { gain: .6 }); m.sfx('hit_metal', dr.p); await s.wait(.6); }, { end: async () => { const e = m.at(dr.p, yawTo(dr.p, kd.p), 1.4); await m.place(e, yawTo(dr.p, kd.p), { fade: false }); } });
      m.music('chase', .85); g.hud.toast(T('Doscientas personas corren sin saber por qué. Tú sí sabes.', 'Two hundred people are running without knowing why. You do.'), { kind: 'bad' }); for (const q of [z, a, b]) q.put(m.at(dr.p, yawTo(kd.p, dr.p), 3.5 + (q === a ? 1 : q === b ? 1.6 : 0), q === a ? -.8 : .8), yawTo(dr.p, kd.p)); const h = m.hunt([a, b], { lose: 60, speed: 4.4, text: T('Te agarraron en el pasillo de los baños. Qué final.', 'They got you in the corridor by the toilets. What an ending.') });
      await m.goTo(kd.p, { r: 2.4, by: 'foot', h: 3, goal: T('¡Corre al muelle de carga!', 'Run for the loading dock!'), route: false }); await m.getIn(cab, 0, T('Teo tiene el motor prendido', 'Teo has the engine running')); h.stop(); const cars = [0, 1].map(i => { const q = m.road(ahead(cab.pos, cab.yaw ?? 0, -44 - i * 16, i * 3), cab.yaw), v = m.ctx.traffic?.spawnOnRoad?.('suv_apu', cab.pos, { minRoad: 50 + i * 45, maxRoad: 150 + i * 60, hidden: true, paint: BLACK, seed: 120 + i } as any) ?? m.vehicle('sq' + i, 'suv_apu', q.pos, q.yaw, { paint: BLACK, plate: `F7K-42${i}`, seed: 120 + i }); m.cars.set('sq' + i, v); m.npc('sd' + i, i ? 'extra4' : 'extra5', q.pos, 0, { model: 'm_security_01', sex: 'm', seed: 7313 + i } as any).sitIn(v, 0); m.drive(v, { chase: cab, tactic: i ? 'intercept' : 'ram', style: 'race' }); return v; });
      m.side('talk', async s => { await s.until(() => m.speed > 10, 'fast'); await s.wait(2.5); await s.ride('m12_getaway', cab); }); await m.shake(cars, { dist: 170, secs: 4.5, goal: T('Pierde a las dos camionetas', 'Lose the two black cars') }); for (const v of cars) { m.halt(v); g.later.push(v); } m.cars.delete('sq0'); m.cars.delete('sq1'); m.music('calm', .4); m.goal(null); await m.until(() => !g.dialog.now, 'line'); await m.wait(1.4); await rings(m);
    } },
  ],
  after(g) { g.phone.later('noemi', T('El disco pedía clave. Beto dice que es el cumpleaños de Milka. Nadie sabe el cumpleaños de Milka. Vamos por marzo.', 'The disk wanted a password. Beto says it is Milka’s birthday. Nobody knows Milka’s birthday. We are up to March.'), 90); g.phone.later('beto', T('Era el día que la encontré, no el que nació. Doce de agosto. Perdón, estaba dormido.', 'It was the day I found her, not the day she was born. Twelfth of August. Sorry, I was asleep.'), 420); },
};
