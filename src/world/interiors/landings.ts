// Repairs for small lift halls. Run on the original room numbers
// after connections are known, before extracting the wall faces.
import type { Lay } from './lay';
import type { Door } from './types';
import { R, overlaps, rarea } from './geo';
import { VOID } from './mosaic';
import { isHall } from './rooms';

/** A lobby partition can end in the middle of the lift. Set back its
 * last metre so the door and the cabin share a centre line on every
 * floor. Keep the original side, room, unit and all its connections. */
export function alignLiftLandings(lay: Lay) {
  const { M, L } = lay;
  for (const room of lay.rooms) {
    if (room.dead || room.core < 0 || room.type !== 'shaft') continue;
    const c = L.cores[room.core];
    if (c.kind !== 'elevator') continue;
    // A few millimetres of unassigned cells can split an otherwise
    // complete landing into strips too short for a door. Only recover
    // an existing common hall. Never enter a private room from here.
    const s = c.door, b = c.r, ax = s < 2 ? 0 : 1;
    const mid = ax ? (b.u0 + b.u1) / 2 : (b.v0 + b.v1) / 2;
    const face = s === 0 ? b.u0 : s === 1 ? b.u1 : s === 2 ? b.v0 : b.v1;
    const back = face + (s % 2 ? .82 : -.82), y = (face + back) / 2;
    const id = ax ? M.idAt(mid, y) : M.idAt(y, mid);
    const hall = lay.rooms[id];
    if (!hall || hall.dead || !isHall(hall.type) || lay.units[hall.unit]?.kind !== 'common') continue;
    const lo = Math.min(face, back), hi = Math.max(face, back);
    const pad = ax ? R(mid - .61, lo, mid + .61, hi) : R(lo, mid - .61, hi, mid + .61);
    if (M.areaIn(pad, id) < rarea(pad) - .005) continue;
    M.paint(pad, id, VOID);
    room.type = 'elevator';
    if (!lay.place({ a: room.id, b: id, kind: 'elevator', role: 'core', at: mid, w: .95, h: 2.1 }))
      room.type = 'shaft';
  }
  // A balcony on a narrow setback can straddle the end of the hall
  // and a gap beside the lift. Continue the hall floor and the shaft
  // lining behind that threshold. Don't attach the door to the void.
  for (const w of L.wins) {
    if (w.kind !== 'balcony') continue;
    const [u, v] = w.mid, [x, z] = w.n;
    const at = (d: number, t = 0) => M.idAt(u + x * d + z * t, v + z * d - x * t);
    // The end of a landing may touch an adjoining room just beyond
    // a slanted facade. The half partition would move the inside edge
    // back from the window. Extend it into the exterior wall only.
    const landing = at(.3);
    if (landing >= 0 && isHall(lay.rooms[landing].type) && lay.units[lay.rooms[landing].unit]?.kind === 'common' &&
        at(.015) === landing && at(-.06) !== landing && w.o.style === 'french' && !w.o.balcony) {
      const h = w.w / 2 + .04, a = w.side < 2 ? u : v, b = w.side < 2 ? v : u;
      const s = a - (w.side % 2 ? -1 : 1) * .14, lo = Math.min(s, a), hi = Math.max(s, a);
      M.paint(w.side < 2 ? R(lo, b - h, hi, b + h) : R(b - h, lo, b + h, hi), landing);
    }
    if (landing !== VOID || lay.rooms[at(.6)]?.type !== 'elevator') continue;
    for (const t of [-1, 1]) {
      const id = at(.28, t * (w.w / 2 - .12)), hall = lay.rooms[id];
      if (!hall || hall.dead || !isHall(hall.type) || lay.units[hall.unit]?.kind !== 'common') continue;
      const h = w.w / 2 + .06;
      M.paint(w.side < 2 ? R(u - .8, v - h, u + .8, v + h) : R(u - h, v - .8, u + h, v + .8), id, VOID);
      break;
    }
  }
  for (const d of lay.doors) {
    if (d.role !== 'core') continue;
    const a = lay.rooms[d.a], b = lay.rooms[d.b];
    const room = a?.type === 'elevator' ? a : b?.type === 'elevator' ? b : undefined;
    if (!room || room.dead) continue;
    const r = L.cores[room.core].r, hall = room === a ? b : a;
    const mid = d.ax ? (r.u0 + r.u1) / 2 : (r.v0 + r.v1) / 2;
    const sign = room === a ? 1 : -1, half = .58;
    if (d.kind === 'elevator' && Math.abs(d.c - mid) < .11) {
      const front = d.pos + sign * .82;
      const side = d.pos + sign * .58;
      const free = (u: number, v: number) => (d.ax ? M.idAt(u, v) : M.idAt(v, u)) === hall.id;
      if (!free(mid, front) || !free(mid - .36, side) || !free(mid + .36, side))
        deepenLiftHall(lay, d, hall.id, sign, mid);
      continue;
    }
    const rect = (width: number, depth: number) => {
      const end = d.pos + sign * depth, lo = Math.min(d.pos, end), hi = Math.max(d.pos, end);
      return d.ax ? R(mid - width, lo, mid + width, hi) : R(lo, mid - width, hi, mid + width);
    };
    const clear = rect(.39, .78);
    if (M.areaIn(clear, hall.id) >= rarea(clear) - 1e-8) {
      // A repaired opening can sit in a short, blind spur, with
      // unassigned space between it and the rest of the same hall.
      if (isHall(hall.type)) for (const dir of [-1, 1]) {
        const x = mid + dir * .68, z = d.pos + sign * .18;
        if ((d.ax ? M.idAt(x, z) : M.idAt(z, x)) !== VOID) continue;
        const u = mid + dir * 1.45, v = d.pos + sign * .8;
        const left = Math.min(mid, u), right = Math.max(mid, u);
        const lo = Math.min(d.pos, v), hi = Math.max(d.pos, v);
        const side = d.ax ? R(left, lo, right, hi) : R(lo, left, hi, right);
        if ((d.ax ? M.idAt(u, v) : M.idAt(v, u)) === hall.id &&
            M.areaIn(side, hall.id) + M.areaIn(side, VOID) >= rarea(side) - .0001)
          M.paint(side, hall.id, VOID);
      }
      continue;
    }

    // A door in the adjoining partition must move with that partition.
    // Never paint over it, or close a door across the end of the recess.
    const move = new Map<Door, number>();
    let depth = 1.02, limit = 1.85;
    for (const q of lay.doors) {
      if (q === d) continue;
      if (q.ax === d.ax) {
        const at = (q.pos - d.pos) * sign;
        if (at > .01 && Math.abs(q.c - mid) < half + q.w / 2 + .05) limit = Math.min(limit, at - .05);
        continue;
      }
      if (Math.abs(q.pos - mid) >= half) continue;
      const at = (q.c - d.pos) * sign;
      if (at + q.w / 2 < .01 || at - q.w / 2 > 1.04) continue;
      if (at - q.w / 2 > .84) {
        limit = Math.min(limit, at - q.w / 2 - .035);
        continue;
      }
      if (q.role === 'core' || q.a !== hall.id && q.b !== hall.id) { limit = 0; break; }
      depth = Math.max(depth, at + q.w / 2 + .09);
      move.set(q, mid + (q.a === hall.id ? half : -half));
    }
    if (limit < depth && (move.size || limit < .76)) continue;
    const pad = rect(half, Math.min(limit, depth));
    const next = M.clone(), changed = new Set<number>();
    next.paint(pad, hall.id, id => {
      if (id === VOID) return true;
      if (id === room.id) return true;
      if (id === hall.id || id < 0 || lay.rooms[id].fixed || lay.rooms[id].core >= 0) return false;
      changed.add(id);
      return true;
    });
    if (next.areaIn(clear, hall.id) < rarea(clear) - .001) continue;
    if ([...changed].some(n => next.areaOf(n) < Math.max(2, .8 * M.areaOf(n)))) continue;
    if ([...move].some(([q, pos]) => !next.borders(q.a, q.b).some(b => b.ax === q.ax &&
      Math.abs(b.pos - pos) < .01 && b.from <= q.c - q.w / 2 && b.to >= q.c + q.w / 2))) continue;
    // Leave a body-width approach to a parallel bedroom door. When
    // the return ends at its jamb the door can slide along the same
    // wall, but never across a corner or into another opening.
    const shift = new Map<Door, number>();
    let blocked = false;
    for (const q of lay.doors) {
      if (q.ax !== d.ax || !changed.has(sign > 0 ? q.a : q.b)) continue;
      const at = (q.pos - d.pos) * sign;
      if (at < .01 || at > depth + .7 || Math.abs(q.c - mid) >= half + q.w / 2 + .05) continue;
      const c = mid + (q.c < mid ? -1 : 1) * (half + q.w / 2 + .14);
      if (q.role === 'core' || !next.borders(q.a, q.b).some(b => b.ax === q.ax &&
          Math.abs(b.pos - q.pos) < .01 && b.from + .04 <= c - q.w / 2 && b.to - .04 >= c + q.w / 2) ||
          lay.doors.some(t => t !== q && t.ax === q.ax && Math.abs(t.pos - q.pos) < .1 &&
            Math.abs((shift.get(t) ?? t.c) - c) < (q.w + t.w) / 2 + .1)) { blocked = true; break; }
      shift.set(q, c);
    }
    if (blocked) continue;
    M.restore(next);
    for (const [q, pos] of move) q.pos = pos;
    for (const [q, c] of shift) q.c = c;
  }
}

/** When flats meet the bank of lifts, the remaining strip of hall
 * can be thinner than the two wall linings. Widen the whole passage
 * to the nearest open space, including neighbouring landing doors. */
function deepenLiftHall(lay: Lay, d: Door, id: number, sign: number, mid: number) {
  const M = lay.M, axis = d.ax ? M.us : M.vs;
  const at = (x: number, z: number) => {
    const y = d.pos + sign * z;
    return d.ax ? M.idAt(x, y) : M.idAt(y, x);
  };
  const end = (dir: number) => {
    let x = mid, clear = 0;
    for (let j = dir > 0 ? 0 : axis.length - 1; j >= 0 && j < axis.length; j += dir) {
      const dx = (axis[j] - x) * dir;
      if (dx <= 1e-5) continue;
      const u = (x + axis[j]) / 2;
      if (at(u, .02) !== id) break;
      if (at(u, .96) === id && at(u, .48) === id || at(u, -.82) === id && at(u, -.04) === id) {
        if (dx + clear >= .96) return x + dir * (.96 - clear);
        clear += dx;
      } else clear = 0;
      x = axis[j];
    }
    return x;
  };
  const a = end(-1), b = end(1);
  if (mid - a < .4 || b - mid < .4) return;
  for (const depth of [1, .9, .82]) {
    const y = d.pos + sign * depth, lo = Math.min(y, d.pos), hi = Math.max(y, d.pos);
    const pad = d.ax ? R(a, lo, b, hi) : R(lo, a, hi, b);
    const next = M.clone(), changed = new Set<number>();
    next.paint(pad, id, n => {
      if (n < 0 || n === id || lay.rooms[n].fixed || lay.rooms[n].core >= 0) return false;
      changed.add(n);
      return true;
    });
    if (!changed.size || next.areaIn(pad, id) < rarea(pad) - .003) continue;
    // Leave a usable shower at the end of a short bathroom. Where
    // possible give it a little space back along the same partition
    // without crossing another room or narrowing the passage.
    let fits = true;
    for (const n of changed) {
      if (lay.rooms[n].type !== 'bath' || next.areaOf(n) >= 2.6) continue;
      const r = next.bounds(n);
      if (Math.min(r.u1 - r.u0, r.v1 - r.v0) < .86) { fits = false; break; }
      const ends = d.ax
        ? [R(r.u0 - .5, r.v0, r.u0, r.v1), R(r.u1, r.v0, r.u1 + .5, r.v1)]
        : [R(r.u0, r.v0 - .5, r.u1, r.v0), R(r.u0, r.v1, r.u1, r.v1 + .5)];
      const side = ends.find(t => !overlaps(t, pad) && next.areaIn(t, id) >= rarea(t) - .0001);
      if (side) next.paint(side, n, id);
    }
    if (!fits || next.parts(id).length > M.parts(id).length) continue;
    if ([...changed].some(n => next.areaOf(n) < Math.max(2, .55 * M.areaOf(n)) ||
      next.parts(n).length > M.parts(n).length)) continue;
    if (lay.doors.some(q => (changed.has(q.a) || changed.has(q.b)) && !next.borders(q.a, q.b).some(e =>
      e.ax === q.ax && Math.abs(e.pos - q.pos) < .01 && e.from <= q.c - q.w / 2 && e.to >= q.c + q.w / 2))) continue;
    M.restore(next);
    return;
  }
}
