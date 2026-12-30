// The stolen wheel is the wheel of that very car: the damage system takes it off, here it is carried, dropped, thrown and put back.
import type { Actor, V3Like, Vehicle } from '../../../core/types';
import type { Scr } from '../../script';
import type { P3 } from '../../types';
import { LAYER } from '../../../core/types';
import { quat } from '../../../core/math';
import { ahead, d2, floorAt } from '../../util';

const Q = [0, 0, 0, 1], P0 = [0, 0, 0];
export class Tyre {
  by: Actor | Vehicle | null = null; private e: any = null; private p: P3 = [0, 0, 0]; private off: (() => void) | null = null; on = true;
  constructor(private s: Scr, readonly v: Vehicle, readonly i: number) { s.f.defer(() => { this.release(); this.fit(); }); }
  private get ph(): any { return this.s.ctx.physics; }
  private get w(): any { return this.v.spec?.wheels?.[this.i] ?? { pos: [-.75, .31, -1.3], r: .31, w: .2 }; }
  get r(): number { return this.w.r ?? .31; }
  /** middle of the hub in the world */
  get hub(): P3 { const V: any = this.v, w = this.w.pos, o = [0, 0, 0]; if (V.toWorldNow) { V.toWorldNow(o, w[0], w[1], w[2]); return [o[0], o[1], o[2]]; } return ahead(this.v.pos, this.v.yaw ?? 0, w[2], -w[0], w[1]); }
  /** where somebody kneels to work on it, and which way they look */
  get place(): { pos: P3; yaw: number } { const sd = Math.sign(this.w.pos[0]) || 1, y = (this.v.yaw ?? 0) + sd * Math.PI / 2, h = this.hub, p: P3 = [h[0] + Math.sin(y) * .68, h[1], h[2] + Math.cos(y) * .68]; p[1] = floorAt(this.s.ctx, p[0], p[2], this.v.pos[1] + 1); return { pos: p, yaw: y + Math.PI }; }
  /** where it is now */
  get pos(): V3Like { if (this.by) return this.by.pos; if (this.e && this.ph?.has?.(this.e.body)) { this.ph.pose(this.e.body, P0, Q); this.p = [P0[0], P0[1], P0[2]]; } return this.p; }
  /** comes off the hub */
  take(): void {
    if (!this.on) return; this.on = false; this.p = this.hub; const C = (this.v as any).S?.crash; if (!C?.wheelOff) return;
    const n = C.loose.length; C.wheelOff(this.v, this.i, null, null); this.e = C.loose.length > n ? C.loose[C.loose.length - 1] : null; if (this.e) this.s.f.every(() => { if (!this.e) return false; this.e.t = 0; });
  }
  private hold(who: Actor | Vehicle, pose: () => { p: V3Like; q: number[] }) {
    this.release(); this.by = who; const P = this.ph, b = this.e?.body; if (b && P?.setMotion) { P.setMotion(b, 'kinematic'); P.setLayer?.(b, LAYER.debris, 0); }
    this.off = this.s.f.every(() => { if (!b || !P?.has?.(b)) return; const t = pose(); P.setPose(b, t.p, t.q); P.wake?.(b); });
  }
  /** in both arms in front of the belly, face outwards */
  carry(a: Actor) {
    const A: any = a, sd = Math.sign(this.w.pos[0]) || 1; if (a.gait) (a.gait as any).style = 'carry'; const c = [0, 0, 0];
    this.hold(a, () => {
      const y = a.yaw ?? 0, h = Number.isFinite(A.pos[1]) ? A.pos[1] : 0; let up = h + .98; try { A.bonePos?.('pelvis', c); if (Number.isFinite(c[1]) && c[1] > h + .3) up = c[1] + .14; } catch { }
      const p = ahead([a.pos[0], up, a.pos[2]], y, .36), x = this.r * .82; A.ikL = ahead(p, y, -.02, -x, -.06); A.ikR = ahead(p, y, -.02, x, -.06);
      return { p, q: quat.euler([0, 0, 0, 1], y - Math.PI / 2 + (sd > 0 ? 0 : Math.PI), 0, 0) as any };
    });
  }
  /** on the back seat of the getaway car */
  stow(c: Vehicle) { this.hold(c, () => { const o = [0, 0, 0], V: any = c; if (V.toWorld) V.toWorld(o, 0, .78, -.82); else { const p = ahead(c.pos, c.yaw ?? 0, -.8, 0, .8); o[0] = p[0]; o[1] = p[1]; o[2] = p[2]; } return { p: o, q: quat.euler([0, 0, 0, 1], (c.yaw ?? 0) + Math.PI / 2, 0, .5) as any }; }); }
  private release() { this.off?.(); this.off = null; const a: any = this.by; if (a) { this.p = [a.pos[0], a.pos[1], a.pos[2]]; if (a.kind !== 'vehicle') { a.ikL = a.ikR = null; if (a.gait) a.gait.style = undefined; } } this.by = null; }
  /** lets go: rolls and tumbles by itself */
  drop(vel: V3Like, from?: V3Like) {
    const at = from ?? (this.by ? ahead(this.by.pos, this.by.yaw ?? 0, .5, 0, .9) : this.pos); this.release(); this.p = [at[0], floorAt(this.s.ctx, at[0], at[2], at[1]) + this.w.w / 2, at[2]];
    const P = this.ph, b = this.e?.body; if (!b || !P?.has?.(b)) return; P.setLayer?.(b, LAYER.debris); P.setMotion?.(b, 'dynamic'); P.setPose(b, at, undefined); P.setVel(b, [vel[0], vel[1], vel[2]], [vel[2] / this.r * .5, .4, -vel[0] / this.r * .5]); P.wake?.(b);
  }
  /** back on the car, everything as it was */
  fit() { if (this.on) return; this.release(); this.on = true; this.e = null; if (!this.v.removed) (this.v as any).repair?.(1); }
  near(p: V3Like, r: number) { return d2(this.pos, p) < r; }
}
