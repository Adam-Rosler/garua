// 19 · Novecientas tres — breakfast on the cliff, a picture of everybody from above, and a debt that goes down by one.
import type { MissionDef } from '../mission'; import { HIDDEN, atLarge } from './jose'; import { keepClear } from './stagecraft'; import type { Scr } from '../script'; import type { P3 } from '../types'; import type { Body } from '../cast'; import { T, ahead, d2, floorAt, yawTo } from '../util'; import { airborne, gates, hover, lift, touchdown, wing } from '../flight'; import { Cine } from '../cine';
const UP: P3[] = [[-1005, 79, 559], [-988, 88, 626], [-938, 97, 676], [-985, 103, 612]], HOLD: P3 = [-972, 104, 541];
/** A rough landing leaves the passenger in a physics pose. Release it
 * behind the cut, before the next physics tick can pull him off his mark. */
export function stagePassenger(teo: Body, mark: P3, yaw: number) {
  teo.stop();
  teo.leaveSeat();
  const a = teo.a;
  a.brain = 'game';
  if (a.ragdoll || a.gettingUp) {
    a.stun = 0;
    a.revive?.();
    if (a.gettingUp) {
      a.clear?.();
      a.anchor = null;
      a.gettingUp = false;
    }
  }
  teo.put(mark, yaw);
}

/** Keep the table and the whole group on the launch side of the hedge. */
function lawn(m: Scr) { const L = m.g.places.at('launch'), y = L.yaw, c = m.at(L.p, y, -12, 15.6); return { L, y, c, at: (f: number, r: number) => m.at(c, y, f, r) }; }
/** The school keeps a canopy standing on this lawn with nobody under it. Its
 * helpers have let it down this morning: it would stand over the table and in
 * front of everybody in the last picture. Up again once the chapter is over. */
const lowered = new Set<string>();
function clearSky(m: Scr, c: P3) {
  const g = m.g, W: any = m.ctx.world;
  const lower = () => {
    for (const r of [...W?.propsNear?.(c, 30) ?? []]) {
      if (r.model !== 'paraglider_canopy' || r.state !== 'up' || typeof r.key !== 'string') continue;
      W.removeProp?.(r); lowered.add(r.key);
    }
  };
  // The lawn may still be loading when the stage begins.
  let t = 0; lower(); m.f.every(dt => { if ((t += dt) > .5) { t = 0; lower(); } });
  // The next stage follows at once: nothing goes up and down in between.
  m.f.defer(() => g.after(2, () => {
    if (g.mission?.id === 'm19') return;
    for (const key of lowered) W?.restoreProp?.(key);
    lowered.clear();
  }));
}
function breakfast(m: Scr) {
  const g = m.g, { c, y, at } = lawn(m), H = .88 - .13; clearSky(m, c); m.prop('dining_table_a', c, y, { own: true }); const top = (f: number, r: number): P3 => { const p = ahead(c, y, f, r) as P3; p[1] = c[1] + H; return p; }; for (const [model, f, r, a] of [['ph:thermos_a', .1, -.1, 0], ['bread_basket', -.12, .45, .4], ['cup', .38, .3, 1], ['cup', -.4, -.35, 2.2], ['cup', .35, -.7, 3], ['coffee_cup', -.35, .85, .3], ['plates_stack', .15, .9, 0], ['ph:jug_ceramic', .02, -.55, 1.2]] as const) m.prop(model, top(f, r), y + a, { own: true, solid: false });
  const S: [string, number, number, number][] = [['elvira', 0, -1.75, 1.57], ['chato', 1.15, .45, Math.PI]], B: Record<string, Body> = {}; for (const [id, f, r, a] of S) { const p = at(f, r), yy = y + a; m.prop('plastic_chair', p, yy, { own: true, solid: false }); B[id] = m.npc(id, id, p, yy); B[id].sit(p, yy, 'sit_chair_idle_neutral_01'); } for (const [f, r, a] of [[1.15, -.5, Math.PI], [-1.15, .5, 0], [-1.15, -.5, .1]]) m.prop('plastic_chair', at(f, r), y + a, { own: true, solid: false });
  B.tello = m.npc('tello', 'tello', at(4.6, -3.2), y, { gaze: false }); B.noemi = m.npc('noemi', 'noemi', at(5.4, 3.4), y + .3); B.beto = m.npc('beto', 'beto', at(8.6, .6), y); B.beto.style = undefined; B.teo = m.npc('teo', 'teo', at(-1.7, -1.7), y + .5); const wp = at(-3.4, 5.2), wy = y + 2.2; m.prop('cart_emoliente', wp, wy, { own: true, solid: true }); B.wili = m.npc('wili', 'wili', m.at(wp, wy, -1), wy); B.noemi.a.play({ clip: 'write', loop: true, upper: true }); try { g.milka.sit(at(-1.15, .5).map((v, i) => i === 1 ? v + .45 : v) as P3, y); } catch { } const st: any = (m.ctx.fx as any)?.emitter?.('steam_food', { pos: ahead(wp, wy, .1, 0, 1.4), scale: .8 }); m.f.defer(() => st?.stop?.()); return B;
}
export const m19: MissionDef = {
  id: 'm19', n: 19, act: 3, title: T('Novecientas tres', 'Nine Hundred and Three'), brief: T('Una foto de todos. Desde arriba', 'A picture of all of us. From up there'), who: 'maca', giver: 'beto', at: g => g.places.p('para_walk'), yaw: -.913, need: ['m18'], auto: true, reward: 0, respect: 10, rep: { malecon: 6, centro: 6, santacruz: 6 }, start: T('Ir a desayunar', 'Go to breakfast'),
  stages: [
    { id: 'desayuno', async run(m) {
      const g = m.g, save = g.flags.ending !== 'justice', q = lawn(m); if (!g.hud.black) await m.black(true, .4); m.hour(6.3); m.ctx.env.setWeather('haze', 0, 6); await m.place(q.at(-3.4, -1.2), q.y, { fade: false }); const B = breakfast(m); m.music('sad', .5);
      await m.scene('m19_news', async s => { const N = g.dialog.ids(save ? 'm19_news_save' : 'm19_news_justice'); void g.hud.card({ title: T('Domingo, 6:15', 'Sunday, 6:15 a.m.'), sub: T('Malecón de Miraflores', 'Malecón, Miraflores'), kind: 'place', dur: 5 }); s.shot({ from: [-1010, 118, 700], to: [-985, 104, 672], look: [-846, 62, 612], fov: 46, fovTo: 40, dur: 13, clear: false }); await s.wait(1.2); await s.say(N[0], { fx: 'radio' }); s.shot({ from: ahead(q.c, q.y, -11, 6, 2.6), to: ahead(q.c, q.y, -8, 4, 2.1), look: ahead(q.c, q.y, 1, 0, 1), fov: 42, dur: 12, clear: false }); await s.say(N[1], { fx: 'radio' }); m.music('calm', .7); const L = g.dialog.ids('m19_table'); m.sfx('bottle_clink', q.c, { gain: .3 }); s.cine.cover([B.elvira.a, B.chato.a, m.me], { wideFirst: true }); await s.wait(.4); await s.say(L[0]); s.shot(s.cine.single(B.chato.a, B.elvira.a, { close: true })); await s.say(L[1]); s.shot(s.cine.single(B.elvira.a, B.chato.a, { close: true })); await s.say(L[2]); B.chato.play('gestic_laugh_low', { upper: true }); await s.wait(1.2); });
      const near = (b: Body) => b; m.goal('Saluda a todos. Hoy nadie te apura', 'Say hello to everybody. Nobody is rushing you today'); const seen = new Set<string>(); await m.collect([{ id: 'tello', pos: () => near(B.tello).pos, label: T('Hablar con Tello', 'Talk to Tello'), icon: 'person', r: 2.4 }, { id: 'noemi', pos: () => near(B.noemi).pos, label: T('Hablar con Noemí', 'Talk to Noemí'), icon: 'person', r: 2.4 }], async (id, s) => { seen.add(id); const ref = id === 'tello' ? (save ? 'm19_tello_save' : 'm19_tello_justice') : 'm19_noemi', guest = B[id];
        // Tello knows who paid. With José already dealt with there is nothing to add.
        const more = id === 'tello' && atLarge(m) ? [save ? 'm19_jose_save' : 'm19_jose_justice', 'm19_jose'] : [];
        await s.scene(ref, async shot => {
        // The interaction can finish on the same spot as the guest. Face
        // them from the lawn so their first words have a readable two-shot.
        const mark = m.at(guest.pos, guest.a.yaw ?? q.y, 1.65, .16);
        await shot.walkMe(mark, yawTo(mark, guest.pos), 2.8);
        shot.cine.cover([guest.a, m.me], { wideFirst: true }); await shot.wait(.35);
        await shot.say(ref); for (const r of more) { await shot.wait(.4); await shot.say(r); } await shot.wait(.25);
      }); });
      m.goal('Beto está al borde del césped, mirando el cielo', 'Beto is at the edge of the lawn, looking at the sky'); await m.talk(B.beto, T('Hablar con Beto', 'Talk to Beto'), { icon: 'photo' });
      await m.scene('m19_last', async s => { const L = g.dialog.ids('m19_last'), at = q.at(8.6, -.9); await s.walkMe(at, yawTo(at, B.beto.pos), 3); s.f.defer(() => B.teo.stop()); void B.teo.goTo(q.at(7.2, -.4), { yaw: q.y + .3, straight: true }); s.cine.cover([B.beto.a, m.me], { wideFirst: true }); await s.say(L[0]); s.shot(s.cine.single(m.me, B.beto.a, { close: true })); await s.wait(.5); await s.say(L[1]); s.shot({ from: ahead(m.pos, q.y, 2.6, .9, 1.6), to: ahead(m.pos, q.y, 2.2, .7, 1.6), look: B.teo.a, fov: 34, dur: 5, clear: false, aperture: .5, focus: B.teo.a }); await s.wait(.6); await s.say(L[2]); s.shot(s.cine.single(m.me, B.teo.a, { close: true })); await s.wait(.9); await s.say(L[3]); s.shot({ from: ahead(m.pos, q.y, -7, 2.4, 1.7), to: ahead(m.pos, q.y, -5, 1.6, 1.9), look: ahead(m.pos, q.y, 20, 0, 1), fov: 44, dur: 4, clear: false }); await s.wait(1.8); });
    } },
    { id: 'foto', nosave: true, async run(m) {
      const g = m.g, q = lawn(m), P: any = m.ctx.player, r = q.L.p, y = q.L.yaw; if (m.resumed) { if (!g.hud.black) await m.black(true, .3); m.hour(6.5); m.ctx.env.setWeather('haze', 0, 6); await m.place(m.at(r, y, -1), y); } const B = breakfast(m), teo = B.teo, group = q.at(3.4, 0), ids = ['elvira', 'chato', 'tello', 'noemi', 'beto', 'wili']; m.music('finale', .55); const laid = m.wing(m.at(r, y, -1.5), y, 'teo'); await m.goTo(r, { r: 2.4, by: 'foot', goal: T('Ponte el arnés. Teo va de pasajero', 'Put on the harness. Teo is the passenger'), icon: 'paraglider', route: false }); m.goal('Mantén W: levanta la vela y corre', 'Hold W: raise the wing and run'); let idle = 0;
      // They fly this one. A second one would still lie here when they land.
      laid.remove(); await P.launchGlider({ pos: r, yaw: y, passenger: teo.a });
      await m.f.step('launch', m.f.until(() => { const G = P.glide; if (P.mode !== 'glide') { if ((idle += m.ctx.time.dt) > 1.5) { idle = -3; void P.launchGlider({ pos: r, yaw: y, passenger: teo.a }); } return false; } return !G?.phase || G.phase === 'fly'; }, 'launch'), { do: 'script', tick: () => { if (g.testing && P.glide?.phase && P.glide.phase !== 'fly') void P.launchGlider({ pos: ahead(r, y, 34, 0, 9), yaw: y, passenger: teo.a, air: true }); } });
      // everybody walks out onto the grass and looks up
      ids.forEach((id, i) => { const b = B[id], p = q.at(3.4 + (i % 2) * 1.1, (i - 2.5) * .95); b.standUp(); void b.goTo(p, { speed: 1.5, yaw: y, straight: true }).then(ok => { if (!ok || !m.f.alive) return; b.gaze(m.me); b.a.play({ clip: 'wave', loop: true, upper: true, fade: .4 }); }); }); m.f.defer(m.ctx.events.on('touchdown', (e: any) => { if (e.who === m.me && !m.vars.landing) m.fail(T('Aterrizaste sin la foto. Teo dice que esa no cuenta.', 'You landed without the picture. Teo says that one does not count.')); })); m.goal('Sube por el viento del malecón', 'Climb on the wind of the malecón'); await gates(m, UP, { r: 17, help: 1.4, label: T('Aire que sube', 'Rising air') });
      m.mark({ pos: HOLD, r: 8, kind: 'air', icon: 'photo' }); m.goal('Da la vuelta sobre el parque', 'Turn back over the park'); const up = lift(m, () => HOLD[1] + 1); await m.f.step('hold', m.f.until(() => Math.hypot(m.pos[0] - HOLD[0], m.pos[2] - HOLD[2]) < 38, 'hold'), { do: 'reach', pos: () => HOLD, r: 6, by: 'glide', h: 12 }); up(); const free = hover(m, HOLD, 5); const mid = (): P3 => [group[0], group[1] + 1.1, group[2]]; await m.photos([{ id: 'todos', pos: mid, size: 5.6, name: T('Todos', 'Everybody'), slack: 8, min: .16 }], { from: () => { const e = Cine.eye(m.me); return [e[0], e[1] + .05, e[2]]; }, yaw: yawTo(HOLD, group), pitch: -.62, zoom: [12, 40], canClose: false, hint: T('Todos en la foto. Hasta don Wili', 'Everybody in the picture. Even Don Wili') }); free(); g.flags.familyPhoto = true; m.sting('discovery'); ids.forEach(id => B[id].a.play({ clip: 'cheer', loop: false }));
      m.vars.landing = true;
      // The last pictures are on this grass. Walkers leave it during the descent.
      keepClear(m, q.at(6, 2.2), 6.5);
      const land = m.p('para_landing'), W = wing(m); if (W) { W.v[0] *= .6; } m.mark({ pos: land, r: 5, kind: 'car', icon: 'paraglider', label: T('Aterrizaje', 'Landing') }); m.goal('Aterriza en el césped: S para frenar justo antes de tocar', 'Land on the lawn: S to brake just before touching down'); const e = await touchdown(m, land); void e; await m.frame(); m.goal(null); await m.wait(1); if (d2(m.pos, group) > 45 || Math.abs(m.pos[1] - group[1]) > 8) await m.place(q.at(7, 1.5), y + Math.PI);
      await m.scene('m19_end', async s => {
        const L = g.dialog.ids('m19_last'), w = B.wili, mark = q.at(6.4, 2.6);
        const toGroup = yawTo(mark, group);
        // The landing already streamed the lawn. Cut straight to the pair,
        // without a second curtain or a different mark during a replay.
        s.cine.holdEntry();
        await s.place(mark, toGroup, { fade: false });
        // A blocked mark can put Maca on Wili's intended spot. Stage the
        // others relative to her actual landing, including on the single.
        const me = m.pos, wili = m.at(me, toGroup, 1.65);
        // A skipped goodbye can leave Teo heading to Beto. Stop the old
        // paths before placing the three people on their final marks.
        const axis = yawTo(wili, me), passenger = m.at(me, axis, -.1, -1.1);
        stagePassenger(teo, passenger, yawTo(passenger, wili));
        teo.gaze(w.a);
        // Beto's place in the group is right beside this lens, and he waves.
        // Noemí's is between it and Maca.
        B.beto.stop(); B.beto.put(q.at(1.9, .3), y);
        B.noemi.stop(); B.noemi.put(q.at(2.9, -1.5), y);
        w.stop();
        w.put(wili, axis);
        w.gaze(m.me);
        const meActor = m.me, expression = meActor.expression;
        s.f.defer(() => { meActor.expression = expression; });
        meActor.expression = 'smile';
        m.me.play({ clip: 'laugh', upper: true, loop: false });
        // The landing view holds until the pair is ready. Only when it is
        // unusable, or the ground is still loading after a second and a half,
        // is the camera already on Maca. Then let her smile register
        // before widening to Teo. Keep the same cue for Wili.
        const smile = g.time, started = s.cine.shotNow?.focus === meActor;
        const pair = d2(mark, me) <= 1.2;
        if (started && pair) await s.wait(.65);
        if (pair) s.shot({
          subjects: [meActor, teo.a], from: ahead(wili, axis, -1.25, 1.06, 1.61), to: ahead(wili, axis, -1.04, .96, 1.61),
          look: ahead(me, axis, 0, -.49, 1.47), fov: 29, dur: 4, clear: false, aperture: .48, focus: m.me });
        else if (!started) s.shot(s.cine.single(meActor, null, { close: true }));
        await s.wait(Math.max(0, 2.1 - (g.time - smile)));
        s.shot(s.cine.single(w.a, m.me, { close: true })); await s.say(L[4]); s.shot({ from: ahead(q.c, y, -14, 0, 3), to: ahead(q.c, y, -30, -6, 19), look: ahead(q.c, y, 26, 0, 2), fov: 48, dur: 11, ease: 'io', clear: false }); ids.concat('teo').forEach(id => { B[id]?.gaze(null); }); m.sfx('gull_call', ahead(q.c, y, 40)); await s.wait(7.5); await s.black(true, 1.1); });
      m.vars.stats = [{ label: T('Vuelos de Teo', 'Teo’s flights'), value: '903' }, { label: T('Sonrisas que debes', 'Smiles you owe'), value: '39' }, { label: T('Personas en la foto', 'People in the picture'), value: '6' }]; void floorAt;
    } },
  ],
  after(g) { g.flags.flights = 903; g.flags.smiles = 39; g.flags.storyDone = true; if (!g.flags.joseEnding) g.phone.later('tello', T('Farallón pagaba peaje. Ya sé a quién. Abre Historias de Lima en la Agenda y busca La función fantasma.', 'Farallón paid somebody to pass. I know who. Open Lima stories in your Agenda and look for The phantom show.'), 35), g.phone.later(HIDDEN, T('Bonita foto, mi amor. Salieron todos. Cuídamelos. José.', 'Lovely picture, darling. Everybody is in it. Look after them for me. José.'), 90); g.stat('flightsCount', 1); const U: any = g.ctx.ui, serial = g.hud.fadeSerial; void Promise.resolve().then(() => U?.credits?.()).catch(() => { }).finally(() => { void g.hud.releaseFade(serial, .65); }); g.phone.later('beto', T('Imprimí la foto. Salimos todos. Tú sales arriba, en la sombra de la vela. Es la mejor.', 'I printed the picture. We are all in it. You are up there, in the shadow of the wing. It is the best one.'), 60); g.phone.later('elvira', T('El café se enfría y la ciudad sigue necesitando taxis. Y mandados.', 'The coffee is getting cold and the city still needs taxis. And errands.'), 150); },
};
