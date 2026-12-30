// Cheap ropes: hanging signs, sagging cables, tow ropes, police tape, leashes. The visible line is a small XPBD chain (typed arrays, no Jolt bodies);
// what it can hold is one Jolt distance joint between the two ends, so heavy loads neither stretch nor explode it.
import type { V3Like } from '../core/types';
import { LAYER } from '../core/types';
import type { Phys } from './service';

export interface RopeDesc {
  /** first end in world space, and the body it is tied to (0 / nothing = fixed in the world) */ a: V3Like; bodyA?: number;
  /** second end; without `b` it hangs down freely from a */ b?: V3Like; bodyB?: number;
  /** m; default distance × (1 + slack) */ length?: number; slack?: number; segments?: number; /** m */ radius?: number; /** kg per metre */ mass?: number;
  /** N it holds before it snaps; 0 = never */ breakForce?: number; /** 0 = string … 1 = steel cable */ stiff?: number; /** how much the wind moves it, 0..1 */ wind?: number;
  /** lies on the ground and on things (rays, only near the camera); switched on by itself when the rope is cut */ collide?: boolean;
  /** draw it: one small cylinder per segment. Materials: name of a world material or a colour */ draw?: boolean | { material?: string; color?: V3Like }; onBreak?(r: Rope, node: number): void;
}
const SUB = 4;
/** a number from outside, or the default when it is none; kept between lo and hi */
const num = (v: number | undefined, d: number, lo: number, hi: number) => v !== undefined && v === v ? Math.max(lo, Math.min(hi, v)) : d;
export class Rope {
  /** nodes xyz after the last step; first = end a, last = end b */ readonly pos: Float32Array; readonly n: number; /** N */ tension = 0; length: number; dead = false; cutAt = -1; collide: boolean; radius: number; joint = 0;
  private old: Float32Array; private vel: Float32Array; private rest: number; private invA = 0; private invB = 0; private body = [0, 0]; private loc = [[0, 0, 0], [0, 0, 0]]; private inst: number[] = []; private tick = 0; private still = 0; private seg: number; private stiff: number; private windK: number; private kg: number; private limit: number; private onBreak?: RopeDesc['onBreak']; private rin: Float32Array | null = null; private rout: Float32Array | null = null; private far = false; private seed = Math.random() * 100;
  constructor(private P: Phys, o: RopeDesc) {
    let a = o.a, b = o.b; if (!P.sane(a, 'rope') || (b && !P.sane(b, 'rope end'))) { a = [0, 0, 0]; b = undefined; this.dead = true; }
    const D = b ? Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) : 0; this.length = num(o.length, b ? Math.max(.05, D * (1 + num(o.slack, .03, 0, 10))) : 1, .05, 5000); const S = Math.round(num(o.segments, Math.min(24, 4 + this.length / .4), 2, 48)); this.seg = S; this.n = S + 1; this.rest = this.length / S; this.radius = num(o.radius, .008, .0005, .5); this.kg = num(o.mass, .15, .001, 200) * this.rest; this.limit = num(o.breakForce, 0, 0, 1e9); this.stiff = num(o.stiff, .15, 0, 1); this.windK = num(o.wind, 1, 0, 5); this.collide = !!o.collide; this.onBreak = o.onBreak;
    this.pos = new Float32Array(this.n * 3); this.old = new Float32Array(this.n * 3); this.vel = new Float32Array(this.n * 3);
    // starts in its hanging shape: parabola with the right length between the ends, straight down when the end is free
    const h = b ? Math.sqrt(Math.max(0, 3 / 8 * D * (this.length - D))) : 0, vert = b ? Math.abs(b[1] - a[1]) / Math.max(1e-3, D) : 0; for (let i = 0; i <= S; i++) { const t = i / S, k = i * 3; if (b) { this.pos[k] = a[0] + (b[0] - a[0]) * t; this.pos[k + 1] = a[1] + (b[1] - a[1]) * t - 4 * h * t * (1 - t) * (1 - vert * .8); this.pos[k + 2] = a[2] + (b[2] - a[2]) * t; } else { this.pos[k] = a[0]; this.pos[k + 1] = a[1] - this.length * t; this.pos[k + 2] = a[2]; } } this.old.set(this.pos); if (this.dead) return;
    this.tie(0, o.bodyA ?? 0, a); if (b) this.tie(1, o.bodyB ?? 0, b); else this.invB = 1; this.link(); if (o.draw !== false && o.draw !== undefined) this.show(o.draw === true ? {} : o.draw);
  }
  /** ties end 0 (a) or 1 (b) to a body at a world point; body 0 = to the world */
  tie(end: 0 | 1, body: number, at: V3Like) { if (this.dead || !this.P.sane(at, 'rope tie')) return; const l = this.loc[end], k = end ? this.seg * 3 : 0; this.body[end] = this.P.has(body) ? body : 0; if (this.body[end]) { const p = [0, 0, 0], q = [0, 0, 0, 1]; this.P.poseNow(body, p, q); const x = at[0] - p[0], y = at[1] - p[1], z = at[2] - p[2], c = [0, 0, 0]; turn(q, -1, x, y, z, c); l[0] = c[0]; l[1] = c[1]; l[2] = c[2]; } else { l[0] = at[0]; l[1] = at[1]; l[2] = at[2]; } this.pos[k] = at[0]; this.pos[k + 1] = at[1]; this.pos[k + 2] = at[2]; if (end) this.invB = 0; else this.invA = 0; this.still = 0; }
  /** lets go of one end */
  release(end: 0 | 1) { if (this.dead) return; if (end) this.invB = 1; else this.invA = 1; this.body[end] = 0; this.collide = true; this.still = 0; this.unlink(); }
  private link() { this.unlink(); const P = this.P, dyn = (b: number) => b !== 0 && P.motionOf(b) === 'dynamic'; if (this.invA || this.invB || !(dyn(this.body[0]) || dyn(this.body[1]))) return; const [x, y] = this.body, e = this.seg * 3, p = this.pos; if (x === y) return; this.joint = P.joint({ type: 'distance', a: x, b: y, pos2: [p[0], p[1], p[2]], pos: [p[e], p[e + 1], p[e + 2]], min: 0, max: this.length, breakImpulse: this.limit ? this.limit / 60 : 0, spring: this.give() }); if (this.joint) P.onJointBreak(this.joint, () => { this.joint = 0; if (!this.dead) this.cut(1 + Math.floor(Math.random() * (this.seg - 1))); }); }
  /** a rope that can snap also stretches (a tenth of its length at breaking load, steel a fiftieth), so a jerk is a pull and not a blow */
  private give() { if (!this.limit) return undefined; const m = (b: number) => { const k = b ? this.P.mass(b) : Infinity; return k === Infinity ? 0 : 1 / k; }, w = m(this.body[0]) + m(this.body[1]); if (!w) return undefined; return { freq: Math.max(1.5, Math.min(25, Math.sqrt(this.limit / ((.12 - .1 * this.stiff) * Math.max(.3, this.length)) * w) / 6.283)), damp: .25 }; }
  private unlink() { if (this.joint) { const j = this.joint; this.joint = 0; this.P.removeJoint(j); } }
  /** world position of an end */
  private end(e: 0 | 1, o: number[]) { const l = this.loc[e], b = this.body[e]; if (!b) { o[0] = l[0]; o[1] = l[1]; o[2] = l[2]; return true; } if (!this.P.has(b)) return false; this.P.poseNow(b, PP, QQ); turn(QQ, 1, l[0], l[1], l[2], o); o[0] += PP[0]; o[1] += PP[1]; o[2] += PP[2]; return true; }
  /** cuts it at a node (both halves keep hanging from their ends) */
  cut(node = this.seg >> 1) { if (this.cutAt >= 0 || this.dead) return; this.cutAt = Math.round(num(node, this.seg >> 1, 1, this.seg - 1)); this.collide = true; this.still = 0; this.unlink(); if (this.inst[this.cutAt - 1] !== undefined) { this.P.ctx.gfx.scene.removeInstance(this.inst[this.cutAt - 1]); this.inst[this.cutAt - 1] = -1; } try { this.onBreak?.(this, this.cutAt); } catch (e) { console.error('[physics] rope', e); } }
  /** node nearest to a point and its distance */
  nearest(p: V3Like): { node: number; dist: number } { let b = 0, d = 1e9; for (let i = 0; i <= this.seg; i++) { const k = i * 3, e = (this.pos[k] - p[0]) ** 2 + (this.pos[k + 1] - p[1]) ** 2 + (this.pos[k + 2] - p[2]) ** 2; if (e < d) { d = e; b = i; } } return { node: b, dist: Math.sqrt(d) }; }
  /** a push (N·s) at a point: bullets, birds, trucks */
  pluck(p: V3Like, j: V3Like) { if (this.dead || !this.P.sane(p, 'rope pluck') || !this.P.sane(j, 'rope pluck', 1e9)) return; const c = this.nearest(p).node, m = this.kg * 3 + .02; for (let i = Math.max(0, c - 1); i <= Math.min(this.seg, c + 1); i++) for (let a = 0; a < 3; a++) this.vel[i * 3 + a] += Math.max(-25, Math.min(25, j[a] / m)); this.still = 0; }

  step(dt: number) {
    if (this.dead) return; const x = this.pos, v = this.vel, S = this.seg, e = S * 3, P = this.P, cam = P.ctx.view?.pos; this.tick++;
    // far away or at rest: nothing to do (the ends are still watched)
    const d2 = cam ? (x[0] - cam[0]) ** 2 + (x[2] - cam[2]) ** 2 : 0; this.far = d2 > 40000; if (d2 > 6400 && (this.tick & 1)) { this.old.set(x); return; } if (d2 > 6400) dt *= 2;
    let moved = 0; if (!this.invA) { if (!this.end(0, EA)) { this.release(0); } else moved = Math.max(moved, Math.abs(EA[0] - x[0]) + Math.abs(EA[1] - x[1]) + Math.abs(EA[2] - x[2])); } if (!this.invB) { if (!this.end(1, EB)) this.release(1); else moved = Math.max(moved, Math.abs(EB[0] - x[e]) + Math.abs(EB[1] - x[e + 1]) + Math.abs(EB[2] - x[e + 2])); }
    this.old.set(x); const W = P.windNow, w2 = W[0] * W[0] + W[1] * W[1] + W[2] * W[2], calm = w2 * this.windK * this.windK < .3; if (moved > 1e-4) this.still = 0; if ((calm || this.far) && this.still > 40) return;
    const h = dt / SUB, l0 = this.rest, damp = Math.exp(-h * .9), drag = this.windK * Math.min(1, .55 * h * 40 * this.radius / Math.max(.004, this.kg / l0)) , t = P.tick / 60; const ax = x[0], ay = x[1], az = x[2], bx = x[e], by = x[e + 1], bz = x[e + 2]; let peak = 0, speed = 0; const cutN = this.cutAt;
    for (let s = 1; s <= SUB; s++) {
      const f = s / SUB; for (let i = 0; i <= S; i++) { if ((i === 0 && !this.invA) || (i === S && !this.invB)) continue; const k = i * 3, g = .7 + .5 * Math.sin(t * 2.3 + i * .55 + this.seed) + .25 * Math.sin(t * 7.1 + i * 1.3 + this.seed * 2); v[k] = (v[k] + (W[0] * g - v[k]) * drag) * damp; v[k + 1] = (v[k + 1] - 9.81 * h + (W[1] * g - v[k + 1]) * drag) * damp; v[k + 2] = (v[k + 2] + (W[2] * g - v[k + 2]) * drag) * damp; TMP[k] = x[k]; TMP[k + 1] = x[k + 1]; TMP[k + 2] = x[k + 2]; x[k] += v[k] * h; x[k + 1] += v[k + 1] * h; x[k + 2] += v[k + 2] * h; }
      if (!this.invA) { x[0] = ax + (EA[0] - ax) * f; x[1] = ay + (EA[1] - ay) * f; x[2] = az + (EA[2] - az) * f; } if (!this.invB) { x[e] = bx + (EB[0] - bx) * f; x[e + 1] = by + (EB[1] - by) * f; x[e + 2] = bz + (EB[2] - bz) * f; }
      let max = 0; for (let it = 0; it < 3; it++) { const back = it & 1; for (let q = 0; q < S; q++) { const i = back ? S - 1 - q : q; if (i + 1 === cutN) continue; const a = i * 3, b = a + 3, dx = x[b] - x[a], dy = x[b + 1] - x[a + 1], dz = x[b + 2] - x[a + 2], L = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-6, c = L - l0; if (c < 0 && this.stiff < .5) continue; const wa = i === 0 ? this.invA : 1, wb = i + 1 === S ? this.invB : 1, w = wa + wb; if (!w) continue; const m = c / (L * w); if (c > max) max = c; x[a] += dx * m * wa; x[a + 1] += dy * m * wa; x[a + 2] += dz * m * wa; x[b] -= dx * m * wb; x[b + 1] -= dy * m * wb; x[b + 2] -= dz * m * wb; } }
      if (this.stiff > 0) for (let i = 1; i < S; i++) { if (i === cutN || i + 1 === cutN || i - 1 === cutN) continue; const a = i * 3 - 3, b = i * 3 + 3, dx = x[b] - x[a], dy = x[b + 1] - x[a + 1], dz = x[b + 2] - x[a + 2], L = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-6, want = 2 * l0 * (.86 + .14 * this.stiff); if (L >= want) continue; const wa = i === 1 ? this.invA : 1, wb = i + 1 === S ? this.invB : 1, w = wa + wb; if (!w) continue; const m = -Math.min((want - L) * this.stiff * .5, this.stiff * 30 * h * h) / (L * w); /* bending: weaker than friction on the ground, never an explosion of bunched up nodes */ x[a] += dx * m * wa; x[a + 1] += dy * m * wa; x[a + 2] += dz * m * wa; x[b] -= dx * m * wb; x[b + 1] -= dy * m * wb; x[b + 2] -= dz * m * wb; }
      if (!this.invA && !this.invB && cutN < 0) { // a line cannot bow out further than its length allows: under load it is straight, whatever the few passes above left over
        const ux = x[e] - x[0], uy = x[e + 1] - x[1], uz = x[e + 2] - x[2], d = Math.sqrt(ux * ux + uy * uy + uz * uz), L = this.length; if (d > .94 * L) {
          let far = 0; for (let k = 3; k < e; k += 3) { const a = x[k] - x[0], b = x[k + 1] - x[1], c = x[k + 2] - x[2], q = (a * ux + b * uy + c * uz) / (d * d), p = (a - ux * q) ** 2 + (b - uy * q) ** 2 + (c - uz * q) ** 2; if (p > far) far = p; }
          const room = 1.06 * Math.sqrt(.375 * d * Math.max(0, L - d)) + .003 * L; if (far > room * room) { const f = 1 - room / Math.sqrt(far); for (let k = 3; k < e; k += 3) { const a = x[k] - x[0], b = x[k + 1] - x[1], c = x[k + 2] - x[2], q = (a * ux + b * uy + c * uz) / (d * d); x[k] -= (a - ux * q) * f; x[k + 1] -= (b - uy * q) * f; x[k + 2] -= (c - uz * q) * f; } } } }
      peak = Math.max(peak, max); for (let i = 0; i <= S; i++) { if ((i === 0 && !this.invA) || (i === S && !this.invB)) continue; const k = i * 3; for (let a = 0; a < 3; a++) { let q = (x[k + a] - TMP[k + a]) / h; q = q > 40 ? 40 : q < -40 ? -40 : q; v[k + a] = q; } }
    }
    const force = this.joint ? P.jointLoad(this.joint) * 60 : 9.81 * this.kg * S * .5 + peak * 4000; this.tension += (force - this.tension) * .2; if (this.limit && !this.joint && this.cutAt < 0 && this.tension > this.limit) this.cut();
    if (this.collide && d2 < 3600) this.touch(dt);
    // rest = the nodes really stay where they are (gravity and floor cancel)
    const o = this.old, lim = (.04 * dt) ** 2; for (let k = 0; k <= e; k += 3) { const a = x[k] - o[k], b = x[k + 1] - o[k + 1], c = x[k + 2] - o[k + 2], q = a * a + b * b + c * c; if (q > speed) speed = q; } this.still = speed < lim ? this.still + 1 : 0;
  }
  /** nodes against the world: one short ray per moving node */
  private touch(dt: number) {
    const n = this.n, P = this.P, x = this.pos, o = this.old, v = this.vel; this.rin ??= new Float32Array(n * 8); this.rout ??= new Float32Array(n * 8); const I = this.rin, R = this.rout, r = this.radius + .012; let m = 0; for (let i = 0; i < n; i++) { const k = i * 3, q = m * 8, dx = x[k] - o[k], dy = x[k + 1] - o[k + 1], dz = x[k + 2] - o[k + 2], L = Math.hypot(dx, dy, dz); if (L < 1e-5) { I[q] = o[k]; I[q + 1] = o[k + 1] + .05; I[q + 2] = o[k + 2]; I[q + 3] = 0; I[q + 4] = -.05 - r; I[q + 5] = 0; } else { const e = (L + r) / L; I[q] = o[k]; I[q + 1] = o[k + 1] + .02; I[q + 2] = o[k + 2]; I[q + 3] = dx * e; I[q + 4] = dy * e - .02 - r * .5; I[q + 5] = dz * e; } I[q + 6] = LAYER.world | LAYER.vehicle; I[q + 7] = 0; m++; }
    P.rays(m, I, R); for (let i = 0; i < n; i++) { const q = i * 8, k = i * 3, f = R[q + 1]; if (!R[q] || f >= 1 || (i === 0 && !this.invA) || (i === this.seg && !this.invB)) continue; const nx = R[q + 2], ny = R[q + 3], nz = R[q + 4]; const deep = r - ((x[k] - I[q] - I[q + 3] * f) * nx + (x[k + 1] - I[q + 1] - I[q + 4] * f) * ny + (x[k + 2] - I[q + 2] - I[q + 5] * f) * nz); if (deep <= 0) continue; // out of the surface, then Coulomb friction: short moves stick, long ones lose a fixed amount
      let dx = x[k] + nx * deep - o[k], dy = x[k + 1] + ny * deep - o[k + 1], dz = x[k + 2] + nz * deep - o[k + 2]; const dn = dx * nx + dy * ny + dz * nz; dx -= dn * nx; dy -= dn * ny; dz -= dn * nz; const L = Math.hypot(dx, dy, dz), g = Math.max(0, 1 - 11 * dt * dt / (L + 1e-9)); x[k] = o[k] + dx * g + dn * nx; x[k + 1] = o[k + 1] + dy * g + dn * ny; x[k + 2] = o[k + 2] + dz * g + dn * nz;
      const vn = v[k] * nx + v[k + 1] * ny + v[k + 2] * nz; if (vn < 0) { v[k] -= vn * nx; v[k + 1] -= vn * ny; v[k + 2] -= vn * nz; } v[k] *= g; v[k + 1] *= g; v[k + 2] *= g; }
  }
  /** nodes at the render time of this frame (xyz each) */
  render(out: Float32Array | number[]) { const t = this.P.ctx.time.alpha, a = this.old, b = this.pos; for (let i = 0; i < this.n * 3; i++) out[i] = a[i] + (b[i] - a[i]) * t; return out; }

  private show(o: { material?: string; color?: V3Like }) {
    const g = this.P.ctx.gfx; if (!g) return; const M = g.mats as any, name = 'rope-' + (o.material ?? (o.color ? [...o.color].map(v => Math.round(v * 255)).join('-') : 'steel')); const mat = o.material && M.world?.[o.material] !== undefined ? M.world[o.material] : M.define({ name, baseColor: o.color ? [o.color[0], o.color[1], o.color[2], 1] : [.035, .035, .038, 1], roughness: .62, metalness: 0 });
    const h = g.scene.registerModel(name, [[tube(6, mat)], [tube(3, mat)]], [18, 160]); for (let i = 0; i < this.seg; i++) this.inst.push(g.scene.addInstance(h, { pos: [0, 0, 0], dynamic: true } as any)); this.present(true);
  }
  present(force = false) {
    if (!this.inst.length || (this.far && !force)) return; const t = this.P.ctx.time.alpha, a = this.old, b = this.pos, S = this.P.ctx.gfx.scene, r = this.radius; let x0 = a[0] + (b[0] - a[0]) * t, y0 = a[1] + (b[1] - a[1]) * t, z0 = a[2] + (b[2] - a[2]) * t;
    for (let i = 0; i < this.seg; i++) {
      const k = i * 3 + 3, x1 = a[k] + (b[k] - a[k]) * t, y1 = a[k + 1] + (b[k + 1] - a[k + 1]) * t, z1 = a[k + 2] + (b[k + 2] - a[k + 2]) * t, dx = x1 - x0, dy = y1 - y0, dz = z1 - z0, L = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-6, id = this.inst[i];
      if (id >= 0) { // shortest turn from +Y to the segment
        const ux = dx / L, uy = dy / L, uz = dz / L; if (uy < -.9999) { QQ[0] = 1; QQ[1] = QQ[2] = QQ[3] = 0; } else { const w = 1 + uy, l = 1 / Math.sqrt(uz * uz + ux * ux + w * w); QQ[0] = uz * l; QQ[1] = 0; QQ[2] = -ux * l; QQ[3] = w * l; }
        PP[0] = (x0 + x1) / 2; PP[1] = (y0 + y1) / 2; PP[2] = (z0 + z1) / 2; SS[0] = SS[2] = r; SS[1] = L * 1.02; S.setTransform(id, PP, QQ, SS);
      } x0 = x1; y0 = y1; z0 = z1;
    }
  }
  remove() { if (this.dead) return; this.dead = true; this.unlink(); for (const i of this.inst) if (i >= 0) this.P.ctx.gfx.scene.removeInstance(i); this.inst.length = 0; this.P.ropes.delete(this); }
}
const PP = [0, 0, 0], QQ = [0, 0, 0, 1], SS = [1, 1, 1], EA = [0, 0, 0], EB = [0, 0, 0], TMP = new Float32Array(200);
/** o = q·v (dir 1) or q⁻¹·v (dir −1) */
function turn(q: number[], dir: 1 | -1, x: number, y: number, z: number, o: number[]) { const a = q[0] * dir, b = q[1] * dir, c = q[2] * dir, w = q[3], tx = 2 * (b * z - c * y), ty = 2 * (c * x - a * z), tz = 2 * (a * y - b * x); o[0] = x + w * tx + b * tz - c * ty; o[1] = y + w * ty + c * tx - a * tz; o[2] = z + w * tz + a * ty - b * tx; }
/** open tube along Y, radius 1, height 1 */
function tube(n: number, mat: number) { const p: number[] = [], m: number[] = [], u: number[] = [], x: number[] = []; for (let i = 0; i <= n; i++) { const a = i / n * Math.PI * 2, c = Math.cos(a), s = Math.sin(a); p.push(c, -.5, s, c, .5, s); m.push(c, 0, s, c, 0, s); u.push(i / n, 0, i / n, 1); } for (let i = 0; i < n; i++) { const a = i * 2; x.push(a, a + 1, a + 2, a + 2, a + 1, a + 3); } return { pos: new Float32Array(p), nrm: new Float32Array(m), uv: new Float32Array(u), idx: new Uint32Array(x), mat }; }
