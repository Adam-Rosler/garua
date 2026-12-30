// Where people drive to: ~46 destinations (streets that leave the map, busy spots inside) with a "seconds to go" field over all lanes each. Fields are made in a worker and may be re-made with measured travel times.
import { RoadGraph, LF, RC, LanePoint } from '../nav/graph'; import { Router, type Goal } from '../nav/route'; import { Rng } from '../../core/rng';
export interface Dest { id: number; kind: 'out' | 'in'; name: string; x: number; z: number; goals: Goal[]; weight: number }
/** deterministic list of destinations from the network itself */
export function destinations(g: RoadGraph): Dest[] {
  const out: Dest[] = [], P = new LanePoint(), rng = new Rng(4711); const W = [0, 0, .25, .2, 1, 2.6, 4.5, 6, 8, 0];
  // streets leaving the box, neighbours merged
  const ex: { x: number; z: number; l: number; w: number }[] = []; for (let l = 0; l < g.n; l++) if (g.kind[l] === 0 && g.flags[l] & LF.despawn && !(g.flags[l] & (LF.private | LF.bus)) && W[g.cls[l]] > 0) { g.point(l, g.len[l], P); ex.push({ x: P.x, z: P.z, l, w: W[g.cls[l]] }); } ex.sort((a, b) => b.w - a.w);
  for (const e of ex) { const d = out.find(q => Math.hypot(q.x - e.x, q.z - e.z) < 150); if (d) { d.goals.push({ l: e.l, s: g.len[e.l] }); d.weight += e.w; } else out.push({ id: 0, kind: 'out', name: g.street(e.l), x: e.x, z: e.z, goals: [{ l: e.l, s: g.len[e.l] }], weight: e.w }); } out.sort((a, b) => b.weight - a.weight); out.length = Math.min(out.length, 26);
  // busy places inside: spread evenly over the avenues of the district
  const c: { x: number; z: number; l: number }[] = []; for (let l = 0; l < g.n; l++) { if (g.kind[l] || g.idx[l] !== g.rn[g.road[l]] - 1 || g.cls[l] < RC.residential || g.cls[l] > RC.primary || g.flags[l] & (LF.private | LF.edge | LF.ring | LF.shared | LF.bridge | LF.tunnel) || g.len[l] < 40) continue; g.point(l, g.len[l] / 2, P); if (Math.abs(P.x) > 2100 || Math.abs(P.z) > 1900) continue; if (g.cls[l] === RC.residential && rng.next() > .12) continue; c.push({ x: P.x, z: P.z, l }); }
  let first = c[0], bd = 1e18; for (const q of c) { const d = (q.x + 60) ** 2 + (q.z - 60) ** 2; if (d < bd) { bd = d; first = q; } } const pick = [first]; while (pick.length < 20 && pick.length < c.length) { let b = c[0], m = -1; for (const q of c) { let d = 1e18; for (const p of pick) d = Math.min(d, (p.x - q.x) ** 2 + (p.z - q.z) ** 2); d *= 1 / (1 + ((q.x + 60) ** 2 + (q.z - 60) ** 2) / 2.2e6); if (d > m) { m = d; b = q; } } pick.push(b); }
  const sum = out.reduce((a, d) => a + d.weight, 0); for (const p of pick) out.push({ id: 0, kind: 'in', name: g.street(p.l), x: p.x, z: p.z, goals: [{ l: p.l, s: g.len[p.l] * .5 }], weight: sum * .62 / pick.length * (1.5 - Math.min(1, Math.hypot(p.x + 60, p.z - 60) / 2600)) }); out.forEach((d, i) => d.id = i); return out;
}
/** tenths of a second from each lane start to the destination (65535 = no way) */
export function fieldOf(R: Router, d: Dest, time?: Float32Array): Uint16Array { const f = R.toGoal(d.goals, 0, SCR ??= new Float32Array(R.g.n) as any, (time ?? R.t) as any), o = new Uint16Array(f.length); for (let i = 0; i < f.length; i++) o[i] = f[i] < 6500 ? f[i] * 10 : 65535; return o; }
let SCR: any = null;
/** vehicles per kilometre and lane, by road class: [rush hour, midday, late evening, dead of night] */
const DENS: number[][] = [[0, 0, 0, 0], [.8, .6, .3, .05], [3, 2.2, 1.1, .2], [3, 2.2, 1.1, .2], [11, 7.5, 3.6, .6], [20, 13.5, 6.5, 1.3], [25, 17, 9, 2.1], [27, 19, 11, 3], [28, 20, 12, 3.4], [0, 0, 0, 0]];
/** share of the hour in the four regimes, weekday / weekend */
export function dayCurve(h: number, weekend: boolean): number[] { const K = weekend ? [[0, .25, .75], [2, 0, .35], [5, 0, 0], [8, .3, 0], [11, .75, 0], [13, 1, .1], [18, 1, .15], [21, .7, .35], [24, .25, .75]] : [[0, .12, .4], [1.5, 0, .2], [4.5, 0, 0], [6, .45, 0], [7.5, 1, .9], [9.3, 1, .6], [11, 1, .1], [13.5, 1, .35], [16, 1, .2], [17.5, 1, .9], [19.8, 1, 1], [21.3, .75, .1], [23, .3, .35], [24, .12, .4]]; let i = 0; while (i < K.length - 2 && h >= K[i + 1][0]) i++; const a = K[i], b = K[i + 1], t = Math.min(1, Math.max(0, (h - a[0]) / (b[0] - a[0]))); const day = a[1] + (b[1] - a[1]) * t, ex = a[2] + (b[2] - a[2]) * t; return [day, ex]; }
export function density(cls: number, h: number, weekend: boolean): number { const D = DENS[cls], [day, ex] = dayCurve(h, weekend); // day 0 = dead, 1 = midday; ex = rush (day) or evening life (night)
  return day >= .5 ? D[1] + (D[0] - D[1]) * ex * (day - .5) * 2 + (D[2] - D[1]) * (1 - day) * .8 : D[3] + (D[2] - D[3]) * Math.min(1, day * 1.5 + ex * .35); }
