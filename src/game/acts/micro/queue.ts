import type { Ctx, Actor } from '../../../core/types';
import { smooth } from '../../../core/math';
import type { Human } from '../../../actors/human';
import type { Agent } from '../../../ai/peds/agent';
import type { Aisle } from '../../../ai/traffic/aisle';
import type { Entrance } from './entrance';

/** The city's own waiting list. Exclude an adjacent stop across the street,
 * an actor already claimed by another bus and anyone without an adult card. */
export function atStop(c: Ctx, sign: ArrayLike<number>): Agent[] {
  const agents: Agent[] = (c.peds as any)?.agents ?? [];
  const dist = (q: Agent) => Math.hypot(q.x - sign[0], q.z - sign[2]);
  return agents.filter(q => {
    const h = q.actor;
    if (!q.waiting || q.taken || q.dead || q.react || q.leaving || !(q.card?.age >= 18) || !h || h.brain !== 'peds' ||
        h.seat || h.removed || h.ragdoll || h.alive === false || h.age === 'child' || dist(q) > 15) return false;
    const { x, z } = q.waiting;
    return !Number.isFinite(x) || Math.hypot(x - sign[0], z - sign[2]) < 3;
  }).sort((a, b) => dist(a) - dist(b));
}

/** Keep the traffic walker's actual step, stop gate, seat and callback.
 * The van has one lowered step at the door. Rise to its cabin floor here,
 * before going down the aisle, and cut inside the collector for row one.
 * Both directions follow the same points, in reverse order. */
export function clearPassage(aisle: Aisle, actor: Actor, E: Entrance) {
  const w = aisle.list.find(w => w.h === actor && w.v === E.v);
  if (!w || w.i < 0) return;
  // The combi has a much lower ceiling. In the micro only tall riders
  // need to duck deeply under the grab rails.
  w.stoop = E.van ? 1 : .36 + .36 * smooth(.97, 1.055, w.h.scale ?? 1);
  if (!E.van) return;
  const s = E.v.spec.seats[w.i].pos, front = s[2] > 0;
  const x = front ? -.22 : -.555, z = s[2] + .27, floor = .605;
  const cabin = [[s[0], floor, z]];
  if (Math.abs(x - s[0]) > .12) cabin.push([x, floor, z]);
  cabin.push([front ? -.23 : -.47, floor, E.lane]);
  // Drop to the tread at the inner riser. A diagonal all the way out
  // would leave a tall rider's head at lintel height on the last stride.
  cabin.push([-.605, E.plan.y, E.lane]);
  if (w.out) { w.P.splice(0, w.gate, ...cabin); w.gate = cabin.length; }
  else w.P.splice(3, w.P.length - 3, ...cabin.reverse());
}

/** The stock chair clips include a free-standing pause. Blend from a duck
 * into the seated portion instead. Aisle owns the walk, clock and seat. */
export function underRoof(aisle: Aisle, E: Entrance) {
  for (const w of aisle.list) {
    if (w.v !== E.v || w.i < 0 || w.h.seat) continue;
    const h = w.h as Human, a = h.act;
    if (w.out ? w.k <= w.gate : w.k >= 1) h.gait.crouch = w.stoop;
    // The walker's outdoor gait starts at the sill. Keep the duck until
    // the head actually clears the frame, then let the normal blend resume.
    if (w.out && w.k === w.gate)
      h.crouch = Math.max(h.crouch ?? 0, w.stoop * (1 - smooth(.30, .52, w.u)));
    if (!a) continue;
    if (!w.out && a.name.endsWith('sit_down_chair_01')) {
      // The two source clips run 2.9 s and 4.9 s. Fit the seated
      // part of either one to the walker's one-second turn into the row.
      a.t = Math.max(a.t, .34 * a.c.dur);
      a.speed = .64 * a.c.dur;
      a.weight = smooth(.12, .46, 1 - w.t);
    } else if (w.out && a.name.endsWith('sit_stand_up_chair_01')) {
      a.weight = smooth(.32, .68, w.t);
    }
  }
}
