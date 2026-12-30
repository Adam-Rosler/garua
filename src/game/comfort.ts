// What somebody feels on the back seat (or a soup in a delivery bag): brakes, corners, bumps, crashes, speed.
import type { Vehicle } from '../core/types'; import type { Game } from './game'; import { clamp } from '../core/math';
export interface ComfortOpt { /** metres per second² that nobody minds */ ease?: number; /** 1 = ordinary, 3 = a sleeping couple */ touchy?: number; /** speed that starts to worry them, m/s */ calm?: number; /** crash with this severity 0..1 */ onCrash?(k: number): void; onRough?(): void }
export class Comfort {
  /** what was lost since the last take() */ private lost = 0; private lv: number[] | null = null; private lp = 0; private rough = 0; private off: () => void; private cool = 0; /** seconds of pleasant driving in a row */ good = 0; hits = 0;
  constructor(private g: Game, public v: Vehicle, private o: ComfortOpt = {}) { this.off = g.ctx.events.on('vehicleCrash', (e: any) => { if (e.v !== this.v || this.cool > 0) return; const s = e.speed ?? 3; if (s < 1.6) return; this.cool = .8; this.hits++; const k = clamp(s * .035, .04, .7); this.lost += k * .75 * Math.sqrt(this.o.touchy ?? 1); this.good = 0; this.o.onCrash?.(k); }); }
  step(dt: number) {
    const v = this.v; if (dt <= 0 || v.removed) return; if (this.cool > 0) this.cool -= dt; const q = [v.vel?.[0] ?? 0, v.vel?.[1] ?? 0, v.vel?.[2] ?? 0]; if (!this.lv) { this.lv = q; return; } const a = Math.hypot(q[0] - this.lv[0], (q[1] - this.lv[1]) * .7, q[2] - this.lv[2]) / dt; this.lv = q; this.lp += (Math.min(a, 40) - this.lp) * Math.min(1, dt * 7);
    const T = this.o.touchy ?? 1, ease = (this.o.ease ?? 5.2) / Math.sqrt(T), sp = Math.hypot(q[0], q[2]), over = Math.max(0, this.lp - ease), fast = Math.max(0, sp - (this.o.calm ?? 21)); const k = (over * .016 + fast * .005) * T * dt; if (k > 0) { this.lost += k; this.good = 0; this.rough += k; if (this.rough > .035) { this.rough = 0; this.o.onRough?.(); } } else { this.good += dt; this.rough = Math.max(0, this.rough - dt * .01); }
  }
  /** mood points lost since the last call */ take() { const l = this.lost; this.lost = 0; return l; }
  end() { this.off(); }
}
