// What lies on the carriageway and is neither a vehicle nor a person: rubble, a fallen lamp post, a tree, crates from a lorry. Near the viewer every driver looks along his own lane a few times a second; what he finds
// becomes a body of the simulation. From then on everybody treats it like a broken-down car: change lanes in time, drive round it when the other side is free, turn back when nobody gets through.
import { LAYER } from '../../core/types'; import { LanePoint, LF } from '../nav/graph'; import { Agent, Mode, type Body } from './agent'; import type { Traffic } from './index';
export interface Thing { /** body of the physics */ id: number; b: Body; x: number; z: number; /** seconds until somebody has to see it again */ t: number }
const P = new LanePoint(), A = [0, 0, 0], D = [0, 0, 0], Q = [0, 0, 0, 1], V = [0, 0, 0], O = [0, 0, 0], HIT: any = { point: [0, 0, 0], normal: [0, 0, 0], dist: 0, body: 0, surface: 0, entity: null, sub: 0 }, MASK = LAYER.world | LAYER.dynamic | LAYER.debris, MAX = 48;
export class Litter {
  readonly all = new Map<number, Thing>(); private i = 0; private due = 0; private t = 0; private side = 0; stat = { looks: 0, found: 0, gone: 0, ms: 0 };
  constructor(private T: Traffic) { }
  private get ph(): any { return this.T.ctx.physics; }
  update(dt: number) {
    const ph = this.ph, R = this.T.bridge.real; if (!ph?.raycast || !ph.bounds || !(dt > 0)) return; const t0 = performance.now(); this.due = Math.min(12, this.due + R.length * dt / .42); while (this.due >= 1 && R.length) { this.due--; this.i = (this.i + 1) % R.length; this.look(R[this.i]); } if ((this.t -= dt) <= 0) { this.t = .4; this.check(); } this.stat.ms += (performance.now() - t0 - this.stat.ms) * .05; }
  /** along the lane as far as I need to stop: by turns left, in the middle and right, at the height of a bumper and just above the road */
  private look(a: Agent) {
    if (a.mode !== Mode.drive && a.mode !== Mode.sim || a.dist > 150 || a.free || !a.segs.length) return; const S = this.T.sim, g = S.g, H = Math.min(44, a.v * a.v / 5 + a.v * .9 + 8), n = Math.max(1, Math.ceil(H / 9)); this.stat.looks++; this.side = (this.side + 1) % 6; const w = (this.side % 3 - 1) * a.hw * .72, up = this.side < 3 ? .5 : .17; let i = a.cur, f = false; P.i = a.hint;
    for (let k = 0; k <= n; k++) { const s = a.S + (k ? H * k / n : .15); if (s > a.end) return; i = a.segAt(s, i); const q = a.segs[i]; if (g.flags[q.l] & (LF.bridge | LF.tunnel) && a.dist > 60) return; g.point(q.l, Math.max(0, Math.min(g.len[q.l], s - q.o)), P, S.offAt(a, s, q) + w); const y = (k ? P.y : a.y + a.g * (a.wb / 2 + a.of)) + up; if (f) { D[0] = P.x - A[0]; D[1] = y - A[1]; D[2] = P.z - A[2]; const L = Math.hypot(D[0], D[1], D[2]); if (L > .5) { D[0] /= L; D[1] /= L; D[2] /= L; const h = this.ph.raycast(A, D, L, MASK, undefined, HIT); if (h && this.met(h, a, y - up)) return; } } f = true; A[0] = P.x; A[1] = y; A[2] = P.z; } }
  /** true when it is something one has to drive round */
  private met(h: any, a: Agent, y: number): boolean {
    const id = h.body; if (!id) return false; const T = this.all.get(id); if (T) { for (const q of this.all.values()) if (Math.abs(q.x - T.x) + Math.abs(q.z - T.z) < 9) q.t = 25; return true; } if (!this.solid(id, h.user) || !this.add(id, h.point, a, y)) return false;
    /* where one thing lies there are mostly more */ const L: number[] | null = this.ph.overlap?.([h.point[0], y + .5, h.point[2]], 5, LAYER.dynamic | LAYER.debris) ?? null; if (L) for (const k of L) if (!this.all.has(k) && this.solid(k, null)) this.add(k, null, a, y); return true; }
  /** boxes, cones and bags are driven over or pushed away */
  private solid(id: number, u: any): boolean { const m = this.ph.mass(id); return isFinite(m) ? m >= 14 : !!u && !!(u.rubble || u.cliff || u.debris); }
  private add(id: number, at: ArrayLike<number> | null, a: Agent, y: number): boolean { if (this.all.size >= MAX) return false; const b = this.T.sim.addBody({ a: null, ent: { litter: true, wreck: true, body: id }, hard: true }), q: Thing = { id, b, x: 0, z: 0, t: 25 }; if (!this.shape(q, at, a, y)) { this.T.sim.removeBody(b); return false; } this.all.set(id, q); this.stat.found++; return true; }
  /** outline on the road; false when it is flat enough to drive over it, or hangs in the air */
  private shape(q: Thing, at: ArrayLike<number> | null, a: Agent | null, y = NaN): boolean {
    const B = this.ph.bounds(q.id), b = q.b; if (!B) return false; const ex = (B.max[0] - B.min[0]) / 2, ez = (B.max[2] - B.min[2]) / 2; b.y = B.min[1]; if (B.max[1] < y + .14 || B.min[1] > y + 2.2) return false;
    if (ex > 3.6 && ez > 3.6) { /* a big heap: only the piece somebody has seen */ if (at) { b.x = at[0] + (a ? a.tx : 0) * 1.3; b.z = at[2] + (a ? a.tz : 0) * 1.3; b.hl = b.hw = 1.5; b.tx = 0; b.tz = 1; } else if (b.x === 0 && b.z === 0) return false; } else { b.x = (B.max[0] + B.min[0]) / 2; b.z = (B.max[2] + B.min[2]) / 2; b.tx = 0; b.tz = 1; b.hl = Math.max(.15, ez); b.hw = Math.max(.15, ex);
      /* a post or a trunk that lies askew: its long axis tells the direction */ if (ex > .4 && ez > .4) { this.ph.poseNow?.(q.id, O, Q); let best = .9; for (let k = 0; k < 3; k++) { const x = k === 0 ? 1 - 2 * (Q[1] * Q[1] + Q[2] * Q[2]) : k === 1 ? 2 * (Q[0] * Q[1] - Q[3] * Q[2]) : 2 * (Q[0] * Q[2] + Q[3] * Q[1]), z = k === 0 ? 2 * (Q[0] * Q[2] - Q[3] * Q[1]) : k === 1 ? 2 * (Q[1] * Q[2] + Q[3] * Q[0]) : 1 - 2 * (Q[0] * Q[0] + Q[1] * Q[1]), n = Math.hypot(x, z); if (n < .8) continue; const c = (Math.abs(x) * ex + Math.abs(z) * ez) / (n * Math.hypot(ex, ez)); if (c > .985 && c > best && Math.hypot(ex, ez) > 1) { best = c; b.tx = x / n; b.tz = z / n; b.hl = Math.hypot(ex, ez); b.hw = .28; } } } }
    this.ph.vel?.(q.id, V); const v = Math.hypot(V[0], V[2]); b.vx = v > .3 ? V[0] : 0; b.vz = v > .3 ? V[2] : 0; q.x = b.x; q.z = b.z; this.T.sim.put(b); return true; }
  /** still there? */
  private check() { const e = this.T.bridge.eye, ph = this.ph; for (const q of this.all.values()) { const m = ph.has(q.id) ? ph.mass(q.id) : -1; q.t -= .4; if (m < 0 || q.t <= 0 || Math.hypot(q.x - e.x, q.z - e.z) > 240) { this.drop(q); continue; } if (isFinite(m) && (ph.awake?.(q.id) ?? true) && !this.shape(q, null, null)) this.drop(q); } }
  private drop(q: Thing) { this.all.delete(q.id); (q.b as any).removed = true; this.T.sim.removeBody(q.b); this.stat.gone++; }
  clear() { for (const q of [...this.all.values()]) this.drop(q); }
}
