// Cutscene cameras: shot lists with dolly paths, tracked subjects, lens and focus moves; free scripts; and the flight over the roofs between the two leads.
import { LAYER, type Entity } from '../../core/types';
import type { RView } from '../../gfx/renderer';
import { clamp, sat, smooth, wrapAngle } from '../../core/math';
import { Spring3, ease, fbm1, spline } from '../util';
import type { CameraRig } from './index';
import { aimAt, copyPose, dirOf, mixPose, pose, type Pose } from './pose';
/** a place: world point, a thing that moves, or a function */ export type Mark = ArrayLike<number> | Entity | (() => ArrayLike<number>);
export interface ShotDef { from: Mark; to?: Mark; /** dolly path through points instead of from/to */ path?: Mark[]; look: Mark; lookTo?: Mark; /** vertical degrees */ fov?: number; fovTo?: number; dur: number; ease?: keyof typeof ease; /** camera rides along with this entity: from/to/path are offsets in its yaw frame [left, up, forward] */ follow?: Entity; /** lens offset of the subject in the picture: −1 left … 1 right, −1 low … 1 high */ offset?: [number, number]; roll?: number; focus?: number | Mark; aperture?: number; /** 0 tripod … 1 handheld */ shake?: number; /** seconds of blend from the previous picture instead of a cut */ blend?: number; /** called when the shot starts */ on?(): void; /** ends earlier when true */ until?(): boolean }
const at = (m: Mark, o: number[]): number[] => { const a: any = typeof m === 'function' ? m() : (m as any).pos !== undefined ? (m as any).pos : m; o[0] = a[0]; o[1] = a[1] + ((m as any).pos !== undefined && typeof m !== 'function' ? ((m as any).kind === 'vehicle' ? .8 : ((m as any).height ?? 1.7) * .88) : 0); o[2] = a[2]; return o; };
export class ScriptCam {
  private fn: ((t: number, v: RView) => boolean) | null = null; private t = 0; private list: ShotDef[] = []; private i = 0; private res: ((done: boolean) => void) | null = null; private a = [0, 0, 0]; private b = [0, 0, 0]; private l = [0, 0, 0]; private from = pose(); private lk = new Spring3(); private started = false; private view: RView = { pos: [0, 0, 0], fwd: [0, 0, 1], fov: .75 }; focus: { dist: number; aperture: number } | null = null; private fly: Aerial | null = null;
  constructor(private R: CameraRig) { }
  get callbackActive() { return !!this.fn && !this.fly; }
  get active() { return !!this.fn || !!this.fly || this.i < this.list.length; }
  script(f: ((t: number, v: RView) => boolean) | null) { this.fn = f; this.t = 0; if (f) { const o = this.R.cur; this.view.pos = [...o.p]; this.view.fwd = dirOf(o.yaw, o.pitch, [0, 0, 0]); this.view.fov = o.fov; } else this.R.blend(.6); }
  play(shots: ShotDef[]): Promise<boolean> { this.stop(false); this.list = shots; this.i = 0; this.t = 0; this.started = false; return new Promise(r => { this.res = r; if (!shots.length) this.stop(true); }); }
  stop(done = false) { this.list = []; this.i = 0; this.focus = null; const r = this.res; this.res = null; r?.(done); }
  aerial(from: number[], to: number[], yaw: number, fast = false) {
    this.fly?.finish();
    const flight = this.fly = new Aerial(this.R, from, to, yaw, fast);
    return { ...flight.handle, cancel: () => {
      if (this.fly !== flight) return;
      flight.finish();
      this.fly = null;
      this.R.snap();
    } };
  }
  private put(s: ShotDef, m: Mark, o: number[]) { const f = s.follow; if (!f) return at(m, o); const q = typeof m === 'function' ? m() : (m as any).pos ?? m, y = f.yaw ?? 0, S = Math.sin(y), C = Math.cos(y), e: any = f, p = e.rpos ?? f.pos; o[0] = p[0] + C * q[0] + S * q[2]; o[1] = p[1] + q[1]; o[2] = p[2] - S * q[0] + C * q[2]; return o; }
  update(dt: number, o: Pose): boolean {
    this.t += dt; if (this.fly) { if (this.fly.update(dt, o)) return true; this.fly = null; } if (this.fn) { const v = this.view; const go = this.fn(this.t, v); o.p[0] = v.pos[0]; o.p[1] = v.pos[1]; o.p[2] = v.pos[2]; o.yaw = Math.atan2(v.fwd[0], v.fwd[2]); o.pitch = Math.asin(clamp(v.fwd[1] / (Math.hypot(v.fwd[0], v.fwd[1], v.fwd[2]) || 1), -1, 1)); const up = v.up; o.roll = 0; if (up) { const rx = -Math.cos(o.yaw), rz = Math.sin(o.yaw); o.roll = Math.asin(clamp((up[0] * rx + up[2] * rz) / (Math.hypot(up[0], up[1], up[2]) || 1), -1, 1)); } o.fov = v.fov; o.near = v.near ?? .08; if (!go) { this.fn = null; this.R.blend(.7); } return true; }
    if (this.i >= this.list.length) return false; let s = this.list[this.i]; if (this.started && (this.t >= s.dur || s.until?.())) { this.i++; this.t = 0; this.started = false; if (this.i >= this.list.length) { this.stop(true); this.R.blend(.7); return true; } s = this.list[this.i]; } if (!this.started) { this.started = true; s.on?.(); if (s.blend) copyPose(this.from, this.R.cur); else this.R.cut(); this.lk.set(at(s.look, this.l)); }
    const k = (ease[s.ease ?? 'inOut'] ?? ease.inOut)(sat(this.t / Math.max(.01, s.dur))); if (s.path) spline(s.path.map(m => [...this.put(s, m, this.a)]), k, o.p); else { this.put(s, s.from, this.a); const e = s.to ? this.put(s, s.to, this.b) : this.a; for (let i = 0; i < 3; i++) o.p[i] = this.a[i] + (e[i] - this.a[i]) * k; } at(s.look, this.l); if (s.lookTo) { at(s.lookTo, this.b); for (let i = 0; i < 3; i++) this.l[i] += (this.b[i] - this.l[i]) * k; } const lp = this.lk.to(this.l, .12, dt); aimAt(o, lp); const f0 = s.fov ?? 36, f1 = s.fovTo ?? f0; o.fov = (f0 + (f1 - f0) * k) * Math.PI / 180; if (s.offset) { o.yaw += s.offset[0] * o.fov * .42; o.pitch -= s.offset[1] * o.fov * .3; } const h = (s.shake ?? .25) * (this.R.motion ? 1 : 0), t = this.R.t; o.yaw += h * .006 * fbm1(t * .55, 91); o.pitch += h * .005 * fbm1(t * .6, 92); o.roll = (s.roll ?? 0) + h * .004 * fbm1(t * .4, 93); o.near = .06;
    const d = s.focus === undefined ? Math.hypot(lp[0] - o.p[0], lp[1] - o.p[1], lp[2] - o.p[2]) : typeof s.focus === 'number' ? s.focus : Math.hypot(...(at(s.focus, this.b).map((v, i) => v - o.p[i]) as [number, number, number])); this.focus = { dist: d, aperture: s.aperture ?? 2.8 }; if (s.blend && this.t < s.blend) mixPose(o, this.from, { ...o, p: [...o.p] }, ease.inOut(this.t / s.blend)); return true;
  }
}
/** up like a drone from the shoulder, across the real roofs, down to the other lead. Waits above the target until the streets under it are loaded. */
class Aerial {
  private t = 0; private stage = 0; private s = pose(); private goal: number[]; private alt: number; private t2 = 0; private tr = 0; private T: number; private topRes!: () => void; private doneRes!: () => void; private go = false; private h1: number; handle: { top: Promise<void>; done: Promise<void>; dive(to: number[]): void }; private travel: number;
  /** way the lens drifts while it rises, and the share of the dive that is free (below that a cut) */ private bx = 0; private bz = 0; private end = 1; private g = pose();
  constructor(private R: CameraRig, private a: number[], b: number[], private yaw1: number, private fast: boolean) {
    copyPose(this.s, R.cur); this.goal = b.slice(); const d = this.travel = Math.hypot(b[0] - a[0], b[2] - a[2]); this.alt = clamp(170 + d * .16, 190, 460); this.T = clamp(1.3 + d / 1500, 1.3, 3.4) * (fast ? .7 : 1); this.h1 = Math.max(a[1], b[1]); const top = new Promise<void>(r => this.topRes = r), done = new Promise<void>(r => this.doneRes = r); this.handle = { top, done, dive: (to) => { this.goal = to.slice(); this.go = true; } }; this.leave(); R.ctx.audio?.play?.('whoosh_up', { bus: 'ui', gain: .5 });
  }
  finish() { this.topRes(); this.doneRes(); }
  /** free share of a way, measured with a small ball */
  private open(f: (k: number, o: number[]) => void, r: number, to = 1): number {
    const ph = this.R.ctx.physics, a = [0, 0, 0], b = [0, 0, 0], u = [0, 0, 0]; if (!ph) return 1; f(0, a); for (let i = 1; i <= 24; i++) { f(to * i / 24, b); for (let j = 0; j < 3; j++) u[j] = b[j] - a[j]; const l = Math.hypot(u[0], u[1], u[2]); if (l > .02) { for (let j = 0; j < 3; j++) u[j] /= l; const h = ph.sphereCast(a, u, l, r, LAYER.world); if (h) return to * (i - 1 + h.dist / l) / 24; } for (let j = 0; j < 3; j++) a[j] = b[j]; } return 1;
  }
  /** up into the open sky: backwards if possible, else wherever there is room; from a room the picture begins above the roof */
  private leave() {
    const s = this.s, y = s.yaw, ph = this.R.ctx.physics; for (const k of [0, .8, -.8, 1.57, -1.57, 2.4, -2.4, 3.14, 9]) { this.bx = k === 9 ? 0 : -Math.sin(y + k) * 14; this.bz = k === 9 ? 0 : -Math.cos(y + k) * 14; if (this.open((q, o) => this.rise(q, o), .16, .8) === 1) return; }
    const h = ph?.raycast([s.p[0], s.p[1] + 180, s.p[2]], [0, -1, 0], 180, LAYER.world); s.p[1] = h ? h.point[1] + 3.5 : s.p[1] + 12; s.pitch = -.95; this.bx = -Math.sin(y) * 14; this.bz = -Math.cos(y) * 14; this.R.cut();
  }
  private height() { return this.travel < 140 ? 46 : this.alt; }
  private rise(k: number, o: number[]) { const s = this.s.p, e = k * k * (1.6 - .6 * k); o[0] = s[0] + this.bx * e; o[1] = s[1] + (this.h1 + this.height() - s[1]) * e; o[2] = s[2] + this.bz * e; }
  private fall(k: number, o: number[]) { const e = 1 - Math.pow(1 - k, 2.6) * (1 - .15 * k), f = ease.soft(sat(k * 1.15)), a = this.s.p, b = this.g.p; o[0] = a[0] + (b[0] - a[0]) * f; o[1] = a[1] + (b[1] - a[1]) * e; o[2] = a[2] + (b[2] - a[2]) * f; }
  update(dt: number, o: Pose): boolean {
    this.t += dt; const up = this.fast ? 1.5 : 2.1, R = this.R, near = this.travel < 140; const dir = Math.atan2(this.goal[0] - this.a[0], this.goal[2] - this.a[2]);
    if (this.stage === 0) { const k = sat(this.t / up), turn = smooth(.1, 1, k); this.rise(k, o.p); o.yaw = near ? this.s.yaw : wrapAngle(this.s.yaw + wrapAngle(dir - this.s.yaw) * turn * .85); o.pitch = this.s.pitch + (-1.12 - this.s.pitch) * smooth(0, .75, k); o.fov = this.s.fov + (.72 - this.s.fov) * k; o.roll = 0; o.near = .1; if (k >= 1) { this.stage = 1; this.t2 = 0; copyPose(this.s, o); this.topRes(); } return true; }
    if (this.stage === 1) { this.t2 += dt; const k = sat(this.t2 / this.T), e = ease.inOut(k); const tx = this.goal[0] - Math.sin(this.yaw1) * 60, tz = this.goal[2] - Math.cos(this.yaw1) * 60; if (k >= 1) this.tr += dt; const drift = this.tr * 2.2; o.p[0] = this.s.p[0] + (tx - this.s.p[0]) * e + Math.sin(this.yaw1) * drift; o.p[2] = this.s.p[2] + (tz - this.s.p[2]) * e + Math.cos(this.yaw1) * drift; o.p[1] = this.s.p[1] + Math.sin(k * Math.PI) * this.alt * .12; const y = wrapAngle(this.s.yaw + wrapAngle(this.yaw1 - this.s.yaw) * smooth(.45, 1, k)); o.yaw = y; o.pitch = this.s.pitch + Math.sin(k * Math.PI) * .32 - smooth(.6, 1, k) * .12; o.fov = this.s.fov; o.roll = -wrapAngle(this.yaw1 - this.s.yaw) * .03 * Math.sin(k * Math.PI); o.near = .1; if (k >= 1 && this.go) { this.stage = 2; this.t2 = 0; copyPose(this.s, o); R.follow.snap(); R.pitch = -.12; R.yaw = this.yaw1; R.ctx.audio?.play?.('whoosh_down', { bus: 'ui', gain: .5 }); } return true; }
    const T = this.fast ? 1.4 : 1.9, first = this.t2 === 0, g = this.g, P = R.P; this.t2 += dt; const k = sat(this.t2 / T); R.follow.update(dt, g, false); if (first) this.end = this.open((q, w) => this.fall(q, w), .16, .97); /* under a roof the last piece is a cut */ const cut = this.end < 1 && k >= this.end - .03; if (cut) R.cut(); if (cut || k >= 1 || !P.ready) { copyPose(o, g); this.doneRes(); return false; }
    const e2 = smooth(.25, 1, k); this.fall(k, o.p); o.yaw = wrapAngle(this.s.yaw + wrapAngle(g.yaw - this.s.yaw) * e2); o.pitch = this.s.pitch + (g.pitch - this.s.pitch) * smooth(.45, 1, k); o.fov = this.s.fov + (g.fov - this.s.fov) * e2; o.roll = 0; o.near = .08; return true;
  }
}
