// The grill as arithmetic: five places over the coals, two sides to every skewer, a brush of marinade, a fan. Drawn and driven by brasa.ts, tested on its own.
import { clamp } from '../../../core/math';
export const GRILL = { y: 1.02, x: [-.62, .06], z: 0 };
export interface Skewer { /** 0 raw, about .92 perfect, 1.5 charcoal; one number per side */ side: [number, number]; down: 0 | 1; glaze: number; on: boolean; /** seconds until a raw one takes the place */ wait: number }
export interface Input { left?: boolean; right?: boolean; turn?: boolean; brush?: boolean; lift?: boolean; fan?: boolean }
export const PLACES = 5, GOOD: [number, number] = [.74, 1.12], CHAR = 1.45, HEAT = [.78, .96, 1.14, .96, .78];
export const sideScore = (v: number) => v < GOOD[0] ? clamp(1 - (GOOD[0] - v) * 1.7, 0, 1) : v > GOOD[1] ? clamp(1 - (v - GOOD[1]) * 2.6, 0, 1) : 1;
export const score = (k: Pick<Skewer, 'side' | 'glaze'>) => clamp((sideScore(k.side[0]) + sideScore(k.side[1])) / 2 * (k.glaze > .15 ? 1 : .86), 0, 1);
export class Grill {
  readonly on: Skewer[]; sel = 2; /** 0.6..1.5, falls by itself */ heat = 1; /** flames after a brush, per place */ readonly flare = new Float32Array(PLACES); private raw(): Skewer { return { side: [0, 0], down: 0, glaze: 0, on: true, wait: 0 }; }
  constructor(readonly pace = 1) { this.on = Array.from({ length: PLACES }, () => this.raw()); this.on.forEach((k, i) => { k.side[0] = [.15, .35, .5, .25, .05][i]; }); }
  /** returns what was lifted off, if anything */
  tick(dt: number, i: Input): { q: number; k: Skewer } | null {
    if (i.left) this.sel = (this.sel + PLACES - 1) % PLACES; if (i.right) this.sel = (this.sel + 1) % PLACES; this.heat = clamp(this.heat + (i.fan ? .5 : -.045) * dt, .6, 1.5); const s = this.on[this.sel]; let out: { q: number; k: Skewer } | null = null;
    if (s.on) { if (i.turn) s.down = s.down ? 0 : 1; if (i.brush && s.glaze < 1) { s.glaze = Math.min(1, s.glaze + .5); this.flare[this.sel] = 1.1; } if (i.lift) { out = { q: score(s), k: { ...s, side: [s.side[0], s.side[1]] } }; s.on = false; s.wait = .9; } }
    for (let n = 0; n < PLACES; n++) { const k = this.on[n], f = this.flare[n] = Math.max(0, this.flare[n] - dt); if (!k.on) { if ((k.wait -= dt) <= 0) this.on[n] = this.raw(); continue; } k.side[k.down] += dt / 7.5 * this.pace * HEAT[n] * this.heat * (f > 0 ? 1.35 : 1) * (k.glaze > 0 ? .92 : 1); k.side[k.down ? 0 : 1] += dt * .004; } return out;
  }
  look(k: Skewer): 'raw' | 'done' | 'burnt' { const m = Math.max(k.side[0], k.side[1]); return m > CHAR ? 'burnt' : k.side[k.down ? 0 : 1] > .5 ? 'done' : 'raw'; }
}
/** what a steady hand would do now: for tests and for the bot */
export function steady(g: Grill): Input {
  const L = g.on, ripe = (k: Skewer) => k.on && k.side[0] >= .84 && k.side[1] >= .84; let want = -1, how: Input = {}; const rank = (k: Skewer) => k.side[k.down];
  L.forEach((k, i) => { if (want < 0 && ripe(k)) { want = i; how = k.glaze > .15 ? { lift: true } : { brush: true }; } }); if (want < 0) { let hot = .86; L.forEach((k, i) => { if (k.on && rank(k) >= hot && k.side[k.down ? 0 : 1] < .84) { hot = rank(k); want = i; how = { turn: true }; } }); } if (want < 0) L.forEach((k, i) => { if (want < 0 && k.on && k.glaze < .1 && k.side[0] > .3) { want = i; how = { brush: true }; } });
  if (want < 0) return { fan: g.heat < .95 }; if (g.sel === want) return how; const d = (want - g.sel + PLACES) % PLACES; return d <= PLACES / 2 ? { right: true } : { left: true };
}
