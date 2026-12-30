// Numbers of the encounters. Pure, so the balance can be tested without a city.
import { clamp } from '../../../core/math';

/** speed cap of somebody who flees on wheels: a good driver keeps up, a bad one is not left at once */
export const fleeSpeed = (d: number, wheels: boolean) => !wheels ? (d < 30 ? 9 : 7) : d < 14 ? 16 : d < 34 ? 13.5 : d < 70 ? 10.5 : 8.5;
/** nerves of the thieves 0..1; at 1 they throw the loot away */
export function pressure(p: number, d: number, mine: number, dt: number): number {
  const rate = d < 9 ? .19 : d < 17 ? .115 : d < 28 ? .02 : -.06;
  return clamp(p + (mine < 3 && rate > 0 ? 0 : rate) * dt, 0, 1);
}
/** seconds until the trace is lost */
export const lostAfter = (d: number, wheels: boolean) => d > (wheels ? 190 : 120) ? 5 : 1e9;
/** a thief on foot: fast when somebody is on his heels, but not for long */
export function footSpeed(d: number, t: number, breath = 15): number {
  const k = clamp((t - breath) / 14, 0, 1), v = d < 4 ? 5.5 : d < 10 ? 5.1 : d < 22 ? 4.5 : 3.6;
  return v + (2.3 - v) * k;
}
/** what a snatched wallet costs; never ruins anybody */
export const toll = (cash: number) => cash < 10 ? 0 : clamp(Math.round(cash * .15), 5, 80);
/** pending payments of one incident: paid back when it is abandoned, forgotten when the thief got away fairly */
export class Toll {
  private open: number; constructor(readonly amount: number, private pay: (n: number) => void) { this.open = amount; if (amount) pay(-amount); }
  back() { const n = this.open; this.open = 0; if (n) this.pay(n); return n; }
  gone() { const n = this.open; this.open = 0; return n; }
}
export const LIMITS = { gold: 95, silver: 140, bronze: 210 };
export const missionMedal = (sec: number) => sec <= LIMITS.gold ? 3 : sec <= LIMITS.silver ? 2 : sec <= LIMITS.bronze ? 1 : 0;

/** Broken window on the player's own stopped car: shared desktop & mobile thresholds. */
export const LUNA_MIN_CASH = 20;
export const LUNA_STAND_SPEED = .7;
export const LUNA_ABORT_SPEED = 1.6;
export const LUNA_WAIT_SECS = 2;
export const LUNA_CREEP_LIMIT = 14;
export const LUNA_CUE_DIST = 10;
export const LUNA_BREATH = 13;
export const canLunaOnMe = (hasCar: boolean, speed: number, cash: number, clearOfSchools: boolean, passengerCar = true) =>
  hasCar && passengerCar && Math.abs(speed) < LUNA_STAND_SPEED && cash >= LUNA_MIN_CASH && clearOfSchools;
