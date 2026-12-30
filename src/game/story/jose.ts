// José, the man Farallón answers to. He passes through other people's chapters:
// a lunch on the beach seen from the valet stand, a telephone call, a pair of headlights
// outside the tunnel, two names at the end. Every visit is a whole scene
// inside an existing stage, so a saved chapter resumes as before. When his own
// story is already over he stays out of the way.
import type { Scr } from '../script'; import type { Body } from '../cast'; import type { P3 } from '../types'; import { ahead, floorAt, yawTo } from '../util'; import { keepClear } from './stagecraft'; import * as S from './sets';
export const HIDDEN = 'Número oculto';
/** his own story can be finished first, whatever its ending */
export const atLarge = (m: { g: Scr['g'] }) => !m.g.flags.joseEnding;
const ids = (m: Scr, ref: string) => m.g.dialog.ids(ref);
/** off the set at once, behind a cut */
function strike(m: Scr, keys: string[]) { for (const k of keys) { const b = m.people.get(k); if (b) { m.people.delete(k); m.g.cast.drop(b); } } }

/** The beach at the foot of the Miraflores cliffs where he has a table laid for
 * himself, half a kilometre from the pier. The restaurant out there is a real
 * one: it is never his, nobody of his meets in it, and no picture of him has
 * it behind him. `along`: metres down the coast road (towards the pier),
 * `sea`: metres from the paved strip beside it towards the water. */
export const BEACH = { x: -1009, z: 606, yaw: .605 } as const;
export const onBeach = (m: Scr, along: number, sea: number): P3 => {
  const p = ahead([BEACH.x, 5, BEACH.z], BEACH.yaw, along, sea);
  return [p[0], floorAt(m.ctx, p[0], p[2], 5.4), p[2]];
};
/** 7 · The owner of Farallón has his lunch while two men wait on their feet. */
export function lunch(m: Scr): { play(): Promise<void> } | null {
  // The table is up the coast from the valet: whoever looks at him looks away
  // from the pier. Renzo stands on the sea side, the major has the cliffs behind.
  const g = m.g; if (!atLarge(m)) return null;
  const c = onBeach(m, -7, 2.2), y = BEACH.yaw + Math.PI, at = (f: number, r: number) => m.at(c, y, f, -r), H = .765;
  const top = (f: number, r: number): P3 => { const p = at(f, r); return [p[0], c[1] + H, p[2]]; };
  // The table, and the strip of pavement the first picture looks along.
  const areas = [keepClear(m, c, 5), keepClear(m, at(-10, -1), 6), /* the pebbles behind his chair, seen in both of his close-ups */ keepClear(m, at(6.6, 2.1), 6)], free = () => areas.forEach(f => f());
  const sat = at(.94, 0), props = [
    m.prop('dining_table_b', c, y, { own: true }),
    m.prop('chair_restaurant', sat, y + Math.PI, { own: true, solid: false }),
    m.prop('chair_restaurant', at(-.3, -1.05), y + 1.25, { own: true, solid: false }),
    m.prop('ph:plate', top(.27, 0), y, { own: true, solid: false }),
    m.prop('bottle_glass', top(-.08, .24), y, { own: true, solid: false }),
    m.prop('cup', top(.2, .27), y, { own: true, solid: false }),
    m.prop('ph:candle_single', top(-.1, -.2), y, { own: true, solid: false }),
  ];
  const jose = m.npc('jose', 'jose', sat, y + Math.PI); jose.sit(sat, y + Math.PI, 'sit_chair_idle_neutral_01');
  const rp = at(.55, 1.9), renzo = m.npc('renzo', 'renzo', rp, yawTo(rp, sat)), zp = at(-.55, -1.8), major = m.npc('zubiate', 'zubiate', zp, yawTo(zp, sat));
  renzo.gaze(jose.a); major.gaze(jose.a); jose.gaze(renzo.a);
  let set = true;
  const clear = () => { if (!set) return; set = false; for (const p of props) p.remove(); strike(m, ['jose', 'renzo', 'zubiate']); free(); };
  m.f.defer(clear);
  const watched = (g as any).inView as ((p: ArrayLike<number>, d: number) => boolean) | undefined;
  return { async play() {
    const L = ids(m, 'm07_jose');
    // Across the table, inside the angle between his chair and the major.
    const his = (f: number, r: number, h: number): P3 => { const p = at(f, r); return [p[0], c[1] + h, p[2]]; };
    await m.scene('m07_jose', async s => {
      m.music('tension', .45); m.faceMe(c);
      // Whoever speaks turns to the nearest person. He has two men to choose from.
      let to = renzo; s.f.every(() => { jose.gaze(to.a); });
      // From the valet's end of the strip, the way Teo sees it.
      s.shot({ subjects: [jose.a, renzo.a, major.a], from: at(-15, -1.1).map((v, i) => i === 1 ? c[1] + 1.75 : v) as P3, to: at(-14, -.7).map((v, i) => i === 1 ? c[1] + 1.7 : v) as P3, look: [at(.8, 0)[0], c[1] + 1.12, at(.8, 0)[2]], fov: 17, dur: 7, hand: .2 });
      await s.wait(.7); renzo.a.play({ clip: 'nod', upper: true, loop: false }); await s.say(L[0]);
      to = major; s.shot({ from: his(-1, -.75, 1.32), to: his(-.88, -.68, 1.31), look: jose.a, focus: jose.a, fov: 26, dur: 6, hand: .2, aperture: .7, clear: false }); await s.wait(.3); await s.say(L[1]);
      s.shot(s.cine.single(major.a, jose.a)); await s.say(L[2]);
      s.shot({ from: his(-.6, -.55, 1.28), to: his(-.45, -.48, 1.27), look: jose.a, focus: jose.a, fov: 25, dur: 6, hand: .2, aperture: .6, clear: false }); await s.wait(.35); await s.say(L[3]); await s.wait(.6);
      m.me.lookAt = [c[0], c[1] + 1.4, c[2]]; const [x, , z] = m.pos, eye = (dx: number, h: number): P3 => { const q = ahead([x, 0, z], y - .85, dx); return [q[0], m.pos[1] + h, q[2]]; };
      // The sea behind him, not the pier far down the coast.
      s.shot({ from: eye(1.55, 1.6), to: eye(1.4, 1.6), look: m.me, focus: m.me, fov: 27, dur: 6, hand: .2, aperture: .6 }); await s.wait(.4); await s.say(L[4]); await s.wait(.4);
    });
    // They go on with their lunch until the player looks away.
    m.f.every(() => { if (set && watched && !watched.call(g, c, 90)) clear(); return set; });
  } };
}

/** 12 · He rings to congratulate her. */
export async function rings(m: Scr): Promise<void> {
  if (!atLarge(m)) return;
  const names = m.vars.names; m.vars.names = { ...names, jose: HIDDEN };
  m.music('tension', .5);
  try { await m.call(HIDDEN, 'm12_jose'); } finally { m.vars.names = names; }
  await m.wait(.6);
}

/** 15 · Headlights outside the tunnel. Set while the player is still far inside. */
export function headlights(m: Scr, teo: Body): { play(): Promise<void> } | null {
  if (!atLarge(m)) return null;
  // Straight out of the tunnel lies the pier with its restaurant, which has
  // nothing to do with him. He waits up the road, with the coast behind him.
  const g = m.g, fr = S.at(g, 'tunnel', 'front'), y = BEACH.yaw + Math.PI + .25, at = (f: number, r: number) => m.at(fr.p, y, f, r);
  const jp = at(4.7, 0), mp = at(2.35, .05), cp = at(9.4, 1.5), face = yawTo(jp, mp);
  const free = keepClear(m, at(4, 0), 5.5);
  // His people have closed the road. A bus must not pull up behind him.
  const road = (m.ctx.traffic as any)?.block?.({ x: at(6, 0)[0], z: at(6, 0)[2], r: 16 }); m.f.defer(() => road?.remove());
  m.clear(cp, 5); const car = m.vehicle('jose_car', 'sedan_puquio', cp, yawTo(cp, at(3.4, -2.6)), { paint: [.25, .035, .055], seed: 19, engine: true, locked: true }); (car as any).headlights = 1;
  const jose = m.npc('jose', 'jose', jp, face), gp = at(6.6, -1.9), guard = m.npc('jose_man', 'extra7', gp, yawTo(gp, mp), { model: 'm_security_01', sex: 'm', seed: 7368 } as any);
  let set = true;
  const clear = () => { if (!set) return; set = false; strike(m, ['jose', 'jose_man']); m.cars.delete('jose_car'); if (!car.removed) m.ctx.vehicles?.despawn(car); free(); };
  m.f.defer(clear);
  return { play: () => m.scene('m15_jose', async s => {
    const L = ids(m, 'm15_jose'); m.music('tension', .75);
    jose.put(jp, face); guard.put(gp, yawTo(gp, mp)); teo.stop(); const tp = at(1.2, 1.15); teo.put(tp, yawTo(tp, jp)); teo.gaze(jose.a); jose.gaze(m.me); guard.gaze(m.me);
    s.shot({ subjects: [jose.a], from: at(.4, -1.15).map((v, i) => i === 1 ? fr.p[1] + 1.72 : v) as P3, to: at(.75, -.95).map((v, i) => i === 1 ? fr.p[1] + 1.66 : v) as P3, look: () => [jose.pos[0], jose.pos[1] + 1.3, jose.pos[2]], fov: 34, dur: 7, hand: .25 });
    await s.walkMe(mp, yawTo(mp, jp), 3.4); m.me.lookAt = null;
    // From the sea side, looking at the cliffs: the other side has the pier behind the two of them.
    s.cine.cover([jose.a, m.me], { wideFirst: true, side: 1 }); await s.wait(.5);
    for (const id of L.slice(0, 3)) await s.say(id);
    await s.wait(.25); for (const id of L.slice(3, 8)) await s.say(id);
    await s.wait(.35); await s.say(L[8]); await s.say(L[9]); await s.wait(.3);
    // He has finished with her. The last order goes over his shoulder.
    jose.gaze(guard.a); guard.gaze(jose.a); s.shot(s.cine.single(jose.a, guard.a, { close: true })); await s.wait(.35); await s.say(L[10]);
    m.sfx('door_close', car.pos); s.shot(s.cine.single(m.me, jose.a, { close: true })); await s.wait(1.1);
    await s.black(true, .45);
  }, { end: clear }) };
}
