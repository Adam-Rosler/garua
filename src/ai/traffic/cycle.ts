// Cyclists on paths of their own: along the promenade above the cliff, down the middle of Arequipa, beside Espinar and Pardo. They keep right, ring at people who stand in the way, overtake, slow down for each other,
// look before they cross a street, and turn round where the path ends. Whoever is close is a real bicycle with a real person on it: one can knock him over, or take the bicycle.
import { villenaTurn } from './villena';
import { pardoPromenade } from './pardo';
import { LanePoint } from '../nav/graph'; import type { CycleWays } from '../nav/cycle'; import { Agent, Mode } from './agent'; import { kindOf, temper } from './kinds'; import { hash01, hash32, Rng } from '../../core/rng'; import { clamp, wrapAngle } from '../../core/math'; import { depth } from './geom'; import { solids } from './solid'; import { HALF, LANES, STEP, Walls } from './walls'; import type { Traffic } from './index';
/** where somebody is on a path */
export interface OnPath { /** line */ w: number; dir: 1 | -1; /** metres in riding direction */ s: number; i: number; lat: number; to: number; v0: number; /** crossing he waits for or rides over: index, −1 */ c: number; go: boolean; ask: number; bell: number; think: number; /** metres of a turn at the end, −1 = none */ turn: number; /** where his way ends because nobody fits through */ end: number; stand: number; /** somebody rides or stands right beside him: he moves over gently */ by: boolean; /** metres he still walks his bicycle backwards */ back: number; yielding?: boolean; /** seconds he stands because the next move would have touched somebody */ hold: number; /** posts and trees near the path: x, z, radius …; where they were looked up */ posts: number[]; postS: number }
const MAX: Record<string, number> = { low: 5, medium: 8, high: 13, ultra: 18 }, NEAR = new Int32Array(64), PT: number[] = [0, 0, 0, 0, 0]; void LanePoint;
const TRAFFIC: Agent[] = [];
export class Cycle {
  W: CycleWays | null = null; readonly list: Agent[] = []; private rng = new Rng(0xb1c1); private t = 0; private asked = false; /** places where somebody may appear: line, metres, x, z */ private spots = new Float32Array(0); private n = 0; private first = true; stat = { born: 0, fell: 0, bells: 0, crossed: 0, waits: 0, turns: 0, passes: 0, ms: 0 };
  private turn: ReturnType<typeof villenaTurn> = null;
  private walls: Walls;
  constructor(private T: Traffic) { this.walls = new Walls(() => T.ctx, (W, w, s, o, i) => this.at(W, w, s, o, i)); }
  private load() { this.asked = true; void this.T.ctx.jobs.run<CycleWays>('nav.cycle', {}, { priority: 8 }).then(W => { pardoPromenade(W); this.turn = villenaTurn(W); const S: number[] = []; for (let i = 0; i < W.n; i++) { const L = this.len(W, i); for (let s = 15; s < L - 10; s += 30) { this.at(W, i, s, PT, 0); S.push(i, s, PT[0], PT[2]); } } this.spots = Float32Array.from(S); this.W = W; }).catch(e => console.warn('[traffic] cycle paths', e?.message)); }
  private len(W: CycleWays, i: number) { return W.cum[W.off[i + 1] - 1]; }
  /** place s metres from the start of line w, in the direction of the points: x y z tx tz; returns the index of the point before it */
  private at(W: CycleWays, w: number, s: number, o: number[], i: number): number { const a = W.off[w], b = W.off[w + 1] - 1, C = W.cum, P = W.pts; if (i < a || i >= b) { let lo = a, hi = b - 1; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (C[m] <= s) lo = m; else hi = m - 1; } i = lo; } while (i < b - 1 && C[i + 1] < s) i++; while (i > a && C[i] > s) i--; const k = i * 3, L = C[i + 1] - C[i] || 1e-3, t = Math.max(0, Math.min(1, (s - C[i]) / L)), dx = P[k + 3] - P[k], dz = P[k + 5] - P[k + 2]; o[0] = P[k] + dx * t; o[1] = P[k + 1] + (P[k + 4] - P[k + 1]) * t; o[2] = P[k + 2] + dz * t; /* the direction turns evenly from point to point, so a rider beside the middle does not jump at a corner */ let ux = dx * 2, uz = dz * 2; if (i > a) { ux += (P[k] - P[k - 3] - dx) * (1 - t); uz += (P[k + 2] - P[k - 1] - dz) * (1 - t); } if (i < b - 1) { ux += (P[k + 6] - P[k + 3] - dx) * t; uz += (P[k + 8] - P[k + 5] - dz) * t; } const d = Math.hypot(ux, uz) || 1e-3; o[3] = ux / d; o[4] = uz / d; return i; }
  /** how many ride at this hour, 0…1: before work, after work, and all of Sunday morning */
  private demand(): number { const h = this.T.ctx.env.tod, we = this.T.weekend, g = (m: number, s: number) => Math.exp(-((h - m) ** 2) / (2 * s * s)), wet = this.T.ctx.env.state?.rain ?? 0; return clamp((we ? .95 * g(10, 2.2) + .55 * g(17, 2.2) : .6 * g(7.4, 1.1) + .28 * g(12.5, 3) + .72 * g(18.6, 1.6)) + (h > 5.5 && h < 22.5 ? .1 : .01), 0, 1) * (1 - Math.min(.8, wet)); }

  // ================================================================= who is there
  update(dt: number) {
    const T = this.T; if (!(dt > 0)) return; if (!this.asked) { if (T.sim.time > 1.5) this.load(); return; } if (!this.W) return; const e = T.bridge.eye, V: any = T.ctx.vehicles; for (const c of this.list) { const dx = c.x - e.x, dz = c.z - e.z; c.dist = Math.sqrt(dx * dx + dz * dz); c.inView = c.dist < 30 || dx * e.fx + dz * e.fz > c.dist * e.cos; c.real = c.dist < (c.veh ? 58 : 44); if (c.real && !c.veh) T.bridge.embody(c); if (!c.veh) this.paint(c, V); }
    if ((this.t -= dt) > 0) return; this.t = this.first ? 0 : .7; const S = this.spots, m = S.length / 4, R = 330; let km = 0; for (let k = 0; k < m; k++) if ((S[k * 4 + 2] - e.x) ** 2 + (S[k * 4 + 3] - e.z) ** 2 < R * R) km += .03; const want = Math.min(MAX[T.ctx.settings.q.tier] ?? 13, Math.round(km * 13 * this.demand() * Math.min(1.5, T.density)));
    for (let i = this.list.length - 1; i >= 0; i--) { const c = this.list[i]; if (c.dist > R + 70 || this.list.length > want + 1 && c.dist > 60 && !T.pop.visible(e, c.x, c.y, c.z)) this.remove(c); }
    /* where one cannot see it, on the way towards the viewer more often than away */ for (let k = 0; k < (this.first ? 90 : 6) && this.list.length < want; k++) { const q = this.rng.int(0, m - 1) * 4, x = S[q + 2], z = S[q + 3], d = Math.hypot(x - e.x, z - e.z); if (d > R || !this.first && (d < 75 || T.pop.visible(e, x, e.y, z)) || d < 14 || this.list.some(c => Math.hypot(c.x - x, c.z - z) < 12)) continue; this.make(S[q], S[q + 1], this.rng.next() < .5 ? 1 : -1); } this.first = false; }
  /** somebody at s metres of line w */
  make(w: number, s: number, dir: 1 | -1, seed = this.rng.int(1, 2 ** 31 - 2)): Agent | null {
    const T = this.T, W = this.W; if (!W) return null; const r = hash01(seed, 1), id = T.pop.idFor(r < .86 ? 'bicycle' : r < .96 ? 'scooter_e' : 'bicycle_cargo'), role = id === 'scooter_e' ? 'scooter' : 'bike';
    // Two cargo canopies cannot pass on this separated track. Let the
    // population sampler pick another spawn instead of trapping either one.
    if (id === 'bicycle_cargo' && (this.turn?.w === w || W.w[w] / 2 - .3 < this.wide) &&
        this.list.some(o => o.path?.w === w && o.kind.id === id)) return null;
    const a = new Agent(); a.id = -1 - (++this.n); a.seed = seed; a.vseed = hash32(seed, 11) >>> 0; a.rng = new Rng(seed); a.setKind(kindOf(id, role, T.pop.spec(id))); a.T = temper(a.rng, role); a.lod = 0; a.mode = Mode.drive; a.born = T.sim.time; const L = this.len(W, w); a.path = { w, dir, s: dir > 0 ? s : L - s, i: 0, lat: 0, to: 0, v0: (id === 'bicycle_cargo' ? 3.2 : id === 'scooter_e' ? 5.2 : 4.3) * (.8 + hash01(seed, 2) * .5), c: -1, go: false, ask: 0, bell: 0, think: hash01(seed, 3) * .2, turn: -1, end: Infinity, stand: 0, by: false, back: 0, hold: 0, posts: [], postS: -99 }; a.path.lat = a.path.to = this.side(this.widthAt(W, w, s)); a.v = a.path.v0; this.place(a, 0); if (T.sim.hits(a, a.cx, a.cz, a.tx, a.tz, .08)) return null; a.body = T.sim.addBody({ a: null, ent: null, hard: true }); this.body(a); this.nearby(a); this.list.push(a); this.stat.born++; return a; }
  private side(width: number) { return clamp(width * .26, .3, .85); }
  private widthAt(W: CycleWays, w: number, s: number) {
    const full = W.w[w];
    if (this.turn?.w !== w) return full;
    // Keep the handlebars well inside both kerbs at the narrow mouth.
    // Ease back to normal spacing along the remainder of the promenade.
    const distance = this.turn.dir > 0 ? this.len(W, w) - s : s;
    return Math.min(full, 1.36 + Math.max(0, distance - 10) * .16);
  }
  /** nobody rides here any more */
  remove(c: Agent) { const i = this.list.indexOf(c); if (i < 0) return; this.list.splice(i, 1); if (c.body) this.T.sim.removeBody(c.body); c.body = null; this.T.bridge.gone(c); c.mode = Mode.dead; }
  /** knocked over, or somebody else holds the handlebar now: the vehicle stays, the rider gets up as an ordinary person */
  lost(c: Agent) { const v = c.veh; this.stat.fell++; for (const r of c.crew ?? []) if (r.actor && !r.off) { const h: any = r.actor; if (h.seat?.v === v && v?.mode === 'sim' && Math.hypot(v.vel?.[0] ?? 0, v.vel?.[2] ?? 0) < 2.2 && !h.ragdoll) this.T.people.alight(c, r); else { this.T.people.out(r); this.T.people.free(h, h.alive !== false); } } if (v) { v.owner = null; this.T.bridge.release(c); } this.remove(c); }

  // ================================================================= 60 Hz
  fixed(dt: number) { if (!this.list.length) return; const t0 = performance.now(); for (let i = this.list.length - 1; i >= 0; i--) this.ride(this.list[i], dt); this.stat.ms += (performance.now() - t0 - this.stat.ms) * .02; }
  private ride(c: Agent, dt: number) {
    const p = c.path as OnPath, W = this.W!; if (c.veh?.removed) { this.T.bridge.release(c); this.remove(c); return; } if ((p.think -= dt) <= 0) { p.think = c.dist < 90 ? .12 : .35; this.think(c, p, W); } if (p.hold > 0) p.hold -= dt; const rest = p.hold > 0 || p.back > 0 && c.v < .3, acc = rest ? 0 : clamp(c.want, -2.8, .9); c.acc = acc; if (rest) c.v = 0; c.v = Math.max(0, c.v + acc * dt); if (c.v < .05 && acc <= 0) c.v = 0; c.braking = acc < -.5; const ds = c.v * dt; c.still = c.v < .1 ? c.still + dt : 0; const L = this.len(W, p.w); H0.x = c.x; H0.z = c.z; H0.tx = c.tx; H0.tz = c.tz; H0.cx = c.cx; H0.cz = c.cz; H0.y = c.y; H0.i = p.i; H0.s = p.s; H0.lat = p.lat;
    if (!ds) { if (c.body && (c.body.vx || c.body.vz)) this.body(c); /* standing: one foot on the ground he shuffles aside, straightens up, or pushes his bicycle back */ if (c.still < .7 && p.hold <= 0 || p.turn >= 0) return; const back = p.back > 0 && p.s > 1; if (!back) p.back = 0; if (back) { p.back -= .55 * dt; p.s -= .55 * dt; } if (Math.abs(p.to - p.lat) > .012) p.lat += clamp(p.to - p.lat, -.32 * dt, .32 * dt); else if (!back) { p.i = this.at(W, p.w, p.dir > 0 ? p.s : L - p.s, PT, p.i); if (Math.abs(c.tx * PT[4] - c.tz * PT[3]) < .05) return; } this.place(c, .6 * dt); if (this.bumps(c)) { /* swinging round would touch: only sideways */ c.tx = H0.tx; c.tz = H0.tz; this.axles(c); if (this.bumps(c)) { this.undo(c, p); return; } } this.body(c); return; } p.back = 0;
    if (p.turn >= 0) { /* round to the left, as tight as the front wheel turns: the rear wheel draws a small half circle */ const r = this.radius(W, p.w), h = c.wb / 2, y = wrapAngle(c.yawT + ds / r); let x = c.x - c.tx * h, z = c.z - c.tz * h; c.tx = Math.sin(y); c.tz = Math.cos(y); x += c.tx * ds; z += c.tz * ds; c.x = x + c.tx * h; c.z = z + c.tz * h; c.steer = -.5; this.axles(c); if (this.bumps(c)) { this.undo(c, p); return; } p.turn += ds; c.yawT = y; this.body(c); if (p.turn >= Math.PI * r) { p.turn = -1; p.dir = p.dir > 0 ? -1 : 1; p.s = clamp(L - p.s, .2, L - .2); p.c = -1; this.locate(p, W, L, c.x, c.z); p.s = clamp(p.s + LF_, .2, L - .2); p.lat = LL_; p.to = this.side(this.widthAt(W, p.w, p.dir > 0 ? p.s : L - p.s)); } return; }
    p.s += ds; const E = Math.min(L, p.end); if (p.s > E - 1.2) { p.s = Math.max(p.s - ds, E - 1.2); if (!this.room(c, W, p)) { c.v = 0; return; } p.turn = 0; c.yawT = Math.atan2(c.tx, c.tz); this.stat.turns++; return; } const k = 1 - Math.exp(-ds / (c.v < 1.6 ? .6 : 1.5)), q = (p.by ? Math.min(.16, rate(c.v)) : rate(c.v)) * ds; /* at walking pace one can turn on the spot nearly */ p.lat += clamp((p.to - p.lat) * k, -q, q); this.place(c, ds, ds); if (this.bumps(c)) this.undo(c, p); else this.body(c); }
  /** Walkers can step around stopped cars. A cyclist following a fixed
   * track must keep the occupied part of a crossing clear instead. */
  private traffic(c: Agent, x: number, z: number, tx: number, tz: number, hl: number, hw: number, step: boolean) {
    const sim = this.T.sim, n = sim.grid.query(x, z, hl + 8, NEAR);
    for (let i = 0; i < n; i++) {
      const b = sim.bodies[NEAR[i]];
      if (!b?.hard || b === c.body || Math.abs(b.y - c.y) > 2.4) continue;
      const r = hl + b.hl + 2;
      if ((b.x - x) ** 2 + (b.z - z) ** 2 > r * r) continue;
      if (!b.a && (!b.ent || this.list.some(o => o.body === b))) continue;
      const d = depth(x, z, tx, tz, hl, hw, b.x, b.z, b.tx, b.tz, b.hl, b.hw);
      if (d <= 0) continue;
      // If a car has already nudged the bicycle, allow a step out.
      if (!step || d > depth(H0.cx, H0.cz, H0.tx, H0.tz, hl, hw, b.x, b.z, b.tx, b.tz, b.hl, b.hw) + 1e-5) return true;
    }
    return false;
  }
  /** Handles span about 60 cm. The cargo cycle has a one-metre front
   * axle, while its much wider canopy passes overhead. */
  /** half of what two of them need side by side, from middle to middle */ private readonly wide = .54;
  private width(c: Agent) { return c.kind.id === 'bicycle_cargo' ? .51 : Math.max(.29, c.hw); }
  /** would he ride into somebody on two wheels? Only what gets worse counts */
  private bumps(c: Agent): boolean {
    const hw = this.width(c);
    if (this.traffic(c, c.cx, c.cz, c.tx, c.tz, c.hl + .025, hw, true)) return true;
    for (const o of this.list) {
      if (o === c) continue;
      const dx = o.cx - c.cx, dz = o.cz - c.cz, r = c.hl + o.hl + .5;
      if (dx * dx + dz * dz > r * r || Math.abs(o.y - c.y) > 2) continue;
      const ow = this.width(o), d = depth(c.cx, c.cz, c.tx, c.tz, c.hl, hw, o.cx, o.cz, o.tx, o.tz, o.hl, ow);
      if (d > .004 && d > depth(H0.cx, H0.cz, H0.tx, H0.tz, c.hl, hw, o.cx, o.cz, o.tx, o.tz, o.hl, ow) + 1e-5) return true;
    }
    const K = this.T.walkers, n = K.n ? K.near(c.cx, c.cz, c.hl + .5, NEAR) : 0; for (let i = 0; i < n; i++) { const k = NEAR[i]; if (Math.abs(K.y[k] - c.y) > 1.5) continue; const d = away(c.cx, c.cz, c.tx, c.tz, c.hl, K.x[k], K.z[k]); if (d < hw && d < away(H0.cx, H0.cz, H0.tx, H0.tz, c.hl, K.x[k], K.z[k]) - 1e-5) return true; } return false; }
  private undo(c: Agent, p: OnPath) { c.x = H0.x; c.z = H0.z; c.tx = H0.tx; c.tz = H0.tz; c.y = H0.y; p.i = H0.i; p.s = H0.s; p.lat = H0.lat; if (c.v > 0) p.hold = .7; c.v = 0; c.acc = 0; this.axles(c); this.body(c); }
  private radius(W: CycleWays, w: number) { return clamp(W.w[w] * .34, .72, .95); }
  /** the ground he needs to turn round to the left is free */
  private room(c: Agent, W: CycleWays, p: OnPath): boolean { const D = this.radius(W, p.w) * 2 + .7; if (c.still < 25) for (const o of this.list) { if (o === c) continue; const dx = o.x - c.x, dz = o.z - c.z, f = dx * c.tx + dz * c.tz, l = -dx * c.tz + dz * c.tx; if (l < -.3 && l > -D && f < 3 && f > -2.4 - Math.max(0, o.v * (o.tx * c.tx + o.tz * c.tz)) * 1.5) return false; } const K = this.T.walkers; return !K.n || c.still > 25 || !K.near(c.x + c.tx * .6 + c.tz * .8, c.z + c.tz * .6 - c.tx * .8, 1.7, NEAR); }
  private place(c: Agent, ds: number, forward = 0) { const p = c.path as OnPath, W = this.W!, L = this.len(W, p.w), u = p.dir > 0 ? p.s : L - p.s; /* a little ahead: bends are ridden round */ this.at(W, p.w, clamp(u + p.dir * .9, 0, L), PT, p.i); const ax = PT[0], az = PT[2]; p.i = this.at(W, p.w, u, PT, p.i); let tx = PT[3] * p.dir, tz = PT[4] * p.dir; let x = PT[0] - tz * p.lat, z = PT[2] + tx * p.lat; const bx = ax - PT[0], bz = az - PT[2], bl = Math.hypot(bx, bz); if (bl > .3) { tx = tx * .4 + bx / bl * .6; tz = tz * .4 + bz / bl * .6; } if (ds > 0) { const mx = x - c.x, mz = z - c.z, ml = Math.hypot(mx, mz);
      // Projecting a completed U-turn onto a tight bend can put the
      // offset path nearly a metre away. Rejoin over several steps instead
      // of giving the physical bicycle that entire velocity in one tick.
      if (ml > ds * 1.5) { const k = ds * 1.5 / ml; x = c.x + mx * k; z = c.z + mz * k; p.s -= forward * (1 - k); }
      /* the wheel points where he goes, also when he moves over */ if (ml > 1e-4 && ml < ds * 2 && mx * tx + mz * tz > 0) { tx += mx / ml * .8; tz += mz / ml * .8; } const y = Math.atan2(tx, tz), y0 = Math.atan2(c.tx, c.tz), d = wrapAngle(y - y0) * (1 - Math.exp(-ds / .7)); c.tx = Math.sin(y0 + d); c.tz = Math.cos(y0 + d); c.steer = clamp(-d / Math.max(ds, 1e-3) * c.wb, -.5, .5); } else { const l = Math.hypot(tx, tz) || 1; c.tx = tx / l; c.tz = tz / l; } c.x = x; c.z = z; if (!ds || Math.abs(PT[1] - c.y) > 2) c.y = PT[1]; else c.y += (PT[1] - c.y) * Math.min(1, ds * 1.5); c.g = 0; this.axles(c); }
  private axles(c: Agent) { const h = c.wb / 2, d = c.of - c.hl; c.fx = c.x + c.tx * h; c.fz = c.z + c.tz * h; c.rx = c.x - c.tx * h; c.rz = c.z - c.tz * h; c.cx = c.fx + c.tx * d; c.cz = c.fz + c.tz * d; }
  private body(c: Agent) { const b = c.body; c.lastMove = this.T.sim.time; if (!b) return; b.ent = c.veh; b.x = c.cx; b.y = c.y; b.z = c.cz; b.tx = c.tx; b.tz = c.tz; b.hl = c.hl + .035; b.hw = Math.max(.3, c.hw) + .025; b.vx = c.tx * c.v; b.vz = c.tz * c.v; this.T.sim.put(b); }

  // ================================================================= what he does
  /** a point in the coordinates of his path: LF_ metres ahead of him, LL_ metres right of the middle */
  private locate(p: OnPath, W: CycleWays, L: number, x: number, z: number) { const e = p.dir; let s = p.s; for (let k = 0; k < 2; k++) { this.at(W, p.w, clamp(e > 0 ? s : L - s, 0, L), PT, p.i); s += ((x - PT[0]) * PT[3] + (z - PT[2]) * PT[4]) * e; } this.at(W, p.w, clamp(e > 0 ? s : L - s, 0, L), PT, p.i); LF_ = s - p.s; LL_ = ((x - PT[0]) * -PT[4] + (z - PT[2]) * PT[3]) * e; }
  private posts(c: Agent, p: OnPath) { const Q = p.posts; Q.length = 0; solids(this.T.ctx, c.x + c.tx * 8, c.y, c.z + c.tz * 8, 13, (q, t, broad) => { if (!broad) Q.push(q.pos[0], q.pos[2], t); }); }
  /** Everybody around becomes a strip a…b of the path he must not be in, f metres ahead. He takes the nearest free strip (his own is the right one), and only as much speed as he can lose or steer away in front of whoever is still before his wheel */
  // Even at the edge of the streamed area cycles update every frame.
  // Cars on a long simulation step must not jump across an occupied track.
  private nearby(c: Agent) {
    const sim = this.T.sim;
    const n = sim.around(c.cx, c.cz, 32, TRAFFIC);
    for (let i = 0; i < n; i++) {
      const a = TRAFFIC[i];
      if (a.mode !== Mode.drive || Math.abs(a.y - c.y) > 2.4) continue;
      a.closeT = Math.max(a.closeT, sim.time + 1.1);
      if (!a.near) {
        sim.detail(a, 0);
        a.moved = sim.time;
        a.guard = true;
      }
    }
  }

  private think(c: Agent, p: OnPath, W: CycleWays) {
    this.nearby(c);
    if (p.yielding) {
      if (p.back > 0) { c.want = 0; return; }
      p.yielding = false;
    }
    // Every move would touch somebody, in a bend for example: a step back
    // and once more.
    if (p.hold > 0 && c.still > 15 + (-c.id % 5) && p.turn < 0) { p.back = 1.2; p.yielding = true; c.want = 0; return; }
    const T = this.T, v = c.v, L = this.len(W, p.w), w = this.widthAt(W, p.w, p.dir > 0 ? p.s : L - p.s), dark = T.behave.dark > .3, half = Math.max(.12, w / 2 - .3), keep = Math.min(half, this.side(w)), wait = p.c >= 0, clearance = wait && v < 1 ? .7 : clamp(keep * 2 - .06, .66, .84); let pref = keep; c.lights = dark && (c.kind.role === 'scooter' || hash01(c.seed, 7) < .75) ? 1 : 0;
    p.by = false; let want = (p.v0 - v) * .8, n = 0, lo = -half, hi = half, need = 0, ring = false, crowd = 0, post = false; const lim = (d: number, u: number, gap = .8) => { /* speed u after d metres, `gap` metres before the point */ const r = d - gap; let x: number; if (r < .12) x = u < v ? -2.8 : r > -.15 ? .3 : 0; else { const vt = Math.sqrt(u * u + 2 * r); x = v > vt ? (u * u - v * v) / (2 * r) : (vt - v) * 1.3; } if (x < want) want = x; };
    if (p.turn >= 0) { /* round he goes, at walking pace, unless somebody stands there */ const K = T.walkers; want = (1.2 - v) * 1.5; if (K.n && c.still < 8 && K.near(c.fx + c.tx * .5 + c.tz * .35, c.fz + c.tz * .5 - c.tx * .35, .75, NEAR)) want = -2.8; c.want = want; return; }
    if (this.turn?.w === p.w && p.dir === this.turn.dir && L - p.s > 14 && L - p.s < 45) {
      // Leave the last few metres to the first rider when a cargo trike
      // needs the full width of the turn. Pass back on the wider approach.
      for (const other of this.list) {
        const q = other.path;
        if (other === c || q?.w !== p.w || c.kind.id !== 'bicycle_cargo' && other.kind.id !== 'bicycle_cargo') continue;
        const distance = q.dir === p.dir ? L - q.s : q.s;
        if (distance < 16 && distance < L - p.s) lim(L - p.s - 17, 0);
      }
    }
    if (p.stand > 0) { p.stand -= .12; lim(1, 0); } lim(Math.min(L, p.end) - p.s, 1.3); let face = false, jam = false, beside: Agent | null = null, meet = 1e9;
    for (const o of this.list) { if (o === c || n >= MAXO) continue; const q = o.path as OnPath; let f: number, l: number, u: number, side = 0; if (q.w === p.w && q.turn < 0) { if (q.dir === p.dir) { f = q.s - p.s; l = q.lat; u = o.v; } else { f = L - q.s - p.s; l = -q.lat; u = -o.v; } } else { const dx = o.x - c.x, dz = o.z - c.z; if (dx * dx + dz * dz > 900) continue; this.locate(p, W, L, o.x, o.z); f = LF_; l = LL_; const h = (o.tx * PT[3] + o.tz * PT[4]) * p.dir; u = o.v * h; side = o.v * (o.tz * PT[3] - o.tx * PT[4]) * p.dir; }
      if (f < -2.1 || f > 95 || Math.abs(l) > half + 1.6) continue;
      // Allow passing handlebars to clear the wider bed of a cargo trike.
      const buffer = c.kind.id === 'bicycle_cargo' || o.kind.id === 'bicycle_cargo' ? .22 : .04;
      const both = this.width(c) + this.width(o), oncoming = q.w === p.w && q.dir !== p.dir;
      // On a narrow path the edges are all the room there is.
      const reach = c.hl + o.hl, gap = Math.min(Math.max(clearance, both + buffer), Math.max(both + .04, half * 2 - .08));
      const CL = gap + (!wait && gap < half * 2 - .2 && c.still > 2 && Math.abs(f) < reach + .25 && Math.abs(l - p.lat) < gap + .06 ? .18 : 0); if (Math.abs(f) < reach + .25) { /* beside me: nobody moves into the other */ if (l > p.lat) { hi = Math.min(hi, l - CL); if (u > -.3 && !oncoming) beside = o; /* he turns or sets off and I am in his way */ if (o.still > 5 && c.still > 8 && (q.turn >= 0 || q.go || !wait)) jam = true; } else { lo = Math.max(lo, l + CL); /* two abreast at the kerb: the right one leaves room on the left */ if (wait && !oncoming && v < 1) pref = half; } if (f > 0 && Math.abs(l - p.lat) < gap) { follow_(f - reach, u); /* nose to nose */ if (oncoming && u > -.4) face = true; } continue; } if (f < reach + 1.4 && Math.abs(l - p.lat) < 1.5) p.by = true; if (f < 0) continue; if (u < -.3 && l > -half - .2 && f < meet) meet = f;
      const g = f - reach, dv = p.v0 - u; if (u > -.3 && dv > .6 && g < 9 && !wait && q.turn < 0) need = Math.max(need, Math.min(95, (g + 4.6) / dv * (p.v0 + 4.8))); const t = Math.min(2, g / Math.max(1.2, v - u)), m = l + side * t; OF[n] = g; OA[n] = Math.min(m, side ? l : m) - CL; OB[n] = Math.max(m, side ? l : m) + CL; OV[n] = u; OD[n] = oncoming ? 1 : 0; OK[n++] = 1; }
    const space = .42 + this.width(c), K = T.walkers, nk = K.n ? K.near(c.x + c.tx * 7, c.z + c.tz * 7, 10, NEAR) : 0; for (let i = 0; i < nk && n < MAXO; i++) { const k = NEAR[i]; if (Math.abs(K.y[k] - c.y) > 2.2) continue; this.locate(p, W, L, K.x[k], K.z[k]); const g = LF_ - c.hl - .1, l = LL_; if (g < -c.hl * 2 - .3 || g > 6 + v * 2.4 || Math.abs(l) > half + 2.4) continue; const ul = (K.vz[k] * PT[3] - K.vx[k] * PT[4]) * p.dir, m = l + ul * Math.min(Math.max(0, g) / Math.max(1.2, v), 1.6), a = g < 1.5 ? Math.min(l, m) : m, b = g < 1.5 ? Math.max(l, m) : m; if (b < -half - .66 || a > half + .66) continue; if (g < 0) { /* beside my wheel */ if (l > p.lat) hi = Math.min(hi, l - space + .12); else lo = Math.max(lo, l + space - .12); continue; } crowd++; OF[n] = g; OA[n] = a - space; OB[n] = b + space; OV[n] = (K.vx[k] * PT[3] + K.vz[k] * PT[4]) * p.dir; OD[n] = 0; OK[n++] = 0; if (p.lat > a - space && p.lat < b + space && g > 1 && v > 1.4) ring = true; }
    // poles, trees and benches on the path: the network does not know them
    if (c.dist < 110) { if (Math.abs(p.s - p.postS) > 5) { p.postS = p.s; this.posts(c, p); } const Q = p.posts; for (let i = 0; i < Q.length && n < MAXO; i += 3) { this.locate(p, W, L, Q[i], Q[i + 1]); const g = LF_ - c.hl, r = Q[i + 2] + .42; if (g < -c.hl * 2 - .2 || g > 6 + v * 2.4 || Math.abs(LL_) - r > half) continue; if (g < 0) { if (LL_ > p.lat) hi = Math.min(hi, LL_ - r + .06); else lo = Math.max(lo, LL_ + r - .06); continue; } post = true; OF[n] = g; OA[n] = LL_ - r; OB[n] = LL_ + r; OV[n] = 0; OD[n] = 0; OK[n++] = 0; } }
    // blocks, steps and walls that stand in the path. Where nobody fits through, his way ends and he turns round.
    p.end = Infinity;
    if (c.dist < 75) {
      const f = p.dir > 0, u = f ? p.s : L - p.s, far = Math.min(16, 7 + v * 2.4), a = Math.max(0, Math.floor(u) + (f ? -2 : 2)), wide = STEP / 2 + .12 + (c.kind.id === 'bicycle_cargo' ? .7 /* the canopy */ : this.width(c)); let was = 0;
      this.walls.begin(2);
      for (let j = 0; j < far + 2; j++) {
        const m = f ? a + j : a - j; if (m < 0 || m >= L - 1) { if (f && m >= L - 1 || !f && m < 0) break; continue; }
        const mask = this.walls.get(W, p.w, m, T.sim.time), near = f ? m - u : u - m - 1; if (!mask) { was = 0; continue; }
        // is there a way left for him? Up to 80 cm beside the path he may go
        let x = -half - .8, open = false;
        for (let k = 0; k <= LANES; k++) { const j = f ? k : LANES - 1 - k; if (k < LANES && !(mask >> j & 1)) continue; const l = k < LANES ? (k - HALF) * STEP : 1e3; if (Math.min(half + .8, l - wide) - x > .06) { open = true; break; } x = Math.max(x, l + wide); }
        if (!open) { if (near > .5) { p.end = p.s + near - 1.5; break; } continue; }
        if (near + 1 < -c.hl * 2 - .2 || mask === was && near > 0) continue; was = mask;
        for (let k = 0; k < LANES && n < MAXO; k++) {
          if (!(mask >> k & 1)) continue; let e = k; while (e + 1 < LANES && mask >> (e + 1) & 1) e++;
          const l0 = (f ? k - HALF : HALF - e) * STEP - wide, l1 = (f ? e - HALF : HALF - k) * STEP + wide, g = near - c.hl; k = e;
          if (l0 > half + .8 || l1 < -half - .8) continue;
          if (l0 < half && l1 > -half) post = true;
          if (g < 0) { if (l0 + l1 > p.lat * 2) hi = Math.min(hi, l0 + .06); else lo = Math.max(lo, l1 - .06); continue; }
          OF[n] = g; OA[n] = l0; OB[n] = l1; OV[n] = 0; OD[n] = 0; OK[n++] = 0;
        }
      }
    }
    // He turns to the left there: where a wall leaves no room for that, a few metres earlier.
    if (c.dist < 75 && p.turn < 0) for (let k = 0, E = Math.min(L, p.end); k < 7 && E - p.s < 9; k++, E--) {
      // the metre he turns in and the one his front wheel reaches into
      const m = Math.floor(p.dir > 0 ? E - 1 : L - E); let mask = 0, tightLeft = false;
      for (const q of [m, m + p.dir]) if (q >= 0 && q < L - 1) mask |= this.walls.get(W, p.w, q, T.sim.time);
      for (let q = 0; q < LANES; q++) if (mask >> q & 1 && (q - HALF) * p.dir <= 1) tightLeft = true;
      if (!tightLeft) break; if (E - 1 > p.s + 1) p.end = E - 1;
    }
    // already closer to it than he turns, or something stands before it: he turns where he stands
    if (p.end < L && p.turn < 0 && c.v < .3 && p.s > p.end - (c.still > 1.5 ? 3.5 : 1.25) && this.room(c, W, p)) { p.turn = 0; c.yawT = Math.atan2(c.tx, c.tz); this.stat.turns++; c.want = .5; return; }
    // the strip: his side of the path, else the nearest gap. Whoever overtakes needs the whole way free of those who come towards him
    let to = NaN, best = 1e9, tight = 0, edge = half + .02; const free = (x: number, tight: number) => { for (let i = 0; i < n; i++) { if (x <= OA[i] + tight || x >= OB[i] - tight) continue; const u = OV[i], g = OF[i]; if (OK[i] && u > -.3 && !OD[i]) { if (p.v0 - u > .6 && g < 9 && !wait) return false; } else if (OK[i]) { if (g < Math.max((v - u) * 3 + 2, x < pref - .25 ? need : 0)) return false; } else if (g < 4 + v * 2.4) return false; } return true; }, test = (x: number, tight: number) => { if (x > edge || x < -edge) return; /* past people the nearest gap, otherwise back to the right */ const near = crowd || post, d = Math.abs(x - p.lat) * (near ? 1 : .5) + Math.abs(x - pref) * (near ? .5 : 1) - (Math.abs(x - p.to) < .15 ? .2 : 0); /* nobody changes sides right before somebody who comes towards him; head-on both go right */ for (let i = 0; i < n; i++) if (OD[i] && OF[i] < (v - OV[i]) * 1.8) { const m = (OA[i] + OB[i]) / 2; if (p.lat < m - .2 ? x > m : x < m) return; } if (d < best && free(x, tight)) { best = d; to = x; } };
    for (let k = 0; k < 3 && to !== to; k++) { if (k === 2) {
        // At walking pace, use the edge when pedestrians block the
        // middle. Preserve limits imposed by adjacent riders and cars.
        if (!post && !(crowd && !wait && (c.still > 2 || Math.abs(p.lat) > half))) break;
        edge = half + (post ? .8 : .3);
        if (lo === -half) lo = -edge;
        if (hi === half) hi = edge;
      } const e = tight = k === 1 ? .14 : 0; test(pref, e); test(p.to, e); for (let i = 0; i < n; i++) { test(OA[i] - .03 + e, e); test(OB[i] + .03 - e, e); } if (!crowd && !post) break; if (k && to === to) want = Math.min(want, (.8 - v) * 2); } if (to !== to) { to = clamp(p.lat, lo, hi); for (let i = 0; i < n; i++) if (OK[i] && OV[i] < .01 && OF[i] < 4 + v * 2) { /* no room for both in the middle: each to his own edge, or on past the side he is on */ to = OD[i] && p.lat < (OA[i] + OB[i]) / 2 - .2 ? -half : half; break; } } else if (to < pref - .3 && p.to > to + .3 && need) this.stat.passes++; if (lo > -half || hi < half) p.by = true; to = lo > hi ? (lo + hi) / 2 : clamp(to, lo, hi);
    for (let i = 0; i < n; i++) { const e = OK[i] ? 0 : tight, a = OA[i] + e, b = OB[i] - e, g = OF[i], u = OV[i], in0 = p.lat > a && p.lat < b, in1 = to > a && to < b, over = !in0 && !in1 && (p.lat <= a) !== (to <= a); if (!in0 && !in1 && !over) { if (!OK[i] && g < 5 && Math.min(Math.abs(to - a), Math.abs(to - b)) < .35) lim(g, 2.7, 0); continue; } /* how many metres it takes to get out of his strip */ const d = in1 ? 1e9 : over ? 1e9 : to <= a ? p.lat - a : b - p.lat, run = d / rate(v) + .5, close = run * clamp(1 - u / Math.max(.5, v), 0, 3); if (OK[i] && u > -.3) { if (g < close + .4) follow_(g, u); } else if (OK[i]) { if (g < close + 1 + v) lim(g * .5, 0, .5); } else if (d > 1e8) lim(g, 0, 1.1); else if (g < close + .3) { if (in0 && g < .32) lim(0, 0); else if (g > d + .4) lim(g, .75, .3); else { lim(g, 0, .9); if (c.still > 2 && p.back <= 0) p.back = 1; } } else lim(g, 2.8, 0); }
    if (beside && hi < pref - .3) { /* I am overtaking: back behind him when somebody comes or a street does */ const o = beside as Agent, dv = v - o.v, rest = (o.x - c.x) * c.tx + (o.z - c.z) * c.tz + 2.4; if (wait && !(p.go && o.v < .3 && !(o.path as OnPath).go) || dv < .3 && meet < 40 || meet < rest / Math.max(.3, dv) * (v + 4.8) + 3) want = Math.min(want, v > .3 ? -1.4 : 0); }
    if (c.still > 4 + (-c.id % 3) && p.back <= 0 && p.lat < pref - .45) { /* face to face, and it is me who is on the wrong side */ if (face || jam) p.back = 2.6; for (let i = 0; i < n; i++) if (OK[i] && OV[i] > -.4 && OV[i] <= .01 && OF[i] < 2.5 && p.lat > OA[i] && p.lat < OB[i]) { p.back = 2.6; break; } }
    if (p.back > 0 && hi >= pref - .05 && free(pref, 0)) p.back = 0;
    if (ring && p.bell <= T.sim.time && c.dist < 70) { p.bell = T.sim.time + 4 + c.rng.next() * 3; this.stat.bells++; T.emit('horn', { v: c.veh ?? null, pos: [c.x, c.y + 1, c.z], kind: 'tap', agent: c }); }
    this.streets(c, p, W, L, lim); p.to = to; c.want = want;
    function follow_(gap: number, u: number) { const g = Math.max(.1, gap), s = .5 + Math.max(0, v * .5 + v * (v - Math.max(0, u)) / 2.3), x = .9 * (1 - (v / p.v0) ** 4 - (s / g) ** 2); if (x < want) want = x; } }
  /** streets that cross the path: stop at the kerb until nobody comes, and make oneself seen */
  private streets(c: Agent, p: OnPath, W: CycleWays, L: number, lim: (d: number, u: number, gap?: number) => void) {
    const T = this.T, n0 = W.co[p.w], n1 = W.co[p.w + 1], f = p.dir > 0;
    if (p.c >= 0) {
      const end = f ? W.cross[p.c * 2 + 1] : L - W.cross[p.c * 2];
      if (p.s > end + .5) { p.c = -1; p.go = false; }
    }
    if (p.c < 0) {
      // The two sides of a divided road can both be in sight. Always
      // approach the first crossing in the direction of travel.
      for (let k = 0; k < n1 - n0; k++) {
        const i = f ? n0 + k : n1 - 1 - k;
        const start = f ? W.cross[i * 2] : L - W.cross[i * 2 + 1];
        const d = start - p.s;
        if (d > -.2 && d < 7 + c.v * c.v / 2.2) {
          p.c = i; p.go = false; p.ask = T.sim.time; break;
        }
      }
    }
    if (p.c < 0) return;
    const a = f ? W.cross[p.c * 2] : L - W.cross[p.c * 2 + 1];
    const b = f ? W.cross[p.c * 2 + 1] : L - W.cross[p.c * 2];
    const d = a - p.s, margin = c.hl + .6;
    // If a car noses into the crossing after a rider sets off, both
    // can stop waiting for the other. Walk the bike back a few steps
    // only for a driver actually blocked by it. Every step still runs
    // the same collision check as riding forwards.
    if (c.body && c.still > 2 && d < 2.9 && (p.hold > 0 || !p.go)) {
      const n = T.sim.around(c.cx, c.cz, 9, TRAFFIC);
      for (let i = 0; i < n; i++) {
        const car = TRAFFIC[i];
        if (car.block !== c.body || car.still < 1 || Math.abs(car.y - c.y) > 2.4) continue;
        if (!this.traffic(c, c.cx + c.tx, c.cz + c.tz, c.tx, c.tz, c.hl + 1, this.width(c) + .05, false)) continue;
        p.back = Math.min(2.5, 3.1 - d);
        p.yielding = true;
        p.go = false;
        lim(0, 0);
        return;
      }
    }
    // A cyclist joining a queue on the traffic island must be able to
    // clear the first road completely, including the rear wheel.
    let after = 3;
    const next = f ? p.c + 1 : p.c - 1;
    if (next >= n0 && next < n1) {
      const island = (f ? W.cross[next * 2] : L - W.cross[next * 2 + 1]) - b;
      // Slow on approach to a short refuge so the second kerb is still
      // within braking distance when the rear wheel clears the first.
      if (island < 14) after = 1;
      if (island < 9 && island > margin) lim(b - p.s, Math.sqrt((island - margin) * 1.8), 0);
    }
    if (d > 0 && (!p.go || d > margin)) {
      for (const other of this.list) {
        const q = other.path as OnPath;
        if (other === c || q.w !== p.w || q.dir !== p.dir || q.s <= p.s) continue;
        // Whoever rides on is out of the way by the time I am there; before
        // a short island he may have to stop.
        if (q.s - other.hl + other.v * after < b + c.L + .65) {
          p.go = false;
          lim(d, 0, margin);
          return;
        }
      }
    }
    if (p.go) {
      if (d <= margin || c.v >= 2 || this.soon(p, W, L, a, b, c) >= 1) return;
      p.go = false;
    }
    const t = d / Math.max(2, c.v) + (b - a + 2) / 3.6;
    const z = this.soon(p, W, L, a, b, c);
    const need = t + 1.1 - Math.min(1.2, (T.sim.time - p.ask) * .05);
    if (z > need) { p.go = true; this.stat.crossed++; return; }
    if (d < 7) {
      T.wantsToCross(c, [A3[0], 0, A3[1]], [B3[0], 0, B3[1]], true);
      if (c.v < .2 && c.still < .3) this.stat.waits++;
    }
    lim(d, 0, margin);
  }
  /** seconds until a car is on the strip */
  private soon(p: OnPath, W: CycleWays, L: number, a: number, b: number, c: Agent): number { const u = (s: number) => clamp(p.dir > 0 ? s : L - s, 0, L); this.at(W, p.w, u(a), PT, p.i); A3[0] = PT[0]; A3[1] = PT[2]; this.at(W, p.w, u(b), PT, p.i); B3[0] = PT[0]; B3[1] = PT[2];
    const dx = B3[0] - A3[0], dz = B3[1] - A3[1], d = Math.hypot(dx, dz);
    if (d > .01) {
      const tx = dx / d, tz = dz / d;
      if (this.traffic(c, A3[0] + dx / 2 - tz * p.lat, A3[1] + dz / 2 + tx * p.lat, tx, tz, d / 2, this.width(c) + .08, false)) return 0;
    }
    return this.T.hazardFor(A3[0], A3[1], B3[0], B3[1], .9); }
  // ================================================================= pictures
  private paint(c: Agent, V: any) { if (!V?.far) return; const on = c.inView && c.dist < 300; if (!on) { if (c.far >= 0 && !c.hidden) { c.hidden = true; V.far.set(c.far, c.x, c.y, c.z, 0, 16, 0); } return; } this.T.bridge.stand(c); }
}
/** metres from the outline of a bicycle to a point */
const away = (x: number, z: number, tx: number, tz: number, hl: number, px: number, pz: number) => { const dx = px - x, dz = pz - z, f = Math.max(0, Math.abs(dx * tx + dz * tz) - hl), l = Math.max(0, Math.abs(dz * tx - dx * tz) - .28); return Math.sqrt(f * f + l * l); };
/** metres sideways per metre forwards */
const rate = (v: number) => v < .8 ? .85 : v < 1.6 ? .5 : .3;
const A3 = [0, 0], B3 = [0, 0], MAXO = 24, OF = new Float64Array(MAXO), OA = new Float64Array(MAXO), OB = new Float64Array(MAXO), OV = new Float64Array(MAXO), OK = new Uint8Array(MAXO), /** comes towards him, also while he stands */ OD = new Uint8Array(MAXO); let LF_ = 0, LL_ = 0; const H0 = { x: 0, y: 0, z: 0, tx: 0, tz: 1, cx: 0, cz: 0, i: 0, s: 0, lat: 0 };
