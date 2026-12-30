// A cut is allowed to move to a different side of a wall. A dolly or blend
// has to fit all the way through. None of the tests below hide world meshes.
import { LAYER, type Actor, type Ctx, type Entity, type V3Like } from '../core/types';
import { exteriorLimit, inCanopy, inTrunk } from '../player/camera/clearance';
import { distance, eye, isPerson, sideOf, type Axis } from './cineFraming';
import type { Shot } from './cine';
import { floorAt } from './util';

const scenery = LAYER.world | LAYER.dynamic;
export const opaque = scenery | LAYER.vehicle | LAYER.glass;
const angles = [0, .16, -.16, .34, -.34, .59, -.59, .91, -.91, 1.26, -1.26,
  Math.PI / 2, -Math.PI / 2, 2.05, -2.05, 2.55, -2.55, Math.PI];
const unit = (a: V3Like, b: V3Like, d: number) => [(b[0] - a[0]) / d, (b[1] - a[1]) / d, (b[2] - a[2]) / d];
const lerp3 = (p: V3Like, q: V3Like, t: number) => [p[0] + (q[0] - p[0]) * t,
  p[1] + (q[1] - p[1]) * t, p[2] + (q[2] - p[2]) * t];

/** Cast from the lens. The old reverse ray missed single-sided walls and
 * returned "clear" if the first 22 cm happened to contain the obstruction. */
export function visible(c: Ctx, lens: number[], aim: number[], mask = opaque, margin = .08) {
  const ph = c.physics, d = distance(lens, aim);
  if (!ph || d < margin + .01) return true;
  const dir = unit(lens, aim, d);
  const hit = ph.raycast ? ph.raycast(lens, dir, d - margin, mask)
    : ph.sphereCast?.(lens, dir, d - margin, .032, mask);
  return !hit || hit.dist > d - margin;
}

/** A blend can have clear endpoints and still pass through a wall. Sample
 * overlaps too, for streamed shells which don't have their colliders yet. */
export function clearRail(c: Ctx, a: number[], b: number[], mask = opaque) {
  const d = distance(a, b);
  if (d < .015) return true;
  const ph = c.physics;
  if (ph?.sphereCast?.(a, unit(a, b, d), d, .12, mask)) return false;
  for (let i = 1, n = Math.min(12, Math.ceil(d / .32)); i <= n; i++) {
    const p = lerp3(a, b, i / n);
    if (ph?.overlap?.(p, .12, mask).length || exteriorLimit(c, a, p) < .999) return false;
  }
  return true;
}

// The cast is animated independently of physics. Check heads and shoulders
// against a sight line. A shoulder at the edge of the picture is welcome.
function between(a: number[], b: number[], h: number[], margin = 0) {
  const x = b[0] - a[0], y = b[1] - a[1], z = b[2] - a[2];
  const u = h[0] - a[0], v = h[1] - a[1], w = h[2] - a[2];
  const d = x * x + y * y + z * z, k = (x * u + y * v + z * w) / d;
  if (k <= 0 || k >= 1 || (1 - k) ** 2 * d < .025) return false;
  const r = (x * k - u) ** 2 + (z * k - w) ** 2, dy = y * k - v;
  return r + dy * dy < (.168 + margin) ** 2 || dy < -.155 && dy > -.77 && r < (.224 + margin) ** 2;
}

const bush = (t: any) => /^(shrub|herb|climber|topiary)$/.test(t.def?.kind ?? '') && t.state !== 'gone' && t.height > .5;
function inBush(t: any, p: number[], pad = 0) {
  if (!bush(t)) return false;
  const r = t.radius * .9 + pad, h = t.height / 2 + pad;
  return ((p[0] - t.pos[0]) ** 2 + (p[2] - t.pos[2]) ** 2) / r ** 2 + (p[1] - t.pos[1] - t.height / 2) ** 2 / h ** 2 < 1;
}
function throughBush(t: any, lens: number[], h: number[]) {
  if (!bush(t)) return false;
  const d = distance(lens, h);
  for (let k = .2; k < d - 1.9; k += .2) if (inBush(t, lerp3(lens, h, k / d))) return true; // the last two metres are the car itself
  return false;
}

// The renderer draws leaves where there are no collision shapes. Test the
// near part of the sight line too, since a clear lens can still see a wall
// of leaves a few centimetres in front of it. A face under the crown is OK.
function foliage(trees: any[], lens: number[], faces: number[][], car = false) {
  let penalty = 0;
  for (const t of trees) {
    // A car at the side of the road is hidden by what grows at the side of
    // the road. Shrubs carry no crown data: use an egg of their own size.
    if (car && !t.tree && inBush(t, lens, .1)) return 12;
    if (car && !t.tree && faces.some(h => throughBush(t, lens, h))) { penalty = Math.max(penalty, 7); continue; }
    if (!t.tree) continue;
    if (inTrunk(t, lens, .18)) return Infinity;
    if (!faces.length) continue;
    if (inCanopy(t, lens)) penalty = 12;
    if (penalty >= 7) continue;
    for (const h of faces) {
      const d = distance(lens, h);
      for (let k = .19; k < Math.min(d * .78, 4.2); k += .36) {
        const p = lerp3(lens, h, k / d);
        if (inCanopy(t, p, 0) || inTrunk(t, p, .05)) { penalty = 7; break; }
      }
      if (penalty) break;
    }
  }
  return penalty;
}

export interface RailEnd { p: number[]; l: number[] }
type Angle = { yaw: number; lift: number; scale: number };
const straight: Angle = { yaw: 0, lift: 0, scale: 1 };

export class LensGuard {
  private chosen = straight;
  private fresh = true;
  reset() { this.fresh = true; this.chosen = straight; }

  /** Return the ratio by which to widen the lens. Reserve the entire move
   * when the shot starts. On a clear frame only test the chosen angle. */
  solve(c: Ctx, shot: Shot, p: number[], l: number[], actor: Entity | null, faces: number[][],
    cast: Entity[], axis?: Axis, end?: RailEnd) {
    const first = this.fresh, held = this.chosen;
    this.fresh = false;
    const cabin = actor?.kind === 'vehicle' || !!(actor as Actor | null)?.seat?.v;
    const mask = cabin || shot.clear === false && !faces.length ? scenery
      : shot.clear === false ? scenery | LAYER.vehicle : opaque;
    const aim = !faces.length && (shot.clear !== false || !!actor);
    const d = distance(p, l);
    const sweep = first && end && distance(end.p, p) > .04 && distance(end.p, p) < 18 ? end : null;
    const portrait = !first && actor && shot.focus === actor && shot.look === actor &&
      faces.length === 1 && !cabin && d < 6;
    const passing: number[][] | null = portrait ? [] : null;
    // A look down at an object may start at the performer's shoulder. It
    // still needs to clear them, even when there are no named subjects.
    const others: number[][] = [], centre = faces.length && d < 16 ? l : p;
    const nearby = c.ents?.near?.(centre, centre === l ? d + 2.4 : 3, ['player', 'ped']) ?? [];
    for (const e of new Set([...cast, ...nearby, c.player?.ent])) {
      if (!e || e === actor || !isPerson(e) || e.removed || e.visible === false || shot.subjects?.includes(e)) continue;
      const head = eye(e);
      others.push(head);
      if (passing && !cast.includes(e) && e !== c.player?.ent &&
          (Math.hypot(e.vel?.[0] ?? 0, e.vel?.[2] ?? 0) > .2 || (e as Actor).gait?.speed > .2))
        passing.push(head);
    }
    const all = [...faces, ...others];
    // A shop can have glass or an open back and still cull actors when the
    // lens is in the next unit. Prefer a setup in the performers' room.
    // Only evaluate room membership on the cut, never chase room changes
    // as somebody walks across the threshold during a take.
    const roomAt = (q: number[]) => c.interiors?.at?.(q);
    const room = first && !cabin && shot.clear !== false && faces.length && d < 12 ? roomAt(faces[0]) : null;
    const sharesRoom = (q: number[]) => {
      const r = roomAt(q);
      return !!r && !!room && room.bldg === r.bldg && room.level === r.level && room.room === r.room;
    };
    const indoors = room && faces.slice(1).every(sharesRoom);
    const car = !faces.length && actor?.kind === 'vehicle' && shot.clear !== false && d < 14;
    const trees = car ? c.world?.propsNear?.(l, d + 3)
      : faces.length && d < 12 ? c.world?.propsNear?.(l, d + 6)?.filter(t => t.tree) : undefined;
    let personInWay = false;
    const tryPose = (q: number[], pivot: number[], a: Angle) => {
      const co = Math.cos(a.yaw), si = Math.sin(a.yaw);
      const dx = (q[0] - pivot[0]) * a.scale, dz = (q[2] - pivot[2]) * a.scale;
      const lens = [pivot[0] + dx * co - dz * si, pivot[1] + (q[1] - pivot[1]) * a.scale + a.lift,
        pivot[2] + dx * si + dz * co];
      if (c.world?.floorY && (shot.clear !== false || faces.length)) {
        const ceiling = lens[1] + .15, f = floorAt(c, lens[0], lens[2], ceiling);
        // The probe starts above the lens. Under a low ceiling it finds the
        // floor of the storey above, which is no reason to climb through it.
        const upstairs = f > lens[1] && f > pivot[1] + .3 && !!c.interiors?.at?.(pivot);
        if (!upstairs && f !== ceiling && lens[1] < f + .23 && lens[1] > f - 1.1) lens[1] = f + .23;
      }
      if (c.physics?.overlap?.(lens, .12, mask).length) return null;
      if (exteriorLimit(c, pivot, lens) < .999) return null;
      if (all.some(h => distance(h, lens) < .50 ||
        lens[1] < h[1] && lens[1] > h[1] - 1.25 && Math.hypot(h[0] - lens[0], h[2] - lens[2]) < .32)) {
        personInWay = true;
        return null;
      }
      return lens;
    };
    const leaves = (lens: number[]) => foliage(trees ?? c.world?.propsNear?.(lens, faces.length ? 6 : 2) ?? [], lens, car ? [l] : faces, car);
    const obstruction = (lens: number[], h: number[]) => {
      if (!visible(c, lens, h, mask)) return 20;
      if (all.some(q => q !== h && between(lens, h, q))) {
        personInWay = true;
        return 20;
      }
      // A post can pass between the eyes while still missing the head bone.
      // Reserve a little room for the performance on the initial move. Once
      // moving, a grazing edge alone should never make the camera jump.
      if (first && !cabin && shot.clear !== false && d < 12 && c.physics?.sphereCast) {
        const n = distance(lens, h);
        if (c.physics.sphereCast(lens, unit(lens, h, n), n - .12, .065, mask)) return 4;
      }
      return 0;
    };
    let best: number[] | null = null, choice = held, cost = Infinity;
    const evaluate = (a: Angle) => {
      // Penalise reversing screen direction, but prefer it to an obscured face.
      let loss = Math.abs(a.yaw) + Math.abs(a.lift) * 1.45 + (1 - a.scale) * 3.7;
      if (loss >= cost) return;
      const lens = tryPose(p, l, a);
      if (!lens) return;
      if (indoors && !sharesRoom(lens)) loss += 10;
      if (axis && sideOf(lens, axis) < .045) loss += 5;
      if (first && actor && shot.look === actor && shot.focus === actor && !cabin && faces.length === 1) {
        const x = lens[0] - faces[0][0], z = lens[2] - faces[0][2];
        const facing = (x * Math.sin(actor.yaw ?? 0) + z * Math.cos(actor.yaw ?? 0)) / Math.max(.01, Math.hypot(x, z));
        if (facing < .08) loss += 7 - 2 * facing;
      }
      if (first && axis && faces.length === 2) {
        const [u, v] = faces;
        const x = u[0] - lens[0], z = u[2] - lens[2], y = v[0] - lens[0], w = v[2] - lens[2];
        // A small projected angle stacks the two faces. A closer angle on
        // the same side may separate them, even on a very narrow balcony.
        if (Math.abs(x * w - z * y) < .19 * Math.hypot(x, z) * Math.hypot(y, w)) loss += 4;
      }
      loss += leaves(lens);
      if (loss >= cost) return;
      if (faces.length) {
        for (const h of faces) loss += obstruction(lens, h);
      } else if (aim && !visible(c, lens, l, mask, actor ? .1 : .22)) loss += 20;
      if (loss >= cost) return;
      if (sweep) {
        const to = tryPose(sweep.p, sweep.l, a);
        if (!to || indoors && !sharesRoom(to) || leaves(to) || !clearRail(c, lens, to, mask) || faces.some(h => obstruction(to, h))) loss += 4;
        else if (faces.length) {
          const mid = tryPose(lerp3(p, sweep.p, .5), lerp3(l, sweep.l, .5), a);
          if (!mid || leaves(mid) || faces.some(h => obstruction(mid, h))) loss += 4;
        }
      }
      if (loss >= cost) return;
      best = lens; cost = loss; choice = a;
    };
    evaluate(held);
    const top = Math.min(.9, d * .56);
    // A bystander can keep pushing a close-up sideways until the lens
    // has circled the speaker. Start rising a quarter metre before a
    // moving extra intersects the sight line. Leave the listener alone.
    if (passing?.length && best && cost < 20 && held.lift < top &&
        passing.some(h => between(best!, faces[0], h, .25) || distance(best!, h) < .75)) {
      const rise = Math.min(.10, 2 * (c.time?.dt ?? .05), top - held.lift);
      // Offset only the lift penalty. A post or ceiling still vetoes it.
      cost += rise * 1.45 + .001;
      evaluate({ ...held, lift: held.lift + rise });
    }
    const stepOver = portrait && personInWay;
    if (stepOver && (!best || cost >= 20) && held.lift < top) {
      for (const step of [.055, .12, .22]) {
        const lift = Math.min(top, held.lift + step);
        evaluate({ ...held, lift });
        if (cost < 20 || lift === top) break;
      }
    }
    // A tall passer close to the subject may require a steeper sight
    // line. Ease forward and let the wider lens preserve face size.
    if (stepOver && (!best || cost >= 20) && held.lift > .55 && held.scale > .55) {
      for (const step of [.085, .15]) {
        evaluate({ ...held, scale: Math.max(.55, held.scale - step) });
        if (cost < 20) break;
      }
    }
    if (!first && (!best || cost >= 20) && faces.length && d < 36) {
      // An arm, head or door leaf can enter a clear shot while it plays.
      // Look for the nearest small correction from the *present* camera.
      // Returning to the initial arc here can flip a whole room in one frame.
      const radius = Math.max(1, Math.hypot(p[0] - l[0], p[2] - l[2]) * held.scale);
      // When the head is too close for a vertical correction alone,
      // gain a little height while sidestepping. Keep that clearance.
      const lift = stepOver ? Math.max(held.lift, Math.min(top, held.lift + .14)) : held.lift;
      const scale = stepOver && held.lift > .35 && held.scale > .55 ? Math.max(.55, held.scale - .085) : held.scale;
      for (const step of [.05, .12, .24, .43]) {
        evaluate({ scale, lift, yaw: held.yaw + step / radius });
        evaluate({ scale, lift, yaw: held.yaw - step / radius });
        if (held.lift + step < .7) evaluate({ ...held, lift: held.lift + step });
        if (!stepOver && held.lift - step > -.35) evaluate({ ...held, lift: held.lift - step });
        if (cost < 20) break;
      }
    }
    if (!best || cost >= (first ? 4 : 20)) {
      // First use a full-length arc. Then, on a cramped set, take a step
      // forward on the same side of the line or raise the tripod.
      // For a long lens, measure the corrections in metres. Even a
      // four-degree swing to clear a railing at the lighthouse would move
      // the camera away from the gallery by more than fifteen metres.
      const arc = d < 36 ? angles : [0, .24, -.24, .45, -.45, .85, -.85, 1.6, -1.6, 3, -3].map(x => x / d);
      for (const yaw of arc) {
        evaluate({ yaw, lift: 0, scale: 1 });
        if (cost < 1.2) break;
      }
      if (cost >= 1.2) {
        for (const scale of [.83, .64, .48, .32, .2, .12]) {
          if (faces.length && d * scale < .56 || cost < (1 - scale) * 3.7) break;
          for (const yaw of arc) evaluate({ yaw, lift: 0, scale });
        }
        if (cost > .46 && d < 36) {
          for (const lift of [.31, -.24, .62]) {
            for (const yaw of [0, .32, -.32, .76, -.76, 1.42, -1.42]) evaluate({ yaw, lift, scale: 1 });
          }
        }
      }
    }
    if (!best) return null;
    this.chosen = choice;
    const changed = !first && (choice.yaw !== held.yaw || choice.lift !== held.lift || choice.scale !== held.scale);
    const ratio = d / Math.max(.05, distance(best, l));
    for (let i = 0; i < 3; i++) p[i] = best[i];
    return { changed, ratio: Math.max(1, Math.min(faces.length ? 3.1 : 1.5, ratio)) };
  }
}
