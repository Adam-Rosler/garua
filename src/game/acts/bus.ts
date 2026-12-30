// Behind the big wheel: a shift on a real line of the city. The stops, the streets, the paint and the doors are those of the traffic simulation; the people wait at the sign, climb in, sit down, pay and get off where they said.
import type { Vehicle } from '../../core/types'; import type { Game } from '../game'; import type { ActDef, Spot } from './index'; import type { BusCard, BusJob, BusState, L, P3 } from '../types'; import type { Body } from '../cast'; import type { BusLine, BusStop } from '../../ai/nav';
import { Aisle } from '../../ai/traffic/aisle'; import { fill, fleetOf, gateOf, short } from '../../ai/traffic/bus'; import type { Line } from '../../ai/traffic/lines'; import { speak } from '../../ai/traffic/voice';
import { Fail, Scr, standingMark } from '../script'; import { isCancel } from '../flow'; import { Comfort } from '../comfort'; import { Path, T, ahead, angDiff, d2, floorAt, fmtKm, soles } from '../util'; import { clamp } from '../../core/math';
import { hire, type Cobrador } from './micro/cobrador';
import { atStop, clearPassage } from './micro/queue';

/** a stop as a place for the bus: middle of the vehicle with the front door at the sign, beside the kerb */
export interface Berth { stop: BusStop; name: L; at: P3; yaw: number; sign: P3 }
interface Pax { b: Body; /** index of the stop where he gets off */ to: number; seat: number; s: 'wait' | 'queue' | 'in' | 'seat' | 'up' | 'gone'; k: number; t: number; slot: number; /** follows the bus with his eyes */ look?: boolean }
interface Shift { s: Scr; L: BusLine; F: ReturnType<typeof fleetOf>; S: Berth[]; full: boolean; car: Vehicle; z: number; pax: Pax[]; crew: Cobrador | null; emptying?: boolean; C: Comfort; over: boolean; fits: boolean }
interface Best { n: number; best: number; full: number }
interface Book { lines: Record<string, Best>; served: number; stops: number; shifts: number; earned: number; stars: number }

const SHORT = 6, CAP = 14, RIGHT = Math.PI / 2;
const ASK: Line[] = [['Buenas, maestro. ¿Pasa por {a}?', 'Hello, boss. Do you go past {a}?'], ['Buenas. Hasta {a}, por favor.', 'Hello. To {a}, please.'], ['¿Tiene vuelto de veinte?', 'Have you got change for a twenty?'], ['Por fin. Ya estaba echando raíces.', 'At last. I was growing roots.'], ['Una china, ¿no? Bueno, ya, completo.', 'Student fare? No? All right, full fare then.'], ['Gracias por parar en el paradero. Eso ya no se ve.', 'Thanks for stopping at the actual stop. You don’t see that any more.']];
const OFF: Line[] = [['Gracias, maestro. Buen día.', 'Thanks, boss. Have a good one.'], ['Aquí bajo. Maneja bonito, ¿ah?', 'This is me. You drive nicely, you know?'], ['¡Baja, baja! Pie derecho.', 'Getting off! Right foot first.'], ['Servido. Mi abuela no se despertó en todo el camino.', 'That was great. My grandmother slept the whole way.']];
const ROUGH: Line[] = [['¡Maestro, no somos papas!', 'Driver, we are not potatoes!'], ['¡Suave, que llevo huevos!', 'Easy, I’m carrying eggs!'], ['¡Ay! ¿El brevete te lo regalaron?', 'Ow! Did they give you that licence for free?'], ['¡Despacito, que hay curvas!', 'Slowly, there are corners!']];
const CRASH: Line[] = [['¡Jesús, María y José!', 'Jesus, Mary and Joseph!'], ['¡Eso era un carro, maestro!', 'That was a car, driver!'], ['¡Yo pagué por un asiento, no por un susto!', 'I paid for a seat, not for a fright!']];
const MISSED: Line[] = [['¡Baja, baja! ¡BAJA! ... Ya fue.', 'Getting off! GETTING OFF! ... Never mind.'], ['¡Ese era mi paradero!', 'That was my stop!']];
const pick = <X>(a: readonly X[]): X => a[Math.floor(Math.random() * a.length)];
const same = (s: string): L => ({ es: s, en: s });

export class BusShift implements BusJob {
  state: BusState = 'off'; line: BusJob['line'] = null; next: BusJob['next'] = null; k = 0; n = 0; aboard = 0; waiting = 0; served = 0; till = 0; mood = 1; left = 0; dist = 0; closing = false; full = false; last: BusJob['last'] = null;
  private req: { line: string; full: boolean } | null = null; private R: Shift | null = null; private geo = new Map<string, { pts: number[][]; cum: number[]; len: number }>(); private halts = new Map<string, BusStop[]>(); private t = 0; private path: Path | null = null; private hint = -1; private skip = false; private lo = 1e9; private seen = 0; private open = false; private gap = 0; private stand = 0; private moodSum = 0; private moodT = 0; private care: number[] = []; private punct: number[] = []; private mute = 0; private gas = 0; private quietT = 40;
  constructor(private g: Game) { }
  // ------------------------------------------------------------ records
  get book(): Book { const D = this.g.acts.data; return D.bus ??= { lines: {}, served: 0, stops: 0, shifts: 0, earned: 0, stars: 0 } as Book; }
  get rating() { const b = this.book; return b.shifts ? b.stars / b.shifts : 0; } get shifts() { return this.book.shifts; } get earned() { return this.book.earned; } get carried() { return this.book.served; }
  // ------------------------------------------------------------ the network
  private get nav(): any { return this.g.ctx.nav; }
  /** lines a bus or a combi can really drive; the rapid transit keeps to its own trench */
  all(): BusLine[] { return ((this.nav?.lines ?? []) as BusLine[]).filter(l => l.kind !== 'brt' && l.loop && this.stops(l).length >= 5); }
  /** stops in driving order. Two signs of the same corner count as one */
  stops(L: BusLine): BusStop[] { let S = this.halts.get(L.id); if (S) return S; const by = new Map((this.nav.stops as BusStop[]).map(s => [s.id, s])); S = []; for (const [id] of L.stops) { const p = by.get(id), o = S[S.length - 1]; if (!p || this.nav.graph.r0[p.road] === undefined || o && d2(o.pos, p.pos) < 110) continue; S.push(p); } while (S.length > 2 && d2(S[0].pos, S[S.length - 1].pos) < 110) S.pop(); this.halts.set(L.id, S); return S; }
  /** the line as a string of points on the right-hand lanes */
  shape(L: BusLine) { let q = this.geo.get(L.id); if (q) return q; const G = this.nav.graph, pts: number[][] = []; for (const r of L.roads) { const l = G.r0[r] + G.rn[r] - 1; for (let s = 0; s < G.len[l]; s += 8) { const p = this.nav.pose(l, s, 0).pos; pts.push([p[0], p[1], p[2], r]); } } const cum = [0]; for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + d2(pts[i - 1], pts[i])); q = { pts, cum, len: cum[cum.length - 1] + d2(pts[pts.length - 1], pts[0]) }; this.geo.set(L.id, q); return q; }
  private lane(p: BusStop) { const G = this.nav.graph, l = G.r0[p.road] + G.rn[p.road] - 1, q = G.project(l, p.pos[0], p.pos[2]); return { l, s: q.s, lat: q.lat, w: G.w[l] }; }
  berth(p: BusStop, id: string, z: number): Berth { const a = this.lane(p), dims = (this.g.ctx.vehicles as any)?.specs?.get?.(id)?.dims ?? [2.3, 2.9, 7], hw = dims[0] / 2, lat = clamp(Math.min(a.w / 2 - hw - .22, a.lat - hw - .55), -.4, 2.6), o = this.nav.pose(a.l, a.s, lat), c = ahead(o.pos, o.yaw, -z); c[1] = floorAt(this.g.ctx, c[0], c[2], o.pos[1] + .5); return { stop: p, name: same(p.name), at: c, yaw: o.yaw, sign: [p.pos[0], floorAt(this.g.ctx, p.pos[0], p.pos[2], p.pos[1] + .5), p.pos[2]] }; }
  /** places the line passes where the shortest way would turn off */
  vias(L: BusLine, a: Berth, b: Berth): P3[] {
    const q = this.shape(L), N = q.pts.length, near = (p: BusStop, from: number) => { let bi = from, bd = 1e9; for (let k = 0; k < N; k++) { const i = (from + k) % N, x = q.pts[i]; if (x[3] !== p.road) { if (bd < 1e9) break; continue; } const d = d2(x, p.pos); if (d < bd) { bd = d; bi = i; } } return bi; }; const i0 = near(a.stop, 0), i1 = near(b.stop, i0), mid: number[][] = []; for (let i = i0; i !== i1 && mid.length < N; i = (i + 1) % N) mid.push(q.pts[i]); const out: P3[] = [];
    const split = (from: ArrayLike<number>, yaw: number, to: ArrayLike<number>, lo: number, hi: number, deep: number) => { if (deep > 2 || hi - lo < 4) return; const r = this.nav.route(from, to, { yaw }); if (!r?.pts?.length || r.pts.length < 2) return; const way = new Path(r.pts); let w = -1, wd = 28; for (let i = lo; i < hi; i += 2) { const d = way.near(mid[i] as any).d; if (d > wd) { wd = d; w = i; } } if (w < 0) return; const v = mid[w], n = mid[Math.min(mid.length - 1, w + 1)], y = Math.atan2(n[0] - v[0], n[2] - v[2]); split(from, yaw, v, lo, w, deep + 1); out.push([v[0], v[1], v[2]]); split(v, y, to, w + 1, hi, deep + 1); };
    try { split(a.at, a.yaw, b.at, 0, mid.length, 0); } catch (e) { console.warn('[bus] way', e); } return out;
  }
  // ------------------------------------------------------------ what the phone shows
  lines(): BusCard[] { const g = this.g; return this.all().map(L => { const S = this.stops(L); let b = S[0], bd = 1e9; for (const s of S) { const d = d2(s.pos, g.pos); if (d < bd) { bd = d; b = s; } } const F = fleetOf(L), k = this.book.lines[L.id]; return { id: L.id, name: L.name, color: L.color, combi: L.kind === 'combi', body: F.id === 'bus_costanero' ? T('Bus grande, dos puertas', 'Big bus, two doors') : F.id === 'minibus' ? T('Micro con cobrador', 'Minibus with fare collector') : T('Combi con cobrador', 'Van with fare collector'), fare: this.fare(L), km: this.shape(L).len / 1000, stops: S.length, near: { name: b.name, pos: [b.pos[0], b.pos[1], b.pos[2]] as P3, d: bd }, calls: S.map(s => s.name), done: k?.n ?? 0, best: k?.best ?? 0 }; }).sort((a, b) => a.near.d - b.near.d); }
  private fare(L: BusLine) { return L.kind === 'combi' ? 2 : 3; }
  start(line: string, full = false): boolean { const g = this.g; if (!g.free) { g.hud.toast(T('Termina primero lo que estás haciendo.', 'Finish what you are doing first.'), { icon: 'bus' }); return false; } if ((g.ctx.police?.level ?? 0) > 0) { g.hud.toast(T('Con la policía atrás no se trabaja.', 'No work with the police behind you.'), { icon: 'bus', kind: 'bad' }); return false; } if (!this.all().some(l => l.id === line)) return false; this.req = { line, full }; void g.startActivity('bus').then(() => { this.req = null; }); return true; }
  /** the shift ends properly at the next stop */ finish() { if (this.R && !this.closing) { this.closing = true; this.g.hud.toast(T('Terminas en el próximo paradero. Avisa a la gente.', 'You finish at the next stop. Tell the people.'), { icon: 'bus' }); this.goal(); } }
  /** right here, right now: the till is yours, the bonus is not */ cancel() { if (this.g.activity === 'bus') this.g.stopActivity(); }
  // ------------------------------------------------------------ free roam
  /** once, when the player has had a look around: the company is looking for drivers */
  update(dt: number) { const g = this.g; if ((this.t -= dt) > 0) return; this.t = 2; if (g.testing || !g.free || !((g as any).roaming || g.story.passed('m01')) || this.book.shifts || !this.nav?.lines?.length) return; if ((this.quietT -= 2) > 0) return; this.quietT = 1e9; g.phone.chat('rutero_hola', 0); }
  reset() { this.req = null; this.R = null; this.quietT = 40; this.last = null; this.clear(); }
  private clear() { this.state = 'off'; this.line = null; this.next = null; this.k = this.n = this.aboard = this.waiting = this.served = this.till = this.left = this.dist = 0; this.mood = 1; this.closing = this.full = this.open = this.skip = false; this.path = null; this.care = []; this.punct = []; this.moodSum = this.moodT = 0; }

  // ------------------------------------------------------------ the shift
  /** which line, how far */
  private async choose(at: Spot): Promise<{ L: BusLine; full: boolean } | null> {
    const g = this.g, A = this.all(), by = (id: string) => A.find(l => l.id === id); if (this.req) { const L = by(this.req.line); return L ? { L, full: this.req.full } : null; } const here = A.filter(l => this.stops(l).some(s => d2(s.pos, at.pos) < 60)); let L = here.length ? here : A, more = here.length > 0 && here.length < A.length;
    for (; ;) { const items = L.map(l => ({ ...same(l.name), icon: 'bus', detail: T(`${this.stops(l).length} paraderos, ${fmtKm(this.shape(l).len)}. Pasaje: ${soles(this.fare(l))}`, `${this.stops(l).length} stops, ${fmtKm(this.shape(l).len)}. Fare: ${soles(this.fare(l))}`) as any })), i = await g.hud.choose(T('¿Qué ruta manejas?', 'Which route will you drive?'), more ? [...items, { ...T('Ver todas las rutas', 'See every route'), icon: 'route' } as any] : items); if (i < 0) return null; if (i >= L.length) { L = A; more = false; continue; }
      const l = L[i], n = this.stops(l).length, q = await g.hud.choose(same(l.name), [{ ...T('Un tramo', 'One stretch'), detail: T(`${Math.min(SHORT, n)} paraderos. Bueno para empezar.`, `${Math.min(SHORT, n)} stops. Good for a start.`) as any }, { ...T('La vuelta completa', 'The whole loop'), detail: T(`${n} paraderos y un bono al final.`, `${n} stops and a bonus at the end.`) as any }]); if (q < 0) continue; return { L: l, full: q === 1 }; }
  }
  async run(s: Scr, at: Spot): Promise<void> {
    const g = this.g, w = await this.choose(at); this.req = null; if (!w) return; const { L } = w, F = fleetOf(L), S = this.stops(L), run: any = (g.ctx.traffic as any)?.buses?.runs?.find?.((r: any) => r.L.id === L.id), z = run?.B?.z ?? F.z; this.clear(); this.full = w.full; this.line = { id: L.id, name: L.name, color: L.color, combi: L.kind === 'combi' }; this.state = 'fetch';
    let i0 = 0, bd = 1e9; S.forEach((p, i) => { const d = d2(p.pos, at.pos && !this.near(at.pos, 90) ? g.pos : at.pos); if (d < bd) { bd = d; i0 = i; } }); const first = this.berth(S[i0], F.id, z); this.next = { name: first.stop.name, pos: first.sign };
    try { await g.ctx.vehicles?.preload?.([F.id]); } catch { } if (d2(g.pos, first.sign) > 95) await s.goTo(first.sign, { r: 34, h: 12, by: 'any', icon: 'bus', label: first.name, goal: T(`Recoge tu ${L.kind === 'combi' ? 'combi' : 'bus'} en el paradero ${first.stop.name}`, `Pick up your ${L.kind === 'combi' ? 'van' : 'bus'} at the ${first.stop.name} stop`) });
    const show = g.inView(first.at, 120) && !g.testing; if (show) await s.black(true, .3); const car = await s.car2('bus', F.id, first.at, first.yaw, { variant: F.variant, seed: 17 }); run?.measure?.(car);
    const R: Shift = this.R = { s, L, F, S: [], full: w.full, car, z: run?.B?.z ?? z, pax: [], crew: null, C: new Comfort(g, car, { calm: 17, touchy: 1.05, onRough: () => this.shout(ROUGH, 14), onCrash: () => { this.shout(CRASH, 6); } }), over: false, fits: !!(g.ctx.traffic as any)?.aisle && Aisle.fits(car) };
    let paid = false; const pay = (bonus: number, extra: L | null) => { if (paid) return; paid = true; if (this.till) g.addMoney(this.till, T(`Caja, ${L.name}`, `Takings, ${L.name}`)); if (bonus) g.addMoney(bonus, extra ?? T('Bono de la ruta', 'Route bonus')); this.book.earned += this.till + bonus; };
    s.failIf(() => car.wreck || car.hp <= 0, T('El bus no sigue. La caja tampoco.', 'The bus is done for. So are the takings.')); let away = 0; s.f.every(dt => { const out = s.car !== car; away = out && this.state !== 'fetch' ? away + dt : 0; if (away > 60 || away > 0 && d2(s.pos, car.pos) > 80) s.fail(T('Dejaste el bus botado. La gente repartió la caja.', 'You abandoned the bus. The passengers shared out the takings.')); });
    const lay = (i: number) => { const N = w.full ? S.length : Math.min(SHORT, S.length - 1); R.S = []; for (let k = 0; k <= N; k++) R.S.push(this.berth(S[(i + k) % S.length], F.id, R.z)); this.n = N; this.k = 0; this.seen = 0; this.closing = false; this.crowd(R, 0); };
    try {
      R.crew = hire(g, car, F.in, L);
      if (R.crew) {
        const crew = R.crew;
        s.failIf(() => !crew.alive, T('El cobrador ya no puede seguir.', 'The fare collector can’t continue.'));
        s.failIf(() => crew.doorLost, DOOR_FAILED);
      }
      let i = i0, laid = true; /* the first people already stand at the sign when the picture comes back */ lay(i); if (show) { await s.wait(.35); await s.black(false, .4); }
      await s.getIn(car, 0, T('Súbete y toma el timón', 'Climb in and take the wheel')); s.f.every(dt => this.tick(R, dt));
      for (; ;) {
        if (!laid) lay(i); laid = false; const N = this.n; await this.serve(s, R, 0, true); let k = 1; for (; k <= N; k++) if (await this.leg(s, R, k)) break; k = Math.min(k, N); i = (i + k) % S.length;
        const stars = this.stars(), whole = w.full && k === N, rate = stars >= 4.6 ? .4 : stars >= 4 ? .25 : stars >= 3 ? .1 : 0, bonus = Math.round(this.till * rate) + (whole ? 25 : 0), B = this.book, b = B.lines[L.id] ??= { n: 0, best: 0, full: 0 }; b.n++; if (whole) b.full++; const record = stars > b.best + .05 && b.n > 1; b.best = Math.max(b.best, stars); B.shifts++; B.stars += stars; const sum = this.till + bonus; pay(bonus, null); g.stat('busShifts', 1); this.last = { line: L.name, served: this.served, pay: sum, stars }; this.state = 'done'; g.setGoal(null); g.hud.timer(null); s.sfx('coins', car.pos, { gain: .8 });
        void g.hud.card({ title: whole ? T('Vuelta completa', 'Full loop') : T('Fin del servicio', 'End of service'), sub: T(`${this.served} pasajeros, ${soles(sum)}${bonus ? ` (bono ${soles(bonus)})` : ''}. Puntaje ${stars.toFixed(1)}${record ? ', tu mejor' : ''}.`, `${this.served} passengers, ${soles(sum)}${bonus ? ` (bonus ${soles(bonus)})` : ''}. Rating ${stars.toFixed(1)}${record ? ', your best' : ''}.`), dur: 5 }); await s.wait(3.2);
        const more = await s.choice(T(`${L.name}: ¿otra?`, `${L.name}: another one?`), [T('Terminar el turno', 'End the shift'), T(w.full ? 'Otra vuelta' : 'Seguir la ruta', w.full ? 'Another loop' : 'Keep going')], { who: 'Rutero', label: 'bus_more', timeout: 14, fallback: 0 }); if (more !== 1) { g.hud.toast(T('Turno terminado. Deja el bus donde no estorbe.', 'Shift over. Leave the bus where it is in nobody’s way.'), { icon: 'bus', kind: 'good' }); return; }
        paid = false; const line = this.line;
        this.clear(); R.crew?.tickets.reset();
        this.line = line; this.full = w.full;
      }
    } catch (e) { if (isCancel(e) && !(e instanceof Fail) && !g.downReason && !s.st.failed && g.started && !(g as any).loading && this.state !== 'done') { const n = this.till; pay(0, null); g.hud.toast(n ? T(`Turno cancelado. Te quedas con la caja: ${soles(n)}. Sin bono.`, `Shift cancelled. You keep the takings: ${soles(n)}. No bonus.`) : T('Turno cancelado.', 'Shift cancelled.'), { icon: 'bus', kind: 'info' }); } throw e; }
    finally { this.farewell(R); this.clear(); }
  }
  private near(p: ArrayLike<number>, r: number) { return d2(p, this.g.pos) < r; }
  private stars() { const avg = (a: number[], d: number) => a.length ? a.reduce((x, y) => x + y, 0) / a.length : d, m = this.moodT > 5 ? this.moodSum / this.moodT : this.mood; return clamp(1 + 4 * (.4 * m + .28 * avg(this.punct, 1) + .32 * avg(this.care, 1)), 1, 5); }
  private goal() { const n = this.next, R = this.R; if (!n || !R || this.state === 'fetch') return; const end = this.closing || this.k === this.n, q = this.k ? `${this.k}/${this.n}` : ''; this.g.setGoal(this.state === 'boarding' ? R.crew ? T('Espera la señal del cobrador.', 'Wait for the fare collector’s signal.') : T('Suben y bajan. Espera a que se cierren las puertas.', 'People getting on and off. Wait for the doors to close.') : this.state === 'stopped' ? T('Abre las puertas', 'Open the doors') : T(`${end ? 'Último paradero' : `Paradero ${q}`}: ${n.name}`, `${end ? 'Last stop' : `Stop ${q}`}: ${n.name}`)); }

  // ------------------------------------------------------------ from stop to stop
  private async leg(s: Scr, R: Shift, k: number): Promise<boolean> {
    const g = this.g, A = R.S[k - 1], B = R.S[k], V = this.vias(R.L, A, B), car = R.car; this.k = k; this.state = 'drive'; this.next = { name: B.stop.name, pos: B.sign }; this.skip = false; this.lo = 1e9; this.stand = 0; const P: ArrayLike<number>[] = []; let from: ArrayLike<number> = car.pos, yaw = car.yaw ?? A.yaw; for (const q of [...V, B.at]) { const r = this.nav?.route?.(from, q, { yaw }); if (r?.pts?.length > 1) { P.push(...r.pts); const e = r.pts; yaw = Math.atan2(e[e.length - 1][0] - e[e.length - 2][0], e[e.length - 1][2] - e[e.length - 2][2]); } else P.push(from, q); from = q; } this.path = P.length > 1 ? new Path(P) : null; this.hint = -1; const len = this.path?.len ?? d2(car.pos, B.at) * 1.3, par = len / 6 + 24; this.dist = len; this.left = par + clamp(this.left, -20, 15); this.goal();
    for (const q of V) await s.any(a => a.goTo(q, { car, r: 24, h: 12, icon: 'route', plain: true, label: T('Por aquí va la ruta', 'The route goes this way'), carGoal: BACK }), a => a.until(() => d2(car.pos, B.at) < 70, 'short cut')); let told = false;
    for (; ;) {
      this.state = 'drive'; this.goal(); const i = await s.any(a => a.goTo(B.at, { car, r: 9, h: 6, stop: true, icon: 'bus', label: B.name, carGoal: BACK, tick: d => { if (!told && d < 95) { told = true; this.announce(R, k); } } }), a => a.until(() => this.skip, 'missed'));
      if (i === 1) { this.missed(R, k); return false; }
      // Beside the kerb and along the street; a stop full of cars must not trap the shift, so patience counts as well.
      if (!this.square(R, B) && !g.testing) { g.setGoal(T('Arrímate a la vereda, junto al letrero', 'Pull in to the kerb, beside the sign')); let w = 0; await s.until(() => { w = Math.abs(car.speed ?? 0) < .6 ? w + g.ctx.time.dt : 0; return this.square(R, B) && w > .2 || w > 4.5 || d2(car.pos, B.at) > 15 || this.skip; }, 'kerb'); if (d2(car.pos, B.at) > 15 || this.skip) continue; }
      this.state = 'stopped'; this.goal(); if (!await this.doorKey(s, R, B)) continue; const on = this.left > -3; this.punct.push(on ? 1 : clamp(1 + this.left / 90, 0, .7)); this.rate(R, B, on); return await this.serve(s, R, k, false);
    }
  }
  /** metres along and across from the ideal place */
  private off(car: Vehicle, B: Berth) { const x = car.pos[0] - B.at[0], z = car.pos[2] - B.at[2], a = Math.sin(B.yaw), b = Math.cos(B.yaw); return { along: x * a + z * b, side: -x * b + z * a, yaw: angDiff(car.yaw ?? 0, B.yaw) }; }
  private square(R: Shift, B: Berth) { const o = this.off(R.car, B); return o.yaw < .5 && o.side > -2.4; }
  private rate(R: Shift, B: Berth, on: boolean) { const o = this.off(R.car, B), fine = Math.abs(o.along) < 2 && Math.abs(o.side) < 1.1 && o.yaw < .16; this.care.push(fine ? 1 : this.square(R, B) ? clamp(1 - Math.abs(o.along) * .035, .7, .9) : .45); if (fine) { this.mood = Math.min(1, this.mood + .06); this.g.stat('busPerfect', 1); } this.g.hud.toast(fine ? on ? T('Parada perfecta y a tiempo', 'Perfect stop, right on time') : T('Parada perfecta', 'Perfect stop') : on ? T('A tiempo', 'On time') : T('Llegaste tarde', 'You are late'), { icon: 'bus', kind: fine || on ? 'good' : 'info', dur: 1.8 }); }
  /** [E] opens the doors. false = he has driven off instead */
  private async doorKey(s: Scr, R: Shift, B: Berth): Promise<boolean> { const c = s.ctx, car = R.car; let hit = false; const i = c.ents.addInteraction({ pos: () => s.pos as any, radius: 3, key: 'use', priority: 9, label: T('Abrir las puertas', 'Open the doors'), enabled: () => !hit && s.car === car && Math.abs(car.speed ?? 0) < (R.crew ? .55 : 1.4), action: () => { hit = true; } }); try { await s.f.step('doors', s.f.until(() => hit || d2(car.pos, B.at) > 14, 'doors'), { do: 'script', tick: () => { hit = true; } }); } finally { c.ents.removeInteraction(i); } return hit; }
  private doors(R: Shift, on: boolean) { if (this.open === on) return; this.open = on; const v: any = R.car; if (v.removed) return; v.openDoor?.(R.F.in, on); if (R.F.out !== R.F.in) v.openDoor?.(R.F.out, on); }
  /** everybody gets on and off; true = that was the end of the line */
  private async serve(s: Scr, R: Shift, k: number, first: boolean): Promise<boolean> {
    const g = this.g, car = R.car, B = R.S[k], end = !first && (k === this.n || this.closing); g.hud.timer(null); if (first) { this.k = 0; this.next = { name: B.stop.name, pos: B.sign }; this.state = 'stopped'; this.goal(); while (!await this.doorKey(s, R, B)) await s.goTo(B.at, { car, r: 9, stop: true, icon: 'bus', label: B.name, goal: T('Vuelve al paradero', 'Back to the stop'), carGoal: BACK }); }
    this.state = 'boarding'; this.goal(); this.doors(R, true); this.gap = .5; if (end) for (const p of R.pax) if (p.s === 'seat' || p.s === 'up') p.to = Math.min(p.to, k); this.rise(R, k); if (!end) this.adopt(R, k); for (const p of R.pax) if (p.s === 'wait' && p.k === k) { if (end) { this.free(p); continue; } p.s = 'queue'; p.t = 0; p.slot = -1; }
    const crew = R.crew;
    if (crew) {
      // Tell the pedestrian service that the actual actors, including those
      // who were waiting here already, are handling this stop.
      const P: any = g.ctx.peds;
      if (P?.board) {
        P.board(car, car.doorPos(R.F.in, []), 0);
        g.ctx.events.emit('busStop' as any, { v: car, stop: B.stop, line: R.L });
      }
      crew.boarding(R.S, k, R.pax.some(p => p.s === 'up'), end, R.pax.some(p => p.s === 'queue'));
    }
    let t = 0, gone = false, opened = !crew;
    await s.until(() => {
      t += g.ctx.time.dt;
      if (Math.abs(car.speed ?? 0) > 1.7) { gone = true; return true; }
      if (crew && !opened) {
        opened = crew.doorOpen;
        if (!opened && t > 4) throw new Fail(DOOR_FAILED);
      }
      const busy = R.pax.some(p => p.s === 'queue' || p.s === 'in' || p.s === 'up');
      return t > 2.4 && opened && !busy || t > 55;
    }, 'passengers', { do: 'script', tick: () => { } });
    if (crew && (gone || R.pax.some(p => p.s === 'up' || p.s === 'in')))
      throw new Fail(T('Se interrumpió el embarque. Fin del turno.', 'Boarding was interrupted. Shift over.'));
    const lost = R.pax.filter(p => p.s === 'queue'); for (const p of lost) this.free(p); if (gone && lost.length) { this.mood = Math.max(0, this.mood - .05 * lost.length); this.care.push(.2); g.hud.toast(T(`Dejaste ${lost.length === 1 ? 'a uno' : `a ${lost.length}`} en la vereda.`, `You left ${lost.length} on the pavement.`), { icon: 'person', kind: 'bad' }); } for (const p of R.pax) if (p.s === 'up') p.to = Math.min(p.to, k + 1);
    if (crew) {
      crew.clearDoor();
      await s.until(() => !crew.alive || crew.entry.clear, 'paso libre');
    }
    this.doors(R, false);
    if (crew) {
      let wait = 0;
      await s.until(() => {
        // The joint snaps to zero on the physics step that latches it.
        if (crew.entry.v.doorOf(R.F.in) === 0) return true;
        if ((wait += g.ctx.time.dt) > 3) throw new Fail(DOOR_FAILED);
        return false;
      }, 'puerta cerrada');
      crew.dispatch(end, !this.free_(R).length);
    } else if (!end) s.sfx('elevator_ding', car.pos, { gain: .25 });
    this.book.stops++; g.stat('busStops', 1); this.sweep(R); return end;
  }
  /** drove past: whoever wanted to get off says so, the others go on waiting for somebody better */
  private missed(R: Shift, k: number) { const L = R.pax.filter(p => (p.s === 'seat' || p.s === 'up') && p.to <= k); this.care.push(0); this.punct.push(0); this.mood = Math.max(0, this.mood - .08 - .04 * L.length); for (const p of L) p.to = k + 1; for (const p of R.pax) if (p.s === 'wait' && p.k === k) this.free(p); this.sweep(R); if (L.length) this.say(pick(L).b, pick(MISSED)); this.g.hud.toast(T(`Te pasaste el paradero ${R.S[k].stop.name}.`, `You drove past the ${R.S[k].stop.name} stop.`), { icon: 'bus', kind: 'bad' }); }

  // ------------------------------------------------------------ people
  private free_(R: Shift): number[] { const v = R.car, S: any[] = v.spec?.seats ?? [], out: number[] = [], F = (Aisle.fits(v)); for (let i = 1; i < v.seats.length; i++) { if (v.seats[i] || S[i]?.role === 'front' || F && !gateOf(v, i) || R.pax.some(p => p.seat === i && p.s !== 'gone')) continue; out.push(i); } return out; }
  private count(R: Shift) { let n = 0; for (const p of R.pax) if (p.s === 'in' || p.s === 'seat' || p.s === 'up') n++; return n; }
  private dest(k: number) { const max = this.n - k; return k + Math.max(1, Math.min(max, 1 + Math.floor(Math.random() ** 1.4 * Math.min(max, 5)))); }
  /** people at the sign of stop k; those who are waiting there anyway count */
  private crowd(R: Shift, k: number) {
    if (this.seen >= k + 1 && k) return; this.seen = k + 1; const g = this.g, B = R.S[k]; if (k >= this.n || this.closing) return; const there = Math.min(3, R.crew ? atStop(g.ctx, B.sign).length : (g.ctx.peds as any)?.waiting?.(B.stop, 15) ?? 0), room = Math.min(CAP, this.free_(R).length + R.pax.filter(p => p.to <= k && p.s === 'seat').length), n = Math.min(room, Math.max(0, (k ? 2 + Math.floor(Math.random() * 3) : 4) - there)), face = Number.isFinite(B.stop.yaw) ? B.stop.yaw : B.yaw + RIGHT;
    for (let i = 0; i < n; i++) { const q = ahead(B.sign, face, -.35 - (i % 2) * .75, /* behind the sign, so the way to the front door stays free */ -.9 - i * .75 + (Math.random() - .5) * .2); q[1] = floorAt(g.ctx, q[0], q[2], B.sign[1] + .4); const at = standingMark(g.ctx, q), sex = Math.random() < .5 ? 'm' as const : 'f' as const, b = g.cast.spawn('extra', at, face + (Math.random() - .5) * .5, { model: undefined as any, sex, age: Math.random() < .22 ? 'old' : 'adult', seed: 52000 + Math.floor(Math.random() * 9000) }); R.pax.push({ b, to: this.dest(k), seat: -1, s: 'wait', k, t: 0, slot: -1 }); }
  }
  /** residents who really are waiting for a bus come along too */
  private adopt(R: Shift, k: number) {
    const g = this.g, B = R.S[k], assigned = R.pax.filter(p => p.s === 'wait' && p.k === k).length;
    const seats = this.free_(R).length + R.pax.filter(p => p.s === 'up').length;
    const room = Math.min(4, CAP - this.count(R) - assigned, seats - assigned);
    if (room <= 0) return;
    for (const q of atStop(g.ctx, B.sign).slice(0, room)) {
      // The ordinary traffic scheduler must not pick this person up again.
      q.waiting = null;
      const b = g.cast.adopt(q.actor!);
      R.pax.push({ b, to: this.dest(k), seat: -1, s: 'wait', k, t: 0, slot: -1 });
    }
  }
  /** whoever gets off here stands up; he waits at the door until it opens */
  private rise(R: Shift, k: number) { let n = 0; for (const p of R.pax) if (p.s === 'seat' && p.to <= k) { p.s = 'up'; p.t = 0; this.exit(R, p, .15 + n++ * .8, () => !!(R.over ? R.emptying : this.open) && (R.crew ? R.crew.canExit : Math.abs(R.car.speed ?? 0) < .7), ok => { if (!ok) { p.s = 'gone'; return; } if (!R.over) { this.served++; this.book.served++; this.g.stat('busPassengers', 1); if (!R.crew?.talking && Math.random() < .3) this.say(p.b, pick(OFF)); } this.free(p); }); } }
  private exit(R: Shift, p: Pax, wait: number, open: () => boolean, done: (ok: boolean) => void) { const v: any = R.car, h: any = p.b.a, A: Aisle | undefined = (this.g.ctx.traffic as any)?.aisle, G = R.fits && A ? gateOf(v, p.seat) : null; if (h.removed) { done(false); return; } if (G) { p.b.puppet = true; const z = R.crew?.lane ?? (R.F.in !== R.F.out && G.door === R.F.out ? G.z : R.z); A!.exit(v, p.seat, h, z, open, wait, (_h, ok) => { p.b.puppet = false; if (!h.removed) h.brain = 'game'; done(ok && !h.removed); }); if (R.crew) clearPassage(A!, h, R.crew.entry); return; } void (async () => { await this.g.wait(wait); for (let i = 0; i < 400 && !open() && !v.removed; i++) await this.g.wait(.1); if (h.removed) { done(false); return; } if (h.seat) p.b.leaveSeat(); done(true); })(); }
  private enter(R: Shift, p: Pax) {
    const g = this.g, v = R.car, h = p.b.a, F = this.free_(R);
    if (!F.length) { this.free(p); return; }
    const seat = p.seat = pick(F), price = this.fare(R.L);
    p.s = 'in'; p.t = 0; p.b.stop(); p.b.gaze(null);
    const paid = () => {
      this.till += price;
      R.s.sfx('coins', R.crew?.body.pos ?? v.pos, { gain: .45 });
      R.crew?.tickets.issue(R.S[p.to].stop.name, price);
    };
    const sat = (ok: boolean) => {
      p.b.puppet = false;
      if (!ok || h.removed || v.removed) {
        p.s = 'gone';
        if (!h.removed) { h.brain = 'game'; this.give(p.b); }
        return;
      }
      h.brain = 'game'; p.s = 'seat'; p.t = 0;
      if (R.over) { this.leave(R, p, .2); return; }
      if (!R.crew) paid();
      if (!R.crew?.talking && Math.random() < .34) this.say(p.b, fill(pick(ASK), short(R.S[Math.min(p.to, this.n)]?.stop.name), ''));
    };
    if (R.fits) {
      const aisle: Aisle = g.ctx.traffic.aisle;
      p.b.puppet = true; h.brain = 'traffic.in';
      aisle.enter(v, seat, h, R.crew?.lane ?? R.z, (_, ok) => sat(ok));
      if (R.crew) { clearPassage(aisle, h, R.crew.entry); paid(); }
    } else p.b.board(v, seat, () => !R.over).then(sat, () => sat(false));
  }
  /** back into the life of the city */
  private give(b: Body) { const g = this.g, h: any = b.a, P: any = g.ctx.peds; if (h.removed || !g.cast.bodies.has(b)) return; b.puppet = false; b.gaze(null); if (P?.release && h.alive !== false) { b.stop(); g.cast.bodies.delete(b); b.gone = true; P.release(h); return; } h.brain = 'game'; g.cast.dismiss(b, ahead(h.pos, (this.R?.car.yaw ?? 0) + Math.PI, 14, 1)); }
  private free(p: Pax) { p.s = 'gone'; this.give(p.b); }
  private sweep(R: Shift) { for (let i = R.pax.length - 1; i >= 0; i--) if (R.pax[i].s === 'gone') R.pax.splice(i, 1); }
  private say(b: Body | null, q: Line) { const g = this.g; if (!b?.alive || g.dialog.now) return; speak(g.ctx, b.a, g.hud.t((b.a as any).sex === 'f' ? T('Pasajera', 'Passenger') : T('Pasajero', 'Passenger')), q); }
  private shout(L: Line[], every: number) { const R = this.R, now = this.g.time; if (!R || now < this.mute) return; const A = R.pax.filter(p => p.s === 'seat'); if (!A.length) return; this.mute = now + every; this.say(pick(A).b, pick(L)); }
  private announce(R: Shift, k: number) {
    const name = R.S[k].stop.name;
    if (R.crew?.alive) R.crew.announce(name, k === this.n || this.closing, R.pax.some(p => p.s === 'seat' && p.to <= k));
    else if (!this.g.dialog.now) this.g.hud.speech('Bus', T(`Próximo paradero: ${name}.`, `Next stop: ${name}.`), 2.6);
  }

  // ------------------------------------------------------------ every frame
  private tick(R: Shift, dt: number) {
    if (R.over || dt <= 0) return; const g = this.g, car = R.car, sp = Math.abs(car.speed ?? 0); this.aboard = this.count(R); this.waiting = 0; for (const p of R.pax) { p.t += dt; if ((p.s === 'wait' || p.s === 'queue') && p.k === this.k) this.waiting++; if (p.s !== 'gone' && (p.b.a.removed || p.b.a.alive === false)) p.s = 'gone'; }
    if (this.state === 'drive' || this.state === 'stopped') { R.C.step(dt); this.mood = clamp(this.mood - R.C.take() * .5, 0, 1); if (R.C.good > 6) { R.C.good = 3; this.mood = Math.min(1, this.mood + .02); } const pol = g.ctx.police?.level ?? 0; if (pol) this.mood = Math.max(0, this.mood - dt * .012 * pol); this.moodSum += this.mood * dt; this.moodT += dt; }
    if (this.state === 'drive' && this.k > 0) { const B = R.S[this.k], d = d2(car.pos, B.at); this.left -= dt; g.hud.timer({ t: Math.max(0, this.left), total: this.path ? this.path.len / 6 + 24 : 60, ...T('Horario', 'Timetable') }); if (this.path) { const q = this.path.near(car.pos as any, this.hint, 120); this.hint = q.d < 40 ? q.s : -1; this.dist = q.d < 60 ? Math.max(d, this.path.len - q.s) : d * 1.25; } else this.dist = d * 1.25; if (d < 150) this.crowd(R, this.k); this.lo = Math.min(this.lo, d); if (this.lo < 32 && d > this.lo + 48 && !(this.k === this.n || this.closing)) this.skip = true; if (!R.crew && d < 34 && sp < 9) this.rise(R, this.k); if (d < 60) for (const p of R.pax) if (p.s === 'wait' && p.k === this.k && !p.look) { p.look = true; p.b.gaze(car); } }
    R.crew?.tick(dt, this.open);
    if (this.state === 'boarding' && this.open) this.queue(R, dt);
  }
  /** On a single-door micro the driver waits for the cobrador's signal,
   * including the time the door takes to close. */
  fixed(dt: number) {
    const R = this.R, v = R?.car;
    if (!R || !v || (!this.open && !R.crew) || this.state !== 'boarding' || this.g.ctx.player?.vehicle !== v) { this.gas = 0; return; }
    const c = v.ctrl;
    this.gas = c.throttle > .5 || R.crew && this.g.ctx.input.held('fwd') ? this.gas + dt : 0;
    if (this.gas > .4 && !R.crew) return;
    if (this.gas > .4 && this.open) R.crew?.hold();
    c.throttle = 0; c.brake = 1; c.handbrake = 1;
  }
  private queue(R: Shift, dt: number) {
    this.gap -= dt;
    const v = R.car, crew = R.crew, y = v.yaw ?? 0;
    const off = R.F.in === R.F.out && R.pax.some(p => p.s === 'up');
    const d = crew ? crew.entry.v.toWorld([], -v.spec.dims[0] / 2 - .43, 0, crew.lane) : v.doorPos(R.F.in, [0, 0, 0]);
    let i = 0;
    for (const p of R.pax) {
      if (p.s !== 'queue') continue;
      const n = i++, slot = n * 2 + (off ? 1 : 0);
      const q = crew ? ahead(d, y, -.8 * n - (off ? 1.05 : 0), n || off ? .58 : 0) : ahead(d, y, -.75 * n, n || off ? .75 : .1);
      q[1] = floorAt(this.g.ctx, q[0], q[2], d[1] + .4);
      if (p.slot !== slot) {
        p.slot = slot; p.t = 0;
        void p.b.goTo(q, { straight: true, speed: 1.45, stop: crew && !n && !off ? .12 : .3, yaw: y + RIGHT });
      }
      if (n || off || this.gap > 0) continue;
      if (crew) {
        crew.invite(R.S);
        if (!crew.doorOpen) continue;
        // Leave a clear landing behind the preceding passenger, even if
        // another rider has paused on the steps or is turning into a seat.
        if (!crew.busy && R.pax.some(o => o.s === 'in' && d2(o.b.pos, q) < 1.05)) continue;
      }
      const near = d2(p.b.pos, q);
      if (crew?.busy || near < (crew ? .28 : .75) || near < 1.7 && p.t > (crew ? 3.5 : 1.6) || p.t > 6) {
        if (near >= (crew ? .5 : 1.7)) p.b.put(q, y + RIGHT);
        if (crew && this.free_(R).length && !crew.collect(p.b, dt)) continue;
        this.gap = crew ? .52 : .95;
        this.enter(R, p);
        return;
      }
    }
  }

  // ------------------------------------------------------------ afterwards
  /** the doors open as soon as the bus stands, everybody who is still on board walks out */
  private leave(R: Shift, p: Pax, wait: number) { p.s = 'up'; this.exit(R, p, wait, () => !R.car.removed && (R.crew ? !!R.emptying && R.crew.canExit : Math.abs(R.car.speed ?? 0) < .7), ok => { p.s = 'gone'; if (ok) this.give(p.b); }); }
  private farewell(R: Shift) {
    if (R.over) return;
    R.over = true; R.C.end(); this.open = false; this.seen = 0;
    if (this.R === R) this.R = null;
    const g = this.g, v = R.car, crew = R.crew;
    crew?.finish();
    for (const p of R.pax) if (p.s === 'wait' || p.s === 'queue') this.free(p);
    let n = 0;
    for (const p of R.pax) if (p.s === 'seat') this.leave(R, p, n++ * .7);
    // A removed vehicle or a jammed entry must not leave an aisle reservation,
    // a script-owned actor or a watcher behind. The ordinary path walks out.
    const drop = () => {
      const aisle: Aisle | undefined = g.ctx.traffic?.aisle;
      if (aisle) for (let i = aisle.list.length - 1; i >= 0; i--) {
        const w = aisle.list[i];
        if (w.v !== v || w.h !== crew?.body.a && !R.pax.some(p => p.b.a === w.h)) continue;
        if (v.seats[w.i] === w.h) v.seats[w.i] = null;
        if (w.h.gait) w.h.gait.crouch = w.h.gait.speed = 0;
        aisle.list.splice(i, 1);
      }
      for (const p of R.pax) if (p.s !== 'gone') { p.s = 'gone'; p.b.puppet = false; g.cast.drop(p.b); }
      if (crew) { crew.entry.detach(); g.cast.drop(crew.body); }
    };
    if (!g.started || v.removed) { drop(); return; }
    if (!crew && !R.pax.some(p => p.s !== 'gone')) return;
    void g.spawnFlow('bus empties', async f => {
      let left = false;
      if (crew) f.every(dt => { crew.tick(dt, false); });
      f.defer(() => {
        if (!left) drop();
        if (!v.removed) { v.openDoor?.(R.F.in, false); if (R.F.out !== R.F.in) v.openDoor?.(R.F.out, false); }
      });
      await f.until(() => v.removed || Math.abs(v.speed ?? 0) < .55, 'stands');
      if (v.removed) return;
      v.openDoor?.(R.F.in, true);
      if (R.F.out !== R.F.in) v.openDoor?.(R.F.out, true);
      R.emptying = true;
      let t = 0;
      if (crew) {
        await f.until(() => v.removed || crew.canExit || (t += g.ctx.time.dt) > 4, 'door');
        if (v.removed || !crew.canExit) return;
      }
      t = 0;
      await f.until(() => { t += g.ctx.time.dt; return v.removed || t > 38 || !R.pax.some(p => p.s === 'in' || p.s === 'up'); }, 'empty');
      if (crew?.alive && crew.canExit && t <= 38) {
        if (!v.removed && await crew.alight(f, g.ctx.traffic.aisle)) {
          this.give(crew.body);
          left = true;
        }
      }
      await f.sleep(.6);
    });
  }
}
const DOOR_FAILED = T('La puerta está malograda. No se puede seguir.', 'The door is damaged. Service has to stop.');
const BACK = T('Vuelve al bus, que hay gente adentro', 'Get back to the bus, there are people inside');

/** the job as an activity: it can be started at any stop of the eight lines, the busiest ones show a kite */
export const buses = (J: BusShift): ActDef => ({
  id: 'bus', kind: 'bus', icon: 'bus', title: T('Chofer de ruta', 'Bus driver'), desc: T('Elige una ruta de verdad, para en cada paradero y lleva a la gente a tiempo. Una caja llena depende de un freno suave.', 'Choose a real route, call at every stop and get people there on time. A full till depends on a gentle brake.'), label: T('Manejar esta ruta', 'Drive this route'), r: 1.7, total: 8,
  spots: g => { const N: any = g.ctx.nav; if (!N?.lines?.length) return []; const seen = new Map<number, { s: BusStop; n: number }>(); for (const L of J.all()) for (const s of J.stops(L)) { const o = seen.get(s.id); if (o) o.n++; else seen.set(s.id, { s, n: 1 }); } const A = [...seen.values()].sort((a, b) => b.n - a.n), hub: BusStop[] = []; for (const q of A) if (hub.length < 6 && hub.every(h => d2(h.pos, q.s.pos) > 480)) hub.push(q.s); return A.map(({ s }) => { const p = ahead(s.pos, s.yaw, -.5, 0); return { id: String(s.id), pos: [p[0], floorAt(g.ctx, p[0], p[2], s.pos[1] + .5), p[2]] as P3, yaw: s.yaw, mark: hub.includes(s) }; }); },
  run: (s, at) => J.run(s, at), done: () => Math.min(8, Object.values(J.book.lines).filter(l => l.n > 0).length), best: () => J.book.shifts ? T(`${J.rating.toFixed(1)} de puntaje, ${J.book.served} pasajeros`, `${J.rating.toFixed(1)} rating, ${J.book.served} passengers`) : undefined,
});
