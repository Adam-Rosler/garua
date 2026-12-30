// Lane-level route search on the road graph. A node is "at the start of road lane l"; an edge is an optional lane change inside the road plus one junction connector.
// Costs are seconds of normal driving incl. turn and control delays. Pure: used on the main thread (GPS, drive tasks), in the worker (landmarks, flow fields) and in tests.
import { RoadGraph, TURN, CTL, LF, RC, LanePoint } from './graph';

export const ROUTE_CAR = 0, ROUTE_BUS = 1, ROUTE_WILD = 2; // WILD: police/taxi-in-a-hurry, may use bus lanes
/** metres one comfortable lane change takes */
export const CHANGE_LEN = 24;
/** seconds for moving over by d lanes within `left` metres of lane l: short roads allow one squeezed change more, in a ring people change lanes all the time */
export function changeCost(d: number, left: number, ring: boolean) { if (!d) return 0; const room = ring ? 9 : left > CHANGE_LEN + 1 ? (left / CHANGE_LEN) | 0 : 0; return d <= room ? d * (ring ? 5 : 1.6) : d === room + 1 ? d * 1.6 + 7 : Infinity; }
export interface LaneRoute { /** road lanes and connectors in driving order; two consecutive road lanes = lane change */ lanes: number[]; time: number; length: number; s0: number; s1: number; goal: number }
export interface Goal { l: number; s: number; /** extra seconds */ c?: number }
export interface RouteStep { pos: number[]; turn: 'left' | 'right' | 'straight' | 'uturn' | 'roundabout' | 'arrive'; street: string; dist: number; /** exit number of a roundabout */ exit?: number }

const TURN_COST: number[] = []; TURN_COST[TURN.straight] = .6; TURN_COST[TURN.left] = 6; TURN_COST[TURN.right] = 2.5; TURN_COST[TURN.uturn] = 16; TURN_COST[TURN.slightLeft] = 1.5; TURN_COST[TURN.slightRight] = 1; TURN_COST[TURN.merge] = 1.5; TURN_COST[TURN.transition] = 0; TURN_COST[TURN.reverse] = 45;
const CTL_COST: number[] = []; CTL_COST[CTL.free] = 0; CTL_COST[CTL.signal] = 11; CTL_COST[CTL.stop] = 5; CTL_COST[CTL.yield] = 3; CTL_COST[CTL.right] = 3.5; CTL_COST[CTL.ring] = .5;
const CLASS_F = [2.2, 1.6, 1.18, 1.1, 1.05, 1, 1, 1, 1, 1];

/** binary heap of (key, node) without allocation */
class Heap { k: Float32Array; v: Int32Array; n = 0; constructor(c: number) { this.k = new Float32Array(c); this.v = new Int32Array(c); }
  push(k: number, v: number) { if (this.n === this.k.length) { const a = new Float32Array(this.n * 2), b = new Int32Array(this.n * 2); a.set(this.k); b.set(this.v); this.k = a; this.v = b; } let i = this.n++; const K = this.k, V = this.v; while (i > 0) { const p = (i - 1) >> 1; if (K[p] <= k) break; K[i] = K[p]; V[i] = V[p]; i = p; } K[i] = k; V[i] = v; }
  pop(): number { const K = this.k, V = this.v, r = V[0], n = --this.n; if (n > 0) { const k = K[n], v = V[n]; let i = 0; for (; ;) { let c = i * 2 + 1; if (c >= n) break; if (c + 1 < n && K[c + 1] < K[c]) c++; if (K[c] >= k) break; K[i] = K[c]; V[i] = V[c]; i = c; } K[i] = k; V[i] = v; } return r; }
}

export class Router {
  /** seconds along a road lane / through a connector incl. its delays; Infinity = closed */ readonly t: Float32Array;
  /** closed lanes (road blocks); indexed by lane */ closed: Set<number> = new Set();
  private G: Float32Array; private from: Int32Array; private came: Int32Array; private stamp: Uint32Array; private q = 0; private heap = new Heap(8192);
  /** landmark table: per lane 2·K floats = seconds lane → landmark k, seconds landmark k → lane */ alt: Float32Array | null = null; altK = 0;
  expanded = 0;
  constructor(readonly g: RoadGraph) {
    const n = g.n; this.t = new Float32Array(n); this.G = new Float32Array(n); this.from = new Int32Array(n); this.came = new Int32Array(n); this.stamp = new Uint32Array(n);
    for (let l = 0; l < n; l++) this.t[l] = this.baseTime(l);
  }
  baseTime(l: number): number {
    const g = this.g, f = g.flags[l]; if (g.kind[l] === 1) return g.len[l] / Math.max(2.2, Math.min(g.v[l], 12)) + (TURN_COST[g.turn[l]] ?? 2) + (CTL_COST[g.ctl[l]] ?? 0) * (g.turn[l] === TURN.right ? .7 : 1);
    let k = CLASS_F[g.cls[l]] ?? 1; if (f & LF.private) k = Math.max(k, 3); if (f & LF.aisle) k = 5; if (f & LF.shared) k *= 1.25; return g.len[l] / Math.max(2, g.v[l] * .86) * k;
  }
  allowed(l: number, mode: number) { const f = this.g.flags[l]; return mode !== ROUTE_CAR || !(f & LF.bus) || this.g.kind[l] === 1; }

  /** visits every (lane after connector) reachable from lane l */
  private relax(l: number, mode: number, fn: (c: number, m: number, w: number) => void) {
    const g = this.g, r = g.road[l]; if (r < 0) return; const n = g.rn[r], b = g.r0[r], ring = (g.flags[l] & LF.ring) !== 0;
    for (let k = b; k < b + n; k++) { const d = k > l ? k - l : l - k, cc = changeCost(d, g.len[l], ring); if (cc > 1e3 || (d && !this.allowed(k, mode))) continue; const w = this.t[l] + cc; for (let e = g.so[k]; e < g.so[k + 1]; e++) { const c = g.succ[e], m = g.succ[g.so[c]]; if (m === undefined) continue; fn(c, m, w + this.t[c]); } }
  }

  /** best route from lane l0 at arc length s0 to one of the goals (null = unreachable) */
  find(l0: number, s0: number, goals: Goal[], o: { mode?: number; max?: number; start?: Goal[] } = {}): LaneRoute | null {
    const g = this.g, mode = o.mode ?? ROUTE_CAR; const starts = o.start ?? [{ l: l0, s: s0 }]; const gl = goals.filter(x => g.kind[x.l] === 0); if (!gl.length) return null;
    const gm = new Map<number, Goal[]>(); for (const x of gl) { const r = g.road[x.l]; (gm.get(r) ?? gm.set(r, []).get(r)!).push(x); }
    const q = ++this.q, G = this.G, S = this.stamp, F = this.from, C = this.came, H = this.heap, T = this.t, road = g.road, rn = g.rn, r0 = g.r0, so = g.so, succ = g.succ, len = g.len, off = g.off, pt = g.pt, flags = g.flags; H.n = 0; let ex = 0;
    // lower bound of the remaining time: landmarks (valid for every lane of the goal roads) and the straight line at 26 m/s
    const A = this.alt, K2 = this.altK * 2, B = new Float64Array(K2); for (let k = 0; k < K2; k += 2) { let a = -1, b = Infinity; for (const x of gl) { const r = road[x.l]; for (let l = r0[r]; l < r0[r] + rn[r]; l++) { const u = A![l * K2 + k], v = A![l * K2 + k + 1]; if (!(u < 1e6)) a = Infinity; else if (u > a) a = u; if (v < b) b = v; } } B[k] = a; B[k + 1] = b; }
    let cx = 0, cz = 0, cr = 0; for (const x of gl) { const p = g.point(x.l, x.s, TP); cx += p.x / gl.length; cz += p.z / gl.length; } for (const x of gl) { const p = g.point(x.l, x.s, TP); cr = Math.max(cr, Math.hypot(p.x - cx, p.z - cz)); }
    const h = (l: number) => { const e = off[l] * 3, dx = pt[e] - cx, dz = pt[e + 2] - cz; let b = (Math.sqrt(dx * dx + dz * dz) - cr) / 26 - 3; for (let k = 0, o = l * K2; k < K2; k += 2) { const u = A![o + k] - B[k], v = B[k + 1] - A![o + k + 1]; if (u > b && u < 1e5) b = u; if (v > b && v < 1e5) b = v; } return b > 0 ? b : 0; };
    let bestT = Infinity, bestAt = -1, bestGoal: Goal | null = null, bestStart = false;
    const tryGoal = (l: number, base: number, fromS: number, start: boolean) => { const x = gm.get(road[l]); if (!x) return; for (const y of x) { const sy = g.across(y.l, y.s, l), run = sy - fromS; const d = Math.abs(y.l - l); if (run < (start ? -1 : 0)) continue; const t = base + T[l] * Math.max(0, run) / len[l] + changeCost(d, run, (flags[l] & LF.ring) !== 0) + (y.c ?? 0); if (t < bestT) { bestT = t; bestAt = l; bestGoal = y; bestStart = start; } } };
    /** all moves from lane l with `w0` seconds on the clock, `left` metres to go on it, `share` of its travel time still to pay */
    const expand = (l: number, w0: number, left: number, share: number, tag: number) => { const r = road[l], n = rn[r], b = r0[r], ring = (flags[l] & LF.ring) !== 0, base = w0 + T[l] * share;
      for (let k = b; k < b + n; k++) { const d = k > l ? k - l : l - k, cc = d ? changeCost(d, left, ring) : 0; if (cc > 1e3 || (d && mode === ROUTE_CAR && flags[k] & LF.bus)) continue; for (let e = so[k], e1 = so[k + 1]; e < e1; e++) { const c = succ[e], m = succ[so[c]]; if (m === undefined || (mode === ROUTE_CAR && flags[m] & LF.bus) || (this.closed.size && this.closed.has(m))) continue; const t = base + cc + T[c]; if (S[m] === q && G[m] <= t + 1e-4) continue; S[m] = q; G[m] = t; F[m] = c; C[m] = tag; H.push(t + h(m), m); } } };
    for (const x of starts) { const c = x.c ?? 0, l = x.l; if (road[l] < 0) { const m = succ[so[l]]; if (m !== undefined) { const t = c + T[l] * (1 - x.s / len[l]); if (!(S[m] === q && G[m] <= t)) { S[m] = q; G[m] = t; F[m] = l; C[m] = -1 - l; H.push(t + h(m), m); } } } else { tryGoal(l, c, x.s, true); expand(l, c, len[l] - x.s, 1 - x.s / len[l], -1 - l); } }
    const max = o.max ?? 1e9;
    while (H.n) { const f = H.k[0], l = H.pop(); if (f >= bestT || f > max) break; const g0 = G[l]; if (g0 + h(l) < f - .02) continue; ex++; tryGoal(l, g0, 0, false); expand(l, g0, len[l], 1, l); }
    this.expanded = ex; if (!bestGoal) return null; const goal: Goal = bestGoal;
    const out: number[] = [], chain: number[] = []; let cur = bestAt, l1 = bestAt; if (!bestStart) for (; ;) { chain.push(cur); const p = C[cur]; if (p < 0) { l1 = -1 - p; break; } cur = p; }
    const s1 = (starts.find(x => x.l === l1) ?? starts[0]).s; out.push(l1); for (let i = chain.length - 1; i >= 0; i--) { const m = chain[i], c = F[m]; if (c !== l1) { this.changes(out, out[out.length - 1], g.pred[g.po[c]]); out.push(c); } out.push(m); } this.changes(out, out[out.length - 1], goal.l);
    let L = 0; for (let i = 0; i < out.length; i++) if (i === out.length - 1 || road[out[i]] < 0 || road[out[i]] !== road[out[i + 1]]) L += len[out[i]]; L -= s1 + (len[goal.l] - goal.s); return { lanes: out, time: bestT, length: Math.max(0, L), s0: s1, s1: goal.s, goal: goal.l };
  }
  /** neighbouring lanes in between, one by one */
  private changes(out: number[], a: number, b: number) { if (b === undefined || a === b) return; if (this.g.road[a] !== this.g.road[b]) { out.push(b); return; } while (a !== b) { a += a < b ? 1 : -1; out.push(a); } }

  /** seconds from every lane start to the goal (reverse Dijkstra), Infinity where unreachable */
  toGoal(goals: Goal[], mode = ROUTE_CAR, out = new Float32Array(this.g.n), t = this.t): Float32Array {
    const g = this.g, H = this.heap; H.n = 0; out.fill(Infinity); for (const x of goals) { const v = t[x.l] * x.s / g.len[x.l] + (x.c ?? 0); if (v < out[x.l]) { out[x.l] = v; H.push(v, x.l); } }
    while (H.n) { const f = H.k[0], m = H.pop(); if (f > out[m] + 1e-3) continue; for (let e = g.po[m]; e < g.po[m + 1]; e++) { const c = g.pred[e]; if (g.kind[c] !== 1) continue; const from = g.pred[g.po[c]]; if (from === undefined) continue; const r = g.road[from], n = g.rn[r], b = g.r0[r], w = f + t[c]; for (let k = 0; k < n; k++) { const l = b + k, d = Math.abs(l - from), cc = changeCost(d, g.len[l], (g.flags[l] & LF.ring) !== 0); if (cc > 1e3 || !this.allowed(l, mode) || this.closed.has(l)) continue; const v = w + t[l] + cc; if (v < out[l] - 1e-3) { out[l] = v; H.push(v, l); } } } }
    return out;
  }
  /** seconds from the start of lane a to the start of every lane */
  fromLane(a: number, mode = ROUTE_CAR, out = new Float32Array(this.g.n)): Float32Array {
    const H = this.heap; H.n = 0; out.fill(Infinity); out[a] = 0; H.push(0, a); while (H.n) { const f = H.k[0], l = H.pop(); if (f > out[l] + 1e-3) continue; this.relax(l, mode, (c, m, w) => { if (!this.allowed(m, mode)) return; const v = f + w; if (v < out[m] - 1e-3) { out[m] = v; H.push(v, m); } }); } return out;
  }
  /** farthest-point landmarks inside the strongly connected part */
  landmarks(k = 8): { table: Float32Array; k: number; at: number[] } {
    const g = this.g; let a = -1, best = 1e18; for (let l = 0; l < g.n; l++) if (g.kind[l] === 0 && !(g.flags[l] & (LF.edge | LF.private | LF.bus)) && g.cls[l] >= RC.tertiary) { const q = g.off[l] * 3, d = g.pt[q] ** 2 + (g.pt[q + 2] - 200) ** 2; if (d < best) { best = d; a = l; } }
    const at: number[] = [], to: Float32Array[] = [], fr: Float32Array[] = []; let m = this.fromLane(a); const near = new Float32Array(g.n).fill(Infinity);
    for (let i = 0; i < k; i++) { let bl = -1, bd = -1; for (let l = 0; l < g.n; l++) { if (g.kind[l] !== 0 || g.flags[l] & (LF.edge | LF.private | LF.bus | LF.aisle)) continue; const d = i ? near[l] : m[l]; if (d < 1e6 && d > bd) { bd = d; bl = l; } } if (bl < 0) break; const f = this.fromLane(bl), t = this.toGoal([{ l: bl, s: 0 }]); at.push(bl); fr.push(f); to.push(t); for (let l = 0; l < g.n; l++) { const d = Math.min(f[l], t[l]); if (d < near[l]) near[l] = d; } }
    const K = at.length, tb = new Float32Array(g.n * K * 2); for (let l = 0; l < g.n; l++) for (let i = 0; i < K; i++) { tb[(l * K + i) * 2] = to[i][l]; tb[(l * K + i) * 2 + 1] = fr[i][l]; } return { table: tb, k: K, at };
  }

  /** drivable polyline of a route */
  polyline(r: LaneRoute, out: number[][] = []): number[][] {
    const g = this.g, L = r.lanes; const put = (x: number, y: number, z: number) => { const e = out[out.length - 1]; if (e && (e[0] - x) ** 2 + (e[2] - z) ** 2 < .04) return; out.push([x, y, z]); };
    for (let i = 0; i < L.length; i++) { const l = L[i], N = g.len[l]; let a = 0, b = N; // lane changes: split the road evenly between the lanes used
      if (g.road[l] >= 0) { let i0 = i, i1 = i; while (i0 > 0 && g.road[L[i0 - 1]] === g.road[l]) i0--; while (i1 < L.length - 1 && g.road[L[i1 + 1]] === g.road[l]) i1++; const lo = i0 === 0 ? g.across(L[0], r.s0, l) : 0, hi = i1 === L.length - 1 ? g.across(r.goal, r.s1, l) : N, n = i1 - i0 + 1, w = (hi - lo) / n; a = lo + w * (i - i0) + (i > i0 ? Math.min(12, w / 3) : 0); b = lo + w * (i - i0 + 1) - (i < i1 ? Math.min(12, w / 3) : 0); } else { if (i === 0) a = r.s0; }
      if (b <= a) b = a + .01; const p = g.point(l, a, TP); put(p.x, p.y, p.z); const j0 = g.seg(l, a) + 1, j1 = g.seg(l, b); for (let j = j0; j <= j1; j++) if (g.cum[j] > a && g.cum[j] < b) put(g.pt[j * 3], g.pt[j * 3 + 1], g.pt[j * 3 + 2]); const e = g.point(l, b, TP); put(e.x, e.y, e.z); }
    return out;
  }
  /** driving directions */
  steps(r: LaneRoute): RouteStep[] {
    const g = this.g, out: RouteStep[] = []; let d = -r.s0, last = 0, name = g.street(r.lanes[0]), ring: { pos: number[]; at: number; exits: number } | null = null; const add = (turn: RouteStep['turn'], c: number, street: string, at: number, pos: number[], exit?: number) => { out.push({ pos, turn, street, dist: Math.max(0, at - last), exit }); last = at; };
    for (let i = 0; i < r.lanes.length; i++) { const l = r.lanes[i]; const nx = r.lanes[i + 1]; if (g.road[l] >= 0) { if (nx === undefined || g.road[nx] !== g.road[l]) d += g.len[l]; continue; }
      const p = g.point(l, 0, TP), pos = [p.x, p.y, p.z], street = nx !== undefined ? g.street(nx) : '', inR = nx !== undefined && (g.flags[nx] & LF.ring) !== 0, t = g.turn[l];
      if (inR) { if (!ring) ring = { pos, at: d, exits: 0 }; else { const from = g.pred[g.po[l]]; const rd = g.road[from]; for (const k of g.lanesOf(rd)) { let ex = false; for (let e = g.so[k]; e < g.so[k + 1]; e++) if (!(g.flags[g.succ[g.so[g.succ[e]]]] & LF.ring)) ex = true; if (ex) { ring.exits++; break; } } } }
      else if (ring) { add('roundabout', l, street, ring.at, ring.pos, ring.exits + 1); ring = null; name = street; }
      else if (t === TURN.left || t === TURN.right || t === TURN.uturn || t === TURN.reverse || ((t === TURN.slightLeft || t === TURN.slightRight) && street !== name && street)) { add(t === TURN.uturn || t === TURN.reverse ? 'uturn' : t === TURN.left || t === TURN.slightLeft ? 'left' : 'right', l, street, d, pos); name = street; }
      else if (street && street !== name) { const bend = t === TURN.straight; if (bend) add('straight', l, street, d, pos); name = street; }
      d += g.len[l]; }
    const e = g.point(r.goal, r.s1, TP); out.push({ pos: [e.x, e.y, e.z], turn: 'arrive', street: g.street(r.goal), dist: Math.max(0, r.length - last) }); return out;
  }
}
const TP = new LanePoint();
