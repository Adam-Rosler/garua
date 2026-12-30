// The stolen thing. One object that changes hands: victim, thief, air, ground, player, victim.
import type { Actor, V3Like } from '../../../core/types';
import type { Scr } from '../../script';
import type { L, P3 } from '../../types';
import { quat } from '../../../core/math';
import { T, floorAt } from '../../util';
import { wear } from './wear';

export type LootKind = 'phone' | 'purse' | 'wallet';
export type Where = 'hand' | 'put' | 'air' | 'ground' | 'gone';
export const NAME: Record<LootKind, L> = { phone: T('el celular', 'the phone'), purse: T('la cartera', 'the purse'), wallet: T('tu billetera', 'your wallet') };
/** how it sits in a fist: offset and turn in the frame of the grip socket */
export const GRIP: Record<LootKind, { pos: number[]; quat: number[] }> = {
  // the screen looks out of the palm (+X of the grip), long side towards the thumb
  phone: { pos: [.012, .012, .012], quat: [0, Math.SQRT1_2, 0, Math.SQRT1_2] }, purse: { pos: [0, 0, 0], quat: [0, 0, 0, 1] }, wallet: { pos: [.012, .012, .012], quat: [0, Math.SQRT1_2, 0, Math.SQRT1_2] },
};
/** height of the origin above the ground when it lies there, and how it lies */
const REST: Record<LootKind, { h: number; pitch: number }> = { phone: { h: .007, pitch: -Math.PI / 2 }, purse: { h: .386, pitch: 0 }, wallet: { h: .011, pitch: -Math.PI / 2 } };

/** the hand a clip is about */
export const handFor = (a: Actor, clip: string): 'l' | 'r' => { const v = (a as any).svc, c = v?.resolve?.(clip, a.sex); return c && v.lib.hand(c) < 0 ? 'l' : 'r'; };

export class Loot {
  where: Where = 'gone'; side: 'l' | 'r' = 'r'; who: Actor | null = null; private att: any = null; private inst = -1; private p: P3 = [0, 0, 0]; private stopAir: (() => void) | null = null;
  constructor(private s: Scr, readonly kind: LootKind, readonly tint = 'black') { s.f.defer(() => this.remove()); }
  private get model() { return wear(this.s.ctx, this.kind, this.tint); }
  get pos(): V3Like { return this.where === 'hand' && this.who ? this.who.pos : this.p; }
  private clear() { this.stopAir?.(); this.stopAir = null; this.att?.remove?.(); this.att = null; if (this.inst >= 0) { this.s.ctx.gfx?.scene?.removeInstance(this.inst); this.inst = -1; } this.who = null; }
  hold(a: Actor, side: 'l' | 'r' = 'r') {
    this.clear(); this.where = 'hand'; this.who = a; this.side = side; const m = this.model, g = GRIP[this.kind];
    if (m) { this.att = (a as any).attach?.(m, 'grip_' + side, g.pos, g.quat); if (this.att && this.kind === 'purse') this.att.up = 1; }
  }
  /** lies or stands somewhere: seat of a car, table */
  put(p: V3Like, yaw = 0, pitch = 0) { this.clear(); this.where = 'put'; this.p = [p[0], p[1], p[2]]; this.show(quat.euler([0, 0, 0, 1], yaw, pitch, 0)); }
  private show(q: any) {
    const sc = this.s.ctx.gfx?.scene, m = this.model; if (!sc || !m) return;
    if (this.inst < 0) this.inst = sc.addInstance(m, { pos: this.p, quat: q, dynamic: true }); else sc.setTransform(this.inst, this.p, q, 1);
  }
  /** flies in an arc, bounces once and stays where the player can reach it */
  toss(from: V3Like, vel: V3Like) {
    this.clear(); this.where = 'air'; this.p = [from[0], from[1], from[2]]; const v = [vel[0], vel[1], vel[2]], r = REST[this.kind]; let spin = 0, hops = 0, t = 0; const yaw = Math.atan2(v[0], v[2]);
    const spinQ = () => quat.euler([0, 0, 0, 1], yaw + spin * .4, r.pitch + spin, 0); this.show(spinQ());
    this.stopAir = this.s.f.every(dt => {
      t += dt; v[1] -= 9.81 * dt; for (let i = 0; i < 3; i++) this.p[i] += v[i] * dt; const g = floorAt(this.s.ctx, this.p[0], this.p[2], from[1] + .4) + r.h; spin += dt * (this.kind === 'purse' ? 1.5 : 9) * (hops ? .4 : 1);
      if (this.p[1] <= g) { this.p[1] = g; this.s.sfx(this.kind === 'purse' ? 'bag_rustle' : 'box_drop', this.p, { gain: this.kind === 'purse' ? .8 : .35, pitch: this.kind === 'purse' ? .9 : 1.7 }); if (hops++ || t > 4) { this.where = 'ground'; this.stopAir = null; this.show(quat.euler([0, 0, 0, 1], yaw, r.pitch, 0)); return false; } v[1] = Math.abs(v[1]) * .28; v[0] *= .45; v[2] *= .45; }
      this.show(spinQ());
    });
  }
  get loose() { return this.where === 'ground' || this.where === 'air'; }
  remove() { this.clear(); this.where = 'gone'; }
}
