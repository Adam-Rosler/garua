// Half past ten, drizzle. A slow truck, a taxi behind it, and two cars that do
// have nothing written on their number plates.
import type { Vehicle } from '../../../core/types';
import type { Shot } from '../../cine';
import type { Scr } from '../../script';
import type { P3 } from '../../types';
import { COLOR, type Heist } from './set';
import type { Runner, Wish } from './runner';
import { line } from './lines';

/** Keep a place next to another vehicle. */
export const beside = (o: Runner, me: () => Runner | null, along: number, r: number | (() => number), push = 7): (() => Wish) => () => {
  const m = me(), gap = m ? o.s + along - m.s : 0;
  return { speed: Math.max(0, o.speed + Math.max(-7, Math.min(push, gap * .9))), r: o.r + (typeof r === 'function' ? r() : r), push: 6, brake: 8 };
};
/** Camera that travels with a car. The point it looks at travels too. */
export function ride(v: Vehicle, from: [f: number, r: number, u: number], look: [f: number, r: number, u: number], o: Partial<Shot> & { to?: any; into?: [number, number, number] } = {}): Shot {
  const V = v as Vehicle & { rpos?: number[] };
  const at = (q: number[]) => () => {
    const p = V.rpos ?? V.pos, y = v.yaw ?? 0;
    return [p[0] + Math.sin(y) * q[0] - Math.cos(y) * q[1], p[1] + q[2], p[2] + Math.cos(y) * q[0] + Math.sin(y) * q[1]];
  };
  const { into, ...rest } = o;
  return { from: at(from), ...(into ? { to: at(into) } : {}), look: at(look), fov: 40, clear: false, hand: .8, ease: 'lin', ...rest };
}
/** A little light from the dashboard on whoever drives. `f, r, u` as in ride(). */
export function dash(k: Scr, v: Vehicle, f: number, r: number, u: number, cd: number, tint: [number, number, number] = [1, .82, .58]) {
  const L: any = (k.ctx.gfx as any)?.lights;
  if (!L?.add) return;
  const at = ride(v, [f, r, u], [0, 0, 0]).from as () => number[];
  const h = L.add({ pos: at(), color: tint.map(c => c * cd), range: 2.4, radius: .05, importance: 3, shadow: false }, true);
  k.every(() => { h.pos.set(at()); });
  k.f.defer(() => L.remove(h));
}
/** Soft light on people who stand and talk, from both ends of the group. */
export function fill(k: Scr, middle: ArrayLike<number>, yaw: number, cd = 34) {
  const L: any = (k.ctx.gfx as any)?.lights;
  if (!L?.add) return;
  for (const side of [-1, 1]) {
    const a = yaw + side * 1.15, h = L.add({ pos: [middle[0] + Math.sin(a) * 3.2, middle[1] + 2.15, middle[2] + Math.cos(a) * 3.2], color: (side > 0 ? [1, .8, .58] : [.72, .84, 1]).map(c => c * cd), range: 8, radius: .25, importance: 3, shadow: false }, true);
    k.f.defer(() => L.remove(h));
  }
  // One more on the side of the lens, or a face with headlights behind it goes black.
  const eye = L.add({ pos: [middle[0], middle[1] + 2.1, middle[2]], color: [cd * .8, cd * .72, cd * .62], range: 7, radius: .3, importance: 3, shadow: false }, true);
  k.f.defer(() => L.remove(eye));
  k.every(() => {
    const p = k.ctx.view.pos, x = p[0] - middle[0], z = p[2] - middle[2], n = Math.max(.1, Math.hypot(x, z)), r = Math.min(n, 2.7);
    eye.pos.set([middle[0] + x / n * r, middle[1] + 2.1, middle[2] + z / n * r]);
  });
}
/** Maca at the wheel, seen through the windscreen. */
export const driver = (S: Heist, k: Scr, dur: number): Shot =>
  ride(S.cab, [2.3, -.75, 1.12], [.25, -.46, .98], { focus: k.me, aperture: 3.6, dur, hand: .46, fov: 20 });
/** Camera on the ground beside the road. */
export const kerb = (S: Heist, s: number, r: number, u: number): P3 => {
  const o = S.C.ground(S.g, s, r);
  return [o.p[0], o.p[1] + u, o.p[2]];
};

/** Everybody where the first seconds of play need them. */
export async function lineUp(S: Heist) {
  const { GO } = S;
  const truck = S.get('truck') ?? await S.convoy(GO, 0, 14);
  truck.place(GO, 0, 14);
  for (const [key, side] of [['suvL', -1], ['suvR', 1]] as const) {
    const run = S.get(key) ?? await S.car(key, 'suv_apu', GO - 2 * side, side * 3.2, { paint: COLOR.gang, plate: '', crew: 2, seed: 21 + side, speed: 14 });
    run.place(GO - 3 - 3 * side, side * 3.2, 14);
    run.wish = beside(truck, () => run, -3 * side, side * 3.2);
  }
  const cab = await S.wheel(GO - 34, -.4, 14.5);
  cab.wish = () => ({ speed: 14.5, r: -.4 });
}

export async function opening(S: Heist) {
  const { s, A, B } = S;
  await s.scene('blindado_opening', async k => {
    const talk = (id: string) => k.talkOver(line(id));
    k.music('night', .5);
    dash(k, S.cab, 1.05, -.36, 1.02, 2.6);
    const truck = await S.convoy(A + 12, 1.4, 10.5);
    truck.wish = () => ({ speed: 10.5, r: 1.4 });
    const cab = await S.wheel(A - 6, 1.2, 10.5);
    cab.wish = beside(truck, () => cab, -17, -.2, 2);
    await S.civils([[A + 52, -1, 9.5], [A + 96, 1, 9], [A - 34, -1, 10]]);
    const suv: Runner[] = [];
    for (const side of [-1, 1]) {
      const run = await S.car(side < 0 ? 'suvL' : 'suvR', 'suv_apu', A - 60 - side * 5, side * 1.6, { paint: COLOR.gang, plate: '', crew: 2, seed: 21 + side, speed: 10.5 });
      run.wish = beside(truck, () => run, -52 - side * 5, side * 1.6 - 1.4, 3);
      suv.push(run);
    }

    dash(k, truck.v, 2.62, -.2, 1.95, 9);

    // 1. From the sea wall: lights come out of the drizzle, the truck passes.
    k.shot({ from: kerb(S, A + 60, S.C.width(A + 60) - .5, 5.2), to: kerb(S, A + 62, S.C.width(A + 62) - .5, .9), look: () => S.armour.point(0, 1.7, 1.5), fov: 24, fovTo: 46, dur: 5.6, ease: 'in', clear: false, hand: .5 });
    // Position lights only while it drives at the lens: its beams in the drizzle
    // would wash out the whole picture.
    truck.v.headlights = 3;
    talk('radio');
    await k.wait(5.8);
    truck.v.headlights = 1;
    // 2. Over the roof of the taxi. The back doors fill the road ahead.
    k.shot(ride(S.cab, [-6.4, 1.3, 2.5], [14, .2, 1.4], { fov: 38, into: [-5.4, .5, 2.15], dur: 5 }));
    await k.wait(3.6);
    // 3. Maca, light from the dashboard and the beacons on her face.
    k.shot(driver(S, k, 5));
    await k.say(line('behind'));
    // 4. The mirror side: two pairs of headlights close in, one on each side.
    for (const [i, side] of [-1, 1].entries()) suv[i].wish = beside(truck, () => suv[i], -4 + i * 2, side * 3.3, 9);
    k.shot(ride(S.cab, [7.5, 0, 1.15], [-12, 0, 1.1], { fov: 34, dur: 4, into: [6.4, -.3, 1.05] }));
    talk('plates');
    await k.wait(3.6);
    // 5. Their bumpers draw level with the taxi and go on.
    k.shot(ride(suv[0].v, [-5.8, -1.1, 1.05], [7, 1.4, 1.25], { fov: 47 }));
    await k.wait(2.2);

    // The road narrows. The ambush.
    k.music('chase', .85);
    truck.wish = () => ({ speed: 14, r: Math.sin(k.f.t * 1.3) * .35 });
    truck.place(B + 6, 0, 13.5);
    for (const [i, side] of [-1, 1].entries()) {
      suv[i].place(B - 4 - i * 6, side * 3.25, 16);
      suv[i].wish = beside(truck, () => suv[i], i ? -3.2 : 1.6, () => side * (S.C.width(suv[i].s) - 1.65), 8);
    }
    cab.place(B - 26, .1, 14);
    cab.wish = beside(truck, () => cab, -31, 0, 3);
    for (let i = 0; i < 3; i++) S.gone('civil' + i);

    // 6. High over the truck, looking back: the pincer closes.
    k.shot(ride(truck.v, [12, -.6, 6.4], [-1.5, 0, 1.2], { fov: 43, into: [9.2, .6, 4.9], dur: 3 }));
    talk('box');
    await k.wait(1.5);
    let loud = true;
    for (const r of suv) S.fire(r.v, truck.v, () => loud, k);
    await k.wait(1.4);
    // 7. Along the flank: windows flash, the plates throw it back.
    k.shot(ride(truck.v, [8.4, -2.5, 3.5], [-1.2, -1.85, 1.35], { fov: 42, into: [6.6, -2.3, 3.1], dur: 2.8, hand: 1 }));
    await k.wait(2.5);
    // 8. Low in front of the bull bar.
    k.shot(ride(truck.v, [8.6, 3.5, .62], [0, -.5, 1.65], { fov: 42, into: [6.6, 3.2, .55], dur: 2.8, hand: 1 }));
    await k.wait(2.3);
    // 9. Don Wilmer behind his grille.
    k.shot(ride(truck.v, [5, .45, 1.72], [2, -.42, 2.02], { fov: 27, into: [4.7, .35, 1.75], dur: 4, hand: .9 }));
    await k.say(line('paint'));
    // 10. One of them leans on the truck.
    const push = suv[1];
    push.wish = beside(truck, () => push, -.6, 2.32, 8);
    k.shot(ride(truck.v, [7.4, 4, 1.15], [.2, 1.3, 1.1], { fov: 40, into: [6.3, 3.7, 1], dur: 3, hand: 1 }));
    await k.wait(.7);
    S.grind(truck.v, -1, 1.5, k);
    truck.wish = () => ({ speed: 14, r: -.75 });
    await k.wait(1.6);
    push.wish = beside(truck, () => push, -3.2, 3.2, 8);
    truck.wish = () => ({ speed: 14, r: 0 });
    // 11. The phone. Every line has its own picture, and the shooting goes on.
    k.sfx('police_radio', undefined, { gain: .35 });
    const cuts = [
      () => ride(S.cab, [-6.1, 1.5, 2.1], [16, -.3, 1.3], { fov: 36, into: [-5.4, 1.1, 1.9], dur: 4 }),
      () => driver(S, k, 4),
      () => ride(truck.v, [-11.5, 2.6, 4.6], [4, 0, 1.1], { fov: 46, into: [-10, 1.6, 3.9], dur: 5, hand: 1 }),
      () => driver(S, k, 5),
    ];
    let n = 0;
    await k.say(line('tello'), { onLine: () => { const cut = cuts[n++]; if (cut) k.shot(cut()); } });
    loud = false;
    k.shot(ride(S.cab, [-7.2, .2, 2.25], [9, 0, 1.2], { fov: 52, blend: .01 }));
    k.sfx('tyre_squeal_asphalt', S.cab.pos, { gain: .45 });
    await k.wait(.9);
  }, {
    end: async () => {
      await s.black(true, .2);
      for (const key of ['civil0', 'civil1', 'civil2']) S.gone(key);
      await lineUp(S);
      S.truck.headlights = 1; // also when the first shot was skipped
    },
  });
}
