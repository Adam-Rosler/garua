// 11 · Dos kilos de palta — an errand in code, two shadows lost with a cartload of onions, and a brother between the rice and the detergent.
import type { Interiors } from '../../world/interiors';
import type { MissionDef } from '../mission'; import type { Scr } from '../script'; import type { Body } from '../cast'; import type { P3 } from '../types'; import { LAYER } from '../../core/types'; import { T, ahead, d2, d3, yawTo } from '../util'; import { indoor } from '../rooms'; import { roomAhead } from './stagecraft'; import { gathering } from './surface'; import { page } from '../dressing'; import { bodega } from './m05'; import * as S from './sets';
const at = (m: Scr, id: string) => S.at(m.g, 'market', id);
function stall(m: Scr) { const g = m.g, k = at(m, 'keeper41'), me = at(m, 'stall41'), s = at(m, 'sign41'), c = m.npc('casera', 'casera', k.p, k.yaw, { gaze: true }); m.sheet(s.p, s.yaw, .52, .38, page(['PUESTO 41', 'PALTA FUERTE', 'S/ 9 kg', 'No apretar'], { size: .19, bg: '#c9a56c', ink: '#1c130b' }), { kind: 'panel', res: 420, dist: 40 }); void g; return { c, me: me.p, my: me.yaw, k }; }
const SHADOWS: [string, any, string][] = [['f1', { model: 'm_adult_12', sex: 'm', seed: 7471, palette: { upper: 'charcoal', lower: 'mid_denim' } }, 'in_a'], ['f2', { model: 'f_adult_11', sex: 'f', seed: 7472, palette: { upper: 'burgundy', lower: 'black_denim' } }, 'aisle1']];
const shadows = (m: Scr): Body[] => SHADOWS.map(([k, o, id]) => { const q = at(m, id), p = m.at(q.p, q.yaw, .6, .8);
  // The hall's floor lies above the terrain. Before it has loaded only the anchor knows its height.
  if (q.real && p[1] < q.p[1] - .3) p[1] = q.p[1];
  return m.npc(k, 'extra_' + k, p, yawTo(p, at(m, 'stall41').p), o); });
/** a hand truck of onions; whoever comes too close behind it loses his footing and his dignity */
function onions(m: Scr, p: P3, yaw: number, men: Body[], used: () => void) {
  m.prop('ph:hand_truck', p, yaw); const side = m.at(p, yaw, .1, .75), crates = [0, .33, .66].map(h => m.prop('ph:crate_onions', [side[0], side[1] + h, side[2]], yaw + h * .3)); let slick = 0; m.f.fork('onions', async k => { const s = m.on(k); await s.use(p, T('Volcar las cebollas', 'Tip over the onions'), { r: 1.9, icon: 'market', plain: true, mark: true }); used(); crates[2].remove(); crates[1].remove(); m.sfx('box_drop', p); m.sfx('hit_wood', p, { delay: .12 }); m.sfx('debris_fall', p, { gain: .5, delay: .2 }); for (let i = 0; i < 16; i++) { const a = i * 2.4, r = .35 + (i % 5) * .32, q: P3 = [p[0] + Math.sin(a) * r, p[1] + .35 + (i % 3) * .16, p[2] + Math.cos(a) * r]; m.prop('ph:onion', q, a, { dynamic: true }); } slick = 11; s.every(dt => { slick -= dt; for (const b of men) if (b.alive && !b.a.ragdoll && !(b as any).out && d2(b.pos, p) < 1.9) { (b as any).out = true; b.stop(); const y = b.a.yaw ?? 0; m.sfx('body_fall', b.pos); m.bark('m11_shake', 99); b.a.setRagdoll?.(true, [Math.sin(y) * 2.4, 1.2, Math.cos(y) * 2.4]); m.g.after(4.5, () => { if (!b.a.removed && b.alive) { b.a.setRagdoll?.(false); b.a.play({ clip: `${b.a.sex}_idle_dust_01`, upper: true }); } }); } return slick > 0; }); await k.until(() => false, 'done'); });
}
// The flat above the shop uses a side entrance off the stairwell. A radius
// around the bed reaches across two walls to the middle of the stair flight.
function elviraFlat(m: Scr, id: string) {
  const I = m.ctx.interiors as Interiors | undefined;
  const L = I?.levels?.get(id + '/0'), U = I?.levels?.get(id + '/1');
  if (!I || !L || !U || id !== 'b7x5vb1i') return null;
  const room = (u: number, v: number, h = 0) => U.w(u, h, v);
  const base = room(-4.56, .21), me = room(-3.14, .25);
  const el = room(-3.07, -1.44), teo = room(-4.28, -1.88), no = room(-4.08, 2.4);
  const usable = [base, me, el, teo, no].every(p => I.at(p)?.type === 'living');
  if (!usable) return null;
  const release = I.invite(d => d.bldg === id && d.role === 'unit' && (
    d.level === 0 && [d.roomA, d.roomB].includes(2) ||
    d.level === 1 && [d.roomA, d.roomB].includes(6)));
  m.f.defer(release);
  const arrive = async () => {
    const lobby = L.w(-1.68, 0, -2.31), lower = L.w(2.6, 0, .16);
    const upper = room(2.6, 1.41), kitchen = room(-.7, 1.45), pantry = room(-.9, 4.18), lounge = room(-2.4, 4.21);
    const next = () => {
      const r = I.at(m.pos);
      if (r?.bldg !== id) return lobby;
      if (r.type === 'stairs') return upper;
      if (r.level === 0) return r.type === 'lobby' ? lower : lobby;
      if (r.type === 'landing') return kitchen;
      if (r.type === 'kitchen') return d2(m.pos, pantry) > 1.25 ? pantry : lounge;
      return me;
    };
    const here = () => {
      const r = I.at(m.pos);
      return r?.bldg === id && r.level === 1 && r.type === 'living' &&
        Math.abs(m.pos[1] - me[1]) < .38 && d2(m.pos, me) < 1.35;
    };
    m.goal('Sube al segundo piso y entra a la sala', 'Go upstairs to the living room');
    const mark = m.mark({pos: next, route: false, kind: 'foot', r: .63, icon: 'home'});
    await m.f.step('upstairs', m.f.until(here, 'upstairs'),
      {do: 'reach', pos: next, by: 'foot', r: .5, h: .38});
    mark.remove();
  };
  const lightsOn = () => {
    // People are awake for the reunion, even when the house schedule has
    // turned the lamps off. Use the real switch until the flat unloads.
    const floor = I.levels.get(id + '/1');
    const living = floor?.byId.get(I.at(base)?.room);
    if (!floor || !living) return;
    if (!I.power.isDark(id)) I.power.flip(floor, living, true);
    // Bounce the window and table lamp onto the actors. The room box keeps
    // the fill off the adjacent stairwell, kitchen and outside of the block.
    const lamps = m.ctx.gfx.lights, box = { center: room(-3.91, 0, 1.55), half: [1.92, 1.57, 4.74], yaw: floor.o.f.r };
    const key = lamps.add({ pos: room(-3.47, 1.67, 2.32), range: 4.6, color: [39, 31, 24], radius: .42,
      importance: 4, shadow: false, box }, true);
    const bounce = lamps.add({ pos: room(-4.38, -.65, 2.16), range: 3.6, color: [10, 12, 15], radius: .45,
      importance: 3, shadow: false, box }, true);
    m.f.defer(() => { lamps.remove(key); lamps.remove(bounce); });
  };
  return { room, arrive, me, el, teo, no, base, lightsOn, yaw: yawTo(base, me) };
}

/** The same evening in any other flat above the shop: people, boxes, pillow,
 * candle and cat on the free floor of its living room. */
function upstairs(m: Scr, id: string) {
  const I: any = m.ctx.interiors, rooms: any[] = I?.floorplan?.(id, 1)?.rooms ?? [];
  const kinds = ['living', 'family', 'dining'];
  for (const q of rooms.filter(r => kinds.includes(r.type)).sort((a, b) => kinds.indexOf(a.type) - kinds.indexOf(b.type))) {
    const seat = I.spots(id, 1).find((s: any) => (s.room?.id ?? s.room) === q.id); if (!seat) continue;
    const L = gathering(m, id, 1, [seat.pos[0], seat.pos[1] + .1, seat.pos[2]], 1.5,
      [[1.9, 1.7, .36], [.7, -1.9, .36], [-.6, 2.1, .36], [-.8, 1.3, .4], [-.7, -1.2, .3], [.1, -1.5, .15], [.6, 1, .25]]);
    if (!L) continue;
    return { ...L, lightsOn() { I.setLight?.(id, 1, q.id, true); m.f.defer(() => I.setLight?.(id, 1, q.id, null)); } };
  }
  return null;
}

export const m11: MissionDef = {
  id: 'm11', n: 11, act: 2, title: T('Dos kilos de palta', 'Two Kilos of Avocado'), brief: T('Para hoy, no para mañana', 'For today, not for tomorrow'), who: 'maca', giver: 'elvira', at: g => g.places.p('market'), yaw: 1.77, need: ['m10'], when: [8, 18], whenText: T('horario de mercado', 'market hours'), reward: 0, respect: 6, rep: { surquillo: 5 }, start: T('Entrar al mercado', 'Go into the market'),
  invite: { from: 'elvira', text: T('Macarena, anda al Mercado N.° 1 de Surquillo, por la puerta de la avenida. Cuando llegues te llamo. Lleva bolsa', 'Macarena, go to Mercado N.° 1 de Surquillo. Use the door on the avenue. I will call when you get there. Bring a bag'), after: 80 },
  stages: [
    { id: 'mercado', async run(m) {
      const g = m.g, d = g.places.at('market'); if (m.resumed) await m.place(d.p, d.yaw); m.weather('overcast', 60); m.music('calm', .5); const s = stall(m), F = shadows(m); F[0].a.play({ clip: 'm_cell_phone_textmessage', loop: true, upper: true }); F[1].a.play({ clip: 'bag', loop: true, upper: true }); await m.call('elvira', 'm11_order');
      await m.goTo(s.me, { r: 2.2, by: 'foot', h: 4, goal: T('Busca el puesto 41', 'Look for stall 41'), icon: 'market' }); await m.converse('m11_stall', [s.c, m.me], { before: async q => { await q.walkMe(s.me, s.my, 3); m.side('cut', async z => { await z.wait(.1); const L = g.dialog.ids('m11_stall'); await z.until(() => g.dialog.log.includes(L[2]) && g.dialog.now, 'tip'); await z.wait(2.2); if (!m.inScene) return; const b = F[1]; m.shot({ from: ahead(m.pos, yawTo(m.pos, b.pos), .4, .5, 1.6), look: b.a, fov: 24, fovTo: 17, dur: 3.4, clear: false }); }); } });
    } },
    { id: 'cebollas', nosave: true, async run(m) {
      const g = m.g, s = stall(m), F = shadows(m); if (m.resumed) await m.place(s.me, s.my + Math.PI); m.music('chase', .5); let tipped = 0; const out = new Set<Body>(), blind = new Map<Body, number>(); (F as any[]).forEach(b => { b.out = false; }); const spots: P3[] = ['aisle3', 'aisle4', 'in_b', 'aisle5'].map(k => { const q = at(m, k), c = at(m, 'aisle1'); return m.at(q.p, yawTo(q.p, c.p), 1.2, .9); }); for (const p of spots) onions(m, p, yawTo(p, at(m, 'aisle1').p), F, () => { if (!tipped++) m.talkOver(g.dialog.ids('m11_shake')[1]); });
      m.goal('Pierde a los dos: voltea carretas de cebolla o sal de su vista', 'Lose the two of them: tip over onion carts or get out of their sight'); m.talkOver(g.dialog.ids('m11_shake')[0]); F.forEach((b, i) => { b.a.stop?.(undefined, .3); b.follow(m.me, 3.4 + i * 1.8, true); m.blip({ pos: () => b.pos, icon: 'enemy', color: 'coral' }); }); m.f.defer(() => g.hud.bar(null)); const ph = m.ctx.physics; let probe = 0, held = 0;
      const free = () => F.filter(b => !out.has(b)); m.f.every(dt => { if (m.inScene) return; const L = free(); if ((probe -= dt) <= 0) { probe = .3; for (const b of L) { const a = [b.pos[0], b.pos[1] + 1.5, b.pos[2]], v = [m.pos[0] - a[0], m.pos[1] + 1.2 - a[1], m.pos[2] - a[2]], l = Math.hypot(v[0], v[1], v[2]) || 1, h = ph?.raycast(a, [v[0] / l, v[1] / l, v[2] / l], l - .4, LAYER.world, b.a.body ?? 0); const hid = l > 8 && (!!h || l > 24); blind.set(b, hid ? (blind.get(b) ?? 0) + .3 : Math.max(0, (blind.get(b) ?? 0) - .15)); if ((b as any).out || blind.get(b)! > 6 || l > 55) { out.add(b); b.stop(); b.gaze(null); b.a.play({ clip: `${b.a.sex}_idle_look_around_01`, loop: true }); g.hud.toast(out.size === 1 ? T('Uno menos.', 'One down.') : T('Los perdiste.', 'You lost them.'), { kind: 'good' }); } } } const n = L.length ? Math.min(...L.map(b => d2(b.pos, m.pos))) : 1e9; held = n < 1.3 && m.speed < .6 ? held + dt : 0; if (held > 9) { m.fail(T('Se te pegaron como etiqueta. Ya no te sueltan.', 'They stuck to you like a label. They will not let go now.')); return false; } g.hud.bar(L.length ? { v: Math.max(0, 1 - n / 24), danger: n < 5, es: `Te siguen: ${L.length}`, en: `Following you: ${L.length}` } as any : null); });
      await m.f.step('shake', m.f.until(() => out.size === F.length, 'lost'), { do: 'script', tick: () => { for (const b of free()) (b as any).out = true; probe = 0; } }); g.hud.bar(null); m.vars.onions = tipped; await m.wait(1);
    } },
    { id: 'vuelto', async run(m) {
      /* the grey morning of the first stage, also when the chapter is taken up again here */ m.weather('overcast', m.resumed ? 5 : 30);
      const s = stall(m); if (m.resumed) { const q = at(m, 'aisle1'); await m.place(q.p, yawTo(q.p, s.me)); } m.music('calm', .5); await m.goTo(s.me, { r: 2.2, by: 'foot', h: 4, goal: T('Vuelve por tu vuelto', 'Go back for your change'), icon: 'market' }); await m.converse('m11_change', [s.c, m.me], { before: async q => { await q.walkMe(s.me, s.my, 3); s.c.a.play({ clip: 'present', upper: true }); m.sfx('coins', s.c.pos); } }); m.ctx.player!.give?.('palta', 2); m.toast('Dos paltas y un billete escrito a lápiz.', 'Two avocados and a banknote with pencil writing on it.', { icon: 'market' });
    } },
    { id: 'arriba', async run(m) {
      const g = m.g, dr = g.places.at('bodega'); roomAhead(m, g.places.bldg('bodega'), 0, dr.p); roomAhead(m, g.places.bldg('bodega'), 1, dr.p); if (m.resumed) { const k = g.places.at('market'); await m.place(k.p, k.yaw + Math.PI); } if (!m.car) await m.cab('market_kerb', false); m.music('sad', .35); await m.goTo(dr.p, { r: 14, by: 'any', stop: true, goal: T('Vuelve a la bodega de Doña Elvira', 'Go back to Doña Elvira’s shop'), label: T('Bodega Doña Elvira', 'Doña Elvira’s shop') }); if (m.car) await m.getOut(T('Baja', 'Get out'));
      const b = await bodega(m);
      b.el.gaze(m.me);
      await m.goTo(b.r.real ? b.stand : dr.p, { r: 2.6, h: 1.25, by: 'foot',
        goal: T('Entra a la bodega', 'Go into the shop'), route: false });
      let up = await indoor(g, g.places.bldg('bodega'), 1, dr);
      const flat = up.real ? elviraFlat(m, up.b) : null;
      // Another flat than the one the story was staged in: her door is locked
      // from the stairs, and the furniture stands somewhere else. She takes
      // Maca up herself, and everybody finds a free place in the living room.
      // The floor is a big one; a slow computer gets a second wait.
      let loft = up.real && !flat ? upstairs(m, up.b) : null;
      if (!flat && !loft) { up = await indoor(g, up.b, 1, dr); loft = up.real ? upstairs(m, up.b) : null; }
      const base = flat?.base ?? loft?.base ?? m.at(dr.p, dr.yaw, -1.2, 2.2);
      const y = flat?.yaw ?? loft?.yaw ?? dr.yaw + Math.PI;
      if (flat) await flat.arrive();
      else {
        await m.use(b.r.real ? b.stand : dr.p, T('Subir al segundo piso', 'Go up to the second floor'),
          {r: 2.6, goal: T('Sube al segundo piso', 'Go up to the second floor'), icon: 'home'});
        await m.black(true, .4);
        if (loft) await m.place(loft.me, y + Math.PI, { fade: false });
        await m.wait(.5);
      }
      loft?.lightsOn();
      flat?.lightsOn();
      const bt = m.npc('beto', 'beto', base, y);
      const me = flat?.me ?? loft?.me ?? m.at(base, y, 1.5);
      m.prop('ph:cardboard_boxes', flat?.room(-5.42, -1.24) ?? loft?.rest[3] ?? m.at(base, y, -.6, 1.7), y);
      m.prop('ph:pillow_a', flat?.room(-5.25, -.48) ?? loft?.rest[4] ?? m.at(base, y, -.5, -1.3), y + .5, { own: true, solid: false });
      m.prop('ph:candle_single', flat?.room(-5.43, .77) ?? loft?.rest[5] ?? m.at(base, y, .2, -1.6), 0, { own: true, solid: false });
      const el = b.el;
      el.stop();
      el.put(flat?.el ?? loft?.rest[0] ?? m.at(base, y, 1.9, 1.9), y);
      const teo = m.npc('teo', 'teo', flat?.teo ?? loft?.rest[1] ?? m.at(base, y, .7, -2), 0);
      const no = m.npc('noemi', 'noemi', flat?.no ?? loft?.rest[2] ?? m.at(base, y, -.9, 2.6), y + 1.2);
      for (const q of [el, teo, no]) void q.turnTo(base);
      no.a.play({ clip: 'f_documents_note', loop: true, upper: true });
      g.milka.sit(flat?.room(-3.45, 1.44) ?? loft?.rest[6] ?? m.at(base, y, .3, 1.1), y);
      const all = [bt, m.me, el, teo];
      await m.scene('m11_beto', async s => {
        // Start on Beto before the existing reveal. Keep the lens on him
        // while Maca clears the doorway, including a checkpoint return.
        bt.gaze(m.me);
        s.shot({
          from: flat?.room(-2.76, 1.19, 1.58) ?? ahead(me, y + Math.PI, -1.6, .6, 1.65),
          to: flat?.room(-3.24, .93, 1.63) ?? ahead(me, y + Math.PI, -1.1, .5, 1.6),
          look: bt.a, fov: 30, dur: 6, aperture: .5, focus: bt.a
        });
        if (g.hud.black) await m.black(false, .4);
        await s.walkMe(me, yawTo(me, base), 2);
        await s.wait(1.6);
        await s.say('m11_beto');
        await s.wait(.6);
      }, { stay: true });
      const k = await m.choice(T('Beto está vivo. Está ahí parado. Está vivo.', 'Beto is alive. He is standing right there. He is alive.'), [{ es: 'Abrazarlo', en: 'Hug him', mood: 'calm' }, { es: 'Gritarle', en: 'Yell at him', mood: 'tense' }], { who: 'Maca', timeout: 9, fallback: 0, label: 'm11_beto' }); m.vars.hug = k === 0; g.flags.hug = k === 0;
      await m.scene('m11_reunion', async s => {
        // Keep the lens on the sofa side of the siblings. The bedroom door
        // frame and front curtains obscure the standard reverse in this flat.
        const portrait = (who: string, dur: number) => {
          if (!flat) return;
          const point = flat.room;
          const target = who === 'maca' ? m.me : who === 'teo' ? teo.a : who === 'elvira' ? el.a : bt.a;
          const lens = who === 'maca' ? (k === 0 ? point(-4.57, 1.65, 1.59) : point(-4.09, 1.78, 1.59))
            : who === 'teo' ? point(-3.39, -.51, 1.68)
            : who === 'elvira' ? point(-4.07, -.32, 1.63)
            : point(-3.14, 1.08, 1.63);
          const to = lens.map((v, i) => i === 1 ? v : v + (target.pos[i] - v) * .086);
          s.shot({ from: lens, to, look: target, fov: 31, dur, focus: target, aperture: .52, hand: .18 });
        };
        if (k === 0) {
          await s.walkMe(m.at(base, y, .62), y + Math.PI, 2);
          s.shot(s.cine.orbit(ahead(base, y, .3, 0, 1.41), flat ? 1.46 : 1.9, .17, y - 1.2, y - 1.88, 9, 35));
          m.me.play({ clip: 'give_item', upper: true, loop: false, speed: .5 });
          bt.a.play({ clip: 'm_gestic_listen_sad_01', upper: true, loop: true });
          await s.wait(1);
          await s.say('m11_hug');
        } else {
          if (!flat) s.cine.cover([m.me, bt.a], { wideFirst: false });
          m.me.play({ clip: 'f_gestic_talk_angry_01', upper: true, loop: true });
          await s.say('m11_yell', { onLine: (line, _, dur) => portrait(line.who, dur) });
          m.me.stop?.('f_gestic_talk_angry_01', .5);
        }
        await s.wait(.8);
        if (!flat) s.cine.cover(all.map(q => (q as any).a ?? q), { wideFirst: true, side: 1 });
        let count = 0;
        await s.say('m11_why', { onLine: (line, _, dur) => {
          if (!flat) return;
          if ([0, 5, 8].includes(count++)) {
            s.shot({ from: flat.room(-3.59, 1.98, 1.62), to: flat.room(-3.75, 1.85, 1.59),
              look: flat.room(-3.89, -.48, 1.44), fov: 44, hand: .18, dur });
          } else portrait(line.who, dur);
        } });
        await s.wait(1.2);
      });
      g.flags.betoFound = true; g.flags.diskAtPlaza = true; m.vars.stats = [{ label: T('Carretas volcadas', 'Carts tipped over'), value: String(m.vars.onions ?? 0) }]; if ((m.vars.onions ?? 0) > 0) { g.economy.add(-20 * m.vars.onions, T('Cebollas del señor Quispe', 'Mr Quispe’s onions')); }
    } },
  ],
  after(g) { g.phone.later('beto', T('Te escribo del celular viejo de Doña Elvira. Tiene cuatro teclas y un solo juego. Gracias por no matarme.', 'I’m writing from Doña Elvira’s old phone. It has four keys and one game. Thanks for not killing me.'), 220); },
};
