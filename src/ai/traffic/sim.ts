// Core of the traffic simulation. Pure logic: no renderer, no physics, runs in Node as well.
// Longitudinal: car following + stop points. Junctions: every vehicle needs an authority for the swept conflict zones on its way (order = moment of authorisation, so waiting is never circular).
// A final guard never lets a rail vehicle move into another body.
import { Backing, type PullOut } from './backing';
import { RoadGraph, LanePoint, LF, TURN, CTL, RC } from '../nav/graph'; import { Router, CHANGE_LEN, changeCost } from '../nav/route'; import { Signals, S_GREEN, S_AMBER, S_RED, S_OFF } from '../nav/signals'; import { Zones, sharpness, type Zone } from './zones'; import { SIZE } from './kinds'; import { Agent, Why, Mode, type Claim, type Occ, type Body, type Seg } from './agent'; import { type Kind, temper } from './kinds'; import { Rng, hash01, hash32 } from '../../core/rng'; import { obb, depth, Grid, ASK } from './geom';

export interface Host { clearTurn?(a: Agent, arc: PullOut): boolean; /** metres from A to the first pedestrian in (or about to enter) the strip A→B, Infinity when free */ hazard?(ax: number, az: number, bx: number, bz: number, half: number): number; emit?(name: string, p: any): void; /** tenths of a second from every lane to destination d */ field?(d: number): ArrayLike<number> | null }
/** seconds to cover d metres from speed v with acceleration a up to speed m */
export function timeTo(d: number, v: number, a: number, m: number): number { if (d <= 0) return 0; if (m < .3) m = .3; if (v >= m) return d / v; const dA = (m * m - v * v) / (2 * a); return d <= dA ? (Math.sqrt(v * v + 2 * a * d) - v) / a : (m - v) / a + (d - dA) / m; }
const TMP = new LanePoint(), TP2 = new LanePoint(), Q = new Int32Array(512);

export class Sim {
  readonly Z: Zones; agents: Agent[] = []; readonly all = new Set<Agent>(); byId = new Map<number, Agent>(); readonly occ: (Occ[] | undefined)[]; readonly cl: (Claim[] | undefined)[]; bodies: (Body | null)[] = []; private freeBody: number[] = []; grid = new Grid(14, 14, 8192);
  /** schedules: near agents, visible far ones (16 phases), hidden ones (24 phases) */ readonly near: Agent[] = []; readonly mid: Agent[][] = Array.from({ length: 16 }, () => []); readonly low: Agent[][] = Array.from({ length: 24 }, () => []); private rot = 0; /** outlines of all bodies in a row for the tight loops: x z y, half length, heading, half width, speed */ private BP = new Float64Array(8 * 2048);
  time = 0; tick = 0; private seq = 1; private nid = 1; /** lanes closed by road blocks */ closed = new Set<number>(); host: Host = {};
  stat = { spawned: 0, removed: 0, guard: 0, hardGuard: 0, commits: 0, changes: 0, arrived: 0, out: 0, reroute: 0, control: 0, backoff: 0, knots: 0 }; /** called when an agent leaves the network */ onOut: ((a: Agent, why: string) => void) | null = null;
  /** called when somebody with a light instance has moved */ seen: ((a: Agent) => void) | null = null;
  /** extra decision step (behaviours): may lower `want`, change offsets… */ extra: ((a: Agent, dt: number) => void) | null = null;
  /** metres after the stop line where the last crossing stream has been left behind */ readonly xe: Float32Array; /** narrow two-way streets: how far everybody keeps to the right */ readonly rs: Float32Array; /** single track: only one direction at a time */ readonly narrow: Uint8Array;
  /** measured seconds per road lane (0 = nobody came through yet) */ readonly tt: Float32Array;
  /** travel times for the flow fields: free flow + the delays people really had; old measurements fade */
  times(out = new Float32Array(this.g.n)): Float32Array { const g = this.g, m = this.tt; for (let l = 0; l < g.n; l++) { const b = this.R.t[l]; if (g.kind[l] || !(m[l] > 0)) { out[l] = b; continue; } const e = m[l] - (g.ctl[l] === CTL.signal ? 16 : 4); out[l] = Math.max(b, Math.min(e, b + 150)); m[l] *= .82; } return out; }
  constructor(readonly g: RoadGraph, readonly R: Router, readonly sig: Signals) { this.tt = new Float32Array(g.n); this.Z = new Zones(g); this.occ = new Array(g.n); this.cl = new Array(g.junctions); this.xe = new Float32Array(g.n); for (let c = 0; c < g.n; c++) for (let e = g.xo[c]; e < g.xo[c + 1]; e++) if (g.xt[e] === 0) this.xe[c] = Math.max(this.xe[c], g.xa1[e] / 100); this.rs = this.Z.rs; this.narrow = this.Z.narrow; }
  /** sideways offset incl. the shift of narrow streets */
  offAt(a: Agent, S: number, q: Seg) { const v = a.kn.length ? a.off(S) : a.base; return this.rs[q.l] > 0 ? v + this.Z.side(q.l, S - q.o) : v; }

  // ================================================================= life of an agent
  /** put a new vehicle on lane l with its front bumper at s; null when there is no room */
  add(kind: Kind, l: number, s: number, o: { v?: number; seed?: number; id?: number; dest?: number; route?: number[]; /** place in the route */ ri?: number; near?: boolean; force?: boolean; gap?: number } = {}): Agent | null {
    const g = this.g; s = Math.min(s, g.len[l] - .1); if (!o.force && s > g.len[l] - this.Z.pre[l] - .5 && this.Z.pre[l] > 0) return null; if (!o.force && !this.fits(l, s, kind.l, o.gap ?? 2, o.v ?? 0)) return null; const J = this.cl[g.jt[l]]; if (J) for (let i = J.length - 1; i >= 0; i--) { const k = J[i]; if (k.prev === l && k.go > k.in && k.a.S - k.in < s - g.len[l] && !this.cutIn(k.a, k.j) && !o.force) return null; } const a = new Agent(); a.id = o.id ?? this.nid++; this.nid = Math.max(this.nid, a.id + 1); a.seed = o.seed ?? hash32(a.id, 77); a.rng = new Rng(a.seed); a.setKind(kind); a.T = temper(a.rng, kind.role); a.taste = hash01(a.seed, 5); a.dest = o.dest ?? -1; a.route = o.route ?? null; a.ri = o.ri ?? 0; a.near = o.near ?? true; a.born = this.time;
    a.segs = [{ l, o: 0, a: 0, b: g.len[l] }]; let back = kind.l + 1.5 - s, first = a.segs[0]; while (back > 0 && a.segs.length < 9) { const n = g.po[first.l + 1] - g.po[first.l]; if (!n) break; const p = g.pred[g.po[first.l] + a.rng.int(0, n - 1)], L = g.len[p]; first = { l: p, o: first.o - L, a: first.o - L, b: first.o }; a.segs.unshift(first); back -= L; }
    a.cur = a.segs.length - 1; a.S = s; a.v = Math.min(o.v ?? 0, g.v[l]); this.align(a); if (!o.force && a.near && this.hits(a, a.cx, a.cz, a.tx, a.tz, .1)) return null;
    a.lane = l; this.agents.push(a); this.all.add(a); this.byId.set(a.id, a); a.lod = -1; this.detail(a, a.near ? 0 : 2); a.body = this.addBody({ a, ent: null, hard: true }); this.moveBody(a); this.syncOcc(a); this.extend(a); this.stat.spawned++; return a;
  }
  /** is there a hole for a vehicle of length L with its front at s of lane l? */
  fits(l: number, s: number, L: number, gap = 2, v = 0): boolean { const o = this.occ[l]; if (o) for (const e of o) { const f = e.a.S - e.o, r = f - e.a.L; if (r < s + gap + v * .9 && f > s - L - gap - e.a.v * .9) return false; } return true; }
  remove(a: Agent, why = '') { const i = this.agents.indexOf(a); if (i < 0) return; this.agents[i] = this.agents[this.agents.length - 1]; this.agents.pop(); this.all.delete(a); this.byId.delete(a.id); this.unlist(a); this.dropClaims(a, 0); this.clearOcc(a); if (a.body) this.removeBody(a.body); a.body = null; a.mode = Mode.dead; this.stat.removed++; this.onOut?.(a, why); }
  addBody(o: Partial<Body>): Body { const id = this.freeBody.pop() ?? this.bodies.length; const b: Body = { id, x: 0, y: 0, z: 0, tx: 0, tz: 1, hl: 1, hw: 1, vx: 0, vz: 0, ent: null, a: null, hard: true, ...o }; b.id = id; this.bodies[id] = b; return b; }
  /** agents within r metres */
  around(x: number, z: number, r: number, out: Agent[]): number { out.length = 0; const B = this.BP, n = this.grid.query(x, z, r + 6, Q); for (let i = 0; i < n; i++) { const k = Q[i] * 8; if ((B[k] - x) ** 2 + (B[k + 1] - z) ** 2 >= r * r) continue; const a = this.bodies[Q[i]]?.a; if (a) out.push(a); } return out.length; }
  removeBody(b: Body) { if (this.bodies[b.id] !== b) return; this.grid.del(b.id); this.bodies[b.id] = null; this.freeBody.push(b.id); }
  moveBody(a: Agent) { const b = a.body; if (!b) return; b.x = a.cx; b.y = a.y; b.z = a.cz; b.tx = a.tx; b.tz = a.tz; b.hl = a.hl; b.hw = a.hw; const speed = a.reverse ? -a.v : a.v; b.vx = a.tx * speed; b.vz = a.tz * speed; this.put(b); }
  /** a body has moved, turned or changed its size: must be called every time */
  put(b: Body) { const i = b.id * 8; if (i >= this.BP.length) { const n = new Float64Array(this.BP.length * 2); n.set(this.BP); this.BP = n; } const B = this.BP; B[i] = b.x; B[i + 1] = b.z; B[i + 2] = b.y; B[i + 3] = b.hl; B[i + 4] = b.tx; B[i + 5] = b.tz; B[i + 6] = b.hw; B[i + 7] = Math.abs(b.vx) + Math.abs(b.vz); this.grid.put(b.id, b.x, b.z); }

  // ================================================================= pose
  /** rear axle in line with the path */
  align(a: Agent) { if (a.backing?.active) return; const S = a.S - a.of, i = a.segAt(S), q = a.segs[i], p = this.g.point(q.l, S - q.o, TMP, this.offAt(a, S, q)); const S2 = S - a.wb, j = a.segAt(S2, i), r = a.segs[j], p2 = this.g.point(r.l, S2 - r.o, TP2, this.offAt(a, S2, r)); let hx = p.x - p2.x, hz = p.z - p2.z; const h = Math.hypot(hx, hz); if (h < .3) { hx = p.tx; hz = p.tz; } else { hx /= h; hz /= h; } a.fx = p.x; a.fz = p.z; a.rx = p.x - hx * a.wb; a.rz = p.z - hz * a.wb; this.fromAxles(a, p); }
  private fromAxles(a: Agent, p: LanePoint) { const hx = (a.fx - a.rx) / a.wb, hz = (a.fz - a.rz) / a.wb; a.tx = hx; a.tz = hz; a.x = (a.fx + a.rx) / 2; a.z = (a.fz + a.rz) / 2; const d = a.of - a.hl; a.cx = a.fx + hx * d; a.cz = a.fz + hz * d; a.y = p.y - p.g * a.wb * .5; a.g = p.g; let s = a.backing?.active ? a.backing.steer(a, p) : p.tz * hx - p.tx * hz; s = s > .75 ? .75 : s < -.75 ? -.75 : s; a.steer = s; }
  /** new pose for front position S into the scratch fields, without touching the agent */
  private poseAt(a: Agent, S: number) {
    if (a.backing?.active) {
      const p = a.backing.sample(a, S, TMP), d = a.hl - a.of;
      N.cx = p.x; N.cz = p.z; N.tx = p.tx; N.tz = p.tz;
      N.fx = p.x + p.tx * d; N.fz = p.z + p.tz * d;
      N.rx = N.fx - p.tx * a.wb; N.rz = N.fz - p.tz * a.wb;
      p.y += p.g * a.wb * .5;
      return;
    }
    RG[0] = S - a.of; JH = a.hint; this.on(a, a.cur); a.hint = JH; const x = RG[1], z = RG[2], P = TMP; P.tx = RG[3]; P.tz = RG[4]; P.y = RG[5]; P.g = RG[6]; let hx = x - a.rx, hz = z - a.rz; const h = Math.sqrt(hx * hx + hz * hz) || 1; hx /= h; hz /= h; N.fx = x; N.fz = z; N.rx = x - hx * a.wb; N.rz = z - hz * a.wb; N.tx = hx; N.tz = hz; const d = a.of - a.hl; N.cx = x + hx * d; N.cz = z + hz * d; }
  /** The point at RG[0] of a's path. Begins to look at segment i, returns the segment; JH = point index of the lane, as a hint for the next call */
  private on(a: Agent, i: number): number {
    const F = RG[0], s = a.segs, n = s.length - 1, g = this.g; if (i > n) i = n; else if (i < 0) i = 0; let q = s[i]; while (i < n && F >= q.b) q = s[++i]; while (i > 0 && F < q.a) q = s[--i]; const l = q.l, c = g.cum, o = g.off[l], e = g.off[l + 1] - 2, L = g.len[l], u0 = F - q.o, u = u0 < 0 ? 0 : u0 > L ? L : u0; let j = JH; if (j < o || j > e) { let lo = o, hi = e; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (c[m] <= u) lo = m; else hi = m - 1; } j = lo; } else { while (j < e && c[j + 1] <= u) j++; while (j > o && c[j] > u) j--; } JH = j;
    const p = g.pt, k = j * 3, c0 = c[j], d = c[j + 1] - c0, t = d > 1e-6 ? (u - c0) / d : 0, X = g.tx, Z = g.tz; let x = X[j] + (X[j + 1] - X[j]) * t, z = Z[j] + (Z[j + 1] - Z[j]) * t; const h = 1 / (Math.sqrt(x * x + z * z) || 1); x *= h; z *= h; let lat = a.kn.length ? a.off(F) : a.base; if (this.rs[l] > 0) lat += this.Z.side(l, u0); RG[1] = p[k] + (p[k + 3] - p[k]) * t - z * lat; RG[2] = p[k + 2] + (p[k + 5] - p[k + 2]) * t + x * lat; RG[3] = x; RG[4] = z; RG[5] = p[k + 1] + (p[k + 4] - p[k + 1]) * t; RG[6] = d > 1e-6 ? (p[k + 4] - p[k + 1]) / d : 0; return i; }
  /** does a box touch any body other than a's own? */
  hits(a: Agent, cx: number, cz: number, tx: number, tz: number, m = 0): Body | null { const hl = a.hl, y = a.y, B = this.BP, n = this.grid.query(cx, cz, hl + 6.6, Q); for (let i = 0; i < n; i++) { const k = Q[i] * 8, dx = B[k] - cx, dz = B[k + 1] - cz, R = hl + B[k + 3] + 1.4, dy = B[k + 2] - y; if (dx * dx + dz * dz > R * R || dy > 2.4 || dy < -2.4) continue; const b = this.bodies[Q[i]]; if (!b || b.a === a || !b.hard) continue; if (obb(cx, cz, tx, tz, a.hl + m, a.hw + m, b.x, b.z, b.tx, b.tz, b.hl, b.hw)) return b; } return null; }
  /** move the front bumper by ds; false = something is in the way */
  advance(a: Agent, ds: number): boolean {
    const S = a.backing ? Math.min(a.S + ds, a.backing.limit(a)) : a.S + ds;
    if (a.backing && S <= a.S) return false;
    this.poseAt(a, S); if (a.near && (a.guard || a.backing?.active)) { const hl = a.hl, y = a.y, cx = N.cx, cz = N.cz, B = this.BP; ASK[0] = cx; ASK[1] = cz; ASK[2] = hl + 6.6; const n = this.grid.seek(Q); for (let i = 0; i < n; i++) { const k = Q[i] * 8, dx = B[k] - cx, dz = B[k + 1] - cz, R = hl + B[k + 3] + .9, dy = B[k + 2] - y; if (dx * dx + dz * dz > R * R || dy > 2.4 || dy < -2.4) continue; const b = this.bodies[Q[i]]; if (!b || b.a === a || !b.hard) continue; const d1 = depth(N.cx, N.cz, N.tx, N.tz, a.hl, a.hw, b.x, b.z, b.tx, b.tz, b.hl, b.hw); if (d1 <= .005) continue; const d0 = depth(a.cx, a.cz, a.tx, a.tz, a.hl, a.hw, b.x, b.z, b.tx, b.tz, b.hl, b.hw);
      // Only allow floating point noise. A larger per-step allowance
      // adds up to visible overlap when a blocked driver tries to creep.
      if (d1 > d0 + 1e-9) { a.block = a.pinB = b; this.stat.guard++; if (a.v > 1.5) { this.stat.hardGuard++; this.onHard?.(a, b); } return false; } } }
    a.S = S; a.fx = N.fx; a.fz = N.fz; a.rx = N.rx; a.rz = N.rz; this.fromAxles(a, TMP); while (a.cur < a.segs.length - 1 && S >= a.segs[a.cur].b) { if (a.tl >= 0 && !this.g.kind[a.lane]) { const m = this.tt, d = this.time - a.tl; m[a.lane] += (d - m[a.lane]) * (m[a.lane] > 0 ? .25 : 1); } a.lane = a.segs[++a.cur].l; a.tl = this.time; } if (S >= a.occNext || S - a.L >= a.occBack) this.syncOcc(a); if (a.kn.length) { a.lat = a.off(S); a.tidy(S - a.of - .1); } else a.lat = a.base; a.backing?.release(a, this); if (a.near && ((this.tick + a.id) & 3) === 0) a.track(); this.moveBody(a); return true;
  }
  onHard: ((a: Agent, b: Body) => void) | null = null;
  /** a vehicle that the physics moves: its front bumper is now at S of its path (pose fields are filled by the caller) */
  seat(a: Agent, S: number) { a.S = S; while (a.cur < a.segs.length - 1 && S >= a.segs[a.cur].b) a.lane = a.segs[++a.cur].l; while (a.cur > 0 && S < a.segs[a.cur].a) a.lane = a.segs[--a.cur].l; this.syncOcc(a); if (a.kn.length) { a.lat = a.off(S); a.tidy(S - a.of - .1); } else a.lat = a.base; this.moveBody(a); }
  /** new place on the network without moving the vehicle: front bumper at s of lane l, `lat` metres right of its centre, back to the usual line within `back` metres */
  reseat(a: Agent, l: number, s: number, lat = 0, back = 14) { a.backing = null; const g = this.g; this.dropClaims(a, 0); this.clearOcc(a); a.side = null; a.passB = null; a.filter = 0; a.pull = 0; a.yieldS = -1; a.chgWant = 0; a.rev = Infinity; a.avoid = -1; const S = a.S; a.kn.length = 0; a.base = lat; if (Math.abs(lat - a.home) > .02) a.kn.push(S, S + back, a.home); a.lat = lat; const o = S - s; a.segs = [{ l, o, a: o, b: o + g.len[l] }]; let need = a.L + 1.5 - s, first = a.segs[0]; while (need > 0 && a.segs.length < 9) { let c = -1, best = 2; for (let e = g.po[first.l]; e < g.po[first.l + 1]; e++) { const p = g.pred[e], P = g.point(p, Math.max(0, g.len[p] - a.wb), TP2), d = Math.hypot(P.x - a.rx, P.z - a.rz); if (c < 0 || d < best) { best = d; c = p; } } if (c < 0) break; const L = g.len[c]; first = { l: c, o: first.o - L, a: first.o - L, b: first.o }; a.segs.unshift(first); need -= L; } a.cur = a.segs.length - 1; a.lane = l; a.tl = -1; a.occNext = -1e9; a.occBack = 1e9; a.hint = 0; a.end = Infinity; if (a.route && this.routeIndex(a, l) < 0) { a.ri = 0; if (this.routeIndex(a, l) < 0) a.route = null; } this.syncOcc(a); this.extend(a); }
  /** out of the lane system (chases, parking, wrecks): only the body is left */
  unlane(a: Agent) { a.backing = null; this.dropClaims(a, 0); this.clearOcc(a); a.side = null; a.passB = null; a.lead = null; a.block = null; a.rev = Infinity; }

  // ================================================================= lane registration
  private clearOcc(a: Agent) { for (const e of a.occ) { const L = this.occ[e.l]; if (!L) continue; for (let i = 0; i < L.length; i++) if (L[i].a === a) { L[i] = L[L.length - 1]; L.pop(); break; } } a.occ.length = 0; }
  /** register in every lane the body stands in */
  syncOcc(a: Agent) {
    const f = a.S + .5, r = a.S - a.L - .5; let nx = 1e9, bk = 1e9, n = 0; const put = (l: number, o: number) => { for (let i = 0; i < n; i++) if (OL[i] === l) return; OL[n] = l; OO[n++] = o; };
    let i = a.cur; for (; i >= 0; i--) { const q = a.segs[i]; if (q.b <= r) break; put(q.l, q.o); if (q.b < bk) bk = q.b; } const drop = i; for (i = a.cur + 1; i < a.segs.length; i++) if (a.segs[i].a < f) put(a.segs[i].l, a.segs[i].o); else { nx = a.segs[i].a - .5; break; } if (nx > 1e8) { const q = a.segs[a.segs.length - 1]; nx = q.b - .5 > a.S ? q.b - .5 : 1e9; }
    if (a.side) { if (a.S > a.side.until) a.side = null; else { put(a.side.l, a.side.o); nx = Math.min(nx, a.side.until + .01); } } a.occNext = nx; a.occBack = bk + .5;
    const E = a.occ; for (let k = E.length - 1; k >= 0; k--) { let keep = false; for (let m = 0; m < n; m++) if (OL[m] === E[k].l && OO[m] === E[k].o) { keep = true; OL[m] = -1; break; } if (!keep) { const L = this.occ[E[k].l]!; for (let m = 0; m < L.length; m++) if (L[m].a === a) { L[m] = L[L.length - 1]; L.pop(); break; } E[k] = E[E.length - 1]; E.pop(); } }
    for (let m = 0; m < n; m++) if (OL[m] >= 0) { E.push({ l: OL[m], o: OO[m] }); (this.occ[OL[m]] ??= []).push({ a, o: OO[m] }); } if (drop > 1) { a.segs.splice(0, drop - 1); a.cur -= drop - 1; } a.lane = a.segs[a.cur].l;
  }

  // ================================================================= path
  /** cost-to-go of leaving lane l through connector c */
  private toll(a: Agent, F: ArrayLike<number>, c: number): number { const g = this.g, m = g.succ[g.so[c]]; if (m === undefined) return 1e9; const v = F[m]; if (!(v < 65000)) return 1e8; const o = this.occ[m]; return this.R.t[c] + this.tight(c, a.kind.sc) + v * .1 + hash01(a.seed & 0xffff, g.road[m]) * 9 * a.taste + (o ? o.length * (g.flags[m] & LF.ring ? 2.4 : 90 / (g.len[m] + 45)) : 0) + (this.closed.size && this.closed.has(m) ? 1e6 : 0); }
  private sharp: Uint8Array[] = []; /** extra seconds a driver counts for a turn his vehicle hardly gets round (hairpins, narrow corners with a truck) */
  private tight(c: number, sc: number): number { if (!sc || !this.g.turn[c]) return 0; const T = this.sharp[sc] ??= new Uint8Array(this.g.n); let d = T[c]; if (!d) T[c] = d = Math.max(1, Math.min(180, Math.round(sharpness(this.g, c, SIZE[sc][2])))); const m = sc === 1 ? 74 : sc === 2 ? 68 : 60; return d <= m ? 0 : d > m + 26 ? 260 : (d - m) * 2.4; }
  /** next connector from lane l, −1 = this lane does not lead where the agent wants to go, −2 = no way on */
  choose(a: Agent, l: number): number {
    const g = this.g, i0 = g.so[l], i1 = g.so[l + 1]; if (i1 <= i0) return -2; if (a.route && a.ri >= a.route.length && a.dest >= 0) a.route = null; if (a.route) { if (a.ri >= a.route.length) return -2; const k = this.routeIndex(a, l); if (k < 0) return -1; const rc = a.route[k]; if (g.pred[g.po[rc]] === l) return rc; const want = g.road[g.succ[g.so[rc]]]; /* buses keep right for the next stop */ if (a.line) for (let i = i1 - 1, b = -1, m = -1; i >= i0; i--) { const c = g.succ[i], t = g.succ[g.so[c]]; if (g.road[t] === want && t > m) { m = t; b = c; } if (i === i0) return b; } for (let i = i0; i < i1; i++) { const c = g.succ[i]; if (g.road[g.succ[g.so[c]]] === want) return c; } return -1; }
    const F = a.dest >= 0 ? this.host.field?.(a.dest) : null; let b = -2, bc = 1e30, any = -2, w = 0; for (let i = i0; i < i1; i++) { const c = g.succ[i], m = g.succ[g.so[c]]; if (m === undefined || (c === a.avoid && i1 - i0 > 1 && this.time < a.avoidT)) continue; const priv = g.flags[m] & (LF.private | LF.bus | LF.aisle); if (F) { const t = this.toll(a, F, c) + (priv ? 60 : 0); if (t < bc) { bc = t; b = c; } } else { const k = (priv ? .001 : 1) * (this.closed.size && this.closed.has(m) ? 1e-5 : 1) * (g.turn[c] === TURN.uturn ? .02 : g.turn[c] === TURN.reverse ? .001 : g.turn[c] === TURN.straight ? 3 : 1) * (1 + g.cls[m]) / (1 + this.tight(c, a.kind.sc) * .1); w += k; if (a.rng.next() * w < k) any = c; } } return F && bc < 1e7 ? b : any >= 0 ? any : b;
  }
  /** position in the fixed route that leaves the road of lane l */
  private routeIndex(a: Agent, l: number, from = a.ri): number { const g = this.g, R = a.route!, r = g.road[l]; for (let k = from; k < Math.min(R.length, from + 12); k++) if (g.road[g.pred[g.po[R[k]]]] === r) return k; return -1; }
  /** plan ahead: segments and junction claims up to the horizon */
  extend(a: Agent) {
    const g = this.g, need = a.S + Math.max(45, a.v * 8.5 + 12); let n = 0; a.end = Infinity; while (n++ < 24) { const q = a.segs[a.segs.length - 1]; if (q.b > need && a.segs.length - a.cur > 1) break; if (g.kind[q.l] === 0) { if (q.b > need + 40) break; const c = this.choose(a, q.l); if (c < 0) { a.end = q.b; break; } const m = g.succ[g.so[c]]; const e = q.b, L = g.len[c]; a.segs.push({ l: c, o: e, a: e, b: e + L }); this.claim(a, c, e, e + L, q.l, m); if (a.route) { const k = this.routeIndex(a, q.l); if (k >= 0) a.ri = k + 1; } } else { const m = g.succ[g.so[q.l]]; if (m === undefined) { a.end = q.b; break; } a.segs.push({ l: m, o: q.b, a: q.b, b: q.b + g.len[m] }); } }
    a.horizon = need;
  }
  private claim(a: Agent, c: number, i: number, o: number, prev: number, dst: number) { const j = this.g.jf[c], q: Claim = { a, j, c, in: i, sl: i - this.Z.pre[prev], out: o, go: i, hs: [], q2: 0, t0: Infinity, sj: this.g.jsig[j], sg: this.g.sg[c], prev, dst, ch: false }; a.claims.push(q); (this.cl[j] ??= []).push(q); }
  /** forget every planned passage from index k on */
  dropClaims(a: Agent, k: number) { for (let i = a.claims.length - 1; i >= k; i--) { const q = a.claims[i], L = this.cl[q.j]; if (L) { const n = L.indexOf(q); if (n >= 0) { L[n] = L[L.length - 1]; L.pop(); } } } a.claims.length = Math.min(a.claims.length, k); }
  /** cut the path after segment i and plan again (only what is not authorised yet) */
  replan(a: Agent, i = a.cur) { let k = 0; while (k < a.claims.length && a.claims[k].in < a.segs[i].b - .001) k++; if (k < a.claims.length && a.claims[k].go > a.claims[k].in) return false; this.dropClaims(a, k); a.segs.length = i + 1; if (a.route) { const g = this.g; a.ri = Math.max(0, a.ri - 14); for (let q = a.ri; q < a.route.length; q++) if (g.road[g.pred[g.po[a.route[q]]]] === g.road[a.segs[i].l]) { a.ri = q; break; } } this.extend(a); return true; }

  // ================================================================= decisions
  /** At walking speed a motorcycle may pass through a measured gap
   * between stationary cars. Keep full body widths and check every
   * movement for contact. Moving traffic gets the usual extra margin. */
  private bikeGap(a: Agent, speed: number) {
    return a.filter && a.filterCrawl && a.mode === Mode.drive && a.v < 2.1 && speed < .15 ? .025 : .16;
  }
  /** nearest vehicle ahead on the own path */
  private leader(a: Agent, max: number) {
    let best = Infinity, L: Agent | null = null; const S = a.S, two = a.kind.two; for (let i = a.cur; i < a.segs.length; i++) { const q = a.segs[i]; if (q.a - S > max) break; const o = this.occ[q.l]; if (o) for (let k = 0; k < o.length; k++) { const e = o[k], b = e.a; if (b === a) continue; const f = q.o + b.S - e.o; if (f <= S + .01 && !(f > S - .01 && b.id < a.id)) continue; const gap = f - b.L - S; if (gap >= best) continue; if (gap < -.5 || two || b.kind.two || a.passB || b.pull || b.sirenT > 0) { const lb = this.latOf(b, q.l), la = a.off(S + Math.max(0, gap)); if (lb !== null && Math.abs(la - lb) > a.hw + b.hw + (two || b.kind.two ? this.bikeGap(a, b.v) : .1)) continue; } best = gap; L = b; } if (L && q.b - S > best) break; }
    a.lead = L; a.gap = best; a.leadV = L ? L.v : 0;
  }
  /** sideways position of agent b measured in lane l, null when unknown */
  latOf(b: Agent, l: number): number | null { const q = b.segs[b.cur]; if (q.l === l) return b.lat; if (b.side && b.side.l === l) { const n = this.g.project(l, b.cx, b.cz, b.S - b.side.o, 12); return n.lat; } return null; }
  /** how far the front bumper gets on lane m: up to the standing queue, after everybody who is already on the way there */
  room(m: number, j: number, a: Agent, mine: Claim | null = null): number { const g = this.g, o = this.occ[m]; let q = g.len[m] - .45, sum = 0; if (o) { for (let i = 0; i < o.length; i++) { const e = o[i]; if (e.a !== a && e.a.v < 1.5) { const r = e.a.S - e.o - e.a.L - 1.2; if (r < q) q = r; } } for (let i = 0; i < o.length; i++) { const e = o[i]; if (e.a === a || e.a.v < 1.5) continue; const r = e.a.S - e.o - e.a.L; if (r < q) sum += e.a.L + 1.7; } } const C = this.cl[j]; if (C) for (let i = 0; i < C.length; i++) { const k = C[i]; if (k.a !== a && k.dst === m && k.go > k.out && k.a.S < k.out - .5 && !(mine && k.prev === mine.prev && k.a.S - k.in < a.S - mine.in)) sum += k.a.L + 1.7; } return q - sum; }
  /** the roundabout ahead is full of standing cars: whoever drives in now would lock it */
  private ringFull(l: number): boolean { const g = this.g; let len = 0, used = 0, v = 0, n = 0; for (let k = 0; k < 9 && len < 48; k++) { len += g.len[l]; for (const m of [l, g.left[l], g.right[l]]) if (m >= 0) { const o = this.occ[m]; if (o) for (const e of o) if (e.a.lane === m) { v += e.a.v; n++; if (m === l) used += e.a.L + 1.6; } } let nx = -1; for (let e = g.so[l]; e < g.so[l + 1]; e++) { const c = g.succ[e], m = g.succ[g.so[c]]; if (m !== undefined && g.flags[m] & LF.ring) { const o = this.occ[c]; if (o) for (const x of o) if (x.a.lane === c) { v += x.a.v; n++; used += x.a.L + 1.6; } len += g.len[c]; nx = m; break; } } if (nx < 0) break; l = nx; } return n > 2 && v / n < 1.6 && used > len * .6; }
  // A single-track cul-de-sac can have several links before the
  // turnaround. Cache both directions, including the short connectors.
  private deadEnds = new Map<number, number[] | null>();
  private deadEnd(first: number): number[] | null {
    const cached = this.deadEnds.get(first);
    if (cached !== undefined) return cached;
    const g = this.g, path: number[] = [];
    let l = first;
    while (this.narrow[l] && g.opp[l] >= 0 && !path.includes(l)) {
      const o = g.opp[l];
      path.push(l, o);
      if (g.so[l+1] !== g.so[l]+1) break;
      const c = g.succ[g.so[l]], next = g.succ[g.so[c]];
      path.push(c);
      if (next === o && g.jtype[g.jt[l]] === 4) {
        this.deadEnds.set(first, path);
        return path;
      }
      // Stop at a branch, a passing place or a one-way continuation.
      if (g.opp[next] < 0 || g.po[o+1] !== g.po[o]+1) break;
      const back = g.pred[g.po[o]];
      if (g.pred[g.po[back]] !== g.opp[next]) break;
      path.push(back);
      l = next;
    }
    this.deadEnds.set(first, null);
    return null;
  }
  private occupiedEnd(a: Agent, q: Claim): boolean {
    const path = this.deadEnd(q.dst);
    if (!path) return false;
    for (const l of path) {
      const cars = this.occ[l];
      if (cars) for (const e of cars) if (e.a !== a) {
        a.block = e.a;
        return true;
      }
    }
    // A driver already admitted at the mouth may still be on the turn.
    for (const k of this.cl[q.j]!) if (k.a !== a && k.dst === q.dst && k.go > k.in) {
      a.block = k.a;
      return true;
    }
    return false;
  }
  /** may an agent pass this claim? 0 no, 1 yes; fills HOLD with a waiting point inside the junction */
  private judge(a: Agent, q: Claim, t: number, depthN: number): number {
    const g = this.g, code3 = a.siren || a.wild; let st = S_OFF as number; HOLD = -1; const d = q.sl - a.S; if (this.closed.size && !code3 && !a.task && this.closed.has(q.dst) && !this.closed.has(q.prev)) { /* the street is closed */ a.why = Why.stop; return 0; }
    // First at a red light with an ambulance right behind: after a moment the driver
    // creeps across to let it through, giving way to everybody who has green.
    const push = !code3 && this.time - a.pushT < 1 && a.waited > 2.5 && d < 4;
    if (q.sg >= 0 && q.sj >= 0 && !code3) { st = this.sig.group(q.sj, q.sg); if (st === S_RED || (st === S_AMBER && (d > 0 && a.v * a.v / (2 * Math.max(.3, d)) < 2.6 + a.T.push * 1.1))) { if (!push && (a.waited < 220 || depthN === 0)) { a.why = Why.signal; return 0; } } if (st === S_GREEN && a.v < .3 && d > -.5 && this.sig.greenAge(q.sj, q.sg) < a.T.react * .8) { a.why = Why.react; return 0; } }
    const ctl = g.ctl[q.c];
    // A driver can recover from contact or rejoin the lane with the
    // bumper already past a stop line. Count an actual stop there too.
    // The dwell, signal and crossing checks below still apply.
    if (q.t0 === Infinity && d < 3 && a.v < 1.3 &&
        (d > -.5 || ctl === CTL.stop && q.go <= q.in && a.v < .25)) q.t0 = this.time;
    if (ctl === CTL.stop && !code3 && q.go <= q.in && depthN === 0) { if (q.t0 === Infinity || this.time - q.t0 < .5 + a.T.react * (1 - a.T.push * .6)) { if (!(a.T.push > .8 && a.v < 3.2 && d < 6)) { a.why = Why.yield; return 0; } } }
    // Record the actual blocking driver even if the entrance itself
    // also lacks storage. A generic storage refusal has no blocker.
    if (this.narrow[q.dst] && !this.narrow[q.prev] && q.go <= q.in && this.occupiedEnd(a, q)) {
      a.why = Why.exit;
      return 0;
    }
    // room behind the junction: the tail has to leave the last crossing stream; short pieces between two junctions are passed in one go
    const nd = this.xe[q.c] > 0 ? this.xe[q.c] + a.L + .4 - g.len[q.c] : -1, Lm = g.len[q.dst]; let chain: Claim | null = null; if (nd > 0) { if (nd > Lm - .5) { chain = a.claims[a.claims.indexOf(q) + 1] ?? null; if (chain && a.waited > 45 && depthN === 0 && chain.sg >= 0 && this.sig.group(chain.sj, chain.sg) !== S_GREEN) chain = null; } else if (this.room(q.dst, q.j, a, q) < nd) { a.why = Why.exit; return 0; } }
    if (g.flags[q.dst] & LF.ring && !(g.flags[q.prev] & LF.ring) && a.waited < 120 && this.ringFull(q.dst)) { a.why = Why.exit; return 0; }
    if (this.narrow[q.dst] && a.waited < 300) { const o = g.opp[q.dst], O = this.occ[o]; let busy = false; const dead = g.jtype[g.jt[q.dst]] === 4; if (O) for (const e of O) if (e.a !== a && e.a.lane !== q.dst) { busy = true; a.block = e.a; } if (dead) { const M = this.occ[q.dst]; if (M) for (const e of M) if (e.a !== a) { busy = true; a.block = e.a; } } const D = this.cl[g.jt[q.dst]]; if (!busy && D) for (const k of D) if (k.dst === o && k.go > k.in && k.a !== a && k.a.S < k.out + 1) { busy = true; a.block = k.a; } if (!busy && dead) for (const k of this.cl[q.j]!) if (k.dst === q.dst && k.go > k.in && k.a !== a) { busy = true; a.block = k.a; } if (busy) { a.why = Why.exit; return 0; } }
    // everybody else who wants to cross the same ground
    const C = this.cl[q.j]!, im = Math.min(2.5, a.waited / a.T.patience), acc = a.kind.acc * a.T.acc * .85, vt = Math.min(a.v0, Math.max(4.5, g.v[q.c])), sA = a.S - q.in, base = sA < 0 ? 0 : sA; let after = t, hold = 1e9, blocked: Agent | null = null, hardBlock = false; this.Z.miss = false;
    for (let i = 0; i < C.length; i++) { const k = C[i], b = k.a; if (b === a) continue; const Z = this.Z.get(q.c, k.c, a.kind.sc, b.kind.sc); if (this.Z.miss) { a.why = Why.react; return 0; } if (!Z) continue; const sK = b.S - k.in; if (sK >= Z.b1 || sA >= Z.a1) continue; if (Z.split) { if (sK > sA && sK > -g.len[k.prev] - .01 && k.go < k.out && sK < g.len[k.c]) { blocked = b; hardBlock = true; hold = -1; } continue; } const kg = k.go - k.in; if (kg >= Z.b1 - .05) { if (k.go > k.in) { const tc = b.v < .3 && b.still > 2 ? 2.5 : timeTo(Z.b1 - sK, b.v, 1.4, Math.max(4, b.v0)); if (tc > after) after = tc; } continue; } if (kg > Math.max(0, Z.b0 + .02) && k.go > k.in && k.a.S - k.a.L < k.in + Z.b1) { hardBlock = true; blocked = b; hold = Math.min(hold, Z.a0); continue; }
      // b has no authority for this ground yet: who goes first?
      if (code3) continue; let y = Z.y; if (b.siren || push && st !== S_GREEN) y = 1; if (k.sg >= 0 && k.sj >= 0 && !b.siren) { const s = this.sig.group(k.sj, k.sg); if (s === S_RED) continue; if (s === S_AMBER && b.v * b.v / (2 * Math.max(.5, k.in - b.S)) < 3) continue; } if (y === 0 || (y === 2 && st === S_GREEN)) continue; const standing = b.v < .4; if (standing && (b.waited > .8 || b.still > 1.2) && (b.why !== Why.react)) { if (y === 1 && b.why === Why.yield && b.claims[0] === k && k.t0 < q.t0 && im < 1) { blocked = b; hold = Math.min(hold, Z.a0); } continue; } if (y >= 2) { if (k.t0 > q.t0 || (k.t0 === Infinity && k.in - b.S > 12)) continue; }
      if (Z.merge) { const tin = Math.max(after, timeTo(Z.a0 - sA, a.v, acc, vt)), vi = Math.min(vt, a.v + acc * tin), eA = q.out - q.in - Math.max(sA, Z.a0) + a.L, eB = k.out - b.S - b.v * tin, dv = Math.max(0, b.v - vi - 1), need = (1.5 + b.v * .5 + dv * dv / 3.4) * (1.2 - a.T.push * .4) * Math.max(.3, 1 - im * .35); if (eB - eA > need) continue; if (im > 2 && k.in + Z.b0 - b.S > b.v * b.v / 4.6 + 4) continue; blocked = b; hold = Math.min(hold, Z.a0); continue; }
      const dk = k.in + Z.b0 - b.S, tk = timeTo(dk, b.v, 1.2, Math.max(b.v0, 3)); const out = Math.max(after + (Z.a1 - Math.max(base, Z.a0)) / Math.max(3, vt * .7), timeTo(Z.a1 - sA, a.v, acc, vt)); const mg = 1.15 * (1.25 - a.T.push * .5) * Math.max(.25, 1 - im * .42); if (tk > out + mg) continue; if (im > 2 && dk > b.v * b.v / 4.6 + 4) continue; const tko = timeTo(k.in + Z.b1 - b.S, b.v, 1.2, Math.max(b.v0, 3)), inn = timeTo(Z.a0 - sA, a.v, acc, vt); if (tko + .3 < inn && k.go > k.in) continue; blocked = b; hold = Math.min(hold, Z.a0); }
    if (blocked) { a.block = blocked; a.why = Why.yield; const h = hold - .55; if (!hardBlock || h > 0) { const left = g.turn[q.c] === TURN.left || g.turn[q.c] === TURN.uturn; if (st === S_GREEN && left && h > 2.2 && !chain) HOLD = h; else if (h > .35 && q.t0 < this.time - 2.2 - a.T.react) HOLD = Math.min(h, 1.3); } return 0; }
    if (after > 2.6 && a.v < 2 && !code3) { a.why = Why.yield; return 0; } if (chain) { const w = a.why; if (!this.judge(a, chain, after, depthN + 1)) { HOLD = -1; return 0; } a.why = w; } return 1;
  }
  /** authority: S up to which the front bumper may go */
  private authority(a: Agent, idle: boolean): number {
    const C = a.claims; for (let i = 0; i < C.length; i++) { const q = C[i]; if (q.go > q.out) continue; const inside = q.go > q.in, line = inside ? q.go : q.sl - .45 - a.T.s0 * .12, d = line - a.S, reach = a.v * a.v / (2 * 1.7) + a.v * .7 + 5; if (d > reach || idle || (i > 0 && !inside && this.waitsAt(a, i - 1))) return line; if (a.lead && a.S + a.gap + a.lead.L * .4 < q.in) { const lc = this.claimAt(a.lead, q.j); if (!lc || lc.go < lc.out) return line; }
      const ok = this.judge(a, q, 0, 0); if (ok) { const n = ++this.seq; for (let k = i; k < C.length; k++) { const c = C[k]; if (c.go > c.out) continue; c.q2 = n; c.go = Infinity; c.ch = k > i; this.stat.commits++; if (!(this.xe[c.c] > 0) || this.xe[c.c] + a.L + .4 - this.g.len[c.c] <= this.g.len[c.dst] - .5) break; } a.block = null; continue; }
      if (HOLD > 0 && q.in + HOLD > q.go + .05 && this.canHold(a, q, HOLD)) { q.hs.push(HOLD, ++this.seq); q.go = q.in + HOLD; return q.go; } return line; }
    return Infinity;
  }
  /** is somebody slow still in front of a at one of the junctions up to claim n? Then a must not get a number for the next one: orders of two junctions could wait for each other */
  private waitsAt(a: Agent, n: number): boolean { for (let i = 0; i <= n; i++) { const q = a.claims[i]; if (q.go <= q.in) return true; const C = this.cl[q.j]!, sA = a.S - q.in; for (let m = 0; m < C.length; m++) { const k = C[m], b = k.a; if (b === a || k.go <= k.in || b.v > 2.5) continue; const Z = this.Z.get(q.c, k.c, a.kind.sc, b.kind.sc); if (!Z) continue; const sK = b.S - k.in; if (sK >= Z.b1 || sA >= Z.a1) continue; if (Z.split) { if (sK > Math.max(sA, 0)) return true; continue; }
        // On a short link the tail can still be in the last junction
        // after the front reached the next stop line. If that tail is
        // holding the other car, waiting for it to clear blocks both
        // forever. Ask for the next green, retaining all physical guards.
        if (a.S >= q.out && b.why === Why.body && this.blocker(b) === a && a.still > 2 && b.still > 2) continue;
        if (this.ahead(a, q, b, k, Z) || k.go - k.in <= Z.b0 + .05 || q.go - q.in <= Z.a0 + .05) continue; return true; } } return false; }
  /** give back every authority from claim i on (only for vehicles that still stand before the line) */
  revoke(a: Agent, i: number) { for (let k = i; k < a.claims.length; k++) { const c = a.claims[k]; if (c.go <= c.in) break; c.go = c.in; c.q2 = 0; c.hs.length = 0; c.ch = false; // whoever stands behind me in the same lane cannot drive either and must not keep an older number
      const C = this.cl[c.j]!; for (let n = 0; n < C.length; n++) { const q = C[n]; if (q.prev === c.prev && q.a !== a && q.go > q.in && q.a.S < q.sl && q.in - q.a.S > c.in - a.S) this.revoke(q.a, q.a.claims.indexOf(q)); } } }
  /** index of the first authority that can still be given back, −1 */
  private unused(a: Agent): number { for (let i = 0; i < a.claims.length; i++) { const c = a.claims[i]; if (c.go <= c.in) return -1; if (a.S < c.sl && (!c.ch || i === 0 || a.still > 12)) return i; } return -1; }
  /** may somebody move in front of b? Takes back b's authority when he can still stop; false when he is committed */
  private cutIn(b: Agent | null, j: number): boolean { if (!b) return true; for (let i = 0; i < b.claims.length; i++) { const c = b.claims[i]; if (c.go <= c.in) return true; if (c.j !== j) continue; if (b.S >= c.sl) return true; if (c.ch || c.sl - b.S < b.v * b.v / 4.4 + 1.5) return false; this.revoke(b, i); return true; } return true; }
  claimAt(a: Agent, j: number): Claim | null { for (const q of a.claims) if (q.j === j) return q; return null; }
  /** may the body wait at the holding point without standing in the way of somebody already authorised? */
  private canHold(a: Agent, q: Claim, h: number): boolean { const C = this.cl[q.j]!; for (const k of C) { if (k.a === a || k.go <= k.in) continue; const Z = this.Z.get(q.c, k.c, a.kind.sc, k.a.kind.sc); if (this.Z.miss) return false; if (!Z || Z.split) continue; if (k.a.S - k.in >= Z.b1) continue; if (h > Z.a0 && k.go - k.in > Z.b0) return false; } return true; }
  /** acceleration for following something `gap` metres ahead that moves with vl */
  follow(a: Agent, gap: number, vl: number, s0 = a.T.s0): number { const A = a.kind.acc * a.T.acc, B = a.kind.brk * a.T.brk, v = a.v; if (gap < .25) return v > .2 ? -7 : -1; if (v < .15 && vl < .6 && gap < s0 + .7 + a.T.react) return -.5; const ss = s0 + Math.max(0, v * a.T.T + v * (v - vl) / (2 * Math.sqrt(A * B))); const x = ss / gap; let r = A * (1 - (v / Math.max(1, a.v0)) ** 4 - x * x); if (vl < v) { const need = -(v * v - vl * vl) / (2 * Math.max(.4, gap - s0 * .6)); if (r < -B * 1.6 && need > -B * 1.2) r = Math.min(-B * 1.2, need); } return r; }
  /** acceleration for standing still in d metres */
  stopIn(a: Agent, d: number, soft = 1): number { const v = a.v; if (d < .12) return v > .05 ? Math.max(-6, -v / .12) : -1; const b = v * v / (2 * d), B = a.kind.brk * a.T.brk * soft; if (d < .5 && v < .3) return -.8; if (b > B * .62) return -b * 1.04; if (b > B * .38) return -.15; const vt = Math.sqrt(2 * B * .7 * d); return v > vt ? -.3 : a.kind.acc * a.T.acc * Math.min(1, (vt - v) / 1.2); }

  /** the same for a driver who decides again only after dt seconds: he must not be past the line by then */
  private halt(a: Agent, d: number, dt: number, soft = 1): number { const r = this.stopIn(a, d, soft); return a.near ? r : Math.min(r, 2 * (Math.max(0, d) - .2 - a.v * dt) / (dt * dt)); }

  /** Sweep the own body along the path, step by step, until it meets the first body that counts. Results in SC; a.guard = somebody is so close that every single move has to be checked */
  scan(a: Agent, H: number) {
    SC.gap = Infinity; SC.v = 0; SC.b = null; a.guard = false;
    if (a.backing?.active) return a.backing.scan(a, this, H, SC);
    const B = this.BP, hl = a.hl, L = a.L, cx = a.cx, cz = a.cz, tx = a.tx, tz = a.tz, y = a.y, av = a.v, v = av > 1.2 ? av : 1.2; ASK[0] = cx + tx * H * .5; ASK[1] = cz + tz * H * .5; ASK[2] = H / 2 + L + 7; const cnt = this.grid.seek(Q); let m = 0, kmin = 1e9;
    for (let i = 0; i < cnt && m < NEAR; i++) { const id = Q[i], k = id * 8, dx = B[k] - cx, dz = B[k + 1] - cz, hb = B[k + 3], d2 = dx * dx + dz * dz, far = H + hb + L; if (d2 > far * far) continue; const dy = B[k + 2] - y; if (dy > 3 || dy < -3 || (dx * tx + dz * tz < -hl - hb - .5 && av > .5)) continue; const b = this.bodies[id]; if (!b || b.a === a) continue; const sp = B[k + 7], g = hl + hb + 1.1 + (av + sp + 1.5) * .17; if (d2 < g * g) a.guard = true;
      const o = b.a, free = !o || o.mode !== Mode.drive, reach = hl + hb + B[k + 6] + 1, d = Math.sqrt(d2); let hw = a.hw + (free ? .3 : this.bikeGap(a, sp)); if (d < reach && obb(cx, cz, tx, tz, hl + .05, hw, b.x, b.z, b.tx, b.tz, hb, b.hw)) /* side by side already: only what gets worse counts */ hw = obb(cx, cz, tx, tz, hl, a.hw + .03, b.x, b.z, b.tx, b.tz, hb, b.hw) ? a.hw - .02 : a.hw + .02; const mv = free && sp > .6, k0 = Math.max(1, Math.floor((d - reach) / (STEP * (mv ? 1 + sp / v : 1))) - 1); if (k0 < kmin) kmin = k0; SI[m] = id; SK[m] = k0; SF[m] = free ? mv ? 2 : 1 : 0; SW[m] = hw; SR[m++] = reach; }
    if (!m) return; const n = Math.min(MAXS, Math.ceil(H / STEP) + 1), back = a.of - hl, wb = a.wb, S0 = a.S, end = a.end, of = a.of; let rx = a.rx, rz = a.rz, i = a.cur, px = cx, pz = cz, ptx = tx, ptz = tz; JH = a.hint;
    for (let k = 1; k < n && m > 0; k++) {
      const S = S0 + k * STEP; if (S > end) break; RG[0] = S - of; i = this.on(a, i); const wx = RG[1], wz = RG[2]; let hx = wx - rx, hz = wz - rz; const h = 1 / (Math.sqrt(hx * hx + hz * hz) || 1); hx *= h; hz *= h; rx = wx - hx * wb; rz = wz - hz * wb; const x = wx + hx * back, z = wz + hz * back;
      if (k >= kmin) { for (let c = 0; c < m; c++) { if (k < SK[c]) continue; const e = SI[c] * 8, t = k * STEP / v, mv = SF[c] === 2; let bx = B[e], bz = B[e + 1]; if (mv) { if (t > 4) { c = this.drop(c, --m); continue; } const b = this.bodies[SI[c]]!; bx += b.vx * t; bz += b.vz * t; } const dx = bx - x, dz = bz - z, R = SR[c]; if (dx * dx + dz * dz > R * R) { if (!mv && dx * hx + dz * hz < -R - 4) c = this.drop(c, --m); continue; } const btx = B[e + 4], btz = B[e + 5], bl = B[e + 3], bw = B[e + 6], hw = SW[c]; /* the box test of geom.ts, here because it is asked a hundred times per driver */ let co = hx * btx + hz * btz, si = hx * btz - hz * btx; if (co < 0) co = -co; if (si < 0) si = -si; let w = dx * hx + dz * hz; if (w < 0) w = -w; if (w > hl + bl * co + bw * si) continue; w = dz * hx - dx * hz; if (w < 0) w = -w; if (w > hw + bl * si + bw * co) continue; w = dx * btx + dz * btz; if (w < 0) w = -w; if (w > bl + hl * co + hw * si) continue; w = dz * btx - dx * btz; if (w < 0) w = -w; if (w > bw + hl * si + hw * co) continue;
          let lo = 0, hi = 1; for (let r = 0; r < 4; r++) { const u = (lo + hi) / 2, y1 = 1 - u; if (obb(px * y1 + x * u, pz * y1 + z * u, ptx * y1 + hx * u, ptz * y1 + hz * u, hl, hw, bx, bz, btx, btz, bl, bw)) hi = u; else lo = u; } const b = this.bodies[SI[c]]!, gap = (k - 1 + lo) * STEP, sp = B[e + 7], along = b.vx * hx + b.vz * hz, free = SF[c] > 0; c = this.drop(c, --m); if (!free && !this.counts(a, b, gap, sp, along, v, x, z, hx, hz, hw)) continue; if (gap < SC.gap) { SC.gap = gap; SC.v = Math.max(0, along); SC.b = b; } }
        if (SC.b) return; }
      px = x; pz = z; ptx = hx; ptz = hz; } }
  private drop(c: number, m: number): number { SI[c] = SI[m]; SK[c] = SK[m]; SF[c] = SF[m]; SW[c] = SW[m]; SR[c] = SR[m]; return c - 1; }
  /** Do I have to wait for this vehicle, gap metres ahead on my way? Those who drive after me do not count, nor those who will be gone by then */
  private counts(a: Agent, b: Body, gap: number, sp: number, along: number, v: number, x: number, z: number, hx: number, hz: number, hw: number): boolean {
    const o = b.a!, rel = this.order(a, o); if (rel < 0) { if (gap > 2.2 || sp > 1) return false; } else if (rel > 0 && gap > 3.5) return false; if (o !== a.lead && sp > .8 && along < sp * .5) { const t = gap / v, bx = b.x + b.vx * t, bz = b.z + b.vz * t; if (gap > 1.5 && !obb(x, z, hx, hz, a.hl, hw, bx, bz, b.tx, b.tz, b.hl, b.hw)) return false; } if ((o.block === a.body || (o.block === a && o !== a.lead)) && this.first(a, o) && (gap > .3 || a.still < 3) && gap > .6) return false; return true; }
  /** who goes first at a junction both use: < 0 a before b, > 0 b before a, 0 no relation */
  order(a: Agent, b: Agent): number { for (const q of a.claims) { if (q.go <= q.in) return 0; for (const k of b.claims) if (k.j === q.j) { if (k.go <= k.in) return -1; if (q.prev === k.prev) return 0; const Z = this.Z.get(q.c, k.c, a.kind.sc, b.kind.sc); if (!Z || Z.split) return 0; return this.ahead(a, q, b, k, Z) ? -1 : 1; } } return 0; }
  /** do I (a on q) go before b (on k)? Order of authority; where two lanes become one, whoever is already on the common ground and further ahead */
  private ahead(a: Agent, q: Claim, b: Agent, k: Claim, Z: Zone): boolean { if (Z.merge) { const ia = a.S - q.in >= Z.a0 + .3, ib = b.S - k.in >= Z.b0 + .3; if (ia && ib) { const d = (q.out - a.S) - (k.out - b.S); return d < 0 || (d === 0 && a.id < b.id); } if (ia !== ib) return ia; } const mine = this.ord(q, Z.a0), his = this.ord(k, Z.b0); return mine < his || (mine === his && a.id < b.id); }
  /** order number of a passage for ground that begins z metres after the line */
  private ord(q: Claim, z: number): number { const h = q.hs; for (let i = 0; i < h.length; i += 2) if (z < h[i]) return h[i + 1]; return q.go > q.out ? q.q2 : Infinity; }
  /** tie-break when two vehicles stand in each other's way */
  private first(a: Agent, b: Agent): boolean { const f = (b.cx - a.cx) * a.tx + (b.cz - a.cz) * a.tz, h = (a.cx - b.cx) * b.tx + (a.cz - b.cz) * b.tz; return Math.abs(f - h) > .5 ? f < h : a.id < b.id; }

  /** one decision of the driver */
  control(a: Agent, dt: number) {
    this.stat.control++; const g = this.g, v = a.v; a.block = null; if (a.horizon < a.S + Math.max(30, v * 7)) this.extend(a); while (a.claims.length && a.S - a.L > a.claims[0].out + .3) { const q = a.claims.shift()!, L = this.cl[q.j]!; const n = L.indexOf(q); if (n >= 0) { L[n] = L[L.length - 1]; L.pop(); } }
    if (a.mode === Mode.drive) {
      const next = a.segs[a.cur + 1];
      if (!a.backing && next && next.o - a.S < 28 &&
          (g.turn[next.l] === TURN.reverse || g.turn[next.l] === TURN.uturn)) {
        const path = this.Z.backout(next.l);
        if (path) a.backing = new Backing(path, next);
      }
      a.backing?.control(a, this);
    }
    const seg = a.segs[a.cur];
    // an authority nobody uses is given back, else others wait for somebody who cannot drive
    if (a.still > 3 && a.want <= 0) { const i = this.unused(a); if (i >= 0) this.revoke(a, i); }
    // desired speed here and in the curves ahead
    const F = a.T.vf * a.vfMul, big = a.kind.sc === 3 ? .82 : a.kind.sc === 2 ? .92 : 1, cf = (.88 + a.T.push * .22) * big * a.cfMul; let v0 = Math.min(a.kind.vmax, a.speedCap, g.v[seg.l] * F); const look = v * v / 2.6 + 6, B = 1.5 * a.T.brk; let acc = 1e9, why: Why = Why.free; for (let i = a.cur; i < a.segs.length; i++) { const q = a.segs[i]; if (q.a - a.S > look) break; const lim = Math.min(g.v[q.l] * F, a.kind.vmax); if (i > a.cur && lim < v) { const d = Math.max(.5, q.a - a.S), r = (lim * lim - v * v) / (2 * d); if (r < -B * .6 && r < acc) { acc = r; } } if (g.vmin[q.l] * cf >= v0 && g.vmin[q.l] * cf >= v) continue; let k = g.seg(q.l, Math.max(0, a.S - q.o)); const e = g.off[q.l + 1]; for (; k < e; k++) { const S = q.o + g.cum[k], d = S - a.S; if (d > look) break; const vc = g.vc[k] * cf; if (vc >= 40) continue; if (d < 2) { if (vc < v0) v0 = vc; } else if (vc < v) { const r = (vc * vc - v * v) / (2 * d); if (r < -B * .55 && r < acc) acc = r; } } }
    if (a.backing) v0 = Math.min(v0, a.backing.speed(a));
    a.v0 = Math.max(v0, a.backing ? .2 : .5); const A = a.kind.acc * a.T.acc; let free = v <= a.v0 ? A * (1 - (v / a.v0) ** 4) : Math.max(-B, -(v - a.v0) * .9); if (free < acc) acc = free;
    // the vehicle in front
    this.leader(a, look + 30); if (a.lead) { const r = this.follow(a, a.gap, a.leadV, a.chgWant && a.chgSince > .5 && !a.side ? Math.max(a.T.s0, 5.4) : a.T.s0); if (r < acc) { acc = r; why = Why.leader; a.block = a.lead; } if (!a.near) { /* half a second or more until he decides again: never faster than what still stops behind the one in front (Gipps) */ const b = 2.6 * dt, vs = Math.sqrt(b * b + a.leadV * a.leadV + 5.2 * Math.max(0, a.gap - 1)) - b; if (v + acc * dt > vs) { acc = (vs - v) / dt; why = Why.leader; a.block = a.lead; } } }
    // somebody wants in: leave him a gap
    if (a.letIn) { const b = a.letIn; if (this.time > a.letT || b.mode !== Mode.drive || b.side || !b.chgWant) a.letIn = null; else { const d = (b.cx - b.tx * b.hl - a.cx - a.tx * a.hl) * a.tx + (b.cz - b.tz * b.hl - a.cz - a.tz * a.hl) * a.tz; if (d > -a.L - b.L && d < 16) { const r = Math.max(-1.6 * a.T.brk, d > 0 ? this.follow(a, Math.max(.3, d), b.v, 1.3) : v > 1.5 ? -1.2 : -.6); if (r < acc) { acc = r; why = Why.merge; a.block = b; } } else a.letIn = null; } }
    // junctions
    const was = a.why as Why, idle = a.still > 3 && a.want <= 0 && (was === Why.leader || was === Why.order || was === Why.body || was === Why.ped || was === Why.stop || was === Why.obstacle); a.why = Why.free; const go = this.authority(a, idle); if (go < 1e8) { const d = go - a.S, r = this.halt(a, d, dt); if (d < v * v / 2 + 40 && r < acc) { acc = r; why = a.why === Why.free ? Why.signal : a.why; } }
    // those who were authorised before me go first
    for (let i = 0; i < a.claims.length; i++) { const q = a.claims[i]; if (q.go <= q.in) break; const C = this.cl[q.j]!, sA = a.S - q.in; if (C.length < 2) continue; for (let n = 0; n < C.length; n++) { const k = C[n], b = k.a; if (b === a || k.go <= k.in) continue; const Z = this.Z.get(q.c, k.c, a.kind.sc, b.kind.sc); if (!Z) continue; const sK = b.S - k.in; if (sK >= Z.b1 || sA >= Z.a1) continue;
        if (Z.split) { const beside = sK - b.L < sA && sA - a.L < sK; if (beside && (a.kind.two || b.kind.two) && Math.abs((b.cz - a.cz) * a.tx - (b.cx - a.cx) * a.tz) > a.hw + b.hw + .14) continue; /* there is room for both */ if (beside ? this.ord(k, 0) < this.ord(q, 0) : sK > sA && sK > -g.len[k.prev] - .01 /* else still in different arms of the junction before: its order counts */) { /* side by side (motorcycles at the line): whoever was allowed first */ const r = this.follow(a, sK - b.L - sA, b.v); if (r < acc) { acc = r; why = Why.leader; a.block = b; } } continue; }
        if (this.ahead(a, q, b, k, Z)) continue; if (k.go - k.in < Z.b1 - .05) { if (k.go - k.in <= Z.b0 + .05) continue; } if (q.go - q.in <= Z.a0 + .05) continue; let r = 1e9;
        if (Z.merge) { const gp = (q.out - a.S) - (k.out - (b.S - b.L)); if (gp > .5) r = this.follow(a, gp, b.v, 1.6); else if (sA < Z.a0) r = this.stopIn(a, Z.a0 - sA - .3); else r = v > b.v * .7 ? -1.5 : 0; }
        else if (sA < Z.a0 - .05) { const d = Z.a0 - sA - .35, tc = b.v < .25 ? 99 : timeTo(Z.b1 - sK, b.v, 1, Math.max(b.v0, b.v)) + .25, ta = v < .2 ? timeTo(d, v, A, a.v0) : d / v; if (ta < tc) { r = v > 1.5 && tc < 8 ? Math.max(2 * (d - v * tc) / (tc * tc), -v * v / (2 * Math.max(.2, d))) : this.stopIn(a, d); } if (b.v < 9 && v * v > 5.4 * Math.max(.05, d)) r = Math.min(r, -v * v / (2 * Math.max(.15, d))); /* never faster than what still stops in front of him */ } if (r < acc) { acc = r; why = Why.order; a.block = b; } } }
    // whatever really is in the way
    if (a.near) { this.scan(a, Math.min(62, v * v / 4.2 + v * 1.1 + 6)); if (SC.b) { const s0 = SC.b.a === a.lead && a.lead ? a.T.s0 : .9 + a.T.s0 * .35, r = this.follow(a, SC.gap, SC.v, s0); if (r < acc) { acc = r; why = SC.b.a === a.lead && a.lead ? Why.leader : Why.body; a.block = SC.b; } } }
    // If a planned turn needs the next lane, brake while there is still
    // room to merge. At the stop line a change is no longer legal.
    if (a.end === seg.b && a.chgWant && a.route && a.ri < a.route.length &&
        (a.task || a.siren) && !a.side && !(g.flags[seg.l] & LF.ring)) {
      const room = Math.min(14, g.len[seg.l] * .5) + this.Z.pre[seg.l];
      const slow = this.halt(a, a.end - a.S - room, dt);
      if (slow < acc) { acc = slow; why = Why.merge; }
    }
    // end of the road
    if (a.end < 1e8) { const d = a.end - a.S - .5; if (g.flags[a.segs[a.segs.length - 1].l] & LF.despawn || (a.route === null && a.dest < 0 && !g.so)) { if (a.end - a.S < 1) { a.arrived = true; } } else { const r = this.halt(a, d, dt); if (r < acc) { acc = r; why = Why.end; } if (d < 2 && v < .3) a.arrived = true; } } if (a.stopAt < 1e8) { const r = this.halt(a, a.stopAt - a.S, dt, .85); if (r < acc) { acc = r; why = Why.stop; } }
    // no way through for more than a minute: another way
    if (a.waited > 65 && !a.route && a.claims.length && a.claims[0].go <= a.claims[0].in && ((a.why as Why) === Why.exit || (a.why as Why) === Why.yield) && this.time > a.avoidT + 40 && g.so[a.lane + 1] - g.so[a.lane] > 1 && !g.kind[a.lane]) { a.avoid = a.claims[0].c; a.avoidT = this.time + 50; if (this.replan(a)) { a.waited = 20; this.stat.reroute++; } }
    a.why = why; a.want = acc; if (!a.backing?.active && ++a.beat % (a.near ? 4 : 3) === 0) this.lanes(a, dt * (a.near ? 4 : 3)); this.signal(a); if (a.still > 5 && !a.backing?.active) this.unblock(a, dt); this.extra?.(a, dt); if (a.v < .25) { a.waited += dt; a.still += dt; } else { a.still = 0; if (a.v > 2.5) a.waited = Math.max(0, a.waited - dt * 3); }
  }

  /** indicators: lane changes set them directly, turns from the path ahead */
  private signal(a: Agent) { if (a.stopWhy || a.ind === 2) return; if (a.side || a.chgWant) return; const t = 18 + a.v * 3; let ind: -1 | 0 | 1 = 0; for (const q of a.claims) { if (q.in - a.S > t) break; const k = this.g.turn[q.c]; if (a.S > q.out + 1) continue; if (k === TURN.left || k === TURN.uturn) { ind = -1; break; } if (k === TURN.right) { ind = 1; break; } if (k === TURN.slightLeft && this.g.rn[this.g.road[q.prev]] > 1) { ind = -1; break; } if (k === TURN.slightRight || (k === TURN.merge && q.in - a.S < 25)) { ind = k === TURN.merge ? -1 : 1; break; } } a.ind = ind; }
  /** the agent that a waits for */
  blocker(a: Agent): Agent | null { const b: any = a.pin > 2 && a.why === Why.free ? a.pinB /* wants to go, but its body would touch this one at the first move */ : a.block; return !b ? null : b.claims ? b : b.a ?? null; }
  /** two vehicles in each other's way: the one that is less far reverses, after a while the other one. Several in a ring: see knot() */
  private unblock(a: Agent, dt: number) {
    const pinned = a.why === Why.free && a.pin > 2; if (a.rev < 1e8 || (a.why !== Why.body && a.why !== Why.order && a.why !== Why.leader && !pinned)) return; const b = this.blocker(a); if (!b || b.mode !== Mode.drive || b.rev < 1e8) return; if (this.blocker(b) !== a) { if ((a.beat & 7) === 0 && a.still > 6 && this.time > a.knotT) this.knot(a); return; } if (!a.near) return; const wait = 5 + a.id % 5 + (this.first(a, b) ? 14 : 0); if (a.still < wait) return; if (a.why === Why.order && this.time > a.knotT && this.swap(a, b)) { a.knotT = b.knotT = this.time + 7; this.stat.knots++; return; } this.reverse(a);
  }
  private reverse(a: Agent) { const q = a.segs[a.cur]; a.rev = this.narrow[q.l] ? Math.max(q.o - 2, a.S - 60) : a.S - 3.5 - (a.id % 3); a.revT = this.time; a.revN = 0; this.stat.backoff++; }
  /** Everybody waits for the next one and the last one for the first. The ring opens where somebody only waits for his turn: the two change places in the order. If all of them stand in each other's way, one goes back a little */
  private knot(a: Agent) {
    let x = a, n = 0; do { const y = this.blocker(x); if (!y || y.mode !== Mode.drive || y.v > .1 || y.still < 2.5 || y.rev < 1e8 || ++n > 9) return; x = y; } while (x !== a);
    let done = false; do { const y = this.blocker(x)!; if (!done && x.why === Why.order && this.swap(x, y)) done = true; x = y; } while (x !== a); if (!done && (a.why !== Why.body || a.still < 9 + a.id % 9 || !a.near)) return; if (!done) this.reverse(a); this.stat.knots++; do { x.knotT = this.time + 7; x = this.blocker(x)!; } while (x !== a); }
  /** a goes before b now, provided b has not yet reached the ground they share */
  private swap(a: Agent, b: Agent): boolean { for (const q of a.claims) { if (q.go <= q.in) return false; for (const k of b.claims) if (k.j === q.j && k.go > k.in) { const Z = this.Z.get(q.c, k.c, a.kind.sc, b.kind.sc); if (!Z || Z.split || Z.merge && b.S - k.in >= Z.b0 + .3 || b.S - k.in >= Z.b0 + .1) continue; const mine = this.ord(q, Z.a0), his = this.ord(k, Z.b0); if (!(his < mine) || mine === Infinity) continue; this.number(q, Z.a0, his); this.number(k, Z.b0, mine); return true; } } return false; }
  private number(q: Claim, z: number, n: number) { const h = q.hs; for (let i = 0; i < h.length; i += 2) if (z < h[i]) { h[i + 1] = n; return; } q.q2 = n; }
  /** drive backwards along the own trail, beyond it along the path */
  private back(a: Agent, dt: number) {
    if (a.S <= a.rev || a.S - a.of - a.wb - .5 <= a.segs[0].a) { a.v = 0; if (this.time - a.revT > 5 + a.id % 4) a.rev = Infinity; return; } const v = Math.min(1.7, (this.time - a.revT) * .8), S = a.S - v * dt, SF = S - a.of, q = a.segs[a.segAt(SF)], P = TMP; this.g.point(q.l, SF - q.o, P, this.offAt(a, SF, q)); let rx: number, rz: number; const t = a.trailAt(S); if (t >= 0) { rx = a.trail![t * 3 + 1]; rz = a.trail![t * 3 + 2]; } else { const S2 = SF - a.wb, r = a.segs[a.segAt(S2)], p2 = this.g.point(r.l, S2 - r.o, TP2, this.offAt(a, S2, r)); const k = Math.min(1, v * dt * .35); rx = a.rx - a.tx * v * dt; rz = a.rz - a.tz * v * dt; rx += (p2.x - rx) * k; rz += (p2.z - rz) * k; } { const hx = P.x - rx, hz = P.z - rz, h = Math.hypot(hx, hz) || 1; rx = P.x - hx / h * a.wb; rz = P.z - hz / h * a.wb; }
    const hx = (P.x - rx) / a.wb, hz = (P.z - rz) / a.wb, d = a.of - a.hl; const hit = this.hits(a, P.x + hx * d - hx * .25, P.z + hz * d - hz * .25, hx, hz, -.02); if (hit) { a.v = 0; const o = hit.a; /* the one behind me has to go back first */ if (o && o.mode === Mode.drive && o.rev > 1e8 && o.v < .1 && o.still > 2.5 && a.revN < 7 && (o.cx - a.cx) * a.tx + (o.cz - a.cz) * a.tz < 0 && o.S - o.of - o.wb - 3 > o.segs[0].a) { o.rev = o.S - (a.S - a.rev) - .6; o.revT = this.time; o.revN = a.revN + 1; a.revT = Math.max(a.revT, this.time - 1.5); this.stat.backoff++; } if (this.time - a.revT > 6) a.rev = Infinity; return; } a.S = S; a.v = 0; a.fx = P.x; a.fz = P.z; a.rx = rx; a.rz = rz; this.fromAxles(a, P); while (a.cur > 0 && S < a.segs[a.cur].a) a.lane = a.segs[--a.cur].l; this.syncOcc(a); this.moveBody(a); a.lastMove = this.time; a.reverse = true;
  }
  /** move the vehicle for dt seconds */
  integrate(a: Agent, dt: number) {
    a.reverse = !!a.backing?.reverse; if (a.rev < 1e8) { this.back(a, dt); return; }
    const w = a.want < -8.5 ? -8.5 : a.want > a.kind.acc * 1.5 ? a.kind.acc * 1.5 : a.want, j = w < a.acc ? (w < -3.2 ? 28 : 7) : 5; const da = w - a.acc, m = j * dt; a.acc += da > m ? m : da < -m ? -m : da; let v = a.v + a.acc * dt; if (v < 0 || (v < .06 && a.want <= 0)) { v = 0; if (a.acc < 0) a.acc = 0; } a.braking = a.acc < -.45 || (v < .3 && a.want <= 0); const ds = (a.v + v) * .5 * dt; a.v = v; if (ds > 1e-5) { if (this.advance(a, ds)) { a.lastMove = this.time; a.pin = 0; } else { a.v = 0; a.acc = 0; a.pin += dt; } }
  }
  private listOf(a: Agent) { return a.lod === 0 ? this.near : a.lod === 1 ? this.mid[a.slot] : this.low[a.slot]; }
  private unlist(a: Agent) { if (a.idx < 0) return; const L = this.listOf(a), e = L[L.length - 1]; L[a.idx] = e; e.idx = a.idx; L.pop(); a.idx = -1; }
  /** detail of an agent: 0 full, 1 visible in the distance, 2 out of sight */
  detail(a: Agent, k: 0 | 1 | 2) { if (a.lod === k) return; this.unlist(a); a.lod = k; const near = k === 0; if (near !== a.near) { a.near = near; if (near && a.body) { this.align(a); this.moveBody(a); } } a.every = near ? 4 : k === 1 ? 16 : 24; this.rot++; a.slot = near ? 0 : k === 1 ? this.rot & 15 : this.rot % 24; const L = this.listOf(a); a.idx = L.length; L.push(a); a.moved = this.time; }
  private move(a: Agent) { const dt = this.time - a.moved; a.moved = this.time; if (a.mode !== Mode.drive) return; if (a.arrived) { this.leave(a); return; } if (dt < .05 || a.near) for (let r = dt; r > 1e-6; r -= .1) this.integrate(a, Math.min(.1, r)); else this.glide(a, dt); }
  /** nobody is close enough to see it: the speed in small steps, the place in one */
  private glide(a: Agent, dt: number) { if (a.backing || a.rev < 1e8) { for (let r = dt; r > 1e-6; r -= .1) this.integrate(a, Math.min(.1, r)); return; } a.reverse = false; if (a.v === 0 && a.want <= 0) { a.acc = 0; a.braking = true; return; } let ds = 0, v = a.v, acc = a.acc; const w = a.want < -8.5 ? -8.5 : a.want > a.kind.acc * 1.5 ? a.kind.acc * 1.5 : a.want, n = Math.ceil(dt / .1), h = dt / n; for (let i = 0; i < n; i++) { const j = (w < acc ? (w < -3.2 ? 28 : 7) : 5) * h, da = w - acc; acc += da > j ? j : da < -j ? -j : da; let u = v + acc * h; if (u < 0 || (u < .06 && a.want <= 0)) { u = 0; if (acc < 0) acc = 0; } ds += (v + u) * .5 * h; v = u; } a.v = v; a.acc = acc; a.braking = acc < -.45 || (v < .3 && a.want <= 0); if (ds > 1e-5 && this.advance(a, ds)) a.lastMove = this.time; }
  /** One tick. Near vehicles move every tick and decide 15 times a second (7 times when they stand or are far down the street), visible ones in the distance move every 8 ticks and decide every 16 (from 420 m on, and when they stand, every 32), hidden ones every 24 (from 300 m on 48) */
  step(dt: number) {
    this.time += dt; const t = ++this.tick; this.Z.budget = this.Z.slice; const N = this.near; for (let i = 0; i < N.length; i++) { const a = N[i]; if (((t + a.id) & (a.every - 1)) === 0 && (a.mode === Mode.drive || (a.mode === Mode.sim && !a.free))) { this.control(a, dt * a.every); a.every = a.still > 4 && a.dist > 22 && (a.why === Why.signal || a.why === Why.leader) ? 16 : a.dist > (a.inView ? 95 : 35) || a.still > 1.5 && a.dist > 9 ? 8 : 4; } } for (let i = N.length - 1; i >= 0; i--) if (N[i]) this.move(N[i]);
    const M = this.mid[t & 15]; for (let i = M.length - 1; i >= 0; i--) { const a = M[i]; if (a.mode !== Mode.drive) continue; const slow = a.dist > 420 || a.still > 3; if (!slow || (t >> 4) + a.id & 1) this.control(a, dt * (slow ? 32 : 16)); } for (let k = t & 7; k < 16; k += 8) { const L = this.mid[k]; for (let i = L.length - 1; i >= 0; i--) { const a = L[i]; if (!a) continue; this.move(a); if (a.lit >= 0) this.seen?.(a); } }
    const W = this.low[t % 24], turn = Math.floor(t / 24); for (let i = W.length - 1; i >= 0; i--) { const a = W[i]; if (!a) continue; const slow = a.dist > 300 || a.still > 2.5; if (slow && turn + a.id & 1) continue; if (a.mode === Mode.drive) this.control(a, dt * (slow ? 48 : 24)); this.move(a); }
  }
  /** end of the path reached */
  leave(a: Agent) { const l = a.segs[a.segs.length - 1].l; if (a.keep) { /* somebody's orders: waits for the next one */ a.arrived = false; if (a.end - a.S < .6) a.v = 0; return; } if (this.g.flags[l] & LF.despawn) { this.stat.out++; this.remove(a, 'out'); } else { this.stat.arrived++; this.remove(a, 'arrived'); } }

  // ================================================================= lane changes
  /** seconds from lane l to the destination, 1e6 when the lane does not lead there */
  readonly obst = new Map<number, { s0: number; s1: number; w: number; b: Body | null }[]>(); /** seconds lost behind things that stand in lane l ahead of me */
  private jam(a: Agent, l: number): number { const O = this.obst.get(l); if (!O) return 0; const q = a.segs[a.cur], s = this.g.across(q.l, a.S - q.o, l); let c = 0; for (const o of O) if (o.s1 > s - a.L && o.s0 - s < 90) c += o.w; return c; }
  laneCost(a: Agent, l: number): number { return this.wayCost(a, l) + (this.obst.size ? this.jam(a, l) : 0) + (a.line ? a.line.lc(l) : 0); }
  private wayCost(a: Agent, l: number): number {
    const g = this.g;
    if (a.route && (a.ri < a.route.length || a.dest < 0)) {
      // extend() advances ri past the planned turns, even before the
      // driver has taken them. Price lanes at the current approach.
      let from = a.ri;
      const end = a.segs[a.cur].b;
      for (let i = a.claims.length - 1; i >= 0 && from > 0; i--) {
        const c = a.claims[i];
        if (c.in < end - .01 || g.road[c.prev] !== g.road[g.pred[g.po[a.route[from - 1]]]]) break;
        from--;
      }
      const k = this.routeIndex(a, l, from);
      if (k < 0) return a.ri >= a.route.length ? (a.last >= 0 && g.road[a.last] === g.road[l] ? 5 * Math.abs(l - a.last) : 0) : 1e6;
      const want = g.road[g.succ[g.so[a.route[k]]]];
      for (let e = g.so[l]; e < g.so[l + 1]; e++) {
        const m = g.succ[g.so[g.succ[e]]];
        if (g.road[m] !== want) continue;
        const next = a.route[k + 1];
        if (next === undefined || g.len[m] >= 60) return 0;
        const through = g.pred[g.po[next]];
        if (through === m || g.road[through] !== want) return 0;
        // Adjacent lanes on short roundabout segments can lead to
        // different exits. Treat this as a required lane change on the
        // approach, before the driver commits to entering the circle.
        return (g.flags[m] & LF.ring ? 32 : 4) * Math.abs(through - m);
      }
      return 1e6;
    }
    const F = a.dest >= 0 ? this.host.field?.(a.dest) : null; if (!F) return 0; let b = 1e6; for (let e = g.so[l]; e < g.so[l + 1]; e++) { const t = this.toll(a, F, g.succ[e]); if (t < b) b = t; } return b; }
  /** which lane would I like to be in; tries to go there */
  lanes(a: Agent, dt: number) {
    const g = this.g, q = a.segs[a.cur], l = q.l, r = g.road[l]; if (r < 0 || g.rn[r] < 2 || a.side || a.pull) { if (r < 0 && !a.side) a.chgWant = 0; return; } const left = q.b - this.Z.pre[l] - a.S, b = g.r0[r], n = g.rn[r], cl = this.claimAfter(a, q.b); if (cl && cl.go > cl.in && (cl.ch || a.S > cl.sl - a.v * a.v / 4.4 - .4)) { a.chgWant = 0; return; }
    const bus = a.kind.role === 'bus' || a.kind.role === 'brt'; const C = this.laneCost(a, l); let best = l, bc = C; for (let m = b; m < b + n; m++) { if (m === l || (g.flags[m] & LF.bus && !bus)) continue; const c = this.laneCost(a, m) + 1.3 * Math.abs(m - l); if (c < bc - (best === l ? 3 : 0)) { bc = c; best = m; } } const gain = C - bc; const since = this.time - a.chgAt;
    if (best !== l && gain > 3) { const dir = best > l ? 1 : -1, d = Math.abs(best - l), must = gain > 18; a.chgWant = dir; const room = Math.max(12, 32 * d + a.v * 2.5), u = must ? Math.min(1, Math.max(0, 1.25 - (left - 8) / (room * 2.2))) : .1; if (since > (must ? 1.2 : 4) && left > (g.flags[l] & LF.ring ? 1 : 5)) { if (left < room * 2.5 || since > 5) a.ind = dir as 1 | -1; if (this.change(a, l + dir, u)) return; } if (must) { a.chgSince += dt; if (left < 45 && a.chgSince > 1 && a.near) { const want = a.kind.brk * .5; if (a.want > -.2 && a.v > 5 && left < 30) a.want = Math.min(a.want, -want); } return; } } else { a.chgWant = 0; a.chgSince = 0; }
    // a ring at a standstill: over to the other lane
    if (g.flags[l] & LF.ring && a.still > 1.5 && a.lead && left > .8) for (const m of [l + 1, l - 1]) if (m >= b && m < b + n && this.laneCost(a, m) - C < 25) { a.ind = m > l ? 1 : -1; if (this.change(a, m, .8)) return; }
    // faster lane
    if (since < 7 - a.T.push * 4 || left < 45 + a.v * 2 || a.v0 < 4 || a.kind.sc === 3) return; const slow = a.lead && a.gap < 12 + a.v * 2.2 && a.leadV < a.v0 * (.66 + a.T.push * .22); if (!slow) return; let top = a.leadV + 1.3 + (1 - a.T.push) * 1.6, to = -1; for (const d of [-1, 1]) { const m = l + d; if (m < b || m >= b + n || (g.flags[m] & LF.bus && !bus)) continue; if (this.laneCost(a, m) - C > 6 + left / 40) continue; const o = a.S - g.across(l, a.S - q.o, m); const G = this.gaps(a, m, o); const vm = G.ga > 14 + a.v * 2.4 ? a.v0 : Math.min(a.v0, G.va + G.ga * .06); if (vm > top) { top = vm; to = m; } } if (to >= 0) { a.ind = to > l ? 1 : -1; this.change(a, to, .12); }
  }
  private claimAfter(a: Agent, S: number): Claim | null { for (const q of a.claims) if (q.in >= S - .01) return q; return null; }
  /** nearest vehicles ahead of / behind S0 on lane t (S measured on a's path if it were on t with origin o) */
  private gaps(a: Agent, t: number, o: number) { let ga = Infinity, gb = Infinity, va = 0, vb = 0, A: Agent | null = null, B: Agent | null = null; const S = a.S, look = (l: number, o: number) => { const q = this.occ[l]; if (q) for (const e of q) { const b = e.a; if (b === a) continue; const f = o + b.S - e.o; if (f > S) { const d = f - b.L - S; if (d < ga) { ga = d; va = b.v; A = b; } } else { const d = S - a.L - f; if (d < gb) { gb = d; vb = b.v; B = b; } } } }; look(t, o); const g = this.g; if (o + g.len[t] - S < 25) for (let e = g.so[t]; e < g.so[t + 1]; e++) { const c = g.succ[e]; look(c, o + g.len[t]); const m = g.succ[g.so[c]]; if (m !== undefined && g.len[c] < 20) look(m, o + g.len[t] + g.len[c]); } if (S - a.L - o < 30) for (let e = g.po[t]; e < g.po[t + 1]; e++) { const c = g.pred[e]; look(c, o - g.len[c]); const m = g.pred[g.po[c]]; if (m !== undefined && g.len[c] < 25) look(m, o - g.len[c] - g.len[m]); } return { ga, gb, va, vb, A, B }; }
  /** try to move over to lane t (a direct neighbour). urgency 0..1 */
  change(a: Agent, t: number, urgency = 0, test = false): boolean {
    const g = this.g, i = a.cur, q = a.segs[i]; if (g.kind[q.l] || g.road[t] !== g.road[q.l] || a.side) return false; const ni = a.claims.findIndex(c => c.in >= q.b - .01), nx = ni >= 0 ? a.claims[ni] : null; if (nx && nx.go > nx.in && (nx.ch || a.S > nx.sl - a.v * a.v / 4.4 - .4)) return false; const s = a.S - q.o, st = g.across(q.l, s, t); if (st > g.len[t] - this.Z.pre[t] - 1.5) return false; if (a.lead && a.leadV < 2.5 && a.gap < 4.9 && a.v < 3 && !a.kind.two && a.near) return false; /* no room to pull out behind him */ const o = a.S - st, G = this.gaps(a, t, o), v = a.v, u = 1 - urgency * .72; const fa = 1.2 + 1.3 * u + Math.max(0, v * .55 * u + (v - G.va) * (v - G.va > 0 ? 1.1 : 0)), fb = 1.1 + 1.3 * u + Math.max(0, G.vb * .55 * u + Math.max(0, G.vb - v) ** 2 / 3.4);
    if (G.ga < fa || G.gb < fb) {
      const B = G.B;
      if (!test && a.task && a.why === Why.merge) a.block = G.ga < fa ? G.A : B;
      if (B && !test && urgency > .3 && G.gb < 14 && B.v < 9 && !B.siren && !B.letIn &&
          this.time > B.letT + 9 && (B.T.polite > .25 + (a.id % 7) * .09 || a.chgSince > 5 || B.v < 1)) {
        B.letIn = a;
        B.letT = this.time + 2.5;
      }
      return false;
    }
    const p = g.point(q.l, s, TMP), px = p.x, pz = p.z, n = g.project(t, px, pz, st, 15), w = n.lat, off = a.off(a.S), D = Math.max(9, Math.min(44, 7 + v * 2.6)); if (a.near) { const far = a.S + a.L; if (this.sideBlocked(a, t, n.s)) return false; } if (test) return true; if (G.gb < 60 && !this.cutIn(G.B, g.jt[t])) return false;
    if (ni >= 0) { this.revoke(a, ni); this.dropClaims(a, ni); } a.segs.length = i + 1; const old = { l: q.l, o: q.o }; a.filter = 0; a.passB = null; q.b = a.S; a.segs.push({ l: t, o: a.S - n.s, a: a.S, b: a.S - n.s + g.len[t] }); a.shift(a.S, a.S, off + w); a.kn.push(a.S, a.S + D, a.home); a.side = { l: old.l, o: old.o, until: a.S + D * .72 + a.L }; a.cur = i + 1; a.lane = t; a.ind = t > old.l ? 1 : -1; a.chgAt = this.time; a.chg = t > old.l ? 1 : -1; if (a.route) { a.ri = Math.max(0, a.ri - 14); for (let k = a.ri; k < a.route.length; k++) if (g.road[g.pred[g.po[a.route[k]]]] === g.road[t]) { a.ri = k; break; } } this.syncOcc(a); this.extend(a); this.stat.changes++; return true;
  }
  /** any body beside the car on the target lane */
  private sideBlocked(a: Agent, t: number, s: number): boolean { const p = this.g.point(t, s - a.hl, TP2); const B = this.BP, n = this.grid.query(p.x, p.z, a.hl + 7, Q); for (let i = 0; i < n; i++) { const k = Q[i] * 8, dx = B[k] - p.x, dz = B[k + 1] - p.z, R = a.hl + B[k + 3] + 2.4; if (dx * dx + dz * dz > R * R) continue; const b = this.bodies[Q[i]]; if (!b || b.a === a || Math.abs(b.y - a.y) > 2.4) continue; if (obb(p.x, p.z, p.tx, p.tz, a.hl + .8, a.hw + .15, b.x, b.z, b.tx, b.tz, b.hl, b.hw)) return true; } return false; }
}
const OL = new Int32Array(64), OO = new Float64Array(64); let HOLD = -1; const STEP = 1.4, MAXS = 48, NEAR = 128, /** scan: body, first step at which it can be reached, 0 lane vehicle 1 standing 2 moving freely, half width of my corridor, reach */ SI = new Int32Array(NEAR), SK = new Int32Array(NEAR), SF = new Uint8Array(NEAR), SW = new Float64Array(NEAR), SR = new Float64Array(NEAR); /** Numbers that go in and out of the tight loops; a call with numbers as arguments packs every one of them into a little object. 0 place on the path → 1 x, 2 z, 3 4 heading, 5 height, 6 slope */ const RG = new Float64Array(8); let JH = 0;
export const SC = { gap: Infinity, v: 0, b: null as Body | null }; const N = { fx: 0, fz: 0, rx: 0, rz: 0, tx: 0, tz: 1, cx: 0, cz: 0 };
