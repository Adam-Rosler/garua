// 5 · Fiado — information is the only thing Doña Elvira does not sell on credit: a gas cylinder, a dentist who smokes, and a singer who knows room 304.
import { passengerApproach } from '../cineTaxi';
import type { MissionDef } from '../mission'; import { type Scr, standingMark } from '../script'; import type { P3 } from '../types'; import { T, ahead, d2, yawTo } from '../util'; import { type Indoor, type Spot, find, indoor, spot } from '../rooms'; import { clamp } from '../../core/math'; import { castOnly, keepClear, roomAhead } from './stagecraft'; import { freeMark } from './surface';
/** Dr. Inga at the front desk of his own surgery (or at the street door while
 * the building has no rooms). He shares the ground floor with a clothes shop,
 * whose counter comes first in the list of places. */
export async function surgery(m: Scr) {
  const g = m.g, d = g.places.at('dentist'), id = d.b ?? 'bhuj3bbp', r = await indoor(g, id, 0, d);
  // He is expecting us, however late the taxi gets there.
  const shop = m.ctx.buildings?.rec?.(id)?.shops?.findIndex((s: { cat: string }) => s.cat === 'dentist');
  const leave = shop >= 0 ? m.ctx.buildings?.holdShop?.(id, shop) : undefined;
  if (leave) m.f.defer(leave);
  ownShop(m, r, u => u.use === 'dentist', /^(reception|counter|desk)$/);
  const c = spot(g, r, r.real ? ['reception', 'counter', 'desk'] : [], .9);
  // The desk has a chair at the doctor's mark. He gets up for a visitor and
  // stands beside it; the visitor stands where the patients queue.
  const mark = r.real ? standingMark(m.ctx, m.at(c.pos, c.yaw, 0, .62)) as P3 : c.pos;
  const queue = r.real ? find(r, ['queue'], c.pos) : null;
  const me = queue && d2(queue.pos, mark) < 2.6 ? queue.pos : r.real ? ahead(c.pos, c.yaw, 1.5) : m.at(c.pos, c.yaw, 1.3);
  const doc = m.npc('paredes', 'paredes', mark, yawTo(mark, me), { gaze: true });
  return { r, c, doc, me };
}
/** Several shops share a ground floor, and the first counter in the building
 * can be the ironmonger's. Keep the places of the one shop that is meant. */
function ownShop(m: Scr, r: Indoor, mine: (unit: any) => boolean, need: RegExp) {
  if (!r.real) return;
  const key = (x: any) => typeof x === 'object' && x ? x.id : x;
  const own = (m.ctx.interiors as any)?.units?.(r.b)?.find((u: any) => u.level === r.level && mine(u));
  const rooms = new Set((own?.rooms ?? []).map(key));
  r.list = r.list.filter(s => rooms.has(key(s.room)));
  r.real = r.list.some(s => need.test(s.type));
}
/** Doña Elvira behind her counter (or at the door while her shop has no rooms) */
export async function bodega(m: Scr) {
  const id = m.g.places.bldg('bodega'), door = m.g.places.at('bodega');
  const r = await indoor(m.g, id, 0, door);
  // Resolve the shop index after the floor request has loaded the tile.
  // Elvira is expecting us. The shop can close while the player is on the way.
  const shop = m.ctx.buildings?.rec?.(id)?.shops?.findIndex((s: { name: string }) => s.name === door.name);
  const leave = shop >= 0 ? m.ctx.buildings?.holdShop?.(id, shop) : undefined;
  if (leave) m.f.defer(leave);
  ownShop(m, r, u => shop >= 0 && u.shop !== undefined ? u.shop === shop : u.use === 'bodega', /^(counter|cook|desk)$/);
  const c = spot(m.g, r, ['counter', 'cook', 'desk'], 1.1, .9);
  if (r.real) castOnly(m, id, 0, (c as Spot).room);
  // The counter is two steps from the open door. Passers-by on that bit of
  // pavement are right behind the lens, or in its way as Maca walks in.
  // Without her shop the whole scene is out there.
  keepClear(m, m.at(door.p, door.yaw, r.real ? -.8 : -2, r.real ? 0 : .9), r.real ? 3.2 : 5.5);
  const el = m.npc('elvira', 'elvira', c.pos, c.yaw), q = r.real ? freeMark(m, id, 0, ahead(c.pos, c.yaw, 1.75) as P3, [c.pos]) : m.at(c.pos, c.yaw, 1.4); if (d2(el.pos, c.pos) > 2.5) el.put(c.pos, c.yaw); if (r.real) keepClear(m, q, 6.5); return { r, el, c, stand: q }; }
const boot = (v: any) => () => { const o = [0, 0, 0]; const y = v.yaw ?? 0, b = -((v.spec?.dims?.[2] ?? 4.4) / 2 + .35); o[0] = v.pos[0] + Math.sin(y) * b; o[1] = v.pos[1]; o[2] = v.pos[2] + Math.cos(y) * b; return o; };
export const m05: MissionDef = {
  id: 'm05', n: 5, act: 1, title: T('Fiado', 'On Credit'), brief: T('Tres encargos para Doña Elvira', 'Three errands for Doña Elvira'), who: 'maca', giver: 'elvira', at: g => g.places.p('bodega'), yaw: -2.355, need: ['m04'], when: [7, 19], whenText: T('horario de bodega', 'shop hours'), reward: 60, respect: 4, rep: { santacruz: 6 }, start: T('Hablar con Doña Elvira', 'Talk to Doña Elvira'),
  invite: { from: 'elvira', text: T('Macarena. Pasa por la bodega. No traigas nada. Trae hambre', 'Macarena. Come by the shop. Bring nothing. Bring your appetite'), after: 90 },
  stages: [
    { id: 'encargo', async run(m) {
      const g = m.g, dr = g.places.at('bodega');
      if (m.resumed || d2(m.pos, dr.p) > 20) await m.place(dr.p, dr.yaw, { fade: m.resumed });
      m.music('calm', .4); const b = await bodega(m); await m.cab('bodega_kerb'); b.el.gaze(m.me);
      if (b.r.real) await m.goTo(b.stand, { r: 2.6, by: 'foot', goal: T('Habla con Doña Elvira', 'Talk to Doña Elvira'), route: false }); await m.converse('m05_elvira', [b.el, m.me], { wide: true, before: async s => { await s.walkMe(b.stand, yawTo(b.stand, b.el.pos), 3); s.faceMe(b.el.pos); void b.el.turnTo(b.stand); } });
      const cab = m.cars.get('cab')!, at = m.at(dr.p, dr.yaw + Math.PI, -.2, 1.7); const cyl = m.prop('gas_cylinder', at, 0, { own: true }); const I: any = m.ctx.player!.inventory; m.f.defer(() => I?.carry?.(null));
      await m.use(at, T('Cargar el balón de gas', 'Pick up the gas cylinder'), { goal: T('Lleva el balón de gas al taxi', 'Carry the gas cylinder to the cab'), hold: .6, clip: `${m.me.sex}_pickup_01` }); cyl.remove(); I?.carry?.('gas_cylinder'); await m.use(boot(cab), T('Meter el balón en la maletera', 'Put the cylinder in the boot'), { r: 2.2, goal: T('Mételo en la maletera de Viejito', 'Put it in Viejito’s boot'), icon: 'car' }); I?.carry?.(null); m.sfx('hood', cab.pos);
    } },
    { id: 'gas', async run(m) {
      const g = m.g, cab = await m.cab('bodega_kerb'); if (m.resumed) { await m.place(ahead(cab.pos, cab.yaw ?? 0, 0, -2), cab.yaw); } m.music('calm', .55); await m.getIn(cab, 0, T('Sube al taxi. Despacio', 'Get into the cab. Gently')); m.goal('Lleva el gas donde la señora Zoila, sin golpes', 'Take the gas to Señora Zoila without a bump'); let hit = 0; const st = m.delicate(cab, { name: T('Balón de gas', 'Gas cylinder'), soft: 7.5, crash: 1.3, onHit: l => { hit++; if (l > .015) m.bark('m05_gas_bump', 7); }, onZero: () => { void (m.ctx as any).destruct?.explode?.(ahead(cab.pos, cab.yaw ?? 0, -2, 0, .5), .4); m.fail(T('El balón explotó. Doña Elvira avisó.', 'The cylinder exploded. Doña Elvira did warn you.')); } });
      m.side('words', async s => { await s.until(() => m.speed > 3, 'rolls'); await s.ride('m05_gas', cab); }); await m.goTo(m.p('zoila_kerb'), { car: cab, r: 9, stop: true, label: T('Señora Zoila', 'Señora Zoila') }); m.vars.gas = Math.round(st.v * 100); await m.getOut(T('Baja y saca el balón', 'Get out and take the cylinder')); const I: any = m.ctx.player!.inventory, z = m.g.places.at('zoila'); m.f.defer(() => I?.carry?.(null)); await m.use(boot(cab), T('Sacar el balón', 'Take out the cylinder'), { r: 2.2, icon: 'car' }); I?.carry?.('gas_cylinder'); keepClear(m, m.at(z.p, z.yaw, -1)); const zo = m.npc('zoila', 'zoila', m.at(z.p, z.yaw, .7), z.yaw + Math.PI, { gaze: true }); await m.goTo(z.p, { r: 2, by: 'foot', goal: T('Llévalo a la puerta', 'Carry it to the door') }); I?.carry?.(null); m.prop('gas_cylinder', m.at(z.p, z.yaw, .4, 1), 0, { own: true });
      // The cylinder now stands beside the door and is solid. Without a mark of
      // her own Maca can be where it lands, and is pushed aside mid-shot. The
      // railing on the other side of the path leaves this half of it free.
      const step = m.at(z.p, z.yaw, -.85, .35);
      await m.converse('m05_zoila', [zo, m.me], { wide: true, before: async s => { await s.walkMe(step, yawTo(step, zo.pos), 3); s.faceMe(zo.pos); } }); const tip = Math.round(4 + 12 * st.v); g.economy.add(tip, T('Propina de la señora Zoila', 'Señora Zoila’s tip')); void zo.goTo(m.at(z.p, z.yaw, 1.6)); if (!hit) m.toast('Ni un golpe. El balón llegó bostezando.', 'Not a single bump. The cylinder arrived yawning.', { kind: 'good' });
    } },
    { id: 'dentista', async run(m) {
      const g = m.g, cab = await m.cab('zoila_kerb'); if (m.resumed) await m.place(m.p('zoila'), m.yaw('zoila') + Math.PI); m.music('calm', .5); const d = g.places.at('dentist'); roomAhead(m, 'bhuj3bbp', 0, d.p); m.side('call', async s => { await s.wait(3); await s.call('elvira', 'm05_call2'); }); await m.goTo(m.p('dentist_kerb'), { car: cab, r: 12, stop: true, goal: T('Ve al consultorio del doctor Inga', 'Go to Dr. Inga’s surgery'), label: T('Dr. Inga Rojas, dentista', 'Dr. Inga Rojas, dentist') }); const { r, c, doc, me } = await surgery(m);
      if (r.real) castOnly(m, 'bhuj3bbp', 0, c.room); else keepClear(m, d.p);
      await m.goTo(me, { r: 2.4, by: 'foot', goal: T('Entra y pregunta por el doctor', 'Go in and ask for the doctor') }); const both = [doc, m.me];
      await m.converse('m05_paredes', both, { wide: true, before: async s => {
        await s.walkMe(me, yawTo(me, doc.pos), 3);
        // The chair can move the standing mark around the counter.
        if (r.real) s.faceMe(doc.pos);
      } });
      const k = await m.choice(T('Ciento ochenta soles en cigarros. El doctor suda.', 'A hundred and eighty soles in cigarettes. The doctor is sweating.'), [{ es: 'Avergonzarlo', en: 'Shame him', mood: 'tense' }, { es: 'Cambiarlo por información', en: 'Trade it for information', mood: 'calm' }], { who: 'Maca', fallback: 0, label: 'm05_paredes' });
      // Maca makes the offer. Come in close after the choice instead of
      // repeating the whole two-shot through the moving surgery door.
      await m.converse(k === 0 ? 'm05_paredes_shame' : 'm05_paredes_trade', both, {
        wide: false, before: async s => {
          // In a tight room the entry camera may already be on Maca.
          if (s.cine.shotNow?.focus !== m.me) s.shot(s.cine.single(m.me, doc.a, { close: true, dur: 5 }));
        },
      });
      m.vars.trade = k === 1; if (k === 0) { m.vars.owed = 180; g.economy.add(180, T('Deuda del doctor Inga', 'Dr. Inga’s debt')); } else { g.flags.zubiateTooth = true; g.rep.add('santacruz', 2, 'inga'); }
    } },
    { id: 'lucho', async run(m) {
      const g = m.g, cab = await m.cab('dentist_kerb'); if (m.resumed) await m.place(m.p('dentist'), m.yaw('dentist') + Math.PI); m.music('calm', .5); m.side('call', async s => { await s.wait(3); await s.call('elvira', 'm05_call3'); }); const d = g.places.at('picanteria'), out = d.yaw + Math.PI;
      // The next scene is at her counter: send the shop's own people home on
      // the way there, not past the actors once the scene has started.
      castOnly(m, g.places.bldg('bodega'), 0, null);
      roomAhead(m, g.places.bldg('bodega'), 0, g.places.p('bodega'));
      const q = m.at(d.p, out, .6, 1.2), lu = m.npc('lucho', 'lucho', q, out); lu.a.play({ clip: 'm_idle_drunk_01', loop: true }); const clear = keepClear(m, m.at(q, out, 2.2), 4.8); m.prop('plastic_chair', m.at(q, out, -.4, 1.1), out + .3); m.prop('guitar', m.at(q, out, -.55, .55), out, { own: true, solid: false, pitch: -.22 });
      await m.goTo(m.p('picanteria_kerb'), { car: cab, r: 10, stop: true, goal: T('Recoge a don Lucho en la picantería', 'Pick up Don Lucho at the picantería'), label: T('Picantería Tía Pepa', 'Picantería Tía Pepa') });
      const seat = m.guest(cab), clearCab = keepClear(m, cab.pos, 3.6);
      await m.scene('m05_lucho', async s => {
        const lines = g.dialog.ids('m05_lucho');
        s.shot({ from: ahead(q, out, 5.2, 1.85, 1.48), to: ahead(q, out, 3.85, 1.45, 1.48),
          look: lu.a, focus: lu.a, fov: 28, dur: 3.2, aperture: 3.1 });
        lu.gaze(m.me);
        await s.say(lines[0]);
        s.shot(s.cine.car(cab, m.me, 5));
        await s.say(lines[1]);
        // Cut from Maca's reply to the final few steps by the door.
        const approach = passengerApproach(s, cab, seat, 3.85);
        lu.stop();
        lu.a.stop?.('m_idle_drunk_01', .2);
        lu.put(approach.from, approach.yaw);
        s.shot(approach.shot(lu.a));
        // Hold the driver's response through boarding. Lucho changes from a
        // walking pose to the seated rig as the scene releases.
        await Promise.all([s.say(lines[2]), (async () => {
          if (approach.moving) await s.go(lu, approach.door, { speed: 1.05, straight: true });
          else await s.wait(3);
          s.shot(s.cine.car(cab, m.me, 3));
          await s.wait(.85);
        })()]);
      }, { end: () => { lu.sitIn(cab, seat); clear(); clearCab(); } });
      m.goal('Lleva a don Lucho a la bodega, suavecito en las curvas', 'Drive Don Lucho to the shop, easy on the bends'); let calm = 1, vx = 0, vz = 0, told = 0, sick = 0; m.f.defer(() => g.hud.bar(null)); m.f.every(dt => { if (m.car !== cab || dt <= 0) return; const v = cab.vel ?? [0, 0, 0], a = Math.hypot((v[0] - vx) / dt, (v[2] - vz) / dt); vx = v[0]; vz = v[2]; const y = cab.yaw ?? 0, w = Math.abs((cab as any).angVel?.[1] ?? 0) * m.speed; const rough = Math.max(Math.min(a, 14), w) - 3.4; calm = clamp(calm - Math.max(0, rough) * .045 * dt + (rough < 0 ? .022 * dt : 0), 0, 1); void y; g.hud.bar({ v: calm, danger: calm < .4, ...T('Estómago de don Lucho', 'Don Lucho’s stomach') }); if (calm < .45) m.bark('m05_lucho_sick', 18); if (calm <= 0) { calm = 1; sick++; g.economy.add(-35, T('Limpieza del tapiz', 'Cleaning the upholstery')); m.toast('El pisco tomó la palabra. Menos S/ 35 de lavado.', 'The pisco took the floor. Minus S/ 35 for cleaning.', { kind: 'bad' }); } });
      const ride = m.side('ride', async s => { const L = g.dialog.ids('m05_lucho_ride'); await s.wait(9); for (const id of L) { await s.ride(id, cab); told++; await s.wait(told === 1 ? 7 : .4); } }); await m.goTo(m.p('bodega_kerb'), { car: cab, r: 10, stop: true, label: T('Bodega Doña Elvira', 'Doña Elvira’s shop') }); if (told < 4) { const L = g.dialog.ids('m05_lucho_ride').slice(told); m.goal('Escucha a don Lucho', 'Listen to Don Lucho');
        // On a fast drive he is in the middle of a sentence. Let him finish it.
        await m.until(() => !g.dialog.now, 'line'); if (ride.alive) ride.end('arrived');
        for (const id of L) if (!g.dialog.log.slice(-6).includes(id)) await m.say(id); } m.g.flags.room304 = true; m.vars.sick = sick; await lu.alight(); void lu.goTo(m.p('bodega'), { speed: 1 });
    } },
    { id: 'pago', async run(m) {
      const g = m.g, dr = g.places.at('bodega'); if (m.resumed) await m.place(dr.p, dr.yaw); await m.cab('bodega_kerb'); const b = await bodega(m); m.music('calm', .4); b.el.gaze(m.me); await m.goTo(b.r.real ? b.stand : dr.p, { r: 2.6, by: 'foot', goal: T('Cobra lo tuyo: habla con Doña Elvira', 'Collect your pay: talk to Doña Elvira'), route: false });
      await m.converse('m05_paid', [b.el, m.me], { before: async s => {
        const start = g.time;
        await s.walkMe(b.stand, yawTo(b.stand, b.el.pos), 3);
        s.faceMe(b.el.pos);
        // A doorstep start can take only one tick. Let a tracking shot
        // already on Maca register before revealing Elvira at the counter.
        if (s.cine.shotNow?.focus === m.me && g.time - start < .55) await s.wait(.55 - (g.time - start));
      } });
      if (m.vars.owed) g.economy.add(-180, T('Entregado a Doña Elvira', 'Handed to Doña Elvira')); m.ctx.player!.give?.('pan', 2); m.vars.stats = [{ label: T('Balón de gas', 'Gas cylinder'), value: `${m.vars.gas ?? 100} %` }, { label: T('Tapiz', 'Upholstery'), value: m.vars.sick ? T('Víctima', 'Casualty') : T('Intacto', 'Intact') }];
    } },
  ],
  after(g) { g.phone.later('elvira', T('La puerta de atras no cierra bien. No es una indirecta', 'The back door does not close properly. That is not a hint'), 200); g.phone.chat('elvira_pan', 900); },
};
