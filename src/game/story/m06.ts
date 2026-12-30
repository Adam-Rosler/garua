// 6 · Cuarto 304 — a wall of photographs with a hole in the middle, two men with moustaches, and four roofs down to the avenue.
import { roofCrossing } from './m06Crossing'; import { floorSpot, openSide } from './surface';
import type { MissionDef } from '../mission'; import { type Scr, standingMark } from '../script'; import type { P3 } from '../types'; import { T, ahead, d2, d3, yawTo } from '../util'; import { clearing, indoor, isIn, spot, unit, type Spot } from '../rooms'; import { page } from '../dressing'; import { castOnly, roomAhead } from './stagecraft';
/** forty small prints in rows, one missing: painted, seen from a metre away */
const wallPaint = (c: OffscreenCanvasRenderingContext2D, w: number, h: number) => { c.clearRect(0, 0, w, h); let s = 11; const r = () => (s = (s * 16807) % 2147483647) / 2147483647; const nx = 10, ny = 4, pw = w / nx, ph = h / ny; for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { if (i === 6 && j === 1) { c.fillStyle = 'rgba(230,220,190,.5)'; c.fillRect(i * pw + pw * .1, j * ph + ph * .05, pw * .2, ph * .08); c.fillRect(i * pw + pw * .7, j * ph + ph * .05, pw * .2, ph * .08); continue; } c.save(); c.translate((i + .5) * pw, (j + .5) * ph); c.rotate((r() - .5) * .07); const W = pw * .88, HH = ph * .8; c.fillStyle = '#efe9da'; c.fillRect(-W / 2, -HH / 2, W, HH); const sky = c.createLinearGradient(0, -HH * .45, 0, HH * .3); const g = 150 + r() * 50; sky.addColorStop(0, `rgb(${g},${g + 6},${g + 10})`); sky.addColorStop(1, `rgb(${g + 25},${g + 24},${g + 20})`); c.fillStyle = sky; c.fillRect(-W * .46, -HH * .44, W * .92, HH * .78); c.fillStyle = `rgb(${70 + r() * 30},${66 + r() * 20},${56 + r() * 16})`; c.beginPath(); c.moveTo(-W * .46, HH * .34); c.lineTo(-W * .46, -HH * (.02 + r() * .1)); for (let k = 0; k <= 6; k++) c.lineTo(-W * .46 + W * .92 * k / 6, -HH * (.02 + r() * .14)); c.lineTo(W * .46, HH * .34); c.fill(); c.fillStyle = `rgb(${60 + r() * 20},${84 + r() * 20},${58})`; c.fillRect(-W * .46, -HH * .06, W * .92, HH * .05); c.fillStyle = `rgb(${88 + r() * 20},${104 + r() * 16},${112})`; c.fillRect(-W * .46, HH * .22, W * .92, HH * .12); c.fillStyle = '#b9542b'; c.font = `600 condensed ${ph * .09}px "Garua Text",sans-serif`; c.fillText(`${j * nx + i + 1}`, -W * .44, HH * .47); c.fillStyle = 'rgba(225,205,150,.7)'; c.fillRect(-pw * .12, -HH * .56, pw * .24, ph * .09); c.restore(); } };
const badge = (c: OffscreenCanvasRenderingContext2D, w: number, h: number) => {
  const text = (t: string, y: number, size: number, color: string, weight = 700) => {
    c.fillStyle = color; c.textBaseline = 'middle'; c.font = `${weight} condensed ${h * size}px "Garua Text",sans-serif`; c.fillText(t, w * .06, h * y, w * .54);
  };
  c.fillStyle = '#e8e4d8'; c.fillRect(0, 0, w, h); c.fillStyle = '#12353a'; c.fillRect(0, 0, w, h * .2); c.fillRect(0, h * .93, w, h * .07);
  text('GRUPO FARALLÓN', .105, .1, '#e8e4d8', 600);
  // name over surname, the photograph beside both
  text('NOEMÍ', .35, .17, '#16282b', 800); text('ARRIETA', .53, .17, '#16282b', 800);
  text('Ing. Geotecnia', .7, .09, '#16282b', 500); text('Turno A', .82, .09, '#7b2d1d', 500);
  c.fillStyle = '#c9b79c'; c.fillRect(w * .66, h * .27, w * .28, h * .59); c.save(); c.beginPath(); c.rect(w * .66, h * .27, w * .28, h * .59); c.clip();
  c.fillStyle = '#3c2b22'; c.beginPath(); c.ellipse(w * .8, h * .5, w * .07, h * .14, 0, 0, 7); c.fill(); c.beginPath(); c.ellipse(w * .8, h * .87, w * .11, h * .2, 0, Math.PI, 0); c.fill(); c.restore();
};
async function room(m: Scr) {
  const g = m.g, r = await indoor(g, g.places.bldg('hostel'), 2, g.places.at('hostel')); let S: Spot[] = r.real ? unit(g, r, '304', 3) : []; const roof = g.places.at('roof0'); const base: P3 = S.length ? S[0].pos : m.p('roof0'); if (!S.length) S = [[0, 0], [1.6, .8], [-1.4, 1], [.4, -1.8]].map(([a, b], i) => ({ type: ['desk', 'bed', 'table', 'stand'][i], pos: ahead(base, roof.yaw, a, b), yaw: roof.yaw })); const used = new Set<Spot>(); const take = (t: string[]): Spot => { const s = S.find(q => t.includes(q.type) && !used.has(q)) ?? S.find(q => !used.has(q)) ?? S[0]; used.add(s); return s; };
  const wall = take(['desk', 'table', 'stand']), bed = take(['bed', 'sofa']), table = take(['table', 'sofa', 'stand', 'wardrobe']), floor = take(['stand', 'wardrobe', 'sink', 'sofa']); return { real: r.real, wall, bed, table, floor, all: S };
}
/** Where the photographs hang. The walls between the rooms are solid only
 * once somebody is on that floor, and until then a ray goes on to the glass of
 * the façade. So this reads the floor plan: a plain wall with a room on its
 * other side, no door in it, and floor to stand on in front of it. */
function wallSpot(m: Scr, s: Spot, bldg: string, level: number): { p: P3; yaw: number } {
  const I: any = m.ctx.interiors, eye = s.pos[1] + 1.5;
  let plan: any = null, home: any; try { plan = I?.floorplan?.(bldg, level); home = I?.at?.(s.pos)?.room; } catch { }
  const inside = (P: number[][], x: number, z: number) => { let on = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) if (P[i][1] > z !== P[j][1] > z && x < (P[j][0] - P[i][0]) * (z - P[i][1]) / (P[j][1] - P[i][1]) + P[i][0]) on = !on; return on; };
  const id = typeof home === 'object' && home ? home.id : home, rooms: any[] = (plan?.rooms ?? []).filter((r: any) => !r.outdoor), own = rooms.filter(r => r.id === id);
  const across = [-1.05, -.5, 0, .5, 1.05]; let best: { p: P3; yaw: number } | null = null, near = 1e9;
  for (const r of own) for (let i = 0; i < r.poly.length; i++) {
    const a = r.poly[i], b = r.poly[(i + 1) % r.poly.length], len = Math.hypot(b[0] - a[0], b[1] - a[1]); if (len < 2.3) continue;
    const u = [(b[0] - a[0]) / len, (b[1] - a[1]) / len];
    for (let k = 1.15; k <= len - 1.1; k += .3) for (const n of [[u[1], -u[0]], [-u[1], u[0]]]) {
      const at = (t: number, f: number): [number, number] => [a[0] + u[0] * (k + t) + n[0] * f, a[1] + u[1] * (k + t) + n[1] * f];
      if (!across.every(t => inside(r.poly, ...at(t, .3))) || !inside(r.poly, ...at(0, 1.2)) || !inside(r.poly, ...at(0, 2.2))) continue;
      if (!across.every(t => rooms.some(q => inside(q.poly, ...at(t, -.45))))) continue;
      const c = at(0, .02);
      if ((plan.doors ?? []).some((d: any) => Math.hypot((d.a[0] + d.b[0]) / 2 - c[0], (d.a[1] + d.b[1]) / 2 - c[1]) < 1.7)) continue;
      const dist = Math.hypot(c[0] - s.pos[0], c[1] - s.pos[2]) + (tall(m, at(0, .3), s.pos[1]) ? 20 : 0);
      if (dist < near) { near = dist; best = { p: [c[0], eye, c[1]], yaw: Math.atan2(n[0], n[1]) }; }
    }
  }
  if (best) return best;
  const q = ahead(s.pos, s.yaw, .8); return { p: [q[0], eye, q[2]], yaw: s.yaw + Math.PI };
}
/** a cupboard, a shelf or a picture where the photographs would go */
function tall(m: Scr, q: [number, number], floor: number): boolean {
  const L: any[] = (m.ctx.interiors as any)?.propsNear?.([q[0], floor + 1.4, q[1]], 1.3) ?? [];
  return L.some(t => (t.pos[1] - floor) + (t.height ?? 0) > 1.1);
}
const ROOFS = ['roof0', 'roof1', 'roof2', 'roof2b', 'roof3', 'roof4', 'roof_end'];
const crossings = [
  T('Pasar al techo de al lado', 'Cross to the next roof'),
  T('Pasar a la azotea grande', 'Cross to the big roof'), // or up to it: see upOrOver
  null, // both marks are on the same terrace
  T('Bajar al techo del hostal', 'Drop to the hostel roof'),
  T('Cruzar a las tiendas de la esquina', 'Cross to the corner shops'),
  T('Bajar por la escalera de servicio', 'Take the service stairs')
];
/** The big terrace has been level with this one and two storeys above it,
 * depending on the survey. Say what the player sees. */
const upOrOver = (rise: number) => rise > 1.5 ? T('Subir a la azotea de arriba', 'Climb to the upper roof') : crossings[1]!;
/** A free climb works at some parapets. At others the neighbouring roof
 * is two storeys higher, or across an alley. Offer a cut across the gap
 * from the departure mark, while accepting players who find their own way. */
async function cross(m: Scr, pts: P3[], i: number) {
  const from = pts[i], to = pts[i+1], label = i === 1 ? upOrOver(to[1] - from[1]) : crossings[i], last = i === pts.length - 2;
  const goal = last ? T('Baja a la calle', 'Get down to the street') : T('Escapa por las azoteas', 'Escape over the rooftops');
  const reach = (s: Scr) => s.goTo(to, { r: last ? 4 : 3.6, by:'foot', h:2.6, icon:'objective', route:false, goal });
  if (!label) return reach(m);
  // Mark the outgoing edge. A runner coasts past the centre of the amber
  // landing circle and would otherwise have to turn back for the prompt.
  const y = yawTo(from, to), edge = ahead(from, y, 2.5);
  const route = await m.any(reach, s => s.use(edge, label, {
    r:6.2, icon:'door', priority:4, plain:true, enabled:() => !s.car && Math.abs(s.pos[1] - from[1]) < 2.5
  }));
  if (route === 0) return;
  const next = last ? m.cars.get('cab')?.pos ?? m.p('roof_kerb') : pts[i+2];
  const out = yawTo(to, next);
  await m.scene('m06_cross_' + i, s => roofCrossing(s, i, to, y, out),
    { end:() => m.place(to, out, { fade:false }) });
}

export const m06: MissionDef = {
  id: 'm06', n: 6, act: 2, title: T('Cuarto 304', 'Room 304'), brief: T('Hostel La Esquina, frente al parque', 'Hostel La Esquina, opposite the park'), who: 'maca', giver: 'katy', at: g => g.places.p('hostel'), yaw: -2.17, need: ['m05'], when: [16, 23], whenText: T('la tarde, cuando cambia el turno', 'the evening, when the shift changes'), reward: 0, respect: 5, start: T('Entrar al hostel', 'Go into the hostel'),
  stages: [
    { id: 'recepcion', async run(m) {
      const g = m.g, d = g.places.at('hostel'); if (m.resumed) await m.place(d.p, d.yaw); roomAhead(m, g.places.bldg('hostel'), 2, d.p); m.weather('overcast', 30); m.music('tension', .3); const r = await indoor(g, g.places.bldg('hostel'), 0, d), c = spot(g, r, ['counter', 'reception', 'desk'], .9, .7, d.p); if (r.real) castOnly(m, g.places.bldg('hostel'), 0, c.room); const ka = m.npc('katy', 'katy', c.pos, c.yaw, { gaze: true }), me = r.real ? ahead(c.pos, c.yaw, 1.6) : m.at(c.pos, c.yaw, 1.4); ka.a.play({ clip: 'f_cell_phone_textmessage', loop: true, upper: true });
      await m.goTo(me, { r: 2.4, by: 'foot', goal: T('Pregunta en la recepción', 'Ask at the front desk'), route: false }); await m.converse('m06_desk', [ka, m.me], { wide: true, before: async s => { await s.walkMe(me, yawTo(me, ka.pos), 3); } });
      const R = await room(m); if (R.real) { m.goal('Sube a pie hasta el cuarto 304', 'Walk up to room 304'); await m.f.step('304', m.f.until(() => d3(m.pos, R.bed.pos) < 4.2 && Math.abs(m.pos[1] - R.bed.pos[1]) < 1.4, '304'), { do: 'reach', pos: () => R.bed.pos, r: 2, by: 'foot', h: 1.4 }); } else { await m.use(d.p, T('Subir a pie', 'Take the stairs'), { icon: 'home', goal: T('Sube al 304', 'Go up to 304') }); await m.place(R.wall.pos, R.wall.yaw); }
    } },
    { id: 'cuarto', async run(m) {
      const g = m.g, R = await room(m); if (m.resumed) await m.place(R.bed.pos, R.bed.yaw); m.music('tension', .35); m.goal('Busca qué estaba investigando Beto', 'Find out what Beto was looking into'); const W = wallSpot(m, R.wall, g.places.bldg('hostel'), 2);
      // Somebody lived here until last week. No clue lies in a dark room.
      if (R.real) for (const s of [R.wall, R.bed, R.table, R.floor]) { const id: any = (s as any).room, n = typeof id === 'object' && id ? id.id : id; if (n === undefined) continue; const lamp = (on: boolean | null) => { try { (m.ctx.interiors as any).setLight?.(g.places.bldg('hostel'), 2, n, on); } catch { } }; lamp(true); m.f.defer(() => lamp(null)); }
      m.sheet(W.p, W.yaw, 2, .84, wallPaint, { res: 420, dist: 26 }); const on = (s: Spot, u: number, f = .35): P3 => { const q = ahead(s.pos, s.yaw, f), h = m.ctx.physics?.raycast?.([q[0], s.pos[1] + 1.5, q[2]], [0, -1, 0], 1.5, 1); return [q[0], h ? h.point[1] + .004 : s.pos[1] + u, q[2]]; };
      // Not every flat on this floor has a bed among its places: then Beto's
      // stands on the free floor nearest to them.
      let b = on(R.bed, .55);
      if (R.real && R.bed.type !== 'bed') {
        const free = clearing(g, R.bed.pos, 1.1, 2.2, { r: 5, yaw: R.bed.yaw });
        if (free) {
          m.prop('bed_single', free.pos, free.yaw, { own: true });
          b = ahead(free.pos, free.yaw, .35); b[1] = free.pos[1] + .565;
        } else b = on(R.bed, .05, .85);
      }
      const t = on(R.table, .75), n = on(R.floor, .05);
      // Lay them on what is seen there, not inside the blanket or the cushions.
      const laid: P3[] = [], lay = (q: P3, s: Spot, size: number) => { const spot = (w: number) => floorSpot(m, g.places.bldg('hostel'), 2, [q[0], s.pos[1] + .1, q[2]], w, { not: laid }), p = R.real && (spot(size + .4) ?? spot(size)); /* with floor around it, or a sofa's arm hangs into the picture */ if (p) { q[0] = p[0]; q[1] = p[1]; q[2] = p[2]; } laid.push(q); };
      lay(b, R.bed, .16); lay(t, R.table, .2); lay(n, R.floor, .34);
      m.sheet([b[0], b[1] + .01, b[2]], .4, .13, .085, badge, { pitch: -Math.PI / 2, res: 900, dist: 14 }); m.sheet([t[0], t[1] + .01, t[2]], 1.1, .08, .2, page(['VETERINARIA MICHI', '', 'Collar antipulgas', 'c/ cascabel ... S/ 12', '', 'TOTAL  S/ 12.00', 'Vuelva pronto'], { size: .055 }), { pitch: -Math.PI / 2, res: 900, dist: 12 }); m.prop('ph:notebook_open', n, .9, { own: true, solid: false });
      m.vars.found = 0; await m.collect([{ id: 'm06_wall', pos: W.p, label: T('Mirar las fotos', 'Look at the photos'), r: 2.2, icon: 'photo' }, { id: 'm06_badge', pos: b, label: T('Revisar la cama', 'Search the bed'), r: 1.7, icon: 'question' }, { id: 'm06_receipt', pos: t, label: T('Leer la boleta', 'Read the receipt'), r: 1.7, icon: 'question' }, { id: 'm06_notebook', pos: n, label: T('Abrir el cuaderno', 'Open the notebook'), r: 1.8, icon: 'question' }], async (id, s) => {
        // The bed and wall prompts overlap. Two accepted interactions can
        // resume on the same tick, so give each clue its own complete shot.
        while (s.inScene) await s.f.until(() => !s.inScene, 'previous clue shot');
        m.vars.found++; const at = id === 'm06_wall' ? W.p : id === 'm06_badge' ? b : id === 'm06_receipt' ? t : n; await s.scene(id, async q => {
          // A search can end with Maca standing on the notebook. Step
          // clear so the lens can travel above the page, outside her legs.
          if (id !== 'm06_wall' && d2(at, m.pos) < .72) {
            const out = d2(at, m.pos) > .12 ? yawTo(at, m.pos) : (m.me.yaw ?? 0) + Math.PI;
            // Stay on the room's floor, including its rooftop fallback.
            const mark = ahead(at, out, .94);
            mark[1] = m.pos[1];
            await q.walkMe(mark, yawTo(mark, at), 1.8);
          }
          // The lens travels along the photographs. She looks from behind it.
          if (id === 'm06_wall') {
            const mark = ahead(at, W.yaw, 1.9, .1); mark[1] = R.wall.pos[1];
            await q.place(standingMark(m.ctx, mark), W.yaw + Math.PI, { fade: false });
          }
          // Read from the foot of the page, wherever she came from.
          const y = id === 'm06_badge' ? .4 : id === 'm06_receipt' ? 1.1 : id === 'm06_notebook' ? .9 : yawTo(at, m.pos);
          if (id === 'm06_wall') { q.shot({ from: ahead(at, W.yaw, .75, .8, .1), to: ahead(at, W.yaw, .95, -.55, .02), look: ahead(at, W.yaw, 0, .5, .05), lookTo: ahead(at, W.yaw, 0, -.3, 0), fov: 46, dur: 8, clear: false }); } else q.shot({ from: ahead(at, y, .12, 0, .62), to: ahead(at, y, .06, 0, .4), look: at, fov: id === 'm06_badge' ? 21 : 34, dur: 6, clear: false, aperture: .6, focus: at }); await q.say(id); await q.wait(.4); });
        if (id === 'm06_notebook') await m.g.hud.read(T('Cuaderno de Beto', 'Beto’s notebook'), T('Martes: 6 camiones. Miércoles: 9. Jueves: 11.\n\nEntran llenos. Salen vacíos. ¿Quién riega una piedra?\n\nN. dice que con 85 % el cerro se acuerda de que es arena.\n\nSI MOJA CUATRO NOCHES SEGUIDAS, SACAR A LA GENTE DEL PARQUE.\n\n(Comprar pilas. Pedir perdón a Maca por lo de la bici, 2009.)', 'Tuesday: 6 trucks. Wednesday: 9. Thursday: 11.\n\nThey go in full. They come out empty. Who waters a stone?\n\nN. says that at 85 % the cliff remembers it is sand.\n\nIF IT GETS WET FOUR NIGHTS IN A ROW, GET THE PEOPLE OUT OF THE PARK.\n\n(Buy batteries. Say sorry to Maca about the bike, 2009.)'), 'Beto', 'note');
      }); g.flags.badge = true; m.goal(null); await m.wait(.6);
      const dr = R.all.length > 2 ? R.all[R.all.length - 1] : R.floor; await m.scene('m06_intruders', async s => { m.steps(dr.pos, 9, { id: 'foot_wood', from: .35, to: 1 }); const face = openSide(m, m.pos, m.ctx.player!.yaw + .42, .98, 1.55), back = openSide(m, m.pos, face + Math.PI - .7, 1.14, 1.5); s.shot({ from: ahead(m.pos, face, .98, 0, 1.55), look: m.me, fov: 30, dur: 9, aperture: .6, focus: m.me, clear: false }); m.me.play({ clip: 'f_gestic_listen_nervous_01', loop: true, upper: true }); const L = g.dialog.ids('m06_intruders'); for (const id of L.slice(0, 3)) await s.say(id, { fx: 'door' as any }); s.shot({ from: ahead(m.pos, back, 1.14, 0, 1.5), look: m.me, fov: 28, dur: 4, clear: false, aperture: .6, focus: m.me }); await s.say(L[3]); await s.wait(.3); }, { stay: true, end: () => { } });
      await m.black(true, .3); m.sfx('door_sliding_open'); m.sfx('foot_metal', undefined, { delay: .8 });
    } },
    { id: 'azotea', nosave: true, async run(m) {
      const g = m.g, pts = ROOFS.map(r => m.p(r)), y0 = yawTo(pts[0], pts[1]);
      await m.place(pts[0], y0);
      m.weather('overcast', 4);
      m.music('chase', .85);
      // Have the cab waiting in the street before the camera looks down.
      await m.cab('roof_kerb', false);
      const L = g.dialog.ids('m06_roof');
      const men = ['guard1', 'guard2'].map((id, i) =>
        m.npc('p' + i, id, ahead(pts[0], y0, -4.3, -.65 - i * 1.3), y0));
      m.npc('lady', 'zoila', ahead(pts[3], 1.2, 2, 2.4), 2, { gaze:true });
      m.prop('clothesline', ahead(pts[3], .4, 2.4, 2.4), .4, { own:true, solid:false });
      m.prop('clothesline', ahead(pts[2], .4, -2.2, 2.4), .5, { own:true, solid:false });
      let grabbed = 0, passed = 0;
      // Run on each roof. At a change of level the guards follow out of
      // sight, instead of sprinting through parapets and dropping to the road.
      for (const [i, b] of men.entries()) m.side('chase', async s => {
        await s.wait(2.4 + i * .4);
        // When the player has already jumped, let the landing callout play cleanly.
        if (!i && !passed && !s.inScene) s.talkOver(L[0]);
        for (let j = 0; j < pts.length - 1; j++) {
          const at = pts[j], y = yawTo(at, pts[j+1]);
          if (j && crossings[j-1]) {
            await s.wait(2.1 + i * .4);
            await s.until(() => !s.inScene && !g.inView(at, 65), 'crossing');
            b.put(ahead(at, y, -.8, (i - .5) * 1.1), y);
          }
          await s.go(b, at, { speed:4.1, straight:true, yaw:y });
          await s.until(() => passed > j, 'next roof');
        }
      });
      m.f.every(dt => {
        const d = Math.min(...men.map(b => d3(b.pos, m.pos)));
        grabbed = !m.inScene && d < 1.5 ? grabbed + dt : 0;
        if (grabbed > .8) { m.fail(T('Te agarraron en la azotea.', 'They caught you on the roof.')); return false; }
      });
      m.failIf(() => m.pos[1] < 88 && d2(m.pos, m.p('roof_end')) > 34, T('Te caíste de la azotea.', 'You fell off the roof.'));
      for (let i = 0; i < pts.length - 1; i++) {
        await cross(m, pts, i);
        passed = i + 1;
        if (i === 0) m.talkOver(L[1]);
        if (i === 2) m.talkOver(L[2]);
      }
      // The last roof is short: let her finish her apology before the street.
      await m.until(() => !g.dialog.now, 'the sentence');
    } },
    { id: 'taxi', nosave: true, async run(m) {
      const g = m.g, cab = await m.cab('roof_kerb'); if (m.resumed) await m.place(m.p('roof_end'), m.yaw('roof_end')); m.music('chase', .7); await m.getIn(cab, 0, T('Súbete al taxi', 'Get into the cab')); const near = m.road(ahead(cab.pos, cab.yaw ?? 0, -48), cab.yaw), c = m.ctx.traffic?.spawnOnRoad?.('sedan_puquio', cab.pos, { minRoad: 60, maxRoad: 140, hidden: true, paint: [.015, .016, .018] } as any) ?? m.vehicle('tail', 'sedan_puquio', near.pos, near.yaw, { paint: [.015, .016, .018], plate: 'F1R-200' }); m.cars.set('tail', c); const a = m.npc('t1', 'guard1', near.pos, 0), b = m.npc('t2', 'guard2', near.pos, 0); a.sitIn(c, 0); b.sitIn(c, m.guest(c, true)); m.drive(c, { chase: cab, tactic: 'follow', style: 'race' });
      await m.shake([c], { dist: 150, secs: 4, goal: T('Pierde al sedán negro', 'Lose the black sedan') }); m.halt(c); m.music('calm', .3); m.goal(null); await m.wait(1.2); await m.call('teo', 'm06_safe'); g.flags.noemiName = true; m.vars.stats = [{ label: T('Azoteas', 'Rooftops'), value: '4' }];
    } },
  ],
  after(g) { g.phone.later('beto', T('Este mensaje se envió solo. No respondas. En serio. No resp', 'This message sent itself. Do not reply. Seriously. Do not re'), 240); g.stat('roofs', 4); void isIn; },
};
