// The line between a hand and a collar: hangs through when there is slack, straight when the dog pulls. Seven short cylinders, bent like a parabola.
import { IF, type ModelHandle } from '../../gfx/scene'; import type { Yard } from './yard'; import type { Critter } from './critter'; import type { Agent } from '../peds/agent';
const N = 7, A = [0, 0, 0], B = [0, 0, 0], Q = [0, 0, 0, 1], O = [0, 0, 0], S3 = [1, 1, 1], C = [0, 0, 0];
/** turns +z to a unit vector */ const along = (q: number[], x: number, y: number, z: number) => { const w = 1 + z; if (w < 1e-4) { q[0] = 1; q[1] = q[2] = q[3] = 0; return; } const l = Math.sqrt(2 * w); q[0] = -y / l; q[1] = x / l; q[2] = 0; q[3] = l / 2; };
export class Leash {
  private inst: number[] = []; private h: ModelHandle | null = null; private on = false; private col: any = null; private sx = 0; private sz = 0;
  constructor(private Y: Yard, readonly d: Critter, readonly o: Agent, readonly bone: string, /** m */ readonly len: number, private tint: number[]) { }
  /** hand of the owner, wherever the body is drawn */
  private hand(p: number[]): boolean { const G: any = this.Y.P?.gear; if (!G?.socket(this.o, this.bone, p, Q)) return false; const g: any = this.o.has('dog_leash_handle'); if (g) { /* the cord leaves the handle at its front */ const [x, y, z, w] = Q, k = .085; p[0] += 2 * (x * z + w * y) * k; p[1] += 2 * (y * z - w * x) * k; p[2] += (1 - 2 * (x * x + y * y)) * k; } return true; }
  update(dt: number) {
    const Y = this.Y, G = Y.ctx.gfx, S: any = G?.scene, a = this.d.a; if (!S?.addInstance) return; const vis = !!a && a.shown !== false && this.d.dist < 46 && (a.inView !== false || this.d.dist < 8) && this.hand(A); if (!vis) { this.show(false); return; } a.bonePos('leash', B); if (!isFinite(B[0])) { this.show(false); return; }
    if (!this.inst.length) { this.h = Y.P!.gear.models.get('leash'); if (!this.h) return; for (let i = 0; i < N; i++) this.inst.push(S.addInstance(this.h, { pos: A, quat: Q, scale: 1, dynamic: true, tint: [...this.tint, 1], light: [0, 0, 1, 1] })); this.on = true; } this.show(true);
    const dx = B[0] - A[0], dy = B[1] - A[1], dz = B[2] - A[2], D = Math.hypot(dx, dy, dz) || .01, slack = Math.max(0, this.len - D), sag = Math.min(.55, Math.sqrt(3 / 8 * D * Math.min(slack, D * .6))), k = 1 - Math.exp(-dt * 6); this.sx += (-(this.o.vx + this.d.vx) * .018 - this.sx) * k; this.sz += (-(this.o.vz + this.d.vz) * .018 - this.sz) * k; const g = Math.min(A[1], B[1]) > -1e8 ? this.d.y + .012 : -1e9, w = Math.sin(Y.now * 5.3 + this.d.id) * .012; const at = (t: number, o: number[]) => { const u = 4 * t * (1 - t) * sag; o[0] = A[0] + dx * t + (this.sx * 4 + w) * u; o[1] = Math.max(g, A[1] + dy * t - u); o[2] = A[2] + dz * t + (this.sz * 4 - w) * u; };
    at(0, O); for (let i = 0; i < N; i++) { at((i + 1) / N, C); const x = C[0] - O[0], y = C[1] - O[1], z = C[2] - O[2], l = Math.hypot(x, y, z) || 1e-4; along(Q, x / l, y / l, z / l); S3[2] = l * 1.02; S.setTransform(this.inst[i], O, Q, S3); O[0] = C[0]; O[1] = C[1]; O[2] = C[2]; } }
  private show(on: boolean) { if (on === this.on || !this.inst.length) return; this.on = on; for (const i of this.inst) this.Y.ctx.gfx.scene.setFlag(i, IF.HIDDEN, !on); }
  remove() { for (const i of this.inst) this.Y.ctx.gfx.scene.removeInstance(i); this.inst.length = 0; this.col?.remove?.(); }
}
