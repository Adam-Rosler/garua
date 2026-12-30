import type { Actor, Vehicle } from './types';

/** Break both ends without moving the rider. A delayed exit must never
 * clear the next occupant's seat or detach a rider in a different car. */
export function detachRider(a: Actor) {
  const s = a.seat;
  if (!s) return;
  const v = s.v;
  if (v.seats[s.i] === a) v.seats[s.i] = null;
  if (v.driver === a) v.driver = null;
  a.seat = null;
}

/** A mission can outlive an actor, including during a character switch.
 * The garage may also receive a cab from an older, interrupted stage. */
export function pruneRiders(v: Vehicle) {
  if (v.driver?.removed) v.driver = null;
  for (let i = 0; i < v.seats.length; i++) {
    const a = v.seats[i] as Actor | null;
    if (!a?.removed) continue;
    if (a.seat?.v === v) detachRider(a);
    v.seats[i] = null;
  }
}
