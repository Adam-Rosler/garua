// 9 · Luz de guardia — ninety-two steps, a beam that shows the wrong people for three seconds out of ten, and a riddle from an old man's pocket.
import { carried } from './stagecraft';
import type { MissionDef } from '../mission';
import { standingMark, type Scr } from '../script';
import type { P3 } from '../types';
import { T, ahead, d2, floorAt, yawTo } from '../util';
import { clamp } from '../../core/math';
import { Stealth } from '../stealth';
import { page } from '../dressing';
import type { PhotoTarget } from '../lens';
import {
  AdaptiveAssist,
  classifyMiss,
  idealFovForTarget,
  pickFocusTarget,
  targetPos,
  type LensChecklistItem,
  type LensTimingState,
} from '../lensGuide';
import * as S from './sets';
import { keepClear } from './stagecraft';

/** The dirt shoulder on the sea side of the coast road, where people park (2022 aerial photo): level, clear of the lanes, in plain sight from the lighthouse gallery. Low things lie towards the lighthouse, the trucks behind them, so that nothing hides a photo target. */
export const YARD = {
  truckA: { x: -1081.3, z: 496.1, yaw: .62 },
  truckB: { x: -1073.9, z: 506.2, yaw: .62 },
  pumps: { x: -1090.0, z: 483.9, yaw: -.785 },
  manA: { x: -1085.7, z: 490.5, yaw: -2.3 },
  manB: { x: -1086.6, z: 488.9 },
  guard1: { x: -1093.6, z: 479.7, yaw: -1.6 },
  guard2: { x: -1085.3, z: 492.8, yaw: 2.2 },
  lamp: { x: -1088.8, z: 487.7 },
} as const;

/** height of the seat */ const STOOL = 0.438;
export const BEAM_CYCLE = 10;
export const BEAM_LIT = 3.2;
export const BEAM_PRE_LEAD = .25;
export const BEAM_START_PHASE = 7.8;

export interface BeamState {
  on: boolean;
  left: number;
  phase: number;
  cycle: number;
  lit: number;
  /** True when the beam is bright enough to expose a photo (with optional adaptive grace). */
  canShoot(grace?: number): boolean;
  timing(grace?: number): LensTimingState;
}

// The keeper can be reclaimed from the door below while the lighthouse
// streams. A cast lookup alone doesn't move him between storeys.
function keeper(m: Scr, mark: P3, y: number) {
  const h = m.npc('hilario', 'hilario', mark, y);
  h.stop();
  h.put(standingMark(m.ctx, mark), y);
  return h;
}

/** the gallery: where one stands to look at a point far below */
function gallery(m: Scr): { c: P3; r: number; y: number; at(yaw: number, out?: number): P3 } {
  const a = m.g.places.at('faro_top');
  const k = m.g.places.local('faro_marina', [0, 0, 0]);
  const c: P3 = k ? [k.p[0], a.p[1], k.p[2]] : [a.p[0], a.p[1], a.p[2]];
  const r = Math.max(1.6, k ? d2(k.p, a.p) : 0);
  const y = floorAt(m.ctx, a.p[0], a.p[2], a.p[1] + .5);
  return {
    c, r, y,
    at: (w, o = 0) => {
      const p = ahead(c, w, r + o);
      p[1] = floorAt(m.ctx, p[0], p[2], a.p[1] + .5);
      if (Math.abs(p[1] - a.p[1]) > 1) p[1] = a.p[1];
      return p;
    },
  };
}

/** In front of the lighthouse door, looking out. The door's own mark looks in: with that the keeper stood in the closed doorway and spoke to a Teo who was already inside. */
function gate(g: Scr['g']) { const d = g.places.at('faro_door'); return { ...d, yaw: d.yaw + Math.PI }; }

/** the keeper's stool beside the door with his lantern on it, burning */
function watch(m: Scr) {
  const d = gate(m.g), p = m.at(d.p, d.yaw, .55, .95);
  m.prop('ph:stool_wood', p, 0);
  carried(m, 'lantern', [p[0], p[1] + STOOL, p[2]], 0, 2.2);
}

/** Track the lantern from outside while the footsteps move up or down. */
async function stairs(m: Scr, up: boolean) {
  const door = gate(m.g), top = gallery(m).c;
  const a = ahead(door.p, door.yaw, 15, -4, 3.5), b = ahead(top, door.yaw, 13, 2, 3.2);
  const base = ahead(door.p, door.yaw, 0, 0, 3.5);
  const move = up
    ? { label: 'm09_ascent', from: a, to: b, look: base, lookTo: top, dur: 2.6, count: 9, every: .31 }
    : { label: 'm09_descent', from: b, to: a, look: top, lookTo: base, dur: 1.7, count: 8, every: .22 };
  const { label, count, every, ...shot } = move;
  await m.scene(label, async s => {
    s.shot({ ...shot, fov: 42, clear: false, hand: .15 });
    s.steps(undefined, count, { id: 'foot_metal', every, from: .9, to: .35 });
    await s.wait(shot.dur);
  });
}

const onGround = (m: Scr, x: number, z: number): P3 => [x, floorAt(m.ctx, x, z, 7.6), z];

/** the loading place on the shoulder of the coast road, below the cliff and across from the gate: two trucks, six blue pumps, people who would rather not be seen */
function below(m: Scr) {
  const t1 = onGround(m, YARD.truckA.x, YARD.truckA.z);
  const t2 = onGround(m, YARD.truckB.x, YARD.truckB.z);
  const pu = onGround(m, YARD.pumps.x, YARD.pumps.z);
  const man = onGround(m, YARD.manA.x, YARD.manA.z);
  const manEnd = onGround(m, YARD.manB.x, YARD.manB.z);
  keepClear(m, pu, 6.5); keepClear(m, man, 6.5); // the promenade runs past the yard: nobody strolls through it
  const g1 = onGround(m, YARD.guard1.x, YARD.guard1.z);
  const g2 = onGround(m, YARD.guard2.x, YARD.guard2.z);

  const A = m.vehicle('truckA', 'truck_carguero', t1, YARD.truckA.yaw, { mode: 'parked', paint: [.55, .57, .55], plate: 'C4F-913', locked: true, variant: 'tank' });
  const B = m.vehicle('truckB', 'truck_carguero', t2, YARD.truckB.yaw, { mode: 'parked', paint: [.55, .57, .55], plate: 'C4F-917', locked: true, variant: 'tank' });
  const P: P3[] = [];
  for (let i = 0; i < 6; i++) {
    const p = m.at(pu, YARD.pumps.yaw, (i % 2) * 1.5, (Math.floor(i / 2) - 1) * 2);
    P.push(p);
    m.item('pump', p, YARD.pumps.yaw + .06 * (i % 3 - 1));
  }
  // The tank stands seaward of the pumps, the tall pipes between the two trucks: neither covers a photo target from above.
  m.prop('water_tank_blue', m.at(pu, YARD.pumps.yaw, 2.4, -3.4), .4);
  m.prop('ph:pipes_industrial', m.at(t1, YARD.truckA.yaw, 6.3, .5), YARD.truckA.yaw);

  // Subtle practical work lamp in the yard so silhouettes stay legible during darkness while the lighthouse beam dominates the light pass.
  const L: any = m.ctx.gfx?.lights;
  const lp = onGround(m, YARD.lamp.x, YARD.lamp.z);
  let workLamp: any = null;
  try {
    workLamp = L?.add?.({ pos: [lp[0], lp[1] + 2.4, lp[2]], color: [320, 240, 150], range: 18, radius: .25, importance: 5, shadow: false }, true);
  } catch { }
  m.f.defer(() => { try { if (workLamp) L.remove(workLamp); } catch { } });

  const z = m.npc('zubiate', 'zubiate', man, YARD.manA.yaw);
  const a = m.npc('ga', 'guard1', g1, YARD.guard1.yaw);
  const b = m.npc('gb', 'guard2', g2, YARD.guard2.yaw);
  const mid: P3 = [(t1[0] + pu[0]) * .5, (t1[1] + pu[1]) * .5, (t1[2] + pu[2]) * .5];
  return { A, B, P, z, a, b, mid, pumpsPos: pu, manA: man, manB: manEnd };
}

/** three seconds of light on the target, seven over the sea */
function beam(m: Scr, c: P3, to: P3, startPhase = 0): BeamState {
  const L: any = m.ctx.gfx?.lights;
  const base = yawTo(c, to);
  const dist = d2(c, to);
  const t0 = m.g.time - startPhase;
  const o: P3 = [c[0], c[1] + 2.2, c[2]];
  let h: any = null;
  try {
    h = L?.add?.({
      pos: o,
      color: [1.8e5, 1.7e5, 1.45e5],
      range: 640,
      spot: true,
      dir: [0, 0, 1],
      inner: .065,
      outer: .12,
      radius: .45,
      importance: 9,
      shadow: false,
    }, true);
  } catch { }
  m.f.defer(() => { try { if (h) L.remove(h); } catch { } });

  const st: BeamState = {
    on: false,
    left: 0,
    phase: startPhase % BEAM_CYCLE,
    cycle: BEAM_CYCLE,
    lit: BEAM_LIT,
    canShoot(grace = 0) {
      const ph = st.phase;
      return ph < BEAM_LIT + grace || ph >= BEAM_CYCLE - BEAM_PRE_LEAD;
    },
    timing(grace = 0): LensTimingState {
      const ph = st.phase;
      const darkDur = BEAM_CYCLE - BEAM_LIT;
      if (st.canShoot(grace)) {
        const rem = ph >= BEAM_CYCLE - BEAM_PRE_LEAD
          ? BEAM_LIT + (BEAM_CYCLE - ph)
          : Math.max(0, BEAM_LIT + grace - ph);
        return {
          ready: true,
          progress: clamp(rem / (BEAM_LIT + grace), 0, 1),
          left: rem,
          label: T('¡Luz! Dispara', 'Light! Shoot'),
        };
      }
      const rem = Math.max(0, BEAM_CYCLE - BEAM_PRE_LEAD - ph);
      const elapsedDark = Math.max(0, ph - (BEAM_LIT + grace));
      const waitTotal = Math.max(.5, darkDur - grace - BEAM_PRE_LEAD);
      const soon = rem <= 1.6;
      return {
        ready: false,
        soon,
        progress: clamp(elapsedDark / waitTotal, 0, 1),
        left: rem,
        label: soon ? T('Haz llegando…', 'Beam arriving…') : T('Espera el haz', 'Wait for the beam'),
      };
    },
  };

  const step = () => {
    const ph = ((m.g.time - t0) % BEAM_CYCLE + BEAM_CYCLE) % BEAM_CYCLE;
    st.phase = ph;
    st.on = ph < BEAM_LIT;
    st.left = st.on ? BEAM_LIT - ph : BEAM_CYCLE - ph;
    if (!h) return;
    const sweepSpan = .085;
    const y = st.on
      ? base + (ph / BEAM_LIT - .5) * sweepSpan
      : base + sweepSpan * .5 + ((ph - BEAM_LIT) / (BEAM_CYCLE - BEAM_LIT)) * (Math.PI * 2 - sweepSpan);
    const p = st.on ? Math.atan2(to[1] + 1 - o[1], dist) : -.012;
    h.pos[0] = o[0]; h.pos[1] = o[1]; h.pos[2] = o[2];
    h.dir[0] = Math.sin(y) * Math.cos(p);
    h.dir[1] = Math.sin(p);
    h.dir[2] = Math.cos(y) * Math.cos(p);
  };
  step();
  m.f.every(step);
  return st;
}

const bike = async (m: Scr) => {
  const k = m.g.places.at('faro_kerb');
  if (m.g.garage.byId('flaca')) {
    const v = await m.g.garage.bring('flaca', k.p, k.yaw, () => m.f.alive);
    if (v) { m.cars.set('flaca', v); return v; }
  }
  return m.vehicle('flaca', 'moto_400', k.p, k.yaw, { paint: [.62, .03, .03], plate: 'T7-0900', wear: .5, seed: 900 });
};

export const m09: MissionDef = {
  id: 'm09', n: 9, act: 2, title: T('Luz de guardia', 'Light on Duty'), brief: T('Faro La Marina, cerrado al público desde 1999', 'La Marina lighthouse, closed to the public since 1999'), who: 'teo', giver: 'hilario', at: g => { const p = g.places.p('faro_door'); return ahead(p, g.places.yaw('faro_door'), 2.4, -.6); }, yaw: -.72, need: ['m08'], when: [22, 3], whenText: T('la noche, cuando abren la boca del cerro', 'the night, when the mouth of the cliff opens'), reward: 0, respect: 6, rep: { malecon: 3 }, start: T('Tocar la puerta del faro', 'Knock at the lighthouse'),
  invite: { from: 'teo', text: T('El faro. De noche. Hay un viejo adentro que dice que está cerrado, y lo dice desde la ventana.', 'The lighthouse. At night. There is an old man inside who says it is closed, and he says it through the window.'), after: 60 },
  async dress(s) {
    const d = gate(s.g);
    const h = s.npc('hilario', 'hilario', s.at(d.p, d.yaw, .3), d.yaw);
    watch(s);
    h.a.play({ clip: 'm_idle_look_around_01', loop: true });
  },
  stages: [
    {
      id: 'guardian',
      async run(m) {
        const g = m.g, d = gate(g), at = m.at(d.p, d.yaw, 1.9);
        if (m.resumed) await m.place(m.at(d.p, d.yaw, 4), d.yaw + Math.PI);
        m.weather('haze', 60); m.music('night', .45);
        const h = m.npc('hilario', 'hilario', m.at(d.p, d.yaw, .3), d.yaw);
        watch(m);
        await bike(m);
        await m.converse('m09_hilario', [h, m.me], { wide: true, side: 1, before: async s => { h.gaze(m.me); await s.walkMe(at, d.yaw + Math.PI, 4); /* started from far away the lighthouse was not there yet when he took his place: he stood under its floor */ keeper(m, m.at(d.p, d.yaw, .3), d.yaw).gaze(m.me); } });
        m.sfx('door_creak', d.p);
        await m.use(m.at(d.p, d.yaw, 0), T('Subir noventa y dos escalones', 'Climb ninety-two steps'), { r: 2.4, goal: T('Sube al faro', 'Climb the lighthouse'), icon: 'viewpoint' });
        await stairs(m, true);
        m.leave('hilario');
      },
    },
    {
      id: 'arriba',
      async run(m) {
        const g = m.g, G = gallery(m), B = below(m), mid = B.mid, y = yawTo(G.c, mid), me = G.at(y, .05), hp = G.at(y - .62, .05);
        await m.place(me, y);
        m.weather('haze', 5); m.music('night', .5);
        beam(m, G.c, mid, 0);
        const h = keeper(m, hp, y);
        await m.scene('m09_top', async s => {
          s.shot({ from: ahead(G.c, y + .5, 9, 1, 2.6), to: ahead(G.c, y + .35, 7.6, .4, 2), look: [me[0], me[1] + 1.4, me[2]], fov: 42, dur: 7, clear: false });
          h.gaze(mid); m.me.lookAt = [mid[0], mid[1], mid[2]];
          await s.wait(.5);
          const L = g.dialog.ids('m09_top');
          h.a.play({ clip: 'point', upper: true, fade: .3 });
          await s.say(L[0]);
          s.shot({ from: ahead(me, y, .3, -.55, 1.75), to: ahead(me, y, .5, -.55, 1.7), look: [mid[0], mid[1] + 1, mid[2]], fov: 26, fovTo: 9, dur: 8, clear: false });
          await s.say(L[1]);
          await s.wait(.4);
        });
      },
    },
    {
      id: 'haz',
      async run(m) {
        const g = m.g, G = gallery(m), B = below(m), mid = B.mid, y = yawTo(G.c, mid), me = G.at(y, .05);
        if (m.resumed) await m.place(me, y);
        m.weather('haze', 5); m.music('tension', .45);
        // Start just ~2.2 s before the first light pass so the player immediately sees the beam sweep the yard.
        const light = beam(m, G.c, mid, BEAM_START_PHASE);
        const h = keeper(m, G.at(y - .62, .05), y);
        h.gaze(mid);
        m.side('walk', async s => {
          for (; ;) {
            await s.go(B.z, B.manB, { speed: .9 });
            await s.wait(3.5);
            await s.go(B.z, B.manA, { speed: .9 });
            await s.wait(3);
          }
        });

        const assist = new AdaptiveAssist();
        const plate = (): P3 => {
          const p = ahead(B.A.pos, B.A.yaw ?? 0, -((B.A.spec?.dims?.[2] ?? 7.4) / 2));
          return [p[0], p[1] + 1.05, p[2]];
        };
        const targets: (PhotoTarget & { detail: { es: string; en: string } })[] = [
          {
            id: 'm09_shot_plate',
            pos: plate,
            size: 1.05,
            name: T('La placa', 'The plate'),
            detail: T('Camión cisterna C4F-913', 'Tanker truck C4F-913'),
            slack: 16,
            min: .045,
          },
          {
            id: 'm09_shot_man',
            pos: () => [B.z.pos[0], B.z.pos[1] + 1.1, B.z.pos[2]],
            size: 1.9,
            ent: B.z.a,
            name: T('Zubiate', 'Zubiate'),
            detail: T('El hombre en el patio', 'The man in the yard'),
            slack: 10,
            min: .075,
          },
          {
            id: 'm09_shot_pumps',
            pos: [B.pumpsPos[0], B.pumpsPos[1] + .6, B.pumpsPos[2]],
            size: 3.8,
            name: T('Las bombas', 'The pumps'),
            detail: T('Seis bombas azules', 'Six blue pumps'),
            slack: 12,
            min: .11,
          },
        ];

        const left = new Set(targets.map(t => t.id));
        const zoomRange: [number, number] = [2.4, 24];
        const eye = (): P3 => [m.pos[0], m.pos[1] + 1.62, m.pos[2]];
        const eye0: P3 = [me[0], me[1] + 1.62, me[2]];
        const baseYaw = yawTo(eye0, mid);
        const basePitch = Math.atan2(mid[1] + .8 - eye0[1], d2(eye0, mid));
        let q = 0, n = 0;
        let recenterIdx = 0;

        m.goal('Tres fotos: la placa, el hombre y las bombas', 'Three photos: the plate, the man and the pumps');

        // Photography stays live while one response plays. Close the lens
        // on the final click and finish any queued responses on the gallery.
        const remarks: string[] = [];
        const reaction = m.side('photo remarks', async s => {
          while (left.size) {
            await s.until(() => remarks.length > 0, 'photo taken');
            if (left.size) await s.say(remarks.shift()!);
          }
        });
        await m.f.run('photos', async f => {
          f.every(() => {
            const tol = assist.tolerances();
            const tState = light.timing(tol.beamGrace);
            assist.observeBeam(tState.ready);
            g.hud.bar({ v: tState.progress, danger: false, ...tState.label });
          });
          f.defer(() => g.hud.bar(null));
          const lens = g.lens;
          const recordCapture = (id: string, off: number, k: number) => {
            if (!left.delete(id)) return;
            n++;
            q += clamp(1.2 - off, .3, 1) * clamp(k * 3, .4, 1);
            assist.recordCapture();
            const meta = targets.find(t => t.id === id);
            if (meta) {
              lens.feedback(
                T(`✓ Guardada (${n}/${targets.length}): ${meta.name.es}`, `✓ Saved (${n}/${targets.length}): ${meta.name.en}`),
                'good',
                2.4,
              );
            }
            remarks.push(id);
          };

          lens.open({
            from: eye,
            yaw: baseYaw,
            pitch: basePitch,
            zoom: zoomRange,
            fov: 10.5,
            canClose: false,
            hint: T('Fotografía la placa, a Zubiate y las bombas azules cuando pase el haz', 'Photograph the plate, Zubiate and the blue pumps while the beam passes'),
            targets: () => targets.filter(t => left.has(t.id)),
            guide: {
              timing: () => light.timing(assist.tolerances().beamGrace),
              tolerances: () => assist.tolerances(),
              assistTier: () => assist.tier,
              magnet: () => assist.magnet(),
              recenterHint: T('Clic: disparar  ·  Rueda / W-S: zoom  ·  R: centrar objetivo', 'Click: shoot  ·  Wheel / W-S: zoom  ·  R: center target'),
              checklist: (): LensChecklistItem[] => {
                const focus = pickFocusTarget(lens.last);
                return targets.map(t => {
                  const fr = lens.last.find(x => x.t.id === t.id);
                  return {
                    id: t.id,
                    name: t.name,
                    detail: t.detail,
                    done: !left.has(t.id),
                    active: focus?.t.id === t.id,
                    ready: !!fr?.ok,
                  };
                });
              },
              onRecenter: () => {
                const rem = targets.filter(t => left.has(t.id));
                if (!rem.length) return null;
                const pick = rem[recenterIdx++ % rem.length];
                const pos = targetPos(pick);
                const e0 = eye();
                const dist = Math.hypot(pos[0] - e0[0], pos[1] - e0[1], pos[2] - e0[2]);
                const tol = assist.tolerances();
                // On Tier 0 recenter brings the target cleanly into frame with a little zoom left to dial in;
                // once assist is active it dials right into a crisp capture framing.
                const fill = assist.tier >= 1 ? 1.55 : 1.15;
                const fov = idealFovForTarget(dist, pick.size, (pick.min ?? .1) * tol.minScale, zoomRange[0], zoomRange[1], fill);
                return { pos, fov, label: pick.name };
              },
            },
            onShot: (hit, all) => {
              const tol = assist.tolerances();
              const tState = light.timing(tol.beamGrace);
              if (!tState.ready) {
                assist.recordMiss();
                const miss = classifyMiss(all, tState, tol);
                lens.feedback(miss.text, 'bad', 2.6);
                g.hud.toast(T('Todo negro. Espera el haz: tres de luz, siete de noche.', 'All black. Wait for the beam: three of light, seven of night.'), { kind: 'bad' });
                return;
              }
              if (!hit.length) {
                assist.recordMiss();
                const miss = classifyMiss(all, tState, tol);
                lens.feedback(miss.text, 'warn', 2.8);
                g.hud.toast(miss.text, { kind: 'info' });
                return;
              }
              // Capture the single best-centered framed target per shutter click so each subject gets its own deliberate photo and reaction.
              const best = pickFocusTarget(hit) ?? hit[0];
              recordCapture(best.t.id, best.off, best.k);
            },
          });

          f.defer(() => lens.close());
          await f.step(
            'photos',
            f.until(() => left.size === 0, 'photos'),
            {
              do: 'aim',
              at: () => {
                const t = targets.find(x => left.has(x.id)) ?? targets[0];
                return targetPos(t);
              },
              shoot: () => {
                if (!light.canShoot(assist.tolerances().beamGrace)) return;
                const id = [...left][0];
                if (id) recordCapture(id, .15, .3);
              },
            },
          );
        });

        m.vars.q = n ? q / n : 0;
        g.flags.pumps = true;
        await m.until(() => !reaction.alive, 'finish photo remark');
        await m.wait(.6);
        // Carry only unspoken block names across the checkpoint boundary.
        m.vars.photoRemarks = remarks;
      },
    },
    {
      id: 'bajar', nosave: true,
      async run(m) {
        const g = m.g, G = gallery(m), B = below(m), mid = B.mid, y = yawTo(G.c, mid), me = G.at(y, .05);
        if (m.resumed) await m.place(me, y);
        m.music('night', .5);
        const h = keeper(m, G.at(y - .62, .05), y), d = gate(g);
        beam(m, G.c, mid, 0);
        const flaca = await bike(m);
        const remarks: string[] = m.vars.photoRemarks ?? [];
        delete m.vars.photoRemarks;
        for (const id of remarks) await m.say(id);
        await m.scene('m09_belly', async s => {
          const L = g.dialog.ids('m09_belly');
          // Look back at both faces from just outside the gallery railing.
          s.cine.cover([h.a, m.me], { wideFirst: true, side: 1 });
          await s.wait(.4);
          h.gaze(mid); await s.say(L[0]);
          h.gaze(m.me); await s.say(L[1]);
          s.shot({ from: ahead(me, y, -.38, .68, 1.58), look: () => { const b = m.me.bonePos?.('hand_r', [0, 0, 0]) ?? me; return [b[0], b[1], b[2]]; }, fov: 31, dur: 6, clear: false, aperture: .8 });
          m.me.play({ clip: 'm_documents_check', upper: true, loop: true });
          await s.say(L[2]);
          s.shot(s.cine.single(m.me, h.a, { close: true }));
          m.me.stop?.(undefined, .4);
          await s.say(L[3]);
          B.z.a.play({ clip: 'point', upper: true });
          s.shot({ from: ahead(me, y, .3, -.5, 1.75), look: [mid[0], mid[1] + 1, mid[2]], fov: 13, dur: 4, clear: false });
          await s.wait(1.1);
          s.shot(s.cine.single(h.a, m.me, { close: true }));
          await s.say(g.dialog.ids('m09_alarm')[0]);
        });
        const back = S.pos(g, 'faro', 'p3'), hatch = G.at(yawTo(G.c, d.p), -.1);
        await m.use(hatch, T('Bajar por atrás', 'Go down the back way'), { r: 2.2, goal: T('Baja sin que te vean', 'Go down without being seen'), icon: 'objective' });
        await stairs(m, false);
        const front = m.at(d.p, d.yaw, 1.1), p = [0, 1, 2, 4].map(i => S.pos(g, 'faro', `p${i}`));
        await m.place(m.at(back, yawTo(G.c, back), 1.5), yawTo(G.c, back));
        h.put(m.at(d.p, d.yaw, .55), d.yaw);
        const a = m.npc('n1', 'guard1', m.at(front, d.yaw, 1.4, .5), d.yaw + Math.PI, { gaze: true });
        a.gaze(h.a); h.gaze(a.a);
        const b = m.npc('n2', 'guard2', p[0], 0), c = m.npc('n3', 'extra1', p[3], 1, { model: 'm_security_01', sex: 'm', seed: 7441 } as any);
        m.side('visit', async s => {
          await s.wait(1);
          const L = g.dialog.ids('m09_alarm');
          await s.say(L[1]);
          h.a.play({ clip: 'm_gestic_talk_relaxed_01', upper: true, loop: true });
          await s.say(L[2]);
        });
        const kerb = m.p('faro_kerb'), mk = (f: number, r: number) => { const w = yawTo(p[0], kerb); return m.at(p[0], w, f, r); };
        let hunted: { left: number; stop(): void } | null = null;
        m.goal('Llega a la moto sin que te vean', 'Get to the bike without being seen');
        m.music('tension', .6);
        m.side('eyes', async s => {
          new Stealth(s, [
            { b, patrol: [mk(6, 9), mk(24, 5), mk(30, -10), mk(8, -8)], torch: true, rest: 2.2, range: 17 },
            { b: c, patrol: [mk(38, 8), mk(46, -6)], torch: true, rest: 3, range: 17 },
            { b: a, range: 9, cone: .8 },
          ], {
            over: () => m.car === flaca,
            seen: w => {
              m.sfx('whistle_police', w.b.pos);
              g.hud.toast(T('Te vieron. ¡Corre!', 'They saw you. Run!'), { kind: 'bad' });
              m.music('chase', .8);
              hunted = m.hunt([b, c], { text: T('Te alcanzaron los hombres de Zubiate.', 'Zubiate’s men caught up with you.') });
            },
          });
          await s.until(() => false, 'eyes');
        });
        await m.getIn(flaca, 0, T('Llega a la moto sin que te vean', 'Get to the bike without being seen'));
        (hunted as any)?.stop?.();
        m.vars.seen = !!hunted;
        const from = [...m.pos];
        m.goal('Aléjate del faro', 'Get away from the lighthouse');
        await m.f.step('away', m.f.until(() => d2(m.pos, from) > 160, 'away'), { do: 'reach', pos: () => m.at(from as any, 1.9, 190), r: 20, by: 'any', h: 60 });
        m.music('calm', .4); m.goal(null);
        await m.call('maca', 'm09_riddle');
        g.flags.riddle = true;
        m.vars.stats = [{ label: T('Escalones', 'Steps'), value: '92' }, { label: T('Te vieron', 'Seen'), value: m.vars.seen ? T('Sí', 'Yes') : T('No', 'No') }];
      },
    },
  ],
  after(g) { g.phone.later('teo', T('Dice mi abuela que los faros no alumbran a los barcos. Alumbran a los que se quedaron.', 'My grandmother says lighthouses are not for the ships. They are for whoever stayed behind.'), 180); void page; },
};
