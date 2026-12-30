// 18 · Farallón — a ravine in the fog, a steel gate, a brother, a red wheel. And the last time Maca reads the road aloud.
import type { Vehicle } from '../../core/types';
import { vehicleSpace } from '../vehicleSpace';
import type { MissionDef } from '../mission'; import { atLarge } from './jose'; import type { Scr } from '../script'; import type { P3 } from '../types'; import { Path, T, ahead, d2, d3, floorAt, yawTo } from '../util'; import { clamp } from '../../core/math'; import { Pace } from '../pace'; import * as S from './sets'; import { boulder, front, keepClear, tremor, lamp } from './stagecraft'; import { levelWalk } from './surface';
const t = (m: Scr, id: string) => S.at(m.g, 'tunnel', id), OUT = -.927, TOP: P3 = [556, 68.1, 1540], END: P3 = [-1008, 18.5, 517];
// Stage the run-up on the cliff side of the median fence. Its steel posts
// used to knock a straight acceleration into the left side of the portal.
const runUp = (m: Scr, mouth: P3) => m.at(mouth, OUT, 16.8);
// The garage deliberately keeps a nearby cab. On a cut it may still be
// around the last bend, beyond the pump room, or facing across the portal.
function alignCab(m: Scr, cab: Vehicle, mark: P3, yaw: number, aim?: P3) {
  if (!('teleport' in cab) || typeof cab.teleport !== 'function') return;
  if (cab.driver && cab.driver !== m.me) return;
  if (d3(cab.pos,mark) < .35 && Math.cos((cab.yaw ?? 0) - yaw) > .999) return;
  // At the portal a free bay across the median is unusable. A traffic
  // car briefly occupying the run-up can otherwise push us behind the
  // steel posts. Stay in the straight approach, clear of the hinge arcs.
  const allowed = aim ? (p: P3) => {
    const back = (mark[0]-p[0])*Math.sin(yaw)+(mark[2]-p[2])*Math.cos(yaw);
    return back <= .5 && back >= -7.6 && Math.cos(yawTo(p,aim)-yaw) > .998;
  } : undefined;
  const p = vehicleSpace(m.ctx,cab.spec.id,mark,yaw,cab,allowed);
  cab.teleport(p, aim ? yawTo(p,aim) : yaw);
  m.ctx.camera?.snap?.();
}
const gateAt = (m: Scr, v: number) => { const d = S.door(m.g, 'tunnel', 'compuerta', t(m, 'gate').p); if (d) { d.keep = true; d.locked = false; d.snap?.(v); if (v <= 0) d.locked = true; } return !!d; };
/** the two leaves in the mouth, or a site fence while they are missing */ const leaves = (m: Scr) => { const p = t(m, 'mouth').p; return ['porton_l', 'porton_r'].map(i => S.door(m.g, 'tunnel', i, p)).filter(Boolean); };
/** Clear traffic while keeping the coast road available to the player’s GPS. */
function empty(m: Scr) { const X: any = m.ctx.traffic; if (!X) return; const d = X.density; try { X.density = 0; } catch { } m.f.defer(() => { try { X.density = d ?? 1; } catch { } }); try { const h = X.block?.({ x: -790, z: 800, r: 330, soft:true }); m.f.defer(() => h?.remove?.()); } catch { } }
/** out of the chamber, through the gate, along the sea, under the park */
// Tangencies and midpoints of the three arcs of the tunnel. Use the same
// alignment for both directions, debris placement and the flood front.
// Local coordinates follow lm_tunel_acantilado.py. The mouth marker is
// 60 cm in front of the local origin.
function bore(m: Scr) {
  const mouth = t(m, 'mouth').p;
  const station = (x: number, h: number, depth: number) => ahead(mouth, OUT, -depth - .6, -x, h);
  return [mouth, t(m, 'straight').p, station(0,.35,50), t(m, 'bend1').p,
    station(4.77,.45,57.95), t(m, 'gate_out').p, t(m, 'gate').p, t(m, 'gate_in').p,
    station(19.6,.6,65.9), t(m, 'bend2').p, station(22.1,.64,70.1),
    station(21.8,.65,72.6), station(18.6,.65,82.4), t(m, 'bend3').p,
    station(19.7,-.6,91.8), t(m, 'entry').p];
}
function wayOut(m: Scr) { const A = [t(m,'purge').p, t(m,'chamber').p, ...bore(m).reverse(), t(m,'front').p], inn = new Path(A.slice(0, -1)); let r: number[][] = []; try { r = (m.ctx.nav?.roadRoute?.(A[A.length - 1], END) ?? []).map((q: any) => [q[0], q[1], q[2]]); } catch { } if (r.length < 2) r = [A[A.length - 1], END]; const P = new Path([...A, ...r.slice(1)]); return { P, mouth: inn.len, end: P.len }; }
/** the wheel in the hands, already rolling */ async function rolling(m: Scr, v: any, speed: number) { await m.takeWheel(v); v.engineOn = true; v.headlights = 1; const y = v.yaw ?? 0; if (speed > 0) try { m.ctx.physics?.setVel(v.body, [Math.sin(y) * speed, -.4, Math.cos(y) * speed], [0, 0, 0]); } catch { } m.ctx.camera?.snap?.(); }
/** the old car has decided to live through this night */ const sturdy = (m: Scr, v: any) => { m.f.every(() => { if (v.hp < 34) v.hp = 34; }); };
export const m18: MissionDef = {
  id: 'm18', n: 18, act: 3, title: T('Farallón', 'Farallón'), brief: T('Queda uno', 'There is one left'), who: 'maca', giver: 'beto', at: g => S.pos(g, 'tunnel', 'front'), yaw: OUT + Math.PI, need: ['m17'], auto: true, reward: 0, respect: 14, rep: { malecon: 20, costaverde: 10, centro: 8, barranco: 6, santacruz: 8, sanantonio: 6, aurora: 6, armendariz: 8, surquillo: 6, sanisidro: 2 }, start: T('Ir por Beto', 'Go for Beto'),
  stages: [
    { id: 'bajada', nosave: true, async run(m) {
      const g = m.g, mo = t(m, 'mouth'), run = runUp(m, mo.p); if (!g.hud.black) await m.black(true, .4); const serial = g.hud.fadeSerial; m.hour(22.6); m.weather('garua', 2); empty(m); const r = m.road(TOP, -.9); await m.place(m.at(r.pos, r.yaw, 0, -2.4), r.yaw, { fade: false }); const cab = await m.cab({ pos: r.pos, yaw: r.yaw }); sturdy(m, cab); await rolling(m, cab, 13); void g.hud.releaseFade(serial, 1); m.music('chase', .85); void g.hud.card({ title: T('Quebrada de Armendáriz, 22:36', 'Armendáriz ravine, 10:36 p.m.'), sub: T('Dos kilómetros hasta la puerta', 'Two kilometres to the gate'), kind: 'place', dur: 3.5 });
      let pts: any[] = []; try { pts = m.ctx.nav?.roadRoute?.(cab.pos, t(m, 'front').p) ?? []; } catch { } if (pts.length < 2) pts = [cab.pos, t(m, 'front').p]; const P = new Path(pts), pace = new Pace(m, P); m.countdown(165, T('El agua', 'The water'), T('Cien por ciento. El agua no esperó a nadie.', 'One hundred per cent. The water waited for nobody.'));
      m.side('radio', async s => { const L = g.dialog.ids('m18_down'); await s.wait(2.5); pace.quiet = true; for (let i = 0; i < 3; i++) await s.say(L[i], { fx: i === 1 ? undefined : 'radio' }); pace.quiet = false; await s.until(() => pace.s > P.len * .52, 'half'); pace.quiet = true; await s.say(L[3], { fx: 'radio' }); await s.say(L[4]); pace.quiet = false; });
      // the cliff is already dropping stones: one on the verge, one on the lane, one that makes room for doubts
      m.side('stones', async s => { for (const [k, r0, sc] of [[.7, 3.1, .8], [.79, -1.6, .95], [.86, 2.4, 1.1], [.92, -2.6, .9]]) { const at = P.len * k; await s.until(() => pace.s > at - Math.max(34, m.speed * 2.3), 'stone'); const q = P.at(at), y = P.yaw(at), to = ahead(q, y, 0, r0) as P3; to[1] = floorAt(m.ctx, to[0], to[2], q[1] + 1); boulder(m, ahead(to, y, -4, 21, 30), to, { model: 'ph:boulder_a', scale: sc, t: 1.7 }); if (k > .75) tremor(m, .35); } });
      await m.goTo(run, { car: cab, r: 9, h: 6, goal: T('Baja por Armendáriz hasta la puerta del cerro', 'Down Armendáriz to the gate in the cliff'), label: T('Frente a la puerta', 'Facing the gate') }); pace.stop();
    } },
    { id: 'puerta', async run(m) {
      const g = m.g, mo = t(m, 'mouth'), run = runUp(m, mo.p), inn = OUT + Math.PI; m.hour(22.7); m.weather('garua', 5); empty(m); /* and the cars that were here before the road was closed */ m.clear(run, 45); m.music('chase', .8); if (m.resumed) await m.place(m.at(run, inn, 0, -2.4), inn, { fade: false }); const cab = await m.cab({ pos: run, yaw: inn }); sturdy(m, cab); if (m.resumed) await rolling(m, cab, 0); const D = leaves(m), fence = D.length ? [] : [m.prop('construction_fence', m.at(mo.p, OUT, .4, 1.6), OUT, { own: true }), m.prop('construction_fence', m.at(mo.p, OUT, .4, -1.8), OUT, { own: true })]; for (const d of D) { d.snap?.(0); d.keep = false; d.locked = true; }
      // Players arriving from Armendáriz are driving along the highway.
      // Align the actual cab for the cut to the gate, preserving its state.
      if (m.car === cab && (d2(cab.pos,run) > .7 || Math.cos((cab.yaw ?? 0) - inn) < .999)) {
        await m.black(true,.24);
        alignCab(m,cab,run,inn,ahead(mo.p,OUT,-2.1));
      }
      await m.brake();
      /* nobody strolls past the lens on the apron */ keepClear(m, ahead(mo.p, OUT, 5), 6.5); await m.scene('m18_gate', async s => { m.clear(run, 30); const L = g.dialog.ids('m18_gate'), D0 = g.dialog.ids('m18_door'), eye = ahead(cab.pos, cab.yaw ?? inn, 0); s.shot({ from: ahead(mo.p, OUT, 3.4, -1.9, 1), to: ahead(mo.p, OUT, 4.6, -1.5, 1.2), look: cab, fov: 34, dur: 6, clear: false }); await s.say(L[0], { fx: 'radio' }); s.shot(s.cine.car(cab, m.me, 6)); /* Lights out while she looks at the gate: the fog in the beams hid her face. Only the dashboard is on her. */ cab.headlights = 0; const ch = cab.yaw ?? inn, dash = lamp(m, ahead(m.me.pos as any, ch, .55, .35, 1) as P3, 14, 1.6); await s.say(L[1]); await s.wait(.4); dash(); cab.headlights = 1; /* whoever drove up meanwhile */ m.clear(run, 30); s.shot({ from: ahead(eye, cab.yaw ?? inn, -5.2, 1.9, 1.7), to: ahead(eye, cab.yaw ?? inn, -4.6, 1.3, 1.5), look: [mo.p[0], mo.p[1] + 1.6, mo.p[2]], fov: 38, dur: 5, clear: false }); m.sfx('starter_i4', cab.pos, { gain: .5 }); await s.say(D0[0]); await s.wait(.3); });
      const D0 = g.dialog.ids('m18_door');
      const call = m.side('door call', s => s.say(D0[1]));
      let open = false, slow = 0, hint = 0; const P: any = m.ctx.player; m.f.defer(() => { P?.setSlow?.('ram', null); }); m.f.every(dt => { hint += dt; if (hint > 20 && !open) { hint = -14; m.toast('Toma vuelo desde el malecón de la playa y no sueltes el acelerador.', 'Take a run-up from the promenade and keep your foot down.'); } });
      // The steel doors sit 2.1 metres inside the portal. Time the blow to
      // the leading edge of the cab, not the radius of the approach marker.
      const gate = D.length === 2 && D.every(d => d.pos)
        ? [0, 1, 2].map(i => (D[0].pos[i] + D[1].pos[i]) / 2) as P3
        : ahead(mo.p, OUT, .4) as P3;
      const sn = Math.sin(OUT), cs = Math.cos(OUT);
      const ram = m.f.poll(dt => {
        if (open) { slow += dt; return slow > .5; }
        const v = m.car;
        if (v !== cab || !v) return false;
        const dx = v.pos[0] - gate[0], dz = v.pos[2] - gate[2];
        const side = dx * cs - dz * sn, distance = dx * sn + dz * cs;
        const closing = -(v.vel[0] * sn + v.vel[2] * cs);
        const angle = v.yaw - inn;
        const bumper = (v.spec?.bounds?.max?.[2] ?? 2.3) * Math.cos(angle)
          + (v.spec?.dims?.[0] ?? 1.83) * .5 * Math.abs(Math.sin(angle));
        // Reserve the next physics step so the kinematic leaves can start
        // moving before Jolt treats a closed leaf as an immovable barrier.
        if (!g.testing && (closing < 4.5 || bumper < 1 || Math.abs(side) > 2.16
          || distance < 0 || distance > bumper + .12 + closing * Math.min(.055, dt + 1/60))) return false;
        if (g.testing && d2(v.pos, mo.p) >= 5.4) return false;
        open = true;
        P?.setSlow?.('ram', .22);
        for (const q of D) { q.keep = true; q.kick?.(cab); }
        fence.forEach(f => f.remove());
        m.sfx('crash_heavy', gate, { gain: 1.2 });
        m.sfx('hit_metal_heavy', gate, { gain: 1.2, delay: .05 });
        m.sfx('hit_metal_ring', gate, { delay: .3 });
        const fx = m.ctx.fx;
        for (const r of [-1.6, -.5, .6, 1.7]) {
          fx?.burst?.('sparks_metal', ahead(gate, OUT, .16, r, .86), {
            dir: [Math.sin(inn), .4, Math.cos(inn)], scale: 1.6,
          });
          fx?.burst?.('dust_impact', ahead(gate, OUT, 0, r, .3), { scale: 1.6 });
        }
        (m.ctx.camera as any)?.shake?.(.8, .9);
        cab.damage?.({ amount: 9, type: 'impact', point: ahead(cab.pos, inn, 2), dir: [sn, 0, cs], impulse: 0 });
        g.stat('gates', 1);
        return false;
      }, 'ram');
      await m.any(() => ram, async s => {
        await s.goTo(m.at(mo.p, OUT, -7), { car: cab, r: 3, h: 5, goal: T('A fondo contra la puerta', 'Flat out into the gate'), route: false });
        await ram;
      });
      P?.setSlow?.('ram', null); m.sting('discovery');
      if (call.alive) await m.until(() => !call.alive, 'door call');
    } },
    { id: 'adentro', async run(m) {
      const g = m.g, mo = t(m, 'mouth'), go = t(m, 'gate_out'), gi = t(m, 'gate_in'), ce = t(m, 'cell'), cd = t(m, 'cell_door'), inn = OUT + Math.PI, a = t(m, 'straight').p; m.hour(22.72); m.weather('garua', 5); m.music('tension', .7); const y0 = yawTo(a, t(m, 'bend1').p); if (m.resumed) await m.place(ahead(a, y0, 0, -2), y0, { fade: false }); const cab = await m.cab({ pos: a, yaw: y0 }); sturdy(m, cab); if (m.resumed) { alignCab(m,cab,a,y0); await rolling(m, cab, 0); for (const d of leaves(m)) { d.keep = true; d.locked = false; d.snap?.(1); } } gateAt(m, 0);
      const y = yawTo(gi.p, go.p), g2 = m.npc('guard2', 'guard2', m.at(go.p, y, .6, -1), y), z = m.npc('zubiate', 'zubiate', m.at(go.p, y, .4, 1), y); void ce; const beto = m.npc('beto', 'beto', ce.p, yawTo(ce.p, cd.p)); beto.sit(ce.p, yawTo(ce.p, cd.p), 'sit_ground_lean'); m.side('drip', async s => { for (; ;) { await s.wait(2.2); m.sfx('drip', ahead(m.pos, m.g.time, 4), { gain: .8 }); if (Math.random() < .12) tremor(m, .3); } });
      // From the mouth the gate is behind the right wall. Keep the target
      // in the drivable bore through the dogleg, including on a cold restart.
      const course = new Path(bore(m));
      const entering = { by: 'any' as const, course, h: 4, goal: T('Entra al cerro', 'Into the cliff'), route: false };
      if (d2(m.pos, go.p) > 13) await m.goTo(t(m, 'bend1').p, { ...entering, r: 5.3 });
      await m.goTo(go.p, { ...entering, r: 13 });
      if (m.car) await m.brake();
      await m.scene('m18_desert', async s => { const L = g.dialog.ids('m18_desert'); tremor(m, .55); s.shot({ from: ahead(go.p, y, 4.6, -1.5, 1.3), to: ahead(go.p, y, 3.9, -1.2, 1.4), look: g2.a, fov: 40, dur: 6, clear: false }); g2.gaze(z.a); z.gaze(g2.a); await s.say(L[0]); s.shot(s.cine.single(z.a, g2.a, { close: true })); await s.say(L[1]); s.shot(s.cine.single(g2.a, z.a, { close: true })); await s.say(L[2]); g2.play('press_button', { upper: true }); m.sfx('keys', g2.pos); m.sfx('gate_open', gi.p, { delay: .4 }); let k = 0; s.f.every(dt => { k = Math.min(1, k + dt / 2.6); gateAt(m, k); return k < 1; });
        // See the steel rise as the guard runs past. His exit takes him
        // straight through the preceding close-up.
        s.shot({ from: ahead(go.p, y, 4.1, 1.4, 1.15), look: ahead(gi.p, y, 0, 0, 1.25), fov: 38, hand: .3, clear: false });
        void g2.goTo(mo.p, { path: [t(m, 'bend1').p, a], speed: 4.6 }); await s.wait(1.1); z.gaze(m.me); s.shot({ from: ahead(z.pos, yawTo(z.pos, m.pos), 2.1, .5, 1.6), look: z.a, fov: 28, dur: 7, clear: false, aperture: .6, focus: z.a }); await s.say(L[3]); }, { end: () => { gateAt(m, 1); void z.goTo(mo.p, { path: [t(m, 'bend1').p, a], speed: 1.9 }); if (!g2.busy) void g2.goTo(mo.p, { path: [t(m, 'bend1').p, a], speed: 4.6 }); } });
      const searching = { by: 'any' as const, course, h: 4, goal: T('Encuentra a Beto', 'Find Beto'), route: false };
      await m.trail([gi.p, t(m, 'bend2').p], { ...searching, r: 4.8 });
      await m.goTo(cd.p, { ...searching, r: 6 }); if (m.car) await m.getOut(T('Bájate', 'Get out')); await m.use(cd.p, T('Abrir con las llaves del guardia', 'Open with the guard’s keys'), { r: 2, hold: 1.1, icon: 'door', clip: 'open_door' }); m.sfx('keys', cd.p); m.sfx('door_creak', cd.p, { delay: .5 }); S.gate(g, 'tunnel', ['celda'], true, cd.p);
      await m.scene('m18_beto', async s => { const L = g.dialog.ids('m18_beto'), yb = yawTo(ce.p, cd.p), me = m.at(ce.p, yb, 1.1, .1); await s.walkMe(me, yb + Math.PI, 3); m.music('sad', .5); m.me.play({ clip: 'kneel_down', loop: false }); /* from inside the cell: the wall with the door is 1.8 m from the middle */ s.shot({ from: ahead(ce.p, yb, 1.5, -1.15, 1.35), to: ahead(ce.p, yb, 1.3, -.95, 1.2), look: [ce.p[0], ce.p[1] + .75, ce.p[2]], fov: 46, dur: 8, clear: false, aperture: .6 }); beto.gaze(m.me); await s.wait(.6); await s.say(L[0]); s.shot(s.cine.single(m.me, beto.a, { close: true, dur: 6 })); await s.say(L[1]); beto.standUp(); beto.put(m.at(ce.p, yb, .15, -.5), yb); m.me.stop?.(undefined, .4); s.cine.cover([beto.a, m.me], {}); await s.say(L[2]); await s.say(L[3]); await s.wait(.4); }, { end: () => { beto.standUp(); beto.style = 'injured'; } });
    } },
    { id: 'tablero', async run(m) {
      const g = m.g, cd = t(m, 'cell_door'), bo = t(m, 'board'), pu = t(m, 'purge'), en = t(m, 'entry'), ch = t(m, 'chamber'); m.hour(22.8); m.weather('garua', 5); m.music('tension', .8); if (m.resumed) await m.place(cd.p, yawTo(cd.p, t(m, 'bend3').p)); gateAt(m, 1); const beto = m.npc('beto', 'beto', m.at(cd.p, 0, 1), 0); beto.style = 'injured'; m.crew(beto, { dist: 1.7 }); const cab = await m.cab({ pos: t(m, 'bend2').p, yaw: yawTo(t(m, 'bend2').p, t(m, 'gate_in').p) }); sturdy(m, cab); const yb = yawTo(bo.p, ch.p), re = m.npc('renzo', 'renzo', bo.p, yb, { gaze: true }); m.prop('ph:floodlight_floor', m.at(bo.p, yb, 1.6, 2.2), yb + Math.PI, { own: true, solid: false }); if (!t(m, 'purge').real) m.item('purge', [pu.p[0], pu.p[1] + 1.2, pu.p[2]], pu.yaw);
      await m.trail([t(m, 'bend3').p, en.p], { goal: T('Baja a la cámara de bombas', 'Down to the pump chamber'), route: false }); m.sfx('building_groan', ch.p); await m.goTo(m.at(bo.p, yb, 3), { r: 2.6, by: 'foot', h: 3, goal: T('Renzo está solo en el tablero', 'Renzo is alone at the console'), route: false });
      await m.scene('m18_renzo', async s => { const L = g.dialog.ids('m18_renzo'), me = m.at(bo.p, yb, 2.3, .1); await s.walkMe(me, yb + Math.PI, 3); /* he may still be limping down the passage: he has a line here */ const his = levelWalk(m, me, yb, [[2, .8], [1.7, .4], [1.2, 0]]) /* well away from the floodlight */, yh = yawTo(his, re.pos); beto.stop(); beto.put(his, yh); beto.gaze(re.a); s.shot({ from: ahead(me, yb, 2.4, -1.4, 1.5), to: ahead(me, yb, 1.9, -1, 1.55), look: re.a, fov: 36, dur: 9, clear: false }); await s.say(L[0]); s.cine.cover([re.a, m.me], {}); if (atLarge(m)) for (const id of g.dialog.ids('m18_jose')) await s.say(id); await s.say(L[1]); await s.say(L[2]); s.shot({ from: ahead(pu.p, yawTo(pu.p, me), 2.2, .7, 1.5), to: ahead(pu.p, yawTo(pu.p, me), 1.3, .3, 1.4), look: /* the red wheel stands beside the mark */ ahead(pu.p, yawTo(pu.p, me), 0, .5, 1.1), fov: 34, dur: 9, clear: false }); await s.say(L[3], { fx: 'radio' }); beto.gaze(m.me); s.shot({ from: ahead(beto.pos, yh, 1.35, .3, 1.52), look: beto.a, fov: 30, dur: 8, clear: false, aperture: .5, focus: beto.a }); await s.say(L[4]); s.shot(s.cine.single(re.a, m.me, { close: true })); await s.say(L[5]); s.shot({ from: ahead(m.pos, yb + Math.PI, 1.3, .35, 1.6), look: m.me, fov: 28, dur: 9, clear: false, aperture: .5, focus: m.me }); await s.say(L[6], { fx: 'radio' }); });
      // the decision is made with the hands, not in a menu
      tremor(m, .6); m.goal('Abre la purga y salva el cerro, o llévate a Renzo', 'Open the purge and save the cliff, or take Renzo with you'); const clock = m.countdown(50, T('Seis cargas', 'Six charges'), T('No decidir también es decidir. Decidió el cerro.', 'Not deciding is deciding too. The cliff decided.')); let pick = -1; const test = () => g.testing ? (g.flags.testEnding ?? 0) : -1;
      if (test() >= 0) { await m.wait(.5); pick = test(); } else pick = await m.any(s => s.use([pu.p[0], pu.p[1], pu.p[2]], T('Abrir la purga: el parque se queda', 'Open the purge: the park stays'), { r: 1.9, hold: 1.6, icon: 'target', priority: 5 }), s => s.use(() => re.pos, T('Llevarte a Renzo: el parque se cae', 'Take Renzo: the park falls'), { r: 2.2, hold: 1.6, icon: 'person', priority: 5 })); clock.stop(); m.goal(null); const save = pick === 0; m.vars.ending = save ? 'save' : 'justice';
      if (save) await m.scene('m18_save', async s => { const L = g.dialog.ids('m18_save'), yp = yawTo(pu.p, ch.p), me = m.at(pu.p, yp, .85); await s.walkMe(me, yp + Math.PI, 3); s.shot({ from: ahead(pu.p, yp, .5, 1.6, 1.5), to: ahead(pu.p, yp, .4, 1.2, 1.4), look: [pu.p[0], pu.p[1] + 1.15, pu.p[2]], fov: 42, dur: 5, clear: false }); m.me.play({ clip: 'work_mid', loop: true, upper: true }); m.sfx('hit_metal_ring', pu.p); m.sfx('door_creak', pu.p, { pitch: .5, delay: .2 }); await s.say(L[0]); m.sfx('water_jet_loop', pu.p, { gain: .8 }); try { (m.ctx.fx as any)?.burst?.('hydrant_jet', [pu.p[0], pu.p[1] + .8, pu.p[2]], { dir: [Math.sin(yp), .3, Math.cos(yp)], scale: 1.5, color: [.45, .36, .26] }); } catch { } re.gaze(m.me); s.shot(s.cine.single(re.a, m.me, { close: true })); await s.say(L[1]); void re.goTo(t(m, 'shaft').p, { speed: 1.5 }); s.shot(s.cine.single(m.me, null, { close: true, dur: 5 })); await s.say(L[2]); tremor(m, .9); await s.wait(.5); }, { end: () => { m.leave('renzo'); } });
      else await m.scene('m18_justice', async s => { const L = g.dialog.ids('m18_justice'); s.cine.cover([m.me, re.a], {}); await s.say(L[0]); m.me.play({ clip: 'give_item', upper: true, loop: false }); m.sfx('keys', re.pos); await s.say(L[1]); s.shot({ from: ahead(m.pos, yb + Math.PI, 1.3, .4, 1.58), look: m.me, fov: 27, dur: 5, clear: false, aperture: .5, focus: m.me }); await s.say(L[2]); tremor(m, 1); m.sfx('explosion_far', ch.p); await s.wait(.6); });
      await m.black(true, .3);
    } },
    { id: 'salida', nosave: true, async run(m) {
      const g = m.g, serial = g.hud.fadeSerial, save = m.vars.ending !== 'justice', W = wayOut(m), en = t(m, 'entry'), yo = yawTo(en.p, t(m, 'bend3').p), D: any = m.ctx.destruct; m.hour(22.95); m.weather('garua', 2); empty(m);
      // The workbench blocks the path from the trunk to the driver's seat.
      // Start in the open aisle beside the door, looking at its handle.
      // Until the tunnel streams in, a ground query returns the top of
      // the cliff. Keep the authored floor for both underground arrivals.
      const aisle = ahead(en.p, yo, -.2, -3.7);
      await m.place(aisle, yawTo(aisle,en.p), { fade: false });
      gateAt(m, 1); for (const d of leaves(m)) { d.keep = true; d.locked = false; d.snap?.(1); } const cab = await m.cab({ pos: en.p, yaw: yo }); alignCab(m,cab,en.p,yo); sturdy(m, cab); cab.engineOn = true; (cab as any).headlights = 1; const beto = m.npc('beto', 'beto', en.p, yo); beto.style = undefined; beto.sitIn(cab, 1); const re = save ? null : m.npc('renzo', 'renzo', en.p, yo); re?.sitIn(cab, 2); void g.hud.releaseFade(serial, .5); m.music('finale', 1); tremor(m, .8); m.sfx('explosion_near', t(m, 'chamber').p, { gain: .8 });
      await m.getIn(cab, 0, T('¡Al taxi!', 'To the cab!'));
      // Entry begins as soon as the door opens. Let Maca get the controls
      // before starting the wave. The first stretch is a steep uphill ramp.
      await m.takeWheel(cab);
      const caught = save ? T('El agua corre más que Viejito.', 'The water is faster than Viejito.') : T('El cerro los alcanzó.', 'The cliff caught up with you.');
      const speed: [number, number] = [2.5,save ? 7 : 8];
      const pace = new Pace(m, W.P, { voice: false });
      let near = pace.s;
      const F = front(m, W.P, { kind: save ? 'water' : 'dust', s: -6, speed, far: 34, caught, until: () => near > W.mouth + 40 });
      m.f.every(() => {
        near = pace.s;
        const k = clamp((near / W.mouth - .65) / .35, 0, 1);
        speed[0] = 2.5 + k * 4;
        speed[1] = save ? 7 + k * 8 : 8 + k * 9;
      });
      m.side('coast turn', async s => {
        await s.until(() => near > W.mouth - 34, 'approaching the tunnel mouth');
        s.toast('Frena antes de salir. Dobla a la derecha por el Circuito de Playas.', 'Brake before the exit. Turn right onto Circuito de Playas.', { dur:5 });
      });
      const big = save ? .45 : 1, L = g.dialog.ids('m18_run'), O = g.dialog.ids('m18_run_out');
      m.side('words', async s => { await s.until(() => near > 14, 'go'); await s.say(L[0]); await s.until(() => near > W.mouth * .55, 'roof'); await s.say(L[1]); await s.say(L[2]); await s.until(() => near > W.mouth + 40, 'out'); await s.say(O[0]); await s.say(O[1]); if (re) { await s.wait(1.5); for (const id of g.dialog.ids('m18_renzo_car')) await s.say(id); } else { await s.wait(1); await s.say(O[2]); await s.say(O[3]); } });
      // the ceiling, then the cliff: every stone falls where it always falls
      const S0: [number, number, number, string][] = [[W.mouth * .3, 1.75, .8, 'ph:boulder_e'], [W.mouth * .58, -1.7, .85, 'ph:boulder_f'], [W.mouth * .84, 1.7, .9, 'ph:boulder_e']], R0: [number, number, number, string][] = [[78, 3, 1, 'ph:boulder_a'], [128, -2.4, .9, 'ph:boulder_a'], [172, 1.2, .8, 'ph:boulder_f'], [214, -3.2, 1.1, 'ph:boulder_b'], [246, 2.9, 1, 'ph:boulder_a'], [287, -.6, .9, 'ph:boulder_f'], [330, 3.2, 1.15, 'ph:boulder_d'], [352, -2.9, 1, 'ph:boulder_a'], [392, 2, 1.1, 'ph:boulder_b'], [428, -2.2, .9, 'ph:boulder_a']];
      m.side('stones', async s => { for (const [at, r, k, model] of [...S0, ...R0.filter((_, i) => !save || i % 2 === 0).map(([a, r, k, q]) => [W.mouth + 10 + a, r, k * (save ? .8 : 1), q] as [number, number, number, string])]) { await s.until(() => near > at - Math.max(at < W.mouth ? 20 : 30, m.speed * (at < W.mouth ? 1.5 : 2.2)), 'stone'); const q = W.P.at(at), y = W.P.yaw(at), to = ahead(q, y, 0, r) as P3; to[1] = floorAt(m.ctx, to[0], to[2], q[1] + .8); if (at < W.mouth) boulder(m, [to[0], to[1] + 4.4, to[2]], to, { model, scale: k, spin: 1.4 }); else boulder(m, ahead(to, y, -5, 24, 36), to, { model, scale: k, t: 1.65 }); } });
      let done = 0, puff = 0; const rim: P3[] = ['p0', 'p3', 'p5', 'p7', 'p8'].map((i, k) => S.at(m.g, 'marea', i).real ? S.pos(m.g, 'marea', i) : ([[-846, 71, 588], [-855, 71, 604], [-859, 71, 618], [-848, 71, 630], [-838, 71, 638]] as P3[])[k]); m.f.every(dt => { const v = clamp((near - W.mouth - 30) / (W.end - W.mouth - 60), 0, 1) * big; done = Math.max(done, v); if (D?.cliffCollapse) { try { D.cliffCollapse(done); } catch { } } else if (near > W.mouth + 60 && (puff -= dt) <= 0) { puff = .55; const i = Math.floor(g.time * 3) % rim.length, q = rim[i], fx: any = m.ctx.fx, y = floorAt(m.ctx, q[0] - 22, q[2] + 12, 60); try { fx?.burst?.('dust_collapse', q, { scale: 2.4, dir: [-.8, -.2, .5] }); fx?.burst?.('dust_wall', [q[0] - 22, y + 4, q[2] + 12], { scale: 2.2, dir: [-.8, .1, .5] }); } catch { } m.sfx('rubble_slide', q, { gain: 1, pitch: .6 }); } });
      m.side('shiver', async s => { for (; ;) { await s.wait(3.4); tremor(m, .5 + .4 * done, { r: 22 }); } }); m.sfx('building_groan', W.P.at(W.mouth), { gain: 1 });
      await m.goTo(t(m, 'mouth').p, { car: cab, course: W.P, r: 6, h: 5, goal: save ? T('¡Sal antes que el agua!', 'Get out before the water does!') : T('¡Sal del cerro!', 'Get out of the cliff!'), route: false }); m.sfx('explosion_far', rim[2], { gain: 1.2 }); await m.goTo(END, { car: cab, r: 13, h: 7, goal: T('No pares. Todo se viene abajo', 'Do not stop. Everything is coming down') }); void F; pace.stop(); m.st.failed = null;
      try { D?.cliffCollapse?.(big); (m.ctx.fx as any)?.collapse?.([cab.pos[0] - 14, cab.pos[1], cab.pos[2] + 8], [cab.pos[0] + 14, cab.pos[1] + 9, cab.pos[2] + 34], { amount: 1.4 }); } catch { } m.sfx('rubble_slide', cab.pos, { gain: 1.4, pitch: .6 }); await m.any(s => s.brake(), s => s.wait(2.6));
      await m.scene('m18_silence', async s => { const L = g.dialog.ids('m18_silence');
        // Keep the stranded cab and the falling dust in view during the radio silence.
        s.shot({ from: ahead(cab.pos, cab.yaw ?? 0, -8.5, -3.8, 2.5), to: ahead(cab.pos, cab.yaw ?? 0, -5.8, -2.4, 1.65), look: cab, fov: 39, dur: 10, hand: .18 });
         m.music(null); m.sfx('pebble_drag', cab.pos, { gain: .6, delay: .6 }); cab.engineOn = false; await s.wait(2.4); await s.say(L[0], { fx: 'radio' }); await s.wait(1.1); await s.say(L[1], { fx: 'radio' }); const y = cab.yaw ?? 0; m.music('sad', .7); s.shot({ from: ahead(cab.pos, y, 7.5, -2.4, 1.1), to: ahead(cab.pos, y, 4.6, -1.3, 1.3), look: m.me, fov: 34, dur: 9, clear: false, hand: .2 }); try { (m.ctx.fx as any)?.burst?.('dust_collapse', ahead(cab.pos, y, -6), { scale: 1.6 }); } catch { } await s.wait(1.4); s.shot(s.cine.car(cab, m.me, 7)); await s.say(L[2]); await s.wait(.6);
        // Maca can skid across the lane as she stops. Use the final bend of
        // the escape route for Teo's approach so he starts on the pavement,
        // even if the bonnet now points up the cliff.
        const coast = W.P.yaw(W.end - 5, 8), lane = W.P.at(W.P.near(cab.pos).s);
        const start = m.at(lane, coast, 22, -1.3), door = m.at(cab.pos, y, .5, -2.3);
        const road = yawTo(start, door), teo = m.npc('teo', 'teo', start, road);
        teo.stop(); teo.put(start, road);
        void teo.goTo(door, { speed: 5, straight: true });
        s.shot({ from: () => ahead(teo.pos, road, 3.8, 1.2, 1.21), to: () => ahead(teo.pos, road, 2.9, .85, 1.44),
          look: teo.a, focus: teo.a, fov: 35, fovTo: 31, dur: 3.4, hand: .48, aperture: 3.4 }); if (!save) { const p = m.vehicle('tello_car', 'police_apu', m.at(lane, coast, 34, -1), coast + Math.PI, { mode: 'parked' }); (p as any).lightbar = true; (p as any).headlights = 1; m.sfx('siren_blip', p.pos); m.npc('tello', 'tello', m.at(p.pos, coast + Math.PI, 3, 1.5), coast + Math.PI); } await s.wait(3.2); });
      g.flags.ending = save ? 'save' : 'justice'; m.vars.stats = [{ label: T('El parque', 'The park'), value: save ? T('Sigue ahí', 'Still there') : T('Cayó al mar', 'Fell into the sea') }, { label: T('Renzo Balarezo', 'Renzo Balarezo'), value: save ? T('Libre', 'At large') : T('Detenido', 'In custody') }];
    } },
  ],
  after(g) { g.flags.betoTaken = false; },
};
