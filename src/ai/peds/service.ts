// Public face of the people system: ctx.peds. Contract and examples: docs/runtime/peds.md
import type { Actor, Entity } from '../../core/types'; import type { Peds } from './hub'; import type { Agent } from './agent'; import type { PersonCard, L10 } from './person'; import type { Order } from './orders'; import { Gathering, type GatherOpt } from './gather'; import { LV } from './react'; import { A } from './jobs'; import { PK, placeX, placeZ, pkind } from './city'; import { Rng, hash32 } from '../../core/rng'; import { outfit } from './outfit';
import { type Pair, gendered, line, JOB, FAMILY, ALONE, PET, GOSSIP, FOOTBALL, WEATHER } from './lines';
type P3 = ArrayLike<number>;
export interface SpawnOpt { person?: number; name?: string; title?: string; role?: string; sex?: 'm' | 'f'; age?: 'young' | 'adult' | 'old' | [number, number]; seed?: number; model?: string; palette?: any; yaw?: number; brain?: string; do?: Order; bare?: boolean }
export interface KnownPerson { id: number; name: string; first: string; sex: 'm' | 'f'; age: number; job: L10; bio: L10; home: { address: string } | null; pet: L10 | null; met: number; last: number; mood: number; notes: L10[]; talks: number }
export interface Passenger { person: number; card: PersonCard; pos: number[]; actor: Actor | null; dest: { name: L10; pos: number[]; street: string }; note: L10; lines: L10[]; tip: number; /** the person goes on alone from where the body stands */ release(): void }
// Taxi dialogue is returned directly to scripts, bypassing Peds.say.
export function passengerText([es, en]: Pair, speaker: 'm' | 'f', driver: 'm' | 'f', fields: Record<string, L10 | string> = {}): L10 {
  for (const [key, value] of Object.entries(fields)) {
    es = es.replaceAll('{'+key+'}', typeof value === 'string' ? value : value.es);
    en = en.replaceAll('{'+key+'}', typeof value === 'string' ? value : value.en);
  }
  return { es: gendered(es, speaker, driver), en: gendered(en, speaker, driver) };
}
const l = (p: Pair): L10 => ({ es: p[0], en: p[1] }), BAND: Record<string, [number, number]> = { young: [18, 29], adult: [26, 55], old: [62, 84] };
/** why somebody takes a taxi, by what waits at the other end */
const WHY: Record<number, Pair[]> = {
  [A.work]: [['Llega tarde al trabajo. Por tercera vez esta semana.', 'Late for work. Third time this week.'], ['Tiene reunión en diez minutos y cara de veinte.', 'Meeting in ten minutes, looks like twenty.']], [A.home]: [['Quiere llegar a casa antes que el sueño.', 'Wants to get home before sleep does.'], ['Va a su casa. Cargó bolsas toda la tarde.', 'Going home after carrying bags all afternoon.']], [A.errand]: [['Tiene un trámite y tres fotocopias.', 'Has an errand and three photocopies.'], ['Va a reclamar un recibo. Lleva argumentos.', 'Off to dispute a bill. Brings arguments.']], [A.shop]: [['Va de compras con una lista muy corta y poca fe.', 'Off shopping with a very short list and little faith.']], [A.eat]: [['Lo esperan para comer. Pidieron sin él.', 'Expected for a meal. They ordered already.'], ['Va a comer algo que le prometió al doctor no comer.', 'Off to eat something the doctor forbade.']], [A.coffee]: [['Tiene una cita para un café. Practica la sonrisa.', 'Has a coffee date. Practising the smile.']], [A.bar]: [['Va a celebrar algo que todavía no sabe qué es.', "Off to celebrate, doesn't know what yet."]],
  [A.visit]: [['Va a visitar a la familia. Lleva torta.', 'Visiting family. Brings cake.'], ['Visita a un amigo que se mudó sin avisar.', 'Visiting a friend who moved without telling.']], [A.study]: [['Tiene examen. Repasa en voz alta.', 'Has an exam. Revising out loud.']], [A.church]: [['Va a misa y llega para el final.', 'Going to mass, arriving for the end.']], [A.gym]: [['Va al gimnasio en taxi. Sin comentarios.', 'Taking a cab to the gym. No comment.']], [A.beach]: [['Va a la playa con sombrilla. Ojo con el techo.', 'Beach, with a parasol. Mind the roof.']], [A.cinema]: [['La película empezó hace cinco minutos.', 'The film started five minutes ago.']] };
const ANYWHY: Pair[] = [['Viaje corto, historia larga.', 'Short ride, long story.'], ['Pidió «alguien que no corra». Suerte.', 'Asked for “someone who doesn’t speed”. Good luck.'], ['Lleva una planta. Va en su propio asiento.', 'Carries a plant. It gets its own seat.'], ['Paga en sencillo. Mucho sencillo.', 'Pays in coins. A lot of coins.']];
const CR = { n: 0, moving: 0, sitting: 0, panic: 0, talking: 0 };
export class PedService {
  readonly faces: Map<number, string>; private tmp: Agent[] = []; private one: Agent[] = []; private rides = new WeakMap<object, number>(); constructor(readonly hub: Peds) { this.faces = hub.bodies.faces; }
  get all(): Set<Actor> { return this.hub.bodies.all; } get density() { return this.hub.density; } set density(v: number) { this.hub.density = Math.max(0, Math.min(3, +v || 0)); } get life() { return this.hub.life; } get agents(): Agent[] { return this.hub.sim.all; } get ready() { return this.hub.life.ready; }
  start() { this.hub.ctx.events.on('busStop' as any, (e: any) => this.busStop(e)); }
  // ================================================================ who is there
  near(x: number, z: number, r: number, out: Agent[]) { return this.hub.sim.near(x, z, r, out); }
  of(h: Entity | null | undefined): PersonCard | null { if (!h) return null; const a = this.hub.byActor.get(h); if (a) return a.card; const p = (h as any).person; return p && this.hub.ready ? this.hub.life.card(p) : null; }
  card(person: number): PersonCard { return this.hub.life.card(person); } agentOf(h: Entity): Agent | null { return this.hub.byActor.get(h) ?? null; }
  /** the bustle around a point, for ambience and music */
  crowd(p: P3, r: number) { const P = this.hub, L = this.tmp, z = p[p.length > 2 ? 2 : 1]; P.sim.near(p[0], z, r, L); const C = CR; C.n = 0; C.moving = C.sitting = C.panic = C.talking = 0; for (const a of L) { if (a.hid) continue; C.n++; if (a.sitting) C.sitting++; else if (a.vx * a.vx + a.vz * a.vz > .04) C.moving++; if (a.react >= LV.flee) C.panic++; if (a.speakUntil > P.now || a.group && a.group.turn === a.id && a.group.until > P.now && a.group.list.length > 1) C.talking++; } if (C.n) C.panic /= C.n; return C; }
  /** metres from A to the first person who stands in the strip A→B or is about to step into it */
  hazard(ax: number, az: number, bx: number, bz: number, half: number): number { const G = this.hub.sim.grid, dx = bx - ax, dz = bz - az, L = Math.hypot(dx, dz) || .01, ux = dx / L, uz = dz / L, W = half + 2.4; let best = Infinity; for (let s = 1.5; s < L + 1.5; s += 3) { if (s - 3.5 > best) break; G.near(ax + ux * s, az + uz * s, W, a => { if (a.dead || a.inside) return; const px = a.x - ax, pz = a.z - az, f = px * ux + pz * uz; if (f < -.4 || f > L + .4 || f > best) return; const o = -px * uz + pz * ux, v = -a.vx * uz + a.vz * ux, R = half + a.r; if (Math.abs(o) < R || o * v < 0 && Math.abs(o) - Math.abs(v) * 1.2 < R) best = Math.max(0, f); }); } const Z: any = this.hub.ctx.animals; return Z?.hazard ? Math.min(best, Z.hazard(ax, az, bx, bz, half)) : best; }
  /** residents the player has dealt with (phone app "Gente"). Times are minutes of the game clock */
  known(): KnownPerson[] { const P = this.hub; if (!P.ready) return []; const now = P.life.now().abs, clock = (P.ctx.game as any)?.clock?.minutes ?? now; return P.memo.known().map(({ p, m }) => { const c = P.life.card(p); return { id: p, name: c.name, first: c.first, sex: c.sex, age: c.age, job: c.job, bio: c.bio, home: c.home ? { address: c.home.text } : null, pet: c.pet, met: clock - (now - m.met), last: clock - (now - m.last), mood: m.mood, notes: P.memo.notes(m), talks: m.talks }; }); }
  remember(person: number, what: string, weight = 1) { this.hub.memo.add(person, what, weight); }
  // ================================================================ bodies for scripts
  /** an extra: a real resident of the neighbourhood unless model or name are given */
  spawnAt(p: P3, o: SpawnOpt = {}): Actor | null {
    const P = this.hub, S: any = P.ctx.actors, brain = o.brain ?? 'game', b = typeof o.age === 'string' ? BAND[o.age] : o.age; let h: any = null; if (P.ready && !o.model) { const a = P.extra(p, { person: o.person, sex: o.sex, age: b, yaw: o.yaw, seed: o.seed, bare: o.bare || !!o.role }); if (a) { if (o.role) { a.role0 = o.role; a.av = null; } if (o.palette) a.palette = o.palette; if (o.title ?? o.name) a.title = o.title ?? o.name ?? null; a.keep = true; if (P.embody(a)) h = a.actor; else P.remove(a); } }
    if (!h && S?.spawnHuman) { const y = p[1]; h = S.spawnHuman({ pos: [p[0], y, p[2]], yaw: o.yaw ?? 0, seed: o.seed ?? P.rng.int(1, 1e9), role: o.role, sex: o.sex, age: typeof o.age === 'string' ? o.age : undefined, model: o.model, palette: o.palette, name: o.name }); if (h && o.person) h.person = o.person; } if (!h) return null; if (o.name) h.name = o.name; if (o.title) h.title = o.title; h.brain = brain; if (o.do) void this.order(h, o.do); return h; }
  release(h: Actor) { const P = this.hub; if (!h || h.removed || h.alive === false) return; const a = P.byActor.get(h); if (a) a.keep = false; h.brain = 'peds'; if (!a) P.adopt(h); }
  remove(h: Actor) { const P = this.hub, a = h ? P.byActor.get(h) : null; if (a && !a.dead) { if (h.brain === 'peds' && P.seen(a.x, a.y, a.z) && a.dist < 160) { a.keep = false; P.fade(a); } else P.remove(a); } else if (h && !h.removed) P.ctx.actors?.remove(h); }
  order(h: Actor, o: Order): Promise<boolean> { try { return this.hub.orders.give(h, o); } catch (e) { console.error('[peds] order', e); return Promise.resolve(false); } }
  talk(h: Actor) { const a = this.hub.byActor.get(h) ?? this.hub.orders.agent(h); if (a) void this.hub.talk.open(a); }
  phone(h: Actor, seconds: number): Promise<boolean> { return this.hub.orders.call(h, seconds); }
  // ================================================================ moods of the street
  panic(p: P3, r: number, source?: Entity | null) { this.hub.react.panic(p, r, source); }
  /** people come together: see GatherOpt. `actors` fills up while they arrive */
  gather(o: GatherOpt): { actors: Actor[]; stop(): void; over: boolean } { const P = this.hub, G = new Gathering(P, o); P.react.gatherings.push(G); return { actors: G.actors, stop: () => G.stop(), get over() { return G.over; } }; }
  // ================================================================ under a roof
  /** who serves in this shop (index in the shops of the building record; without it: anybody of the staff). Null = nobody there or storey not loaded */
  staffOf(bldg: string, shop?: number): Actor | null { return this.hub.indoor.staffOf(bldg, shop); }
  /** no residents, staff or customers of mine in this building, storey or unit until the returned function is called */
  reserve(bldg: string, level?: number, unit?: number): () => void { return this.hub.indoor.reserve(bldg, level, unit); }
  /** nobody walks through here */
  block(o: { x: number; z: number; r: number }): { remove(): void } { return this.hub.zones.add(o); }
  // ================================================================ buses and taxis
  waiting(stop: { pos: P3 } | P3, r = 16): number { return this.queue(stop, r).length; }
  private queue(stop: any, r: number): Agent[] { const p = stop.pos ?? stop, x = p[0], z = p[p.length > 2 ? 2 : 1], o = this.one; o.length = 0; for (const a of this.hub.sim.all) if (a.waiting && !a.dead && !a.react && !a.leaving && (a.x - x) ** 2 + (a.z - z) ** 2 < r * r) o.push(a); return o; }
  /** those who wait at the kerb get in; returns how many */
  board(v: any, door: P3, max = 8): number { const P = this.hub; if (v && typeof v === 'object') this.rides.set(v, P.now); const L = this.queue(door, 17).slice().sort((a, b) => Math.hypot(a.x - door[0], a.z - door[2]) - Math.hypot(b.x - door[0], b.z - door[2])), n = Math.min(max, L.length); for (let i = 0; i < n; i++) P.orders.board(L[i], door, .3 + i * .85); return n; }
  /** Somebody walking within r metres of (x, z) who would take a ride from here. `spot` says where at the kerb this person
   * would stand, or null. The nearest one goes there and waves for `secs` seconds; returns that place */
  wave(x: number, z: number, r: number, spot: (x: number, z: number) => { x: number; z: number; yaw: number } | null, secs = 24): { x: number; z: number; yaw: number } | null {
    const P = this.hub, L = this.close; if (!P.ready) return null; P.sim.near(x, z, r, L);
    let best: Agent | null = null, at: { x: number; z: number; yaw: number } | null = null, far = 1e9;
    for (const a of L) {
      if (a.role !== 'walker' || a.group || a.inside || a.busy || a.react || a.talking || a.leaving || a.dead || a.taken || a.keep || a.held || a.detour || a.waiting || a.queue || a.mode !== 1 || a.haste > 1.25 || !a.path || a.done || a.atKerb || !a.mobile || a.path.cross.some(c => a.ps > c.s0 - 2.5 && a.ps < c.s1 + .3)) continue;
      if (a.actor && (a.actor.brain !== 'peds' || a.actor.seat) || !P.react.may(a)) continue;
      const q = spot(a.x, a.z); if (!q || Math.abs(P.y(q.x, q.z, a.y) - a.y) > .5) continue;
      const d = Math.hypot(q.x - a.x, q.z - a.z); if (d < far) { far = d; best = a; at = q; }
    }
    if (best && at) P.orders.wave(best, at.x, at.z, at.yaw, secs);
    return at;
  }
  private readonly close: Agent[] = [];
  alight(door: P3, n: number, yaw = 0, v?: any): number { const P = this.hub; if (v && typeof v === 'object') this.rides.set(v, P.now); if (Math.hypot(door[0] - P.cam[0], door[2] - P.cam[2]) > 150) return 0; for (let i = 0; i < n; i++) P.orders.alight(door, yaw, .2 + i * .95); return n; }
  /** a bus stands at a stop and its driver did not ask for passengers himself */
  private busStop(e: any) { const v = e.v, P = this.hub; if (!v?.pos) return; P.react.later(() => { if (v.removed || P.now - (this.rides.get(v) ?? -99) < 9 || Math.hypot(v.vel?.[0] ?? 0, v.vel?.[2] ?? 0) > .6) return; const y = v.yaw ?? 0, s = Math.sin(y), c = Math.cos(y), D = v.spec, L = (D?.length ?? D?.size?.[2] ?? 8) / 2, W = (D?.width ?? D?.size?.[0] ?? 2.3) / 2 + .45, f = L * .55, dx = v.pos[0] + s * f - c * W, dz = v.pos[2] + c * f + s * W, door = [dx, P.y(dx, dz, v.pos[1]), dz]; if (Math.hypot(dx - P.cam[0], dz - P.cam[2]) > 140) return; const n = P.rng.int(0, 3); this.alight(door, n, Math.atan2(-c, s), v); P.react.later(() => { if (!v.removed) this.board(v, door, 6); }, n * .9 + .4); }, 1.1); }
  /** somebody near p who really wants to go somewhere farther away */
  passenger(p: P3, r = 150): Promise<Passenger | null> {
    const P = this.hub, L = P.life; if (!P.ready) return Promise.resolve(null); const T = L.now(), c = L.c, rg = P.rng, far = (q: number) => Math.hypot(placeX(c, q) - p[0], placeZ(c, q) - p[2]); const goal = (id: number): { at: number; act: number } | null => { const D = L.planOf(id, T.day); for (let i = 0; i < D.n; i++) if (D.t1[i] > T.m && D.at[i] && pkind(D.at[i]) !== PK.stop) { const d = far(D.at[i]); if (d > 480 && d < 5200) return { at: D.at[i], act: D.act[i] }; } return null; };
    let a: Agent | null = null, id = 0, g: { at: number; act: number } | null = null; const N: Agent[] = []; P.sim.near(p[0], p[2], r, N); N.sort((x, y) => Math.hypot(x.x - p[0], x.z - p[2]) - Math.hypot(y.x - p[0], y.z - p[2])); for (const x of N) { if (x.group || x.busy || x.react || x.talking || x.role !== 'walker' && x.role !== 'guest' || x.mode !== 1 || !P.react.may(x)) continue; g = goal(x.person); if (g) { a = x; id = x.person; break; } }
    for (let t = 0; t < 60 && !g; t++) { const q = L.random({ pos: p, r: 260, seed: hash32(rg.int(1, 1e9), t) }); if (!q || L.live.has(q)) continue; g = goal(q); if (g) id = q; } if (!g) return Promise.resolve(null);
    const C = L.card(id), R = new Rng(hash32(C.look.seed, T.day, 7)), x = placeX(c, g.at), z = placeZ(c, g.at), e = P.g?.nearest(x, z, 60), F: any = { rng: R, card: C, person: id }, say: L10[] = [];
    const driver = P.ctx.player?.who === 'teo' ? 'm' : 'f';
    const put = (q: Pair, fields?: Record<string, L10 | string>) => say.push(passengerText(q, C.sex, driver, fields));
    put(line(P, JOB[C.jobId] ?? JOB.office, F), { first: C.first }); if (C.family.length) { const f = R.pick(C.family); put(line(P, FAMILY, F), { n: L.card(f.id).first, rel: f.rel }); } else put(line(P, ALONE, F)); if (C.pet) put(line(P, PET, F), { pet: C.pet }); put(line(P, WEATHER[P.garua > .05 ? 'rain' : P.night > .5 ? 'night' : 'cloud'], F)); put(line(P, R.bool(.5) ? GOSSIP : FOOTBALL, F)); const home = g.act === A.home, tip = Math.max(0, Math.round((C.wealth * 6 + C.temper.kind * 4 - 2.5) * (home ? 1 : .8)));
    if (a) { const h = a; P.embody(h); h.keep = true; if (h.held) h.held.free(h); void P.orders.give(h.actor!, { stand: true, secs: 150 }); h.place = g.at; h.arrived = false; } const st = (P.ctx.nav as any)?.streetAt?.([x, 0, z]) ?? ''; const me = a; return Promise.resolve({ person: id, card: C, pos: a ? [a.x, a.y, a.z] : [p[0], p[1], p[2]], actor: a?.actor ?? null, dest: { name: L.people.place(g.at), pos: [x, e ? e.y : p[1], z], street: st }, note: l(R.pick(WHY[g.act] ?? ANYWHY)), lines: say, tip, release: () => { if (me && !me.dead) { me.keep = false; me.place = g!.at; me.arrived = false; if (me.actor) this.release(me.actor); } } }); }
  // ================================================================ savegame
  save() { const P = this.hub, m = P.memo.save(), f: [number, string][] = []; for (const q of m) { const v = P.bodies.faces.get(q[0] as number); if (v) f.push([q[0] as number, v]); } return { v: 1, memo: m, dead: [...P.life.dead], faces: f, density: P.density }; }
  load(d: any) { const P = this.hub; P.memo.load(d?.memo); P.life.dead.clear(); for (const p of d?.dead ?? []) P.life.dead.add(p); for (const [p, n] of d?.faces ?? []) P.bodies.faces.set(p, n); if (d?.density !== undefined) this.density = d.density; P.react.calmDown(); P.stage.reset(); }
  /** again as on the first day */ reset() { this.load(null); }
  stats() { const P = this.hub, S = P.stage; let sit = 0, move = 0; for (const a of P.sim.all) { if (a.sitting) sit++; if (a.moving) move++; } return { agents: P.sim.all.length, ...S.num, want: S.want, inside: S.stats.inside, floor: +S.stats.floor.toFixed(0), actors: P.bodies.all.size, slots: P.crowd.slots.size, sit, move, scans: S.stats.scans, scanMs: +S.stats.scanMs.toFixed(0), refused: S.stats.refused, baked: P.crowd.stats.baked, gear: P.gear.stats.items, talk: P.talk.stats, react: P.react.stats, orders: P.orders.stats, cpu: Object.fromEntries(Object.entries(P.cpu).map(([k, v]) => [k, +v.toFixed(2)])) }; }
}
void outfit;
