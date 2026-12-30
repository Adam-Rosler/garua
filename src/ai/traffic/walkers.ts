// People as drivers see them: everybody on foot near the camera with position and velocity, what pedestrians ask the traffic (is the road free? may I cross?), and the way from a driver's path to a person.
import type { Ctx } from '../../core/types'; import { Grid } from './geom'; import { Agent, Mode, Why } from './agent'; import { timeTo, type Sim } from './sim'; import { LanePoint } from '../nav/graph'; import { S_GREEN } from '../nav/signals'; import type { Traffic } from './index';
const CAP = 1024, TP = new LanePoint(), QW = new Int32Array(CAP), NB: Agent[] = [];
/** samples of a path: S and position of the front bumper */
export const MAXP = 40; export const PS = new Float64Array(MAXP), PPX = new Float64Array(MAXP), PPZ = new Float64Array(MAXP); export const STEPP = 2;
/** a pedestrian at the kerb who would like to cross from a to b */
export interface Ask { who: any; ax: number; az: number; bx: number; bz: number; /** since, last call */ t0: number; t: number; marked: boolean }

export class Walkers {
  n = 0; readonly x = new Float32Array(CAP); readonly z = new Float32Array(CAP); readonly y = new Float32Array(CAP); readonly vx = new Float32Array(CAP); readonly vz = new Float32Array(CAP); /** 1 player, 2 lying on the ground */ readonly flag = new Uint8Array(CAP); readonly ref: any[] = new Array(CAP).fill(null); readonly grid = new Grid(8, 11, CAP); private t = 0; private last = new WeakMap<object, number[]>(); readonly asks: Ask[] = []; private ctx: Ctx; private ped: any[] = []; private cache = new Map<number, { t: number; v: number }>(); private had = 0;
  constructor(readonly T: Traffic) { this.ctx = T.ctx; }
  private put(x: number, y: number, z: number, vx: number, vz: number, ref: any, fl: number) { const i = this.n; if (i >= CAP) return; this.x[i] = x; this.y[i] = y; this.z[i] = z; this.vx[i] = vx; this.vz[i] = vz; this.ref[i] = ref; this.flag[i] = fl; this.grid.put(i, x, z); this.n++; }
  /** ten times a second */
  update(dt: number) {
    if ((this.t -= dt) > 0) return; const step = .1 - this.t; this.t = .1; this.n = 0; const now = this.T.sim.time, e = this.T.bridge.eye, A: any = this.ctx.actors, P: any = this.ctx.peds, R = this.T.bridge.tier.near + 25, pl: any = this.ctx.player?.ent; void step;
    const one = (h: any) => { if (!h || h.removed || h.seat || h.brain === 'traffic' && h.seat) return; const p = h.pos, dx = p[0] - e.x, dz = p[2] - e.z; if (dx * dx + dz * dz > R * R) return; let vx = 0, vz = 0; const o = this.last.get(h); if (o) { const d = now - o[2]; if (d > .02 && d < .6) { vx = (p[0] - o[0]) / d; vz = (p[2] - o[1]) / d; const l = Math.hypot(vx, vz); if (l > 9) { vx = vz = 0; } vx = o[3] + (vx - o[3]) * .5; vz = o[4] + (vz - o[4]) * .5; } o[0] = p[0]; o[1] = p[2]; o[2] = now; o[3] = vx; o[4] = vz; } else this.last.set(h, [p[0], p[2], now, 0, 0]); this.put(p[0], p[1], p[2], vx, vz, h, (h === pl ? 1 : 0) | (h.ragdoll || h.alive === false ? 2 : 0)); };
    if (A?.people) for (const h of A.people) one(h); if (pl && !(A?.people as Set<any>)?.has?.(pl) && !(this.ctx.player as any).vehicle) one(pl);
    if (P?.near) { const L = this.ped; try { P.near(e.x, e.z, Math.min(R, 190), L); } catch { L.length = 0; } for (const a of L) if (!a.actor && isFinite(a.x)) this.put(a.x, a.y ?? 0, a.z, a.vx ?? 0, a.vz ?? 0, a, 0); }
    for (let i = this.n; i < this.had; i++) { this.grid.del(i); this.ref[i] = null; } this.had = this.n; for (let i = this.asks.length - 1; i >= 0; i--) if (now - this.asks[i].t > 1.6) { this.asks[i] = this.asks[this.asks.length - 1]; this.asks.pop(); } if (this.cache.size > 400) this.cache.clear();
  }
  /** people around a point, indices into the arrays */
  near(x: number, z: number, r: number, out: Int32Array): number { const n = this.n ? this.grid.query(x, z, r, QW) : 0; let m = 0; for (let i = 0; i < n && m < out.length; i++) { const k = QW[i]; if (k < this.n && (this.x[k] - x) ** 2 + (this.z[k] - z) ** 2 < r * r) out[m++] = k; } return m; }
  /** the way of the leading bumper ahead of a; returns the number of samples */
  path(a: Agent, H: number): number {
    if (a.backing?.active) {
      const path = a.backing, lead = path.reverse ? -a.hl : a.hl;
      const end = Math.min(a.S + H, path.limit(a), a.end);
      let n = 0;
      for (let s = a.S; n < MAXP; s = Math.min(end, s + 1)) {
        const p = path.sample(a, s, TP);
        PS[n] = s;
        PPX[n] = p.x + lead * p.tx;
        PPZ[n++] = p.z + lead * p.tz;
        if (s >= end) break;
      }
      return n;
    }
    const S = this.T.sim, g = S.g; let i = a.cur, n = 0; const P = TP; P.i = a.hint; for (let k = 0; k < MAXP; k++) { const s = a.S + k * STEPP; if (s > a.S + H + STEPP || s > a.end + .5) break; i = a.segAt(s, i); const q = a.segs[i]; if (s > q.b + .5) break; g.point(q.l, s - q.o, P, S.offAt(a, s, q)); PS[n] = s; PPX[n] = P.x; PPZ[n++] = P.z; } return n; }
  /** metres along the path of a until it crosses the line A→B, −1 = it does not. Uses the samples of path() */
  crossAt(a: Agent, n: number, ax: number, az: number, bx: number, bz: number): number { const rx = bx - ax, rz = bz - az; for (let k = 1; k < n; k++) { const px = PPX[k - 1], pz = PPZ[k - 1], qx = PPX[k] - px, qz = PPZ[k] - pz, d = qx * rz - qz * rx; if (Math.abs(d) < 1e-6) continue; const t = ((ax - px) * rz - (az - pz) * rx) / d, u = ((ax - px) * qz - (az - pz) * qx) / d; if (t >= -.02 && t <= 1.02 && u >= -.12 && u <= 1.12) return PS[k - 1] + t * (PS[k] - PS[k - 1]) - a.S; } return -1; }
  // ================================================================= asked by pedestrians
  /** seconds until a vehicle crosses the strip A→B; Infinity = go. Whoever is stopping for the crossing does not count */
  hazard(ax: number, az: number, bx: number, bz: number, half = .4): number {
    const sim = this.T.sim; if (!sim) return Infinity; const key = (Math.round(ax * 2) * 73856093 ^ Math.round(az * 2) * 19349663 ^ Math.round(bx * 2) * 83492791 ^ Math.round(bz * 2) * 41) | 0, c = this.cache.get(key); if (c && sim.time - c.t < .12) return c.v; let best = Infinity; const mx = (ax + bx) / 2, mz = (az + bz) / 2, L = Math.hypot(bx - ax, bz - az) || 1, n = sim.around(mx, mz, 62, NB);
    for (let i = 0; i < n; i++) { const a = NB[i]; if (a.mode === Mode.parked || a.mode === Mode.dead) continue; const v = a.v, dx = mx - a.cx, dz = mz - a.cz, f = (dx * a.tx + dz * a.tz) * (a.backing?.reverse ? -1 : 1), d = Math.hypot(dx, dz); if (f < -a.hl - L / 2 - 1 && v < 12 && d > a.hl + L / 2 + 2) continue; if (d > a.hl + L / 2 + 4 + v * 5 + (v < 1 ? 6 : 0)) continue;
      /* stands on it */ if (this.over(a, ax, az, bx, bz, half)) { if (v > .3) { best = 0; break; } continue; } const m = this.path(a, Math.min(64, v * 5 + 14)); const D = this.crossAt(a, m, ax, az, bx, bz); if (D < -.5 || (D < 0 && D > -1e-9)) continue; if (D < 0) continue;
      // A driver stopped for a rider will not accelerate through that
      // rider. Predicting a launch here traps both at the same crossing.
      if (v < .15 && a.still > .65 && (a.why === Why.body || a.why === Why.obstacle) &&
          a.block?.hard && this.T.cycle?.list.some(c => c.body === a.block && c.v < .2 &&
            Math.hypot(c.cx - mx, c.cz - mz) < L / 2 + 2)) continue;
      if (a.yieldS >= 0 && a.yieldS - a.S < D + 1 && a.yieldT > sim.time) continue; const q = a.claims.find(k => k.go <= k.in); if (q && q.sl - a.S < D + .6 && (v < .4 || v * v / (2 * Math.max(.3, q.sl - a.S)) < 3.4) && !(q.sg >= 0 && sim.sig.group(q.sj, q.sg) === S_GREEN && v > .4)) continue; if (v < .3 && (a.why === Why.leader || a.why === Why.stop || a.why === Why.ped || a.stopFor > 0) && a.gap < D + 3) continue; const t = Math.max(0, D - half) / Math.max(v, .1) < 99 ? timeTo(Math.max(0, D - half), v, 1.5, Math.max(a.v0, 3)) : 99; if (t < best) best = t; }
    // vehicles without a lane: the player, police in a chase, somebody rolling away
    for (const v of this.T.bridge.others()) { const p = v.pos, u = v.vel, sp = Math.hypot(u[0], u[2]); if (sp < .8) continue; const tx = u[0] / sp, tz = u[2] / sp; const rx = bx - ax, rz = bz - az, d = tx * rz - tz * rx; if (Math.abs(d) < .05) continue; const t = ((ax - p[0]) * rz - (az - p[2]) * rx) / d, k = ((ax - p[0]) * tz - (az - p[2]) * tx) / d, hw = 1.2 / L; if (k < -hw || k > 1 + hw || t < -3) continue; const s = Math.max(0, t - 2.4) / sp; if (s < best) best = s; }
    this.cache.set(key, { t: sim.time, v: best }); return best; }
  /** does the body of a stand on the strip? */
  private over(a: Agent, ax: number, az: number, bx: number, bz: number, half: number): boolean { const lx = (ax - a.cx) * a.tx + (az - a.cz) * a.tz, ly = (az - a.cz) * a.tx - (ax - a.cx) * a.tz, mx = (bx - a.cx) * a.tx + (bz - a.cz) * a.tz, my = (bz - a.cz) * a.tx - (bx - a.cx) * a.tz, H = a.hl + half, W = a.hw + half; let t0 = 0, t1 = 1; for (const [p, d, h] of [[lx, mx - lx, H], [ly, my - ly, W]]) { if (Math.abs(d) < 1e-6) { if (Math.abs(p) > h) return false; continue; } let u = (-h - p) / d, w = (h - p) / d; if (u > w) { const x = u; u = w; w = x; } if (u > t0) t0 = u; if (w < t1) t1 = w; if (t0 > t1) return false; } return true; }
  /** somebody waits at the kerb */
  ask(who: any, a: ArrayLike<number>, b: ArrayLike<number>, marked = true) { const t = this.T.sim?.time ?? 0; for (const q of this.asks) if (q.who === who) { q.ax = a[0]; q.az = a[2]; q.bx = b[0]; q.bz = b[2]; q.t = t; return; } if (this.asks.length < 64) this.asks.push({ who, ax: a[0], az: a[2], bx: b[0], bz: b[2], t0: t, t, marked }); }
}
