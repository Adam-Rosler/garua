// Taxis for the player: one is called (telephone, dispatch), comes along the real streets, waits at the kerb and drives him where he wants. Any free taxi that stands may be taken as well: the driver asks
// for the address, names his price and expects to be paid at the end. People who simply sit down in somebody's private car are dealt with here, too.
import type { V3Like } from '../../core/types'; import type { Traffic } from './index'; import type { Task } from './tasks'; import { Agent, Mode } from './agent'; import { ROUTE_CAR } from '../nav/route'; import { LF, LanePoint } from '../nav/graph'; import { bark, speak } from './voice'; import { BUSY, LIFT, NOWHERE, OUTNOW, PAID, POOR, PRICE, PULLOVER, STRANGER, THERE, WAITS, WHERE, type Line } from './lines'; import { Rng } from '../../core/rng';
export type RideState = 'coming' | 'waiting' | 'riding' | 'arrived' | 'cancelled';
const flat = (a: ArrayLike<number>, b: ArrayLike<number>) => Math.hypot(a[0] - b[0], a[2] - b[2]), PT = new LanePoint(), TAXIS = ['taxi_puquio', 'taxi_chasca'];
/** soles for the way from a to b: the same formula as in the telephone */
export const fareFor = (a: ArrayLike<number>, b: ArrayLike<number>) => Math.max(5, Math.round(3.5 + flat(a, b) * 1.28 / 1000 * 2.6));

/** one trip. The object stays valid when it is over */
export class Ride {
  state: RideState = 'coming'; /** seconds and metres: until it is here, later until the goal */ eta = 0; dist = 0; /** soles for the whole way, 0 as long as no goal is known */ fare = 0; /** where it waits at the kerb */ meet: number[] | null = null; /** resolves when it is over */ readonly over: Promise<RideState>; private res!: (s: RideState) => void;
  k: Task | null = null; t0 = 0; since = 0; tp = 0; honks = 0; total = 0; from: number[]; asking = false; asked = 0; busy = false; early = false; /** nobody pays, he only wants to get out */ quit = false; blip: any = null; gone = false; pullT = 0; nextPull = 0; replanned = false; lineT = 0; startT = 0;
  constructor(readonly M: Taxis, readonly a: Agent, from: V3Like, public to: number[] | null, /** the caller collects the fare (telephone) */ readonly app: boolean, readonly who: any) { this.from = [from[0], from[1], from[2]]; this.over = new Promise(r => this.res = r); this.t0 = M.now; if (to) this.fare = fareFor(from, to); }
  /** the taxi: `spec.name`, `plate` */
  get v(): any { return this.a.veh; }
  get driver(): any { return this.M.T.people.driver(this.a); }
  set(s: RideState) { if (this.state === s) return; this.state = s; this.since = this.M.now; if (s === 'arrived' || s === 'cancelled') this.res(s); this.M.T.emit('taxi', { ride: this, state: s, v: this.v }); }
  /** another goal, also on the way */
  setTarget(p: V3Like) { if (this.state === 'cancelled') return; const at = this.v?.pos ?? this.from, now = [p[0], p[1] ?? 0, p[2]]; const done = this.to && this.total > 0 ? Math.max(0, 1 - this.dist / this.total) * this.fare : 0; this.to = now; this.fare = Math.round(done + fareFor(at, now)); this.total = this.pullT = this.nextPull = 0; this.early = this.replanned = false; if (this.state === 'riding' || this.state === 'arrived') this.M.go(this); }
  /** the passenger changes his mind */
  cancel() { this.M.cancel(this); }
  /** sleeps until the end of the way */
  skip(): Promise<void> { return this.M.skip(this); }
}

export class Taxis {
  readonly rides: Ride[] = []; private rng = new Rng(0x7a71); private t = 0; /** drivers with an uninvited guest */ private guests: { a: Agent; t: number; said: number; lift: boolean; n: number }[] = []; stat = { called: 0, done: 0, cancelled: 0, street: 0 };
  constructor(readonly T: Traffic) { }
  get now() { return this.T.sim.time; } private get c(): any { return this.T.ctx; } private get me(): any { return this.c.player?.ent; }
  /** the trip of the player that is still going on */
  get current(): Ride | null { return this.rides.find(r => !r.gone && (r.state === 'coming' || r.state === 'waiting' || r.state === 'riding')) ?? null; }
  listen() {
    const on = (n: string, f: (e: any) => void) => this.T.ctx.events.on(n as any, ((e: any) => { if (this.T.ok && e) try { f(e); } catch (x) { console.error('[traffic] taxi', n, x); } }) as any);
    on('vehicleEnter', e => { const a = this.T.of(e.v); if (a && e.seat > 0) this.entered(a, e.who); }); on('passengerStop', e => { const a = this.T.of(e.v); if (!a) return; const r = this.of(a); if (r) this.pullOver(r); else if (this.guests.some(g => g.a === a)) this.outNow(a); });
    on('whistle', e => { if (e.pos && !this.c.player?.vehicle) this.hail(e.pos, e.who); }); }
  of(a: Agent): Ride | null { return this.rides.find(r => r.a === a && !r.gone) ?? null; }

  /** Mirrors the conditions for a street pickup, including passengers that
   * are still represented in traffic data rather than as actors. */
  canBoard(v: any, who: any): boolean {
    const a = this.T.of(v);
    if (!a || a.mode === Mode.dead || a.kind.role !== 'taxi') return false;
    const r = this.of(a);
    if (r) return r.who === who && (r.state === 'waiting' || r.state === 'coming');
    return !!v.seats?.[0] && !a.line && !a.task && a.fare !== 5 && !a.crew?.some(q => q.i > 0 && !q.off);
  }

  // ================================================================= ordering
  /** a taxi for somebody at `from` (the player when missing); null when nobody wants to come */
  async call(from?: V3Like | null, to?: V3Like | null, o: { who?: any } = {}): Promise<Ride | null> {
    const T = this.T, c = this.c; await T.ready; const who = o.who ?? this.me, q = from ?? who?.pos; if (!c.vehicles || !q) return null; const p = [q[0], q[1], q[2]]; this.current?.cancel(); if ((c.police?.level ?? 0) > 2) return null; this.stat.called++;
    let a = this.pick(p); if (a) { a.keep = true; a.fare = 1; if (!a.veh) { await c.vehicles.preload?.([a.kind.id]); if (a.mode !== Mode.drive || !T.bridge.embody(a)) { a.keep = false; a.fare = 0; a = null; } } } if (!a) a = await this.fresh(p); if (!a) return null;
    const R = new Ride(this, a, p, to ? [to[0], to[1] ?? 0, to[2]] : null, !!to, who); R.k = T.drive(a.veh, { target: p, style: 'normal' }); if (!R.k) { a.keep = false; a.fare = 0; return null; } a.fare = 1; a.ride = R; R.eta = flat(a.pos, p) * 1.4 / 7; R.dist = flat(a.pos, p) * 1.35; this.rides.push(R); if (who === this.me) R.blip = this.c.ui?.blip?.({ pos: () => a!.veh?.rpos ?? a!.pos, icon: 'taxi', label: { es: 'Tu taxi', en: 'Your taxi' }, h: true }) ?? null; T.emit('taxi', { ride: R, state: 'coming', v: a.veh }); return R; }
  /** a free taxi of the street that can be here soon */
  private pick(p: number[]): Agent | null {
    const T = this.T, S = T.sim, L: { a: Agent; d: number }[] = []; for (const a of S.agents) { if (a.kind.role !== 'taxi' || a.fare !== 0 || a.mode !== Mode.drive || a.task || a.ride || !a.own || a.shock || a.keep || a.stopAt < 1e8 || S.g.kind[a.lane] === 1) continue; const d = Math.hypot(a.x - p[0], a.z - p[2]); if (d > Math.max(12, a.v * a.v / 3 + 5) && d < 300) L.push({ a, d }); } L.sort((x, y) => x.d - y.d); const G = T.tasks.kerbGoals(p); let best: Agent | null = null, bl = 350; for (const { a, d } of L.slice(0, 6)) { if (d > bl) break; const r = T.nav.router.find(a.lane, a.s, G, { mode: ROUTE_CAR, max: 700 }); if (r && r.length < bl) { bl = r.length; best = a; } } return best; }
  /** nobody free around: one appears on a street out of sight */
  private async fresh(p: number[]): Promise<Agent | null> { const T = this.T, V: any = this.c.vehicles, id = TAXIS[this.rng.int(0, 1)]; await V.preload?.([id]); const v = T.spawnOnRoad(id, p, { minRoad: 60, maxRoad: 220, hidden: true, pickup: true }) ?? T.spawnOnRoad(id, p, { minRoad: 90, maxRoad: 900, pickup: true }); const a = v && T.of(v); if (!a) return null; a.own = true; a.crew = null; a.fare = 1; return a; }
  /** somebody whistles or waves at the kerb: a free taxi that comes along here stops. Returns it */
  hail(p: ArrayLike<number>, who: any, reach = 75): Agent | null {
    const c = this.comes(p, reach); if (!c || !this.T.behave.stop(c.a, c.S, 'fare', 30)) return null; const a = c.a; a.keep = true; a.fare = 1; this.stat.street++; if (who && who === this.me && !this.current) { const R = new Ride(this, a, p as any, null, false, who); R.state = 'waiting'; R.since = this.now + 6; a.ride = R; this.rides.push(R); a.stopFor = 1e9; this.T.behave.honk(a, 'tap', 3); } return a; }
  /** free taxi that drives past the kerb at p and still has room to stop there. S = where its front bumper should stand */
  comes(p: ArrayLike<number>, reach = 75): { a: Agent; S: number } | null {
    const T = this.T, S = T.sim, g = S.g; let best: { a: Agent; S: number } | null = null, bd = 1e9; for (const l of g.around(p[0], p[2], 9)) { const r = g.road[l]; if (r < 0 || g.kind[l] || l !== g.r0[r] + g.rn[r] - 1 || g.flags[l] & (LF.bus | LF.private | LF.aisle)) continue; const n = g.project(l, p[0], p[2]); if (n.lat < .6 || n.lat > g.w[l] / 2 + 5.5 || Math.abs(n.y - p[1]) > 3) continue; const s = n.s;
      for (const a of S.agents) { if (!a.near || a.kind.role !== 'taxi' || a.fare !== 0 || a.mode !== Mode.drive || a.task || a.ride || a.keep || a.shock || a.side || a.passB || a.stopAt < 1e8 || a.v < .5) continue; if ((a.x - p[0]) ** 2 + (a.z - p[2]) ** 2 > (reach + 25) ** 2) continue; for (let i = a.cur; i < a.segs.length; i++) { const q = a.segs[i]; if (q.l !== l) continue; const St = q.o + s + a.L * .45, d = St - a.S; if (d < a.v * a.v / 2.8 + 7 || d > reach || d > bd || !T.behave.canStop(a, St, true)) continue; bd = d; best = { a, S: St }; } } } return best; }

  // ================================================================= time
  update(dt: number) {
    if ((this.t -= dt) > 0) return; this.t = .25; for (let i = this.rides.length - 1; i >= 0; i--) { const r = this.rides[i]; try { this.tick(r); } catch (e) { console.error('[traffic] ride', e); this.free(r); } if (r.gone) { this.rides.splice(i, 1); r.blip?.remove?.(); r.blip = null; } } for (let i = this.guests.length - 1; i >= 0; i--) if (!this.guest(this.guests[i])) this.guests.splice(i, 1); }
  private seated(R: { a: Agent }, who: any): boolean { const v = R.a.veh; if (!v?.seats) return false; for (let i = 1; i < v.seats.length; i++) if (v.seats[i] === who) return true; return false; }
  private tick(R: Ride) {
    const T = this.T, a = R.a, v = R.v, k = R.k, t = this.now, me = R.who; if (R.busy) return; if (a.mode === Mode.dead || a.mode === Mode.parked && R.state !== 'arrived' || !v || v.removed || v.wreck || a.kind.role === 'taxi' && v.seats?.[0] === me || (a.shock?.out)) { if (R.state !== 'arrived') { R.set('cancelled'); this.stat.cancelled++; } R.gone = true; if (a.ride === R) a.ride = null; return; }
    const pos = me?.pos, d = pos ? flat(pos, v.pos) : 0, in_ = me ? this.seated(R, me) : false;
    switch (R.state) {
      case 'coming': { if (in_) { this.begin(R); break; } if (!k || k.over) { this.drop(R); break; } R.eta = k.done ? 0 : k.eta; R.dist = k.dist; if (pos && !this.c.player?.vehicle && flat(pos, R.from) > 25 && t - R.tp > 3) { R.from = [pos[0], pos[1], pos[2]]; R.tp = t; k.set({ target: R.from, style: 'normal' }); a.fare = 1; } if (k.done && a.v < .3) { R.meet = [v.pos[0], v.pos[1], v.pos[2]]; R.eta = 0; R.set('waiting'); a.ind = 2; T.behave.honk(a, 'tap', 1); if (d < 26 && !bark(this.c, R.driver, 'taxi_offer', true)) this.say(R, WHERE[2]); } else if (t - R.t0 > 300) this.drop(R); break; }
      case 'waiting': { if (in_) { this.begin(R); break; } if (k && !k.done && k.over) { this.drop(R); break; } if (k && pos && !this.c.player?.vehicle && d > 70 && flat(pos, R.from) > 60) { R.from = [pos[0], pos[1], pos[2]]; k.set({ target: R.from, style: 'normal' }); a.fare = 1; R.set('coming'); R.t0 = t; break; } const w = t - R.since; if (R.honks < 1 && w > 14 || R.honks < 2 && w > 45) { R.honks++; T.behave.honk(a, 'tap', 1); if (d < 14) bark(this.c, R.driver, 'taxi_offer'); } if (w > (R.app || d < 35 ? 150 : 25) || !R.app && d > 40 && w > 12) this.drop(R); break; }
      case 'riding': {
        if (!in_) {
          if (R.early && R.to) this.arrive(R);
          else if (R.to && R.total > 60) {
            R.fare = Math.round(Math.max(4, R.fare * (1 - R.dist / R.total)));
            this.pay(R, R.fare); R.set('arrived'); this.stat.done++;
          } else R.set('cancelled');
          this.free(R); break;
        }
        if (!R.to) { if (!R.asking && t > R.startT) void this.ask(R); break; }
        if (!k || k.over) { this.drop(R); break; }
        if (R.early && R.pullT > 0 && t >= R.nextPull) this.pullOver(R);
        if (!R.total && k.dist > 1 && k.planT > 0) R.total = k.dist;
        R.eta = k.eta; R.dist = Math.min(k.dist, R.total || k.dist);
        if (k.done && a.v < .3) this.arrive(R);
        else if (k.stuck > 75) this.drop(R);
        else if (k.stuck > 12 && !R.replanned && !R.early) {
          R.replanned = true;
          k.set(k.o); a.fare = 1;
        } else if (t > R.lineT && Math.random() < .1) {
          R.lineT = t + 45; bark(this.c, R.driver, a.why === 1 && a.still > 9 ? 'driver_jam' : 'gossip');
        }
        break;
      }
      case 'cancelled': case 'arrived': { const w = t - R.since; if (!in_) { if (w > 1.2 && !a.ajar) this.free(R); break; } if (R.state === 'arrived' && R.k && !R.k.done && !R.k.over) break; if (w > 25 && t > R.lineT) { R.lineT = t + 30; this.say(R, OUTNOW[0]); T.behave.honk(a, 'tap', 1); } break; } } }
  private say(R: Ride, q: Line | Line[], w: Record<string, string> = {}) { const l = (Array.isArray(q[0]) ? this.rng.pick(q as Line[]) : q) as Line, f = (s: string) => s.replace(/\{(\w)\}/g, (_, k) => w[k] ?? ''); return speak(this.c, R.driver ?? R.v, 'Taxista', [f(l[0]), f(l[1])], 16); }
  private drop(R: Ride) {
    R.set('cancelled'); this.stat.cancelled++;
    if (R.v && this.seated(R, R.who)) {
      this.stand(R.a);
      R.lineT = this.now + 10;
      if (R.who === this.me && Math.abs(R.v.speed) < 1.5) void this.c.player?.exitVehicle?.();
      return;
    }
    this.free(R);
  }
  /** the driver goes back to his own life */
  private free(R: Ride) { const a = R.a; if (R.gone) return; R.gone = true; if (a.ride === R) a.ride = null; if (a.mode === Mode.dead) return; if (R.k && !R.k.over) { R.k.street = true; R.k.stop(); } a.own = true; a.keep = false; a.fare = 0; a.ind = 0; if (a.stopAt < 1e8) { a.stopWhy = 'fare'; a.stopFor = 1.2; a.pull ||= 1; } }

  // ================================================================= on the way
  private entered(a: Agent, who: any) { if (!who || a.mode === Mode.dead) return; let R = this.of(a); if (R) { if (R.who === who && R.state !== 'riding') this.begin(R); return; } if (a.line || a.kind.role === 'police' || a.kind.role === 'ambulance' || a.task) return;
    if (this.canBoard(a.veh, who)) { const old = this.current; if (old && old.a !== a) old.cancel(); R = new Ride(this, a, who.pos, null, false, who); a.keep = true; a.fare = 1; a.ride = R; this.rides.push(R); this.stat.street++; this.begin(R); return; }
    if (this.guests.some(g => g.a === a)) return; a.keep = true; this.stand(a); this.guests.push({ a, t: this.now, said: 0, lift: a.kind.role !== 'taxi' && a.T.polite > .62 && this.rng.next() < .6, n: 0 }); }
  /** keeps the vehicle where it is */
  private stand(a: Agent) { a.stopAt = a.S + a.v * a.v / 9 + .1; a.stopWhy = 'task'; a.stopFor = 1e9; }
  /** the passenger has sat down */
  private begin(R: Ride) { const a = R.a; R.blip?.remove?.(); R.blip = null; R.set('riding'); R.startT = this.now + 1.6; a.fare = 1; a.keep = true; if (R.to) { R.fare = fareFor(a.pos, R.to); this.go(R); this.say(R, PRICE, { s: this.street(R.to), p: String(R.fare) }); } else { this.stand(a); } }
  /** asks for the address: own mark on the map, or a place picked there */
  private async ask(R: Ride) {
    const ui: any = this.c.ui, me = R.who; if (R.asking) return; R.asking = true; try { const w: [number, number] | null = ui?.map?.waypoint ?? null, y = (x: number, z: number) => this.c.world?.groundY?.(x, z) ?? R.a.y; if (!ui?.ask || me !== this.me) { /* nobody to ask: somewhere */ const D = this.T.dests, q = D.length ? this.T.nav.pose(this.rng.int(0, this.T.sim.g.n - 1), 1).pos : null; if (q) { R.to = q; R.fare = fareFor(R.a.pos, q); this.go(R); } return; }
      const q = R.asked ? this.rng.pick(WAITS) : this.rng.pick(WHERE); this.say(R, q); const opt: any[] = [], act: (() => Promise<[number, number] | null | undefined>)[] = []; if (w) { const n = this.street([w[0], 0, w[1]]), f = fareFor(R.a.pos, [w[0], 0, w[1]]); opt.push({ es: `A mi destino marcado: ${n}. (${f} soles)`, en: `To the place I marked: ${n}. (${f} soles)`, mood: 'calm' }); act.push(async () => w); } opt.push({ es: 'Se lo enseño en el mapa.', en: "I'll show you on the map." }); act.push(() => ui.map?.open?.({ pick: true }) ?? Promise.resolve(null)); opt.push({ es: 'Dé una vuelta por ahí. Quiero mirar.', en: 'Just drive around. I want to look.' }); act.push(async () => undefined); opt.push({ es: 'A ninguna parte. Me bajo.', en: "Nowhere. I'm getting out." }); act.push(async () => { R.early = true; return null; });
      const i = await ui.ask({ who: 'Taxista', es: q[0], en: q[1], options: opt, timeout: 25, fallback: opt.length - 1 }); if (R.state !== 'riding' || R.gone) return; const a = act[i] ? await act[i]() : null; if (R.state !== 'riding' || R.gone) return; R.asked++; if (a === undefined) { this.tour(R); return; } if (!a) { this.say(R, NOWHERE); if (R.asked > 1 || R.early) this.drop(R); else R.startT = this.now + 6; return; }
      const to = [a[0], y(a[0], a[1]), a[1]], f = fareFor(R.a.pos, to), G: any = this.c.game; if (G && G.money !== undefined && G.money + (G.bank?.balance ?? 0) < f) { this.say(R, POOR); R.startT = this.now + 8; return; } R.to = to; R.fare = f; this.say(R, PRICE, { s: this.street(to), p: String(f) }); this.go(R); } finally { R.asking = false; } }
  private street(p: ArrayLike<number>): string { const n = (this.c.ui as any)?.map?.nameAt?.(p[0], p[2]); return n?.street || n?.zone || this.T.nav.streetAt(p as any) || 'allá'; }
  /** round trip through the prettiest streets, back to where it began */
  private tour(R: Ride) { const a = R.a; R.to = [a.x, a.y, a.z]; R.fare = 25; R.total = 0; const P: V3Like[] = []; for (const [x, z] of [[-60, 60], [-300, 1180], [-900, -260], [-60, 60]]) if (Math.hypot(x - a.x, z - a.z) > 150) P.push([x, this.c.world?.groundY?.(x, z) ?? a.y, z] as any); P.push([a.x, a.y, a.z] as any); this.drive(R, { route: P, style: 'calm' }); this.say(R, [['Vuelta completa, 25 soles. El malecón va incluido.', 'The full tour, 25 soles. The clifftop is included.']]); }
  go(R: Ride) { if (R.to) this.drive(R, { target: R.to as any, style: R.a.T.push > .75 ? 'hurry' : 'normal' }); }
  private drive(R: Ride, o: any) { const a = R.a; if (R.state === 'arrived') R.set('riding'); if (R.k && !R.k.over) R.k.set(o); else { if (a.stopAt < 1e8) { a.stopWhy = 'task'; } R.k = this.T.drive(a.veh, o); } a.fare = 1; R.lineT = this.now + 25; }
  private pullOver(R: Ride) {
    if (R.state !== 'riding' || !R.v) return;
    if (!R.to) { this.drop(R); return; }
    const a = R.a, g = this.T.sim.g, B = this.T.behave;
    if (!R.early) {
      R.early = true; R.pullT = this.now + 8;
      this.say(R, PULLOVER);
      if (R.k && R.total > 0) R.fare = Math.max(4, Math.round(R.fare * Math.max(.15, 1 - R.dist / R.total)));
    }
    for (let St = a.S + a.v * a.v / 3 + 7; St < Math.min(a.S + 95, a.horizon - 2); St += 5) {
      if (!B.canStop(a, St, true)) continue;
      const q = a.segs[a.segAt(St)], p = g.point(q.l, St - q.o, PT, g.w[q.l] / 2);
      R.to = [p.x, p.y, p.z]; this.go(R); R.pullT = 0; return;
    }
    // Retrying once per second must not move the deadline. If there is no
    // clear kerb, brake in lane and wait for the car to actually stop.
    R.nextPull = this.now + 1;
    if (this.now >= R.pullT) {
      this.stand(a);
      R.pullT = 0;
      if (R.k && !R.k.done) R.k.end('arrived');
    }
  }
  private arrive(R: Ride) { const a = R.a; a.ind = 2; R.dist = R.eta = 0; const app = R.app; if (R.quit) { this.drop(R); return; } R.set('arrived'); this.stat.done++; if (!app) { this.pay(R, R.fare); this.say(R, THERE, { p: String(Math.round(R.fare)) }); } else this.say(R, PAID); R.lineT = this.now + 25; }
  private pay(R: Ride, n: number) { if (R.app || R.who !== this.me) return; const G: any = this.c.game; n = Math.round(n); const ok = G?.addMoney?.(-n, { es: 'Taxi', en: 'Taxi' }); if (ok === false) this.say(R, POOR); }
  cancel(R: Ride) { if (R.state === 'arrived' || R.state === 'cancelled') return; if (R.state !== 'riding') { this.drop(R); return; } R.quit = true; if (!R.to) { this.drop(R); return; } this.pullOver(R); }

  // ================================================================= time passes
  /** the way is over in the blink of an eye; the clock knows how long it took */
  async skip(R: Ride): Promise<void> {
    const c = this.c, T = this.T, a = R.a, v = R.v;
    if (R.state !== 'riding' || !R.to || R.busy || !v || R.early || !this.seated(R, R.who)) return;
    R.busy = true;
    const hud = c.game?.hud;
    let fade: number | undefined;
    const ui = c.ui, secs = Math.max(20, R.eta || flat(a.pos, R.to) * 1.4 / 7);
    let timeout: ReturnType<typeof setTimeout> | undefined;
    const valid = () => (fade === undefined || fade === hud.fadeSerial) && R.state === 'riding' && !R.gone && !R.early && a.mode !== Mode.dead && R.v === v && !v.removed && !v.wreck && this.seated(R, R.who);
    try {
      if (hud?.releaseFade) {
        const cover = hud.fade(null, 1, .6);
        fade = hud.fadeSerial;
        await cover;
      } else if (ui?.fade) await ui.fade(1, .6);
      if (!valid()) return;
      if (!this.jump(R)) {
        ui?.toast?.('No hay espacio para parar. Seguimos en ruta.', 'No room to stop there. Staying on the route.');
        return;
      }
      if (R.who === this.me) c.player?.ride?.moved?.();
      const e = c.env, h = e.tod + secs * (e.timeScale || 30) / 3600;
      if (!e.paused) { if (c.game?.clock?.advanceTo) c.game.clock.advanceTo(h % 24); else e.setTime?.(h % 24); }
      c.camera?.snap?.();
      T.bridge.look(); T.pop.fill(T.bridge.eye, 40);
      await Promise.race([c.world?.whenReady?.([...v.pos], 60) ?? Promise.resolve(), new Promise(r => { timeout = setTimeout(r, 9000); })]);
      if (!valid()) return;
      T.bridge.heights(a, 0);
      await new Promise(r => setTimeout(r, 250));
      c.camera?.snap?.();
      if (valid()) this.arrive(R);
    } finally {
      clearTimeout(timeout);
      R.busy = false;
      if (fade !== undefined) await hud.releaseFade(fade, .8);
      else if (ui?.fade) await ui.fade(0, .8);
    }
  }
  /** puts the taxi at the kerb of its goal */
  private jump(R: Ride): boolean {
    const T = this.T, S = T.sim, g = S.g, a = R.a, v = R.v, k = R.k;
    const ends = T.nav.ends(R.to as any, undefined, 4).filter(x => g.road[x.l] >= 0 && x.l === g.r0[g.road[x.l]] + g.rn[g.road[x.l]] - 1);
    ends.sort((x, y) => Number(y.l === k?.last?.goal) - Number(x.l === k?.last?.goal) || (x.c ?? 0) - (y.c ?? 0));
    let l = -1, s = 0;
    find: for (const end of ends) for (const offset of [0, -6, 6, -12, 12, -18, 18, 25]) {
      const q = end.s + offset;
      if (q < a.L + 2 || q > g.len[end.l] - S.Z.pre[end.l] - 3 || !S.fits(end.l, q, a.L, 1)) continue;
      l = end.l; s = q; break find;
    }
    if (l < 0) return false;
    if (v.mode !== 'rail') { a.mode = Mode.drive; v.owner = null; v.toRail(); } a.v = a.acc = 0; const E = T.behave.edges(l), lat = Math.max(0, E[1] - a.hw - .28 - (S.rs[l] > 0 ? S.Z.side(l, s) : 0)); S.reseat(a, l, s, lat, 14); a.kn.length = 0; a.base = a.lat = lat; S.align(a); S.moveBody(a); a.stopAt = a.S; a.stopWhy = 'task'; a.stopFor = 1e9; a.pull = 1; a.ind = 2; T.bridge.heights(a, 0); a.px = a.x; a.pz = a.z; v.teleport?.([a.x, (a.yf + a.yr) / 2, a.z], a.yaw); if (k && !k.over) { k.R.length = 0; k.eta = k.dist = 0; k.end('arrived'); } return true; }

  // ================================================================= uninvited guests
  private guest(q: { a: Agent; t: number; said: number; lift: boolean; n: number }): boolean {
    const a = q.a, T = this.T, me = this.me, t = this.now, h = T.people.driver(a); if (a.mode === Mode.dead || a.mode === Mode.parked || !a.veh || a.shock?.out) return false; const in_ = this.seated(q, me), say = (L: Line[], w: Record<string, string> = {}) => { const l = this.rng.pick(L), f = (s: string) => s.replace(/\{(\w)\}/g, (_, k) => w[k] ?? ''); speak(this.c, h ?? a.veh, a.kind.role === 'taxi' ? 'Taxista' : 'Conductor', [f(l[0]), f(l[1])]); q.said = t; };
    if (!in_) { if (t - q.t < 2.5) return true; if (a.stopWhy === 'task') { a.stopWhy = 'drop'; a.stopFor = .8; } a.keep = false; return false; } if (!q.n) { if (t - q.t < 1.5) return true; q.n = 1; if (a.kind.role === 'taxi') say(BUSY); else say(STRANGER); return true; }
    if (q.lift) { if (q.n === 1 && t - q.said > 3) { q.n = 2; say(LIFT, { s: this.nextStreet(a) }); if (a.stopWhy === 'task') { a.stopWhy = 'drop'; a.stopFor = .5; } } return true; }
    if (t - q.said > 7) { q.n++; if (q.n > 3 && a.v < .5 && a.kind.role !== 'taxi') { /* then he goes himself, and calls the police */ T.react.bail(a, me?.pos ?? a.pos); return false; } say(OUTNOW); T.behave.honk(a, 'long', 2); } return true; }
  private nextStreet(a: Agent): string { const g = this.T.sim.g; for (let i = a.segs.length - 1; i > a.cur; i--) { const n = g.street(a.segs[i].l); if (n && n !== g.street(a.lane)) return n; } return g.street(a.lane) || 'el malecón'; }
  private outNow(a: Agent) { for (let St = a.S + a.v * a.v / 3 + 7; St < Math.min(a.S + 80, a.horizon - 2); St += 6) if (this.T.behave.canStop(a, St, true)) { a.stopAt = Infinity; if (this.T.behave.stop(a, St, 'task', 1e9)) return; } this.stand(a); }
}
