// Sitting down on benches, chairs, walls and steps, and getting up again. The body follows the root track of the clip, so hips and seat meet exactly.
import { LAYER, type V3Like } from '../core/types';
import { clamp, sat, smooth, wrapAngle } from '../core/math';
import { ease, fromYaw, rest } from './util';
import type { Mode, Player, State } from './player';
export interface SeatSpec { /** floor point under the hips of the sitting person */ pos: V3Like; /** direction they look */ yaw: number; h?: number; /** loop to use instead of the usual ones */ clip?: string;
  /** Physics body of the furniture, if present. */ body?: number;
  /** Settle directly at a nearby seat while this script still owns a full fade. */
  underCover?: () => boolean;
  /** called when the lead gets up */ onStand?(): void }
const DOWN = ['$_sit_down_chair_01', '$_sit_down_chair_left', '$_sit_down_chair_right'], UP = ['$_sit_stand_up_chair_01', '$_sit_stand_up_chair_left', '$_sit_stand_up_chair_right'], IDLE = ['$_sit_chair_idle_neutral_01', '$_sit_chair_idle_relaxed_01', '$_sit_chair_idle_neutral_02', '$_sit_chair_idle_look_around', '$_sit_chair_breathe_01', '$_sit_chair_idle_waiting_01'];
/** seat height the clips were made for */ const SEAT_Y = .505;
export class Seat implements State {
  readonly name = 'seat'; readonly mode: Mode = 'foot'; private s!: SeatSpec; private phase: 'down' | 'sit' | 'up' = 'down'; private t = 0; private done: (() => void) | null = null; private up: (() => void) | null = null; active = false; since = 0; private clip = ''; private a = 0; private b = 1; private k = 1; private y0 = 0; private o = [0, 0, 0]; private err = [0, 0, 0, 0]; private idle = 0; private idleT = 0; private q = [0, 0, 0]; private want: number | null = null; private dy = 0;
  constructor(private P: Player) { }
  /** where one has to stand for a clip that ends on the seat */
  private start(name: string, o: SeatSpec): { p: number[]; yaw: number } | null { const P = this.P, c = P.clip(name), s = c ? P.span(c) : null; if (!s) return null; const S = P.bodyScale, y = wrapAngle(o.yaw - s.end[3]), p = fromYaw(y, -s.end[0] * S, -s.end[2] * S, [0, o.pos[1] as number, 0], o.pos); return { p, yaw: y }; }
  private room(p: number[], r = .22): boolean { const P = this.P, ph = P.ctx.physics; if (!ph) return true; for (const y of [.75, 1.3]) for (const b of ph.overlap([p[0], p[1] + y, p[2]], r, LAYER.world | LAYER.vehicle | LAYER.dynamic | LAYER.glass)) if (b !== P.char?.body) return false; return true; }
  /** A deep or curved seat can extend into the animation's start point.
   * Adjust only the walking target. The original root track still ends at
   * the exact seat, and a different obstruction still blocks the approach. */
  private approach(p: number[], seat: SeatSpec): number[] {
    const P = this.P, ph = P.ctx.physics;
    if (!ph || !seat.body) return p;
    const dx = p[0] - seat.pos[0], dz = p[2] - seat.pos[2], d = Math.hypot(dx, dz);
    if (d < .1) return p;
    const u = dx / d, v = dz / d;
    const origin = [p[0] + .5 * u, p[1] + .38, p[2] + .5 * v];
    const hit = ph.sphereCast(origin, [-u, 0, -v], .5, .28, LAYER.solid, P.char?.body);
    if (hit?.body !== seat.body || hit.dist <= 0) return p;
    const shift = clamp(.5 - hit.dist - .1, 0, .24);
    return [p[0] + u * shift, p[1], p[2] + v * shift];
  }
  async sit(o: SeatSpec): Promise<void> {
    const P = this.P;
    if (o.underCover) {
      // A scripted position is valid only for this transition. It must be
      // next to the character and must never replace an in-progress move.
      if (P.state !== P.foot || P.vitals.dead || !o.underCover() ||
          !(Math.hypot(P.p[0] - o.pos[0], P.p[1] - o.pos[1], P.p[2] - o.pos[2]) < 1.1)) return;
      P.intent.cancel();
      this.s = o;
      this.clip = '';
      P.go(this);
      return;
    }
    if (P.state === this) await this.stand();
    if (P.state !== P.foot || P.vitals.dead) return;
    let best: { p: number[]; yaw: number } | null = null, name = '', bc = 1e9;
    for (const n of DOWN) { const c = this.start(n, o); if (!c || !this.room(c.p)) continue; const x = c.p[0] - P.p[0], z = c.p[2] - P.p[2], d = Math.hypot(x, z), cost = d + .35 * Math.abs(wrapAngle(c.yaw - (d > .5 ? Math.atan2(x, z) : P.y1))) + (n === DOWN[0] ? 0 : .3); if (cost < bc) { bc = cost; best = c; name = P.clip(n)!; } }
    if (!best) {
      best = { p: fromYaw(o.yaw, 0, .44, [0, o.pos[1] as number, 0], o.pos), yaw: o.yaw };
      if (!this.room(best.p)) return;
      name = P.clip([DOWN[0], 'sit_down']) ?? '';
    }
    // A .28 m capsule meets a bench about .12 m before the front clip's
    // origin. Allow that final blend, keeping the authored seat anchor.
    const ok = await P.intent.drive(this.approach(best.p, o), { stop: .15, speed: 1.5, yaw: best.yaw, timeout: 6, user: true });
    if (!ok || P.state !== P.foot || !this.room(best.p)) return;
    this.s = o; this.clip = name; this.y0 = best.yaw; this.o = best.p; return new Promise(r => { this.done = r; P.go(this); });
  }
  stand(): Promise<void> { if (this.P.state !== this || this.phase === 'up') return Promise.resolve(); return new Promise(r => { this.up = r; this.leave(); }); }
  begin() {
    const P = this.P;
    this.phase = 'down'; this.t = 0; this.active = true; this.since = 0; P.crouching = false;
    const e: any = P.ent;
    e.seatH = this.s.h ?? .45;
    this.dy = e.chair ? 0 : clamp(e.seatH - SEAT_Y * P.bodyScale, -.13, .16);
    if (this.s.underCover) {
      const p = this.s.pos;
      P.place(p[0], p[1] + this.dy, p[2], this.s.yaw, 1);
      this.settled();
      return;
    }
    const s = this.clip ? P.span(this.clip) : null;
    this.a = s?.a ?? 0; this.b = s?.b ?? 1.1; this.k = clamp((this.b - this.a) / 1.75, 1, 1.75);
    this.err = [P.p[0] - this.o[0], P.p[1] - this.o[1], P.p[2] - this.o[2], wrapAngle(P.y1 - this.y0)];
    if (this.clip) P.play(this.clip, { fade: .25, from: this.a, speed: this.k, hold: true });
  }
  private settled() {
    const P = this.P;
    this.phase = 'sit'; this.idleT = 6; this.idle = (P.ctx.time.frame >> 3) % IDLE.length;
    P.base(this.s.clip ? [this.s.clip, IDLE[0]] : IDLE[this.idle], { fade: this.s.underCover ? 0 : .5, force: true });
    const d = this.done; this.done = null; d?.();
  }
  end() { const P = this.P; this.active = false; (P.ent as any).seatH = undefined; P.base(null, { fade: .3 }); this.s?.onStand?.(); this.done?.(); this.done = null; this.up?.(); this.up = null; }
  private leave(dir: number | null = null) {
    const P = this.P; if (this.phase === 'up') return; this.phase = 'up'; this.t = 0; const d = dir === null ? 0 : wrapAngle(dir - this.s.yaw), order = Math.abs(d) < .9 ? [0, 1, 2] : d > 0 ? [1, 0, 2] : [2, 0, 1]; let c = P.clip(UP[order[0]]); for (const i of order) { const n = P.clip(UP[i]), s = n ? P.span(n) : null; if (!s) continue; const S = P.bodyScale, e = fromYaw(this.s.yaw, s.end[0] * S, s.end[2] * S, [0, P.p[1] + .05, 0], this.s.pos); if (!this.room(e, .2)) continue; c = n; break; }
    this.clip = c ?? ''; const s = c ? P.span(c) : null; this.a = s?.a ?? 0; this.b = s?.b ?? 1; this.k = clamp((this.b - this.a) / 1.25, 1, 1.7); this.y0 = this.s.yaw; if (c) P.play(c, { fade: .22, from: this.a, speed: this.k, hold: true });
  }
  fixed(dt: number) {
    const P = this.P, s = this.s, I = P.intent, S = P.bodyScale, q = this.q; this.t += dt; const seat = s.pos as number[]; P.gait(0, 0, 0, 0, 'sit');
    if (this.phase === 'sit') { this.since += dt; P.place(seat[0], seat[1] + this.dy, seat[2], s.yaw, dt); P.stamina = Math.min(1, P.stamina + dt / 6); if (!s.clip && (this.idleT -= dt) <= 0) { this.idleT = 7 + 8 * ((this.idle * .618) % 1); this.idle++; P.base(IDLE[this.idle % IDLE.length], { fade: .7 }); } if (this.since > .5 && (I.mag > .5 || I.useTap || I.jumpT < .15 || I.enterTap) && !P.locked) { I.useTap = I.enterTap = false; I.jumpT = 9; this.leave(I.mag > .5 ? I.yaw : null); } return; }
    // on the root track of the clip
    const T = (this.b - this.a) / this.k, u = Math.min(this.b, this.a + this.t * this.k), r = this.clip ? P.rootAt(this.clip, u) : null, down = this.phase === 'down', e = down ? 1 - ease.soft(sat(this.t / .45)) : 0; let x: number, y: number, z: number, yaw: number;
    if (r) { const o = down ? this.o : seat; fromYaw(this.y0, r[0] * S, r[2] * S, q, o); x = q[0]; z = q[2]; yaw = this.y0 + r[3]; } else { const k = ease.soft(sat(this.t / T)), f = down ? .44 * (1 - k) : .42 * k; fromYaw(s.yaw, 0, f, q, seat); x = q[0]; z = q[2]; yaw = s.yaw; }
    y = seat[1] + this.dy * (down ? smooth(.35, .8, this.t / T) : 1 - smooth(.25, .7, this.t / T)); P.place(x + this.err[0] * e, y + this.err[1] * e, z + this.err[2] * e, yaw + this.err[3] * e, dt); if (this.t < T) return;
    if (down) this.settled(); else { P.go(P.foot, { speed: I.mag > .4 ? .6 : 0, dir: I.mag > .4 ? I.yaw : P.y1 }); P.unplay(.25); }
  }
}
void rest;
