/** The route crosses a drop, a two-storey rise and an entire block of shops.
 * Cut on a stride between the two terraces. Never fly a camera or interpolate
 * the character through all the walls and ceilings between them. */
import { angLerp, clamp, quat, smooth } from '../../core/math';
import { LAYER, type V3Like } from '../../core/types';
import type { Player } from '../../player/player';
import { standingMark, type Scr } from '../script';
import type { P3 } from '../types';
import { ahead, d3 } from '../util';
import { hiddenBy, roofObjects } from './surface';

const solid = LAYER.world | LAYER.dynamic | LAYER.vehicle | LAYER.glass;
const arm = 3.66;
interface Run { start: P3; yaw: number; length: number; time: number }
const point = (p: V3Like): P3 => [p[0], p[1], p[2]];

/** Choose a straight approach on the actual floor. E can be pressed early
 * or after running past the mark. There are vents and stair huts on both
 * sides, and a parked car or cafe furniture can shorten the final run. */
function strip(m: Scr, p: P3, heading: number, backwards: boolean, time: number, distance: number): Run {
  const ph = m.ctx.physics;
  let length = 0, yaw = heading;
  for (const turn of [0, -.34, .34, -.68, .68, -1, 1]) {
    const a = heading + turn;
    for (let j = 1, n = Math.ceil(distance / .2); j <= n; j++) {
      const step = distance * j / n;
      const q = ahead(p, a, backwards ? -step : step);
      const hit = ph?.raycast([q[0], p[1] + .3, q[2]], [0, -1, 0], .65, LAYER.world);
      if (!hit || Math.abs(hit.point[1] - p[1]) > .075 || hit.normal[1] < .75) break;
      if ([.46, .95, 1.47].some(h => ph.overlap([q[0], q[1] + h, q[2]], .36, solid).length)) break;
      if (step > length + .001) { length = step; yaw = a; }
    }
    if (length >= distance - .25) break;
  }
  return { start: backwards ? ahead(p, yaw, -length) : p, yaw, length, time };
}

/** Preflight one side of a travelling shot for its whole duration. A single
 * chest ray misses parasols, low parapets and clothesline posts. The nearest
 * direction to the wanted one wins; a higher or a closer camera comes next.
 * A camera without a free place would be pushed into the runner's neck. */
function tracking(m: Scr, run: Run, angle: number, height: number) {
  const ph = m.ctx.physics, bulky = roofObjects(m, run.start);
  const turns = [0];
  for (let k = 1; k <= 12; k++) turns.push(k * .26, -k * .26);
  /** how much of the run is hidden behind tanks and air conditioners; null with a wall in the way */
  const hidden = (yaw: number, far: number, high: number): number | null => {
    let n = 0;
    for (const k of [0, .25, .5, .75, 1]) {
      const q = ahead(run.start, run.yaw, k * run.length);
      const eye = ahead(q, yaw, far, 0, high);
      if (ph?.overlap(eye, .18, solid).length) return null;
      for (const h of [.42, 1.1, 1.78]) {
        const at = ahead(q, run.yaw, 0, 0, h), d = d3(at, eye);
        if (ph?.raycast(at, eye.map((v, i) => (v - at[i]) / d), d, solid)) return null;
        // the face counts more than the feet
        if (hiddenBy(bulky, eye, at)) n += h > 1 ? 2 : 1;
      }
    }
    return n;
  };
  let best: { yaw: number; height: number; arm: number } | null = null, least = Infinity;
  for (const far of [arm, 2.9]) for (const high of [height, height + .55, 2.5, 3.3]) for (const turn of turns) {
    const yaw = run.yaw + angle + turn, n = hidden(yaw, far, high);
    if (n === 0) return { yaw, height: high, arm: far };
    if (n !== null && n < least) { least = n; best = { yaw, height: high, arm: far }; }
  }
  if (best) return best;
  return { yaw: run.yaw + angle, height: 2.8, arm };
}

export async function roofCrossing(s: Scr, i: number, to: P3, y: number, out: number) {
  const player = s.ctx.player as Player, actor = s.me, last = i === 5, down = i === 0 || i === 3;
  const here = point(actor.pos), end = point(standingMark(s.ctx, to));
  const leave = strip(s, here, y, false, i === 3 ? .85 : .72, i === 3 ? 3.55 : 3.05);
  const land = strip(s, end, last ? out : y, true, last ? .79 : .67, last ? 1.9 : 2.52);
  // Keep the runner moving in the same screen direction across the cut.
  // At street level, turn away from the shop wall to reveal the avenue.
  const first = tracking(s, leave, i === 3 ? -1.61 : i === 1 ? 1.16 : -2.12, i === 4 ? 2.33 : 1.28);
  const side = Math.sign(Math.sin(first.yaw - leave.yaw)) || 1;
  const second = tracking(s, land, last ? 2.38 : side * (i === 1 ? 2.67 : 1.15), last ? 1.4 : down ? .93 : 1.73);
  const view = (run: Run, rig: typeof first) => {
    s.shot({ subjects: [actor],
      from: () => ahead(actor.pos, rig.yaw, rig.arm, 0, rig.height),
      // a high lens close by looks at the chest, or her head leaves the picture
      look: () => ahead(actor.pos, run.yaw, .26, 0, rig.height > 2.2 && rig.arm < arm ? 1.25 : .905),
      fov: 48, fovTo: 46, dur: run.time, hand: .12 });
  };
  s.steps(undefined, last ? 8 : 5, { id: last ? 'foot_metal' : 'foot_concrete', every: .19, from: .82, to: .46 });
  if (!player?.puppet) { view(leave, first); return s.wait(leave.time + land.time); }

  let time = 0, incoming = false, jumping = false, grounded = false;
  const pose = (p: P3, yaw: number) => {
    for (let j = 0; j < 3; j++) actor.pos[j] = p[j];
    actor.yaw = yaw;
    quat.euler(actor.quat, yaw, 0, 0);
    s.ctx.ents.moved(actor);
  };
  const startYaw = player.yaw;
  player.puppet(true);
  s.f.defer(() => {
    if (player.ent !== actor || player.state !== player.puppetS) return;
    pose(incoming ? end : here, incoming ? out : startYaw);
    actor.stop(undefined, .1);
    player.gait(0, 0, 0, 0);
    player.puppet(false);
  });

  // Blend the first and last strides into ordinary locomotion. Accelerate
  // for 20% of the run, then let the gait follow the actual speed.
  const stride = (u: number) => (u < .2 ? u * u / .4 : u - .1) / .9;
  const takeoff = leave.time - .19;
  view(leave, first);
  s.f.every(dt => {
    time += dt;
    const cut = !incoming && time >= leave.time;
    if (cut) {
      incoming = true;
      if (last) s.sfx('door_sliding_open');
    }
    const run = incoming ? land : leave;
    const t = incoming ? time - leave.time : time, u = clamp(t / run.time, 0, 1);
    const k = incoming ? 1 - stride(1 - u) : stride(u);
    const p = ahead(run.start, run.yaw, run.length * k);
    const speed = run.length / (.9 * run.time) * Math.min(1, (incoming ? 1 - u : u) * 5);
    player.gait(speed, 0, 0, 0);
    if (!last && i !== 4) {
      if (!incoming && !jumping && time >= takeoff - .135 && run.length > 1) {
        jumping = true;
        player.play('jump_run', { fade: .08, root: 'none' });
      }
      if (!incoming && jumping) {
        const air = Math.max(0, time - takeoff);
        p[1] += 3.25 * air - 4.905 * air * air;
      } else if (incoming) {
        const drop = Math.max(0, (down ? .64 : .29) - 3.15 * t - 4.905 * t * t);
        p[1] += drop;
        if (!grounded && !drop) {
          grounded = true;
          player.play('land_soft', { fade: .06, speed: 1.55, weight: down ? .8 : .4, root: 'none' });
          s.sfx('foot_concrete', p);
        }
      }
    }
    pose(p, incoming ? angLerp(run.yaw, out, smooth(.67, 1, u)) : angLerp(startYaw, run.yaw, smooth(0, .25, u)));
    if (cut) view(land, second);
  });
  await s.until(() => time >= leave.time + land.time, 'rooftop run');
}
