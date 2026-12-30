// 16 · Al aire — a judge in a meeting, a set of teeth, a generator that wants love and kicks, and a taxi driver who only knows how to talk through the mirror.
import type { MissionDef } from '../mission'; import { type Scr, standingMark } from '../script'; import type { P3 } from '../types'; import { T, ahead, d2, yawTo } from '../util'; import { bodega } from './m05'; import { deskSpot, freeMark, gathering } from './surface'; import { find, indoor } from '../rooms'; import { swing } from '../minis'; import { blackout, elevator, lamp, roomAhead, keepClear } from './stagecraft';
type C2 = OffscreenCanvasRenderingContext2D;
const onAir = (on: boolean) => (c: C2, w: number, h: number) => { c.fillStyle = '#14100f'; c.fillRect(0, 0, w, h); c.fillStyle = on ? '#ff4a2e' : '#4a1a14'; c.font = `800 condensed ${h * .62}px "Garua Text"`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('AL AIRE', w / 2, h * .54); };
const logo = (c: C2, w: number, h: number) => { const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#16343a'); g.addColorStop(1, '#0c1e22'); c.fillStyle = g; c.fillRect(0, 0, w, h); c.strokeStyle = '#ece2cc'; c.lineWidth = h * .02; for (let i = 0; i < 4; i++) { c.beginPath(); for (let x = 0; x <= 40; x++) { const u = x / 40, y = h * (.24 + i * .07) + Math.sin(u * 9 + i) * h * .018; x ? c.lineTo(w * (.08 + u * .3), y) : c.moveTo(w * .08, y); } c.stroke(); } c.fillStyle = '#ece2cc'; c.font = `900 condensed ${h * .3}px "Garua Text"`; c.textBaseline = 'middle'; c.fillText('RADIO NEBLINA', w * .42, h * .36, w * .54); c.fillStyle = '#f2a900'; c.font = `600 ${h * .1}px "Garua Text"`; c.fillText('Se escucha aunque no se vea', w * .42, h * .62, w * .54); };
/** the studio on the top floor: a desk, two microphones, a clock and the red sign */
async function studio(m: Scr, live = false) {
  const g = m.g, dr = g.places.at('radio'), r = await indoor(g, g.places.bldg('radio'), 3, dr);
  // Cells for the east and west offices can finish in either order. Keep the
  // studio, its mic positions and the actor marks at the same desk on reload.
  const s = find(r, ['desk', 'table', 'counter', 'stand'], [60.84, 98.42, 18.34]), real = !!s;
  const at: P3 = s ? s.pos : m.at(dr.p, dr.yaw + Math.PI, 1), yaw = s ? s.yaw : dr.yaw;
  // The seat anchor is at floor level. Re-querying the walkable surface here
  // can put mics a desk-height into the air and the producer on a worktop.
  const desk = ahead(at, yaw, .95), top = desk[1] + .745; if (!real) m.prop('desk_office', desk, yaw, { own: true, solid: true }); const mic = (r0: number, back: boolean) => { const p = ahead(desk, yaw, back ? .22 : -.12, r0) as P3; m.item('mic', [p[0], top, p[2]], back ? yaw + Math.PI + .35 : yaw - .2); }; mic(.42, false); mic(-.42, true); const w = ahead(desk, yaw, 1.7, 0); m.sheet([w[0], desk[1] + 2.05, w[2]], yaw + Math.PI, .62, .17, onAir(live), { kind: live ? 'screen' : 'panel', res: 300 }); m.sheet([w[0], desk[1] + 1.45, w[2]], yaw + Math.PI, 1.3, .72, logo, { kind: 'panel', res: 260 }); const L: any = m.ctx.gfx?.lights; try { const a = L?.add?.({ pos: [desk[0], desk[1] + 2.35, desk[2]], color: real ? live ? [34, 31, 28] : [17, 15.5, 14] : [3.2, 2.9, 2.6], range: 8, radius: .64, importance: 3 }, true), b = live ? L?.add?.({ pos: [w[0], desk[1] + 1.95, w[2]], color: real ? [6, .8, .35] : [.9, .12, .05], range: 3, radius: .28, importance: 2 }, true) : null; m.f.defer(() => { try { if (a) L.remove(a); if (b) L.remove(b); } catch { } }); } catch { }
  const mark = (forward: number, side: number): P3 => {
    const q = ahead(desk, yaw, forward, side);
    const p = standingMark(m.ctx, q);
    return [p[0], p[1], p[2]];
  };
  const me = mark(-.95, .42), hp = real ? freeMark(m, r.b, 3, [mark(.85, -.35)[0], at[1], mark(.85, -.35)[2]], [me]) : mark(.85, -.35), stood = new Map<string, P3>();
  // Everybody else stands clear of the other desks of the office.
  const beside = (forward: number, side: number): P3 => {
    const key = forward + ':' + side, p = stood.get(key) ?? (real ? freeMark(m, r.b, 3, [mark(forward, side)[0], at[1], mark(forward, side)[2]], [me, hp, ...stood.values()]) : mark(forward, side));
    stood.set(key, p);
    return p;
  };
  // The office lamps are on until the power goes. The desk lamp is on the generator.
  const room: any = s?.room, I: any = m.ctx.interiors, id = typeof room === 'object' && room ? room.id : room;
  if (real) { I?.setLight?.(r.b, 3, id, true); m.f.defer(() => I?.setLight?.(r.b, 3, id, null)); }
  return { r, at, yaw, desk, me, hp, real, door: dr, mark: beside };
}
const people = (m: Scr, s: Awaited<ReturnType<typeof studio>>) => {
  const h = m.npc('hernando', 'hernando', s.hp, s.yaw + Math.PI, { gaze: true });
  const up = s.mark(.75, 1.7);
  const u = m.npc('ursula', 'ursula', up, yawTo(up, s.me), { gaze: true });
  // Returning from the generator can replace a temporary studio with the
  // streamed third-floor set. Reclaimed cast members still have old marks.
  for (const [actor, mark, yaw] of [[h, s.hp, s.yaw + Math.PI], [u, up, yawTo(up, s.me)]] as const) {
    if (Math.abs(actor.pos[1] - mark[1]) > .5 || d2(actor.pos, mark) > 1) {
      actor.stop();
      actor.put(mark, yaw);
    }
  }
  return { h, u };
};
/** the whole block goes dark; only the generator hums */ const dark = (m: Scr) => { blackout(m, m.p('radio'), 170); };
export const m16: MissionDef = {
  id: 'm16', n: 16, act: 3, title: T('Al aire', 'On the Air'), brief: T('Entonces no se lo digan al juez. Díganselo a Lima', 'Then don’t tell the judge. Tell Lima'), who: 'maca', giver: 'elvira', at: g => g.places.p('bodega'), yaw: -2.355, need: ['m15'], when: [17, 19.4], whenText: T('el sábado por la tarde', 'late in the afternoon'), reward: 0, respect: 9, rep: { santacruz: 5, centro: 5 }, start: T('Entrar al consejo', 'Join the council'),
  invite: { from: 'elvira', text: T('Consejo de guerra en la bodega. A las cinco. Hay lonche.', 'Council of war at the shop. Five o’clock. There will be tea and rolls.'), after: 60 },
  stages: [
    { id: 'consejo', async run(m) {
      const dr = m.g.places.at('bodega');
      if (m.resumed || d2(m.pos, dr.p) > 20) await m.place(dr.p, dr.yaw, { fade: m.resumed });
      m.weather('garua', 90); m.music('tension', .3);
      const b = await bodega(m);
      // Five people do not fit between the door and the counter, and bags of
      // snacks hang over it right before the lens. Elvira comes round to the
      // open floor of the shop. The two of them face each other, the others
      // stand at their sides.
      const L = b.r.real ? gathering(m, b.r.b, 0, [b.stand[0], b.stand[1] + .1, b.stand[2]], 1.6, [[.25, 1.2, .34], [1.35, 1.25, .34], [.8, -1.25, .34]]) : null;
      if (L) b.el.put(L.base, L.yaw);
      const me: P3 = L ? L.me : b.stand, y = yawTo(me, b.el.pos);
      const taken: ArrayLike<number>[] = [me, b.el.pos];
      const mark = (i: number, inside: [number, number], street: [number, number]) => {
        if (L) return L.rest[i];
        const p = b.r.real ? freeMark(m, b.r.b, 0, ahead(me, y, ...inside) as P3, taken, .55) : m.at(me, y, ...street);
        taken.push(p); return p;
      };
      const tp = mark(0, [.16, 1.04], [.3, 1.5]), np = mark(1, [2, 1.04], [-.7, 1.1]), pp = mark(2, [-.75, -.95], [-.2, -1.5]);
      const te = m.npc('tello', 'tello', tp, yawTo(tp, me), { gaze: true });
      const no = m.npc('noemi', 'noemi', np, yawTo(np, tp), { gaze: true });
      const teo = m.npc('teo', 'teo', pp, yawTo(pp, b.el.pos), { gaze: true });
      te.a.play({ clip: 'phone', loop: true, upper: true });
      await m.cab('bodega_kerb');
      if (b.r.real) await m.goTo(me, { r: 2.6, by: 'foot', goal: T('Entra: te están esperando', 'Go in: they are waiting for you'), route: false });
      await m.converse('m16_council', [te, no, b.el, teo, m.me], { wide: true, before: async s => { await s.walkMe(me, y, 3); } });
    } },
    { id: 'camino', async run(m) {
      const g = m.g, dr = g.places.at('bodega'); if (m.resumed) await m.place(dr.p, dr.yaw + Math.PI); m.weather('garua', 5); m.music('tension', .4); const cab = await m.cab('bodega_kerb'), y = dr.yaw + Math.PI, teo = m.npc('teo', 'teo', m.at(dr.p, y, -.6, 1.2), y), no = m.npc('noemi', 'noemi', m.at(dr.p, y, -.6, -1.2), y); m.crew(teo, { front: true }); m.crew(no, {}); m.side('talk', async s => { await s.until(() => m.car === cab && m.speed > 6, 'drive'); await s.wait(5); await s.ride('m16_ride', cab); }); roomAhead(m, g.places.bldg('radio'), 3, m.p('radio_kerb')); await m.goTo(m.p('radio_kerb'), { car: cab, r: 11, stop: true, with: [teo, no], goal: T('Lleva a todos a Radio Neblina, calle Cantuarias', 'Drive everybody to Radio Neblina, Cantuarias street'), label: T('Radio Neblina', 'Radio Neblina') }); m.hour(Math.max(19.6, Math.min(19.9, m.ctx.env.tod)));
    } },
    { id: 'estudio', async run(m) {
      const g = m.g, dr = g.places.at('radio'); if (m.resumed) await m.place(dr.p, dr.yaw); m.weather('garua', 5); m.hour(19.7); const s = await studio(m), P = people(m, s); m.music('calm', .3); const teo = m.npc('teo', 'teo', s.mark(-1.95, 1.62), s.yaw), no = m.npc('noemi', 'noemi', s.mark(-2.05, -.68), s.yaw); if (m.car) await m.getOut(T('Baja del taxi', 'Get out of the cab')); await m.goTo(dr.p, { r: 2.4, by: 'foot', goal: T('Sube a la radio', 'Go up to the station') }); m.sfx('intercom_buzz', dr.p); teo.leaveSeat(); no.leaveSeat(); if (s.real) await elevator(m, { p: dr.p, yaw: dr.yaw }, { p: s.me, yaw: s.yaw }, { label: T('Tocar el intercomunicador', 'Ring the intercom'), goal: T('Toca el intercomunicador', 'Ring the intercom') }); teo.put(s.mark(-1.95, 1.62), s.yaw); no.put(s.mark(-2.05, -.68), s.yaw);
      await m.scene('m16_teeth', async q => { const L = g.dialog.ids('m16_teeth'); if (!g.testing) await m.place(s.me, s.yaw, { fade: false }); q.cine.cover([P.h.a, m.me], { wideFirst: true }); await q.wait(.5); m.me.play({ clip: 'give_item', upper: true, loop: false }); const top: P3 = [s.desk[0], s.desk[1] + .75, s.desk[2]], on = s.real ? deskSpot(m, s.r.b, 3, ahead(top, s.yaw, -.2, .5) as P3, .09) : top; const d = m.item('dentures', on, s.yaw + Math.PI + .35) /* teeth towards the lens */; await q.say(L[0]); await q.say(L[1]); q.shot({ from: ahead(on, s.yaw, -.75, .3, .27), to: ahead(on, s.yaw, -.6, .24, .23), look: ahead(on, s.yaw, 0, 0, .03), fov: 22, dur: 3, clear: false, aperture: .7 }); m.sfx('hit_wood', s.desk, { gain: .3 }); await q.wait(1.3); d.remove(); m.ctx.player!.inventory?.take?.('dentadura', 1); q.shot(q.cine.single(P.h.a, m.me, { close: true })); P.h.a.play({ clip: 'idle_dust_01', upper: true, loop: false }); await q.wait(.5); await q.say(L[2]); }); g.flags.teeth = true;
      await m.converse('m16_studio', [P.h, m.me, P.u], { wide: false });
    } },
    { id: 'corte', nosave: true, async run(m) {
      const g = m.g, roof = g.places.at('radio_roof'), gen = g.places.at('radio_gen'); const s = await studio(m, true); people(m, s); m.hour(19.95); if (!m.resumed) { m.sfx('transformer_blow', m.p('radio_kerb')); dark(m); await m.scene('m16_cut', async q => { const L = g.dialog.ids('m16_cut'); q.cine.cover([m.people.get('ursula')!.a, m.people.get('hernando')!.a], { wideFirst: false }); await q.say(L[0]); await q.say(L[1]); }); m.leave('teo'); m.leave('noemi'); await m.lead('teo', { pos: roof.p, yaw: yawTo(roof.p, gen.p) }); } else { dark(m); await m.restart(roof.p, yawTo(roof.p, gen.p), 'teo'); }
      m.weather('garua', 5); const gp: P3 = [gen.p[0], gen.p[1], gen.p[2]]; m.prop('ph:generator', gp, gen.yaw, { own: true, solid: true, scale: 1.25 }); m.prop('antenna_cell', ahead(gp, gen.yaw, -2.6, 1.2), 0, { own: true, solid: false }); m.item('cable', ahead(gp, gen.yaw, .9, .8), .4); const L = g.dialog.ids('m16_generator'), fx: any = m.ctx.fx; let hum: any = null; const run = (on: boolean) => { if (on) { m.sfx('starter_diesel', gp); hum ??= m.sfx('eng_diesel_idle', gp, { loop: true, gain: .9, delay: .8 }); try { fx?.burst?.('smoke_engine_black', [gp[0], gp[1] + .8, gp[2]], { dir: [0, 1, 0] }); } catch { } } else { hum?.stop?.(.5); hum = null; m.sfx('engine_off', gp); } }; m.f.defer(() => hum?.stop?.(.4)); m.music('tension', .6);
      await m.goTo(gp, { r: 2.3, by: 'foot', h: 3, goal: T('Llega al grupo electrógeno', 'Reach the generator'), icon: 'target', route: false }); m.goal('Cariño y patadas, al ritmo', 'Love and kicks, in rhythm'); const P: any = m.ctx.player; P?.lock?.('gen'); m.f.defer(() => P?.unlock?.('gen')); m.me.yaw = yawTo(m.pos, gp); m.talkOver(L[0]); let coughs = 0; await swing(m, { need: 8, speed: .5, zone: .24, harder: .55, keys: [{ a: 'use', label: T('Cariño', 'Love') }, { a: 'melee', label: T('Patada', 'Kick') }], onHit: (_n, k) => { m.me.play({ clip: k ? 'kick_01' : 'knock', upper: !k, loop: false, fade: .1 }); m.sfx(k ? 'hit_metal' : 'starter_fail', gp, { gain: k ? .8 : .6 }); }, onMiss: () => { m.sfx('backfire', gp); if (++coughs === 3) m.toast('Le falta cariño.', 'It needs more love.', { icon: 'gym' }); } }); P?.unlock?.('gen'); run(true);
      const restored = m.side('restored signal', async s => {
        await s.say(L[1]);
        await s.say(L[2], { fx: 'radio' });
      });
      await m.wait(1.6);
      const door = m.p('radio_access'), W: [number, string[]][] = [[4, ['fists', 'bat']], [36, ['crowbar', 'fists']], [68, ['bat', 'baton', 'fists']]]; let alive = true, over = false, near = 0, cut = false; const all: any[] = []; m.music('chase', .75); m.goal('Que nadie toque el grupo electrógeno', 'Keep everybody off the generator'); const cd = m.countdown(100, T('Radio Neblina, calentando', 'Radio Neblina, warming up'), () => { over = true; }); for (const [t, weapons] of W) m.side('wave', async q => { await q.until(() => cd.left < 100 - t, 'wave'); const y = yawTo(door, gp); m.sfx('door_bang', door); for (const a of m.foes(weapons.map((w, i) => ({ pos: ahead(door, y, .4 + i * .9, (i - 1) * 1.1), yaw: y, role: 'thug', weapon: w, hp: 62, skill: .34, id: i ? undefined : 'guard1' })), 'roof' + t)) { all.push(a); const B = q.blip({ pos: () => a.pos, icon: 'enemy', color: 'coral' }); q.f.every(() => { if (m.down(a)) { B.remove(); return false; } }); } await q.until(() => over, 'hold'); });
      m.mark({ pos: gp, r: 1.4, kind: 'item', icon: 'target', route: false, label: T('Grupo electrógeno', 'Generator'), plain: true }); m.f.every(dt => { if (over) return false; const hot = all.some(a => !m.down(a) && d2(a.pos, gp) < 2 && d2(a.pos, m.pos) > 1.6); near = hot && !cut ? near + dt : Math.max(0, near - dt); if (near > .4 && !cut) g.hud.bar({ v: 1 - near / 4.5, danger: true, ...T('Le están metiendo mano al motor', 'They have their hands on the engine') }); else if (!cut) g.hud.bar(null); if (near > 4.5 && !cut) { cut = true; near = 0; run(false); alive = false; g.hud.bar(null); m.toast('Se apagó. Vuelve a arrancarlo.', 'It died. Start it again.', { kind: 'bad' }); m.side('again', async q => { await q.use(gp, T('Patear el motor', 'Kick the engine'), { r: 2.2, hold: 1.2, icon: 'target' }); run(true); alive = true; cut = false; }); } if (!alive) cd.add(dt); });
      await m.until(() => over, 'signal', { do: 'script', tick: () => { cd.left = Math.min(cd.left, .2); for (const a of all) a.hp = 0; } }); g.hud.bar(null); m.sting('discovery'); for (const a of all) if (!m.down(a)) { try { (m.ctx.combat as any)?.release?.(a); } catch { } } m.goal(null); await m.wait(1);
      if (restored.alive) await m.until(() => !restored.alive, 'radio reply');
    } },
    { id: 'aire', async run(m) {
      const g = m.g, s = await studio(m, true); m.hour(20.13); if (s.real) lamp(m, ahead(s.desk, s.yaw, .1, 1, 1.55) as P3, 2.2, 3.2); if (m.resumed) await m.restart(s.me, s.yaw, 'maca'); else { await g.hud.fade(m.f, 1, .4); await g.asLead('maca', s.me, s.yaw); } dark(m); const P = people(m, s), roof = g.places.at('radio_roof'), gp = m.p('radio_gen'), k = g.places.at('radio_kerb'); m.weather('garua', 3); const teo = m.npc('teo', 'teo', ahead(gp, yawTo(gp, roof.p), 1.3), yawTo(roof.p, gp)); const y = k.yaw, taxi = m.vehicle('t1', 'taxi_puquio', ahead(k.p, y, 5), y, { mode: 'parked', seed: 301, locked: true }), van = m.vehicle('t2', 'van_rutero', ahead(k.p, y, -6), y, { mode: 'parked', seed: 302, locked: true }); for (const v of [taxi, van]) { (v as any).headlights = 1; v.engineOn = true; v.openDoor?.(0, true); } const heard = m.crowd('show', m.at(k.p, y, 5, 2.6), 9, 2.2, { yaw: y + Math.PI / 2 }); void heard; m.music('sad', .35);
      // The view of the street has its lens at eye height on the pavement.
      keepClear(m, ahead(k.p, y, 11, 5.05), 3);
      await m.scene('m16_air', async q => { const L = g.dialog.ids('m16_air'), c = m.me;
        // On the map Teo is the nearest to Hernando: right above him, on the
        // roof. Whoever is in the studio looks at Maca, not at the ceiling.
        const say = (id: string) => q.say(id, { onLine: (_l, e) => { for (const b of [P.h, P.u]) if (b.a === e || e === teo.a) b.gaze(c); } });
        P.h.a.play({ clip: 'hands_up', upper: true, loop: false }); q.cine.cover([P.h.a, c], { wideFirst: true }); await q.wait(.6); await say(L[0]); await say(L[1]); await say(L[2]); m.sfx('ui_tick', undefined, { bus: 'ui' }); await q.wait(.9); const e = (): P3 => [c.pos[0], c.pos[1] + 1.52, c.pos[2]]; q.shot({ from: ahead(s.me, s.yaw, 1.5, -.5, 1.5), to: ahead(s.me, s.yaw, .95, -.28, 1.52), look: e(), fov: 30, dur: 11, clear: false, aperture: .55, focus: c }); await say(L[3]); q.shot({ from: ahead(k.p, y, 12, 5.5, 1.7), to: ahead(k.p, y, 10, 4.6, 1.8), look: ahead(k.p, y, 2, 1.5, 1.2), fov: 42, dur: 8, clear: false }); await say(L[4]); q.shot(q.cine.single(teo.a, null, { dur: 10 })); teo.a.play({ clip: 'listen', loop: true }); await say(L[5]); q.shot({ from: ahead(s.me, s.yaw, 1.06, .26, 1.52), to: ahead(s.me, s.yaw, .89, .18, 1.52), look: e(), fov: 26, dur: 9, clear: false, aperture: .5, focus: c }); await q.wait(.4); await say(L[6]); await q.wait(.8); q.shot(q.cine.single(P.h.a, c, { close: true })); await say(L[7]); q.shot({ from: ahead(k.p, y, 9, 9, 3), to: ahead(k.p, y, 13, 13, 9), look: [s.desk[0], s.desk[1] - 1, s.desk[2]], fov: 46, dur: 5, clear: false }); await q.wait(2.6); }); g.flags.aired = true; m.vars.stats = [{ label: T('Oyentes', 'Listeners'), value: T('Todos', 'Everybody') }, { label: T('Avisos retirados', 'Ads pulled'), value: '96' }];
    } },
  ],
  after(g) { g.flags.aired = true; g.phone.later('wili', T('La escuché, señorita. Todos la escuchamos. Hasta el señor del parapente se quedó callado.', 'I heard you, miss. We all heard you. Even the paragliding fellow went quiet.'), 25); },
};
