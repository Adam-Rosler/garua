// The picture behind the title menu: slow drone flights over the real city, one place after another. The next place streams in while the current one is on screen.
import type { Game } from './game'; import type { P3 } from './types'; import { floorAt } from './util'; import { clamp, lerp, smooth } from '../core/math';
interface Flight { id: string; /** centre that has to be there before the shot starts */ at: P3; r: number; tod: number; weather: string; dur: number; /** x, height above ground/sea at `at`, z */ a: P3; b: P3; la: P3; lb: P3; fov: number }
/** heights are absolute metres (sea = 0, malecón ≈ 71, Kennedy ≈ 86) */
const FLIGHTS: Flight[] = [
  { id: 'marea', at: [-834, 71, 606], r: 130, tod: 17.95, weather: 'haze', dur: 26, a: [-912, 77, 700], b: [-878, 84, 706], la: [-836, 74.5, 606], lb: [-800, 75, 640], fov: 40 },
  { id: 'kennedy', at: [-95, 86, -20], r: 110, tod: 19.35, weather: 'haze', dur: 24, a: [-176, 100, 66], b: [-150, 108, 88], la: [-90, 90, 2], lb: [-70, 90, -30], fov: 42 },
  { id: 'costa', at: [-1000, 5, 760], r: 150, tod: 18.75, weather: 'haze', dur: 26, a: [-1210, 34, 880], b: [-1140, 30, 950], la: [-880, 52, 640], lb: [-820, 46, 720], fov: 38 },
  { id: 'faro', at: [-1230, 69, 259], r: 120, tod: 20.1, weather: 'garua', dur: 24, a: [-1268, 74, 306], b: [-1252, 79, 318], la: [-1231, 82, 259], lb: [-1228, 84, 256], fov: 44 },
  { id: 'villena', at: [-738, 71, 676], r: 130, tod: 6.6, weather: 'haze', dur: 26, a: [-700, 60, 792], b: [-742, 66, 806], la: [-742, 68, 676], lb: [-736, 74, 660], fov: 38 },
];
export class TitleCam {
  /** the flight on screen, for whoever wants to borrow its picture */ static now: TitleCam | null = null; private guest: (() => void) | null = null;
  on = false; private i = 0; private t = 0; private f: Flight = FLIGHTS[0]; private next: Flight | null = null; private ready = false; private veil = 0; private warming = false; private leaving = false; private release: (() => void) | null = null; private env0: { ts: number } | null = null; 
  constructor(private g: Game) { }
  static first() { return FLIGHTS[0]; }
  /** again: from the first flight, the one of the still */
  start(again = false) {
    if (this.on) return; this.on = true; if (again) this.i = 0; TitleCam.now = this; const c = this.g.ctx, e = c.env; this.env0 = { ts: e.timeScale }; e.timeScale = 12; this.go(FLIGHTS[this.i]); const cam: any = c.camera; this.release = this.g.cine.take(); (c.player as any)?.lock?.('title'); c.ui?.hud(false); (c.audio as any)?.music?.('title', .85); this.shoot(); c.player?.ent?.setVisible?.(false);
  }
  private shoot() { (this.g.ctx.camera as any)?.script?.((_t: number, v: any) => { this.write(v); return this.on; }); }
  /** The character creator films its own scene: flights, hours and curtains stand still until it calls the returned function. `ended` runs when the game leaves the title in the meantime. */
  lend(ended: () => void): () => void {
    this.guest = ended; this.veil = 0; const P: any = this.g.ctx.gfx?.post; if (P?.fade) P.fade = [0, 0, 0, 0];
    return () => { if (this.guest !== ended) return; this.guest = null; if (!this.on) return; this.g.ctx.env.timeScale = 12; this.shoot(); this.i = FLIGHTS.indexOf(this.f); this.go(this.f); };
  }
  private go(f: Flight) { this.f = f; this.t = 0; this.leaving = false; const e = this.g.ctx.env; e.setTime(f.tod); e.setWeather(f.weather, 0); (this.g.ctx.camera as any)?.cut?.(); this.g.ctx.gfx?.resetHistory?.(); this.i = (this.i + 1) % FLIGHTS.length; this.next = FLIGHTS[this.i]; this.ready = this.warming = false;
  }
  private warm(n: Flight) {
    this.warming = true;
    const w = this.g.ctx.world, B: any = this.g.ctx.buildings;
    Promise.all([w?.whenReady?.(n.at, n.r), B?.whenReady?.(n.at, n.r)]).catch(() => {}).then(() => {
      if (this.on && this.next === n) this.ready = true;
    });
  }
  private write(v: any) { const f = this.f, u = Math.min(1, this.t / f.dur), k = u * u * (3 - 2 * u) * .5 + u * .5; const p = [0, 1, 2].map(i => lerp(f.a[i], f.b[i], k)), l = [0, 1, 2].map(i => lerp(f.la[i], f.lb[i], k)); const g = floorAt(this.g.ctx, p[0], p[2]); if (Number.isFinite(g)) p[1] = Math.max(p[1], g + 2.2); const s = this.t; l[0] += Math.sin(s * .21) * .5; l[1] += Math.sin(s * .17 + 1) * .3; const d = [l[0] - p[0], l[1] - p[1], l[2] - p[2]], n = Math.hypot(d[0], d[1], d[2]) || 1; for (let i = 0; i < 3; i++) { v.pos[i] = p[i]; v.fwd[i] = d[i] / n; } v.fov = f.fov / 57.2958; v.up = undefined; }
  /** real seconds */
  update(dt: number) {
    if (!this.on || this.guest || this.g.ctx.engine?.title?.idle()) return; this.t += dt;
    if (this.next && !this.warming && this.t >= 6) this.warm(this.next);
    if (!this.leaving && this.t > this.f.dur && this.ready) this.leaving = true; const want = this.leaving ? 1 : 0; this.veil = clamp(this.veil + Math.sign(want - this.veil) * Math.min(Math.abs(want - this.veil), dt / (want ? 1.1 : 1.6)), 0, 1); const P: any = this.g.ctx.gfx?.post; if (P?.fade) { const a = smooth(0, 1, this.veil); P.fade = [.012, .022, .026, a]; } if (this.leaving && this.veil >= 1 && this.next) this.go(this.next);
    if (!this.g.ctx.camera?.script) this.write(this.g.ctx.view);
  }
  stop() { if (!this.on) return; this.on = false; const guest = this.guest; this.guest = null; guest?.(); const c = this.g.ctx; if (this.env0) c.env.timeScale = this.env0.ts; const P: any = c.gfx?.post; if (P?.fade) P.fade = [0, 0, 0, 0]; c.camera?.script?.(null as any); this.release?.(); this.release = null; (c.player as any)?.unlock?.('title'); c.ui?.hud(true); c.player?.ent?.setVisible?.(true); c.world && (c.world as any).focus?.(null); (c.audio as any)?.music?.(null); this.next = null; }
}
