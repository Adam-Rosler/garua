import type { Ctx } from '../core/types'; import type { GameClock, L } from './types'; import { T } from './util';
const DAYS: L[] = [T('lunes', 'Monday'), T('martes', 'Tuesday'), T('miércoles', 'Wednesday'), T('jueves', 'Thursday'), T('viernes', 'Friday'), T('sábado', 'Saturday'), T('domingo', 'Sunday')];
/** Friday 10 April 2026: the last warm days, the mist is on its way */
export const START_DAY = 100, START_HOUR = 4 + 40 / 60;
export class Clock implements GameClock {
  constructor(private ctx: Ctx) { }
  private get abs() { return this.ctx.env.hours ?? ((this.ctx.env.day - 1) * 24 + this.ctx.env.tod); }
  get minutes() { return (this.abs - (START_DAY - 1) * 24) * 60; }
  get day() { return Math.floor(this.minutes / 1440); }
  get hour() { return this.ctx.env.tod; }
  /** 1 January 2026 is a Thursday */ get weekday() { return (((3 + Math.floor(this.abs / 24)) % 7) + 7) % 7; }
  get night() { const h = this.hour; return h >= 18.6 || h < 6; }
  weekdayName(): L { return DAYS[this.weekday]; }
  hhmm(h = this.hour) { const m = Math.floor(((h % 24) + 24) % 24 * 60 + 1e-6); return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; }
  label(): L { const d = DAYS[this.weekday], t = this.hhmm(); return T(`${d.es[0].toUpperCase()}${d.es.slice(1)} ${t}`, `${d.en} ${t}`); }
  /** is hour h inside [a, b), also across midnight */
  within(a: number, b: number, h = this.hour) { return a <= b ? h >= a && h < b : h >= a || h < b; }
  /** move time forward (never back) to the next occurrence of hour h */
  advanceTo(h: number) { const e = this.ctx.env; if (h < e.tod - 1e-3) { if (e.setDate) e.setDate(e.day + 1); else e.day++; } e.setTime(h); }
  /** minutes from now until hour h */ until(h: number) { return ((h - this.hour + 24) % 24) * 60; }
}
