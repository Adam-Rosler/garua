// Public transport. Buses, combis and the rapid-transit line drive their real routes from stop to stop, from dawn to late in the evening. Far away a bus is only a number that moves along its line; near the viewer
// it becomes a vehicle of the simulation: it pulls in, opens its doors, waits for the people, and drives on. Combis carry a tout who hangs out of the door, steps down at the stop and hurries the driver when a rival comes up behind.
import type { Traffic } from './index'; import type { BusLine, BusStop } from '../nav'; import { LanePoint, LF, RC } from '../nav/graph'; import { ROUTE_WILD } from '../nav/route'; import { Agent, Mode, Why } from './agent'; import { kindOf, type Kind, type Role } from './kinds'; import { Stand, type Rider } from './people'; import type { Eye } from './population'; import { bark, speak } from './voice'; import { Aisle } from './aisle'; import { DOWN, FARE, NOFARE, STEPS, TICKET, TOUT, type Line } from './lines'; import { hash01, hash32, hashStr, Rng } from '../../core/rng';

/** doors of a body: seats whose door is the way in and the way out, metres from the middle between the axles to the middle of the front door */
interface Doors { in: number; out: number; z: number }
const BODY: Record<string, Doors> = { bus_costanero: { in: 0, out: 1, z: 4.8 }, minibus: { in: 2, out: 2, z: .79 }, van_rutero: { in: 3, out: 3, z: .2 } };
/** the way out for seat i of a bus: seat index of the door and its place along the vehicle; null = he has a door of his own (front bench) */
export function gateOf(v: any, i: number): { door: number; z: number } | null { const B = BODY[v?.spec?.id]; if (!B) return null; const S: any[] = v.spec.seats, big = B.in !== B.out; if (!big && i > 0 && S[i]?.door !== S[B.out]?.door) return null; return big && (i === 0 || (S[i]?.pos[2] ?? 0) > 2.6) ? { door: B.in, z: B.z } : { door: B.out, z: big ? 0 : B.z }; }
/** body and paint of the lines; lines of a later network get something that fits */
const FLEET: Record<string, [string, string]> = { C1: ['bus_costanero', '306_turquesa'], C2: ['bus_costanero', '306_rojo'], C3: ['bus_costanero', '306_verde'], R4: ['minibus', '64'], R7: ['van_rutero', '27A'], R9: ['minibus', '209'], R12: ['van_rutero', '14'], P1: ['van_rutero', '88'] }, BIG = ['306_turquesa', '306_rojo', '306_verde'], SMALL: [string, string][] = [['minibus', '64'], ['minibus', '209'], ['van_rutero', '27A'], ['van_rutero', '14'], ['van_rutero', '88']];
/** body and paint of a line, seats whose doors are the way in and out, metres from the middle to the front door (the driver job uses the same fleet) */
export function fleetOf(L: { id: string; kind: string }): { id: string; variant: string; in: number; out: number; z: number } { const h = hashStr(L.id), f = FLEET[L.id] ?? (L.kind === 'combi' ? SMALL[h % SMALL.length] : ['bus_costanero', BIG[h % 3]] as [string, string]); return { id: f[0], variant: f[1], ...(BODY[f[0]] ?? { in: 0, out: 0, z: 1 }) }; }
const TP = new LanePoint();

/** a stop of a line: place in the list of roads, metres along the line, metres on the right-hand lane; side < 0 = platform on the left */
export interface Halt { stop: BusStop; i: number; d: number; s: number; side: number }

/** the way of a line over the lanes: road[i] is left through connector via[i] */
export class Run {
  readonly road: number[] = []; readonly via: number[] = []; /** metres to the beginning of every road */ readonly at: number[] = [0]; /** connectors, twice for round trips so that the way never ends */ route: number[] = []; len = 0; halts: Halt[] = []; readonly role: Role; readonly speed: number; readonly loop: boolean; K!: Kind; B!: Doors; id: string; variant: string; /** front bumper beyond the sign when the front door is at it */ front = 1; /** pieces the data did not connect */ gaps = 0; fleet: Bus[] = []; private seen = false; get n() { return this.road.length; }
  constructor(readonly T: Traffic, readonly L: BusLine) {
    const g = T.nav.graph, h = hashStr(L.id), f = FLEET[L.id] ?? (L.kind === 'combi' ? SMALL[h % SMALL.length] : ['bus_costanero', BIG[h % 3]] as [string, string]); this.role = L.kind === 'brt' ? 'brt' : L.kind === 'combi' ? 'combi' : 'bus'; this.speed = L.kind === 'brt' ? 9.5 : L.kind === 'combi' ? 4.9 : 4.3; this.id = f[0]; this.variant = f[1]; const N = L.roads.length; let loop = L.loop;
    const add = (r: number, c: number) => { this.road.push(r); if (c >= 0) this.via.push(c); }; for (let k = 0; k < N; k++) { const a = L.roads[k], end = k === N - 1; if (end && !loop) { add(a, -1); break; } const b = L.roads[(k + 1) % N]; if (a === b) continue; const c = this.link(a, b); if (c >= 0) { add(a, c); continue; } this.gaps++; const W = this.detour(a, b); if (!W) { add(a, -1); loop = false; break; } let r = a; for (const x of W) { add(r, x); r = g.road[g.succ[g.so[x]]]; } if (r !== b) { loop = false; break; } }
    this.loop = loop; for (let i = 0; i < this.road.length; i++) { const c = this.via[i], l = c >= 0 ? g.pred[g.po[c]] : this.right(this.road[i]); this.at.push(this.at[i] + g.len[l] + (c >= 0 ? g.len[c] : 0)); } this.len = this.at[this.road.length]; this.route = loop ? this.via.concat(this.via) : this.via.slice(); let from = 0; const by = new Map(T.nav.stops.map(s => [s.id, s]));
    for (const [id] of L.stops) { const p = by.get(id); if (!p) continue; let i = -1; for (let k = 0; k < this.road.length; k++) { const q = (from + k) % this.road.length; if (this.road[q] === p.road) { i = q; break; } if (!loop && from + k >= this.road.length - 1) break; } if (i < 0) continue; const l = this.right(p.road), s = Math.min(g.len[l] - .5, Math.max(.5, p.lane === l ? p.s : g.road[p.lane] === p.road ? g.across(p.lane, p.s, l) : g.project(l, p.pos[0], p.pos[2]).s)); from = i; this.halts.push({ stop: p, i, d: this.at[i] + s, s, side: g.project(l, p.pos[0], p.pos[2], s, 30).lat >= 0 ? 1 : -1 }); } this.halts.sort((a, b) => a.d - b.d); this.body(); }
  /** size and doors follow the model that is really there */
  body() { const T = this.T, V: any = T.ctx.vehicles, id = T.pop?.idFor(this.id) ?? this.id; this.K = kindOf(id, this.role, V?.specs?.get?.(id)); this.B = { ...(BODY[id] ?? { in: 0, out: 0, z: this.K.wb * .4 }) }; this.front = this.K.wb / 2 + this.K.of - this.B.z; }
  /** the middle of the opening as the model has it */
  measure(v: any) { if (this.seen) return; const P: any[] = v.model?.mesh?.data?.parts, n = v.spec?.seats?.[this.B.in]?.door; if (!P || !n) return; this.seen = true; let a = 1e9, b = -1e9; for (const p of P) if (p.name === n || p.name === n + '_2') { a = Math.min(a, p.min[2]); b = Math.max(b, p.max[2]); } if (b - a > .4 && b - a < 2.6) { this.B.z = (a + b) / 2; this.front = this.K.wb / 2 + this.K.of - this.B.z; } }
  right(r: number) { const g = this.T.nav.graph; return g.r0[r] + g.rn[r] - 1; }
  /** best connector from road a into road b, as far right as possible */
  private link(a: number, b: number): number { const g = this.T.nav.graph, R = this.right(a), Q = this.right(b); let best = -1, bc = 1e9; for (let l = R; l >= g.r0[a]; l--) for (let e = g.so[l]; e < g.so[l + 1]; e++) { const c = g.succ[e], m = g.succ[g.so[c]]; if (m === undefined || g.road[m] !== b) continue; const k = (R - l) * 3 + Q - m; if (k < bc) { bc = k; best = c; } } return best; }
  /** connectors of the shortest way from a to b where the data has a hole */
  private detour(a: number, b: number): number[] | null { const g = this.T.nav.graph, l = this.right(a), G = []; for (let m = g.r0[b]; m < g.r0[b] + g.rn[b]; m++) G.push({ l: m, s: Math.min(2, g.len[m] * .5) }); const r = this.T.nav.router.find(l, g.len[l] - .1, G, { mode: ROUTE_WILD, max: 1500 }); if (!r || r.length > 1200) return null; const o = r.lanes.filter(x => g.kind[x] === 1); return o.length ? o : null; }
  /** index of the road at d metres */
  roadAt(d: number): number { let lo = 0, hi = this.n - 1; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (this.at[m] <= d) lo = m; else hi = m - 1; } return lo; }
  /** metres from d to e along the line, −len/2 … len/2 on round trips */
  ahead(d: number, e: number): number { const x = e - d, L = this.len; return !this.loop ? x : ((x + L * 1.5) % L) - L / 2; }
}

/** tout of a combi: his place moves between the inside, the sill and the pavement */
class Tout {
  readonly s: Stand; readonly r: Rider; state: 'in' | 'sill' | 'out' = 'in'; private k = 1; private T = 1; private A = [0, 0, 0, 0, 0]; private Z = [0, 0, 0, 0, 0]; private t = 2; private had: any = null; private hand = [0, 0, 0]; private edge: number[] | null = null;
  constructor(readonly M: Buses, readonly b: Bus, a: Agent, private q: number[]) { this.s = new Stand(a, [q[0] + .27, q[1], q[2]], -1.2, b.run.B.in); this.r = { i: -1, seed: hash32(b.seed, 991) >>> 0, sex: 'm', age: hash01(b.seed, 992) < .7 ? 'young' : 'adult', actor: null, w: 0, a, spot: this.s }; this.Z = [this.s.x, this.s.y, this.s.z, this.s.yaw, 0]; }
  /** goes to another place within `secs` */
  to(state: Tout['state'], secs = .7) { if (this.state === state) return; const v: any = this.s.a.veh; if (!v) return; const q = this.q, hw = this.s.a.hw, S = this.s; let y = 0; if (state === 'out') { const o = v.doorPos(S.door, [0, 0, 0]); y = Math.max(-.3, Math.min(.45, o[1] - v.pos[1])); } this.A = [S.x, S.y, S.z, S.yaw, S.lean]; this.Z = state === 'in' ? [q[0] + .27, q[1], q[2], -1.1, 0] : state === 'sill' ? [q[0] - .13, q[1], q[2] + .1, -1.05, .2] : [-hw - .55, y, q[2] + .95, -1.95, 0]; this.state = state; this.k = 0; this.T = secs; }
  get still() { return this.k >= 1; }
  frame(dt: number, D: number) {
    const S = this.s, h: any = this.r.actor, a = S.a, v: any = a.veh; if (this.k < 1) { this.k = Math.min(1, this.k + dt / this.T); const e = (t: number) => { t = t < 0 ? 0 : t > 1 ? 1 : t; return t * t * (3 - 2 * t); }, u = e(this.k), A = this.A, Z = this.Z, up = Z[1] > A[1] ? e(this.k * 1.8) : e((this.k - .3) * 1.7); S.x = A[0] + (Z[0] - A[0]) * u; S.y = A[1] + (Z[1] - A[1]) * up; S.z = A[2] + (Z[2] - A[2]) * u; S.yaw = A[3] + (Z[3] - A[3]) * u; S.lean = A[4] + (Z[4] - A[4]) * u; } S.out = this.state === 'out' && this.k > .8; if (!h || !v) { this.had = null; return; }
    const A: any = this.M.T.ctx.actors; if (this.had !== h) { this.had = h; const c = ['m_idle_neutral_02', 'm_idle_breathe_02', 'm_idle_neutral_01'].find(c => A?.has?.(c, 'm')); if (c) h.play?.({ clip: c, loop: true, fade: .1, root: 'none' }); }
    // one hand on the front edge of the door
    if (this.state === 'sill' && v.toWorld) { const E = this.edge ??= this.rim(v); v.toWorld(this.hand, E[0], E[1], E[2]); h.ikL = this.hand; } else if (h.ikL === this.hand) h.ikL = null;
    if (this.state !== 'in' && (this.t -= dt) <= 0) { this.t = this.M.rng.range(4.5, 9.5); if (D < 60 && this.M.T.ctx.actors) this.shout(h, D); } }
  /** front edge of the opening at the height of the shoulder */
  private rim(v: any): number[] { const n = v.spec?.seats?.[this.s.door]?.door, P = v.model?.mesh?.data?.parts?.find?.((p: any) => p.name === n), hw = this.s.a.hw; return P ? [-hw + .05, Math.min(this.q[1] + 1.35, P.max[1] - .1), (v.spec.doors?.find?.((d: any) => d.node === n)?.type === 'slide' ? P.max[2] : P.max[2] - .05)] : [-hw + .05, this.q[1] + 1.35, this.q[2] + .5]; }
  private shout(h: any, D: number) { const M = this.M, r = M.rng, A: any = M.T.ctx.actors, c = r.pick(['m_wave_01', 'point', 'm_wave_02', 'hail_taxi']); if (A?.has?.(c, 'm')) h.play?.({ clip: c, upper: true, fade: .2 }); if (D < 13 && r.next() < .4) { const [a, b] = this.b.names(); speak(M.T.ctx, h, 'Cobrador', fill(r.pick(TOUT), a, b)); } else if (D < 48) bark(M.T.ctx, h, 'combi'); }
  say(L: Line[], a = '', b = '') { const h = this.r.actor; if (h) speak(this.M.T.ctx, h, 'Cobrador', fill(this.M.rng.pick(L), a, b)); }
}
/** platform on the left (rapid transit between the two directions): the place opposite the door; the doors of the station open by themselves */
const across = (v: any, i: number): number[] => { const o = v.doorPos(i, [0, 0, 0]) as number[], c = Math.cos(v.yaw), s = Math.sin(v.yaw), x = (o[0] - v.pos[0]) * c - (o[2] - v.pos[2]) * s; return [o[0] - 2 * x * c, o[1], o[2] + 2 * x * s]; };
export const fill = (q: Line, a: string, b: string): Line => { const f = (s: string) => s.replace(/\{a\}/g, a).replace(/\{b\}/g, b); return [f(q[0]), f(q[1])]; };

/** what the driver is doing */
const enum Do { drive, pull, stand }
export class Bus {
  /** the vehicle while somebody is near */ a: Agent | null = null; /** metres along the line */ d = 0; /** next halt */ k = 0; /** road I am on */ ri = 0; state = Do.drive; step = 0; /** seconds in this state */ t = 0; until = 0; tb = 0; /** out of service until */ off = 0; /** stands for somebody who waved, not at a stop */ wave = false; /** next look for one */ waveT = 0; /** number only: seconds at the stop */ wait = 0; blocked = 0; /** seats that are taken */ on: { i: number; seed: number; age?: any; /** kept for somebody who is getting in */ held?: boolean }[] = []; /** people in the aisle */ up = 0; tout: Tout | null = null; /** the player wants to get off */ req = false; /** stops now although there is no sign */ extra = false; opened: any = null; want = -1; rivalT = 0; rival = 0; shutT = 0; paid: any = null; /** passengers who are getting up for the next stop */ off_: Rider[] | null = null; /** and those nobody has a body for */ offN = 0; readonly kind = 'bus';
  constructor(readonly M: Buses, readonly run: Run, readonly no: number, readonly seed: number) { }
  get halt(): Halt | null { return this.run.halts[this.k] ?? null; }
  tick(a: Agent, dt: number) { this.M.tick(this, a, dt); }
  /** seconds a driver of this line counts for being in lane l: he keeps right, above all when the next stop is on this road */
  lc(l: number): number { const g = this.M.T.sim.g, r = g.road[l]; if (r < 0) return 0; const n = g.r0[r] + g.rn[r] - 1 - l; if (!n) return 0; const H = this.halt; if (H) { const x = this.run.ahead(this.d, H.d); if (x > -3 && x < 280) return n * (H.stop.road === r ? 26 : 9); } return n * 3.5; }
  /** who sits where; called by people.ts */
  people(a: Agent, out: Rider[], put: (i: number, o?: Partial<Rider>) => void) { put(0, { role: 'driver', sex: 'm', age: 'adult' }); for (const q of this.on) if (!q.held) put(q.i, { seed: q.seed, age: q.age }); const v: any = a.veh, raw = v?.spec?.raw ?? (this.M.T.ctx.vehicles as any)?.specs?.get?.(a.kind.id)?.raw; if (raw?.cobrador?.pos && this.run.role === 'combi') { if (!this.tout || this.tout.s.a !== a) this.tout = new Tout(this.M, this, a, raw.cobrador.pos); out.push(this.tout.r); } const P: number[][] = raw?.standing ?? []; for (let k = 0; k < Math.min(this.up, P.length); k++) { const p = P[(k * 5 + this.seed) % P.length], i = -2 - k; if (!out.some(r => r.i === i)) out.push({ i, seed: hash32(this.seed, 300 + k + (this.k << 5)) >>> 0, actor: null, w: 0, a, spot: new Stand(a, p, (hash01(this.seed, 400 + k) < .5 ? 1 : -1) * (.5 + hash01(this.seed, 420 + k)), this.run.B.in) }); } }
  /** two of the places this line still goes to */
  names(): [string, string] { const H = this.run.halts, n = H.length, a = H[(this.k + 2) % n]?.stop, b = H[(this.k + 5) % n]?.stop; return [short(a?.name), short(b?.name)]; }
}
/** the way a tout says a street: the last word or two */
export const short = (s = 'Larco') => { const w = s.replace(/\(.*\)/, '').trim().split(/\s+/); return w.length > 2 && w[w.length - 1].length > 3 && !/^(de|del|la|las|los)$/i.test(w[w.length - 2]) ? w[w.length - 1] : w.slice(-3).join(' '); };

export class Buses {
  /** a bus becomes a vehicle within `reach` metres and a number again 200 m further out. Beyond 900 m nobody sees that */ reach = 1220; readonly runs: Run[] = []; readonly all: Bus[] = []; readonly rng = new Rng(0xb05); private t = 0; private ex = 1e9; private ez = 1e9; private rush = 2; private ready = false; stat = { stops: 0, in: 0, out: 0, /** could not stop in time */ skipped: 0, /** combi, nobody there */ empty: 0, /** combi, flagged down between two stops */ waved: 0, up: 0, down: 0 };
  constructor(readonly T: Traffic) { }
  private get S() { return this.T.sim; }
  init() {
    const T = this.T; for (const L of T.nav.lines) { try { const R = new Run(T, L); if (R.halts.length < 2 || R.len < 400) continue; this.runs.push(R); const n = Math.max(1, Math.ceil(R.len / (R.speed * L.headway) * 1.3)); for (let i = 0; i < n; i++) { const b = new Bus(this, R, i, hash32(hashStr(L.id), i) >>> 0); b.d = (i + hash01(b.seed, 1) * .5) / n * R.len; this.aim(b); R.fleet.push(b); this.all.push(b); } } catch (e) { console.warn('[traffic] bus line', L.id, e); } } this.ready = true;
    const on = (n: string, f: (e: any) => void) => T.ctx.events.on(n as any, ((e: any) => { if (e?.v) try { f(e); } catch (x) { console.error('[traffic] bus', n, x); } }) as any); on('vehicleEnter', e => { const a = T.of(e.v); if (a?.line?.kind === 'bus' && e.seat > 0) this.aboard(a.line, a, e.who); }); on('passengerStop', e => { const a = T.of(e.v); if (a?.line?.kind === 'bus') this.ask(a.line); }); }
  /** the next halt after the place where the bus is */
  private aim(b: Bus) { const H = b.run.halts; let k = 0; while (k < H.length && H[k].d < b.d + 1) k++; b.k = b.run.loop ? k % H.length : k; b.ri = b.run.roadAt(b.d); }
  private next(b: Bus) { const n = b.run.halts.length; b.k = b.run.loop ? (b.k + 1) % n : Math.min(n, b.k + 1); b.want = -1; }
  /** part of the fleet that is on the road at hour h */
  private share(R: Run, h: number): number { const s = R.role === 'brt' ? [5, 23] : R.role === 'bus' ? [5.4, 23.4] : [5.7, 22.9]; if (h < s[0] || h > s[1]) return 0; const we = this.T.weekend, rush = !we && (h > 6.6 && h < 9.4 || h > 17.2 && h < 20.4); return rush ? 1 : h < 6.6 || h > 21.5 ? .45 : we ? .6 : .78; }
  private get full() { const h = this.T.ctx.env.tod, we = this.T.weekend; return !we && (h > 6.7 && h < 9.2 || h > 17.3 && h < 20.2) ? .92 : h > 21.5 || h < 6.2 ? .2 : .52; }

  // ================================================================= time
  update(dt: number) {
    if (!this.ready || !(dt > 0)) return; for (const b of this.all) if (b.tout && b.a?.veh) b.tout.frame(dt, b.a.dist); if ((this.t -= dt) > 0) return; const step = .5 - this.t; this.t = .5; const T = this.T, S = this.S, e = T.bridge.eye, h = T.ctx.env.tod; if (Math.hypot(e.x - this.ex, e.z - this.ez) > 260) this.rush = 2; this.ex = e.x; this.ez = e.z; const any = this.rush > 0; this.rush -= step;
    for (const R of this.runs) { const on = Math.round(R.fleet.length * this.share(R, h) * Math.min(1, T.density * 1.2)); for (const b of R.fleet) { if (b.a) { this.watch(b, b.a, e); continue; } if (b.off > S.time) continue; if (b.no >= on) continue; this.roll(b, step); this.appear(b, e, any); } } }
  /** a bus nobody sees */
  private roll(b: Bus, dt: number) { const R = b.run; if (b.wait > 0) { b.wait -= dt; return; } b.d += R.speed * 1.35 * dt; const H = b.halt; if (H && R.ahead(b.d, H.d) <= 0) { b.wait = R.role === 'brt' ? 18 : R.role === 'bus' ? 13 : 9; this.next(b); } if (b.d >= R.len) { b.d = R.loop ? b.d - R.len : 0; if (!R.loop) { b.wait = 30; b.k = 0; } } b.ri = R.roadAt(b.d); }
  /** becomes a vehicle where nobody can see it happen */
  private appear(b: Bus, e: Eye, any: boolean) {
    const R = b.run, S = this.S, g = S.g, i = b.ri, c = R.via[i], l = c >= 0 && g.rLen[R.road[i]] < 130 ? g.pred[g.po[c]] : R.right(R.road[i]), s = Math.min(b.d - R.at[i], g.len[l]); if (s < 6 || s > g.len[l] - S.Z.pre[l] - 5) return; const p = g.point(l, s, TP), d = Math.hypot(p.x - e.x, p.z - e.z); if (d > this.reach || (any ? d < 40 : d < 130 || this.T.pop.visible(e, p.x, p.y, p.z))) return;
    const a = S.add(R.K, l, s, { v: g.v[l] * .7, dest: -1, route: R.route.length ? R.route : [], ri: i, near: false, gap: 4, seed: b.seed }); if (!a) return; this.take(b, a); }
  private take(b: Bus, a: Agent) { const R = b.run; a.line = b; a.variant = R.variant; b.a = a; b.state = Do.drive; b.off_ = null; b.extra = b.wave = b.req = false; b.opened = null; b.blocked = 0; b.tout = null; b.want = -1; this.load(b); this.T.born(a); this.stat.up++; }
  /** fresh passengers for a bus that has just appeared */
  private load(b: Bus) { const n = this.seats(b), f = Math.min(1, this.full * (.7 + this.rng.next() * .6)); b.on = []; for (let i = n.from; i < n.to; i++) if (this.rng.next() < f) b.on.push({ i, seed: this.rng.int(1, 2 ** 31 - 2), age: this.rng.next() < .13 ? 'old' : undefined }); b.up = f > .82 && b.run.id !== 'van_rutero' ? Math.round((f - .8) * 38) : 0; }
  private seats(b: Bus) { const S: any[] = (this.T.ctx.vehicles as any)?.specs?.get?.(b.run.K.id)?.seats ?? []; return { from: 1, to: S.length || 14 }; }
  /** near a viewer: who has gone too far away becomes a number again */
  private watch(b: Bus, a: Agent, e: Eye) { if (a.mode === Mode.dead) { b.a = null; return; } if (a.veh || a.mode !== Mode.drive) return; const d = Math.hypot(a.x - e.x, a.z - e.z), lost = this.S.time - a.lastMove > 110 && b.state === Do.drive; if (d < this.reach + 200 && !lost || d < 900 && (d < 130 || this.T.pop.visible(e, a.x, a.y, a.z))) return; this.stat.down++; this.S.remove(a, 'far'); if (lost) b.d += 60; }
  /** the vehicle is no longer in the simulation */
  gone(a: Agent, why: string) { const b = a.line as Bus | null; if (!b || b.kind !== 'bus' || b.a !== a) return; b.a = null; b.off_ = null; b.state = Do.drive; b.tout = null; b.opened = null; b.on = []; b.up = 0; if (why === 'out' || why === 'arrived') { b.d = 0; b.k = 0; b.ri = 0; b.wait = 20; } else if (why !== 'far') { b.off = this.S.time + 420; b.d = 0; this.aim(b); } else this.aim(b); }

  // ================================================================= every decision of a driver
  tick(b: Bus, a: Agent, dt: number) {
    const S = this.S, g = S.g, R = b.run, n = R.n, q = a.segs[a.cur], r = g.road[q.l]; if (r >= 0) { if (R.road[b.ri] !== r) for (let j = 1; j < 10; j++) { const i = (b.ri + j) % n; if (R.road[i] === r) { b.ri = i; break; } } if (R.road[b.ri] === r) b.d = R.at[b.ri] + Math.min(R.at[b.ri + 1] - R.at[b.ri], a.S - q.o); } else b.d = R.at[b.ri + 1] - (q.b - a.S); if (R.loop && a.route && a.ri >= n + 16) a.ri -= n; if (a.mode !== Mode.drive && a.mode !== Mode.sim) return; b.t += dt; if (a.veh) R.measure(a.veh);
    if (b.shutT > 0 && (b.shutT -= dt) <= 0) this.shut(b, a); if (R.role === 'combi') this.race(b, a, dt); if (b.state === Do.drive) this.seek(b, a); else if (b.state === Do.pull) this.pull(b, a, dt); else this.stand(b, a, dt); }
  /** looks for the next stop on the way ahead */
  private seek(b: Bus, a: Agent) {
    const S = this.S, g = S.g, R = b.run, v = a.v, need = v * v / 3 + 2.5; if (a.stopAt < 1e8) return; if (b.req && R.role === 'combi') { for (let St = a.S + need + 4; St < Math.min(a.S + 70, a.horizon - 2); St += 6) if (this.T.behave.canStop(a, St, true) && this.T.behave.stop(a, St, 'bus', 1e9)) { b.extra = true; this.go(b); return; } }
    if (a.dist < 90 && R.role === 'combi' && S.time > b.waveT && this.flagged(b, a)) return;
    const H = b.halt; if (!H) return; const x = R.ahead(b.d, H.d); if (x < -5) { if (b.want === 0) this.stat.empty++; else this.stat.skipped++; this.next(b); return; } if (x > Math.max(66, need + 26) || a.passB) return; if (b.want < 0) b.want = this.wants(b, a, H) ? 1 : 0; if (!b.want && !b.req) return;
    for (let i = a.cur; i < a.segs.length; i++) {
      const q = a.segs[i]; if (g.road[q.l] !== H.stop.road) continue; const l = R.right(H.stop.road), room = g.len[q.l] - S.Z.pre[q.l] - .6, St = q.o + Math.min(room, g.across(l, H.s, q.l) + R.front), d = St - a.S, dec = v * v / (2 * Math.max(.5, d - .8)); if (d < .8 || dec > 2.9) { this.stat.skipped++; this.next(b); return; }
      if (!a.side && (q.l === l || R.role === 'brt')) { if (R.role === 'brt') this.halts(a, St); else if (!this.T.behave.stop(a, St, 'bus', 1e9)) return; this.go(b); return; }
      /* not beside the kerb yet: slows down so that he can stop in any case, and gets over on the way */ if (d > 9 + v * .7) { if (dec > .8) a.want = Math.min(a.want, -dec); return; } this.halts(a, St); this.go(b); return; } }
  /** Between two stops somebody at the kerb raises an arm: the combi brakes where it is, in its lane, and takes the person along.
   * Only on wide streets, where the others can pass, and where somebody is near enough to see it */
  private flagged(b: Bus, a: Agent): boolean {
    b.waveT = this.S.time + 1;
    const S = this.S, g = S.g, T = this.T, P: any = T.ctx.peds, l = a.lane, r = g.road[l], h = T.ctx.env.tod;
    if (!P?.wave || a.dist > 90 || h < 6 || h > 22.5 || r < 0 || g.kind[l] || g.rn[r] < 2 || g.cls[l] >= RC.trunk || l !== b.run.right(r) || g.flags[l] & (LF.parkR | LF.shared)) return false;
    if (a.mode !== Mode.drive || a.v < 3 || a.side || a.passB || a.task || a.wild || a.sirenT > 0 || a.lead && a.gap < 12) return false;
    const seats = this.seats(b); if (b.on.length >= seats.to - seats.from - 1 || this.seated(a.veh)) return false;
    const H = b.halt; if (H) { const x = b.run.ahead(b.d, H.d); if (x > -5 && x < 90) return false; }
    const near = Math.max(16, a.v * a.v / 4.6 + 8), ahead = (near + 58) / 2, q = a.segs[a.cur], s0 = a.S - q.o, w = T.behave.edges(l)[1] + .55, front = b.run.front;
    if (s0 + near > g.len[l]) return false;
    for (const o of this.all) if (o !== b && o.a && (o.extra || o.state === Do.stand) && Math.hypot(o.a.x - a.x, o.a.z - a.z) < 120) return false;
    const c = g.point(l, Math.min(g.len[l], s0 + ahead), TP); let St = 0;
    const at = P.wave(c.x, c.z, 24, (x: number, z: number) => {
      const n = g.project(l, x, z, s0 + ahead, 40), d = n.s + front - s0;
      if (d < near || d > 58 || n.lat < w - .6 || n.lat > w + 5 || !T.behave.canStop(a, a.S + d, true)) return null;
      const p = g.point(l, n.s, TP, w); return { x: p.x, z: p.z, yaw: Math.atan2(p.tz, -p.tx) };
    }, 26);
    if (!at) return false;
    St = a.S + g.project(l, at.x, at.z, s0 + ahead, 40).s + front - s0;
    b.waveT = S.time + 80; b.extra = b.wave = true; this.halts(a, St); this.go(b); this.stat.waved++; return true;
  }
  /** stops in the lane where he is */
  private halts(a: Agent, St: number) { a.stopAt = St; a.stopWhy = 'bus'; a.stopFor = 1e9; a.pull = 1; a.filter = 0; a.ind = 1; }
  private go(b: Bus) { b.state = Do.pull; b.t = 0; b.step = 0; b.blocked = 0; }
  /** nobody at the stop and nobody who wants to get off: combis drive past */
  private wants(b: Bus, a: Agent, H: Halt): boolean { if (b.run.role !== 'combi') return true; const P: any = this.T.ctx.peds; if (a.dist < 140 && P?.waiting) return P.waiting(H.stop, 18) > 0 || this.rng.next() < Math.min(.85, b.on.length * .11); return this.rng.next() < .75; }
  private pull(b: Bus, a: Agent, dt: number) {
    const d = a.stopAt - a.S; if (!(a.stopAt < 1e8) || a.stopWhy !== 'bus' || d < -2.5) { b.state = Do.drive; if (a.stopWhy === 'bus') { a.stopAt = Infinity; a.stopWhy = ''; a.pull = 0; a.stopFor = 0; } if (!b.extra) this.next(b); b.extra = b.wave = false; return; } a.ind = 1; if (!b.off_ && d < 14 && this.shown(a)) this.rise(b, a); if (b.tout && d < 34 && a.v < 9 && b.tout.state === 'in') { this.leaf(b, a, true); b.tout.to('sill', .8); }
    if (a.v > .12) { b.blocked = 0; return; } b.blocked += dt; /* behind another bus, or a car that stands in the stop: the doors open here */ if (d > 1.3 && !(d < 24 && b.blocked > (a.lead?.line ? 1.6 : 4) && a.why !== Why.signal && a.why !== Why.ped)) return; if (d > 1.3) a.stopAt = a.S; b.state = Do.stand; b.t = 0; b.step = 0; this.stat.stops++; }

  // ================================================================= at the stop
  private stand(b: Bus, a: Agent, dt: number) {
    const v: any = a.veh, R = b.run, D = R.B, P: any = this.T.ctx.peds, H = b.halt, near = !!v && a.dist < 150, side = !H || H.side > 0 || b.extra, gate = (i: number) => side ? v.doorPos(i, [0, 0, 0]) : across(v, i); a.waited = 0; a.ind = R.role === 'combi' ? 2 : 1; if (v && b.step > 0 && b.step < 3 && b.opened !== v && side) this.open(b, a, true); void dt;
    switch (b.step) {
      case 0: { if (b.t < .45) return; b.step = 1; b.opened = null; if (v && side) this.open(b, a, true); if (!b.extra && H) this.T.emit('busStop', { v: v ?? null, stop: H.stop, line: R.L }); const me = this.seated(v); if (!b.off_) this.rise(b, a); const off = b.offN; b.off_ = null; if (near) P?.alight?.(gate(D.out), off, v.yaw + (side ? -1 : 1) * Math.PI / 2, v); b.tb = b.t + (D.in === D.out ? off * .95 : .15) + .45; b.until = b.tb + 3.5 + off * .3; if (b.tout) b.tout.to('out', .75); if (me && b.req && b.tout) b.tout.say(DOWN); return; }
      case 1: { if (b.t < b.tb || D.in === D.out && v && b.t < b.tb + 14 && this.T.aisle.list.some(w => w.v === v && w.out)) return; b.step = 2; const free = this.seats(b).to - 1 - b.on.length + (R.id === 'van_rutero' ? 0 : 8); let n = 0, m = 0; if (near && side && this.shown(a) && Aisle.fits(v)) { m = this.climb(b, a, Math.min(6, free)); P?.board?.(v, gate(D.in), 0); } else if (near && P?.board) n = P.board(v, gate(D.in), Math.max(0, Math.min(8, free))) || 0; else n = Math.min(free, this.rng.int(0, 3)); this.enter(b, n); n += m; this.stat.in += n; b.until = b.t + (R.role === 'brt' ? 11 : R.role === 'bus' ? 5 : 3.4) + n * 1.15 + (n && near ? 3.4 : 0) + this.rng.range(0, 3); if (R.role === 'combi' && !b.rival && b.on.length < 6 && !b.extra) b.until += this.rng.range(2, 11); /* waits until it is worth it */ this.settle(b, a); return; }
      case 2: { const me = this.T.ctx.player as any, max = b.until + 16; if (b.rival && b.until > b.t + 1.6 && b.t > b.tb + 4) { b.until = b.t + 1.2; b.tout?.say([TOUT[4]]); } if (b.t < b.until) return; if (near && b.t < max && me?.ent && !me.vehicle) { const o = v.doorPos(D.in, [0, 0, 0]), p = me.ent.pos, x = Math.hypot(p[0] - o[0], p[2] - o[2]); if (x < 1.6 || x < 7 && me.ride?.busy) return; } if (b.req && this.seated(v) && b.t < max) return; if (v && b.t < max + 12 && (this.T.aisle.at(v) || this.busy.has(v))) return; b.step = 3; b.tb = b.t; if (b.tout) { b.tout.to('sill', .7); if (this.rng.next() < .5 && a.dist < 13) b.tout.say(STEPS); } else this.open(b, a, false); return; }
      default: { if (b.tout) { if (!b.tout.still) return; } else if (v && b.t < b.tb + 5 && (b.t < b.tb + .8 || a.ajar)) return; if (!this.T.behave.leaveKerb(a)) return; b.state = Do.drive; b.t = 0; b.req = false; b.opened = null; if (!b.extra) this.next(b); b.extra = b.wave = false; if (b.tout) b.shutT = this.rng.range(3, 6); } } }
  /** close enough to see people walk about inside */
  private shown(a: Agent): boolean { return !!a.veh && a.near && a.dist < 48; }
  /** some want to get off, everybody at the end of the line. Those one can see get up and walk to the door while the bus pulls in */
  private rise(b: Bus, a: Agent) {
    const L = b.on, last = !b.run.loop && b.k === b.run.halts.length - 1, v: any = a.veh, D = b.run.B, go: typeof L = [], H = b.halt; let ups = 0; b.off_ = []; b.offN = 0; if (b.wave) return; if (b.extra) { if (L.length) go.push(L.splice(this.rng.int(0, L.length - 1), 1)[0]); } else { for (let i = L.length - 1; i >= 0 && go.length < 9; i--) if (last || this.rng.next() < .13) go.push(L.splice(i, 1)[0]); if (b.up > 0) { ups = Math.min(b.up, this.rng.int(0, 2)); b.up -= ups; } } this.stat.out += go.length + ups;
    const walk = this.shown(a) && Aisle.fits(v) && (!H || H.side > 0 || b.extra), C = a.crew ?? [], z = this.gateZ(b, D.out), open = () => b.state === Do.stand && b.opened === v && a.v < .08; let n = 0; for (const q of go) { const r = C.find(r => r.i === q.i && r.actor && !r.off); if (!walk || !r || n > 6) { b.offN++; continue; } C.splice(C.indexOf(r), 1); b.off_.push(r); const wait = .2 + n++ * .75; /* the front bench of a van has its own door */ if (!gateOf(v, q.i)) { this.T.react.S.run(this.front(b, a, r, wait)); continue; } const h: any = r.actor; r.actor = null; this.T.people.lose(r); this.T.aisle.exit(v, q.i, h, z, open, wait, (h, ok) => this.T.people.free(h, ok)); }
    /* those who have been standing */ for (let k = 0; k < ups; k++) { const r = C.find(r => r.i === -2 - b.up - k && r.spot && r.actor && !r.off); if (!walk || !r || n > 7) { b.offN++; continue; } const h: any = r.actor, P = r.spot!; C.splice(C.indexOf(r), 1); r.actor = null; this.T.people.lose(r); b.off_.push(r); this.T.aisle.exit(v, -1, h, z, open, .1 + n++ * .6, (h, ok) => this.T.people.free(h, ok), 1, [P.x, P.y, P.z, P.yaw]); } }
  /** gets out through the front door as soon as the van stands */
  private *front(b: Bus, a: Agent, r: Rider, wait: number): any { yield () => b.state === Do.stand && a.v < .08 || b.a !== a; if (b.a !== a || !a.veh) { this.T.people.drop(r); return; } yield wait; this.T.people.alight(a, r, (h, ok) => this.T.people.free(h, ok), { open: true }); }
  /** z of the door that belongs to seat i */
  private gateZ(b: Bus, i: number): number { return b.run.id === 'bus_costanero' && i === b.run.B.out && b.run.B.out !== b.run.B.in ? 0 : b.run.B.z; }
  /** people who wait at the stop, have a body and can be seen: they walk up, climb in and sit down as the same persons */
  private climb(b: Bus, a: Agent, max: number): number {
    const v: any = a.veh, P: any = this.T.ctx.peds, D = b.run.B, d = v.doorPos(D.in, [0, 0, 0]), z = this.gateZ(b, D.in), A: any[] | undefined = P?.agents; if (!A || !P.order) return 0; const L = A.filter(q => q.waiting && q.actor && !q.dead && q.actor.brain === 'peds' && Math.hypot(q.x - d[0], q.z - d[2]) < 17).sort((p, q) => Math.hypot(p.x - d[0], p.z - d[2]) - Math.hypot(q.x - d[0], q.z - d[2])).slice(0, max); let n = 0; const q = this.seats(b); for (const p of L) {
      const F: number[] = []; for (let i = q.from; i < q.to; i++) if (!b.on.some(x => x.i === i) && !v.seats?.[i] && v.spec.seats[i]?.role !== 'front') F.push(i); if (!F.length) break; const i = this.rng.pick(F), h: any = p.actor, on = { i, seed: h.seed ?? this.rng.int(1, 1e9), age: undefined, held: true }; b.on.push(on); const quit = () => { const k = b.on.indexOf(on); if (k >= 0) b.on.splice(k, 1); }, T = this.T, me = this, wait = .2 + n++ * .9; this.busy.add(v); let left = true; const over = () => { if (left) { left = false; me.count(v, -1); } }; this.count(v, 1);
      T.react.S.run((function* () { try { yield wait; if (h.removed || h.brain !== 'peds' || b.a !== a) return quit(); const ok = yield P.order(h, { goTo: d, stop: .35, speed: 1.35, yaw: v.yaw + Math.PI / 2 }); if (!ok || h.removed || h.alive === false || h.brain !== 'peds' || b.a !== a || a.v > .3 || b.step !== 2 || v.seats?.[i]) return quit(); h.brain = 'traffic.in'; h.agent0 = a; T.aisle.enter(v, i, h, z, (h: any, ok: boolean) => { if (!ok || v.removed) { quit(); T.people.free(h, h.alive !== false); return; } h.brain = 'traffic'; on.held = false; const r: Rider = { i, seed: on.seed, actor: h, w: 0, a }, C = T.people.crew(a), k = C.findIndex(x => x.i === i); if (k >= 0) C.splice(k, 1); C.push(r); T.people.back(r); }); } finally { over(); } })() as any); } return n; }
  /** people on their way to the door of a vehicle */ private readonly busy = new Set<any>(); private onway = new Map<any, number>(); private count(v: any, n: number) { const k = (this.onway.get(v) ?? 0) + n; if (k > 0) this.onway.set(v, k); else { this.onway.delete(v); this.busy.delete(v); } }
  private enter(b: Bus, n: number) { const q = this.seats(b), v: any = b.a?.veh; for (let k = 0; k < n; k++) { const F: number[] = []; for (let i = q.from; i < q.to; i++) if (!b.on.some(x => x.i === i) && !v?.seats?.[i]) F.push(i); if (F.length) b.on.push({ i: this.rng.pick(F), seed: this.rng.int(1, 2 ** 31 - 2), age: this.rng.next() < .13 ? 'old' : undefined }); else if (b.run.id !== 'van_rutero') b.up++; } }
  /** the bodies follow the list */
  private settle(b: Bus, a: Agent) { const C = a.crew; if (!C) return; for (let i = C.length - 1; i >= 0; i--) { const r = C[i]; if (r.i > 0 && !b.on.some(x => x.i === r.i && x.seed === r.seed) || r.i < -1 && -2 - r.i >= b.up) { this.T.people.drop(r); C.splice(i, 1); } } const seats: any[] = a.veh?.spec?.seats ?? []; b.people(a, C, (i, o) => { if (i > 0 && i < seats.length && !C.some(r => r.i === i)) C.push({ i, seed: 1, actor: null, w: 0, a, ...o } as Rider); }); const seen = new Set<Rider>(); for (let i = C.length - 1; i >= 0; i--) { if (seen.has(C[i])) C.splice(i, 1); else seen.add(C[i]); } }
  private open(b: Bus, a: Agent, on: boolean) { const v: any = a.veh; if (!v) return; const D = b.run.B; v.openDoor?.(D.in, on); if (D.out !== D.in) v.openDoor?.(D.out, on); b.opened = on ? v : null; if (on) b.shutT = 0; }
  /** the door beside the tout */
  private leaf(b: Bus, a: Agent, on: boolean) { const v: any = a.veh; if (v) { v.openDoor?.(b.run.B.in, on); b.shutT = 0; } }
  /** the tout has pulled himself in, the door closes on the way */
  private shut(b: Bus, a: Agent) { if (b.state !== Do.drive) return; const H = b.halt; if (H && b.run.ahead(b.d, H.d) < 45 && b.want) return; b.tout?.to('in', .9); this.leaf(b, a, false); }

  // ================================================================= rivals
  /** another combi or bus comes up behind in the same street: faster, shorter stops */
  private race(b: Bus, a: Agent, dt: number) { if ((b.rivalT -= dt) > 0) return; b.rivalT = 1.3; let near = 0; const g = this.S.g, me = g.street(a.lane); for (const o of this.all) { const c = o.a; if (!c || c === a || c.mode === Mode.dead) continue; const dx = c.x - a.x, dz = c.z - a.z, f = dx * a.tx + dz * a.tz; if (f > 14 || f < -125 || Math.abs(-dx * a.tz + dz * a.tx) > 14 || c.tx * a.tx + c.tz * a.tz < .75 || g.street(c.lane) !== me || o.state === Do.stand && f < -60) continue; near = Math.max(near, 1); if (o.run.role === 'combi') near = 2; } b.rival = near; if (!a.task && !a.wild) a.vfMul = near === 2 ? 1.17 : near ? 1.08 : 1; }

  // ================================================================= the player on board
  private seated(v: any): boolean { const me: any = (this.T.ctx.player as any)?.ent; if (!v?.seats || !me) return false; for (let i = 1; i < v.seats.length; i++) if (v.seats[i] === me) return true; return false; }
  private aboard(b: Bus, a: Agent, who: any) { const me: any = (this.T.ctx.player as any)?.ent; if (who !== me || b.paid === a) return; b.paid = a; const G: any = this.T.ctx.game, n = b.run.role === 'combi' ? 2 : 3, ok = G?.addMoney?.(-n, { es: 'Pasaje', en: 'Bus fare' }), L = ok === false ? NOFARE : b.run.role === 'combi' ? FARE : TICKET, h = b.tout?.r.actor ?? this.T.people.driver(a); if (h) speak(this.T.ctx, h, b.tout ? 'Cobrador' : 'Chofer', fill(this.rng.pick(L), ...b.names())); if (ok === false) b.req = true; const i = b.on.findIndex(q => a.veh?.seats?.[q.i] === me); if (i >= 0) b.on.splice(i, 1); }
  /** he wants to get off: combis stop at the next corner, buses at the next stop */
  private ask(b: Bus) { b.req = true; b.want = 1; if (b.tout) b.tout.say(DOWN); }
  /** for timetables: vehicles that come to a stop, soonest first */
  next_(stop: BusStop | number): { line: BusLine; secs: number; v: any }[] { const id = typeof stop === 'number' ? stop : stop.id, o: { line: BusLine; secs: number; v: any }[] = [], h = this.T.ctx.env.tod; for (const R of this.runs) { const H = R.halts.find(q => q.stop.id === id); if (!H) continue; const on = Math.round(R.fleet.length * this.share(R, h)); for (const b of R.fleet) { if (!b.a && (b.no >= on || b.off > this.S.time)) continue; let x = H.d - b.d; if (x < -4) { if (!R.loop) continue; x += R.len; } o.push({ line: R.L, secs: Math.max(0, x) / R.speed, v: b.a?.veh ?? null }); } } return o.sort((a, b) => a.secs - b.secs); }
  save() { const o: Record<string, number[]> = {}; for (const R of this.runs) o[R.L.id] = R.fleet.map(b => Math.round(b.d)); return o; }
  load_(o: any) { if (o && typeof o === 'object') for (const R of this.runs) { const L = o[R.L.id]; if (Array.isArray(L)) R.fleet.forEach((b, i) => { if (!b.a && isFinite(L[i])) { b.d = Math.max(0, Math.min(R.len - 1, L[i])); this.aim(b); } }); } }
}
