// ctx.nav – streets, sidewalks, traffic signals, places. Contract: docs/runtime/traffic.md §1
import type { Ctx, System, V3Like, Entity } from '../../core/types'; import { loadGBin, loadJSON } from '../../core/gbin';
import { canShareGraph, graphFile } from './files';
import { RoadGraph, LanePoint, LF, RC, type Near } from './graph'; import { Router, ROUTE_CAR, ROUTE_WILD, type LaneRoute, type RouteStep, type Goal } from './route'; import { PedGraph, type Walk, type EdgePoint } from './ped'; import { Signals, S_GREEN, S_AMBER, S_RED, W_WALK, W_FLASH, W_STOP, HEAD_NAME } from './signals'; import { Spots, ParkingMap, type Spot } from './spots';
export interface LaneHit { id: number; road: number; s: number; lat: number; dist: number; pos: number[]; yaw: number; name: string; cls: string; width: number; speed: number; lanes: number; left: number; right: number }
export interface RoadRoute { pts: number[][]; length: number; time: number; steps: RouteStep[]; lanes: LaneRoute }
export interface BusLine { id: string; name: string; kind: 'bus' | 'combi' | 'brt'; color: string; headway: number; loop: boolean; length: number; roads: number[]; stops: [number, number][] }
export interface BusStop { id: number; name: string; street: string; pos: number[]; yaw: number; lane: number; s: number; road: number; kind: string; shelter: boolean; lines: string[] }

export class Nav {
  graph: RoadGraph = null!; router: Router = null!; ped: PedGraph = null!; signals: Signals = null!; parking: ParkingMap = null!; private places: Spots = null!; lines: BusLine[] = []; stops: BusStop[] = []; ready: Promise<void>; ok = false; private go!: () => void; private P = new LanePoint();
  private last: { goal: number[]; r: RoadRoute; cum: Float32Array; at: number } | null = null; private lastWalk: { a: number[]; b: number[]; w: Walk } | null = null; stats = { routes: 0, ms: 0, worst: 0 };
  constructor(private ctx: Ctx) { this.ready = new Promise(r => this.go = r); ctx.events?.on?.('blackout' as any, ((e: any) => { if (e?.pos) this.power(e.pos, e.r ?? 150, e.on === false ? 0 : 1); }) as any); }
  async load() {
    const [roads, sig, ped, park, routes] = await Promise.all([graphFile('roads', 5), loadJSON('data/net/signals.json', 5), graphFile('ped', 4), loadGBin('data/net/parking.gbin', 4), loadJSON('data/net/routes.json', 4)]); const pause = () => new Promise(r => setTimeout(r, 0));
    if (canShareGraph && this.ctx.jobs?.broadcast) {
      // Post before the first route jobs so those can use the same data.
      void this.ctx.jobs.broadcast('nav.files', { roads, ped }).catch(e => console.warn('[nav] using local graphs', e));
    }
    this.graph = new RoadGraph(roads); await pause(); this.router = new Router(this.graph); this.ped = new PedGraph(ped); await pause(); this.places = new Spots(this.ped); this.parking = new ParkingMap(park); this.lines = routes.lines; this.stops = routes.stops; this.signals = new Signals(sig); this.signals.onHead = (id, s) => this.ctx.world?.signal?.(id, HEAD_NAME[s]); this.ok = true; this.go();
    this.ctx.jobs?.run('nav.pedalt', { k: 6 }).then((m: any) => { this.ped.altK = m.k; this.ped.alt = m.table; }).catch(() => { });
    this.ctx.jobs?.run('nav.alt', { k: 8 }).then((m: any) => { this.router.altK = m.k; this.router.alt = m.table; }).catch(e => console.warn('[nav] no landmarks, plain search is used', e?.message));
  }
  // ---------------------------------------------------------------- streets
  private hit(n: Near | null): LaneHit | null { if (!n) return null; const g = this.graph, r = g.road[n.l]; return { id: n.l, road: r, s: n.s, lat: n.lat, dist: n.d, pos: [n.x, n.y, n.z], yaw: Math.atan2(n.tx, n.tz), name: g.street(n.l), cls: g.classes[g.cls[n.l]], width: g.w[n.l], speed: g.v[n.l], lanes: r >= 0 ? g.rn[r] : 1, left: g.left[n.l], right: g.right[n.l] }; }
  lane(p: V3Like, yaw?: number): LaneHit | null { if (!this.ok) return null; const y = p[1] ? p[1] : undefined; return this.hit(this.graph.nearest(p[0], p[2], { yaw, y, r: 40 }) ?? this.graph.nearest(p[0], p[2], { yaw, y, r: 260 })); }
  pose(l: number, s: number, lat = 0) { const p = this.graph.point(l, s, this.P, lat); return { pos: [p.x, p.y, p.z], yaw: Math.atan2(p.tx, p.tz) }; }
  streetAt(p: V3Like): string { if (!this.ok) return ''; const n = this.graph.nearest(p[0], p[2], { r: 45, ok: l => this.graph.name[l] > 0 }); return n ? this.graph.street(n.l) : ''; }
  /** lanes near a point as route start / goal, both directions; metres of detour become seconds */
  ends(p: V3Like, yaw?: number, wide = 0): Goal[] {
    const g = this.graph, y = p[1] ? p[1] : undefined, n = g.nearest(p[0], p[2], { y, r: 60, ok: l => !(g.flags[l] & (LF.bus | LF.edge)) }) ?? g.nearest(p[0], p[2], { r: 400, ok: l => !(g.flags[l] & (LF.bus | LF.edge)) }); if (!n) return []; const out: Goal[] = [], seen = new Set<number>(); const fx = yaw === undefined ? 0 : Math.sin(yaw), fz = yaw === undefined ? 0 : Math.cos(yaw);
    for (const l of g.around(p[0], p[2], n.d + 14 + wide)) { if (g.kind[l] === 1 || g.flags[l] & (LF.bus | LF.edge)) continue; const q = g.project(l, p[0], p[2]); if (q.d > n.d + 12 + wide || (y !== undefined && Math.abs(q.y - y) > 4 && Math.abs(q.y - n.y) > 4)) continue; if (seen.has(l)) continue; seen.add(l); out.push({ l, s: q.s, c: (q.d - n.d) * .7 + (yaw === undefined ? 0 : (1 - (q.tx * fx + q.tz * fz)) * 9) }); } if (!out.length) out.push({ l: n.l, s: n.s }); return out;
  }
  route(a: V3Like, b: V3Like, o: { yaw?: number; bus?: boolean } = {}): RoadRoute | null {
    if (!this.ok) return null; const L = this.last; if (L && Math.hypot(L.goal[0] - b[0], L.goal[2] - b[2]) < 4) { // still on the known route → cut off what lies behind
      const P = L.r.pts; let bi = -1, bd = 14 * 14; for (let i = Math.max(0, L.at - 4); i < Math.min(P.length - 1, L.at + 60); i++) { const dx = P[i + 1][0] - P[i][0], dz = P[i + 1][2] - P[i][2], q = dx * dx + dz * dz || 1e-6; let t = ((a[0] - P[i][0]) * dx + (a[2] - P[i][2]) * dz) / q; t = t < 0 ? 0 : t > 1 ? 1 : t; const d = (P[i][0] + dx * t - a[0]) ** 2 + (P[i][2] + dz * t - a[2]) ** 2; if (d < bd - .01) { bd = d; bi = i; } } let yawOk = true; if (bi >= 0 && o.yaw !== undefined) { const dx = P[bi + 1][0] - P[bi][0], dz = P[bi + 1][2] - P[bi][2]; yawOk = dx * Math.sin(o.yaw) + dz * Math.cos(o.yaw) > -.3 * Math.hypot(dx, dz); }
      if (bi >= 0 && yawOk) { L.at = bi; const pts = [[a[0], P[bi][1], a[2]], ...P.slice(bi + 1)]; const done = L.cum[bi] + Math.hypot(P[bi][0] - a[0], P[bi][2] - a[2]), left = Math.max(0, L.r.length - done); const steps: RouteStep[] = []; let c = 0; for (const s of L.r.steps) { c += s.dist; if (c > done - 3) steps.push(steps.length ? s : { ...s, dist: Math.max(0, c - done) }); } return { pts, length: left, time: L.r.time * left / Math.max(1, L.r.length), steps, lanes: L.r.lanes }; } }
    const t0 = performance.now(), st = this.ends(a, o.yaw), go = this.ends(b, undefined, 4); if (!st.length || !go.length) return null; const r = this.router.find(st[0].l, st[0].s, go, { start: st, mode: o.bus ? ROUTE_WILD : ROUTE_CAR }); const ms = performance.now() - t0; this.stats.routes++; this.stats.ms += (ms - this.stats.ms) * .1; this.stats.worst = Math.max(this.stats.worst, ms); if (!r) return null;
    const pts = this.router.polyline(r), cum = new Float32Array(pts.length); for (let i = 1; i < pts.length; i++) cum[i] = cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][2] - pts[i - 1][2]); const res: RoadRoute = { pts, length: r.length, time: r.time, steps: this.router.steps(r), lanes: r }; this.last = { goal: [b[0], b[1], b[2]], r: res, cum, at: 0 }; return res;
  }
  roadRoute(a: V3Like, b: V3Like, o?: { yaw?: number }): number[][] | null { return this.route(a, b, o)?.pts ?? null; }
  /** road blocks: lanes nobody may route through */
  close(lanes: Iterable<number>, on = true) { for (const l of lanes) if (on) this.router.closed.add(l); else this.router.closed.delete(l); this.last = null; }
  // ---------------------------------------------------------------- walking
  /** street door of the building around p, or null when p is outside */
  door(p: V3Like): number[] | null { const b: any = this.ctx.buildings?.at?.(p[0], p[2]); if (!b) return null; const q = b.poly, d = b.door; if (!q || !d) return null; const i = d[0] % q.length, a = q[i], c = q[(i + 1) % q.length], t = d[1]; const x = a[0] + (c[0] - a[0]) * t, z = a[1] + (c[1] - a[1]) * t; return [x, this.ctx.world?.groundY(x, z) ?? p[1], z]; }
  walk(a: V3Like, b: V3Like, o?: { avoidStairs?: boolean; bike?: boolean }): Walk | null {
    if (!this.ok) return null; const W = this.lastWalk; if (W && Math.hypot(W.a[0] - a[0], W.a[2] - a[2]) < .3 && Math.hypot(W.b[0] - b[0], W.b[2] - b[2]) < .3) return W.w; const da = this.door(a), db = this.door(b); const A = da ?? a, B = db ?? b; const find = (p: V3Like): EdgePoint | null => this.ped.nearest(p[0], p[2], 40, undefined, p[1] || undefined) ?? this.ped.nearest(p[0], p[2], 300); const s = find(A), t = find(B); if (!s || !t) return null; const straight = Math.hypot(A[0] - B[0], A[2] - B[2]); if (straight < 6 && !da && !db) { return { pts: [[...a] as number[], [...b] as number[]], length: straight, time: straight / 1.35, legs: [{ type: 'path', i0: 0, i1: 1 }], edges: [], dir: [] }; }
    const w = this.ped.find(s, t, o); if (!w) return null; const pre: number[][] = [], post: number[][] = []; if (da) pre.push([...a] as number[], da); else if (s.d > .4) pre.push([...a] as number[]); if (db) post.push(db, [...b] as number[]); else if (t.d > .4) post.push([...b] as number[]); if (pre.length || post.length) { const k = pre.length; for (const l of w.legs) { l.i0 += k; l.i1 += k; } w.pts = [...pre, ...w.pts, ...post]; for (let i = 1; i < w.pts.length; i++) if (i <= k || i >= w.pts.length - post.length) w.length += Math.hypot(w.pts[i][0] - w.pts[i - 1][0], w.pts[i][2] - w.pts[i - 1][2]); if (w.legs.length) { w.legs[0].i0 = 0; w.legs[w.legs.length - 1].i1 = w.pts.length - 1; } }
    this.lastWalk = { a: [a[0], a[1], a[2]], b: [b[0], b[1], b[2]], w }; return w;
  }
  walkRoute(a: V3Like, b: V3Like, o?: any): number[][] | null { return this.walk(a, b, o)?.pts ?? null; }
  // ---------------------------------------------------------------- signals
  crossingState(e: number): { walk: 'walk' | 'flash' | 'stop' | 'none'; left: number } { if (!this.ok || !(e >= 0) || this.ped.sig[e] < 0) return { walk: 'none', left: Infinity }; const j = this.ped.sig[e], g = this.ped.pg[e], s = this.signals.ped(j, g); return { walk: s === W_WALK ? 'walk' : s === W_FLASH ? 'flash' : s === W_STOP ? 'stop' : 'none', left: this.signals.pedLeft(j, g) }; }
  signalState(k: number): any { if (!this.ok) return null; const S = this.signals, j = S.J[k]; if (!j) return null; const L = (s: number) => s === S_GREEN ? 'G' : s === S_AMBER ? 'A' : s === S_RED ? 'R' : 'O'; return { id: k, name: j.name, pos: j.pos, groups: j.groups.map((_, g) => L(S.group(k, g))), left: j.groups.map((_, g) => S.left(k, g)), ped: j.ped.map((_, g) => { const s = S.ped(k, g); return s === W_WALK ? 'walk' : s === W_FLASH ? 'flash' : s === W_STOP ? 'stop' : 'none'; }), out: S.out[k] > 0 }; }
  /** power cut: every signal within r goes dark (mode 1) or flashes amber (2); 0 = running again */
  power(p: V3Like, r: number, mode: 0 | 1 | 2) { if (!this.ok) return; this.signals.J.forEach((j, k) => { if (Math.hypot(j.pos[0] - p[0], j.pos[2] - p[2]) < r) this.signals.setOut(k, mode); }); }
  // ---------------------------------------------------------------- places
  spot(type: string, p: V3Like, r: number, o?: { by?: any }): Spot | null { if (!this.ok) return null; if (type === 'parking') { const T: any = this.ctx.traffic?.parking; const s = T?.near?.(p, r, true)?.[0] ?? null; if (s && o?.by !== undefined) s.reserve(o.by); return s; } return this.places.find(type, p[0], p[2], r, o?.by); }
  spots(type: string, p: V3Like, r: number): Spot[] { if (!this.ok) return []; if (type === 'parking') return this.ctx.traffic?.parking?.near?.(p, r) ?? []; return this.places.near(type, p[0], p[2], r); }
}

export default (ctx: Ctx): System => {
  const nav = new Nav(ctx); (ctx as any).nav = nav; return { name: 'nav', async init() { await nav.load(); }, fixedUpdate(dt) { if (nav.ok) nav.signals.step(dt); } };
};
