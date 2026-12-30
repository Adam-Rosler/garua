// The life model on the main thread: population tables come from the worker, a person's day is computed here on demand. Public face: ctx.peds.life (docs/runtime/peds.md §4).
import { sureWorker } from '../../core/again';
import { graphFile } from '../nav/files';
import type { Ctx } from '../../core/types'; import { loadGBin } from '../../core/gbin'; import { type City, NONE, PK, U, V, C, STREET0, cityFrom, place, pkind, pidx, placeX, placeZ } from './city'; import { type Life, MODE, Plan, planDay, whereIs, homeOf, serviceTime, asleep, isFemale, weekday, DAY0, DAY1 } from './life'; import { People, type PersonCard, type L10 } from './person'; import { A, actEs, ACT_EN, JB, JOBS } from './jobs'; import type { Inside, Scan, ScanReq } from './life.server'; import type { Agent } from './agent';
export interface WhereInfo { state: 'in' | 'trip' | 'away'; bldg?: string; floor?: number; unit?: string; venue?: string; act: string; es: string; en: string; pos: [number, number]; from?: L10; to?: L10; k?: number; place: number }
export interface PlanItem { t0: number; t1: number; act: string; es: string; en: string; place: L10; pos: [number, number] }
export class LifeClient {
  L: Life = null!; c: City = null!; /** bustle of the pavements per edge (life.server.ts) */ com: Float32Array = new Float32Array(0); people: People = null!; ready: Promise<void>; ok = false; count = 0; stamp = ''; build = ''; ms = 0; private w: Worker | null = null; private seq = 1; private wait = new Map<number, { res: (v: any) => void; rej: (e: any) => void }>(); private go!: () => void; private bix = new Map<string, number>();
  /** people on stage: whoever stands in front of the player is where the player sees them */ live = new Map<number, Agent>(); /** stays somewhere until (absolute plan minute) whatever the plan says */ pins = new Map<number, { at: number; act: number; until: number }>(); /** killed by somebody: never seen again */ dead = new Set<number>(); private plans = new Map<number, Plan>(); private planKey = '';
  constructor(private ctx: Ctx) { this.ready = new Promise(r => this.go = r); }
  /** absolute minute, day and minute of the service day */
  now(): { day: number; m: number; abs: number } { const e: any = this.ctx.env, [d, m] = serviceTime(e.day ?? 28, e.tod ?? 12); return { day: d, m, abs: d * 1440 + m }; }
  /** without workers (tests): the same server in this thread */
  private local: any = null; async startLocal(city: any, ped: any, x: number, z: number) { const { LifeServer } = await import('./life.server'); const T = this.now(), S = this.local = new LifeServer(city, ped, x, z, T.day); this.c = S.c; this.L = S.L; this.com = S.com; this.people = new People(this.L); this.count = this.L.n - 1; this.stamp = S.c.stamp ?? ''; for (let i = 0; i < this.c.nB; i++) this.bix.set(this.c.bid[i], i); this.ok = true; this.go(); }
  private serve(fn: string, a: any): any { const S = this.local; switch (fn) { case 'scan': return S.scan(a); case 'inside': return S.inside(a.place, a.day, a.m); case 'way': return S.way(a.x, a.z, a.to, a); case 'loop': return S.loop(a.x, a.z, a.len, a.seed, a); case 'time': S.now(a.day, a.tod); S.move(a.x, a.z); return { done: 0, ready: true }; } throw new Error('unknown ' + fn); }
  async start(x: number, z: number) {
    // Pin both the page and worker to the same data version. Fetching first
    // avoids leaving a listener and a rejected promise behind if a file fails.
    const started = performance.now();
    const [city, ped] = await Promise.all([loadGBin('data/peds/city.gbin', 5), graphFile('ped', 4)]);
    const w = this.w = sureWorker(() => new Worker(new URL('./life.worker.ts', import.meta.url), { type: 'module' }));
    const got = new Promise<any>((resolve, reject) => {
      w.onmessage = e => {
        const m = e.data;
        if (m.ready) { resolve(m.ready); return; }
        if (m.id === undefined) { reject(new Error(m.err)); return; }
        const q = this.wait.get(m.id);
        this.wait.delete(m.id);
        if (q) m.err ? q.rej(new Error(m.err)) : q.res(m.res);
      };
      w.onerror = e => {
        const err = new Error('life worker: ' + e.message);
        reject(err);
        if (this.w === w) this.stop(err);
      };
      w.postMessage({ init: { city, ped, x, z, day: this.now().day, load: Math.round(performance.now() - started) } });
    });
    const r = await got.catch(err => { if (this.w === w) this.stop(err); throw err; });
    this.c = cityFrom(city); const t = r.tables; this.L = { ...t, c: this.c, near: new Map() } as Life; this.people = new People(this.L); this.count = t.n - 1; this.com = r.com; this.stamp = r.stamp; this.build = r.build; this.ms = r.ms; for (let i = 0; i < this.c.nB; i++) this.bix.set(this.c.bid[i], i); if (r.stamp !== this.c.stamp) console.warn('[peds] city tables differ between page and worker'); this.ok = true; this.go();
  }
  stop(reason = new Error('life worker stopped')) {
    this.w?.terminate();
    this.w = null;
    for (const task of this.wait.values()) task.rej(reason);
    this.wait.clear();
  }
  ask<T = any>(fn: string, args: any): Promise<T> { if (this.local) return Promise.resolve().then(() => this.serve(fn, args)); if (!this.w) return Promise.reject(new Error('no life worker')); return new Promise((res, rej) => { const id = this.seq++; this.wait.set(id, { res, rej }); this.w!.postMessage({ id, fn, args }); }); }
  get busy() { return this.wait.size; } scan(q: ScanReq): Promise<Scan> { return this.ask('scan', q); } inside(pl: number): Promise<Inside[]> { const T = this.now(); return this.ask('inside', { place: pl, day: T.day, m: T.m }); }
  /** route on the pedestrian network from a point to a place or point, or round the block */
  way(x: number, z: number, to: number | [number, number], bike = false): Promise<{ e: Int32Array; s0: number; s1: number; len: number } | null> { return this.ask('way', { x, z, to, bike }); } loop(x: number, z: number, len: number, seed: number, bike = false): Promise<{ e: Int32Array; s0: number; s1: number; len: number } | null> { return this.ask('loop', { x, z, len, seed, bike }); }
  bldg(id: string): number { return this.bix.get(id) ?? this.matched.get(id) ?? -1; }
  /** building of my tables for a record of the city data: by id, else by position (ids change whenever the survey is brought up to date) */
  private cells: Map<number, number[]> | null = null; private matched = new Map<string, number>(); match(id: string, poly?: ArrayLike<number>[]): number { const b = this.bix.get(id) ?? this.matched.get(id); if (b !== undefined) return b; let r = -1; const c = this.c; if (poly && poly.length > 2) { if (!this.cells) { this.cells = new Map(); for (let i = 0; i < c.nB; i++) { const k = Math.floor(c.bx[i] / 16) * 8192 + Math.floor(c.bz[i] / 16), L = this.cells.get(k); L ? L.push(i) : this.cells.set(k, [i]); } } let A2 = 0, x = 0, z = 0; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const p = poly[j], q = poly[i], w = p[0] * q[1] - q[0] * p[1]; A2 += w; x += (p[0] + q[0]) * w; z += (p[1] + q[1]) * w; } if (Math.abs(A2) > .1) { x /= 3 * A2; z /= 3 * A2; } else { x = poly[0][0]; z = poly[0][1]; } let bd = 8 * 8; const i0 = Math.floor(x / 16), j0 = Math.floor(z / 16); for (let i = i0 - 1; i <= i0 + 1; i++) for (let j = j0 - 1; j <= j0 + 1; j++) for (const q of this.cells.get(i * 8192 + j) ?? []) { const d = (c.bx[q] - x) ** 2 + (c.bz[q] - z) ** 2; if (d < bd) { bd = d; r = q; } } } this.matched.set(id, r); return r; }
  /** today's plan of a person, cached */
  planOf(p: number, day: number): Plan { const k = p + day * 1e6; let P = this.plans.get(k); if (P) return P; P = planDay(this.L, p, day, new Plan()); if (this.plans.size > 700) { let n = 0; for (const q of this.plans.keys()) { this.plans.delete(q); if (++n > 250) break; } } this.plans.set(k, P); return P; }
  whereRaw(p: number, m?: number) { const T = this.now(); let d = T.day, q = m === undefined ? T.m : m; if (m !== undefined) { if (q < DAY0) { q += 1440; d = T.m >= 1440 ? d : d - 1; } } return whereIs(this.L, p, d, Math.min(DAY1 - .01, q)); }
  /** whereabouts now (minutes undefined) or at a time of today */
  whereIs(p: number, minutes?: number): WhereInfo { const L = this.L, c = this.c, a = minutes === undefined ? this.live.get(p) : undefined; if (a) { const t = a.place, dst = this.people.place(t); return { state: a.path && !a.done ? 'trip' : 'in', act: 'live', es: a.done || !a.path ? actEs(a.act, a.card.sex === 'f') : 'en camino', en: a.done || !a.path ? ACT_EN[a.act] : 'on the way', pos: [a.x, a.z], to: dst, venue: pkind(t) === PK.venue ? dst.es : undefined, place: t }; }
    const pin = minutes === undefined ? this.pins.get(p) : undefined; if (pin) { if (this.now().abs < pin.until) return this.info(p, 'in', pin.at, pin.act, placeX(c, pin.at), placeZ(c, pin.at)); this.pins.delete(p); } const w = this.whereRaw(p, minutes); if (w.state === 'trip') { const o = this.info(p, 'trip', w.at, w.act, w.x, w.z); o.from = this.people.place(w.from); o.to = this.people.place(w.to); o.k = w.k; o.es = 'en camino'; o.en = 'on the way'; return o; } return this.info(p, w.act === A.away || pkind(w.at) === PK.stop ? 'away' : 'in', w.at, w.act, w.x, w.z); void L; }
  private info(p: number, state: WhereInfo['state'], at: number, act: number, x: number, z: number): WhereInfo { const c = this.c, L = this.L, i = pidx(at), fem = isFemale(L, p), T = this.now(); let ac = act; if (act === A.home && asleep(L, p, T.day, T.m)) ac = A.sleep; const o: WhereInfo = { state, act: ACT_EN[ac], es: actEs(ac, fem), en: ACT_EN[ac], pos: [x, z], place: at }; if (pkind(at) === PK.bldg) { o.bldg = c.bid[i]; if (at === homeOf(L, p)) { const a = this.people.address(L.pH[p]); o.floor = a.floor; o.unit = a.unit; } } else if (pkind(at) === PK.shop) { const b = c.sb[i]; if (b !== NONE) { o.bldg = c.bid[b]; o.floor = c.sl[i]; } o.venue = c.sname[i]; } else if (pkind(at) === PK.venue) o.venue = c.vname[i]; return o; }
  /** everybody in a building, a tile (128 m) or a venue */
  async peopleAt(q: { bldg?: string; tile?: [number, number]; venue?: string }, minutes?: number): Promise<number[]> { if (!this.ok) await this.ready; const c = this.c, T = this.now(), m = minutes ?? T.m; const pl: number[] = []; if (q.bldg) { const b = this.bldg(q.bldg); if (b >= 0) pl.push(place(PK.bldg, b)); } else if (q.venue) { const i = c.vname.indexOf(q.venue); if (i >= 0) pl.push(place(PK.venue, i)); } else if (q.tile) { const [tx, tz] = q.tile; const hit = (x: number, z: number) => Math.floor(x / 128) === tx && Math.floor(z / 128) === tz; for (let i = 0; i < c.nB; i++) if (hit(c.bx[i], c.bz[i])) pl.push(place(PK.bldg, i)); for (let i = 0; i < c.nV; i++) if (hit(c.vx[i], c.vz[i])) pl.push(place(PK.venue, i)); }
    const out = new Set<number>(); for (const r of await Promise.all(pl.map(x => this.ask('inside', { place: x, day: T.day, m })))) for (const x of r) if (!this.dead.has(x.p)) out.add(x.p); return [...out]; }
  residents(bldg: string): number[] { if (!this.ok) return []; const L = this.L, b = this.bldg(bldg), o: number[] = []; if (b < 0) return o; for (let h = L.bH[b]; h < L.bH[b + 1]; h++) for (let k = 0; k < L.hS[h]; k++) if (!this.dead.has(L.hP[h] + k)) o.push(L.hP[h] + k); return o; }
  /** households of a building: storey, flat, people. For interiors: who sleeps where */
  homes(bldg: string): { floor: number; unit: string; people: number[]; pet: string | null }[] { if (!this.ok) return []; const L = this.L, b = this.bldg(bldg), o: any[] = []; if (b < 0) return o; for (let h = L.bH[b]; h < L.bH[b + 1]; h++) { const a = this.people.address(h), n = L.hS[h]; o.push({ floor: a.floor, unit: a.unit, people: Array.from({ length: n }, (_, k) => L.hP[h] + k), pet: L.hF[h] & 1 ? 'dog' : L.hF[h] & 2 ? 'cat' : null }); } return o; }
  plan(p: number, day?: number): PlanItem[] { const T = this.now(), P = this.planOf(p, day ?? T.day), o: PlanItem[] = [], f = isFemale(this.L, p); for (let i = 0; i < P.n; i++) if (P.t1[i] - P.t0[i] > .2) o.push({ t0: P.t0[i], t1: P.t1[i], act: ACT_EN[P.act[i]], es: actEs(P.act[i], f), en: ACT_EN[P.act[i]], place: this.people.place(P.at[i]), pos: [placeX(this.c, P.at[i]), placeZ(this.c, P.at[i])] }); return o; }
  card(p: number): PersonCard { return this.people.card(p); }
  find(q: { bldg?: string; job?: string; age?: [number, number]; sex?: 'm' | 'f'; near?: ArrayLike<number>; r?: number; awake?: boolean; max?: number }): number[] { if (!this.ok) return []; const L = this.L, c = this.c, T = this.now(), o: number[] = [], max = q.max ?? 40, j = q.job ? JB[q.job] : -1; const test = (p: number) => { if (this.dead.has(p) || j >= 0 && L.pJ[p] !== j || q.age && (L.pA[p] < q.age[0] || L.pA[p] > q.age[1]) || q.sex && (q.sex === 'f') !== isFemale(L, p)) return false; if (q.awake && asleep(L, p, T.day, T.m)) return false; return true; }; if (q.bldg) { for (const p of this.residents(q.bldg)) if (test(p)) o.push(p); return o.slice(0, max); }
    const r = q.r ?? 300, nx = q.near ? q.near[0] : 0, nz = q.near ? q.near[q.near.length > 2 ? 2 : 1] : 0; const L2: { p: number; d: number }[] = []; for (let p = 1; p < L.n; p++) { const h = homeOf(L, p), at = h !== NONE ? h : L.pW[p]; if (q.near) { if (at === NONE) continue; const d = Math.hypot(placeX(c, at) - nx, placeZ(c, at) - nz); if (d > r || !test(p)) continue; L2.push({ p, d }); } else if (test(p)) { o.push(p); if (o.length >= max) break; } } if (q.near) { L2.sort((a, b) => a.d - b.d); return L2.slice(0, max).map(x => x.p); } return o; }
  /** some adult who lives or works around here (names for messages, passengers, witnesses) */
  random(q: { pos?: ArrayLike<number>; seed?: number; r?: number } = {}): number { if (!this.ok) return 0; const L = this.L, c = this.c; let s = q.seed ?? Math.floor(Math.random() * 1e9); const x = q.pos?.[0] ?? 0, z = q.pos?.[q.pos.length > 2 ? 2 : 1] ?? 0, r = q.r ?? 260; let best = 0, bd = 1e9; for (let i = 0; i < 4000; i++) { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; const h = s % L.hN, b = L.hB[h], d = q.pos ? Math.hypot(c.dx[b] - x, c.dz[b] - z) : 0; if (d > r && d > bd) continue; for (let k = 0; k < L.hS[h]; k++) { const p = L.hP[h] + k; if (L.pA[p] < 19 || this.dead.has(p)) continue; if (d <= r) return p; bd = d; best = p; } } return best; }
  /** shops open now around a point: number, for the bustle of a commercial street */
  openShops(x: number, z: number, r: number, m: number, wd: number): number { const c = this.c, hh = m / 30; let n = 0; for (let i = 0; i < c.nS; i++) { const dx = c.sx[i] - x; if (dx > r || dx < -r) continue; const dz = c.sz[i] - z; if (dx * dx + dz * dz > r * r || c.sc[i] >= STREET0 || c.sl[i] > 0) continue; if (c.sf[i] >> wd & 1 || hh < c.s0[i] || hh >= c.s1[i]) continue; n++; } return n; }
  isOpen(shop: number): boolean { const T = this.now(), c = this.c, h = T.m / 30; return !(c.sf[shop] >> weekday(T.day) & 1) && h >= c.s0[shop] && h < c.s1[shop]; }
}
void U; void V; void C; void MODE; void JOBS;
