// What drivers do besides driving in line: lamps, people on the road, courtesy at crossings, horns, sirens, passing what stands in the way, two-wheelers between the lanes, short stops at the kerb.
// Hook of the simulation: tick(a, dt) runs after every decision of an agent and may lower `want` or change the sideways line.
import { LF, RC } from '../nav/graph'; import { hash01 } from '../../core/rng'; import { Agent, Mode, Why, type Body } from './agent'; import { timeTo, type Sim } from './sim'; import { PS, PPX, PPZ } from './walkers'; import { bark } from './voice'; import type { Traffic } from './index';
const NC = new Int32Array(64), CL = new Float64Array(24), NEARP = new Int32Array(64), QA: Agent[] = [], EDGE = [0, 0], BOX = { s0: 0, s1: 0, l0: 0, l1: 0 };
interface Siren { x: number; z: number; tx: number; tz: number; v: number; a: Agent | null; ent: any }
export type HornKind = 'tap' | 'long' | 'angry';

export class Behave {
  /** 0 day … 1 night, rain, fog as drivers feel them */ dark = 0; private wetness = 0; private t = 0; private sirens: Siren[] = []; private hornT = 0; private bus = new Map<number, number[]>(); stat = { honks: 0, yields: 0, passes: 0, filters: 0, stops: 0, near: 0, swerves: 0, /** turned round at a closed street */ back: 0, potholeSteers: 0, potholeSlows: 0 };
  constructor(readonly T: Traffic) { }
  private get S(): Sim { return this.T.sim; }
  // ================================================================= slow things
  update(dt: number) {
    if ((this.t -= dt) > 0) return; this.t = .5; const S = this.S, E: any = this.T.ctx.env, st = E?.state ?? {}; this.wetness = st.wet ?? 0; this.dark = Math.max(st.lamps ?? 0, st.night ?? 0, (st.fogDensity ?? 0) > .012 ? .5 : 0, (st.rain ?? 0) > .15 ? .5 : 0);
    // who drives with a siren
    const L = this.sirens; L.length = 0; for (const a of S.agents) if (a.siren && a.mode !== Mode.dead) L.push({ x: a.x, z: a.z, tx: a.tx, tz: a.tz, v: a.v, a, ent: a.veh }); for (const v of this.T.bridge.others()) if (v.siren) { const sp = Math.hypot(v.vel[0], v.vel[2]); L.push({ x: v.pos[0], z: v.pos[2], tx: sp > 1 ? v.vel[0] / sp : Math.sin(v.yaw), tz: sp > 1 ? v.vel[2] / sp : Math.cos(v.yaw), v: sp, a: null, ent: v }); }
    /* whoever hears it drives with all his senses, however far away the viewer is */ for (const s of L) { const n = S.around(s.x + s.tx * 25, s.z + s.tz * 25, 75, QA); for (let i = 0; i < n; i++) { const b = QA[i]; b.closeT = S.time + 2.5; if (!b.near) S.detail(b, 0); } }
    for (const [r, q] of this.shuts) if (S.time > q.t) { this.shuts.delete(r); for (const h of q.H) h.remove(); }
    this.mutter(); // what stands on the lanes: drivers change over early
    const O = S.obst; O.clear(); const g = S.g; for (const a of S.agents) { if (!a.near || a.v > .3) continue; const lying = a.mode === Mode.dead || (a.mode === Mode.sim && a.still > 6 && a.shock) || a.mode === Mode.manoeuvre && !a.free; if (!lying && !(a.stopFor > 3 && a.stopWhy)) continue; this.mark(a.lane, a.S - a.segs[a.cur]?.o - a.L, a.S - a.segs[a.cur]?.o, a.mode === Mode.manoeuvre ? 9 : 24, a.body); } for (const b of this.bodies()) { const n = g.nearest(b.x, b.z, { r: 6, y: b.y }); if (n && Math.abs(n.lat) < g.w[n.l] / 2 + b.hw - .4) this.mark(n.l, n.s - b.hl, n.s + b.hl, 26, b); } }
  private mark(l: number, s0: number, s1: number, w: number, b: Body | null) { if (!(s0 === s0) || this.S.g.kind[l]) return; const O = this.S.obst, q = O.get(l); if (q) q.push({ s0, s1, w, b }); else O.set(l, [{ s0, s1, w, b }]); }
  private *bodies(): Iterable<Body> { for (const b of this.S.bodies) if (b && !b.a && b.hard && Math.abs(b.vx) + Math.abs(b.vz) < .4) yield b; }
  /** carriageway left and right of the centre of lane l */
  edges(l: number): number[] { const g = this.S.g, r = g.road[l]; let R = g.w[l] / 2, L = R; if (r >= 0) { for (let k = l + 1; k < g.r0[r] + g.rn[r]; k++) R += g.w[k]; for (let k = g.r0[r]; k < l; k++) L += g.w[k]; const o = g.opp[g.r0[r]]; if (o >= 0 && !this.S.narrow[l]) { const q = g.road[o]; if (q >= 0) for (let k = g.r0[q]; k < g.r0[q] + g.rn[q]; k++) L += g.w[k]; } } EDGE[0] = L; EDGE[1] = R; return EDGE; }

  // ================================================================= every decision
  tick(a: Agent, dt: number) {
    this.lamps(a); if (a.shock) { this.T.react?.tick(a); if (a.shock && !a.wild) return; } if (a.line) a.line.tick(a, dt); if (!a.near) { if (a.passB && a.S > a.passS) a.passB = null; if (a.stopAt < 1e8) this.standing(a, dt); return; }
    if (a.stopAt < 1e8) this.standing(a, dt); if (a.ajar && !a.line && !a.wild) { /* somebody gets in or out */ if (this.S.time - a.ajarT < 15) { a.want = Math.min(a.want, a.v > .4 ? -3.5 : -1); a.why = Why.stop; a.waited = 0; } else a.ajar = 0; } this.persons(a, dt); this.yields(a); if (this.S.closed.size || a.still > 24 || a.jam || a.lead?.jam) this.back(a); if (this.sirens.length && !a.siren) this.makeWay(a); if (a.siren || a.wild) { if (a.siren && a.still > 1.5) this.push(a); this.rush(a); } else { if (a.kind.two && a.kind.role !== 'police') this.filter(a); this.around(a); this.potholes(a); } this.horns(a, dt); if ((a.beat & 15) === 0) this.casual(a); }

  // ---------------------------------------------------------------- voices
  /** through the open window: drivers who are stuck next to the listener, and those who have just been honked at */
  private talkT = 4; private mutter() { const T = this.T; if ((this.talkT -= .5) > 0) return; this.talkT = 1.5; for (const a of T.bridge.real) { if (a.dist > 20 || a.v > .4 || a.kind.two || a.shock || a.stopWhy || a.mode !== Mode.drive) continue; const long = a.still > 24 && a.why !== Why.signal; if (!long && a.still < 55 || a.rng.next() > (long ? .16 : .05)) continue; const h = T.people.driver(a); if (h && bark(T.ctx, h, 'driver_jam')) { this.talkT = 9 + a.rng.next() * 14; return; } } }

  // ---------------------------------------------------------------- lamps
  private lamps(a: Agent) { if (a.mode === Mode.dead) return; const two = a.kind.two, tun = (this.S.g.flags[a.lane] & LF.tunnel) !== 0; if (a.kind.role === 'moto' || a.kind.role === 'courier') { a.lights = 1; return; } const on = tun || this.dark > .12 + a.taste * .3; a.lights = !on ? 0 : !two && this.dark > .8 && a.T.polite < .12 ? 2 : 1; }

  // ---------------------------------------------------------------- people in the way
  // A few impatient drivers fail to give way. The lane, signal,
  // obstacle and junction reservations still apply, including on the coast.
  private impatient(a: Agent) {
    return !a.line && !a.task && !a.backing && !a.siren && a.T.push > .8 &&
      (a.kind.id === 'van_rutero' ? a.vseed % 4 === 0 : a.kind.role === 'taxi' && a.vseed % 11 === 0);
  }
  /** looks along the own path for people who are on it, or will be when I arrive */
  private persons(a: Agent, dt: number) {
    const W = this.T.walkers; if (!W || !W.n) { a.seenT = 0; return; } const v = a.v, H = Math.min(46, v * v / 6 + v * 1.4 + 6), ahead = (a.backing?.reverse ? -1 : 1) * (H / 2 + a.hl);
    const n = W.near(a.cx + a.tx * ahead, a.cz + a.tz * ahead, H / 2 + a.hl + 5, NEARP); if (!n) { a.seenT = 0; return; } const m = W.path(a, H); if (m < 2) return; const E = this.edges(a.lane), eL = E[0], eR = E[1]; const S = this.S; let best = 1e9, who: any = null, wLat = 0, wV = 0, close = 1e9;
    for (let i = 0; i < n; i++) { const k = NEARP[i], x = W.x[k], z = W.z[k]; if (Math.abs(W.y[k] - a.y) > 3.2) continue; const ux = W.vx[k], uz = W.vz[k];
      let bd = 1e9, bs = 0, bl = 0, hx = 0, hz = 0; for (let j = 1; j < m; j++) { const ax = PPX[j - 1], az = PPZ[j - 1], ex = PPX[j] - ax, ez = PPZ[j] - az, L2 = ex * ex + ez * ez || 1e-6; let t = ((x - ax) * ex + (z - az) * ez) / L2; if (j > 1 && t < 0) t = 0; if (t > 1) t = 1; if (j === 1 && t < -.75) continue; const dx = x - ax - ex * t, dz = z - az - ez * t, d = dx * dx + dz * dz; if (d < bd) { bd = d; const q = 1 / Math.sqrt(L2); hx = ex * q; hz = ez * q; bs = PS[j - 1] + t * (PS[j] - PS[j - 1]) - a.S; bl = -dx * hz + dz * hx; } } if (bd > 100) continue;
      const lat = bl, ul = -ux * hz + uz * hx, ua = ux * hx + uz * hz, on = lat > -eL - .1 && lat < eR + .1, hw = a.hw + .42 + Math.min(.35, v * .03), gap = bs - .35; if (gap < -.6 && Math.abs(lat) > a.hw + .1) continue; if (gap < 9 && Math.abs(lat) - a.hw < close && v > 4.5) { close = Math.abs(lat) - a.hw; if (close < .75 && close > 0 && gap < 1.5) this.miss(a, W.ref[k], close); }
      let hit = Math.abs(lat) < hw; if (!hit) { if (Math.abs(ul) < .25) continue; const ta = Math.min(gap <= 0 ? 0 : timeTo(gap, v, 1, Math.max(a.v0, v)), on ? 3.2 : .75), tb = Math.min(gap <= 0 ? .4 : ta + (a.L + 1.2) / Math.max(2.5, v), on ? 5 : 1.1), l0 = lat + ul * ta, l1 = lat + ul * tb; hit = Math.min(l0, l1) < hw && Math.max(l0, l1) > -hw && (lat > 0 ? ul < 0 : ul > 0); /* somebody who has left my line again before I am there */ if (hit && Math.abs(l0) > hw && Math.sign(l0) !== Math.sign(lat)) hit = false; }
      if (hit && gap < best) { best = gap; who = W.ref[k]; wLat = lat; wV = Math.max(0, ua); } }
    if (!who) { a.seenT = 0; if (a.pedT > 0) a.pedT -= dt; return; } a.seenT += dt; a.pedT = 1.2;
    // a driver needs a moment, less when he is already watching out
    if (a.seenT < a.T.react * (this.impatient(a) ? 1.4 : .45) && v > 3 && best > 2) return; const r = wV > .8 ? S.follow(a, best, wV, 1.5) : S.stopIn(a, best - (v < 1 ? .9 : 1.25)); if (r < a.want) { a.want = r; a.why = Why.ped; a.block = who; if (r < -4.6 && v > 3) this.fright(a, who, best, wLat); }
  }
  /** full braking for somebody: angry horn, and round him when there is no other way */
  private fright(a: Agent, who: any, gap: number, lat: number) { if (a.T.honk > .12) this.honk(a, 'angry', 3); const v = a.v; if (v * v / 15 < gap - .3 || a.kn.length || a.side || v < 4) return; const E = this.edges(a.lane), dir = lat > 0 ? -1 : 1, d = dir * (a.hw + .62 - Math.abs(lat)); if (Math.abs(d) > 1.9 || (dir < 0 ? -d + a.hw > E[0] : d + a.hw > E[1])) return; if (!this.free(a, d, gap + a.L + 4)) return; const b = Math.max(3.5, gap * .8); a.shift(a.S, a.S + b, a.lat + d); a.kn.push(a.S + b + a.L + 4, a.S + b + a.L + 14, a.home); this.stat.swerves++; void who; }
  private miss(a: Agent, who: any, d: number) { if (this.S.time - a.hornT < 2 && a.hornKind === 'm') return; a.hornKind = 'm'; this.stat.near++; this.T.emit('closePass', { who, v: a.veh, agent: a, pos: [a.x, a.y, a.z], dist: d, speed: a.v }); }

  // ---------------------------------------------------------------- courtesy
  /** somebody at the kerb wants to cross in front of me */
  private yields(a: Agent) {
    const S = this.S, A = this.T.walkers?.asks; if (a.yieldS >= 0) { if (S.time > a.yieldT || a.S > a.yieldS + .8 || a.siren || a.yieldW && (a.yieldW.mode !== Mode.drive || a.yieldW.v > 2 && !a.yieldW.passB)) { a.yieldS = -1; a.yieldW = null; return; } const r = S.stopIn(a, a.yieldS - a.S); if (r < a.want) { a.want = r; a.why = Why.ped; } /* nobody there any more */ if (!a.yieldW && a.v < .3 && S.time > a.yieldT - 5.5 && a.pedT <= 0) { let any = false; for (const q of A!) if ((q.ax - a.x) ** 2 + (q.az - a.z) ** 2 < 400 || (q.bx - a.x) ** 2 + (q.bz - a.z) ** 2 < 400) { any = true; break; } if (!any) a.yieldS = -1; } return; }
    if (!A || !A.length || a.v < 1.2 || a.siren || a.wild || this.impatient(a) || a.kind.sc === 3 && a.v > 9) return; const v = a.v, need = v * v / 4.2 + v * .35 + 1; let m = 0; for (const q of A) { const mx = (q.ax + q.bx) / 2 - a.x, mz = (q.az + q.bz) / 2 - a.z, f = mx * a.tx + mz * a.tz; if (f < 2 || mx * mx + mz * mz > 2100) continue; const ma = Math.max(0, S.time - q.t0); const like = (q.marked ? .3 : .04) + a.T.polite * (q.marked ? .55 : .3) + Math.min(.3, ma * .025) - (a.kind.role === 'combi' || a.kind.role === 'taxi' ? .16 : 0); if (hash01(a.seed, 700 + Math.floor(q.t0)) > like) continue; if (!m) m = this.T.walkers.path(a, 46); const D = this.T.walkers.crossAt(a, m, q.ax, q.az, q.bx, q.bz); if (D < need || D > 46) continue; a.yieldS = a.S + D - 1.5; a.yieldT = S.time + D / Math.max(2, v) + 7.5; this.stat.yields++; return; } }

  // ---------------------------------------------------------------- no way through
  /** the street ahead is closed and there is no other way, or whatever lies there lets nobody through: stop before the junction, look round, turn back */
  private back(a: Agent) {
    const S = this.S; if (a.line || a.task || a.siren || a.wild || a.man || a.stopAt < 1e8 || a.mode !== Mode.drive) return; if (a.v > 1.5) { a.jam = false; return; } const c = a.claims[0], b: any = a.block, L = a.lead; let shut = !!c && c.go <= c.in && S.closed.size > 0 && !S.closed.has(a.lane) && S.closed.has(c.dst); if (shut) a.waited = 0;
    /* the word goes round in the queue */ if (!shut && L && a.gap < 9 && L.jam && L.v < .3) shut = true; if (!shut && a.still > 24 && (a.why === Why.obstacle || a.why === Why.body) && b && b.claims === undefined && (!b.a || b.a.mode === Mode.dead || b.a.mode === Mode.parked) && (b.ent?.wreck || a.still > 60) && a.still > 22 + a.T.patience) shut = true; a.jam = shut; if (shut && b && (a.why === Why.obstacle || a.why === Why.body) && b.ent?.wreck && a.still > 26) this.shut(a.lane);
    if (!shut || a.v > .2 || S.time < a.turnT || a.still < 2.5 + a.T.patience * .3) return; a.turnT = S.time + a.rng.range(3, 6); if (this.T.parker.turn(a)) { a.route = null; a.jam = false; this.stat.back++; } }

  /** word gets about: for a while nobody else drives into a street that is blocked by rubble or wrecks */
  private shut(l: number) { const g = this.S.g, r = g.road[l]; if (r < 0) return; const q = this.shuts.get(r); if (q) { q.t = this.S.time + 40; return; } const H: { remove(): void }[] = []; for (let k = g.r0[r]; k < g.r0[r] + g.rn[r]; k++) { const h = this.T.block?.({ lane: k }); if (h) H.push(h); } this.shuts.set(r, { t: this.S.time + 40, H }); } private shuts = new Map<number, { t: number; H: { remove(): void }[] }>();
  // ---------------------------------------------------------------- sirens
  /** A siren stuck in a queue: everybody down to the head of it knows why they have to move. */
  private push(a: Agent) {
    let x: Agent | null = a;
    for (let i = 0; i < 12 && x; i++) {
      const b: Agent | null = this.S.blocker(x) ?? x.lead;
      if (!b || b === a || b.v > 3 || b.siren || Math.hypot(b.x - a.x, b.z - a.z) > 90) return;
      b.pushT = this.S.time; x = b;
    }
  }
  /** Move aside for approaching ambulances and patrol cars on this road. */
  private makeWay(a: Agent) {
    if (a.wild || a.kind.role === 'police' && a.task) return;
    const S = this.S;
    let near: Siren | null = null, bd = 1e9, bf = 0, side = 0;
    for (const s of this.sirens) {
      if (s.a === a) continue;
      const dx = a.x - s.x, dz = a.z - s.z, f = dx * s.tx + dz * s.tz;
      if (f < -6 || f > 75) continue;
      // The Metropolitano and the expressway run below several bridges.
      // Allow for a grade between the two vehicles on the same approach.
      const y = s.a?.y ?? s.ent?.pos?.[1];
      if (y !== undefined && Math.abs(a.y - y) > 2.4 + Math.max(0, f) * .1) continue;
      const l = Math.abs(-dx * s.tz + dz * s.tx), same = a.tx * s.tx + a.tz * s.tz;
      if (l > 11 || (same < -.4 && l > 8) || Math.abs(same) < .35 && f > 30) continue;
      if (f < bd) { bd = f; near = s; bf = same; side = l; }
    }
    if (!near) { if (a.sirenT > 0 && S.time - a.sirenT > 2.2) { a.sirenT = -99; if (!a.passB && !a.pull && !a.filter && !a.kn.length && Math.abs(a.lat - a.home) > .05) a.shift(a.S + .3, a.S + 12, a.home); } return; }
    if (bf > .7 && side < 4.5 && bd < 45) a.pushT = S.time;
    if (a.sirenT < 0) { a.sirenT = S.time; const g = S.g, l = a.lane, r = g.road[l]; if (r >= 0 && !g.kind[l] && !a.side && !a.passB && !a.pull) { const n = g.rn[r], left = n > 1 && l === g.r0[r] && bf > 0, room = Math.max(0, g.w[l] / 2 - a.hw + (left ? .1 : .25)); a.filter = 0; a.shift(a.S + .2 + a.T.react * a.v, a.S + 8 + a.v * 1.6, left ? -room : room); a.ind = left ? -1 : 1; } } else a.sirenT = S.time;
    // Clear the junction and finish pulling aside before stopping. Drivers
    // in the way need forward motion to steer out of the siren's path.
    if (a.claims.length && a.S > a.claims[0].in + 1) return;
    const clear = side >= a.hw + (near.a?.hw ?? 1) + .3;
    const cap = bd < 28 && bf > 0 && clear ? 0 : bd < 45 ? 3.5 : 7;
    const r = cap === 0 ? S.stopIn(a, Math.max(.5, a.v * a.v / 5)) : a.v > cap ? -Math.min(2.4, (a.v - cap) * .8) : 9; if (r < a.want) { a.want = r; a.why = Why.stop; } }

  /** blue light, or somebody who does not care: through the gap between the cars, over the other side of the road when it is free */
  private rush(a: Agent) {
    const S = this.S, g = S.g, q = a.segs[a.cur], l = q.l; if (a.stopAt - a.S < 25) return; if (a.passB && (a.S > a.passS || S.time > a.passT)) { a.passB = null; a.passD = 0; } if (g.kind[l] || g.flags[l] & LF.ring) return;
    // A passing strip only extends to the end of this street. Return to
    // the turn's centre before a crossing driver can enter the same space.
    if (a.kind.role === 'ambulance' && !a.task && !a.side && q.b - a.S < 18 + a.v) {
      const goal = a.kn.length ? a.kn[a.kn.length - 1] : a.lat;
      if (Math.abs(goal - a.home) > .1) a.shift(a.S + .2, a.S + 10 + a.v, a.home);
      a.passB = null;
      return;
    }
    const L = a.lead, slow = L && a.gap < 16 + a.v * 2.2 && L.v < a.v0 * .75, near = slow || a.passB; if (!near) { if (!a.kn.length && Math.abs(a.lat - a.home) > .1) a.shift(a.S + .2, a.S + 10 + a.v, a.home); return; } if (S.time < a.keenT) return;
    a.keenT = S.time + .5; const c = this.corridor(a, l, 22 + a.v * 1.6); if (c !== c) return; const goal = a.kn.length ? a.kn[a.kn.length - 1] : a.lat; if (Math.abs(c - goal) > .2) a.shift(a.S + .05, a.S + Math.max(3.4, Math.sqrt(5 * a.kind.rmin * Math.abs(c - a.lat)), a.v * 1.1), c); a.passB = L?.body ?? a.passB ?? MAN; a.passS = a.S + 30; a.passT = S.time + 2.5; a.passD = 0; const cap = 7 + a.T.push * 5; if (a.v > cap && slow) a.want = Math.min(a.want, -(a.v - cap)); }
  /** centre of a free strip through the traffic ahead (H metres), as close as possible to where I am; NaN = there is none */
  private corridor(a: Agent, l: number, H: number): number {
    const S = this.S, g = S.g, r = g.road[l], s0 = a.S - a.segs[a.cur].o, E = this.edges(l), I = IV; let n = 0; const add = (x: number, w: number) => { if (n < 30) { I[n * 2] = x - w; I[n * 2 + 1] = x + w; n++; } }; let dm = 0; for (let m = l; m < g.r0[r] + g.rn[r]; m++) { if (m > l) dm += (g.w[m - 1] + g.w[m]) / 2; this.strip(a, m, g.across(l, s0, m), dm, H, add); } dm = 0; for (let m = l - 1; m >= g.r0[r]; m--) { dm -= (g.w[m + 1] + g.w[m]) / 2; this.strip(a, m, g.across(l, s0, m), dm, H, add); }
    let lo = dm - g.w[g.r0[r]] / 2; const hi = E[1]; const o = g.opp[g.r0[r]]; if (o >= 0 && !S.narrow[l]) { const O = S.occ[o], so = g.len[o] - g.across(l, s0, o), c = lo - g.w[o] / 2; let far = true; if (O) for (const e of O) { const b = e.a, d = so - (b.S - e.o); if (d < -b.L - 2 || d > H + b.v * 3.4 + 8) continue; add(c - b.lat, b.hw + (b.v > 3 ? .5 : .2)); far = false; } void far; lo -= g.w[o] - .2; }
    // walk through the gaps between the occupied strips from left to right
    for (let i = 1; i < n; i++) for (let k = i; k > 0 && I[k * 2] < I[k * 2 - 2]; k--) { const x = I[k * 2], y = I[k * 2 + 1]; I[k * 2] = I[k * 2 - 2]; I[k * 2 + 1] = I[k * 2 - 1]; I[k * 2 - 2] = x; I[k * 2 - 1] = y; } let x = lo, best = NaN, bd = 1e9; for (let i = 0; i <= n; i++) { const e = i < n ? Math.min(hi, I[i * 2]) : hi; if (e - x > a.W + .24) { const u = Math.min(e - a.hw - .12, Math.max(x + a.hw + .12, a.lat)), mid = e - x < a.W + 1.2 ? (e + x) / 2 : u, d = Math.abs(mid - a.lat) + (mid < -g.w[l] / 2 ? 1.5 : 0); if (d < bd) { bd = d; best = mid; } } if (i < n && I[i * 2 + 1] > x) x = I[i * 2 + 1]; } return best; }
  private strip(a: Agent, m: number, s: number, dm: number, H: number, add: (x: number, w: number) => void) { const O = this.S.occ[m]; if (O) for (const e of O) { const b = e.a; if (b === a) continue; const f = b.S - e.o; if (f - b.L > s + H || f < s - a.L || (b.v > a.v + 2 && f - b.L > s + 4)) continue; add(b.lat + dm, b.hw); } }

  // ---------------------------------------------------------------- things that stand or crawl in my lane
  private box(b: Body, l: number, s: number) { const g = this.S.g; s = g.project(l, b.x, b.z, s + 20, 45).s; BOX.s0 = BOX.l0 = 1e9; BOX.s1 = BOX.l1 = -1e9; const nx = -b.tz, nz = b.tx; for (let i = 0; i < 4; i++) { const p = i & 1 ? 1 : -1, q = i & 2 ? 1 : -1, n = g.project(l, b.x + b.tx * b.hl * p + nx * b.hw * q, b.z + b.tz * b.hl * p + nz * b.hw * q, s, 18); if (n.s < BOX.s0) BOX.s0 = n.s; if (n.s > BOX.s1) BOX.s1 = n.s; if (n.lat < BOX.l0) BOX.l0 = n.lat; if (n.lat > BOX.l1) BOX.l1 = n.lat; } return BOX; }
  /** things that stand beside b: their sides go into CL, BOX grows to the length of the whole group; returns their number */
  private cluster(a: Agent, b: Body, l: number, s: number): number { const S = this.S, n = S.grid.query(b.x, b.z, 8, NC); if (n < 2) return 0; const B0 = BOX.s0, B1 = BOX.s1, L0 = BOX.l0, L1 = BOX.l1; let s0 = B0, s1 = B1, m = 0; for (let i = 0; i < n && m < 12; i++) { const q = S.bodies[NC[i]]; if (!q || q === b || q === a.body || !q.hard || q.a && q.a.mode === Mode.drive || Math.abs(q.vx) + Math.abs(q.vz) > .4 || Math.abs(q.y - a.y) > 2.4) continue; const C = this.box(q, l, s + a.L); if (C.s1 < B0 - a.L || C.s0 > B1 + a.L * .8) continue; CL[m * 2] = C.l0; CL[m * 2 + 1] = C.l1; m++; s0 = Math.min(s0, C.s0); s1 = Math.max(s1, C.s1); } BOX.s0 = m && s0 > s - 1 ? s0 : B0; BOX.s1 = m ? Math.min(s1, B0 + 25) : B1; BOX.l0 = L0; BOX.l1 = L1; return m; }
  /** is the strip beside me free over the next `len` metres when I move over by d? */
  private free(a: Agent, d: number, len: number): boolean { const S = this.S, n = S.around(a.cx + a.tx * len / 2, a.cz + a.tz * len / 2, len / 2 + 8, QA); for (let i = 0; i < n; i++) { const b = QA[i]; if (b === a) continue; const dx = b.cx - a.cx, dz = b.cz - a.cz, f = dx * a.tx + dz * a.tz, l = -dx * a.tz + dz * a.tx, c = Math.abs(b.tx * a.tx + b.tz * a.tz), w = b.hw * c + b.hl * Math.sqrt(Math.max(0, 1 - c * c)); if (f < -a.hl - b.hl - .5 || f > len + b.hl) continue; const lo = Math.min(0, d) - a.hw - .15, hi = Math.max(0, d) + a.hw + .15; if (l + w > lo && l - w < hi && !(Math.abs(l) < a.hw && f > 0)) return false; } return true; }
  /** nobody comes towards me on the other side within `len` metres and `t` seconds */
  private oncoming(a: Agent, len: number, t: number): boolean { const g = this.S.g, r = g.road[a.lane], o = r < 0 ? -1 : g.opp[g.r0[r]]; if (o < 0) return false; const s = g.len[o] - g.across(a.lane, a.S - a.segs[a.cur].o, o); let held = 1e9; /* who waits for me holds up everybody behind him. He lets two more follow the first one through */ const hold = (l: number, s0: number) => { const O = this.S.occ[l]; if (O) for (const e of O) { const b = e.a, w = b.yieldW; if (!w) continue; if (w !== a && w === a.lead && w.passB && w.passB === (a.keenB?.claims ? a.keenB.body : a.keenB) && b.yieldN < 2) { b.yieldW = a; b.yieldN++; b.yieldT = this.S.time + 12; } if (b.yieldW === a) held = Math.min(held, s0 - (b.S - e.o)); } }; hold(o, s);
    const look = (l: number, s0: number) => { const O = this.S.occ[l]; if (O) for (const e of O) { const b = e.a, d = s0 - (b.S - e.o - b.L); if (s0 - (b.S - e.o) > held + .1) continue; /* metres from my nose to his tail … */ if (d < -1) continue; const f = s0 - (b.S - e.o); if (b.yieldW === a || f - Math.max(b.v, b.want > .3 ? Math.min(b.v0, b.v + 4) : 0) * t < len + 5) { if (b.yieldW === a && b.S > b.yieldS - 1.5) continue; return true; } } return false; }; if (look(o, s)) return true; if (s < len + t * 11) for (let e = g.po[o]; e < g.po[o + 1]; e++) { const c = g.pred[e]; if (look(c, s + g.len[c])) return true; const p = g.pred[g.po[c]]; if (p !== undefined && s + g.len[c] < len + t * 9 && look(p, s + g.len[c] + g.len[p])) return true; } return false; }
  /** after a while somebody on the other side lets me through */
  private letMe(a: Agent, len: number) { const g = this.S.g, r = g.road[a.lane], o = r < 0 ? -1 : g.opp[g.r0[r]]; if (o < 0) return; const s = g.len[o] - g.across(a.lane, a.S - a.segs[a.cur].o, o); let best: Agent | null = null, bf = 1e9; const look = (l: number, s0: number) => { const O = this.S.occ[l]; if (O) for (const e of O) { const b = e.a, f = s0 - (b.S - e.o); if (b.yieldW === a) { bf = -1; return; } if (f < len + 5 || f > len + 60 || f > bf || b.mode !== Mode.drive) continue; bf = f; best = b; } }; look(o, s); if (bf < 0) return; if (!best) for (let e = g.po[o]; e < g.po[o + 1]; e++) look(g.pred[g.po[g.pred[e]]] ?? o, s + g.len[g.pred[e]] + g.len[g.pred[g.po[g.pred[e]]] ?? o]); const b = best as Agent | null; if (!b) return; const d = bf - len - 4; if (d < b.v * b.v / 4 + 1 || (hash01(b.seed, a.id) > .25 + b.T.polite && a.still < 22)) return; b.yieldS = b.S + d; b.yieldT = this.S.time + 12; b.yieldW = a; b.yieldN = 0; this.stat.yields++; }
  /** passing something that will not move, or a bicycle */
  private around(a: Agent) {
    const S = this.S, g = S.g, q = a.segs[a.cur], l = q.l; if (a.passB) { if (a.S > a.passS || S.time > a.passT) { a.passB = null; a.passD = 0; } else { const cap = a.passB === MAN ? 3 : a.passB.a?.mode === Mode.drive && a.passB.a.v > .8 ? 14 : 5.6; if (a.v > cap && a.S < a.passS - 9) a.want = Math.min(a.want, -(a.v - cap) * .9); a.ind = a.S < a.passS - 14 ? (a.passD < 0 ? -1 : 1) : (a.passD < 0 ? 1 : -1); if (a.still > 4 && a.why === Why.body && a.S < q.b - 4) { /* somebody came towards me after all: the way back is clear when he has gone */ a.passT = Math.max(a.passT, S.time + 4); } } return; }
    if (g.kind[l] || a.side || a.pull || a.filter || a.sirenT > 0) return; const keen = S.time < a.keenT && a.keenB && !a.keenB.removed; let ahead: Body | null = null; if (!keen && S.obst.size) { const O = S.obst.get(l); if (O) { const s = a.S - q.o; let d = 34; for (const o of O) if (o.b && o.b !== a.body && o.s0 - s > 0 && o.s0 - s < d) { d = o.s0 - s; ahead = o.b; } } } if (!keen && !ahead && a.why !== Why.leader && a.why !== Why.body && !(a.why === Why.ped && a.still > 7 + a.T.patience * .45)) return; const b0: any = keen ? a.keenB : ahead ?? a.block; if (!b0) return; const foot = b0.id === undefined || b0.hl === undefined; let b: Body | null = b0.claims ? b0.body : b0; if (foot) { const p = b0.pos ?? [b0.x, b0.y, b0.z]; if (!p || Math.hypot(b0.vel?.[0] ?? b0.vx ?? 0, b0.vel?.[2] ?? b0.vz ?? 0) > .5) { a.keenT = -1; return; } b = MAN; b.x = p[0]; b.y = p[1]; b.z = p[2]; b.ent = b0; } if (!b || b.id === undefined) return; const o = b.a, sp = Math.hypot(b.vx, b.vz); let stand = false, slow = false, known = false;
    if (o && o.mode === Mode.drive) { if (o.stopWhy && o.v < .3 && o.stopFor > 2.5) { stand = true; known = o.ind === 2 || o.pull > 0; } else if ((o.kind.role === 'bike' || o.kind.role === 'scooter' || o.kind.role === 'garbage') && a.v0 > o.v + 2.2 && o.v < 6.6 && o.v > .8) slow = true; else if (o.still > 45 && a.waited > 40 && !(o.lead && o.gap < 8)) stand = o.why === Why.free || o.why === Why.end || o.why === Why.ped;  } else if (sp < .35) { stand = true; known = b === MAN || b.ent?.indicators === 2 || b.ent?.wreck || (o ? o.mode === Mode.dead : false); if (o && o.mode === Mode.manoeuvre) { if (a.still < 14) return; } if (b.ent && !o && b.ent.seats?.[0] && !known && a.still < 6 + (1 - a.T.push) * 6) stand = a.v > .5; } if (!stand && !slow) return;
    const s = a.S - q.o, B = this.box(b, l, s + a.L); const nb = slow || foot || o?.mode === Mode.drive ? 0 : this.cluster(a, b, l, s); const gap = B.s0 - s; if (gap < -1 || gap > (slow ? 26 : 34) || B.s1 - B.s0 > 26) return; /* one after the other: whoever stands in front of me goes first */ if (a.lead && a.lead.body !== b && a.gap < gap - 1 && !(a.lead.passB && a.lead.v > 1)) { a.keenT = -1; return; } const off = a.off(a.S), clr = a.kind.two ? .4 : slow ? .95 : (a.still > 9 ? .4 : .62) + a.wb * .05, sh = S.rs[l] > 0 ? S.Z.side(l, (B.s0 + B.s1) / 2) : 0 /* narrow streets: everything is measured from the shifted line */, E = this.edges(l), eL = E[0] + sh, eR = E[1] - sh, W = g.w[l] / 2, r = g.road[l], hc = a.hw + clr; let dl = B.l0 - sh - hc, dr = B.l1 - sh + hc; /* several things side by side: only a gap that is wide enough counts */ for (let k = 0; k < nb; k++) for (let i = 0; i < nb; i++) { const x = CL[i * 2] - sh - hc, y = CL[i * 2 + 1] - sh + hc; if (dl > x + .01 && dl < y - .01) dl = x; if (dr > x + .01 && dr < y - .01) dr = y; } const okL = -dl + a.hw <= eL - .15, okR = dr + a.hw <= Math.min(eR, W - sh) - .05; const inside = okL && -dl + a.hw <= W + sh + .25; let d = 0; if (okR && (!inside || Math.abs(dr) < Math.abs(dl))) d = dr; else if (okL) d = dl; else { if (stand) this.wait(a, gap); return; }
    // more than one lane my way: a proper lane change does it
    const lanes = g.rn[r]; if (lanes > 1 && !(d === dr ? okR : inside) && a.still < 25) { if (stand) this.wait(a, gap - 4.6); return; } const Lin = Math.max(a.kind.two ? 3.5 : 6, Math.sqrt(6 * a.kind.rmin * 1.04 * Math.abs(d - off)), a.v * 1.5), need = Math.max(1, Lin - 1), L1 = Math.max(6, Math.sqrt(7 * a.kind.rmin * Math.abs(d - a.home)));
    if (slow) { const vb = o!.v, vp = Math.min(a.v0, vb + 4.5 + a.T.push * 2), tp = (gap + a.L + (B.s1 - B.s0) + 2.5) / Math.max(1.5, vp - vb), run = vp * tp + 2; if (gap < need * .7 || a.S + run + L1 > q.b - S.Z.pre[l] - 4) return; if (!inside && this.oncoming(a, run + L1 * .6, tp + 1)) return; if (!this.free2(a, d, run, o!)) return; this.go(a, b, d, a.S + .1, Math.min(Lin, Math.max(need, gap)), a.S + run, L1, S.time + tp + 6); return; }
    // I keep enough distance to be able to pull out
    if (gap < need - .4) { const b1 = this.behind(a); if (a.still > (b1 ? 7 : 2.5) && a.v < .1 && a.rev > 1e8) { a.rev = a.S - Math.min(8, need - gap + .6); a.revT = S.time; a.revN = b1 ? 1 : 9; this.keen(a, b0, 25); } return; } this.wait(a, gap - need + 1); if (gap > need + 9 && a.v > 6) return; if (!known && S.time > a.keenT && a.still < 1.5 + (1 - a.T.push) * 3) return; if (a.v < .3) this.keen(a, b0, 4); const back = q.o + B.s1 + a.L + .7; if (back + L1 * .6 > q.b - S.Z.pre[l] - .5 && a.still < 18) return; const run = back - a.S, tp = (1.2 + (run + L1) / 4.4) * Math.max(.6, 1.05 - a.still * .012); if (!inside && this.oncoming(a, run + L1, tp)) { if (a.still > 5 + (1 - a.T.push) * 8) this.letMe(a, run + L1); return; } if (!this.free2(a, d, run, o)) return; this.go(a, b, d, a.S + .1, Math.min(Lin, Math.max(need, gap + .6)), back, L1, S.time + tp + 25);
  }
  /** made up his mind to drive round it */
  private keen(a: Agent, b: any, t: number) { a.keenB = b; a.keenT = Math.max(a.keenT, this.S.time + t); }
  private wait(a: Agent, d: number) { if (d < -1) return; const r = this.S.stopIn(a, Math.max(.05, d - .8)); if (r < a.want) { a.want = r; a.why = Why.obstacle; } }
  private go(a: Agent, b: Body, d: number, S0: number, Lin: number, back: number, L1: number, T: number) { a.shift(S0, S0 + Lin, d); if (back < S0 + Lin + .1) back = S0 + Lin + .1; a.kn.push(back, back + L1, a.home); a.passB = b; a.passD = d < a.lat ? -1 : 1; a.passS = back + L1; a.passT = T; a.why = Why.free; a.ind = a.passD < 0 ? -1 : 1; a.want = Math.max(a.want, a.v < 5 ? .8 : 0); this.stat.passes++; }
  /** the strip I want to use is free of others (apart from the one I pass) */
  private free2(a: Agent, d: number, run: number, but: Agent | null): boolean { const S = this.S, n = S.around(a.cx + a.tx * run / 2, a.cz + a.tz * run / 2, run / 2 + 8, QA); for (let i = 0; i < n; i++) { const b = QA[i]; if (b === a || b === but) continue; const dx = b.cx - a.cx, dz = b.cz - a.cz, f = dx * a.tx + dz * a.tz; /* I follow the one who is already on his way round it */ if (b === a.lead && b.passB && b.v > 1 && f > a.hl + b.hl) continue; const c = Math.abs(b.tx * a.tx + b.tz * a.tz), w = b.hw * c + b.hl * Math.sqrt(Math.max(0, 1 - c * c)), l = -dx * a.tz + dz * a.tx + a.lat; if (f < -a.hl - b.hl - (b.v > a.v + 1 ? (b.v - a.v) * 2.5 : .3) || f > run + b.hl) continue; if (l + w > d - a.hw - .1 && l - w < d + a.hw + .1) return false; } return true; }
  private behind(a: Agent): boolean { const n = this.S.around(a.cx - a.tx * (a.hl + 4), a.cz - a.tz * (a.hl + 4), 7.5, QA); for (let i = 0; i < n; i++) { const b = QA[i]; if (b === a) continue; const dx = b.cx - a.cx, dz = b.cz - a.cz, f = dx * a.tx + dz * a.tz; if (f < -a.hl && f > -a.hl - 9 - b.hl && Math.abs(-dx * a.tz + dz * a.tx) < a.hw + b.hw + .2) return true; } return false; }

  /** opt-in gameplay potholes on secondary streets: steer cleanly around inside the lane when clear, else slow gently */
  private potholes(a: Agent) {
    const pits = (this.T.ctx.world as any)?.potholes;
    if (!pits?.active || a.mode !== Mode.drive || a.side || a.pull || a.passB || a.filter || a.sirenT > 0) return;
    const q = a.segs[a.cur];
    if (!q) return;
    const l = q.l, list = pits.onLane(l);
    if (!list?.length) return;
    const s = a.S - q.o, g = this.S.g;
    for (let i = 0; i < list.length; i++) {
      const p = list[i], gap = p.s - s;
      if (gap < -1.5 || gap > 26) continue;
      const sPit = q.o + p.s;
      if (Math.abs(a.off(sPit) - p.lat) >= a.hw + p.rx + .08) continue;
      if (gap > 4.2 && !a.kn.length && a.S < q.b - 12) {
        const dir = p.lat >= 0 ? -1 : 1;
        const d = p.lat + dir * (p.rx + a.hw + .24);
        const E = this.edges(l), W = g.w[l] * .5;
        const inLane = Math.abs(d) + a.hw <= W + .25;
        const inRoad = d < 0 ? -d + a.hw <= E[0] - .12 : d + a.hw <= E[1] - .12;
        if (inLane && inRoad && this.free(a, d - a.lat, gap + a.L + 4)) {
          const L0 = Math.max(4, Math.min(gap - .4, 9));
          const back = Math.min(q.b - 4, sPit + p.rz + a.L + 1.4);
          a.shift(a.S + .15, a.S + L0, d);
          a.kn.push(Math.max(a.S + L0 + .2, back), Math.max(a.S + L0 + 5, back + 6), a.home);
          this.stat.potholeSteers++;
          return;
        }
      }
      const cap = a.kind.two ? 4.2 : 5.2;
      if (a.v > cap && gap > -.5) {
        const decel = -Math.min(2.6, (a.v - cap) * .85);
        if (decel < a.want) { a.want = decel; this.stat.potholeSlows++; }
      }
      return;
    }
  }

  // ---------------------------------------------------------------- two-wheelers between standing cars
  private filter(a: Agent) {
    const S = this.S, g = S.g, q = a.segs[a.cur], l = q.l;
    const bike = a.kind.role === 'bike' || a.kind.role === 'scooter';
    if (a.filter) {
      if (g.kind[l]) {
        if (!a.kn.length && !this.returnBlocked(a)) {
          a.shift(a.S + .2, a.S + 7, a.home);
          a.filter = 0;
        }
        return;
      }
      const cap = bike ? 3.2 : 4.2 + a.T.push * 2;
      if (a.v > cap) a.want = Math.min(a.want, -(a.v - cap) * 1.3);
      else a.want = Math.min(a.want, 1.6);
      // The front bumper can reach the turn while the previous offset
      // is still needed for the rear wheel. Plan the next one in time.
      if (a.v < 2.2 && (!a.kn.length || a.S >= a.kn[a.kn.length - 2])) {
        const c = this.gapLine(a, l, a.lat, 8);
        if (Number.isFinite(c) && Math.abs(c - a.lat) > .01) a.shift(a.S + .05, a.S + 1.5, c);
      }
      if (a.filterCrawl) a.want = Math.min(a.want, (1.5 - a.v) * 1.5);
      if (this.beside(a, l) || a.S > q.b - 14) return;
      a.shift(a.S + .3, a.S + 6 + a.v, a.home);
      a.filter = 0;
      return;
    }
    if (g.kind[l] || a.side || a.pull || a.passB || a.sirenT > 0 || !a.lead ||
        a.leadV > 2 || a.gap > 12 || a.v > 9 || a.lead.kind.two || q.b - a.S < 9 || S.narrow[l]) return;
    if (a.claims[0] && a.claims[0].go > a.claims[0].in) return;
    const r = g.road[l];
    if (r < 0) return;
    const W = g.w[l] / 2, i = l - g.r0[r], n = g.rn[r];
    const candidates: number[] = [];
    if (bike) candidates.push(W - a.hw - .12);
    else {
      // When both are open, prefer the gap between rows over the kerb.
      if (i > 0) candidates.push(-W);
      if (i < n - 1) candidates.push(W);
      if (i === 0) candidates.push(-W + .3);
      if (a.T.push > .7) candidates.push(W - a.hw - .1);
    }
    for (const candidate of candidates) {
      if (!this.lineFree(a, l, candidate, 26)) continue;
      const c = this.gapLine(a, l, candidate, Math.max(10, a.gap + 3));
      if (!Number.isFinite(c)) continue;
      const d = Math.max(3.2, Math.sqrt(6 * a.kind.rmin * Math.abs(c - a.lat)) * .9);
      if (a.gap < d - 2.2 && Math.abs(c - a.lat) > .5 && a.gap < 1.4) continue;
      a.shift(a.S + .1, a.S + Math.max(2.4, Math.min(d, a.gap + 1.5)), c);
      a.filter = c < 0 ? -1 : 1;
      this.stat.filters++;
      return;
    }
  }
  /** Two vehicles leaving the same queue can take different connectors.
   * Keep the motorcycle between rows until its rear clears the car that
   * set off beside it, even after they stop sharing a lane identifier. */
  private returnBlocked(a: Agent): boolean {
    const n = this.S.around(a.cx, a.cz, 12, QA);
    for (let i = 0; i < n; i++) {
      const b = QA[i];
      if (a === b || Math.abs(a.y - b.y) > 2.4) continue;
      // A rider already pulling ahead of a stationary row has room to
      // complete the gradual merge. Only guard a parallel start.
      if (b.v < .2 && b.acc <= 0 && a.v > 1) continue;
      const dot = a.tx * b.tx + a.tz * b.tz;
      if (dot < .7) continue;
      const dx = b.cx - a.cx, dz = b.cz - a.cz;
      const lateral = (dx * a.tz - dz * a.tx) * a.filter;
      const cross = Math.abs(a.tx * b.tz - a.tz * b.tx);
      const width = a.hw + b.hw * dot + b.hl * cross;
      if (lateral < 0 || lateral > Math.abs(a.lat - a.home) + width + .2) continue;
      const ahead = dx * a.tx + dz * a.tz;
      const reach = a.hl + b.hl * dot + b.hw * cross + .4;
      if (ahead > -reach && ahead < reach + Math.max(1, (a.v - b.v) * .65)) return true;
    }
    return false;
  }
  private beside(a: Agent, l: number): boolean { const g = this.S.g, r = g.road[l]; for (let m = Math.max(g.r0[r], l - 1); m <= Math.min(g.r0[r] + g.rn[r] - 1, l + 1); m++) { const O = this.S.occ[m]; if (!O) continue; const s = g.across(l, a.S - a.segs[a.cur].o, m); for (const e of O) { if (e.a === a || e.a.kind.two || e.a.v > 5) continue; const f = e.a.S - e.o; if (f > s - a.L - 1 && f - e.a.L < s + 12) return true; } } return false; }
  /** middle of the gap between the cars left and right of offset c over the next H metres, NaN when I do not fit */
  private gapLine(a: Agent, l: number, c: number, H: number): number {
    const g = this.S.g, r = g.road[l], s0 = a.S - a.segs[a.cur].o;
    // Tapers and bends change the separation of the lane centres.
    // Project the nearest car on each side into the same road frame
    // and include the front and rear corners of angled cars.
    let lo = -Infinity, hi = Infinity, left = Infinity, right = Infinity;
    for (let m = Math.max(g.r0[r], l - 1); m <= Math.min(g.r0[r] + g.rn[r] - 1, l + 1); m++) {
      const O = this.S.occ[m]; if (!O) continue;
      const s = g.across(l, s0, m);
      for (const e of O) {
        const b = e.a; if (b === a) continue;
        const f = b.S - e.o;
        if (f - b.L > s + H || f < s - a.L) continue;
        const n = g.project(l, b.cx, b.cz, s0 + H * .5, H + 12);
        const x = n.lat;
        const width = b.hw * Math.abs(b.tx * n.tx + b.tz * n.tz) + b.hl * Math.abs(b.tx * n.tz - b.tz * n.tx);
        const d = Math.abs(n.s - s0 - 1.15);
        if (x < c && d < left) { lo = x + width; left = d; }
        else if (x >= c && d < right) { hi = x - width; right = d; }
      }
    }
    const spare = hi - lo - a.W;
    a.filterCrawl = Number.isFinite(spare) && spare < .65 && spare > .075;
    // Cars on one side only: the line between the lanes can be closer to them than a
    // rider needs who is still swinging out. Go a little into the empty lane instead.
    if (!Number.isFinite(spare)) {
      const lane = l - g.r0[r];
      if (c > 0 && lo > -Infinity && lane < g.rn[r] - 1) return Math.min(c + .3, Math.max(c, lo + a.hw + .45));
      if (c < 0 && hi < Infinity && lane > 0) return Math.max(c - .3, Math.min(c, hi - a.hw - .45));
      return c;
    }
    return spare > .075 ? (hi + lo) / 2 : NaN;
  }
  /** nobody's body reaches into the line at offset c of lane l for the next H metres */
  private lineFree(a: Agent, l: number, c: number, H: number): boolean { const g = this.S.g, r = g.road[l], s0 = a.S - a.segs[a.cur].o, m0 = Math.max(g.r0[r], l - 1), m1 = Math.min(g.r0[r] + g.rn[r] - 1, l + 1); const need = a.hw + .13; for (let m = m0; m <= m1; m++) { const O = this.S.occ[m]; if (!O) continue; const dm = m === l ? 0 : (m > l ? 1 : -1) * (g.w[l] + g.w[m]) / 2, s = g.across(l, s0, m); for (const e of O) { const b = e.a; if (b === a) continue; const f = b.S - e.o; if (f - b.L > s + H || f < s - a.L - 1) continue; if (Math.abs(b.lat + dm - c) < b.hw + need) return false; } } const o = g.opp[g.r0[r]]; if (c < 0 && l === g.r0[r] && o >= 0) { const O = this.S.occ[o]; if (O) { const s = g.len[o] - g.across(l, s0, o), dm = -(g.w[l] + g.w[o]) / 2; for (const e of O) { const b = e.a, f = b.S - e.o; if (f < s - H - b.v * 4 || f - b.L > s) continue; if (Math.abs(dm - b.lat - c) < b.hw + need + .15) return false; } } } return true; }

  // ---------------------------------------------------------------- short stops at the kerb
  /** is this a place where one can stop for a moment (front bumper at S)? */
  canStop(a: Agent, St: number, hard = false): boolean { const g = this.S.g, q = a.segs[a.segAt(St)], l = q.l, r = g.road[l], s = St - q.o; if (r < 0 || g.kind[l] || l !== g.r0[r] + g.rn[r] - 1 || g.flags[l] & (LF.ring | LF.bridge | LF.tunnel | LF.ramp | LF.bus) || g.cls[l] >= RC.trunk) return false; if (s - a.L < 7 || g.len[l] - s < (g.xo && this.S.Z.pre[l]) + (hard ? 8 : 16)) return false; if (this.S.narrow[l] && !hard) return false; const B = this.stopsOn(l); for (const x of B) if (Math.abs(x - s) < 16) return false; return true; }
  private stopsOn(l: number): number[] { let m = this.bus; if (!m.size) { m = this.bus; for (const s of this.T.nav?.stops ?? []) { const L = m.get(s.lane); if (L) L.push(s.s); else m.set(s.lane, [s.s]); } if (!m.size) m.set(-1, []); } return m.get(l) ?? NONE; }
  /** plan a stop at the kerb: indicator, over to the right, hazard lights */
  stop(a: Agent, St: number, why: string, secs: number): boolean { const g = this.S.g; if (a.stopAt < 1e8 || a.side || a.passB) return false; const q = a.segs[a.segAt(St)], l = q.l, E = this.edges(l), sh = this.S.rs[l] > 0 ? this.S.Z.side(l, St - q.o) : 0, d = g.flags[l] & LF.parkR ? g.w[l] / 2 - a.hw + .1 - sh : Math.max(0, E[1] - a.hw - .28 - sh); a.stopAt = St; a.stopWhy = why; a.stopFor = secs; a.pull = 1; a.filter = 0; const L0 = Math.max(5, Math.sqrt(6 * a.kind.rmin * Math.abs(d - a.lat))); { const e = Math.max(a.S + .1 + L0 * .7, St - a.wb * 1.5); a.shift(Math.max(a.S + .1, e - L0 * 1.3), e, d); } a.ind = 1; this.stat.stops++; return true; }
  /** standing at the kerb, and pulling out again */
  private standing(a: Agent, dt: number) { const S = this.S; if (a.stopWhy === 'bus' || a.stopWhy === 'task' || a.stopWhy === 'park' || a.stopWhy === 'shock') return; const d = a.stopAt - a.S; if (d > 1.2 || a.v > .15) { if (a.pull && d < 40) a.ind = 1; if (d < -2) { a.stopAt = Infinity; a.pull = 0; a.stopWhy = ''; a.ind = 0; } return; } if (!a.errand) this.T.errands.at(a); if (a.errand?.on) a.stopFor = Math.max(a.stopFor, .4); if (a.stopFor > 0) { a.stopFor -= dt; a.ind = 2; a.waited = 0; return; } if (this.leaveKerb(a)) a.errand = null; void S; }
  /** pulls out as soon as nobody comes from behind; true when gone */
  leaveKerb(a: Agent): boolean {
    a.ind = -1;
    const S = this.S, l = a.lane, s = a.S - a.segs[a.cur].o;
    if (a.hold <= 0) a.hold = S.time;
    const w = S.time - a.hold;
    if (w < 1.1) return false;
    const O = S.occ[l], imp = Math.max(.35, 1 - w * .07);
    if (O) for (const e of O) {
      const b = e.a;
      if (b === a) continue;
      const f = b.S - e.o, gap = s - a.L - f;
      if (gap > -1 && gap < (3 + b.v * 2.4) * imp && (b.v > 1 || gap < 1.5) && b.letIn !== a) {
        // A queue behind the tail already yields by being stationary.
        // A car beside the truck or closing the gap still has priority.
        if (w > 5 && b.mode === Mode.drive && b.v < .2 && b.still > 2 &&
            (b.why === Why.body || b.why === Why.leader) && S.blocker(b) === a) {
          if (gap >= .25) continue;
          // A car changing lanes keeps its old lane reservation until
          // the rear wheels clear. Its nose can project past our back
          // bumper even while the whole car is stopped off to one side.
          const dx = b.cx - a.cx, dz = b.cz - a.cz;
          const rear = -(dx * a.tx + dz * a.tz), side = dz * a.tx - dx * a.tz;
          if (b.side?.l === l && rear > a.hl && side * (a.home - a.lat) <= 0) continue;
        }
        if (w > 4 && b.T.polite > .4 && !b.letIn) { b.letIn = a; b.letT = S.time + 3; }
        return false;
      }
      if (f > s && f - b.L < s + 1.5 && Math.abs(b.lat - a.home) < 1) return false;
    }
    a.hold = 0; a.stopAt = Infinity; a.stopWhy = ''; a.stopFor = 0; a.pull = 0;
    const D = Math.max(7, Math.sqrt(6 * a.kind.rmin * Math.abs(a.lat - a.home)));
    a.shift(a.S + .2, a.S + .2 + D, a.home);
    a.why = Why.free;
    return true;
  }

  // ---------------------------------------------------------------- horn
  /** one honk; `gap` = seconds this driver keeps quiet afterwards. Limits the noise around the camera */
  honk(a: Agent, kind: HornKind, gap = 4): boolean { const t = this.S.time; if (t < a.hornT || a.mode === Mode.dead) return false; const every = kind === 'angry' ? .25 : a.dist < 60 ? .55 : .9; if (t - this.hornT < every) return false; this.hornT = t; a.hornT = t + gap * (1.25 - a.T.honk * .5); a.hornKind = kind; this.stat.honks++; this.T.emit('horn', { v: a.veh ?? null, pos: [a.x + a.tx * a.hl, a.y + .7, a.z + a.tz * a.hl], kind, agent: a }); if (kind === 'angry' && a.dist < 24 && a.rng.next() < .45) { const h = this.T.people.driver(a); if (h) bark(this.T.ctx, h, 'driver_angry'); } return true; }
  private horns(a: Agent, dt: number) {
    const S = this.S, H = a.T.honk; if (H < .05 || S.time < a.hornT || a.kind.role === 'police' && !a.wild) return; const c = a.claims[0], P = (r: number) => a.rng.next() < r * dt;
    // the combi in front stops in the middle of the lane for a passenger: those behind say what they think of it
    if (a.lead?.line?.wave && a.lead.v < .5 && a.v < 1.5 && a.gap < 12) { if (P(.5 + H)) { this.honk(a, a.still > 3 && H > .35 ? 'long' : 'tap', 2.6); return; } }
    // green, and somebody in front sleeps
    if (a.v < .4 && a.still > 1 && c && c.sg >= 0 && a.lead && a.gap < 5 && c.in - a.S < 32) { const g = S.sig.greenAge(c.sj, c.sg); if (g > .7 + a.T.react * .6 && g < 9 && a.lead.v < .5) { if (P(.35 + H * 1.3)) { this.honk(a, g > 3.5 ? 'long' : 'tap', 3.5); return; } } }
    if (a.v < .5 && a.still > a.T.patience * .45 && a.why !== Why.signal && a.why !== Why.react) { const b: any = a.block, o: Agent | null = b?.claims ? b : b?.a ?? null; const queue = o && o.mode === Mode.drive && !o.stopWhy && (o.why === Why.signal || o.why === Why.leader && o.still < 25); if (!queue && a.why !== Why.stop && P(.05 + H * .28)) { this.honk(a, a.still > 14 && H > .5 ? 'long' : 'tap', a.still > 14 ? 7 : 5); return; } }
    // free taxis greet everybody at the kerb
    if (a.kind.role === 'taxi' && a.fare === 0 && a.v > 2 && a.v < 13 && this.T.walkers?.n && P(.5)) { const n = this.T.walkers.near(a.x + a.tx * 11 - a.tz * 4.5, a.z + a.tz * 11 + a.tx * 4.5, 5, NEARP); if (n > 0 && a.rng.next() < .22) { this.honk(a, 'tap', 6); return; } }
    if (a.kind.role === 'combi' && a.v > 1.5 && a.stopWhy === 'bus' && a.stopAt - a.S < 40 && P(.3)) this.honk(a, 'tap', 6); }
  /** a taxi or a van stops for a moment somewhere in view, now and then */
  casual(a: Agent) { if (a.stopAt < 1e8 || a.v < 3 || a.side || a.passB || a.keep || a.task || a.line || a.sirenT > 0 || a.shock) return; const role = a.kind.role; if (role === 'taxi' && a.fare === 0 && a.dist < 90 || role === 'private' && !a.crew?.some(r => r.i > 0 && !r.off)) return; /* nobody to let out */ const p = role === 'taxi' ? .007 : role === 'delivery' ? .012 : role === 'courier' ? .01 : role === 'private' ? .0014 : role === 'truck' ? .005 : 0; if (a.rng.next() > p) return; const S1 = a.S + a.v * a.v / 2.4 + 9 + a.rng.range(0, 25); if (S1 > a.S + 55 || !this.canStop(a, S1)) return; const secs = role === 'taxi' ? a.rng.range(8, 22) : role === 'courier' ? a.rng.range(15, 40) : role === 'delivery' || role === 'truck' ? a.rng.range(35, 110) : a.rng.range(10, 30); this.stop(a, S1, role === 'taxi' ? 'fare' : role === 'private' ? 'drop' : 'deliver', secs); }
}
const NONE: number[] = [], IV = new Float64Array(64); /** somebody who stands in the road */ const MAN: Body = { id: -1, x: 0, y: 0, z: 0, tx: 0, tz: 1, hl: .3, hw: .3, vx: 0, vz: 0, ent: null, a: null, hard: true };
