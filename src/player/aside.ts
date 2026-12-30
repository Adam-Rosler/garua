// Whoever is loaded does not stand inside a vehicle. A save holds the place of the player, and for somebody at the wheel that is the seat: loading put
// them on foot into the bodywork. The physics then presses the two apart at tens of metres per second, and that counted as being hit by the car.
import { LAYER, type Vehicle } from '../core/types';
import { dimsOf, toLocal } from './board';
import type { Player } from './player';

/** half the width of a standing person; how far outside the outline one still counts as inside (mirrors reach beyond the bodywork) */
const BODY = .28, EDGE = .1;
export class Aside {
  constructor(private P: Player) { }
  /** seconds left in which a vehicle that lies over the player does not hurt; ends as soon as they stand free */
  private left = 0; private free = 0;
  get settling() { return this.left > 0; }
  /** somebody has just been put somewhere */
  watch(seconds = 8) { this.left = Math.max(this.left, seconds); this.free = 0; }

  private near(p: ArrayLike<number>, r: number): Vehicle[] {
    const c = this.P.ctx; (c.vehicles as any)?.parking?.wakeNear?.(p, r);
    return ([...(c.ents?.near?.(p as number[], r + 8, 'vehicle') ?? [])] as Vehicle[]).filter(v => !v.removed && (v.type as string) !== 'glider' && !(v as any).ghost);
  }
  /** the vehicle that somebody standing at p (feet) would be inside of. Boats and helicopters have decks to stand on: there only the solid parts count */
  over(p: ArrayLike<number>): Vehicle | null {
    const ph = this.P.ctx.physics, l = [0, 0];
    for (const v of this.near(p, 6)) {
      const D = dimsOf(v), up = p[1] - (v.pos[1] as number); if (up > D[1] - .3 || up < -1.6) continue;
      toLocal(v, p, l); if (Math.abs(l[0]) > D[0] / 2 + EDGE || Math.abs(l[1]) > D[2] / 2 + EDGE) continue;
      if ((v as any).craft && ph && ![.4, .9, 1.45].some(h => ph.overlap([p[0], p[1] + h, p[2]], BODY, LAYER.vehicle).includes(v.body as number))) continue;
      return v;
    }
    return null;
  }
  /** a free place on the ground beside v, the nearest side first; off the carriageway if there is one */
  beside(v: Vehicle, p: ArrayLike<number>): number[] | null {
    const P = this.P, D = dimsOf(v), l = toLocal(v, p, [0, 0]), s = l[0] < 0 ? -1 : 1, z = Math.max(-D[2] / 2 + .4, Math.min(D[2] / 2 - .4, l[1])), spots: number[][] = [];
    for (const d of [.55, 1, 1.6]) { const w = D[0] / 2 + d, e = D[2] / 2 + d; for (const k of [0, -1.1, 1.1]) spots.push([s * w, z + k], [-s * w, z + k]); spots.push([0, -e], [0, e]); }
    let other: number[] | null = null;
    for (const [x, q] of spots) { const o = [0, 0, 0]; if (!P.ride.room(v, x, q, o) || !P.fits(o[0], o[1] + .03, o[2]) || this.over(o)) continue; if (!this.carriageway(o)) return o; other ??= o; }
    return other;
  }
  private carriageway(p: number[]) { const l: any = (this.P.ctx.nav as any)?.lane?.(p); return !!l?.pos && Math.hypot(l.pos[0] - p[0], l.pos[2] - p[2]) < 1.7; }
  /** p itself, or the free place beside the vehicle that covers it. null = no room anywhere around it */
  clear(p: ArrayLike<number>): number[] | null {
    let q = [p[0], p[1], p[2]]; for (let k = 0; k < 4; k++) { const v = this.over(q); if (!v) return q; const s = this.beside(v, q); if (!s) return null; q = s; } return this.over(q) ? null : q;
  }

  /** a saved vehicle has its place at once and its body later: wait for those around p */
  private async solid(p: ArrayLike<number>) {
    const V: any = this.P.ctx.vehicles; if (!V?.models?.load) return;
    const L = this.near(p, 6).filter(v => (v as any).model?.state !== 'ready'); if (!L.length) return;
    await Promise.race([Promise.all(L.map(v => Promise.resolve(V.models.load((v as any).model.id, 8)).catch(() => { }))), new Promise(r => setTimeout(r, 9000))]);
  }
  /** Loading, first half, before the player is put anywhere: the vehicle they were saved in, at the wheel. Saves do not say so, but the place is the seat itself.
   *  Somebody beside a car is at least half a metre from it. Along the road there is more play: the place is the drawn one, up to a tick behind a fast car. */
  async expect(at: ArrayLike<number>): Promise<void> {
    this.watch(); this.wheel = null; if (!Number.isFinite(at[1])) return; const body = this.P.char; await this.solid(at); if (body !== this.P.char) return; const T = [0, 0, 0], Q = [0, 0, 0, 1], a = [0, 0], b = [0, 0]; let best: Vehicle | null = null, d = 1;
    for (const v of this.near(at, 6)) {
      const o: any = v; if (!o.touched || o.model?.state !== 'ready' || o.locked || o.script || o.wreck || o.mode === 'rail' || v.seats?.[0] || !o.seatPose || !v.spec?.seats?.length) continue;
      o.seatPose(0, T, Q); toLocal(v, T, a); toLocal(v, at, b); const x = Math.abs(a[0] - b[0]), z = Math.abs(a[1] - b[1]);
      if (x < .3 && z < .8 && Math.abs(T[1] - at[1]) < 1.2 && x + z < d) { d = x + z; best = v; }
    }
    this.wheel = best; if (best || this.over(at)) (body as any)?.enable(false); // it would push the vehicle away meanwhile
  }
  private wheel: Vehicle | null = null;
  /** Second half, on firm ground: back at the wheel, or beside whatever stands there */
  async settle(): Promise<void> {
    const P = this.P, wheel = this.wheel; this.wheel = null; if (wheel && !wheel.removed) await P.ride.enter(wheel, 0, { instant: true });
    if (P.vehicle) { this.left = 0; return; }
    const q = this.clear(P.p); if (q && q.some((x, i) => x !== P.p[i])) { P.warp(q, P.y1); P.cam.snap(); } (P.char as any)?.enable(true);
  }

  /** every fixed step while somebody is still being put down */
  fixed(dt: number) {
    if (this.left <= 0) return; const P = this.P; if (P.state === P.hold) return; this.left -= dt;
    if (P.state !== P.foot) { this.left = 0; return; }
    if (!this.over(P.p)) { if ((this.free += dt) > .35) this.left = 0; return; }
    this.free = 0; const q = this.clear(P.p); if (q) P.warp(q, P.y1);
  }
}
