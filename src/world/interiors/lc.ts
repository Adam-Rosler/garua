// Level context: a storey of a Plan expressed in the building frame, with the net (inner) floor polygon and everything a layout has to respect.
import type { Plan, Level, Opening, Core } from '../plan.types';
import { type P2, type Rect, type Loop, R, insetRing, bridge, area, bboxOf, segIn, pointIn, grow } from './geo';
import { hash32 } from '../../core/rng';
/** yaw frame: U = (cos r, -sin r), V = (sin r, cos r) in (x,z). A model with yaw f in this frame has world yaw r + f. */
export interface Frame { r: number; c: number; s: number }
export const frameOf = (r: number): Frame => ({ r, c: Math.cos(r), s: Math.sin(r) });
export const toUV = (f: Frame, x: number, z: number): P2 => [x * f.c - z * f.s, x * f.s + z * f.c];
export const toXZ = (f: Frame, u: number, v: number): P2 => [u * f.c + v * f.s, -u * f.s + v * f.c];
export type Side = 0 | 1 | 2 | 3; /** 0 = -u, 1 = +u, 2 = -v, 3 = +v */
export interface FWall { i: number; a: P2; b: P2; /** inner face end points for s = 0..len */ ia: P2; ib: P2; d: P2; /** inward normal */ n: P2; len: number; t: number; cls: string; side: Side; covered: number }
export type WinKind = 'window' | 'door' | 'shop' | 'garage' | 'balcony' | 'passage' | 'vent';
export interface Win { id: number; o: Opening; wall: number; kind: WinKind; a: P2; b: P2; mid: P2; /** inward */ n: P2; w: number; side: Side; y0: number; y1: number; main: boolean; shop: number; /** empty premises: the roller shutter never goes up */ shut?: boolean; /** a partition may come this close to the edge of the opening; negative = it may meet the mullion */ pad: number; /** slice of a wider opening (curtain wall pane): s range on the wall */ s0: number; s1: number; /** window onto a light well: room id of the well while planning, afterwards index in Layout.rooms */ well?: number; /** interior wall that holds a light-well window */ iw?: number }
export interface CoreR { c: Core; r: Rect; /** side of the core rectangle where its door is */ door: Side; kind: Core['kind'] }
/** A very thin lip at the facade can extend the room's bounding box
 * through a neighbouring wall. For an irregular stairwell use the actual
 * rectangular shaft, allowing for the 20 cm partition between rooms. */
export function stairBounds(shaft: Rect, room: { bb: Rect; area: number }, aligned = false): Rect {
  const b = room.bb;
  // A stair room may pick up a strip of corridor on only one storey.
  // Keep stacked landings and winders on the same shaft in repaired plans.
  if (!aligned && room.area >= .94 * (b.u1 - b.u0) * (b.v1 - b.v0)) return b;
  const fit = R(Math.max(b.u0, shaft.u0 + .1), Math.max(b.v0, shaft.v0 + .1),
    Math.min(b.u1, shaft.u1 - .1), Math.min(b.v1, shaft.v1 - .1));
  return fit.u1 - fit.u0 >= .65 && fit.v1 - fit.v0 >= .65 ? fit : b;
}
export interface LC { plan: Plan; lv: Level; li: number; f: Frame; D: Loop; bb: Rect; area: number; walls: FWall[]; wins: Win[]; cores: CoreR[]; seed: number; /** clear height under the slab */ clear: number; low: boolean; high: boolean }
const wk = (o: Opening): WinKind => o.type === 'shopfront' ? (o.door ? 'door' : 'shop') : o.type === 'balcony_door' || o.style === 'patio_slide' ? 'balcony' : o.type;
const sideOf = (nx: number, ny: number): Side => Math.abs(nx) > Math.abs(ny) ? (nx > 0 ? 1 : 0) : (ny > 0 ? 3 : 2);
/** building frame: aligned with the cores, else with the entrance wall, else with the longest wall */
export function planFrame(p: Plan): Frame { const c = p.cores.find(c => c.kind === 'stairs' && !c.exterior) ?? p.cores.find(c => !c.exterior) ?? p.cores[0]; if (c) return frameOf(c.yaw); const l = p.levels[Math.max(0, Math.min(p.levels.length - 1, p.entry?.level ?? 0))]; let w = l?.walls[p.entry?.wall ?? 0]; if (!w) w = [...(l?.walls ?? [])].sort((a, b) => b.len - a.len)[0]; if (!w) return frameOf(0); return frameOf(Math.atan2(-w.n[0], -w.n[1])); }
export function levelContext(p: Plan, li: number, f = planFrame(p)): LC | null {
  const lv = p.levels[li]; if (!lv || !lv.rings.length) return null; const walls: FWall[] = lv.walls.map((w, i) => { const a = toUV(f, w.a[0], w.a[1]), b = toUV(f, w.b[0], w.b[1]), n0 = toUV(f, w.n[0], w.n[1]); const L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; const d: P2 = [(b[0] - a[0]) / L, (b[1] - a[1]) / L]; const t = Math.max(.06, w.thick || .2); return { i, a, b, ia: [a[0] - n0[0] * t, a[1] - n0[1] * t], ib: [b[0] - n0[0] * t, b[1] - n0[1] * t], d, n: [-n0[0], -n0[1]], len: L, t, cls: w.cls, side: sideOf(n0[0], n0[1]), covered: w.covered ?? 0 }; });
  const loops: Loop[] = []; const nr = lv.rings.length; for (let r = 0; r < nr; r++) { let E = walls.filter((_, i) => lv.walls[i].ring === r).map(w => ({ p: w.a, d: w.d, n: [-w.n[0], -w.n[1]] as P2, t: w.t, tag: w.i })); if (E.length < 3) continue; const sg0 = Math.sign(area(E.map(e => e.p))) || 1;
    const shafts = !r && p.rec.routeCore?.[p.id] >= 800 ? p.cores
      .filter(c => c.kind === 'stairs' && c.from <= li && c.to >= li)
      .map(c => toUV(f, c.x, c.z)) : undefined;
    let L = insetRing(E, sg0, shafts);
    if (!L && r === 0) L = insetRing(E.map(e => ({ ...e, t: Math.min(e.t, .08) })), sg0, shafts);
    if (!L) { if (r === 0) return null; continue; } const want = r === 0 ? 1 : -1; if (Math.sign(area(L.pts)) !== want) { const n = L.pts.length; L = { pts: L.pts.slice().reverse(), tag: L.pts.map((_, i) => L!.tag[(2 * n - 2 - i) % n]) }; } loops.push(L); }
  if (!loops.length) return null; const D = loops.length > 1 ? bridge(loops[0], loops.slice(1)) : loops[0]; const A = area(D.pts); if (A < 2) return null;
  const wins: Win[] = []; for (const w of lv.walls.entries()) { const W = walls[w[0]]; for (const o of w[1].openings) { const n = o.style === 'curtain' ? Math.max(1, o.panes[0]) : 1; for (let k = 0; k < n; k++) { const s0 = o.s0 + (o.s1 - o.s0) * k / n, s1 = o.s0 + (o.s1 - o.s0) * (k + 1) / n; const a: P2 = [W.ia[0] + W.d[0] * s0, W.ia[1] + W.d[1] * s0], b: P2 = [W.ia[0] + W.d[0] * s1, W.ia[1] + W.d[1] * s1]; wins.push({ id: o.id, o, wall: W.i, kind: wk(o), a, b, mid: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], n: W.n, w: s1 - s0, side: W.side, y0: o.y0, y1: o.y1, main: !!o.door?.main, shop: o.shop ?? -1, shut: o.shop !== undefined && p.rec?.shops?.[o.shop]?.cat === 'vacant', pad: n > 1 ? -.08 : .07, s0, s1 }); } } }
  const cores: CoreR[] = []; for (const c of p.cores) { if (li < c.from || li > c.to || c.exterior) continue; const [u, v] = toUV(f, c.x, c.z); let k = Math.round((c.yaw - f.r) / (Math.PI / 2)); k = ((k % 4) + 4) % 4; const w = k % 2 ? c.d : c.w, d = k % 2 ? c.w : c.d; cores.push({ c, r: R(u - w / 2, v - d / 2, u + w / 2, v + d / 2), door: ([3, 1, 2, 0] as Side[])[k], kind: c.kind }); }
  // the plan rounds positions to millimetres: weld core edges that are meant to be the same line
  for (const [lo, hi] of [['u0', 'u1'], ['v0', 'v1']] as const) { const E = cores.flatMap(c => [{ r: c.r, k: lo as 'u0' | 'u1' | 'v0' | 'v1' }, { r: c.r, k: hi as 'u0' | 'u1' | 'v0' | 'v1' }]).sort((a, b) => a.r[a.k] - b.r[b.k]); let i = 0; while (i < E.length) { let j = i; const v = Math.round(E[i].r[E[i].k] * 200) / 200; while (j + 1 < E.length && E[j + 1].r[E[j + 1].k] - E[i].r[E[i].k] < .02) j++; for (let k = i; k <= j; k++) E[k].r[E[k].k] = v; i = j + 1; } }
  return { plan: p, lv, li, f, D, bb: grow(bboxOf(D.pts), 1), area: A, walls, wins, cores, seed: hash32(p.seed, 7919), clear: Math.max(2.1, lv.h - lv.slab), low: li === 0, high: li === p.levels.length - 1 };
}
/** does a wall strip on an axis line run into a window? from/to = extent along the line */
export function hitsWindow(L: LC, ax: 0 | 1, pos: number, from: number, to: number): Win | null { for (const w of L.wins) { if (w.kind === 'vent' && w.w < .3) continue; const lo = Math.min(w.a[ax], w.b[ax]) - w.pad, hi = Math.max(w.a[ax], w.b[ax]) + w.pad; if (pos <= lo || pos >= hi) continue; const o = (1 - ax) as 0 | 1; const k = Math.abs(w.b[ax] - w.a[ax]) > 1e-6 ? Math.max(0, Math.min(1, (pos - w.a[ax]) / (w.b[ax] - w.a[ax]))) : .5; const c = w.a[o] + (w.b[o] - w.a[o]) * k; if (c > from - .35 && c < to + .35) return w; } return null; }
/** middles of the piers between neighbouring windows of one side (narrow piers are easily missed by a raster) */
export function piers(ws: { a: number; b: number }[]): number[] { const w = ws.slice().sort((x, y) => x.a - y.a), o: number[] = []; for (let i = 0; i + 1 < w.length; i++) { const g = w[i + 1].a - w[i].b; if (g > -.05 && g < .8) o.push((w[i + 1].a + w[i].b) / 2); } return o; }
/** nearest position of a cut that stays clear of windows; null when nothing within maxShift works */
export function snapCut(L: LC, ax: 0 | 1, pos: number, from: number, to: number, maxShift = 1.2, lo = -1e9, hi = 1e9): number | null { if (!hitsWindow(L, ax, pos, from, to) && pos >= lo && pos <= hi) return pos; for (let d = .05; d <= maxShift; d += .05) for (const s of [1, -1]) { const q = pos + d * s; if (q < lo || q > hi) continue; if (!hitsWindow(L, ax, q, from, to)) return q; } return null; }
export const insideD = (L: LC, u: number, v: number) => pointIn(L.D.pts, u, v);
export const lineInD = (L: LC, a: P2, b: P2) => segIn(L.D.pts, a, b);
