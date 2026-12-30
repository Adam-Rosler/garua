// Who is inside: fills the loaded storeys round the camera with the people whom the life model puts there (residents in their own flat, staff at their stations, customers), brings newcomers in from the pavement and takes those who leave through doors, lifts and stairs back to the street.
import type { Actor, V3Like } from '../../core/types'; import type { Peds } from './hub'; import { Group, type Agent, type Gen } from './agent'; import { Floor, type FDoor, type FSpot, type Look } from './floor'; import { trade, stationOf, type Flow, type Station, type Trade } from './trades'; import type { Inside } from './life.server'; import { PK, place, pkind, pidx, NONE, STREET0 } from './city'; import { asleep } from './life'; import { A, JB, JOBS } from './jobs'; import { Path } from './path'; import { Rng, hash32 } from '../../core/rng'; import { walkTo, wayTo, turnTo, gesture, onward, leaveSomehow } from './acts'; import { goTo, within } from './rooms'; import { outfit, give } from './outfit';
export type Kind = 'shop' | 'home' | 'office' | 'lobby' | 'public';
const STAFF = /^(back|shopkitchen|coldroom|office|pantry|vault|warehouse|archive|service_bed|plant|server|guard|machine|projection|storage)$/, WET = /^(bath|halfbath|service_bath|wc|wc_m|wc_f|changing|closet|laundry|janitor|elevator|stairs|shaft|well)$/, LIVE = /^(living|family|dining|studio|kitchen|playroom|study|patio|hall)$/, LOBBY = /^(lobby|reception|waiting|foyer)$/, DOORJOB = /^(doorman|guard|receptionist|bellboy|cleaner)$/, HOMEJOB = /^(maid|petsitter|nurseaide|cleaner)$/;
/** share of the busiest hour, by the way a business works */
const PEAK: Record<Flow, [number, number][]> = { dine: [[0, .1], [7, .05], [11.5, .1], [12.6, .6], [13.4, 1], [14.6, .9], [15.8, .35], [17, .15], [19, .4], [20.3, .9], [21.6, .85], [23, .4], [24, .15]], cafe: [[0, .05], [6.5, .2], [8.5, .7], [10.5, .65], [13, .6], [15, .65], [17, .95], [19, 1], [20.5, .7], [22, .35], [24, .05]], bar: [[0, 1], [2, .9], [4, .3], [12, .1], [17, .2], [19, .45], [21, .8], [23, 1], [24, 1]], shop: [[0, .1], [7, .2], [9, .3], [11, .6], [13, .75], [15, .6], [17, .85], [19, 1], [20.5, .7], [22, .25], [24, .1]], wait: [[0, .1], [8, .3], [9.5, .9], [12.5, 1], [14, .7], [16, .8], [18, .7], [20, .3], [24, .1]], treat: [[8, .2], [10, .6], [13, .7], [17, 1], [19.5, .8], [21, .2]], train: [[5, .2], [6.5, 1], [9, .7], [12, .35], [15, .35], [18, 1], [20.5, .9], [22, .2]], hall: [[0, .4], [3, .2], [9, .1], [12, .3], [16, .6], [20, 1], [23, .8]], desk: [[0, .05], [7, .1], [9, .8], [13, .6], [15, .9], [18, .5], [20, .2], [24, .05]], none: [[0, 0]] };
const curve = (T: [number, number][], h: number) => { if (h <= T[0][0]) return T[0][1]; for (let i = 1; i < T.length; i++) if (h <= T[i][0]) { const [a, x] = T[i - 1], [b, y] = T[i]; return x + (y - x) * (h - a) / (b - a); } return T[T.length - 1][1]; };
/** who must be there when the life model sends nobody, best professions first */
const CREW: Record<string, [Station, string[]][]> = { cafe: [['till', ['barista', 'cashier']]], bakery: [['till', ['cashier', 'clerk']], ['kitchen', ['baker']]], icecream: [['till', ['cashier', 'clerk']]], juice: [['till', ['cashier', 'clerk']]], fastfood: [['till', ['cashier']], ['kitchen', ['cook', 'kitchen']]], bar: [['till', ['barman', 'cashier']]], nightclub: [['till', ['barman']], ['door', ['guard']]], bank: [['till', ['teller']], ['door', ['guard']]], exchange: [['till', ['cashier', 'teller']]], pharmacy: [['till', ['pharmacist', 'clerk']]], supermarket: [['till', ['cashier']], ['till', ['cashier']], ['floor', ['clerk']], ['door', ['guard']]], bodega: [['till', ['grocer', 'owner']]], minimarket: [['till', ['cashier', 'clerk']]], barber: [['chair', ['stylist']]], salon: [['chair', ['stylist']], ['till', ['receptionist', 'cashier']]], nails: [['chair', ['stylist']]], spa: [['till', ['receptionist']]], gym: [['till', ['receptionist']], ['chair', ['trainer']]], yoga: [['chair', ['yoga', 'trainer']]], dance: [['chair', ['dancer']]], clinic: [['till', ['receptionist', 'nurse']]], dentist: [['till', ['receptionist']]], hotel: [['till', ['receptionist']], ['door', ['bellboy']]], hostel: [['till', ['receptionist']]], casino: [['till', ['cashier']], ['door', ['guard']]], jewelry: [['till', ['clerk']], ['door', ['guard']]] };
const DINER: [Station, string[]][] = [['table', ['waiter']], ['kitchen', ['cook', 'kitchen']]], ANYSHOP: [Station, string[]][] = [['till', ['clerk', 'cashier', 'owner']]];

/** one till or counter with the line in front of it */
export class Till {
  line: Agent[] = []; clerk: Agent | null = null; now: Agent | null = null; served = 0; rank = 0; /** somebody of the story or of the game stands behind it */ held = false; L: [number, number, number][] = [];
  constructor(readonly C: Crew, public c: FSpot | null, public q: FSpot) { }
  /** place in the line: x, z, direction to look */
  at(i: number): [number, number, number] { if (!this.L.length) this.lay(); return this.L[Math.min(i, this.L.length - 1)]; }
  /** somebody stands at the counter */ here(c: Agent): boolean { const p = this.at(0); return Math.hypot(c.x - p[0], c.z - p[1]) < .8; }
  private lay() { // the line bends the way people come in, clear of the other lines
    const F = this.C.F, q = this.q; let x0 = q.pos[0], z0 = q.pos[2]; if (!F.free(x0, z0)) { const [u, v] = F.uv(x0, z0), k = F.near(u, v, .9); if (k >= 0) [x0, z0] = F.world(...F.at(k)); } const L = this.L = [[x0, z0, q.yaw] as [number, number, number]]; const busy = (x: number, z: number) => { for (const t of this.C.tills) { if (t === this) continue; if (Math.hypot(t.q.pos[0] - x, t.q.pos[2] - z) < .7) return true; for (let i = 1; i < t.L.length; i++) if (Math.hypot(t.L[i][0] - x, t.L[i][1] - z) < .6) return true; } for (const s of this.C.seats) if (Math.hypot(s.pos[0] - x, s.pos[2] - z) < .5) return true; return false; };
    const put = (x: number, z: number) => { const l = L[L.length - 1]; if (Math.hypot(l[0] - x, l[1] - z) < .76 || !F.free(x, z) || busy(x, z)) return; const [u, v] = F.uv(x, z), k = F.near(u, v, .05); if (k >= 0 && F.dr[k]) return; L.push([x, z, Math.atan2(l[0] - x, l[1] - z)]); };
    const e = this.C.entry, w = e ? F.route(x0, z0, ...F.beside(e, F.lay.rooms[e.a]?.unit === this.C.unit ? -1 : 1, 1)) : null; if (w) for (let i = 1; i < w.pts.length && L.length < 8; i++) { const a = w.pts[i - 1], b = w.pts[i], l = Math.hypot(b[0] - a[0], b[2] - a[2]); for (let s = .1; s <= l && L.length < 8; s += .1) put(a[0] + (b[0] - a[0]) * s / l, a[2] + (b[2] - a[2]) * s / l); }
    if (L.length < 4) for (let s = .8; s < 5 && L.length < 6; s += .1) put(x0 - Math.sin(q.yaw) * s, z0 - Math.cos(q.yaw) * s); }
}
/** the people of one shop, flat, office floor or lobby and the places they use */
export class Crew {
  section = 0;
  readonly key: string; dead = false; ver = -1; readonly tpl: string; readonly trade: Trade; tills: Till[] = []; seats: FSpot[] = []; looks: Look[] = []; works: Look[] = []; calls: { k: 'order' | 'bill'; a: Agent; s: FSpot; t: number }[] = []; main: number[] = []; rooms: number[] = []; people: Agent[] = []; pass: [number, number, number] | null = null; entry: FDoor | null = null; area = 0; private set = new Set<number>();
  /** shop of the city tables, −1 unknown */ shop = -1; /** place code */ place = 0; /** household, −1 none */ house = -1; first = true; vis = false; dist = 1e9; rank = 0; x = 0; z = 0; private rad = 2; nextIn = 0; want = 0; open = true; jit: number; knocks = 0; warned = -99; warnN = -1; /** made at (sim time) */ born = 0; groups = new Map<number, Group>();
  constructor(readonly F: Floor, readonly unit: number, readonly kind: Kind, readonly site: Site) { this.key = F.key + '/' + unit; const U = this.U, t = (U.rooms as number[]).map(r => F.type(r)).find(q => q.startsWith('shop:')); this.tpl = kind === 'shop' ? t?.slice(5) ?? 'clothes' : kind === 'office' ? 'office' : U.use ?? ''; this.trade = trade(kind === 'shop' ? this.tpl : 'office'); this.jit = .75 + hash32(U.seed ?? unit, 5) / 4294967296 * .5; this.refresh(); }
  get U(): any { return this.F.units.get(this.unit); } has(room: number) { return this.set.has(room); }
  /** the storey was measured (again): places, tills, seats */
  refresh() {
    const F = this.F, U = this.U, k = this.kind; this.ver = F.ver; if (!U) return; this.rooms = [...U.rooms]; this.set = new Set(U.rooms); const base = (r: number) => F.base(r), live = this.rooms.filter(r => F.cells.has(r)); let m = k === 'home' ? live.filter(r => LIVE.test(base(r))) : k === 'lobby' ? live.filter(r => LOBBY.test(base(r))) : live.filter(r => !STAFF.test(base(r)) && !WET.test(base(r))); if (!m.length) m = live.length ? live : this.rooms; this.main = m; this.area = 0; let x = 0, z = 0; for (const r of m) { const q = F.room(r), w = q.area ?? 10, [a, b] = F.world((q.bb.u0 + q.bb.u1) / 2, (q.bb.v0 + q.bb.v1) / 2); this.area += w; x += a * w; z += b * w; } this.x = x / Math.max(.1, this.area); this.z = z / Math.max(.1, this.area); this.rad = Math.sqrt(this.area) * .5;
    const pub = (r: number) => this.set.has(r) && !(k === 'shop' && (STAFF.test(base(r)) || WET.test(base(r)))); this.looks = F.looks.filter(q => pub(q.room)); this.works = F.works.filter(q => this.set.has(q.room)); this.seats = F.spots.filter(s => pub(s.room) && (s.seatY ?? 0) > .2 && s.type !== 'bed' && s.type !== 'toilet' && s.type !== 'car' && s.role !== 'clerk' && s.role !== 'worker');
    const counter = F.spots.find(s => this.set.has(s.room) && s.role === 'clerk');
    this.section = (counter && F.sectionAt(counter.pos[0], counter.pos[2])) || F.mainSection(this.main);
    // A front shop and a rear counter can occupy separate parts of a
    // suite. A public entrance to the shop takes priority over a detached
    // lobby around the block, even if that lobby is nearer the counter.
    const own = F.entries(this.unit);
    const front = F.arrivals.filter(a => own.includes(a.d));
    const connected = front.filter(a => a.section === this.section);
    const G = connected.length ? connected.map(a => a.d) : own.length ? own : F.gates(this.unit);
    let e: FDoor | null = null, bs = 1e9;
    for (const d of G) {
      if (d.role === 'service' || d.role === 'garage' || d.role === 'balcony') continue;
      const score = (/main|shop|unit/.test(d.role) ? 0 : 3) - d.w * .5;
      if (score < bs) { bs = score; e = d; }
    }
    this.entry = e;
    if (e?.out) this.section = front.find(a => a.d === e)?.section ?? this.section;
    const cl = F.spots.filter(s => this.set.has(s.room) && s.role === 'clerk'), qs = F.spots.filter(s => this.set.has(s.room) && s.type === 'queue'), used = new Set<FSpot>(), old = this.tills, T: Till[] = []; for (const c of cl) { const fx = Math.sin(c.yaw), fz = Math.cos(c.yaw); let b: FSpot | null = null, bd = 3.4; for (const q of qs) { if (used.has(q)) continue; const dx = q.pos[0] - c.pos[0], dz = q.pos[2] - c.pos[2], f = dx * fx + dz * fz, l = Math.abs(dx * fz - dz * fx); if (f < .5 || l > 1.1) continue; const d = f + l * 2; if (d < bd) { bd = d; b = q; } } if (b) used.add(b); else { const x1 = c.pos[0] + fx * 1.45, z1 = c.pos[2] + fz * 1.45; if (!F.free(x1, z1)) continue; b = { type: 'queue', pos: [x1, F.y, z1], yaw: c.yaw + Math.PI, room: c.room, roomType: c.roomType, id: c.id + 'q', unit: c.unit, table: -1, by: null, k: -1 }; } let t = old.find(q => q.c?.id === c.id); if (t) { t.c = c; t.q = b; t.L = []; } else t = new Till(this, c, b); t.rank = (c.type === 'desk' ? 20 : 0) + (e ? Math.hypot(e.u - F.uv(c.pos[0], c.pos[2])[0], e.v - F.uv(c.pos[0], c.pos[2])[1]) * .1 : 0) + T.length * .01; T.push(t); } T.sort((a, b) => a.rank - b.rank); for (const t of old) if (!T.includes(t)) for (const a of t.line) a.till = null; this.tills = T;
    this.pass = null; for (const d of F.doors) { if (d.out || !this.set.has(d.a) || !this.set.has(d.b)) continue; const ka = /kitchen/.test(base(d.a)), kb = /kitchen/.test(base(d.b)); if (ka === kb) continue; const p = F.beside(d, ka ? 1 : -1, .75), q = F.beside(d, 0, 0); if (F.free(p[0], p[1])) { this.pass = [p[0], p[1], Math.atan2(q[0] - p[0], q[1] - p[1])]; break; } } }
  /** a shelf nobody else stands at, rather a near one */
  look(a: Agent): Look | null { const L = this.looks; let b: Look | null = null, bs = 1e9; if (L.length) for (let t = 0; t < 8; t++) { const q = L[Math.floor(a.rng.next() * L.length)]; if (this.people.some(p => p !== a && p.atLook && Math.hypot(p.atLook.u - q.u, p.atLook.v - q.v) < .62)) continue; const [x, z] = this.F.world(q.u, q.v), s = Math.hypot(x - a.x, z - a.z) * .5 + a.rng.next() * 3 + (q === a.lastLook ? 5 : 0); if (s < bs) { bs = s; b = q; } } a.atLook = a.lastLook = b; return b; }
  work(a: Agent): Look | null { const L = this.works.filter(q => !this.people.some(p => p !== a && p.atWork && Math.hypot(p.atWork.u - q.u, p.atWork.v - q.v) < .7)); return a.atWork = L.length ? L[Math.floor(a.rng.next() * L.length)] : null; }
  spot(a: Agent, ok: (s: FSpot) => boolean): FSpot | null { const F = this.F, L = F.spots.filter(s => this.set.has(s.room) && F.free1(s) && ok(s)); if (!L.length) return null; const s = L[Math.floor(a.rng.next() * L.length)]; s.by = a; return s; }
  /** everybody has their own bed: couples share the big one */
  bed(a: Agent): FSpot | null { const F = this.F, B = F.spots.filter(s => this.set.has(s.room) && s.type === 'bed'); if (!B.length) return null; const rk = (s: FSpot) => { const b = F.base(s.room); return b === 'master' ? 0 : b === 'bedroom' || b === 'hotelroom' ? 1 : b === 'studio' ? 2 : b === 'kids' ? 3 : b === 'service_bed' ? 6 : 4; }; B.sort((x, y) => rk(x) - rk(y) || x.k - y.k); const help = HOMEJOB.test(a.card.jobId) && a.duty; let L = help ? B.filter(s => rk(s) === 6) : B.filter(s => rk(s) < 3); if (!L.length) L = B; const i = Math.max(0, this.family.indexOf(a.person)); for (let k = 0; k < L.length; k++) { const s = L[(i + k) % L.length]; if (F.free1(s) || s.by === a) return s; } for (const s of B) if (F.free1(s)) return s; return null; }
  /** household by age */ family: number[] = [];
  /** point on the inner side of a door of this unit */
  inner(d: FDoor, dist: number): [number, number] { return this.F.beside(d, this.F.lay.rooms[d.a]?.unit === this.unit ? -1 : 1, dist); }
  staff(s: Station): Agent | null { return this.people.find(a => a.duty && !a.dead && stationOf(JB[a.card.jobId]) === s) ?? null; }
  measure(c: number[]) { this.dist = Math.max(0, Math.hypot(this.x - c[0], this.z - c[2]) - this.rad); const by = this.F.L.byId; let v = false; for (const r of this.rooms) if (by.get(r)?.vis) { v = true; break; } this.vis = v; }
}
/** a building with loaded storeys */
export interface Site { id: string; /** in the city tables, −1 unknown */ b: number; /** city shop of every shop of the record */ shops: number[]; in: Inside[] | null; at: number; asking: boolean; homes: { h: number; floor: number; unit: string }[]; plan: any; rec: any }

export class Indoor {
  floors = new Map<string, Floor>(); crews = new Map<string, Crew>(); sites = new Map<string, Site>(); private job: { F: Floor; g: Generator<void> } | null = null; private t1 = 0; private t2 = 0; private t3 = 0; private tick = 0; private beat = 0; private folk: Actor[] = []; private rng = new Rng(77231); private kept = new Set<string>(); private pool: { x: number; z: number; by: Map<number, number[]>; all: number[] } | null = null; private gates: { b: string; id: number; x: number; z: number; t: number }[] = []; private near: Agent[] = []; private rob = 0; stats = { floors: 0, crews: 0, people: 0, buildMs: 0, longest: 0, recruits: 0, received: 0, rides: 0 };
  constructor(private P: Peds) { const E: any = P.ctx.events; E?.on?.('knock', (e: any) => { try { this.knock(e); } catch (x) { console.error('[peds] knock', x); } }); }
  private get I(): any { return this.P.ctx.interiors; } private get B(): any { return this.P.ctx.buildings; }
  /** plan minutes → seconds of the game */ private secs(m: number) { const k = (this.P.ctx.env as any)?.timeScale; return m * 60 / (k > 0 ? k : 30); }
  /** away with everybody (jump in time or space) */ reset() { for (const C of this.crews.values()) { C.first = true; C.people.length = 0; for (const t of C.tills) { t.line.length = 0; t.clerk = t.now = null; } C.calls.length = 0; } for (const s of this.sites.values()) { s.in = null; s.at = -99; s.asking = false; } this.t1 = this.t2 = 0; }
  // ================================================================ frame
  step(dt: number) { const I = this.I, P = this.P; if (!I?.levels || !P.life.ok) return; if ((this.t1 -= dt) <= 0) { this.t1 = .4; this.survey(); } this.build(P.stage.fresh || this.tick < 6 ? 8 : .6); if ((this.t2 -= dt) <= 0) { this.t2 = .45; this.manage(); } if ((this.t3 -= dt) <= 0) { this.t3 = .2; this.sight(); this.shutGates(); this.intruder(); } }
  /** which storeys matter */
  private survey() {
    const P = this.P, c = P.cam, R = P.T.near * .9; this.tick++; for (const L of this.I.levels.values()) { if (L.dead || !L.rooms?.length || L.o.kind === 'roof') continue; const dx = Math.max(L.mn[0] - c[0], 0, c[0] - L.mx[0]), dz = Math.max(L.mn[2] - c[2], 0, c[2] - L.mx[2]), dy = Math.max(L.mn[1] - c[1], 0, c[1] - L.mx[1]), d = Math.hypot(dx, dz); if (d > R || dy > 6.5) continue; let F: any = this.floors.get(L.key); if (F && F.L !== L) { this.drop(F); F = null; } if (!F) { F = new Floor(this.I, L); this.floors.set(L.key, F); } F.d = d + dy * 2; F.tick = this.tick; }
    for (const F of [...this.floors.values()] as any[]) if (F.tick !== this.tick && (F.L.dead || this.tick - F.tick > 12 || !this.I.levels.has(F.key))) this.drop(F); for (const [k, s] of this.sites) if (![...this.floors.values()].some(F => F.id === s.id)) this.sites.delete(k); this.stats.floors = this.floors.size; }
  private drop(F: Floor) { F.dead = true; this.floors.delete(F.key); if (this.job?.F === F) this.job = null; for (const [k, C] of this.crews) if (C.F === F) { C.dead = true; this.crews.delete(k); } for (const a of [...this.P.sim.all]) if (a.F === F && a.inside && !a.dead && !a.keep) this.P.remove(a); }
  /** one storey after the other, a little per frame */
  private build(ms: number) {
    const t0 = performance.now(); for (; ;) { if (!this.job) { let b: any = null; for (const F of this.floors.values() as any) if (F.ver !== F.L.ver && (!b || F.d < b.d)) b = F; if (!b) return; this.job = { F: b, g: b.build() }; } const J = this.job; for (; ;) { const t = performance.now(); if (t - t0 > ms) return; let r: IteratorResult<void>; try { r = J.g.next(); } catch (e) { console.error('[peds] storey', J.F.key, e); J.F.ok = false; this.job = null; break; } const d = performance.now() - t; if (d > this.stats.longest) this.stats.longest = d; if (r.done) { this.stats.buildMs = J.F.stats.ms; this.job = null; if (J.F.ok) this.staffUp(J.F); break; } } } }
  /** units whose rooms have all arrived get their people */
  private staffUp(F: Floor) { for (const U of F.units.values()) { const k = F.key + '/' + U.id, old = this.crews.get(k); if (old) { old.refresh(); continue; } const kind: Kind | null = U.kind === 'shop' ? 'shop' : U.kind === 'flat' || U.kind === 'house' || U.kind === 'hotel' ? 'home' : U.kind === 'office' ? 'office' : U.kind === 'public' ? 'public' : U.kind === 'common' && U.rooms.some((r: number) => LOBBY.test(F.base(r))) ? 'lobby' : null; if (!kind) continue; const need: number[] = kind === 'lobby' ? U.rooms.filter((r: number) => LOBBY.test(F.base(r))) : U.rooms; if (!need.length || need.some(r => !F.L.byId.has(r))) continue; const C = new Crew(F, U.id, kind, this.site(F)); C.born = this.P.now; this.found(C); this.crews.set(k, C); } }
  /** where the crew stands in the tables of the city */
  private found(C: Crew) { const s = C.site, U = C.U, F = C.F, L = this.P.life.L; if (C.kind === 'shop') { C.shop = s.shops[U.shop ?? -1] ?? -1; C.place = C.shop >= 0 ? place(PK.shop, C.shop) : s.b >= 0 ? place(PK.bldg, s.b) : 0; return; } C.place = s.b >= 0 ? place(PK.bldg, s.b) : 0; if (C.kind !== 'home' || s.b < 0) return; const same = [...F.units.values()].filter((q: any) => U.kind === 'house' ? q.kind === 'house' : q.kind === 'flat' || q.kind === 'hotel').sort((a: any, b: any) => (parseInt(a.number) || a.id) - (parseInt(b.number) || b.id) || a.id - b.id), k = same.findIndex((q: any) => q.id === U.id); C.house = U.kind === 'house' ? s.homes[k]?.h ?? -1 : s.homes.filter(q => q.floor === F.li)[k]?.h ?? -1; if (C.house >= 0) { const o: number[] = []; for (let i = 0; i < L.hS[C.house]; i++) o.push(L.hP[C.house] + i); o.sort((a, b) => (L.pA[b] < 15 ? 0 : 1) - (L.pA[a] < 15 ? 0 : 1) || L.pA[b] - L.pA[a]); C.family = o; } }
  private site(F: Floor): Site {
    let s = this.sites.get(F.id); if (s) return s; const I = this.I, P = this.P, L = P.life, main = F.id.split('~')[0], x = I.S?.sites?.get?.(F.id), rec = x?.rec ?? I.recs?.get?.(main) ?? I.recs?.get?.(F.id) ?? this.B?.rec?.(main) ?? null, b = rec ? L.match(main, rec.poly) : L.bldg(main); s = { id: F.id, b, shops: [], in: null, at: -99, asking: false, homes: [], plan: x?.plan ?? null, rec };
    if (b >= 0) { const c = L.c, used = new Set<number>(), S = rec?.shops ?? []; S.forEach((q: any, i: number) => { let k = -1; for (let j = c.so[b]; j < c.so[b + 1]; j++) if (!used.has(j) && c.sname[j] === q.name) { k = j; break; } if (k >= 0) used.add(k); s!.shops[i] = k; }); S.forEach((q: any, i: number) => { if (s!.shops[i] >= 0) return; for (let j = c.so[b]; j < c.so[b + 1]; j++) if (!used.has(j) && c.sl[j] === (q.floor ?? 0) && !S.some((r: any) => r.name === c.sname[j])) { used.add(j); s!.shops[i] = j; break; } }); for (let h = L.L.bH[b]; h < L.L.bH[b + 1]; h++) { const a = L.people.address(h); s.homes.push({ h, floor: a.floor, unit: a.unit }); } s.homes.sort((p, q) => p.floor - q.floor || (parseInt(p.unit) || 0) - (parseInt(q.unit) || 0)); }
    this.sites.set(F.id, s); return s; }
  private ask(s: Site) { if (s.asking) return; if (s.b < 0) { s.in = []; s.at = this.P.now; return; } s.asking = true; this.P.life.inside(place(PK.bldg, s.b)).then(L => { s.in = L; s.at = this.P.now; s.asking = false; }, e => { s.asking = false; s.in ??= []; s.at = this.P.now; console.warn('[peds] who is inside', e?.message ?? e); }); }
  // ================================================================ who is there
  private trading(C: Crew): boolean {
    if (C.shop >= 0) return this.P.life.isOpen(C.shop);
    if (C.U.shop !== undefined && this.B?.isOpen)
      return !!this.B.isOpen(C.F.id.split('~')[0], C.U.shop);
    return this.P.tod > 9 && this.P.tod < 21;
  }
  private manage() {
    const P = this.P, now = P.now, list: Crew[] = []; this.strangers(); for (const C of this.crews.values()) { if (C.dead) continue; if (C.F.ok && C.ver !== C.F.ver) C.refresh(); let n = 0; for (const a of C.people) if (!a.dead && a.crew === C) C.people[n++] = a; C.people.length = n; for (const t of C.tills) { if (t.clerk?.dead) t.clerk = null; if (t.now?.dead) t.now = null; if (t.line.some(a => a.dead)) t.line = t.line.filter(a => !a.dead); } C.measure(P.cam); C.rank = C.dist + (C.vis ? 0 : 14) - (this.I.home?.L === C.F.L ? 20 : 0) + (C.kind === 'home' ? 4 : 0); list.push(C); }
    list.sort((a, b) => a.rank - b.rank);
    const cap = Math.round(P.T.indoor * Math.max(.3, P.density)), me = P.cam;
    // A large dining room can otherwise consume the entire indoor budget before
    // the other visible storefronts have even staffed their counters.
    const visible = (c: Crew) => c.vis && c.kind === 'shop' && c.site.in && c.trade.flow !== 'none' && c.open && !this.closed(c);
    // Establish hours before allocating the initial population. A closed bar
    // has no crew to spawn and should not reserve the cafe's breakfast seats.
    for (const c of list) if (c.kind === 'shop' && c.site.in) c.open = this.trading(c);
    const shops = list.filter(visible);
    // Guarantee each counter a basic crew. Split the remaining customer
    // seats by capacity so a cinema beside a large cafe cannot take every
    // diner while nearby kiosks collect the same share as the whole cafe.
    const base = Math.min(4, Math.floor(cap / Math.max(1, shops.length + 1)));
    const demand = shops.map(c => Math.sqrt(Math.max(0, this.room(c) - base)));
    const total = demand.reduce((a, b) => a + b, 0);
    const extra = Math.max(0, cap * .86 - shops.length * base);
    const reserve = new Map(shops.map((c, i) => [c, base + (total ? Math.floor(extra * demand[i] / total) : 0)]));
    let left = cap, all = 0, waiting = 0;
    for (const n of reserve.values()) waiting += n;
    this.cut = false;
    this.fillN = 0;
    this.fillT = performance.now();
    for (const C of list) {
      const s = C.site;
      waiting -= reserve.get(C) ?? 0;
      if (!s.in) { this.ask(s); continue; }
      if (now - s.at > 9) this.ask(s);
      if (this.closed(C)) { for (const a of C.people) if (a.until > now + 9) a.until = now; continue; }
      const available = left - waiting;
      const close = C.dist < 1 && Math.abs(C.F.y + 1.6 - me[1]) < 2;
      if (available > 0) this.fill(C, close ? available : Math.min(available, Math.max(5, Math.ceil(cap * .5))));
      else if (!C.vis && C.people.length && C.dist > 12) for (const a of [...C.people]) P.remove(a);
      left -= C.people.length;
      all += C.people.length;
    }
    this.stats.crews = list.length;
    this.stats.people = all;
    if (this.cut) this.t2 = .06;
  }
  /** characters of the story and of the shops who stand behind a counter: that till is theirs */
  private strangers() { const S = this.folk; S.length = 0; const all: any = this.P.ctx.actors?.all; if (all) for (const h of all) if (h.kind !== 'player' && h.kind !== 'animal' && h.brain !== 'peds' && h.alive !== false && !h.removed && !this.P.byActor.has(h)) S.push(h); for (const C of this.crews.values()) if (C.kind === 'shop') for (const t of C.tills) { const c = t.c?.pos; t.held = !!c && S.some(h => Math.abs(h.pos[1] - C.F.y) < 1.5 && Math.hypot(h.pos[0] - c[0], h.pos[2] - c[2]) < 1.1); if (t.held && t.clerk) { const a = t.clerk; t.clerk = null; if (!a.keep) P0(this.P, a); } } }
  /** kept free for the story, or cordoned off */
  private closed(C: Crew) { const k = C.F.id.split('~')[0]; return this.kept.has(k) || this.kept.has(k + '/' + C.F.li) || this.kept.has(k + '/' + C.F.li + '/' + C.unit) || !!this.P.zones.at(C.x, C.z); }
  /** the people of the life model who belong into this unit now */
  private due(C: Crew): Inside[] {
    const s = C.site, L = this.P.life.L, F = C.F, T = this.P.life.now(), me = place(PK.bldg, Math.max(0, s.b)), I = s.in!; const job = (p: number) => JOBS[L.pJ[p]]?.id ?? ''; if (s.b < 0) return []; const card = (n: number, p: number, k: number) => n > 1 ? hash32(p, k, s.b) % n : 0;
    switch (C.kind) {
      case 'shop': return I.filter(q => q.at === C.place && C.shop >= 0);
      case 'home': { if (C.house < 0) return []; const nh = s.homes.length, lv = C.U.kind === 'house' ? Math.max(1, (s.plan?.levels?.length ?? 2) - 1) : 1, hour = Math.floor(T.m / 60); const beds = F.spots.some(q => C.has(q.room) && q.type === 'bed'); return I.filter(q => { if (q.at !== me) return false; if (q.duty) { if (!HOMEJOB.test(job(q.p)) || s.homes[card(nh, q.p, 3)]?.h !== C.house) return false; } else if (L.pH[q.p] === NONE || L.hB[L.pH[q.p]] !== s.b) { if (q.act !== A.visit || s.homes[card(nh, q.grp || q.p, 5)]?.h !== C.house) return false; } else if (L.pH[q.p] !== C.house) return false; if (lv < 2) return true; /* houses: asleep upstairs, awake mostly where the living room is */ const i = Math.max(0, C.family.indexOf(q.p)); if (!q.duty && asleep(L, q.p, T.day, T.m)) return beds && (F.li === 0 ? lv === 1 : (i >> 1) % (lv - 1) === F.li - 1); const up = hash32(q.p, hour, 9) % 100 < 28; return up ? F.li === 1 + hash32(q.p, 4) % (lv - 1) : F.li === 0; }); }
      case 'office': { const lv: number[] = []; (s.plan?.levels ?? []).forEach((q: any, i: number) => { if (q.kind === 'office' || q.use === 'office') lv.push(i); }); if (!lv.length) lv.push(F.li); const U = [...F.units.values()].filter((q: any) => q.kind === 'office').map((q: any) => q.id); return I.filter(q => q.at === me && !DOORJOB.test(job(q.p)) && lv[card(lv.length, q.p, 3)] === F.li && U[card(U.length, q.p, 11)] === C.unit); }
      case 'lobby': { if (F.li !== 0) return []; const seen = new Set<Station>(); for (const a of C.people) if (a.duty) seen.add(stationOf(JB[a.card.jobId])); return I.filter(q => { if (q.at !== me || !q.duty || !DOORJOB.test(job(q.p))) return false; if (this.P.life.live.has(q.p)) return true; const s = stationOf(L.pJ[q.p]); if (seen.has(s)) return false; seen.add(s); return true; }); }
      default: { const lv: number[] = []; (s.plan?.levels ?? []).forEach((q: any, i: number) => { if (i < s.plan.levels.length - 1 && q.kind !== 'parking' && q.kind !== 'roof') lv.push(i); }); if (!lv.length) lv.push(F.li); return I.filter(q => q.at === me && lv[card(lv.length, q.p, 3)] === F.li); } } }
  /** how many places a business has for customers */
  private room(C: Crew): number { const n = C.seats.length, t = C.trade.flow; return t === 'dine' || t === 'cafe' || t === 'bar' ? n || C.area / 3 : t === 'wait' ? n * .6 + C.tills.length * 2 + C.area / 24 : t === 'treat' || t === 'hall' || t === 'desk' ? n || C.area / 12 : t === 'none' ? 0 : Math.min(44, C.area / 9); }
  private cut = false; private fillT = 0; /** people made in this step */ private fillN = 0;
  /** hands a business of this size needs at this hour, the most important first */
  private roster(C: Crew, h: number): [Station, string[]][] { const f = C.trade.flow, base = f === 'dine' ? DINER : CREW[C.tpl] ?? ANYSHOP, o = [...base], cap = this.room(C) * C.trade.full * (.3 + .7 * curve(PEAK[f], h)), t = base.find(q => q[0] === 'till'); if (t) { const n = Math.min(C.tills.length, 1 + Math.floor(cap / (f === 'wait' ? 5 : f === 'shop' ? 8 : 15))); for (let k = base.filter(q => q[0] === 'till').length; k < n; k++) o.push(t); } if (f === 'dine') { for (let k = 1; k < Math.min(5, Math.round(cap / 10)); k++) o.push(['table', ['waiter']]); if (cap > 26) o.push(['kitchen', ['cook', 'kitchen']]); } else if ((f === 'cafe' || f === 'bar') && cap > 12) o.push(['table', ['waiter']]); if (f === 'cafe' && cap > 8 && C.tpl !== 'icecream') o.push(['kitchen', ['cook', 'kitchen']]); if (f === 'treat') for (let k = 1; k < Math.min(4, Math.round(cap * .8)); k++) o.push(['chair', ['stylist']]); if (f === 'shop' && C.area > 90) o.push(['floor', ['clerk']]); if (f === 'shop' && C.area > 260) o.push(['floor', ['clerk']], ['clean', ['cleaner']]); return o; }
  private fill(C: Crew, left: number) {
    const P = this.P, now = P.now, T = P.life.now(), first = C.first, unseen = first || !C.vis && C.dist > 5, ms = P.stage.fresh ? 60 : 2.2; C.first = false; const live = P.life.live, dead = P.life.dead; let n = C.people.length; /* a full room is staffed over several frames */ const more = () => { if (n >= left) return false; if (this.fillN > 0 && performance.now() - this.fillT > ms) { this.cut = true; if (first && now - C.born < 8) C.first = true; return false; } return true; }; const D = this.due(C); const hid = unseen ? -1 : this.back(C); const can = unseen || hid >= 0; const until = (p: number, m: number) => { let e = m; const Q = P.life.planOf(p, T.day); for (let i = 0; i < Q.n; i++) if (Q.at[i] === C.place && Q.t0[i] <= T.m + 1 && Q.t1[i] > T.m) e = Q.t1[i]; return now + Math.max(15, this.secs(e - T.m)); };
    const put = (p: number, o: any) => { const a = this.put(C, p, { inst: unseen, room: unseen ? undefined : hid, ...o }); if (a) { n++; this.fillN++; } return a; };
    if (C.kind !== 'shop') { let k = 0; const cap = C.kind === 'home' ? 9 : C.kind === 'lobby' ? 3 : Math.max(2, Math.round(C.seats.length * .95 + C.area / 40)); const byG = C.groups; for (const q of D) { if (!more() || n >= cap) break; if (live.has(q.p) || dead.has(q.p) || !can || !first && k > 1) continue; let gr: Group | null = null; if (q.grp) { gr = byG.get(q.grp) ?? null; if (!gr || gr.list.every(a => a.dead)) byG.set(q.grp, gr = new Group(q.grp)); } if (put(q.p, { duty: q.duty, act: q.act, until: until(q.p, q.until), at: C.place, gr })) k++; }
      if (C.kind === 'lobby' && C.F.li === 0 && first && !C.people.length && more() && C.tills.length + (C.F.spots.some(s => C.has(s.room) && (s.type === 'desk' || s.type === 'reception')) ? 1 : 0) > 0) { const p = this.hire(C, ['doorman', 'guard']); if (p) put(p, { duty: true, act: A.work, until: now + this.secs(200), at: C.place }); } return; }
    // ---- a business
    const h = P.tod; if (!C.open || C.trade.flow === 'none') { for (const a of C.people) if (a.until > now + 60) a.until = now + a.rng.range(4, a.duty ? 50 : 22); return; }
    const st = C.people.filter(a => a.duty).length, max = Math.max(2, Math.min(10, Math.ceil(C.area / 22) + 1, Math.ceil(left * .5))); let ns = st; for (const q of D) if (q.duty && more() && ns < max && can && !live.has(q.p) && !dead.has(q.p) && put(q.p, { duty: true, act: A.work, until: until(q.p, q.until), at: C.place })) ns++;
    if (can && ns < max) { const need = this.roster(C, h); const have: Record<string, number> = {}; for (const a of C.people) if (a.duty) { const k = stationOf(JB[a.card.jobId]); have[k] = (have[k] ?? 0) + 1; } const seen: Record<string, number> = {}; for (const [s, jobs] of need) { seen[s] = (seen[s] ?? 0) + 1; if ((have[s] ?? 0) + (s === 'till' ? C.tills.filter(t => t.held).length : 0) >= seen[s] || !more() || ns >= max + 1 || s === 'kitchen' && !C.works.length && !C.F.spots.some(q => C.has(q.room) && q.type === 'cook')) continue; const p = this.hire(C, jobs); if (p && put(p, { duty: true, act: A.work, until: now + this.secs(150 + this.rng.next() * 240), at: C.place })) { ns++; have[s] = (have[s] ?? 0) + 1; } } }
    // ---- customers
    const cap = this.room(C), vis = D.filter(q => !q.duty), g = C.people.length - ns, share = cap * C.trade.full * curve(PEAK[C.trade.flow], h) * C.jit * P.density * (1 - .3 * Math.min(1, P.garua)); C.want = Math.min(Math.ceil(cap * .92), Math.max(Math.min(vis.length, share * 1.6 + 1), Math.round(share * .62))); let w = C.want - g; const stay = (a?: number) => this.rng.range(C.trade.stay[0], C.trade.stay[1]) * (first ? .1 + .9 * this.rng.next() : a ?? 1);
    if (unseen && w > 0) { const by = new Map<number, Inside[]>(); for (const q of vis) if (!live.has(q.p) && !dead.has(q.p)) { const k = q.grp || -q.p, L = by.get(k); L ? L.push(q) : by.set(k, [q]); } for (const G of by.values()) { if (w <= 0 || !more()) break; const gr = G.length > 1 ? new Group(G[0].grp) : null, e = now + stay(); for (const q of G) if (n < left && put(q.p, { act: q.act, until: e, at: C.place, gr })) w--; } let guard = 0; while (w > 0 && more() && guard++ < 14) { const L = this.party(C, w), gr = L.length > 1 ? new Group(this.rng.int(1, 1e9)) : null, e = now + stay(); if (!L.length) break; for (const p of L) if (n < left && put(p, { act: C.trade.flow === 'bar' ? A.bar : C.trade.flow === 'dine' || C.trade.flow === 'cafe' ? A.eat : A.shop, until: e, at: C.place, gr, drawn: true })) w--; else guard++; } }
    else if (w > 0 && n < left && now > C.nextIn) { C.nextIn = now + this.rng.range(3, 11); if (C.F.li === 0 && C.entry?.out) this.recruit(C); } }
  /** a room of the unit that nobody can look into: people come out of there */
  private back(C: Crew): number { const by = C.F.L.byId, L = C.rooms.filter(r => C.F.cells.has(r) && by.get(r) && !by.get(r).vis && !/^(closet|stairs|elevator|well|patio)$/.test(C.F.base(r))); return L.length ? L[this.rng.int(0, L.length - 1)] : -1; }
  /** everybody within some streets by profession; made anew after some hundred metres */
  private people(): { by: Map<number, number[]>; all: number[] } { const P = this.P, c = P.life.c, L = P.life.L, x = P.cam[0], z = P.cam[2]; let q = this.pool; if (q && Math.hypot(q.x - x, q.z - z) < 260) return q; q = this.pool = { x, z, by: new Map(), all: [] }; for (let b = 0; b < c.nB; b++) { const dx = c.bx[b] - x, dz = c.bz[b] - z; if (dx * dx + dz * dz > 520 * 520) continue; for (let h = L.bH[b]; h < L.bH[b + 1]; h++) for (let k = 0; k < L.hS[h]; k++) { const p = L.hP[h] + k, j = L.pJ[p], a = q.by.get(j); a ? a.push(p) : q.by.set(j, [p]); if (L.pA[p] >= 18 && L.pA[p] < 82) q.all.push(p); } } return q; }
  private hire(C: Crew, jobs: string[]): number { const Q = this.people(), P = this.P, T = P.life.now(), L = P.life.L, ok = (p: number) => !P.life.live.has(p) && !P.life.dead.has(p) && !asleep(L, p, T.day, T.m); for (const j of jobs) { const l = Q.by.get(JB[j]); if (l) for (let t = 0; t < 12; t++) { const p = l[hash32(C.U.seed ?? 1, C.F.li, t, l.length) % l.length]; if (ok(p)) return p; } } for (let t = 0; t < 30 && Q.all.length; t++) { const p = Q.all[hash32(C.U.seed ?? 1, C.unit, t) % Q.all.length]; if (L.pA[p] < 62 && L.pA[p] > 18 && ok(p)) return p; } return 0; }
  /** some who might come here together */
  private party(C: Crew, max: number): number[] { const Q = this.people(), P = this.P, r = this.rng, T = P.life.now(), L = P.life.L; if (!Q.all.length) return []; const f = C.trade.flow; const n = Math.min(max + 1, f === 'dine' ? r.weighted([[1, 2], [2, 5], [3, 2], [4, 2]] as any) : f === 'cafe' || f === 'bar' ? r.weighted([[1, 4], [2, 5], [3, 2], [4, 1]] as any) : r.bool(.2) ? 2 : 1) as number; const ok = (p: number) => !P.life.live.has(p) && !P.life.dead.has(p) && !asleep(L, p, T.day, T.m); let a = 0; for (let t = 0; t < 20 && !a; t++) { const p = Q.all[r.int(0, Q.all.length - 1)]; if (ok(p) && (f !== 'bar' || L.pA[p] < 50) && (f !== 'train' || L.pA[p] < 62)) a = p; } if (!a) return []; const o = [a]; if (n > 1) { const h = L.pH[a]; if (h !== NONE && r.bool(.5)) for (let k = 0; k < L.hS[h] && o.length < n; k++) { const p = L.hP[h] + k; if (p !== a && L.pA[p] > (f === 'bar' ? 18 : 3) && ok(p)) o.push(p); } for (let t = 0; t < 30 && o.length < n; t++) { const p = Q.all[r.int(0, Q.all.length - 1)]; if (!o.includes(p) && Math.abs(L.pA[p] - L.pA[a]) < 12 && ok(p)) o.push(p); } } return o; }
  /** somebody joins the crew; the script is started by the caller */
  private join(a: Agent, C: Crew) { const F = C.F; a.role = 'indoor'; a.F = F; a.crew = C; a.unit = C.unit; a.unitKey = F.key; a.inside = { bldg: F.id, level: F.li }; a.home0 = within; a.goingOut = a.comingIn = false; a.arrived = true; a.paid = a.served = false; a.toSee = undefined; a.seenN = 0; a.basket = null; a.till = null; a.atLook = a.atWork = null; a.carer = null; a.woken = false; a.waiting = null; if (!C.people.includes(a)) C.people.push(a); }
  private put(C: Crew, p: number, o: { duty?: boolean; act: number; until: number; inst: boolean; room?: number; gr?: Group | null; at: number; drawn?: boolean }): Agent | null {
    const P = this.P, L = P.life; if (!p || L.live.has(p) || L.dead.has(p)) return null; const F = C.F, r = this.rng; let s: [number, number] | null = null; for (let t = 0; t < 4 && !s; t++) s = F.stand(o.room ?? C.main[r.int(0, C.main.length - 1)], () => r.next(), { clear: .45, ok: (x, z) => !C.people.some(q => Math.hypot(q.x - x, q.z - z) < .55) }); if (!s) return null;
    const a = P.make(P.person(p), p, s[0], F.y, s[1], r.range(-3, 3)); this.join(a, C); a.duty = !!o.duty; a.act = o.act; a.place = o.at; a.from = 0; a.instant = o.inst; a.until = o.until; a.i = this.entry(p, o.drawn || !L.planOf ? 0 : o.at, !!o.drawn); if (o.gr) o.gr.add(a); this.dress(a, C); P.resume(a); return a; }
  /** entry of today's plan: the present one of a place, or the one before now for people who are only passing time here */
  private entry(p: number, at: number, drawn: boolean): number { const T = this.P.life.now(), Q = this.P.life.planOf(p, T.day); for (let i = 0; i < Q.n; i++) if (Q.t1[i] > T.m && (drawn || Q.at[i] === at)) return drawn ? i - 1 : i; return Q.n; }
  private dress(a: Agent, C: Crew) { const P = this.P; if (C.kind === 'home' && !a.duty) { a.role0 = a.act === A.visit ? a.card.look.role : a.card.look.role === 'business' ? null : a.card.look.role; if (a.act === A.visit) outfit(P, a); } else outfit(P, a); if (a.duty) this.titled(a); this.indoors(a); }
  private titled(a: Agent) { const j = JOBS[JB[a.card.jobId]], up = (s: string) => s[0].toUpperCase() + s.slice(1); if (j && j.hours !== 'none') a.trade = [up(j.es), up(j.esf ?? j.es), up(j.en)]; }
  /** umbrellas are closed under a roof */ private indoors(a: Agent) { const u = a.umbrella; if (!u) return; const t = u.tint, b = u.bone; this.P.gear.drop(u); a.drop(u); a.gest(null); a.umbrella = null; a.wet = give(a, 'umbrella_closed', b, { tint: t }); }
  private outdoors(a: Agent) { const w = a.wet; if (!w) return; const t = w.tint, b = w.bone; this.P.gear.drop(w); a.drop(w); a.wet = null; if (this.P.garua > .1) a.umbrella = give(a, 'umbrella', b, { tint: t, big: true }); else give(a, 'umbrella_closed', b, { tint: t }); }
  // ================================================================ in from the street
  /** floor at street level and door for somebody who wants into a place; null = nothing of it is loaded */
  private aim(a: Agent): { F: Floor; d: FDoor; C: Crew | null; li: number } | null {
    const P = this.P, c = P.life.c, k = pkind(a.place), i = pidx(a.place); let b = -1, C: Crew | null = null, li = 0; if (k === PK.shop) { if (c.sc[i] >= STREET0 || c.sb[i] === NONE) return null; b = c.sb[i]; for (const q of this.crews.values()) if (q.shop === i) C = q; li = C ? C.F.li : Math.max(0, c.sl[i]); } else if (k === PK.bldg) b = i; else return null; let s: Site | null = null, F: Floor | undefined; for (const q of this.sites.values()) if (q.b === b) { const f = this.floors.get(q.id + '/0'); if (f?.ok && !f.dead) { s = q; F = f; break; } } if (!s || !F) return null;
    if (k === PK.bldg && a.person) { const L = P.life.L, h = L.pH[a.person]; if (h !== NONE && L.hB[h] === b) { for (const q of this.crews.values()) if (q.house === h && q.site.id === s.id && (!C || q.F.li === 0)) C = q; li = C ? C.F.li : s.homes.find(q => q.h === h)?.floor ?? 0; } else for (const q of this.crews.values()) if (q.site === s && q.kind !== 'shop' && q.kind !== 'home' && (!C || q.kind === 'public' || q.kind === 'office')) { C = q; li = q.F.li; } }
    if (C && this.closed(C)) return null;
    const D = C && C.F === F ? F.streetDoors(C.unit, C.section) : F.streetDoors(-1);
    let d: FDoor | null = null, bd = 1e9; for (const q of D) { const [x, z] = F.outside(q, .9), e = Math.hypot(a.x - x, a.z - z) - q.w * .4; if (e < bd) { bd = e; d = q; } } return d ? { F, d, C, li } : null; }
  /** can this person walk in for real? (asked before the last steps) */
  takes(a: Agent): boolean { if (a.dist > 60 || a.mode === 3) return false; const t = this.aim(a); if (!t) return false; const [x, z] = t.F.outside(t.d, .9); return Math.hypot(a.x - x, a.z - z) < 9; }
  /** through the door and on to wherever the person belongs. False = not possible, use the simple way */
  *receive(a: Agent): Gen {
    const P = this.P; if (a.dist > 60) return false; const t = this.aim(a); if (!t) return false; const { F, d, C, li } = t, [ox, oz] = F.outside(d, .85);
    // A large lot's street address can be around the corner from the real lobby.
    // Follow the sidewalk to that door instead of fading out at the address.
    const distance = Math.hypot(a.x - ox, a.z - oz);
    if (distance > 45) return false;
    a.aside(null);
    if (distance > 9) yield* wayTo(P, a, ox, oz, { stop: .3 });
    else if (distance > .4) yield* walkTo(P, a, ox, oz, { stop: .3, hw: .6 });
    if (F.dead || Math.hypot(a.x - ox, a.z - oz) > 1.6) return false; const act = a.act, duty = act === A.work && k0(a) && !!C && C.kind !== 'home', until = a.until; void until;
    a.inside = { bldg: F.id, level: F.li }; a.F = F; a.unit = C && C.F === F ? C.unit : -1; a.unitKey = F.key; a.crew = null; a.comingIn = true; a.role = 'indoor'; a.act = act; const p = F.within(d, .85); const ok = yield* goTo(P, a, p[0], p[1], { stop: .25 }); if (!ok || F.dead) { this.vanish(a); yield 9; return true; } this.indoors(a); this.stats.received++;
    if (li !== F.li) { const r = yield* this.between(a, F, li, C?.section); if (r !== true || !C || C.dead) { this.vanish(a); yield 9; return true; } } else if (!C || C.dead) { yield* this.through(a, F); return true; }
    const T = P.life.now(), Q = a.person ? P.life.planOf(a.person, T.day) : null, e = Q && !a.detour && a.i < Q.n && Q.at[a.i] === a.place ? Q.t1[a.i] : T.m + 30; this.join(a, C); a.duty = duty; if (duty) this.titled(a); a.until = C.kind === 'shop' && !duty ? P.now + a.rng.range(C.trade.stay[0], C.trade.stay[1]) : P.now + Math.max(40, this.secs(e - T.m)); a.instant = false; P.resume(a); return true; }
  /** nobody of the crew known: into the depth of the house and out of sight */
  private *through(a: Agent, F: Floor): Gen { const P = this.P, r = a.rng, R = [...F.cells.keys()].filter(q => F.units.get(F.lay.rooms[q]?.unit)?.kind === 'common' && !F.L.byId.get(q)?.vis); for (let t = 0; t < 3 && R.length; t++) { const p = F.stand(R[r.int(0, R.length - 1)], () => r.next()); if (p && (yield* goTo(P, a, p[0], p[1]))) break; } yield* this.unseen(a); }
  /** waits until nobody looks, then is gone */
  private *unseen(a: Agent): Gen { const P = this.P, t = P.now; while (P.now - t < 40 && !a.hid && a.dist < 60 && P.seen(a.x, a.y, a.z)) yield .7; this.vanish(a); yield 9; }
  private vanish(a: Agent) { const P = this.P; if (a.dead) return; if (a.person && a.place) { const T = P.life.now(); if (!P.life.pins.has(a.person)) P.life.pins.set(a.person, { at: a.place, act: a.act, until: T.abs + 25 }); } if (a.hid || !P.seen(a.x, a.y, a.z)) P.remove(a); else P.fade(a); }
  /** somebody who passes by and feels like coming in */
  private recruit(C: Crew): boolean {
    const P = this.P, F = C.F, e = C.entry!; const [ox, oz] = F.outside(e, 1.05), [ix, iz] = F.within(e, .3), l = Math.hypot(ox - ix, oz - iz) || 1, nx = (ox - ix) / l, nz = (oz - iz) / l, L = this.near; P.sim.near(ox, oz, 26, L); let b: Agent | null = null, bs = 1e9; for (const a of L) { if (a.role !== 'walker' || a.inside || a.busy || a.react || a.talking || a.leaving || a.taken || a.keep || a.held || a.detour || a.waiting || a.mode !== 1 || a.haste > 1.25 || !a.path || a.done || a.atKerb || a.cross && a.ps > a.cross.s0 - 1.5 && a.ps < a.cross.s1 + .5 || a.group && a.group.lead !== a || Math.abs(a.y - F.y) > 1.6 || a.actor && a.actor.brain !== 'peds') continue; const dx = ox - a.x, dz = oz - a.z, d = Math.hypot(dx, dz); if (d < 3.5) continue; const out = -(dx * nx + dz * nz); if (out < -.6 || out > 11) continue; const f = (dx * Math.sin(a.yaw) + dz * Math.cos(a.yaw)) / d; if (f < .25) continue; if (C.trade.flow === 'train' && a.card.age > 60 || C.trade.flow === 'bar' && a.card.age < 18) continue; const s = d * (1.6 - f) + a.rng.next() * 5 + out * .5; if (s < bs) { bs = s; b = a; } }
    if (!b) return false; for (const m of b.group ? b.group.list : [b]) { m.detour = { place: m.place, i: m.i, act: m.act, mode: m.mode, left: m.left, from: m.from }; m.place = C.place; m.act = C.trade.flow === 'bar' ? A.bar : C.trade.flow === 'dine' || C.trade.flow === 'cafe' ? A.eat : A.shop; m.until = 0; } b.run(this.turnIn(b, C)); this.stats.recruits++; return true; }
  private *turnIn(a: Agent, C: Crew): Gen { const P = this.P, F = C.F, [x, z] = F.outside(C.entry!, 1.05); a.watch([x, a.y + 1.5, z], P.now + 2.5); a.arrived = false; yield* walkTo(P, a, x, z, { stop: .5, speed: a.v0 * .95, hw: 1 }); if (!C.dead && Math.hypot(a.x - x, a.z - z) < 1.6) { a.arrived = true; if (yield* this.receive(a)) return; } this.resumeDay(a); }
  /** back to what one was about before the visit */
  private resumeDay(a: Agent) { for (const m of a.group && a.group.lead === a ? [...a.group.list] : [a]) { const q = m.detour; if (!q) continue; m.detour = null; m.from = m.place; m.place = q.place; m.i = q.i; m.act = q.act; m.mode = q.mode; m.left = q.left; m.arrived = false; m.until = 0; } a.role = 'walker'; a.path = null; a.done = true; this.P.resume(a); }
  // ================================================================ out again
  *out(a: Agent): Gen {
    const P = this.P, F: Floor | null = a.F, C: Crew | null = a.crew; if (C) { const i = C.people.indexOf(a); if (i >= 0) C.people.splice(i, 1); } a.crew = null; a.goingOut = true; a.duty = false; a.rooted = false; a.trade = null; if (!F || F.dead || !F.ok) { this.vanish(a); yield 9; return; } let G: Floor = F; if (F.li !== 0) { const r = yield* this.between(a, F, 0); if (r !== true) { this.vanish(a); yield 9; return; } G = a.F; }
    const D = G.streetDoors(a.unitKey === G.key ? a.unit : -1, G.sectionAt(a.x, a.z)).sort((p, q) => { const f = (d: FDoor) => { const [x, z] = G.outside(d); return Math.hypot(x - a.x, z - a.z) + (/main|shop|unit/.test(d.role) ? 0 : 9); }; return f(p) - f(q); });
    for (const d of D.slice(0, 3)) {
      const [x, z] = G.outside(d, .8);
      if (yield* goTo(P, a, x, z, { stop: .35 })) {
        // An exit ends only a step beyond the door. There may be no next
        // indoor path segment on which through() could close it.
        const leaf = G.leaf(d);
        if (leaf && leaf.to !== 0 && !leaf.gone) this.shut(leaf, a, d);
        yield* this.street(a);
        return;
      }
      if (a.dead) return;
      yield .3;
    }
    yield* this.unseen(a);
  }
  /** the first steps in the open */
  private *street(a: Agent): Gen {
    const P = this.P, gr: Group | null = a.group; a.inside = null; a.F = null; a.unit = -1; a.unitKey = ''; a.home0 = null; a.goingOut = false; a.role = 'walker'; a.instant = false; a.hid = false; a.outside = true; this.outdoors(a); const y = P.y(a.x, a.z, a.y); void y;
    if (pkind(a.place) === PK.bldg) { const c = P.life.c, i = pidx(a.place), dx = c.dx[i], dz = c.dz[i], g = Math.hypot(c.ex[i] - dx, c.ez[i] - dz); if (g > 1.4 && g < 40 && Math.hypot(a.x - dx, a.z - dz) < 45) { P.line(a, dx, dz, { stop: .5, speed: a.v0 * .9, hw: .4 }); const t = P.now; yield () => { this.ahead(a); return a.done || P.now - t > 30; }; } }
    if (gr && gr.list.length > 1) { const lead = gr.lead, t = P.now; if (lead === a) { yield () => gr.list.every(m => m === a || !m.inside) || P.now - t > 24; } else { yield () => gr.lead === a || lead.dead || !lead.inside && !lead.arrived || P.now - t > 34; if (gr.lead !== a && !lead.dead && (lead.inside || lead.arrived)) gr.remove(a); } }
    a.arrived = false; if (a.detour) { this.resumeDay(a); return; } if (yield* onward(P, a)) { P.resume(a); return; } yield* leaveSomehow(P, a); }
  // ================================================================ from storey to storey
  /** true = there; anything else: out of sight, may vanish */
  private *between(a: Agent, F: Floor, li: number, destination = 0): Gen { let q: any = null, bd = 1e9; const lo = Math.min(li, F.li), hi = Math.max(li, F.li); for (const l of this.I.lifts?.all?.values?.() ?? []) { if (l.s.id !== F.id || l.from > lo || l.to < hi || l.power === false || !l.land.has(F.li)) continue; const d = Math.hypot(l.x - a.x, l.z - a.z); if (d < bd) { bd = d; q = l; } } const few = hi - lo < 2 && a.card.age < 58; if (q && !few) { const r = yield* this.ride(a, q, F, li); if (r !== null) return r; } const r = yield* this.steps(a, F, li, destination); if (r !== null) return r; if (q && few) { const s = yield* this.ride(a, q, F, li); if (s !== null) return s; } yield* this.unseen(a); return false; }
  /** calls the lift, waits, rides. null = no lift to be had */
  private *ride(a: Agent, q: any, F: Floor, li: number): Gen {
    const P = this.P, pl = () => P.ctx.player?.ent?.pos ?? P.cam, s = ((a.id * 7) % 5 - 2) * .22, x = q.x + q.nx * (.95 + (a.id % 3) * .25) + q.nz * s, z = q.z + q.nz * (.95 + (a.id % 3) * .25) - q.nx * s; if (!(yield* goTo(P, a, x, z, { yaw: q.yaw + Math.PI, stop: .3 }))) return null; a.rooted = false; if (!(q.state === 'open' && q.at === F.li)) { if (a.dist < 40) yield* gesture(P, a, 'press_button', { mask: 'armR' }); q.call(F.li); } const t0 = P.now; let c = t0; while (!(q.state === 'open' && q.at === F.li && q.k > .9)) { if (P.now - t0 > 55 || F.dead || q.power === false) return null; if (P.now - c > 5) { q.call(F.li); c = P.now; } yield .2; }
    this.stats.rides++; yield a.rng.range(.1, .5); const m = ((a.id % 3) - 1) * .3, cx = q.cx + q.nz * m, cz = q.cz - q.nx * m; a.go(Path.line([[a.x, F.y, a.z], [q.x + q.nx * .15, F.y, q.z + q.nz * .15], [cx, F.y, cz]], .1), { speed: 1, stop: .15 }); const t1 = P.now; yield () => a.done || P.now - t1 > 4; a.want = 0; a.path = null; a.done = true; if (!q.inside([a.x, q.y + .1, a.z], .15)) { if (q.at === F.li && q.state !== 'run' && P.now - t0 < 80) return yield* this.ride(a, q, F, li); return null; }
    a.ride = q; a.mobile = true; a.rooted = true; a.face = q.yaw; try { const far = () => !this.floors.get(F.id + '/' + li)?.ok && !q.inside(pl(), .3); if (!far()) q.call(li); const t2 = P.now; for (; ;) { if (far()) { if (q.k <= .05) return false; } else if (q.at === li && q.state === 'open' && q.k > .8) break; else if (q.state === 'idle' && q.at !== li) q.call(li); if (P.now - t2 > 70) return false; yield .15; } } finally { a.ride = null; a.rooted = false; }
    let G = this.floors.get(F.id + '/' + li); const t3 = P.now; while (!G?.ok && P.now - t3 < 8) { yield .3; G = this.floors.get(F.id + '/' + li); } if (!G?.ok) return false; a.F = G; a.inside = { bldg: G.id, level: li }; a.y = G.y; a.go(Path.line([[a.x, G.y, a.z], [q.x + q.nx * 1.3, G.y, q.z + q.nz * 1.3]], .15), { speed: 1.05, stop: .25 }); const t4 = P.now; yield () => a.done || P.now - t4 > 4; a.want = 0; a.path = null; a.done = true; return true; }
  private *steps(a: Agent, F: Floor, li: number, destination: number): Gen {
    const P = this.P, dir = Math.sign(li - F.li);
    let G = F;
    for (let n = 0; n < 40 && G.li !== li; n++) {
      const H = this.floors.get(F.id + '/' + (G.li + dir));
      const lower = dir > 0 ? G : H;
      if (!lower?.ok) return n ? false : null;
      // Independent stairs in the same building may serve different
      // wings. Walk to a reachable flight that lands in the right one.
      let way: number[][] | null = null;
      for (const r of lower.lay.rooms) {
        if (!r.stairs) continue;
        const path = lower.climb(r.id);
        if (!path) continue;
        if (dir < 0) path.reverse();
        const [x, , z] = path.at(-1)!;
        if (destination && H?.ok && H.li === li && H.sectionAt(x, z) !== destination) continue;
        if (yield* goTo(P, a, path[0][0], path[0][2], { stop: .35 })) { way = path; break; }
      }
      if (!way) return n ? false : null;
      a.go(Path.line([[a.x, a.y, a.z], ...way], .2), { speed: a.v0 * .6, stop: .25 });
      const t = P.now;
      yield () => a.done || P.now - t > 45;
      a.want = 0; a.path = null; a.done = true;
      const next = this.floors.get(F.id + '/' + (G.li + dir));
      if (!next?.ok) return false;
      G = next; a.F = G; a.inside = { bldg: G.id, level: G.li };
    }
    return G.li === li;
  }
  // ================================================================ doors
  /** may this person not go through here? */
  barred(a: Agent, F: Floor, d: FDoor): boolean {
    if (d.role === 'garage') return true; if (d.out) return !(a.goingOut || a.comingIn); const R = F.lay.rooms, ua = R[d.a]?.unit ?? -1, ub = R[d.b]?.unit ?? -1, own = a.unitKey === F.key ? a.unit : -1; if (ua !== ub) { const no = (u: number) => u !== own && F.units.get(u)?.kind !== 'common'; if (no(ua) || no(ub)) return true; return !a.goingOut && !a.comingIn && own >= 0 && F.units.get(own)?.kind !== 'common'; } const C: Crew | null = a.crew; return C?.kind === 'shop' && !a.duty && (STAFF.test(F.base(d.a)) || STAFF.test(F.base(d.b))); }
  open(L: any, a: Agent) { const P = this.P, now = P.now; if (L.pedT !== undefined && now - L.pedT < .9 && now >= L.pedT) return; L.pedT = now; if (L.locked) L.locked = false; const who = a.actor ?? { pos: [a.x, a.y, a.z] }; const was = L.open ?? 0; L.set(1, who); if (L.auto !== 'sensor' && was < .2 && a.actor && a.dist < 18 && !a.upper && P.clip(a, 'open_door')) a.gest('open_door', { loop: false, mask: a.gear.some(g => g.bone === 'grip_r' && !g.fix) ? 'armL' : 'armR', fade: .15 }); }
  /** flats, houses and bathrooms are closed again behind one's back */
  shut(L: any, a: Agent, d: FDoor) {
    if (L.keep || L.broken || L.gone || L.auto === 'sensor' || L.closer) return;
    // Some street-facing homes reuse a former commercial entrance.
    const unit = d.out && a.F?.unitOf(d.a >= 0 ? d.a : d.b);
    const privateDoor = unit?.kind === 'house' || unit?.kind === 'flat';
    if (!privateDoor && !/^(unit|main|wet)$/.test(d.role) && !(d.role === 'inner' && (a.id + d.i) % 4 === 0)) return;
    const p = L.pos, me = this.P.ctx.player?.ent?.pos;
    if (me && Math.hypot(me[0] - p[0], me[2] - p[2]) < 1.3 && Math.abs(me[1] - p[1]) < 2) return;
    this.P.sim.near(p[0], p[2], 1.1, this.near);
    if (this.near.some(b => b !== a && Math.abs(b.y - a.y) < 1.5)) return;
    L.set(0, a.actor ?? { pos: [a.x, a.y, a.z] });
  }
  /** garden gates: opened by whoever walks up to them, closed after them */
  ahead(a: Agent) { const B = this.B, P = this.P; if (!B?.gatesNear || a.dist > 70 || P.now - (a.gateT ?? -9) < .35) return; a.gateT = P.now; const G = B.gatesNear([a.x, a.y + .5, a.z], 2.3); for (const g of G) { if (g.kind !== 'ped') continue; const dx = g.pos[0] - a.x, dz = g.pos[2] - a.z, f = dx * Math.sin(a.yaw) + dz * Math.cos(a.yaw); if (f < -.2) continue; if (!B.gate(g.bldg, g.id)) { B.gate(g.bldg, g.id, true, a.actor ?? { pos: [a.x, a.y, a.z] }); if (a.actor && !a.upper) a.gest('open_door', { loop: false, mask: 'armR', fade: .15 }); } const q = this.gates.find(s => s.b === g.bldg && s.id === g.id); if (q) q.t = P.now; else this.gates.push({ b: g.bldg, id: g.id, x: g.pos[0], z: g.pos[2], t: P.now }); return; } }
  private shutGates() { const P = this.P, me = P.ctx.player?.ent?.pos; for (let i = this.gates.length - 1; i >= 0; i--) { const g = this.gates[i]; if (P.now - g.t < 3.5 || me && Math.hypot(me[0] - g.x, me[2] - g.z) < 2) continue; P.sim.near(g.x, g.z, 1.5, this.near); if (this.near.length) continue; this.B?.gate?.(g.b, g.id, false); this.gates.splice(i, 1); } }
  // ================================================================ seen or not, light
  private sight() { const I = this.I; this.beat++; for (const a of this.P.sim.all) { if (!a.inside || a.dead) { if (a.hid) a.hid = false; if (a.lit) a.lit = null; continue; } const F: Floor | null = a.F; if (!F || F.dead) { a.hid = false; continue; } const q = F.roomAt(a.x, a.z), r = F.L.byId.get(q); a.hid = a.ride ? !!(a.ride.k < .03 && !a.ride.inside?.(this.P.cam, .2)) : !!r && r.vis === false; if (!a.actor && !a.hid && (!a.lit || (this.beat + a.id) % 3 === 0)) { const l = I.light?.([a.x, a.y + 1, a.z]); if (l) a.lit = [l.day, l.lamp, l.sky]; } } }
  // ================================================================ the player at the door and in the room
  private knock(e: any) { const id = String(e.id ?? ''), key = `${e.bldg}/${e.level}/${e.unit}`, C = this.crews.get(key) ?? [...this.crews.values()].find(q => q.F.id === e.bldg && q.F.li === e.level && (q.unit === e.unit || q.F.gates(q.unit).some(d => d.id === id) || q.F.entries(q.unit).some(d => d.id === id))); if (!C || C.kind !== 'home') return; const d = C.F.doors.find(q => q.id === id) ?? C.entry; if (!d) return; const T = this.P.life.now(), L = this.P.life.L, [dx, dz] = C.F.world(d.u, d.v); let b: Agent | null = null, bs = 1e9; for (const a of C.people) { if (a.dead || a.answer || a.host || a.react || a.card.age < 13 || a.taken) continue; const s = Math.hypot(a.x - dx, a.z - dz) * .5 + (a.act === A.sleep || a.person && asleep(L, a.person, T.day, T.m) ? 60 : 0) + (a.sitting ? 4 : 0) + a.rng.next() * 6 + (a.duty ? -8 : 0); if (s < bs) { bs = s; b = a; } } if (!b) return; if (bs > 50) { if (++C.knocks < 3) return; b.woken = true; } C.knocks = 0; b.answer = { d, pos: [...(e.pos ?? [0, 0, 0])], who: e.who ?? this.P.ctx.player?.ent }; if (b.busy || b.talking) return; this.P.resume(b); }
  /** somebody who was not asked in */
  private intruder() {
    const P = this.P, pl: any = P.ctx.player?.ent; if (!pl || (P.ctx.player as any)?.vehicle) { this.rob = 0; return; } let C: Crew | null = null; for (const q of this.crews.values()) { if (q.kind !== 'home' || Math.abs(q.F.y - pl.pos[1]) > 1.6 || q.dist > 30) continue; const r = q.F.roomAt(pl.pos[0], pl.pos[2]); if (r >= 0 && q.has(r)) { C = q; break; } } if (!C || this.closed(C) || C.people.some(a => a.host)) { this.rob = Math.max(0, this.rob - .4); return; } const room = C.F.roomAt(pl.pos[0], pl.pos[2]); let w: Agent | null = null, wd = 1e9; for (const a of C.people) { if (a.dead || a.taken || a.act === A.sleep && !a.woken || a.card.age < 9) continue; const d = Math.hypot(a.x - pl.pos[0], a.z - pl.pos[2]), same = C.F.roomAt(a.x, a.z) === room; if ((same || d < 4 && (pl.speed ?? 0) > 2.5) && d < wd) { wd = d; w = a; } } if (!w || w.react >= 3) return; this.rob += .2; w.watch(pl, P.now + 3); if (this.rob > .3 && C.warned < P.now - 9) { C.warned = P.now; const L = OUT[C.warnN = (C.warnN + 1) % OUT.length]; w.known = false; P.say(w, L[0], L[1], { far: 14 }); if (w.mobile) w.face = P.dir(w, pl.pos[0], pl.pos[2]); if (w.actor) w.gest('gestic_talk_angry_01', { loop: false }); if (this.rob > 2.4) { (P.ctx as any).police?.crime?.('trespass', [...pl.pos], 1.6, pl); P.memo.bad?.(w.person, .5); } } if (this.rob > 5) { this.rob = 1.5; const T = w.card.temper; if (T.brave > .62 && w.card.age < 62) P.react.provoke(w, pl); else P.react.alarm([...pl.pos], { r: 12, k: 1.1, kind: 'crime', by: pl }); } }
  // ================================================================ for others
  /** who stands behind the counter of a shop (index in the shops of the record), as a real body */
  staffOf(bldg: string, shop?: number): Actor | null { let b: Agent | null = null, bs = 1e9; for (const C of this.crews.values()) { if (C.kind !== 'shop' || C.F.id.split('~')[0] !== bldg.split('~')[0] || shop !== undefined && C.U.shop !== shop) continue; for (const a of C.people) { if (!a.duty || a.dead) continue; const s = (C.tills.some(t => t.clerk === a) ? 0 : 5) + a.dist * .1; if (s < bs) { bs = s; b = a; } } } if (!b) return null; this.P.embody(b); return b.actor; }
  /** nobody of mine in this building, storey or unit; returns a function that lifts the ban */
  reserve(bldg: string, level?: number, unit?: number): () => void { const k = bldg.split('~')[0] + (level === undefined ? '' : '/' + level) + (level === undefined || unit === undefined ? '' : '/' + unit); this.kept.add(k); for (const C of this.crews.values()) if (this.closed(C)) { for (const a of [...C.people]) if (!a.keep && !a.taken) { if (C.vis && a.dist < 25) a.until = this.P.now; else this.P.remove(a); } C.first = true; } return () => { this.kept.delete(k); }; }
  crewAt(p: V3Like): Crew | null { for (const C of this.crews.values()) if (Math.abs(C.F.y - p[1]) < 1.8) { const r = C.F.roomAt(p[0], p[2]); if (r >= 0 && C.has(r)) return C; } return null; }
  /** where somebody inside runs when there is danger: farthest corner of the unit, or the way out when that is free */
  *flee(a: Agent, x: number, z: number): Gen { const P = this.P, F: Floor | null = a.F, C: Crew | null = a.crew; if (!F?.ok || !C) return false; const here = F.roomAt(x, z), me = F.roomAt(a.x, a.z), d0 = Math.hypot(a.x - x, a.z - z); const e = C.entry; if (e && F.li === 0 && C.kind !== 'home') { const [ex, ez] = F.outside(e, 1), d = Math.hypot(ex - x, ez - z); if (d > 4 && (me !== here || d > d0 * .8) && Math.hypot(ex - a.x, ez - a.z) < 16) { a.goingOut = true; if (yield* goTo(P, a, ex, ez, { speed: P.react.pace(a, .9), stop: .4 })) { const i = C.people.indexOf(a); if (i >= 0) C.people.splice(i, 1); a.crew = null; a.F = null; a.inside = null; a.home0 = null; a.unitKey = ''; a.goingOut = false; a.role = 'walker'; a.arrived = false; a.detour = null; return true; } a.goingOut = false; } }
    let b: [number, number] | null = null, bs = 1; for (const r of C.rooms) { if (!F.cells.has(r) || /^(closet|elevator)$/.test(F.base(r))) continue; for (let t = 0; t < 2; t++) { const p = F.stand(r, () => a.rng.next(), { tries: 3 }); if (!p) continue; const s = Math.min(14, Math.hypot(p[0] - x, p[1] - z)) + (r !== here ? 5 : 0) - Math.hypot(p[0] - a.x, p[1] - a.z) * .35; if (s > bs) { bs = s; b = p; } } } const duty = a.duty; a.duty = true; try { if (b) yield* goTo(P, a, b[0], b[1], { speed: P.react.pace(a, .8) * .8, stop: .3 }); } finally { a.duty = duty; } return false; }
}
const k0 = (a: Agent) => a.card.age > 15; /** out of the way of the person whose counter it is */ const P0 = (P: Peds, a: Agent) => { if (!P.seen(a.x, a.y, a.z) || a.dist > 40) P.remove(a); else a.until = P.now; };
const OUT: [string, string][] = [['¡Oiga! ¿Quién es usted? ¡Esta es mi casa!', 'Hey! Who are you? This is my house!'], ['¡Salga ahorita mismo o llamo a la policía!', 'Get out right now or I call the police!'], ['¿Cómo entró? ¡Fuera, fuera de aquí!', 'How did you get in? Out, out of here!'], ['No tenemos nada de valor. Bueno, el gato. ¡Pero el gato se queda!', 'We have nothing valuable. Well, the cat. But the cat stays!'], ['¡Vecinos! ¡Hay alguien en mi sala!', 'Neighbours! There is somebody in my living room!']];
