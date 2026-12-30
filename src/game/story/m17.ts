// 17 · La noche de la garúa — one park, forty minutes, a wedding on photo number twelve, a gentleman who does not evacuate but withdraws, and a cart that is thirty years old.
import { nameplate } from '../live/sabor/plate';
import { quiet } from '../flow'; import type { SayOpt } from '../dialog';
import type { MissionDef } from '../mission'; import { type Scr, standingMark } from '../script'; import type { Actor } from '../../core/types'; import type { P3 } from '../types'; import { T, ahead, d2, floorAt, yawTo } from '../util'; import * as S from './sets'; import { carried, crackLine, hold, keepClear, lamp, pushCart, tremor } from './stagecraft';
/** how many are still in the park; the thin line shrinks with them */
const people = (m: Scr, n: number, of: number) => m.g.hud.bar({ v: Math.max(0, n / of), ...(n === 1 ? T('Queda una persona en el parque', 'One person left in the park') : T(`Quedan ${n} personas en el parque`, `${n} people left in the park`)) });
const spot = (m: Scr, id: string): P3 => { const p = S.pos(m.g, 'marea', id); return [p[0], floorAt(m.ctx, p[0], p[2], p[1] + .6), p[2]]; };
/** the round place with the sculpture (looked up at every stage) */ const MID: P3 = [-838.1, 68.6, 619.8];
/** police at the bridge end, tape, a kerb kept free for the combis */
function scenery(m: Scr) {
  const g = m.g; { const c = spot(m, 'mid'); for (let i = 0; i < 3; i++) MID[i] = c[i]; } const k = g.places.at('marea_kerb'), b = S.at(g, 'villena', 'n0'), y = k.yaw, v = m.vehicle('patrol', 'police_apu', ahead(k.p, y, -17), y, { mode: 'parked', locked: true, seed: 71 }), w = m.vehicle('patrol2', 'police_puquio', m.at(b.p, .563, -7, 3), .563 + 1.2, { mode: 'parked', locked: true, seed: 72 }); for (const c of [v, w]) { (c as any).lightbar = true; (c as any).headlights = 3; } const T0: any = m.ctx.traffic, N: any = m.ctx.peds; for (const [sv, o] of [[T0, { x: k.p[0], z: k.p[2], r: 34 }], [T0, { x: b.p[0], z: b.p[2], r: 26 }], [N, { x: MID[0], z: MID[2], r: 62 }]] as const) try { const h = sv?.block?.(o); m.f.defer(() => h?.remove?.()); } catch { } for (const r of [-3.2, 0, 3.2]) m.prop('traffic_cone', m.at(b.p, .563, -11, r), 0); m.prop('construction_fence', m.at(b.p, .563, -13, 2), .563); m.prop('construction_fence', m.at(b.p, .563, -13, -1.8), .563); return { k, y, v };
}
// Group and bus tasks can finish as soon as the player acts. Their last
// words run on the stage so control and the countdown never wait for speech.
// Everything called out across the park takes its turn here: one voice at a
// time, never during a conversation, and a started line is always finished.
function departureCalls(m: Scr) {
  let last = Promise.resolve(), waiting = 0, speaking = false;
  const say = (ref: string, o: SayOpt & { /** just before the first word */ start?(): void } = {}) => {
    const { start, ...opt } = o;
    waiting++;
    last = last.then(async () => {
      try {
        if (m.inScene) await m.until(() => !m.inScene, 'after the conversation');
        speaking = true;
        start?.();
        await m.say(ref, opt);
      } finally { waiting--; speaking = false; }
    });
    quiet(last);
    return last;
  };
  return {
    say,
    /** nobody is calling out and nobody is waiting to */
    get idle() { return waiting === 0; },
    /** in a conversation, before the first word: let the call that is already going end */
    hush: (s: Scr) => s.until(() => !speaking, 'the call ends'),
    async finish() {
      let current: Promise<void>;
      do {
        current = last;
        await current;
      } while (last !== current);
    },
  };
}

/** the three of them who run this: Tello at the bridge, Noemí with the numbers, Teo with the megaphone */
function staff(m: Scr) { const k = m.g.places.at('marea_kerb'), y = k.yaw, wl = m.at(k.p, y, -2.2, 6.6), us = m.at(k.p, y, -5.2, 2);
  /* the work light of the police: without it whoever faces the park has only the headlights behind them */ carried(m, 'flood', [wl[0], floorAt(m.ctx, wl[0], wl[2], wl[1] + .6), wl[2]], yawTo(wl, us), .3);
  const te = m.npc('tello', 'tello', m.at(k.p, y, -6, 1.6), y - 1.57, { gaze: true }), no = m.npc('noemi', 'noemi', m.at(k.p, y, -4.3, 2.2), y - 1.9, { gaze: true }); return { te, no }; }
export const m17: MissionDef = {
  id: 'm17', n: 17, act: 3, title: T('La noche de la garúa', 'The Night of the Garúa'), brief: T('Saca a todos del parque', 'Get everybody out of the park'), who: 'maca', giver: 'tello', at: g => g.places.p('marea_kerb'), yaw: .645, need: ['m16'], auto: true, reward: 0, respect: 9, rep: { malecon: 12, centro: 4 }, start: T('Evacuar el parque', 'Evacuate the park'),
  stages: [
    { id: 'cordon', async run(m) {
      const g = m.g; await m.black(true, .4); m.hour(21.95); m.weather('garua', 2); const k = g.places.at('marea_kerb'), y = k.yaw; await m.place(m.at(k.p, y, -5, 3.4), y + 1.57, { fade: false }); const sc = scenery(m), { te, no } = staff(m); void sc; m.vehicle('cab17', 'old_sedan', ahead(k.p, y, 9), y, { mode: 'parked', seed: 5, locked: true }); const c = m.crowd('show', MID, 40, 13), me = m.me; m.music('tension', .5);
      await m.scene('m17_cordon', async s => { const L = g.dialog.ids('m17_cordon'); s.shot({ from: [MID[0] + 34, MID[1] + 15, MID[2] - 26], to: [MID[0] + 22, MID[1] + 6, MID[2] - 17], look: [MID[0], MID[1] + 3.4, MID[2]], fov: 44, fovTo: 38, dur: 7.5, hand: .25 }); void g.hud.card({ title: T('Sábado, 22:00', 'Saturday, 10 p.m.'), sub: T('Parque del Amor', 'Parque del Amor'), kind: 'place', dur: 4 }); await s.wait(5); s.shot({ from: ahead(sc.v.pos, y, 5.5, 2.4, 1.2), to: ahead(sc.v.pos, y, 5, 1.5, 1.35), look: te.a, fov: 36, dur: 5, clear: true }); await s.say(L[0]); s.cine.cover([te.a, me, no.a], { wideFirst: false }); await s.say(L[1]); s.shot(s.cine.single(no.a, me, { close: true })); await s.wait(.4); await s.say(L[2]); s.shot(s.cine.single(me, null, { dur: 3.5 })); await s.wait(1.6); }); void c;
    } },
    { id: 'evacuar', async run(m) {
      const g = m.g, k = g.places.at('marea_kerb'), y = k.yaw, out = m.at(k.p, y, 0, 1.2); if (m.resumed) await m.place(m.at(k.p, y, -5, 3.4), y + 1.57); m.hour(21.95); m.weather('garua', 5); scenery(m); const { no } = staff(m); void no; m.music('chase', .55); const L = g.dialog.ids('m17_megaphone'), shout = g.dialog.ids('m17_clear');
      
      // The four conversations need their ground before anybody is given a
      // place in the park. Each patch opens again when its people leave.
      const bench = S.at(g, 'marea', 'banco15'), pier = spot(m, 'p10'), toMid = yawTo(pier, MID);
      const set = { wedding: keepClear(m, spot(m, 'm5'), 4.6), elders: keepClear(m, ahead(bench.p, bench.yaw, 1.6), 4.2),
        wili: keepClear(m, m.at(pier, toMid, -.8, .7), 4.6), listener: keepClear(m, spot(m, 'p8'), 3.8) };
      const teo = m.npc('teo', 'teo', m.at(spot(m, 'm0'), 1.57, 1.6), 1.57), folks: Actor[] = m.crowd('show', MID, 40, 13).slice(); hold(m, teo, 'ph:megaphone'); let n = folks.length + 8, done = 0, busy = false; const total = n, away = [ahead(k.p, y, 74, -6), ahead(k.p, y, -70, -6), ahead(k.p, y, 48, -9)], show = () => people(m, Math.max(1, n), total); show(); m.f.defer(() => g.hud.bar(null));
      /** the next `c` people understand and go; they thin out along the avenue */
      const leave = (c: number) => { const P: any = m.ctx.peds; for (let i = 0; i < c && folks.length; i++) { const a = folks.splice(Math.floor(folks.length * ((i * .37) % 1)), 1)[0], to = away[i % 3]; g.after(i * .5, () => { if (a.removed) return; const p = m.at(to, y, (i * 1.7) % 8 - 4, (i * 1.3) % 4 - 2); if (P?.order && !(m.people.has(a.name) || (a as any).brain === 'game')) Promise.resolve(P.order(a, { goTo: p, run: true })).catch(() => { }); else { for (const b of m.people.values()) if (b.a === a) void b.goTo(p, { run: true }); } if (m.f.alive) { n--; show(); } }); } };
      const gone = (c: number) => { n -= c; show(); }; const cd = m.countdown(480, T('La grieta', 'The crack'), T('No alcanzó el tiempo. Todavía había gente en el parque.', 'There was not enough time. There were still people in the park.'));
      m.goal('Saca a todos del parque: la boda, los señores, don Wili y el chico de la baranda', 'Get everybody out: the wedding, the gentlemen, Don Wili and the man at the railing');
      const departures = departureCalls(m);
      m.side('megaphone', async s => {
        for (let i = 0; i < L.length; i++) {
          await s.wait(i ? 24 : 5);
          await s.until(() => !s.inScene && !busy && departures.idle, 'quiet');
          await departures.say(L[i], { fx: 'megaphone', start: () => {
            teo.gaze(ahead(teo.pos, 1.57 + i, 9));
            teo.play('talk_excited', { upper: true, loop: true });
          } });
          teo.a.stop?.(undefined, .4);
          leave(i ? 5 : 8);
        }
      });
      m.side('shout', async s => {
        for (const id of shout) {
          await s.wait(31);
          await s.until(() => !s.inScene && !busy && departures.idle && !m.ctx.audio?.['speaking'], 'quiet');
          await departures.say(id);
          leave(3);
        }
      });
      m.side('crack', async s => { await s.until(() => done >= 2, 'two groups'); await s.wait(3); await s.until(() => !s.inScene && !busy, 'quiet'); tremor(m, .75, { at: m.pos, lamps: true }); crackLine(m, [spot(m, 'p1'), ahead(spot(m, 'p3'), 1.2, 5), ahead(spot(m, 'p5'), 1.9, 6), spot(m, 'p7')], 9); await s.wait(2.2);
        // Line by line: whoever starts talking to somebody now hears the rest later.
        await Promise.all(g.dialog.ids('m17_crack').map(id => departures.say(id, { fx: 'radio' }))); if (cd.left > 240) cd.add(240 - cd.left); m.toast('Tienes menos tiempo del que dijeron.', 'You have less time than they said.', { kind: 'bad' }); leave(8); let i = 0; for (; ;) { await s.wait(19 + (i++ % 3) * 5); if (!s.inScene) tremor(m, .3 + (i % 3) * .12, { lamps: i % 2 === 0 }); } });
      const wedding = async (s: Scr) => { const p = spot(m, 'm5'), f = yawTo(p, MID), br = s.npc('bride', 'bride', m.at(p, f, 1.5, .4), f + Math.PI), gr = s.npc('groom', 'groom', m.at(p, f, 1.5, -.35), f + Math.PI), ph = s.npc('photographer', 'photographer', m.at(p, f, -1.8), f); br.a.play({ clip: 'idle_neutral_03', loop: true }); ph.play('photo', { loop: true, upper: true }); await s.talk(ph, T('Interrumpir la boda', 'Interrupt the wedding'), { icon: 'photo', enabled: () => !busy }); busy = true; await s.converse('m17_wedding', [br, gr, m.me], { wide: false, before: async shot => {
        // The interaction is on the photographer. Step out alongside him
        // before the couple looks up, leaving a clear reverse on Maca.
        const mark = m.at(p, f, -.58, 1.06);
        await shot.walkMe(mark, yawTo(mark, br.pos), 2);
        // All three stand still while the loudspeakers finish.
        shot.cine.cover([br.a, gr.a, m.me], { wideFirst: true }); await shot.wait(.35);
        await departures.hush(shot);
      } }); busy = false; set.wedding(); for (const [b, r] of [[br, .5], [gr, -.5]] as const) void b.goTo(m.at(out, y, 34, r), { run: true }); void ph.goTo(m.at(out, y, 30, 1.6), { speed: 4 }); departures.say('m17_wedding_go'); gone(3); leave(9); done++; };
      const elders = async (s: Scr) => {
        // These three seats face the path on the lower level. Adjacent
        // anchors 11 and 12 are buried in the upper promenade.
        const seats = ['banco15', 'banco14', 'banco16'].map(i => S.at(g, 'marea', i));
        const E = seats.map((q, i) => {
          // The landmark marks the cushion. The animation root is at the feet.
          const feet = ahead(q.p, q.yaw, .06, 0, q.real ? -.44 : 0);
          const b = s.npc('elder' + i, i ? 'extra' : 'elder', feet, q.yaw, i ? { model: undefined as any, sex: 'm', age: 'old', seed: 8810 + i * 7, name: 'Señor' } : {});
          b.sit(feet, q.yaw, undefined, .44);
          return b;
        });
        const e = E[0];
        await s.talk(e, T('Hablar con los señores', 'Talk to the gentlemen'), { icon: 'person', enabled: () => !busy });
        busy = true;
        E.forEach((b, i) => {
          const seat = seats[i], p = standingMark(s.ctx, ahead(b.pos, seat.yaw, .72));
          b.standUp();
          b.put(p, yawTo(p, s.pos));
        });
        await s.converse('m17_elders', [e, m.me], { wide: false, before: async q => {
          // An arm's length more than for talking: she speaks with both
          // hands. The lamps of the park are all behind the two of them.
          const y = seats[0].yaw, me = standingMark(s.ctx, ahead(e.pos, y, 1.35, -.45));
          lamp(m, ahead(e.pos, y, .8, .2, 2.7) as P3, 6);
          e.put(e.pos, yawTo(e.pos, me));
          await q.walkMe(me, yawTo(me, e.pos), 2); await departures.hush(q);
        } });
        set.elders();
        const P: any = m.ctx.player; let far = false; s.f.every(() => { if (!busy) return false; if (d2(e.pos, m.pos) < 3.4) P?.foot?.slow?.(.36, .2); }); e.follow(m.me, .85, false, true); E[1].follow(e.a, 1.5, false, true); E[2].follow(E[1].a, 1.4, false, true);
        s.side('walk', async q => {
          const lines = g.dialog.ids('m17_elder_walk');
          for (let i = 0; i < lines.length; i++) {
            await q.wait(i ? 9 : 6);
            await q.until(() => !q.inScene, 'quiet');
            if (!busy) return;
            await departures.say(lines[i]);
          }
        });
        s.f.every(() => { if (!busy) return false; const d = d2(e.pos, m.pos); if (d > 9 !== far) { far = d > 9; if (far) m.toast('El señor va a su paso. Espéralo.', 'The gentleman walks at his own pace. Wait for him.'); } }); await s.goTo(out, { r: 6, by: 'foot', with: [e], goal: T('Acompaña a los señores hasta la avenida. Sin apurarlos', 'Walk the gentlemen to the avenue. Do not rush them'), icon: 'person' }); busy = false; E.forEach((b, i) => { void b.goTo(m.at(out, y, 22 + i * 1.6, -1), { speed: 1.2 }); }); gone(3); leave(3); done++; m.goal('Sigue sacando gente del parque', 'Keep getting people out of the park'); };
      const wili = async (s: Scr) => { const p = spot(m, 'p10'), f = yawTo(p, MID), cart = s.prop('cart_emoliente', p, f, { own: true, moving: true, solid: false }).ref; const name = nameplate(m.g, cart.pos, f, 'Don Wili'); s.f.defer(() => name.remove()); s.f.every(() => name.move(cart.pos, cart.yaw));
        // Keep the handle free for Maca so the cart stays in place
        // when the conversation hands control back to the player.
        const handle = m.at(p, f, -1.02), vendor = m.at(p, f, -.64, 1.53);
        const w = s.npc('wili', 'wili', vendor, yawTo(vendor, handle)); const st = m.ctx.fx?.emitter?.('steam_food', { pos: ahead(p, f, .1, 0, 1.4), scale: .8 } as any) as any; s.f.defer(() => st?.stop?.()); s.f.every(() => { if (st) st.pos = [cart.pos[0], cart.pos[1] + 1.4, cart.pos[2]]; }); await s.talk(w, T('Hablar con don Wili', 'Talk to Don Wili'), { icon: 'person', enabled: () => !busy }); busy = true; await s.converse('m17_wili', [w, m.me], { wide: true, side: -1, before: async shot => {
          await shot.walkMe(handle, yawTo(handle, w.pos), 2.8);
          await departures.hush(shot);
        } }); set.wili(); m.me.yaw = f; if (g.testing) cart.move(ahead(m.pos, f, 1), f); w.follow(m.me, 2.1, true, true);
        // Both of his stories belong to the walk. At a brisk pace the cart
        // arrives during the second, so they are finished on the stage and
        // the way is free meanwhile. A slow push has time for the third.
        const stories = g.dialog.ids('m17_wili_walk'); let told = 0;
        const tell = () => departures.say(stories[told++]);
        s.side('cart stories', async q => { while (told < stories.length) { await tell(); await q.wait(9); } });
        await pushCart(s, cart, m.at(out, y, -2.6, .4), { goal: T('Empuja el carrito de don Wili hasta la avenida', 'Push Don Wili’s cart to the avenue'), label: T('El carrito', 'The cart'), r: 3 });
        while (told < 2) tell();
        busy = false; w.stop(); void w.goTo(m.at(cart.pos, y, -1.1), { yaw: y }); g.flags.wiliCart = true; gone(1); leave(3); done++; m.goal('Sigue sacando gente del parque', 'Keep getting people out of the park'); };
      const listener = async (s: Scr) => { const p = spot(m, 'p8'), sea = yawTo(MID, p), b = s.npc('listener', 'listener', ahead(p, sea, 1.3), sea); b.play('lean_rail', { loop: true }); await s.use(() => b.pos, T('Tocarle el hombro', 'Tap him on the shoulder'), { r: 2, icon: 'person', enabled: () => !busy, priority: 3 });
        // Reserve the scene during the shoulder tap. Otherwise a second
        // interaction can take the camera while this animation is playing.
        busy = true;
        // The prompt can be reached from the very same patch of pavement
        // as the listener. Leave room for the tap and his turn from the sea.
        if (d2(m.pos, b.pos) < .85) {
          const mark = m.at(b.pos, sea, -1.02, .32);
          await s.walkMe(mark, yawTo(mark, b.pos), 1.4);
        }
        s.faceMe(b.pos);
        s.me.play({ clip: 'knock', loop: false, fade: .2 });
        await s.wait(.9);
        b.a.stop?.(undefined, .2);
        b.a.play({ clip: 'hit_body_b', loop: false, fade: .08, speed: .85 });
        m.sfx('gasp_f', b.pos, { pitch: .72 });
        await s.converse('m17_listener', [b, m.me], { before: async q => { await b.turnTo(q.pos); await departures.hush(q); } });
        busy = false; set.listener();
        // Both exits share the path through the bench conversation. Pass
        // on its park side, then rejoin the normal evacuation route.
        const exit = m.at(out, y, 40, 0);
        const path = s.ctx.nav?.walkRoute?.(b.pos, exit)?.map(p => d2(p, bench.p) < 6
          ? standingMark(s.ctx, m.at(p, bench.yaw, 2.8)) : p);
        void b.goTo(exit, { run: true, path });
        gone(1); leave(4); done++;
      };
      await m.all(wedding, elders, wili, listener); cd.stop(); m.goal(null); leave(folks.length);
      // A shout may be ready just as the photographer starts speaking.
      await m.wait(1.4);
      // This includes an active PA line, never the delay before the next.
      await departures.finish();
      m.vars.total = total;
    } },
    { id: 'combis', async run(m) {
      const g = m.g, k = g.places.at('marea_kerb'), y = k.yaw; if (m.resumed) await m.place(m.at(k.p, y, 2, 3.2), y - 1.57); m.weather('garua', 5); scenery(m); m.music('chase', .5); const teo = m.npc('teo', 'teo', m.at(k.p, y, 4, 3.6), y - 1.57), V = [0, 1, 2].map(i => m.vehicle('combi' + i, 'van_rutero', ahead(k.p, y, 15 - i * 8.6), y, { mode: 'parked', seed: 61 + i, engine: true })); V.forEach((v, i) => { (v as any).headlights = 1; v.openDoor?.(1, true); const d = m.npc('driver' + i, 'extra', ahead(v.pos, y, 0), y, { model: undefined as any, sex: 'm', seed: 8840 + i * 11 }); d.sitIn(v, 0); });
      const v0 = V[0], cb = m.npc('cobrador', 'cobrador', m.at(ahead(k.p, y, 15), y, .9, 2.2), y + 1.57), tow = m.vehicle('tow', 'pickup_runa', ahead(k.p, y, -36), y, { paint: [.72, .3, .06], variant: 'tow', seed: 9, plate: 'D2B-448', engine: true }), ch = m.npc('chato', 'chato', ahead(tow.pos, y, 0, -2), y); ch.sitIn(tow, 0); (tow as any).headlights = 1; const queue = m.crowd('queue', m.at(k.p, y, 8, 3), 16, 5, { yaw: y }); let left = 24;
      await m.scene('m17_combis', async s => { const L = g.dialog.ids('m17_combis'); s.shot({ from: ahead(cb.pos, y, 3.85, -2.24, 1.27), to: ahead(cb.pos, y, 2.9, -1.76, 1.48), look: cb.a, focus: cb.a, fov: 34, fovTo: 31, dur: 5.2, hand: .18, clear: true }); cb.play('hail_taxi', { upper: true, loop: true }); m.sfx('horn_combi', v0.pos); await s.say(L[0]); s.shot({ from: ahead(V[1].pos, y, 2, 5.2, 1.7), to: ahead(V[1].pos, y, -1, 5, 1.7), look: ahead(V[1].pos, y, 0, 1.4, 1.1), fov: 46, dur: 5, clear: true }); await s.say(L[1]); const w = s.drive(tow, { target: ahead(k.p, y, -13), style: 'hurry', stopDist: 1 }); s.shot({ from: ahead(k.p, y, -7, 2.8, 1.3), look: tow, fov: 44, dur: 4.5, clear: true }); m.sfx('horn_moto', tow.pos); let t = 0; await s.until(() => { t += m.ctx.time.dt; return w.done || t > 5; }, 'tow'); m.halt(tow); ch.leaveSeat();
        const door = standingMark(m.ctx, m.at(tow.pos, y, 1.6, 2.1)), mark = standingMark(m.ctx, m.at(tow.pos, y, 1.9, 4));
        ch.put(door, yawTo(door, mark));
        void teo.goTo(mark, { speed: 4, yaw: yawTo(mark, door) });
        await s.wait(1);
        // Teo can still be at the far end of the queue. Finish his entrance
        // on the cut and release the route before it takes him past Chato.
        teo.stop();
        teo.put(mark, yawTo(mark, door));
        s.cine.cover([ch.a, teo.a], {}); await s.say(L[2]); await s.wait(.7); }, { end: () => { ch.leaveSeat(); } });
      const departures = departureCalls(m), barks = g.dialog.ids('m17_slap'); let i = 0; people(m, left, 24); m.f.defer(() => g.hud.bar(null)); const P: any = m.ctx.peds;
      await m.collect(V.map((v, j) => ({ id: String(j), pos: () => ahead(v.pos, v.yaw ?? y, -1.6, 1.35, 0), label: T('Dos palmadas y que arranque', 'Two slaps and off it goes'), icon: 'bus', r: 1.9 })), async id => { const v = V[+id]; m.me.play({ clip: 'knock', upper: true, loop: false, fade: .1 }); m.sfx('hit_metal', m.pos, { gain: .9 }); m.sfx('hit_metal', m.pos, { gain: 1, delay: .24 }); await m.wait(.5); v.openDoor?.(1, false); m.sfx('vandoor_slide_close', v.pos); if (i < barks.length) departures.say(barks[i]); m.drive(v, { cruise: true, style: 'hurry' }); left -= 7 + i; i++; people(m, Math.max(1, left), 24); queue.splice(0, 5).forEach((a, q) => { try { P?.order?.(a, { goTo: ahead(k.p, y, 60 + q * 3, 2), run: true }); } catch { } }); if (i === 2) tremor(m, .6, { lamps: true }); await m.wait(.4); }, {}); people(m, 1, 24);
      await Promise.all([m.wait(1), departures.finish()]);
    } },
    { id: 'vacio', async run(m) {
      const g = m.g, k = g.places.at('marea_kerb'), y = k.yaw, at = spot(m, 'm0'); if (m.resumed) await m.place(m.at(k.p, y, 2, 3.2), y - 1.57); m.weather('garua', 5); scenery(m); m.music('sad', .5); people(m, 1, 24); m.f.defer(() => g.hud.bar(null)); await m.goTo(at, { r: 4, by: 'foot', goal: T('Mira por última vez que no quede nadie', 'One last look: nobody must be left') }); const sea = yawTo(at, MID); keepClear(m, ahead(at, sea, -11, 4.1), 3.4);
      await m.scene('m17_empty', async s => { const L = g.dialog.ids('m17_empty'); await s.walkMe(m.at(at, sea, -.4), sea, 4); s.shot({ from: ahead(at, sea, -9, 3.2, 2.2), to: ahead(at, sea, -13, 5, 5.5), look: [MID[0], MID[1] + 3.2, MID[2]], fov: 40, dur: 8, clear: false, hand: .2 }); m.sfx('gull_call', ahead(at, sea, 30), { gain: .6 }); await s.wait(1.8); await s.say(L[0]); await s.wait(.5); /* the lit fog stands behind her face */ lamp(s, ahead(m.pos, sea, 1.7, -.9, 2.1), 5); s.shot({ from: ahead(m.pos, sea, 1.5, .45, 1.55), to: ahead(m.pos, sea, 1.25, .3, 1.58), look: m.me, fov: 30, dur: 7, clear: false, aperture: .5, focus: m.me }); await s.say(L[1], { fx: 'radio' }); await s.wait(.9); tremor(m, .5, { lamps: true }); await s.wait(.6); await s.say(L[2]); await s.wait(.5); });
      m.vars.stats = [{ label: T('Personas a salvo', 'People safe'), value: String((m.vars.total ?? 48) + 16) }, { label: T('Selfies', 'Selfies'), value: '1' }];
    } },
  ],
};
