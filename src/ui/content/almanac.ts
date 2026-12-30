/** Calendar, sun, moon and tide in words. */
import { l, type L } from '../core/lang';
import { sunVector } from '../../world/env';
const M: [string, string, number][] = [['enero', 'January', 31], ['febrero', 'February', 28], ['marzo', 'March', 31], ['abril', 'April', 30], ['mayo', 'May', 31], ['junio', 'June', 30], ['julio', 'July', 31], ['agosto', 'August', 31], ['setiembre', 'September', 30], ['octubre', 'October', 31], ['noviembre', 'November', 30], ['diciembre', 'December', 31]];
const D: [string, string][] = [['lunes', 'Monday'], ['martes', 'Tuesday'], ['miércoles', 'Wednesday'], ['jueves', 'Thursday'], ['viernes', 'Friday'], ['sábado', 'Saturday'], ['domingo', 'Sunday']];
/** 1 January 2026 is a Thursday; game years have 365 days */
export const weekdayOf = (day: number, year = 2026) => (((year - 2026) * 365 + day - 1 + 3) % 7 + 7) % 7;
export function dayMonth(day: number): [number, number] { let d = day; for (let i = 0; i < 12; i++) { if (d <= M[i][2]) return [d, i]; d -= M[i][2]; } return [31, 11]; }
/** also for days before 1 January and after 31 December */
export function dateOf(day: number, year = 2026): L { const y = Math.floor((day - 1) / 365); day -= y * 365; const [d, m] = dayMonth(day), w = D[weekdayOf(day, year + y)]; return l(`${w[0]} ${d} de ${M[m][0]}`, `${w[1]} ${d} ${M[m][1]}`); }
export const dayShort = (day: number, year = 2026): L => { const w = D[weekdayOf(day, year)]; return l(w[0].slice(0, 3), w[1].slice(0, 3)); };
const memo = new Map<string, [number, number]>();
/** [sunrise, sunset] in local hours */
export function sunTimes(day: number, year = 2026): [number, number] { const k = day + '/' + year; let r = memo.get(k); if (r) return r; const o = [0, 0, 0], up = (t: number) => sunVector(day, t, o, year)[1] > -.0145; const find = (a: number, b: number) => { const s = up(a); for (let i = 0; i < 18; i++) { const m = (a + b) / 2; if (up(m) === s) a = m; else b = m; } return (a + b) / 2; }; r = [find(4, 9), find(15, 21)]; memo.set(k, r); return r; }
/** tide in metres around the mean, same constituents as env.apply() */
export const tideAt = (hours: number) => .24 * Math.cos(hours / 12.4206 * 2 * Math.PI) + .09 * Math.cos(hours / 23.93 * 2 * Math.PI + 1.1);
/** next high water: hours from now */
export function nextHigh(hours: number): number { let best = 0, b = -9; for (let i = 0; i < 13 * 12; i++) { const t = i / 12, a = tideAt(hours + t); if (a > tideAt(hours + t - .09) && a >= tideAt(hours + t + .09)) { return t; } if (a > b) { b = a; best = t; } } return best; }
export function moonName(age: number): L { const i = Math.floor((age / 29.53 * 8 + .5) % 8); return [l('Luna nueva', 'New moon'), l('Luna creciente', 'Waxing crescent'), l('Cuarto creciente', 'First quarter'), l('Casi llena', 'Waxing gibbous'), l('Luna llena', 'Full moon'), l('Empieza a menguar', 'Waning gibbous'), l('Cuarto menguante', 'Last quarter'), l('Luna menguante', 'Waning crescent')][i]; }
